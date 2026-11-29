// The trailer in one take: a 2v2 (allies trade: Trade Carts) played fast from the first villagers, no text or cuts, the
// camera on our Town Center the whole way — sweeping round its front (screen-down in 2D: +x+y), panned right at first
// (the first house and mill), pulling out as the town grows and the wall goes up (a Castle just outside it, in frame).
// Staged in frame: extra Trade Carts, enemy waves at our gates in turn. At the end the game slows
// and the dragon flies across the front of the town, breathing fire as it passes: a teaser, and the take ends.
// SEED=n picks the match (repeatable: the capture's clock drives it from tick 0); DRY=1 plays it with no 3D or frames.
const L=require('./lib'), path=require('path');
// PREVIEW=a-b: played with no 3D up to second a, then every 6th frame of a..b shot to out/preview.jpg (a quick look)
const SEED=+(process.env.SEED||31), PV=process.env.PREVIEW?process.env.PREVIEW.split('-').map(Number):null, DRY=!!process.env.DRY||!!PV;
const SPEED=[[0,2],[2,2],[8,32]];      // [video s, extra sim ticks a frame]
const YAW_OFF=+(process.env.YAW_OFF||-0.7);   // (behind the first wave: how far round to its right — left keeps the map edge out of frame)
const lerpT=(K,t)=>{ for(let i=1;i<K.length;i++) if(t<=K[i][0]){ const [a,va]=K[i-1],[b,vb]=K[i], k=L.ease((t-a)/(b-a)); return va+(vb-va)*k; } return K[K.length-1][1]; };
const WALL_TICK=27000, CART_TICK=38000, ATTACKS=[34000,36800,39000], T_DRAGON=+(process.env.T_DRAGON||48), DRAGON_SPEED=0.5, T_SLOW=2, T_PASS=4.5;
(async()=>{ const {b,srv,p}=await L.open({players:4, dragon:true, seed:SEED});
  await p.evaluate(()=>{
    for(let t=0;t<NUM_TEAMS;t++) teamControllers[t]={type:'ai',difficulty:'hard'};
    const tc=entities.find(e=>e.btype==='TC'&&e.team===0);
    setGameSpeed(1); ZOOM=1.6; jumpCameraToTile(tc.x+2,tc.y+2);
  });
  if(!DRY){ await p.evaluate(()=>toggleView3D()); await p.waitForFunction(()=>povWorld(),null,{timeout:60000}); }
  const {shoot,settle}=DRY?{shoot:()=>p.evaluate(ms=>window.__vclock.step(ms),L.DT), settle:f=>p.evaluate(({f,ms})=>{ for(let i=0;i<f;i++) window.__vclock.step(ms); },{f,ms:L.DT})}:await L.startCapture(p, path.join(L.OUT,'frames-oner'));
  await settle(60);
  const T_END=T_DRAGON+T_SLOW+T_PASS; let home=null, castle=null, T_CASTLE=null, w3=null, T_W3=null;
  let pv=null;
  for(let i=0;i<L.FPS*T_END;i++){ const t=i/L.FPS;
    if(PV&&t>=PV[1]) break;
    if(PV&&!pv&&t>=PV[0]){ await p.evaluate(()=>toggleView3D()); await p.waitForFunction(()=>povWorld(),null,{timeout:60000});
      pv=await L.startCapture(p, path.join(L.OUT,'frames-preview')); await pv.settle(20); }
    const dk=L.ease((t-T_DRAGON)/T_SLOW), n=lerpT(SPEED,t)*(1-dk)+DRAGON_SPEED*dk;   // (full speed till the dragon)
    // the camera's yaw: sweeping round the town's front — and, for the first wave (the Castle side), swung round behind it
    // (a little to its right), looking along its charge at the town: eased in over 3 s, held as it strikes, eased back out
    // over 4 s into the dragon's slow-down
    const pw=T_W3==null?0:L.ease((t-T_W3)/3)*(1-L.ease((t-T_W3-7)/4)), yB=Math.PI/4+0.6*Math.sin(t*0.1);
    const yA=w3?Math.atan2(w3.sy-w3.gy,w3.sx-w3.gx)+YAW_OFF:yB, yawNow=yB+(((yA-yB+Math.PI)%(2*Math.PI)+2*Math.PI)%(2*Math.PI)-Math.PI)*pw;
    const st=await p.evaluate(({n,WALL_TICK,CART_TICK,ATTACKS,dragon,slow,yaw})=>{
      window.__card=null; gamePaused=slow;   // (slowed for the dragon: the ticks are only these — the page's own loop added one now and then, and it stepped unevenly)
      const k=Math.round(n); for(let j=0;j<k&&!gameOver;j++) update();
      // the wall: planned once the town has spread, laid a few pieces a frame (a taken spot is tried again later)
      if(tick>=WALL_TICK&&!window.__wq) window.__wq=__fortifyPlan(0,{castleOut:{dx:1,dy:0}});   // (east: the frame's lower right)
      if(window.__wq&&__wq.length){ for(let j=0;j<3&&__wq.length;j++){ const s=__wq.shift(); if(!__fortifyPut(0,s)&&(s.tries=(s.tries||0)+1)<40) __wq.push(s); } }
      const tc=entities.find(e=>e.btype==='TC'&&e.team===0&&e.hp>0); if(tc) window.__home={x:tc.x+2,y:tc.y+2};
      const home=window.__home;
      // trade, staged busier: once our Market and our ally's stand, a cart a second from ours (up to 6), on the route
      // the game gives a cart rallied onto a foreign Market
      const mk=entities.find(e=>e.btype==='MARKET'&&e.team===0&&e.complete&&e.hp>0), amk=entities.find(e=>e.btype==='MARKET'&&e.team!==0&&sameSide(e.team,0)&&e.complete&&e.hp>0);
      if(tick>=CART_TICK&&mk&&amk&&(window.__carts||0)<6&&tick>=(window.__cartAt||0)){ window.__carts=(window.__carts||0)+1; window.__cartAt=tick+4*TPS;
        const c=createUnit('tradecart',mk.x+1,mk.y+(BLDGS.MARKET.h||3),0); c.tradeDestId=amk.id; c.tradeHomeId=mk.id; c.tradePhase='toDest'; pathToContact(c,amk); }
      // the attacks, staged in frame: a wave at a gate not yet attacked (tick ATTACKS[i]), marching in from outside it —
      // on the line out from our Town Center — at the gate, then the Town Center; their towns stop playing (their AI
      // would recall them)
      const foeTeams=[...Array(NUM_TEAMS).keys()].filter(t=>!sameSide(t,0)), W=window.__waves||(window.__waves=[]);
      if(home&&W.length<ATTACKS.length&&tick>=ATTACKS[W.length]){ const wi=W.length; if(!wi) for(const t of foeTeams) teamControllers[t]={type:'human'};
        const gates=entities.filter(e=>e.team===0&&e.hp>0&&isGateBtype(e.btype)).sort((a,b)=>(b.x-a.x)||a.id-b.id), g=gates.find(e=>!W.some(w=>w.gate===e.id))||gates[0];   // (one not yet attacked)
        let dx=(g?g.x:home.x+12)-home.x, dy=(g?g.y:home.y)-home.y; const dl=Math.hypot(dx,dy)||1; dx/=dl; dy/=dl;
        const sx=Math.round(Math.max(4,Math.min(MAP-5,(g?g.x:home.x)+dx*14))), sy=Math.round(Math.max(4,Math.min(MAP-5,(g?g.y:home.y)+dy*14)));
        const ids=[]; let i=0; for(const [u,nn] of [['knight',12],['militia',14],['spearman',8],['archer',10],['ram',wi===ATTACKS.length-1?3:2]]) for(let j=0;j<nn;j++,i++){ const t=foeTeams[i%foeTeams.length];
          for(let r=0;r<40;r++){ const x=sx+((i*7+r*3)%9)-4, y=sy+((i*5+r*7)%11)-5, tl=map[y]&&map[y][x];
            if(tl&&!tl.occupied&&!tl.res&&tl.t===TERRAIN.GRASS&&tilePassable(x,y)){ ids.push(createUnit(u,x,y,t).id); break; } } }
        if(g) g.hp=Math.min(g.hp,g.maxHp*0.25);
        W.push({gate:g&&g.id,ids,sx,sy,gx:g?g.x:home.x,gy:g?g.y:home.y}); }
      if(W.length&&tick%10===0){ const tcE=entities.find(e=>e.btype==='TC'&&e.team===0&&e.hp>0);
        for(const w of W){ const g=w.gate!=null&&entitiesById.get(w.gate), aim=g&&g.hp>0?g:tcE; if(!aim) continue;
          const idle=w.ids.map(id=>entitiesById.get(id)).filter(e=>e&&e.hp>0&&!e.target&&!(e.path&&e.path.length));
          if(idle.length) __order(idle,0,0,aim.id); } }
      // the dragon: across the front of the town, screen left to right — between the camera and the Town Center (camera
      // side (cos yaw, sin yaw), screen-right (sin yaw, -cos yaw)); breathing fire the length of the town
      const d=entities.find(e=>e.utype==='dragon');
      if(dragon&&!window.__drag&&d){ const cl=v=>Math.max(1,Math.min(MAP-2,v)), rx=Math.sin(yaw), ry=-Math.cos(yaw), cx=home.x+Math.cos(yaw)*6, cy=home.y+Math.sin(yaw)*6;
        d.x=cl(cx-rx*20); d.y=cl(cy-ry*20);   // (out of frame: it flies in)
        d.fromX=d.x; d.fromY=d.y; d.faceAng=Math.atan2(ry,rx);
        d.team=1; d.rideLeft=T30(99999); d.eatLeft=undefined; d.homing=false; d.awake=true; d.target=null; d.flyTarget=undefined; clearUnitPath(d);
        d.flyX=cl(cx+rx*20); d.flyY=cl(cy+ry*20); window.__drag={x:d.x,y:d.y}; }
      if(window.__drag&&d){ d.hp=d.maxHp; d.flyTarget=undefined;
        // (breathing the whole way across, gust on gust — each breath played most of the way before the next: re-breathed
        // every few ticks its thrust restarted and the body shook — burning who it meets)
        if(tick>=(__drag.next||0)){ __drag.next=tick+12; dragonBreath(d); }
        d.atkCooldown=Math.max(d.atkCooldown,10); }
      const cs=entities.find(e=>e.btype==='CASTLE'&&e.team===0&&e.hp>0);
      // (the first wave, for the camera: where it came from, its gate, and where its living are now)
      const lw=W.length?W[0]:null, alive=lw?lw.ids.map(id=>entitiesById.get(id)).filter(e=>e&&e.hp>0):[];
      const w3=lw?{sx:lw.sx,sy:lw.sy,gx:lw.gx,gy:lw.gy,cx:alive.length?alive.reduce((t,e)=>t+e.x,0)/alive.length:lw.gx,cy:alive.length?alive.reduce((t,e)=>t+e.y,0)/alive.length:lw.gy}:null;
      return {w3, castle:cs?{x:cs.x+2,y:cs.y+2}:null, home, tick, walls:entities.filter(e=>e.team===0&&e.hp>0&&(isWallBtype(e.btype)||isGateBtype(e.btype))).length, castles:entities.filter(e=>e.team===0&&e.btype==='CASTLE'&&e.hp>0).length,
        carts:entities.filter(e=>e.utype==='tradecart'&&e.team===0&&e.hp>0).length, teams:[0,1,2,3].map(t=>entities.filter(e=>e.team===t&&e.type==='building'&&e.hp>0).length)};
    }, {n, WALL_TICK, CART_TICK, ATTACKS, dragon:t>=T_DRAGON+T_SLOW, slow:t>=T_DRAGON, yaw:yawNow});
    if(i%300===0) console.log(t.toFixed(0)+'s','tick',st.tick,'buildings',st.teams.join('/'),'walls',st.walls,'castles',st.castles,'carts',st.carts);
    home=st.home||home; if(st.castle&&T_CASTLE==null){ T_CASTLE=t; castle=st.castle; } if(st.w3){ w3=st.w3; if(T_W3==null) T_W3=t; }
    // the camera: on our Town Center; panned right at the start (screen-right is (sin yaw, -cos yaw))
    // (distance and height: out as the town grows; lower and nearer behind the first wave; in for the dragon)
    const yaw=yawNow, grow=L.ease((t-2)/22), dB=11+grow*14, d1=dB+(13-dB)*pw, dist=d1+(12-d1)*dk, pB=0.5+grow*0.12, pitch=pB+(0.4-pB)*pw,
      pr=4*(1-L.ease((t-6)/18));
    // …and, once the Castle stands, centred halfway to it (it and the east gate in frame)
    const ck=T_CASTLE==null?0:0.5*L.ease((t-T_CASTLE)/6), fx=castle?home.x+(castle.x-home.x)*ck:home.x, fy=castle?home.y+(castle.y-home.y)*ck:home.y;
    // (for the dragon: onto its line across the front of the town — home + camera side × 6 — so it crosses mid-frame)
    const dk2=L.ease((t-T_DRAGON)/T_SLOW), lx=home.x+Math.cos(yaw)*6, ly=home.y+Math.sin(yaw)*6;
    // (the first wave: on it, a little toward its gate)
    const bx=fx+Math.sin(yaw)*pr, by=fy-Math.cos(yaw)*pr, wx=w3?w3.cx*0.75+w3.gx*0.25:bx, wy=w3?w3.cy*0.75+w3.gy*0.25:by, gx0=bx+(wx-bx)*pw, gy0=by+(wy-by)*pw;
    const goal={x:gx0*(1-dk2)+lx*dk2, y:gy0*(1-dk2)+ly*dk2};
    await p.evaluate(({goal,yaw,dist,pitch})=>{ const c=window.__cf||(window.__cf={x:goal.x,y:goal.y}); c.x+=(goal.x-c.x)*0.03; c.y+=(goal.y-c.y)*0.03;
      jumpCameraToTile(c.x,c.y); __pov3dCam.set({yaw,pitch,dist,mode:'orbit'}); }, {goal,yaw,dist,pitch});
    if(pv&&i%6===0) await pv.shoot(); else await shoot(); }
  if(PV){ await b.close(); srv.close(); require('child_process').execSync(`ffmpeg -loglevel error -y -framerate 1 -i ${path.join(L.OUT,'frames-preview')}/f%05d.jpg -vf "scale=400:-1,tile=6x${Math.ceil((PV[1]-PV[0])*5/6)}" -frames:v 1 ${path.join(L.OUT,'preview.jpg')}`); console.log('preview done'); return; }
  if(process.env.DUMP) console.log(await p.evaluate(()=>JSON.stringify({home:window.__home, castle:entities.filter(e=>e.btype==='CASTLE'&&e.hp>0).map(e=>({team:e.team,x:e.x,y:e.y})), mk:entities.filter(e=>e.btype==='MARKET').map(e=>({team:e.team,x:e.x,y:e.y})), carts:entities.filter(e=>e.utype==='tradecart'&&e.hp>0).map(e=>({id:e.id,team:e.team,x:+e.x.toFixed(1),y:+e.y.toFixed(1),path:e.path&&e.path.length,carry:e.carrying}))})));
  await b.close(); srv.close(); if(DRY){ console.log('dry done'); return; }
  L.encode(path.join(L.OUT,'frames-oner'), path.join(L.OUT,'oner.mp4')); console.log('ok');
})();
