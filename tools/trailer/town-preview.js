// The hand-made town (town.js) from above, for review: 2D overview → out/town-2d.jpg, a 3D aerial → out/town-3d.jpg.
const L=require('./lib'), path=require('path'), fs=require('fs'), {buildTown}=require('./town');
(async()=>{ const {b,srv,p}=await L.open();
  const T=await buildTown(p); console.log(JSON.stringify(T));
  const {shoot,settle}=await L.startCapture(p, path.join(L.OUT,'frames-town'));
  await settle(30*8);                                                     // (8 s: everyone at work)
  await p.evaluate(C=>{ ZOOM=0.62; jumpCameraToTile(C,C); }, T.C); await shoot();
  fs.copyFileSync(path.join(L.OUT,'frames-town','f00000.jpg'), path.join(L.OUT,'town-2d.jpg'));
  await p.evaluate(C=>{ toggleView3D(); }, T.C); await p.waitForFunction(()=>povWorld(),null,{timeout:60000});
  for(let i=0;i<20;i++) await p.evaluate(C=>{ jumpCameraToTile(C+2,C+2); __pov3dCam.set({mode:'orbit', yaw:Math.PI*0.95, pitch:0.75, dist:34}); }, T.C), await shoot();
  fs.copyFileSync(path.join(L.OUT,'frames-town','f00020.jpg'), path.join(L.OUT,'town-3d.jpg'));
  console.log(await p.evaluate(()=>JSON.stringify({vil:entities.filter(e=>e.team===0&&e.utype==='villager').map(e=>e.task).reduce((m,t)=>(m[t]=(m[t]||0)+1,m),{}), err:null})));
  await b.close(); srv.close(); })();
