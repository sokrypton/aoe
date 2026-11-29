// Scene: a ram at the enemy gate under tower fire; a trebuchet brings a tower down; a Castle rises.
const L=require('./lib'), path=require('path');
(async()=>{ const {b,srv,p}=await L.open();
  const S=await p.evaluate(()=>{
    __clear(18,48,44,32);
    const me=myTeam, en=1, WX=48;
    for(let y=52;y<=76;y++) if(y<63||y>65) createBuilding('WALL',WX,y,en);
    const gate=createBuilding('GATE',WX,63,en,1,3);
    const tw1=createBuilding('TOWER',WX+2,60,en), tw2=createBuilding('TOWER',WX+2,68,en);
    [gate,tw1,tw2].forEach(b=>passabilityChangedAt(b.x,b.y,b.w||1,b.h||1)); passabilityChangedAt(WX,52,1,25);
    const ram=createUnit('ram',41,64,me); const crew=[];
    const guards=__mk('archer',38,58,me,6,3);
    const treb=createUnit('trebuchet',35,70,me);
    ZOOM=1.6; jumpCameraToTile(43,64); setGameSpeed(1.3);
    toggleView3D();
    return {ram:ram.id, crew:crew.map(u=>u.id), guards:guards.map(u=>u.id), gate:gate.id, tw1:tw1.id, tw2:tw2.id, treb:treb.id, WX};
  });
  await p.waitForFunction(()=>povWorld(),null,{timeout:60000});
  const {shoot,settle}=await L.startCapture(p, path.join(L.OUT,'frames-siege'));
  await settle(L.FPS*1);
  await p.evaluate(S=>{ const ram=entitiesById.get(S.ram); __order([ram], 0,0, S.gate); __order(S.guards.map(id=>entitiesById.get(id)), 0,0, S.tw1); }, S);
  // ---- Shot 1: the ram rolls to the gate; arrows rain from the towers (6 s) ----
  for(let i=0;i<L.FPS*6;i++){ const t=i/L.FPS;
    await p.evaluate(({t,S})=>{ window.__card=t<0.4?{black:1-t/0.4,a:0}:null; const r=entitiesById.get(S.ram);
      jumpCameraToTile(44.5, 62.5); __pov3dCam.set({yaw:Math.PI/4+0.75-t*0.05, pitch:0.4, dist:11.5}); }, {t,S});
    await shoot(); }
  // ---- Shot 2: the trebuchet sets up and throws; the camera rides the stone to the tower ----
  await p.evaluate(S=>{ __order([entitiesById.get(S.treb)],0,0,S.tw2); setGameSpeed(1.6); window.__cf={x:35.5,y:70}; }, S);
  let fell=-1, armed=false;
  for(let i=0;i<L.FPS*12;i++){ const t=i/L.FPS;
    const st=await p.evaluate(({t,S})=>{ const tw=entitiesById.get(S.tw2);
      window.__card=(t>0.3&&t<3.3)?{text:'Bring the siege.',a:Math.max(0,Math.min(1,(t-0.3)/0.4))*(1-Math.max(0,Math.min(1,(t-2.9)/0.4)))}:null;
      const pr=projectiles.find(q=>q.attackerSnap&&q.attackerSnap.utype==='trebuchet'); let goal={x:36.5,y:69.5}, d=10;
      if(pr){ const k=projProg(pr,0); goal={x:pr.startX+(pr.tx-pr.startX)*k, y:pr.startY+(pr.ty-pr.startY)*k}; d=10+3*Math.sin(Math.PI*k); if(tw&&tw.hp>300) tw.hp=300; }
      else if(!tw||window.__hitT) { goal={x:50.5,y:68.5}; window.__hitT=window.__hitT||t; }
      const c=window.__cf; c.x+=(goal.x-c.x)*0.25; c.y+=(goal.y-c.y)*0.25; jumpCameraToTile(c.x,c.y);
      __pov3dCam.set({yaw:Math.PI/4+0.95, pitch:0.42, dist:d});
      return {alive:tw&&tw.hp>0?1:0, fly:!!pr}; }, {t,S});
    if(!st.alive&&fell<0) fell=i; if(fell>=0&&i-fell>L.FPS*2.4) break;
    await shoot(); }
  console.log('tower fell at frame', fell);
  // ---- Shot 3: a Castle rises (time-lapse) ----
  await p.evaluate(()=>{ window.__card={black:1,a:0}; });
  const C3=await p.evaluate(()=>{ const me=myTeam; const c=createBuilding('CASTLE',26,54,me); c.complete=false; c.buildProgress=0; c.hp=1; passabilityChangedAt(c.x,c.y,4,4);
    const v=__mk('villager',22,59,me,12,6); withCommandContext(me, v.map(u=>u.id), ()=>execUnitCommand({kind:'command',unitIds:v.map(u=>u.id),tileX:c.x,tileY:c.y,targetId:null,buildTargetId:c.id,followId:null}));
    jumpCameraToTile(28,56); setGameSpeed(14); return c.id; });
  await settle(10,1);
  for(let i=0;i<L.FPS*6;i++){ const t=i/L.FPS;
    const pr=await p.evaluate(({t,id})=>{ const c=entitiesById.get(id); window.__card=t<0.4?{black:1-t/0.4,a:0}:null; __pov3dCam.set({yaw:Math.PI/4-0.5+t*0.09, pitch:0.45, dist:13}); if(c&&c.complete) setGameSpeed(1.5); return c?(c.complete?1:c.buildProgress/c.buildTime):-1; }, {t,id:C3});
    if(i%30===0) console.log('castle',t,pr.toFixed? pr.toFixed(2):pr);
    await shoot(); }
  await b.close(); srv.close();
  L.encode(path.join(L.OUT,'frames-siege'), path.join(L.OUT,'s4-siege.mp4')); console.log('ok');
})();
