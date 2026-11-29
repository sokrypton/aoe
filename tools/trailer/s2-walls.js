// Scene: villagers raise a palisade with a gate (time-lapse); trade carts roll between markets.
const L=require('./lib'), path=require('path');
(async()=>{ const {b,srv,p}=await L.open();
  const S=await p.evaluate(()=>{
    teamControllers[0]={type:'ai',difficulty:'hard'}; teamControllers[1]={type:'ai',difficulty:'hard'};
    for(let i=0;i<40000;i++) update();
    teamControllers[0]={type:'human'}; teamControllers[1]={type:'human'};
    const tc=entities.find(e=>e.btype==='TC'&&e.team===0), cx=tc.x+2, cy=tc.y+2;
    // a quiet town: raiders gone, no bodies
    const gone=new Set(entities.filter(e=>e.type==='unit'&&e.team===1&&Math.hypot(e.x-cx,e.y-cy)<40).map(e=>e.id));
    entities=entities.filter(e=>!gone.has(e.id)); gone.forEach(id=>entitiesById.delete(id)); corpses=[];
    let dx=MAP/2-cx, dy=MAP/2-cy, dl=Math.hypot(dx,dy); dx/=dl; dy/=dl;
    // the wall: a run across the approach, 13 tiles out, cleared first
    const R=12, y0=Math.round(cy+dy*R), x0=Math.round(cx+dx*R), A={x:x0-6,y:y0}, B={x:x0+6,y:y0}, corner=B;   // one straight run
    const line=getWallElbowTiles(A,corner,B); line.forEach(t=>__clear(t.x-1,t.y-1,3,3));
    resourceStore(0).wood=Math.max(resourceStore(0).wood,3000);
    const vils=__mk('villager', x0-2, y0+3, 0, 10, 5);
    withCommandContext(0, vils.map(u=>u.id), ()=>execWallDrag({kind:'wall-drag', btype:'WALL', start:A, end:B, corner, unitIds:vils.map(u=>u.id)}));
    const mk=entities.filter(e=>e.btype==='MARKET'&&e.hp>0).map(e=>({id:e.id,team:e.team,x:e.x,y:e.y}));
    const nf=entities.filter(e=>e.btype==='WALL'&&e.team===0&&!e.complete).length;
    return {nf, A,B,corner, tcp:{x:cx,y:cy}, mid:{x:(A.x+B.x)/2,y:(A.y+B.y)/2}, dir:{x:dx,y:dy}, vils:vils.map(u=>u.id), mk, tc:{x:cx,y:cy}};
  });
  console.log('foundations', S.nf, 'markets', JSON.stringify(S.mk), 'wall', JSON.stringify([S.A,S.B]));
  await p.evaluate(S=>{ setGameSpeed(10); ZOOM=1.6; jumpCameraToTile(S.mid.x,S.mid.y); toggleView3D(); window.__cf={x:S.mid.x,y:S.mid.y}; }, S);
  await p.waitForFunction(()=>povWorld(),null,{timeout:60000});
  const {shoot,settle}=await L.startCapture(p, path.join(L.OUT,'frames-walls'));
  await settle(40);
  const base=Math.atan2(S.dir.y,S.dir.x);
  // ---- Shot 1: the palisade goes up (6 s); then a gate is cut in ----
  let gated=false;
  for(let i=0;i<L.FPS*6;i++){ const t=i/L.FPS;
    await p.evaluate(({t,S})=>{ window.__card=t<0.4?{black:1-t/0.4,a:0}:(t>0.6&&t<5.6?{text:'Wall it. Trade. Plan.',a:Math.max(0,Math.min(1,(t-0.6)/0.4))*(1-Math.max(0,Math.min(1,(t-5.2)/0.4)))}:null);
      jumpCameraToTile(S.mid.x+(S.tcp.x-S.mid.x)*0.4, S.mid.y+(S.tcp.y-S.mid.y)*0.4); __pov3dCam.set({yaw:Math.PI/2+0.45-t*0.06, pitch:0.62, dist:17}); }, {t,S});
    if(!gated && i===L.FPS*3){ gated=true; await p.evaluate(S=>{ const g={x:Math.round(S.mid.x), y:Math.round(S.mid.y)}; const w=entities.find(e=>e.btype==='WALL'&&e.team===0&&Math.abs(e.x-g.x)<=1&&Math.abs(e.y-g.y)<=1);
        if(w) withCommandContext(0, S.vils, ()=>execBuildPlacement({kind:'build-placement', btype:'GATE', tileX:w.x, tileY:w.y, unitIds:S.vils})); }, S); }
    await shoot(); }
  // ---- Shot 2: trade carts on the road (4 s) ----
  const own=S.mk.find(m=>m.team===0), far=S.mk.find(m=>m.team===1);
  if(own&&far){
    await p.evaluate(({own,far})=>{ setGameSpeed(2); const carts=__mk('tradecart', own.x+3, own.y+4, 0, 3, 3); carts.forEach((c,i)=>{ c.x+=i*0; });
      __order(carts,0,0,far.id); window.__carts=carts.map(c=>c.id); }, {own,far});
    await p.evaluate(()=>{ for(let i=0;i<60;i++) window.__vclock.step(1000/30); });
    const c0=await p.evaluate(()=>{ const c=entitiesById.get(window.__carts[0]); return {x:c.x,y:c.y}; }); await p.evaluate(c=>{ window.__cf={x:c.x,y:c.y}; }, c0);
    for(let i=0;i<L.FPS*4;i++){ const t=i/L.FPS;
      await p.evaluate(({t})=>{ window.__card=null; const c=entitiesById.get(window.__carts[0]); if(c){ const f=window.__cf; f.x+=(c.x-f.x)*0.15; f.y+=(c.y-f.y)*0.15; jumpCameraToTile(f.x,f.y); }
        __pov3dCam.set({yaw:Math.PI/4+1.2-t*0.05, pitch:0.55, dist:9}); }, {t});
      await shoot(); }
  }
  await b.close(); srv.close();
  L.encode(path.join(L.OUT,'frames-walls'), path.join(L.OUT,'s2-walls.mp4')); console.log('ok');
})();
