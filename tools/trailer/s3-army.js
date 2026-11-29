// Scene: an army marches and changes formation on camera (Line, then Box; it charges in Flank — the game's own set-formation and group
// move), seen from high enough that the shape reads; then the charge and the clash. 3D.
const L=require('./lib'), path=require('path');
(async()=>{ const {b,srv,p}=await L.open();
  const S=await p.evaluate(()=>{
    __clear(12,48,46,32);
    const me=myTeam, en=1;
    const army=[...__mk('knight',20,58,me,6,6),...__mk('militia',20,60,me,12,6),...__mk('spearman',20,62,me,6,6),...__mk('archer',20,64,me,10,5)];
    const foe=[...__mk('militia',52,62,en,12,6),...__mk('archer',55,65,en,8,4),...__mk('scout',51,59,en,4,4)];
    window.__form=(f)=>withCommandContext(me, army.map(u=>u.id), ()=>execSetFormation({kind:'set-formation',unitIds:army.map(u=>u.id),formation:f}, me));
    __form('line'); ZOOM=1.6; jumpCameraToTile(22,63); setGameSpeed(2.6); toggleView3D();   // (fast: each reform completes on screen)
    window.__armyIds=army.map(u=>u.id);
    return {army:army.map(u=>u.id), foe:foe.map(u=>u.id)};
  });
  await p.waitForFunction(()=>povWorld(),null,{timeout:60000});
  const {shoot,settle}=await L.startCapture(p, path.join(L.OUT,'frames-army'));
  const go=(f,x)=>p.evaluate(({S,f,x})=>{ if(f) __form(f); __order(S.army.map(id=>entitiesById.get(id)).filter(Boolean), x, 63); },{S,f,x});
  await go(null,23); await settle(L.FPS*5);                      // (in Line before the cut)
  // the camera rides the army's centre, high and a little behind, eased
  const cam=(set,k=0.08)=>p.evaluate(({set,k})=>{ const c=window.__armyIds.map(id=>entitiesById.get(id)).filter(e=>e&&e.hp>0); let cx=0,cy=0; c.forEach(e=>{cx+=e.x;cy+=e.y}); cx/=c.length; cy/=c.length;
    const f=window.__cf||(window.__cf={x:cx,y:cy}); f.x+=(cx+(set.ahead||0)-f.x)*k; f.y+=(cy-f.y)*k; jumpCameraToTile(f.x,f.y); __pov3dCam.set(set); },{set,k});
  const steps=[['line',29,'Form a line.'],['box',34,'Hold a box.']], SEG=3.8;
  for(let s=0;s<steps.length;s++){ const [f,x,txt]=steps[s]; await go(f,x);
    for(let i=0;i<L.FPS*SEG;i++){ const t=i/L.FPS, T=s*SEG+t;
      await p.evaluate(({c})=>{ window.__card=c; }, {c: s===0&&t<0.5 ? {black:1-t/0.5,a:0} : {text:txt,a:L.cardAt(t,0.9,SEG-0.1,0.3)}});
      await cam({yaw:Math.PI/2+0.35-T*0.02, pitch:1.02, dist:17, ahead:0.5}); await shoot(); } }   // (side-on, high: the shape reads)
  // the charge in Flank: the wings sweep round the enemy; the camera comes down into the clash
  await p.evaluate(S=>{ __form('flank'); __order(S.army.map(id=>entitiesById.get(id)).filter(Boolean), 54, 63); __order(S.foe.map(id=>entitiesById.get(id)), 44, 63); setGameSpeed(1.3); }, S);
  for(let i=0;i<L.FPS*6;i++){ const t=i/L.FPS, e=L.ease((t-1.5)/3.5);
    const a=L.cardAt(t,0.4,3.7,0.35); await p.evaluate(c=>{ window.__card=c; }, a>0?{text:'Flank them.',a}:null);
    await cam({yaw:Math.PI/2+0.2-t*0.06, pitch:1.02-e*0.54, dist:17-e*7, ahead:2}, 0.06); await shoot(); }
  console.log(await p.evaluate(()=>JSON.stringify({mine:entities.filter(e=>e.team===myTeam&&e.type==='unit'&&e.hp>0).length, foe:entities.filter(e=>e.team===1&&e.type==='unit'&&e.hp>0).length})));
  await b.close(); srv.close();
  L.encode(path.join(L.OUT,'frames-army'), path.join(L.OUT,'s3-army.mp4')); console.log('ok');
})();
