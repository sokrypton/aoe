// Scene: the battle in 2D; one click to 3D (crossfade + the camera swinging down); into a knight's eyes for the charge.
const L=require('./lib'), path=require('path');
(async()=>{ const {b,srv,p}=await L.open();
  const S=await p.evaluate(()=>{
    __clear(18,50,40,28);
    const me=myTeam, en=1;
    const army=[...__mk('militia',24,60,me,10,5),...__mk('spearman',24,62,me,5,5),...__mk('archer',22,64,me,8,4),...__mk('knight',28,66,me,5,5)];
    const foe=[...__mk('militia',44,60,en,12,6),...__mk('archer',47,63,en,6,3),...__mk('scout',43,66,en,4,4)];
    ZOOM=1.35; jumpCameraToTile(34,63); setGameSpeed(1.4);
    __order(army.filter(u=>u.utype!=='knight'), 40, 62); __order(foe, 30, 62);
    const kn=army.filter(u=>u.utype==='knight'); __order(kn, 44, 63);
    return {kn:kn.map(u=>u.id), hero:kn[2].id, foe:foe.map(u=>u.id)};
  });
  const {shoot,settle}=await L.startCapture(p, path.join(L.OUT,'frames-views'));
  await settle(L.FPS*2);
  // ---- Shot 1: 2D (2.5 s) ----
  for(let i=0;i<L.FPS*2.5;i++){ const t=i/L.FPS;
    await p.evaluate(t=>{ window.__card=t<0.4?{black:1-t/0.4,a:0}:null; jumpCameraToTile(34+t*0.6,63); }, t); await shoot(); }
  // ---- Shot 2: one click to 3D — crossfade while the camera swings down from overhead (4 s) ----
  await p.evaluate(()=>{ window.__snap(); toggleView3D(); });
  await p.waitForFunction(()=>povWorld(),null,{timeout:60000});
  for(let i=0;i<L.FPS*4;i++){ const t=i/L.FPS, k=Math.min(1,t/2.2), e=k*k*(3-2*k);
    await p.evaluate(({t,e})=>{ if(window.__xf) window.__xf.a=Math.max(0,1-t/0.6);
      window.__card=(t>0.6&&t<3.8)?{text:'Play it in 2D or 3D.',a:Math.max(0,Math.min(1,(t-0.6)/0.4))*(1-Math.max(0,Math.min(1,(t-3.4)/0.4)))}:null;
      jumpCameraToTile(35.5+t*0.4,63); __pov3dCam.set({yaw:Math.PI/4+e*0.7, pitch:1.25-e*0.8, dist:20-e*7}); }, {t,e});
    await shoot(); }
  // ---- Shot 3: into a knight's eyes for the charge (6 s) ----
  await p.evaluate(S=>{ const h=entitiesById.get(S.hero); povOpen(h.id); __pov3dCam.set({mode:'eye', fpPitch:-0.12});
    const foe=S.foe.map(id=>entitiesById.get(id)).filter(e=>e&&e.hp>0); const tg=foe.sort((a,b)=>Math.hypot(a.x-h.x,a.y-h.y)-Math.hypot(b.x-h.x,b.y-h.y))[0]; if(tg) __order([h],0,0,tg.id); }, S);
  for(let i=0;i<L.FPS*6;i++){ const t=i/L.FPS;
    await p.evaluate(({t,S})=>{ window.__card=(t>0.8&&t<4.6)?{text:'Or take the field yourself.',a:Math.max(0,Math.min(1,(t-0.8)/0.4))*(1-Math.max(0,Math.min(1,(t-4.2)/0.4)))}:null;
      const h=entitiesById.get(S.hero); if(h&&h.hp>0&&h.target==null){ const f=S.foe.map(id=>entitiesById.get(id)).filter(e=>e&&e.hp>0).sort((a,b)=>Math.hypot(a.x-h.x,a.y-h.y)-Math.hypot(b.x-h.x,b.y-h.y))[0]; if(f) __order([h],0,0,f.id); } }, {t,S});
    await shoot(); }
  console.log(await p.evaluate(S=>{ const h=entitiesById.get(S.hero); return JSON.stringify({hero:h?h.hp:0, cam:__pov3dCam.get()}); }, S));
  await b.close(); srv.close();
  L.encode(path.join(L.OUT,'frames-views'), path.join(L.OUT,'s5-views.mp4')); console.log('ok');
})();
