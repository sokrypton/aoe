// Scene: the siege of a living city. A real AI-vs-AI match fast-forwarded to the Castle Age; our strike force
// (trebuchets, rams, knights, infantry, archers) hits the enemy town while its AI defends and keeps working.
const L=require('./lib'), path=require('path');
const FF=+(process.env.FF||40000);
(async()=>{ const {b,srv,p}=await L.open();
  const S=await p.evaluate((FF)=>{
    teamControllers[0]={type:'ai',difficulty:'hard'}; teamControllers[1]={type:'ai',difficulty:'hard'};
    for(let i=0;i<FF;i++) update();
    teamControllers[0]={type:'human'};                                   // our force answers only to the script
    corpses=[];                                                           // (no bodies from earlier raids in the opening shot)
    const tc=entities.find(e=>e.btype==='TC'&&e.team===1), cx=tc.x+2, cy=tc.y+2;
    let dx=MAP/2-cx, dy=MAP/2-cy, dl=Math.hypot(dx,dy); dx/=dl; dy/=dl;
    // clear our old army off the enemy's doorstep; the strike force comes in from the map's middle
    entities.filter(e=>e.team===0&&e.type==='unit'&&Math.hypot(e.x-cx,e.y-cy)<34).forEach(e=>{ e.hp=0; });
    entities=entities.filter(e=>e.hp>0||e.type!=='unit'); entitiesById.forEach((e,id)=>{ if(e.type==='unit'&&e.hp<=0) entitiesById.delete(id); });
    const at=k=>({x:Math.round(cx+dx*k), y:Math.round(cy+dy*k)}), side=(k,s)=>({x:Math.round(cx+dx*k-dy*s), y:Math.round(cy+dy*k+dx*s)});
    const spot=(q,u,n,cols)=>{ __clear(q.x-1,q.y-1,cols+2,Math.ceil(n/cols)+2); return __mk(u,q.x,q.y,0,n,cols); };
    const trebs=[spot(side(19,-4),'trebuchet',1,1)[0], spot(side(19,0),'trebuchet',1,1)[0], spot(side(19,4),'trebuchet',1,1)[0]];
    const kn=spot(side(14,-3),'knight',10,5), mil=spot(side(15,2),'militia',12,6), ar=spot(side(17,-1),'archer',10,5), rams=spot(side(15,6),'ram',2,2);
    const ids=x=>x.map(u=>u.id);
    const bl=entities.filter(e=>e.type==='building'&&e.team===1&&e.hp>0).sort((a,b)=>Math.hypot(a.x-cx-dx*10,a.y-cy-dy*10)-Math.hypot(b.x-cx-dx*10,b.y-cy-dy*10)||a.id-b.id);
    return {tc:{x:cx,y:cy,id:tc.id}, dir:{x:dx,y:dy}, trebs:ids(trebs), kn:ids(kn), mil:ids(mil), ar:ids(ar), rams:ids(rams), near:bl.slice(0,6).map(e=>e.id),
      age:teamAge[1], nb:bl.length, nu:entities.filter(e=>e.team===1&&e.type==='unit').length};
  }, FF);
  console.log('setup', JSON.stringify({age:S.age, nb:S.nb, nu:S.nu}));
  await p.evaluate(S=>{ setGameSpeed(1.3); ZOOM=1.6; jumpCameraToTile(S.tc.x,S.tc.y); toggleView3D(); window.__cf={x:S.tc.x,y:S.tc.y}; }, S);
  await p.waitForFunction(()=>povWorld(),null,{timeout:60000});
  const {shoot,settle}=await L.startCapture(p, path.join(L.OUT,'frames-city'));
  await settle(60);
  // camera helper: ease toward a goal tile
  const cam=(goal,set,k=0.12)=>p.evaluate(({goal,set,k})=>{ const c=window.__cf; c.x+=(goal.x-c.x)*k; c.y+=(goal.y-c.y)*k; jumpCameraToTile(c.x,c.y); __pov3dCam.set(set); },{goal,set,k});
  const centroid=ids=>p.evaluate(ids=>{ const u=ids.map(id=>entitiesById.get(id)).filter(e=>e&&e.hp>0); if(!u.length) return null; let x=0,y=0; u.forEach(e=>{x+=e.x;y+=e.y}); return {x:x/u.length,y:y/u.length}; },ids);
  const base=Math.atan2(S.dir.y,S.dir.x);   // yaw looking from our side toward the city: camera sits along +dir
  // ---- Shot 1: the living city, low and close (5 s) ----
  const vil=await p.evaluate(S=>{ const v=entities.filter(e=>e.team===1&&e.utype==='villager'&&e.hp>0).sort((a,b)=>Math.hypot(a.x-S.tc.x,a.y-S.tc.y)-Math.hypot(b.x-S.tc.x,b.y-S.tc.y)); return v.length?{x:v[Math.min(3,v.length-1)].x,y:v[Math.min(3,v.length-1)].y}:S.tc; }, S);
  await p.evaluate(v=>{ window.__cf={x:v.x,y:v.y}; }, vil);
  for(let i=0;i<L.FPS*5;i++){ const t=i/L.FPS;
    await p.evaluate(t=>{ window.__card=t<0.5?{black:1-t/0.5,a:0}:null; }, t);
    await cam({x:vil.x+(S.tc.x-vil.x)*t/5, y:vil.y+(S.tc.y-vil.y)*t/5}, {yaw:base+0.6-t*0.06, pitch:0.3, dist:7.5+t*0.5}, 0.05);
    await shoot(); }
  // ---- Shot 2: our knights advance, low behind them (4 s) ----
  await p.evaluate(S=>{ const all=[...S.kn,...S.mil,...S.ar,...S.rams].map(id=>entitiesById.get(id)).filter(Boolean);
    withCommandContext(0, all.map(u=>u.id), ()=>execSetFormation({kind:'set-formation',unitIds:all.map(u=>u.id),formation:'box'}));
    __order(all, Math.round(S.tc.x+S.dir.x*7), Math.round(S.tc.y+S.dir.y*7)); setGameSpeed(1.4); }, S);
  let c0=await centroid(S.kn); await p.evaluate(c=>{ window.__cf={x:c.x,y:c.y}; }, c0);
  for(let i=0;i<L.FPS*4;i++){ const t=i/L.FPS; const c=await centroid(S.kn); await p.evaluate(()=>{ window.__card=null; });
    await cam(c, {yaw:base+0.25, pitch:0.28, dist:8.5}, 0.2); await shoot(); }
  // ---- Shot 3: the trebuchets throw — side-on, launcher and target both in frame; then in on the impact ----
  const TG=S.near[1]||S.near[0];
  await p.evaluate(({S,TG})=>{ S.trebs.forEach((id,i)=>{ const t=entitiesById.get(id); const tg=entitiesById.get(i===1?TG:S.near[i%S.near.length]); if(t&&tg) __order([t],0,0,tg.id); }); }, {S,TG});
  const geo=await p.evaluate(({S,TG})=>{ const t=entitiesById.get(S.trebs[1]), g=entitiesById.get(TG); const gx=g.x+(g.w||1)/2, gy=g.y+(g.h||1)/2;
    return {mx:(t.x+gx)/2, my:(t.y+gy)/2, gx, gy, ang:Math.atan2(gy-t.y,gx-t.x), len:Math.hypot(gx-t.x,gy-t.y)}; }, {S,TG});
  await p.evaluate(g=>{ window.__cf={x:g.mx,y:g.my}; window.__last=null; }, geo);
  let landed=-1, rode=false;
  for(let i=0;i<L.FPS*14;i++){ const t=i/L.FPS;
    const st=await p.evaluate(({t,S})=>{
      window.__card=(t>0.3&&t<3.3)?{text:'Bring the siege.',a:Math.max(0,Math.min(1,(t-0.3)/0.4))*(1-Math.max(0,Math.min(1,(t-2.9)/0.4)))}:null;
      const pr=projectiles.find(q=>q.attackerSnap&&q.attackerSnap.id===S.trebs[1]); if(pr) window.__last=1;
      return {fly:!!pr, done:!pr&&!!window.__last}; }, {t,S});
    if(st.fly) rode=true; if(rode&&st.done&&landed<0) landed=i;
    const after=landed<0?0:(i-landed)/L.FPS;
    const k=Math.min(1,after/1.2), ease=k*k*(3-2*k);
    await cam({x:geo.mx+(geo.gx-geo.mx)*ease, y:geo.my+(geo.gy-geo.my)*ease}, {yaw:geo.ang+Math.PI/2+0.35, pitch:0.34, dist:Math.max(11,geo.len*0.85)*(1-0.35*ease)}, 0.15);
    if(landed>=0&&after>2.2) break;
    await shoot(); }
  // ---- Shot 4: the assault, wide and orbiting (7 s) — everyone charges the town ----
  await p.evaluate(S=>{ const sol=[...S.kn,...S.mil,...S.ar].map(id=>entitiesById.get(id)).filter(Boolean);
    __order(sol, Math.round(S.tc.x+S.dir.x*2), Math.round(S.tc.y+S.dir.y*2));
    S.rams.forEach((id,i)=>{ const r=entitiesById.get(id); const tg=entitiesById.get(S.near[(i+1)%S.near.length])||entitiesById.get(S.tc.id); if(r&&tg) __order([r],0,0,tg.id); }); }, S);
  await p.evaluate(S=>{ window.__cf.x=S.tc.x+S.dir.x*6; window.__cf.y=S.tc.y+S.dir.y*6; }, S);
  for(let i=0;i<L.FPS*7;i++){ const t=i/L.FPS; await p.evaluate(()=>{ window.__card=null; });
    await cam({x:S.tc.x+S.dir.x*(6-t*0.5), y:S.tc.y+S.dir.y*(6-t*0.5)}, {yaw:base-0.6+t*0.1, pitch:0.55, dist:17}, 0.05); await shoot(); }
  // ---- Shot 5: close in on the melee (5 s) ----
  for(let i=0;i<L.FPS*5;i++){ const t=i/L.FPS;
    const c=await p.evaluate(S=>{ let a=window.__lock!=null?entitiesById.get(window.__lock):null;
      if(!a||a.hp<=0){ const f=entities.filter(e=>e.type==='unit'&&e.hp>0&&e.team===0&&e.target!=null&&isSoldierUnit(e)&&Math.hypot(e.x-S.tc.x,e.y-S.tc.y)<14);
        const ref=window.__lockAt||{x:S.tc.x+S.dir.x*4,y:S.tc.y+S.dir.y*4}; f.sort((p,q)=>Math.hypot(p.x-ref.x,p.y-ref.y)-Math.hypot(q.x-ref.x,q.y-ref.y)||p.id-q.id); a=f[0]; window.__lock=a?a.id:null; }
      if(!a) return null; window.__lockAt={x:a.x,y:a.y}; return {x:a.x,y:a.y}; }, S);
    await cam(c||{x:S.tc.x+S.dir.x*3,y:S.tc.y+S.dir.y*3}, {yaw:base+0.3-t*0.06, pitch:0.52, dist:8.5}, 0.06); await shoot(); }
  console.log(await p.evaluate(()=>JSON.stringify({ours:entities.filter(e=>e.team===0&&e.type==='unit'&&e.hp>0).length, theirsB:entities.filter(e=>e.team===1&&e.type==='building'&&e.hp>0).length})));
  await b.close(); srv.close();
  L.encode(path.join(L.OUT,'frames-city'), path.join(L.OUT,'s4-city.mp4')); console.log('ok');
})();
