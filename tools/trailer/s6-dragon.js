// Scene: the dragon wakes by the enemy town, lifts off, and burns it down — a chase camera pulled back to see it fly
// and the buildings burn and fall; the pull-out and the end card.
const L=require('./lib'), path=require('path');
(async()=>{ const {b,srv,p}=await L.open({dragon:true});
  const S=await p.evaluate(()=>{
    teamControllers[0]={type:'ai',difficulty:'hard'}; teamControllers[1]={type:'ai',difficulty:'hard'};
    for(let i=0;i<45000;i++) update();
    teamControllers[0]={type:'human'}; teamControllers[1]={type:'human'}; corpses=[]; __fortify(1);
    const tc=entities.find(e=>e.btype==='TC'&&e.team===1), T={x:tc.x+2,y:tc.y+2};
    // its town burns quick (a trailer's minute, not a siege's)
    for(const e of entities) if(e.type==='building'&&e.team===1&&e.btype!=='TC'&&!isWallBtype(e.btype)&&!isGateBtype(e.btype)) e.hp=Math.min(e.hp,e.maxHp*0.22);
    // the dragon asleep on open ground outside its walls, toward the map's middle
    let dx=MAP/2-T.x, dy=MAP/2-T.y, dl=Math.hypot(dx,dy); dx/=dl; dy/=dl;
    const d=entities.find(e=>e.utype==='dragon'); let sx=Math.round(T.x+dx*19), sy=Math.round(T.y+dy*19);
    __clear(sx-7,sy-7,15,15); d.x=sx; d.y=sy; d.fromX=sx; d.fromY=sy; d.homeX=sx; d.homeY=sy; d.awake=false; d.faceAng=Math.atan2(-dy,-dx); clearUnitPath(d);
    // the first building it burns: the one of theirs nearest it; then it seeks the next on its own
    const tgts=entities.filter(e=>e.type==='building'&&e.team===1&&!isWallBtype(e.btype)&&!isGateBtype(e.btype)&&e.btype!=='FARM'&&e.btype!=='TOWER'&&Math.hypot(e.x-T.x,e.y-T.y)<14).sort((a,b2)=>Math.hypot(a.x-sx,a.y-sy)-Math.hypot(b2.x-sx,b2.y-sy)||a.id-b2.id);
    window.__burn=tgts.map(e=>e.id);
    setGameSpeed(1.4); ZOOM=1.6; jumpCameraToTile(sx,sy); toggleView3D();
    return {d:d.id, T, s:{x:sx,y:sy}, away:Math.atan2(dy,dx), first:window.__burn[0]};
  });
  await p.waitForFunction(()=>povWorld(),null,{timeout:60000});
  const {shoot,settle}=await L.startCapture(p, path.join(L.OUT,'frames-dragon'));
  await settle(60);
  await p.evaluate(()=>{ window.L_ease=t=>t<0?0:t>1?1:t*t*(3-2*t); window.L_cardAt=(t,a,z,f=0.4)=>L_ease((t-a)/f)*(1-L_ease((t-(z-f))/f)); });
  // the chase camera: eased onto a point (the dragon, or between it and what it burns), its yaw eased too
  const cam=(set,k=0.08)=>p.evaluate(({set,k,S})=>{ const d=entitiesById.get(S.d), c=window.__cf||(window.__cf={x:d.x,y:d.y,yaw:set.yaw});
    const t=d.flyTarget!=null?entitiesById.get(d.flyTarget):null, gx=t?(d.x*0.6+(t.x+1)*0.4):d.x, gy=t?(d.y*0.6+(t.y+1)*0.4):d.y;
    c.x+=(gx-c.x)*k; c.y+=(gy-c.y)*k; c.yaw+=(((set.yaw-c.yaw+Math.PI)%(2*Math.PI)+2*Math.PI)%(2*Math.PI)-Math.PI)*0.04;
    jumpCameraToTile(c.x,c.y); __pov3dCam.set({yaw:c.yaw, pitch:set.pitch, dist:set.dist}); },{set,k,S});
  // ---- the sleeping dragon, low; it wakes and lifts toward the town (3.2 s) ----
  for(let i=0;i<L.FPS*3.2;i++){ const t=i/L.FPS;
    if(i===Math.round(L.FPS*0.6)) await p.evaluate(S=>{ const e=entitiesById.get(S.d); e.awake=true; e.calmSince=tick; }, S);
    if(i===Math.round(L.FPS*1.4)) await p.evaluate(S=>{ const e=entitiesById.get(S.d);
      e.team=0; e.rideLeft=T30(99999); e.eatLeft=undefined; e.homing=false; e.awake=true; e.target=null; e.flyX=e.x; e.flyY=e.y; e.flyTarget=S.first; clearUnitPath(e); }, S);
    await p.evaluate(({t})=>{ window.__card=t<0.5?{black:1-t/0.5,a:0}:null; }, {t});
    const lift=L.ease((t-1.4)/1.6);
    await cam({yaw:S.away+0.7, pitch:0.26+lift*0.2, dist:11+lift*5}, 0.12); await shoot(); }
  // ---- the chase: behind and above it as it flies in and burns building after building (9.5 s) ----
  for(let i=0;i<L.FPS*9.5;i++){ const t=i/L.FPS;
    const h=await p.evaluate(({t,S})=>{ const d=entitiesById.get(S.d), cur=d.flyTarget!=null&&entitiesById.get(d.flyTarget);
      if(!cur||cur.hp<=0||cur.team!==1){ const n=__burn.map(id=>entitiesById.get(id)).find(e=>e&&e.hp>0); if(n){ d.flyTarget=n.id; d.flyX=d.x; d.flyY=d.y; } }
      const ta=L_cardAt(t,1.0,4.2); window.__card=ta>0?{text:'Then unleash the dragon.',a:ta}:null; return d.faceAng||0; },{t,S});
    await cam({yaw:h+Math.PI+0.45+Math.sin(t*0.35)*0.25, pitch:0.55, dist:19+t*0.3}); await shoot(); }
  // ---- pull out over the burning town; the end card (4 s) ----
  for(let i=0;i<L.FPS*4;i++){ const t=i/L.FPS, e=L.ease(t/2.6);
    await p.evaluate(({t,e})=>{ const c=window.__cf; __pov3dCam.set({yaw:c.yaw+t*0.04, pitch:0.55+e*0.3, dist:22+e*28});
      const a=L_ease((t-1.6)/0.7); window.__card=a>0?{black:a*0.8, title:true, text:'AGE OF EPOCHS', sub:'Free in your browser · phone, tablet, desktop', url:'ageofepochs.com', a:L_ease((t-1.9)/0.6)}:null; }, {t,e});
    await shoot(); }
  await b.close(); srv.close();
  L.encode(path.join(L.OUT,'frames-dragon'), path.join(L.OUT,'s6-dragon.mp4')); console.log('ok');
})();
