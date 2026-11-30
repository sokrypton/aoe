// Scene: a villager and its sheep in a forest glade, nothing else; the pointer clicks it and the camera flies in behind
// it; a little way down the trail it glides into its eyes; out of the woods the walled town comes into view; in through
// the east gate between the Castle and the army mustering to march, past the Market and the Mill's farms, to the Town
// Center's plaza, then off to the woodline: it chops a load and carries it to the lumber camp. The town is laid out by hand (town.js: everyone at their job, no AI); the glade a grove planted
// OUT_TILES outside the east gate. → out/walk.mp4
const L=require('./lib'), path=require('path'), {buildTown}=require('./town');
const OUT_TILES=+(process.env.OUT_TILES||13), WALK=+(process.env.WALK||40), SPEED=+(process.env.SPEED||4);
(async()=>{ const {b,srv,p}=await L.open();
  const T=await buildTown(p), C=T.C;
  await p.evaluate(()=>{ for(let i=0;i<TPS*8;i++) update(); });   // (8 s: everyone at work, the first trained out)
  const S={ tc:{x:C-1,y:C+1}, gate:{x:T.gates.e.x,y:T.gates.e.y,ox:1,oy:0,px:0,py:1} };
  await p.evaluate(()=>{ window.__bust=()=>{}; });
  const G=S.gate;
  const glade=await p.evaluate(({S,OUT})=>{ const G=S.gate, gx=G.x+G.ox*OUT, gy=G.y+G.oy*OUT; let seed=11; const rnd=()=>{ seed=(seed*16807)%2147483647; return seed/2147483647; };
    for(let y=gy-10;y<=gy+10;y++) for(let x=gx-10;x<=gx+10;x++){ const t=map[y]&&map[y][x]; if(!t||t.occupied||t.t===TERRAIN.WATER) continue;
      const d=Math.hypot(x-gx,y-gy), along=(x-G.x)*G.ox+(y-G.y)*G.oy, side=Math.abs((x-G.x)*G.px+(y-G.y)*G.py);
      const trail=side<=2&&along>=1&&along<=OUT, clearing=d<5, edge=d>9.5-rnd()*1.5;
      if(trail||clearing||edge){ if(t.t===TERRAIN.FOREST&&(trail||clearing)) map[y][x]={t:TERRAIN.GRASS,res:0,occupied:null}; continue; }
      if(t.t===TERRAIN.GRASS&&rnd()<0.9) map[y][x]={t:TERRAIN.FOREST,res:100,occupied:null}; }
    passabilityChangedAt(gx-10,gy-10,21,21);
    const home={x:G.x-G.ox*4-G.px*2,y:G.y-G.oy*4-G.py*2};
    for(const e of entities) if(e.type==='unit'&&e.hp>0&&!e.garrisonedIn&&Math.hypot(e.x-gx,e.y-gy)<11){ e.x=home.x; e.y=home.y; e.fromX=e.x; e.fromY=e.y; e.moveT=0; e.path=[]; e.task=null; e.target=null; }
    // (no Wheelbarrow or Heavy Plow in this town: the crop's reaped by hand with a sickle and carried in the arms)
    window.__noTools=()=>{ teamTechs[0]&=~((1<<UPGRADE_BITS.wheelbarrow)|(1<<UPGRADE_BITS.heavy_plow)); }; __noTools();
    const h=createUnit('villager',gx,gy,0); h.female=true; h.possessed=true; h.dir=spriteDir(-G.ox,-G.oy); if(typeof setFacingFromDir==='function') setFacingFromDir(h,h.dir);   // (facing the town)
    const sheep=[[1,1],[-1,1],[1,-1]].map(([a,b])=>createUnit('sheep',gx+a,gy+b,0)).filter(Boolean);
    return {x:gx,y:gy,hero:h.id,sheep:sheep.map(s=>s.id)}; }, {S,OUT:OUT_TILES});
  // the walk: down the trail, through the gate, along the street between the Castle (right) and the army (left), past
  // the Market's corner, to the Town Center's open front (few turns: the view follows the walk)
  // in at the gate, up the street, and across under the Town Center's tarp — clear of the sheep at its door — out past
  // the farms beyond to the woods
  const route=[{x:G.x+3,y:G.y},{x:G.x,y:G.y},{x:C+9,y:C},{x:C+4,y:C-1},{x:C,y:C},{x:C-4,y:C+5}];
  console.log('setup', JSON.stringify({town:T.n, gate:G, glade, route}));
  await p.evaluate(gl=>{ setGameSpeed(1); ZOOM=1.4; jumpCameraToTile(gl.x,gl.y); selected=[]; toggleView3D(); }, glade);
  await p.waitForFunction(()=>povWorld(),null,{timeout:60000});
  const yawOut=Math.atan2(G.oy,G.ox)+Math.PI;      // (the camera on the town's side, looking out at the woods: the town behind it)
  const {shoot,settle}=await L.startCapture(p, path.join(L.OUT,'frames-walk'));
  await settle(30);
  const hero=glade.hero, mvHero=q=>p.evaluate(({id,q})=>withCommandContext(0,[id],()=>execUnitCommand({kind:'command',unitIds:[id],tileX:q.x,tileY:q.y,targetId:null,buildTargetId:null,followId:null})),{id:hero,q});
  // ---- Shot 1: the glade, just the villager (facing the town), its sheep and the trees; the eye button (the game's own,
  // grabbed off the page before the shot with her selected — the interface coming up mid-shot nudged the layout) is up
  // in the corner, and the pointer drifts to it and clicks: the camera glides in behind her ----
  await p.evaluate(id=>{ selected=[entitiesById.get(id)]; updateUI(); __pov3dCam.set({sky:true}); }, hero);   // (the sky: the trailer's, off in the game)
  for(let i=0;i<10;i++) await p.evaluate(()=>window.__vclock.step(33));
  const eyeBtn=await L.grabOverlay(p,'#eye-btn');
  if(eyeBtn) await p.evaluate(o=>{ const img=new Image(); img.src=o.src; window.__overlays=[{img,x:o.x,y:o.y,w:o.w,h:o.h,a:1,press:0}]; }, eyeBtn);
  for(let i=0;i<L.FPS*3;i++){ const t=i/L.FPS;
    await p.evaluate(({t,gl,yawOut,eb,id,sp})=>{
      if(!window.__eyed){ jumpCameraToTile(gl.x,gl.y); __pov3dCam.set({mode:'orbit', yaw:yawOut-0.35+t*0.05, pitch:0.5, dist:5.5-t*0.2}); }
      const sm=v=>{ v=Math.max(0,Math.min(1,v)); return v*v*(3-2*v); }, x0=innerWidth*0.55, y0=innerHeight*0.6, bx=eb?eb.x+eb.w/2:x0, by=eb?eb.y+eb.h/2:y0, e=sm((t-0.4)/1.4);
      const m={x:x0+(bx-x0)*e, y:y0+(by-y0)*e, a:t>2.6?Math.max(0,1-(t-2.6)/0.4):1, down:0};
      // (the click: in behind her first — into her eyes nearing the gate)
      const o=window.__overlays[0]; if(o) o.press=t>=1.9&&t<2.25?Math.sin((t-1.9)/0.35*Math.PI):0;
      if(t>=1.9){ m.down=Math.min(1,(t-1.9)/0.4); if(!window.__eyed){ window.__eyed=true; setGameSpeed(sp); eyeBtnClick(); __pov3dCam.set({chaseK:0.7, blend:2200, yawEye:Math.PI}); } }
      window.__cursor=m; }, {t,gl:glade,yawOut,eb:eyeBtn,id:hero,sp:SPEED});
    await shoot(); }
  await p.evaluate(()=>{ window.__cursor=null; window.__overlays=[]; });
  let leg=0; await mvHero(route[0]);
  // after the town: off to the woodline by the south lumber camp — driven as a player drives a steered villager (no
  // automatic work while steered): the chop order at the tree, Space held for stroke after stroke, Space let go with its
  // arms full, a walk to the camp, Space beside it to throw the load on the pile
  const {tree,camp}=await p.evaluate(C=>{ let best=null; for(let y=C+3;y<=C+13;y++) for(let x=C-16;x<=C-6;x++){ const t=map[y][x]; if(t.t!==TERRAIN.FOREST) continue;
      const d=Math.hypot(x-(C-9),y-(C+8)); if(!best||d<best.d) best={x,y,d}; }
    const lc=entities.filter(e=>e.btype==='LCAMP'&&e.team===0).sort((a,b)=>Math.hypot(a.x-best.x,a.y-best.y)-Math.hypot(b.x-best.x,b.y-best.y))[0];
    return {tree:best, camp:lc&&{id:lc.id,x:lc.x,y:lc.y}}; }, C);
  const space=(down)=>p.evaluate(d=>window.dispatchEvent(new KeyboardEvent(d?'keydown':'keyup',{key:' '})), down);
  let phase='walk', end=null, at=0; const CAP=L.FPS*(WALK+40);
  for(let i=0;i<CAP&&(end==null||i<end);i++){ const t=i/L.FPS;
    const st=await p.evaluate(({id,q,G,camp,phase})=>{ const h=entitiesById.get(id), c=__pov3dCam.get();
      // ---- Shot 3: nearing the gate, the glide into its eyes ----
      if(c.mode!=='eye'&&Math.hypot(h.x-G.x,h.y-G.y)<2.5) __pov3dCam.set({eye:true, blend:1800});
      // the view turns with the walk, slowly, toward a point a few tiles on (a path zigzags tile by tile); at work, to the
      // tree; nearing the camp with the load, and after, to the camp
      const P=h.path||[], toCamp=camp&&(phase==='haul'||phase==='throw'||phase==='landed')&&Math.hypot(camp.x-h.x,camp.y-h.y)<2.6;
      const a=toCamp?{x:camp.x,y:camp.y}:P.length?P[Math.min(3,P.length-1)]:(h.task==='chop'&&h.gatherX>=0?{x:h.gatherX,y:h.gatherY}:null);
      const f=a&&(a.x!==h.x||a.y!==h.y)?Math.atan2(a.y-h.y,a.x-h.x):null;
      if(f!=null){ let d=f-c.yawEye; d=Math.atan2(Math.sin(d),Math.cos(d)); __pov3dCam.set({yawEye:c.yawEye+d*(toCamp?0.15:0.05)}); }
      if(c.mode==='eye') __pov3dCam.set({fpPitch:c.fpPitch+((!P.length&&h.task==='chop'?-0.3:-0.12)-c.fpPitch)*0.05});
      return {near:Math.hypot(h.x-q.x,h.y-q.y)<1.6||!P.length, mode:c.mode, task:h.task, carrying:h.carrying, max:h.carryMax,
        atTree:h.task==='chop'&&!P.length&&h.gatherX>=0&&atGatherTile(h,h.gatherX,h.gatherY), atCamp:!!camp&&!P.length&&edgeDistToBuilding(h.x,h.y,entitiesById.get(camp.id))<=1.2}; }, {id:hero,q:route[leg],G,camp,phase});
    if(phase==='walk'&&st.near){ if(leg<route.length-1){ leg++; await mvHero(route[leg]); } else { phase='chop'; await mvHero(tree); } }
    // at work on its own (the game's gathering); arms full, it waits — walked to the camp's far side (off the woodcutters' lane)
    else if(phase==='chop'&&st.carrying>=st.max-0.01){ phase='haul';
      const to=await p.evaluate(({camp,id})=>{ const h=entitiesById.get(id); let best=null;
        for(let y=camp.y-1;y<=camp.y+1;y++) for(let x=camp.x-1;x<=camp.x+1;x++){ const t=map[y]&&map[y][x]; if(!t||t.occupied||t.t===TERRAIN.FOREST) continue; const d=-Math.hypot(x-h.x,y-h.y); if(!best||d<best.d) best={x,y,d}; }
        return best; }, {camp,id:hero});
      await mvHero(to); }
    // the drop-off, made a moment of: the game eased to normal speed beside the camp, Space — the load thrown on the pile
    // — and it stays, looking at the pile while the logs land
    else if(phase==='haul'&&st.atCamp){ phase='throw'; at=i; await p.evaluate(()=>setGameSpeed(1)); }
    else if(phase==='throw'&&i-at===Math.round(L.FPS*0.5)){ await space(true); await space(false); }
    else if(phase==='throw'&&st.carrying===0&&end==null){ phase='landed'; end=i+Math.round(L.FPS*5); }   // (long enough for the next woodcutter's throw too)
    if(i%L.FPS===0) console.log(t.toFixed(0), phase, st.mode, st.task, (st.carrying||0).toFixed(1));
    await shoot(); }
  console.log('legs', leg+1, '/', route.length);
  await b.close(); srv.close();
  L.encode(path.join(L.OUT,'frames-walk'), path.join(L.OUT,'walk.mp4')); console.log('ok');
})();
