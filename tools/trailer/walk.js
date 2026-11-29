// Scene: a villager and its sheep in a forest glade, nothing else; the pointer clicks it and the camera flies in behind
// it; a little way down the trail it glides into its eyes; out of the woods the walled town comes into view; in
// through the gate on a tour — the army mustering to march, the Barracks, the Castle, the Market and its carts, the Mill,
// the Town Center. An AI-vs-AI match fast-forwarded (FF ticks), the town walled, its crowd thickened (CROWD villagers
// its AI puts to work, BUSTLE townsfolk the script walks about, trade carts heading out), an army drawn up; the glade a
// grove planted outside the gate. → out/walk.mp4
const L=require('./lib'), path=require('path');
const FF=+(process.env.FF||36000), CROWD=+(process.env.CROWD||60), BUSTLE=+(process.env.BUSTLE||20), OUT_TILES=+(process.env.OUT_TILES||10);
const CHASE=5, WALK=+(process.env.WALK||40), SPEED=+(process.env.SPEED||1.4);
(async()=>{ const {b,srv,p}=await L.open();
  const S=await p.evaluate(({FF,CROWD})=>{
    teamControllers[0]={type:'ai',difficulty:'hard'}; teamControllers[1]={type:'ai',difficulty:'hard'};
    for(let i=0;i<FF;i++) update();
    corpses=[];
    const tc=entities.find(e=>e.btype==='TC'&&e.team===0&&e.hp>0), cx=tc.x+2, cy=tc.y+2;
    let dx=MAP/2-cx, dy=MAP/2-cy; const dl=Math.hypot(dx,dy); dx/=dl; dy/=dl;
    __fortify(0);
    const isGate=e=>e.type==='building'&&e.team===0&&e.hp>0&&isGateBtype(e.btype);
    const g=entities.filter(isGate).sort((a,b)=>((b.x-cx)*dx+(b.y-cy)*dy)-((a.x-cx)*dx+(a.y-cy)*dy)||a.id-b.id)[0];
    const gc=centerOf(g), gx=Math.round(gc.x-0.5), gy=Math.round(gc.y-0.5);
    // the gate's way out: along the larger axis from the Town Center (a gate in a side runs across it)
    const ox=Math.abs(gx-cx)>Math.abs(gy-cy)?Math.sign(gx-cx):0, oy=ox?0:Math.sign(gy-cy), px=-oy, py=ox;
    const free=(x,y)=>{ const t=map[y]&&map[y][x]; return t&&!t.occupied&&t.t!==TERRAIN.WATER&&t.t!==TERRAIN.FOREST&&!entities.some(e=>e.type==='unit'&&e.hp>0&&e.x===x&&e.y===y); };
    const near=(x,y,r=6)=>{ for(let k=0;k<=r;k++) for(let yy=y-k;yy<=y+k;yy++) for(let xx=x-k;xx<=x+k;xx++) if(Math.max(Math.abs(xx-x),Math.abs(yy-y))===k&&free(xx,yy)) return [xx,yy]; return null; };
    // the army, drawn up inside the wall beside the gate, in ranks facing out (possessed: the AI leaves it to the script)
    const army=[], ax=Math.round(gx-ox*5+px*9), ay=Math.round(gy-oy*5+py*9);
    [['knight',10],['militia',12],['spearman',10],['archer',10],['ram',2],['trebuchet',2]].forEach(([u,n],r)=>{ for(let i=0;i<n;i++){ const s=i-(n-1)/2,
      at=near(Math.round(ax-ox*r*1.2+px*s*1.1),Math.round(ay-oy*r*1.2+py*s*1.1),2); if(!at) continue; const e=createUnit(u,at[0],at[1],0); if(e){ e.possessed=true; army.push(e.id); } } });
    // the town's own crowd: villagers on free ground round the Town Center, then a while for the AI to set them working
    for(let n=0,r=3;r<16&&n<CROWD;r++) for(let y=cy-r;y<=cy+r&&n<CROWD;y++) for(let x=cx-r;x<=cx+r&&n<CROWD;x++)
      if(Math.max(Math.abs(x-cx),Math.abs(y-cy))===r&&map[y]&&map[y][x]&&map[y][x].t===TERRAIN.GRASS&&free(x,y)){ createUnit('villager',x,y,0); n++; }
    for(let i=0;i<TPS*30;i++) update();
    return {tc:{x:cx,y:cy}, gate:{x:gx,y:gy,ox,oy,px,py}, army,
      mk:(entities.find(e=>e.btype==='MARKET'&&e.team===1&&e.complete&&e.hp>0)||{}).id, age:teamAge[0]};
  }, {FF,CROWD});
  const G=S.gate;
  // the tour inside: the army's flank, then the town's sights, nearest first; each a free tile by it
  const tour=await p.evaluate(S=>{ const G=S.gate, free=(x,y)=>{ const t=map[y]&&map[y][x]; return t&&!t.occupied&&t.t!==TERRAIN.WATER&&t.t!==TERRAIN.FOREST; };
    const near=(x,y,r=6)=>{ for(let k=0;k<=r;k++) for(let yy=y-k;yy<=y+k;yy++) for(let xx=x-k;xx<=x+k;xx++) if(Math.max(Math.abs(xx-x),Math.abs(yy-y))===k&&free(xx,yy)) return {x:xx,y:yy}; return null; };
    const sights=['BARRACKS','CASTLE','MARKET','MILL'].map(bt=>entities.filter(e=>e.btype===bt&&e.team===0&&e.complete&&e.hp>0).sort((a,b)=>Math.hypot(a.x-S.tc.x,a.y-S.tc.y)-Math.hypot(b.x-S.tc.x,b.y-S.tc.y))[0]).filter(Boolean);
    const out=[{x:G.x-G.ox*3-G.px*3,y:G.y-G.oy*3-G.py*3}]; let at=out[0];
    while(sights.length){ sights.sort((a,b)=>Math.hypot(centerOf(a).x-at.x,centerOf(a).y-at.y)-Math.hypot(centerOf(b).x-at.x,centerOf(b).y-at.y)); const e=sights.shift(), c=centerOf(e);
      const q=near(Math.round(c.x+(at.x-c.x)*0.35),Math.round(c.y+(at.y-c.y)*0.35)); if(q){ out.push(q); at=q; } }
    // the walk ends at a farm whose crop goes to the Town Center (its nearest food drop: not a Mill), the one nearest it
    const tcE=entities.find(e=>e.btype==='TC'&&e.team===0&&e.hp>0);
    const farm=entities.filter(e=>e.btype==='FARM'&&e.team===0&&e.complete&&e.hp>0&&!e.exhausted&&nearestDrop({...centerOf(e),team:0},'food')===tcE)
      .sort((a,b)=>Math.hypot(centerOf(a).x-S.tc.x,centerOf(a).y-S.tc.y)-Math.hypot(centerOf(b).x-S.tc.x,centerOf(b).y-S.tc.y)||a.id-b.id)[0];
    return {pts:out, farm:farm&&farm.id, fx:farm&&Math.round(centerOf(farm).x), fy:farm&&Math.round(centerOf(farm).y)}; }, S);
  // the bustle (townsfolk the script keeps walking about the tour's streets) and the trade carts (out to the enemy's
  // market, one every few seconds)
  await p.evaluate(({S,tour,n})=>{ const pts=[]; for(const q of tour.pts) for(let dy=-4;dy<=4;dy++) for(let dx=-4;dx<=4;dx++){ const x=q.x+dx, y=q.y+dy, t=map[y]&&map[y][x];
      if(t&&!t.occupied&&t.t!==TERRAIN.WATER&&t.t!==TERRAIN.FOREST&&Math.max(Math.abs(dx),Math.abs(dy))>=2&&!pts.some(p=>p.x===x&&p.y===y)) pts.push({x,y}); }   // (off the walker's own line)
    let seed=7; window.__brnd=()=>{ seed=(seed*16807)%2147483647; return seed/2147483647; };
    const mv=(u,q,tid=null)=>withCommandContext(0,[u.id],()=>execUnitCommand({kind:'command',unitIds:[u.id],tileX:q.x,tileY:q.y,targetId:tid,buildTargetId:null,followId:null}));
    window.__bustle=[]; for(let i=0;i<n&&pts.length;i++){ const q=pts[Math.floor(__brnd()*pts.length)]; if(entities.some(e=>e.type==='unit'&&e.x===q.x&&e.y===q.y)) continue;
      const u=createUnit('villager',q.x,q.y,0); if(u){ u.possessed=true; __bustle.push(u.id); } }
    const home=entities.find(e=>e.btype==='MARKET'&&e.team===0&&e.complete&&e.hp>0), carts=[];
    if(S.mk&&home) for(let i=0;i<8;i++){ const c=centerOf(home), u=createUnit('tradecart',Math.round(c.x)+(i%4)-1,Math.round(c.y)+2+(i>>2),0); if(u) carts.push(u.id); }
    let f=0; window.__bust=()=>{ f++; if(window.__noTools) __noTools();
      for(const id of __bustle){ const u=entitiesById.get(id); if(!u||u.hp<=0||(u.path&&u.path.length)||__brnd()>0.08) continue; mv(u,pts[Math.floor(__brnd()*pts.length)]); }
      if(f%120===1&&carts.length){ const u=entitiesById.get(carts.shift()), m=entitiesById.get(S.mk); if(u&&m) mv(u,{x:m.x,y:m.y},m.id); } };
    for(let i=0;i<TPS*12;i++){ if(i%2===0) __bust(); update(); } }, {S,tour,n:BUSTLE});
  // the glade: a grove planted OUT_TILES outside the gate, a clearing in its middle, a trail through it to the gate; in it
  // a villager and its sheep (anyone else about sent home)
  const glade=await p.evaluate(({S,OUT})=>{ const G=S.gate, gx=G.x+G.ox*OUT, gy=G.y+G.oy*OUT; let seed=11; const rnd=()=>{ seed=(seed*16807)%2147483647; return seed/2147483647; };
    for(let y=gy-10;y<=gy+10;y++) for(let x=gx-10;x<=gx+10;x++){ const t=map[y]&&map[y][x]; if(!t||t.occupied||t.t===TERRAIN.WATER) continue;
      const d=Math.hypot(x-gx,y-gy), along=(x-G.x)*G.ox+(y-G.y)*G.oy, side=Math.abs((x-G.x)*G.px+(y-G.y)*G.py);
      const trail=side<=1&&along>=1&&along<=OUT, clearing=d<2.6, edge=d>9.5-rnd()*1.5;
      if(trail||clearing||edge){ if(t.t===TERRAIN.FOREST&&(trail||clearing)) map[y][x]={t:TERRAIN.GRASS,res:0,occupied:null}; continue; }
      if(t.t===TERRAIN.GRASS&&rnd()<0.9) map[y][x]={t:TERRAIN.FOREST,res:100,occupied:null}; }
    passabilityChangedAt(gx-10,gy-10,21,21);
    const home={x:G.x-G.ox*4-G.px*2,y:G.y-G.oy*4-G.py*2};
    for(const e of entities) if(e.type==='unit'&&e.hp>0&&!e.garrisonedIn&&Math.hypot(e.x-gx,e.y-gy)<11){ e.x=home.x; e.y=home.y; e.fromX=e.x; e.fromY=e.y; e.moveT=0; e.path=[]; e.task=null; e.target=null; }
    // (no Wheelbarrow or Heavy Plow in this town: the crop's reaped by hand with a sickle and carried in the arms)
    window.__noTools=()=>{ teamTechs[0]&=~((1<<UPGRADE_BITS.wheelbarrow)|(1<<UPGRADE_BITS.heavy_plow)); }; __noTools();
    const h=createUnit('villager',gx,gy,0); h.possessed=true;
    const sheep=[[1,1],[-1,1],[1,-1]].map(([a,b])=>createUnit('sheep',gx+a,gy+b,0)).filter(Boolean);
    return {x:gx,y:gy,hero:h.id,sheep:sheep.map(s=>s.id)}; }, {S,OUT:OUT_TILES});
  // the walk: down the trail, through the gate, straight in with one gentle bend away from the army's side, on to the
  // Town Center (few turns: the view follows the walk)
  const route=[{x:G.x+G.ox*3,y:G.y+G.oy*3},{x:G.x,y:G.y},{x:G.x-G.ox*5-G.px*2,y:G.y-G.oy*5-G.py*2},
    {x:Math.round(S.tc.x+(G.x-S.tc.x)*0.25-G.px*3),y:Math.round(S.tc.y+(G.y-S.tc.y)*0.25-G.py*3)}];   // (by the Town Center's corner)
  console.log('setup', JSON.stringify({age:S.age, gate:G, glade, army:S.army.length, route, farm:tour.farm}));
  await p.evaluate(gl=>{ setGameSpeed(1); ZOOM=1.4; jumpCameraToTile(gl.x,gl.y); selected=[]; toggleView3D(); }, glade);
  await p.waitForFunction(()=>povWorld(),null,{timeout:60000});
  const yawOut=Math.atan2(G.oy,G.ox)+Math.PI;      // (the camera on the town's side, looking out at the woods: the town behind it)
  const {shoot,settle}=await L.startCapture(p, path.join(L.OUT,'frames-walk'));
  await settle(30);
  const hero=glade.hero, mvHero=q=>p.evaluate(({id,q})=>withCommandContext(0,[id],()=>execUnitCommand({kind:'command',unitIds:[id],tileX:q.x,tileY:q.y,targetId:null,buildTargetId:null,followId:null})),{id:hero,q});
  // ---- Shot 1: the glade, just the villager, its sheep and the trees; the pointer drifts in and clicks it (3.6 s) ----
  for(let i=0;i<L.FPS*3.6;i++){ const t=i/L.FPS;
    await p.evaluate(({t,gl,yawOut})=>{ __bust(); window.__card=t<0.6?{black:1-t/0.6,a:0}:null;
      jumpCameraToTile(gl.x,gl.y); __pov3dCam.set({mode:'orbit', yaw:yawOut-0.35+t*0.05, pitch:0.5, dist:5.5-t*0.2});
      const k=Math.min(1,t/1.8), e=k*k*(3-2*k), x0=innerWidth*0.82, y0=innerHeight*0.86, hx=innerWidth/2, hy=innerHeight/2-30;
      const m={x:x0+(hx-x0)*e, y:y0+(hy-y0)*e, a:t>3.1?Math.max(0,1-(t-3.1)/0.4):1, down:0};
      if(t>=2.1){ m.down=Math.min(1,(t-2.1)/0.4); if(!selected.length) selected=[entitiesById.get(gl.hero)]; }
      window.__cursor=m; }, {t,gl:glade,yawOut});
    await shoot(); }
  // ---- Shot 2: the camera flies in behind it (the game's chase view) as it sets off down the trail (CHASE s) ----
  // (a steered character faces where the view looks: turned down the trail first, or it walks to town facing the woods)
  await p.evaluate(({id,sp,G})=>{ window.__cursor=null; WALKER_SIDESTEP=id; setGameSpeed(sp); povOpen(id); __pov3dCam.set({yawEye:Math.atan2(-G.oy,-G.ox)}); }, {id:hero,sp:SPEED,G});   // (it keeps right of whoever comes at it: js/pathfinding.js)
  let leg=0; await mvHero(route[0]);
  const wheel=()=>p.evaluate(()=>window.__glc.dispatchEvent(new WheelEvent('wheel',{deltaY:-100,cancelable:true})));
  for(let k=0;k<14;k++) await wheel();                                  // (the chase camera in close behind it)
  let end=null; const n0=L.FPS*CHASE, CAP=L.FPS*(CHASE+WALK);
  for(let i=0;i<CAP&&(end==null||i<end);i++){ const t=i/L.FPS;
    // ---- Shot 3: scrolling in past the chase camera's nearest glides it into its eyes (the game's own controls) ----
    if(i>=n0&&i%2===0&&(await p.evaluate(()=>__pov3dCam.get().mode))!=='eye') await wheel();
    const st=await p.evaluate(({id,q})=>{ __bust(); const h=entitiesById.get(id), c=__pov3dCam.get();
      // the view turns with the walk, slowly, toward a point a few tiles on (a path zigzags tile by tile)
      const P=h.path||[], a=P.length?P[Math.min(3,P.length-1)]:null, f=a&&(a.x!==h.x||a.y!==h.y)?Math.atan2(a.y-h.y,a.x-h.x):null;
      if(f!=null){ let d=f-c.yawEye; d=Math.atan2(Math.sin(d),Math.cos(d)); __pov3dCam.set({yawEye:c.yawEye+d*0.03}); }
      if(c.mode==='eye') __pov3dCam.set({fpPitch:c.fpPitch+(-0.12-c.fpPitch)*0.05});
      window.__card=null;
      return {near:Math.hypot(h.x-q.x,h.y-q.y)<1.6||!P.length, mode:c.mode}; }, {id:hero,q:route[leg]});
    if(st.near){ if(leg<route.length-1){ leg++; await mvHero(route[leg]); } else if(end==null) end=i+L.FPS*2; }
    const fade=end!=null?1-(end-i)/(L.FPS*1.5):(CAP-i)<L.FPS*1.5?1-(CAP-i)/(L.FPS*1.5):0;
    if(fade>0) await p.evaluate(k=>{ window.__card={black:Math.min(1,k),a:0}; }, fade);
    if(i%L.FPS===0) console.log(t.toFixed(0), leg, st.mode);
    await shoot(); }
  console.log('legs', leg+1, '/', route.length);
  await b.close(); srv.close();
  L.encode(path.join(L.OUT,'frames-walk'), path.join(L.OUT,'walk.mp4')); console.log('ok');
})();
