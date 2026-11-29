// Scene 1: a walled city (a real match's town at the Castle Age, fortified for the shot: __fortify), low and wide; the dragon sweeps across the frame; the title over the town.
const L=require('./lib'), path=require('path');
(async()=>{ const {b,srv,p}=await L.open({dragon:true});
  const S=await p.evaluate(()=>{
    // a town grown by its own AI (both sides), then frozen in our hands for the shot
    teamControllers[0]={type:'ai',difficulty:'hard'}; teamControllers[1]={type:'ai',difficulty:'hard'};
    for(let i=0;i<45000;i++) update();
    teamControllers[0]={type:'human'}; teamControllers[1]={type:'human'}; corpses=[]; __fortify(0);
    const tc=entities.find(e=>e.btype==='TC'&&e.team===myTeam), T={x:tc.x+2,y:tc.y+2};
    // look across the town from its outskirts toward the map's middle (the town between us and the open map)
    let dx=MAP/2-T.x, dy=MAP/2-T.y, dl=Math.hypot(dx,dy); dx/=dl; dy/=dl;
    const yaw=Math.atan2(-dy,-dx)+0.12;   // (camera on the far side of the town from the middle, a little turned)
    const d=entities.find(e=>e.utype==='dragon');
    setGameSpeed(1); ZOOM=1.6; jumpCameraToTile(T.x,T.y); toggleView3D();
    return {T, yaw, d:d.id};
  });
  await p.waitForFunction(()=>povWorld(),null,{timeout:60000});
  const {shoot,settle}=await L.startCapture(p, path.join(L.OUT,'frames-s1'));
  await settle(90);
  const shot=(t)=>p.evaluate(({t,S})=>{ const y=S.yaw+t*0.035; jumpCameraToTile(S.T.x-Math.cos(y)*1.5,S.T.y-Math.sin(y)*1.5); __pov3dCam.set({yaw:y, pitch:0.5+t*0.008, dist:24-t*0.4}); }, {t,S});
  // the dragon: across the frame, in front of the town (between it and us), left to right at its own height
  const launch=()=>p.evaluate(S=>{ const e=entitiesById.get(S.d), y=S.yaw+0.035, px=-Math.sin(y), py=Math.cos(y);   // (square to the view)
    const cx=S.T.x+Math.cos(y)*7, cy=S.T.y+Math.sin(y)*7, R=22;
    e.team=myTeam; e.rideLeft=T30(99999); e.eatLeft=undefined; e.homing=false; e.awake=true; e.target=null; e.flyTarget=undefined; clearUnitPath(e);
    e.x=cx-px*R; e.y=cy-py*R; e.fromX=e.x; e.fromY=e.y; e.faceAng=Math.atan2(py,px); e.flyX=cx+px*R*1.5; e.flyY=cy+py*R*1.5; }, S);
  // ---- the town (fade in), the dragon crossing, the title over it all (≈9 s) ----
  let launched=false;
  for(let i=0;i<L.FPS*9;i++){ const t=i/L.FPS;
    if(!launched&&t>=1.2){ launched=true; await launch(); }
    const ta=L.cardAt(t,5.4,9.2,0.5);
    await p.evaluate(({t,ta})=>{ window.__card = t<0.6 ? {black:1-t/0.6,a:0} : ta>0 ? {black:ta*0.55, title:true, text:'AGE OF EPOCHS', sub:'Build a kingdom', a:ta} : null; }, {t,ta});
    await shot(t); await shoot(); }
  await b.close(); srv.close();
  L.encode(path.join(L.OUT,'frames-s1'), path.join(L.OUT,'s1.mp4')); console.log('ok');
})();
