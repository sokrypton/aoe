// Trailer capture library: a virtual clock drives the game's own loops one frame per capture; a compositor saves the
// visible view (2D canvas or the 3D world) with title cards and crossfades.
const fs=require('fs'), path=require('path'), {execSync}=require('child_process');
const { startServer, requireChromium, launchBrowser } = require('../lib/harness');
const FPS=30, DT=1000/FPS;
const OUT=path.join(__dirname,'out'); fs.mkdirSync(OUT,{recursive:true});   // (frames, scene clips, the cut: git-ignored)
const ease=t=>t<0?0:t>1?1:t*t*(3-2*t);
async function open({seed=31, fog=false, map='medium', dragon=false, players=2, init=null}={}){   // init: page globals set before the game loads
  const srv=await startServer('/index.html'); const base='http://127.0.0.1:'+srv.address().port; const b=await launchBrowser(requireChromium(),false);
  const ctx=await b.newContext({viewport:{width:1280,height:720},deviceScaleFactor:1.5}); const p=await ctx.newPage(); p.on('pageerror',e=>console.log('ERR',e.message));
  await p.addInitScript(()=>{
    const real=performance.now.bind(performance); let vt=0, manual=false, q=[], id=0;
    performance.now=()=> manual ? vt : (vt=real());
    window.requestAnimationFrame=cb=>{ q.push([++id,cb]); return id; };
    window.cancelAnimationFrame=i=>{ q=q.filter(x=>x[0]!==i); };
    const flush=t=>{ const cbs=q; q=[]; for(const [,cb] of cbs) cb(t); };
    setInterval(()=>{ if(!manual) flush(real()); },16);
    window.__vclock={ manual:()=>{ manual=true; }, step:ms=>{ vt+=ms; flush(vt); } };
  });
  if(init) await p.addInitScript(init);
  await p.goto(base+'/index.html?view=2d'); await p.waitForFunction(()=>{const x=document.getElementById('start-game-btn'); return x&&!x.disabled;},null,{timeout:30000});
  await p.evaluate(({seed,fog,players})=>{ window.playSound=()=>{}; window.__pendingMatchSeed=seed;
    const r=document.querySelector(`input[name="fogmode"][value="${fog?'fog':'open'}"]`); if(r) r.checked=true;
    const n=document.querySelector(`input[name="players"][value="${players}"]`); if(n) n.checked=true;   // (4: the menu's 2v2)
    onStartClicked(); window.__vclock.manual(); }, {seed,fog,players});
  // the virtual clock from the match's first tick (a real-time head start ran a different number of ticks each run, and
  // the AI diverged): the clock steps only until the match has started
  await p.waitForFunction(()=>{ if(!gameStarted) window.__vclock.step(1000/30); return gameStarted; },null,{timeout:30000,polling:50});
  await p.evaluate(()=>document.fonts.load('700 64px Cinzel'));
  await p.evaluate((fog)=>{
    window.showMsg=()=>{}; selected=[]; window.__cleanFrame=true;
    for(let t=0;t<NUM_TEAMS;t++) if(isPlayerTeam(t)) teamControllers[t]={type:'human'};   // nobody plays unless a scene says so
    // clear a rectangle to bare grass (before the 3D view opens: it builds its trees from the map)
    window.__clear=(x0,y0,w,h)=>{ for(let y=y0;y<y0+h;y++) for(let x=x0;x<x0+w;x++){ const t=map[y]&&map[y][x]; if(t&&!t.occupied){ t.t=TERRAIN.GRASS; t.res=0; t.amount=0; } } passabilityChangedAt(x0,y0,w,h); };
    window.__mk=(u,x,y,team,n=1,cols=4)=>{ const out=[]; for(let i=0;i<n;i++) out.push(createUnit(u,x+i%cols,y+Math.floor(i/cols),team)); return out; };
    window.__order=(units,x,y,targetId=null)=>{ const byTeam={}; units.forEach(u=>(byTeam[u.team]=byTeam[u.team]||[]).push(u));
      const tg=targetId!=null?entitiesById.get(targetId):null; if(tg){ x=tg.x; y=tg.y; }
      for(const t in byTeam) withCommandContext(+t, byTeam[t].map(u=>u.id), ()=>execUnitCommand({kind:'command',unitIds:byTeam[t].map(u=>u.id),tileX:x,tileY:y,targetId,buildTargetId:null,followId:null})); };
    // A town walled for the shot: a stone wall ringing its buildings (two tiles out), a gate in each side's middle,
    // towers on the corners, a Castle where one fits — laid by the game's own placement (complete, as the editor does).
    // __fortifyPlan(team): the steps (stone wall round the town two tiles out, a gate mid each side, towers on the
    // corners, a Castle near the Town Center); __fortifyPut lays one (false if the spot is taken right now) — a scene can
    // lay them a few a frame, so the wall goes up on camera. __fortify(team) lays them all at once.
    window.__fortifyPlan=(team,{castleOut=false}={})=>{
      const bs=entities.filter(e=>e.type==='building'&&e.team===team&&e.complete&&!isWallBtype(e.btype)&&!isGateBtype(e.btype));
      const tc=bs.find(e=>e.btype==='TC'); if(!tc) return [];
      const town=bs.filter(e=>Math.hypot(e.x-tc.x,e.y-tc.y)<18);
      let x0=Math.min(...town.map(e=>e.x))-2, y0=Math.min(...town.map(e=>e.y))-2, x1=Math.max(...town.map(e=>e.x+(e.w||BLDGS[e.btype].w)))+1, y1=Math.max(...town.map(e=>e.y+(e.h||BLDGS[e.btype].h)))+1;
      // a side within EDGE tiles of the map's edge isn't built: the edge closes it (a narrow lane between the wall and the
      // edge jams whoever routes down it — trade carts piled up there)
      const EDGE=6, open={w:x0<=EDGE, n:y0<=EDGE, e:x1>=MAP-1-EDGE, s:y1>=MAP-1-EDGE};
      x0=open.w?0:x0; y0=open.n?0:y0; x1=open.e?MAP-1:x1; y1=open.s?MAP-1:y1;
      // the ring's line cleared (trees, ore and bushes on it go; buildings stay — the wall stops at them); walked round
      const ring=[]; if(!open.n) for(let x=x0;x<=x1;x++) ring.push([x,y0]); if(!open.e) for(let y=y0+1;y<=y1;y++) ring.push([x1,y]);
      if(!open.s) for(let x=x1-1;x>=x0;x--) ring.push([x,y1]); if(!open.w) for(let y=y1-1;y>y0;y--) ring.push([x0,y]);
      for(const [x,y] of ring){ const t=map[y][x]; if(!t.occupied&&t.t!==TERRAIN.WATER){ t.t=TERRAIN.GRASS; t.res=0; t.amount=0; } }
      passabilityChangedAt(x0,y0,x1-x0+1,y1-y0+1);
      const gates=[[!open.n,(x0+x1)>>1,y0],[!open.s,(x0+x1)>>1,y1],[!open.w,x0,(y0+y1)>>1],[!open.e,x1,(y0+y1)>>1]].filter(g=>g[0]).map(([,x,y])=>['SGATE',x,y]);
      const towers=[[x0,y0,open.n||open.w],[x1,y0,open.n||open.e],[x0,y1,open.s||open.w],[x1,y1,open.s||open.e]].filter(c=>!c[2]).map(([x,y])=>['TOWER',x,y]);
      return [...ring.map(([x,y])=>['SWALL',x,y]), ...gates, ...towers, ['CASTLE',tc.x,tc.y,{x0,y0,x1,y1,out:castleOut}]];
    };
    window.__fortifyPut=(team,[bt,x,y,box])=>{
      const put=(bt,x,y)=>{ if(!canPlace(bt,x,y,team,true,true)) return null; const b=commitBuildingPlacement(bt, resolveBuildingPlacement(bt,x,y,team), team, true); if(b) b.hp=b.maxHp; return b; };
      if(bt!=='CASTLE') return !!put(bt,x,y);
      if(entities.some(e=>e.btype==='CASTLE'&&e.team===team)) return true;
      // castleOut: just outside the wall, on the side facing the map's middle — or castleOut {dx,dy}, that way (its
      // footprint clear of the ring by a tile)
      if(box.out){ const cx0=(box.x0+box.x1)/2, cy0=(box.y0+box.y1)/2, mx=box.out.dx!=null?box.out.dx:MAP/2-cx0, my=box.out.dy!=null?box.out.dy:MAP/2-cy0, hx=(box.x1-box.x0)/2+4, hy=(box.y1-box.y0)/2+4;
        const s=Math.min(hx/Math.max(1e-6,Math.abs(mx)), hy/Math.max(1e-6,Math.abs(my))), px=Math.round(cx0+mx*s)-2, py=Math.round(cy0+my*s)-2;
        const clear=(cx,cy)=>cx+4<=box.x0-1||cx>=box.x1+2||cy+4<=box.y0-1||cy>=box.y1+2;
        for(let r=0;r<10;r++) for(let a=0;a<Math.max(1,r*8);a++){ const cx=Math.round(px+Math.cos(a/Math.max(1,r*8)*6.283)*r), cy=Math.round(py+Math.sin(a/Math.max(1,r*8)*6.283)*r);
          if(clear(cx,cy)&&put('CASTLE',cx,cy)) return true; }
        return false; }
      for(let r=3;r<12;r++) for(let a=0;a<16;a++){ const cx=Math.round(x+Math.cos(a/16*6.283)*r), cy=Math.round(y+Math.sin(a/16*6.283)*r);
        if(cx>box.x0+1&&cy>box.y0+1&&cx+4<box.x1&&cy+4<box.y1&&put('CASTLE',cx,cy)) return true; }
      return false; };
    window.__fortify=(team)=>{ let n=0; for(const st of __fortifyPlan(team)) if(__fortifyPut(team,st)) n++;
      for(const e of entities) if(e.type==='building'&&e.team===team) e.hp=e.maxHp; return n; };
    // no wildlife in the shot unless the scene stars it (a sleeping dragon by a battle reads as a bug)
    window.__dropWild=(keepDragon)=>{ const gone=new Set(entities.filter(e=>e.utype==='bear'||(e.utype==='dragon'&&!keepDragon)).map(e=>e.id));
      entities=entities.filter(e=>!gone.has(e.id)); gone.forEach(id=>entitiesById.delete(id)); if(typeof corpses!=='undefined') corpses=corpses.filter(c=>c.utype!=='bear'); };
  }, fog);
  await p.evaluate(d=>window.__dropWild(d), dragon);
  return {b,srv,p};
}
async function startCapture(p, out){
  fs.rmSync(out,{recursive:true,force:true}); fs.mkdirSync(out,{recursive:true});
  await p.evaluate(()=>{
    const st=document.createElement('style'); st.id='__hide'; document.head.appendChild(st);
    window.__keep=()=>{ document.querySelectorAll('[data-keep]').forEach(e=>e.removeAttribute('data-keep'));
      const keep=[byId('game'), window.__glc].filter(Boolean);
      keep.forEach(k=>{ for(let el=k; el && el!==document.body; el=el.parentElement) el.setAttribute('data-keep',''); });
      st.textContent='body *:not([data-keep]){visibility:hidden!important} [data-keep]{visibility:visible!important}'; };
    window.__keep();
    window.__vclock.manual();
    const out=document.createElement('canvas'); out.width=byId('game').width; out.height=byId('game').height; const X2=out.getContext('2d');
    const hold=document.createElement('canvas'); hold.width=out.width; hold.height=out.height;
    window.__card=null; window.__xf=null; window.__cursor=null; window.__overlays=[];
    window.__snap=()=>{ hold.getContext('2d').drawImage(out,0,0); window.__xf={a:1}; };
    window.__frame=(ms)=>{
      window.__vclock.step(ms);
      if(!window.__glc && window.povWorld && povWorld()){ window.__glc=document.querySelector('canvas[data-engine]'); if(window.__glc) window.__keep(); }
      const src=(window.povWorld&&povWorld()&&window.__glc)?window.__glc:byId('game');
      // (to cover the frame at its own proportions: the 3D canvas sits under the top bar — stretched to fill, it was 5% tall)
      const k=Math.max(out.width/src.width, out.height/src.height), dw=src.width*k, dh=src.height*k;
      X2.setTransform(1,0,0,1,0,0); X2.globalAlpha=1; X2.fillStyle='#000'; X2.fillRect(0,0,out.width,out.height); X2.drawImage(src,(out.width-dw)/2,(out.height-dh)/2,dw,dh);
      if(window.__xf&&window.__xf.a>0){ X2.globalAlpha=window.__xf.a; X2.drawImage(hold,0,0); X2.globalAlpha=1; }
      const c=window.__card, s=out.width/innerWidth;
      if(c){ X2.save(); X2.setTransform(s,0,0,s,0,0); const w=innerWidth, h=innerHeight;
        if(c.black){ X2.fillStyle=`rgba(8,6,4,${c.black})`; X2.fillRect(0,0,w,h); }
        X2.globalAlpha=c.a||0; X2.textAlign='center'; X2.textBaseline='middle';
        if(c.title){ X2.font='700 76px Cinzel, Georgia, serif'; X2.fillStyle='#f3d98b'; X2.shadowColor='rgba(0,0,0,.8)'; X2.shadowBlur=18; X2.fillText(c.text,w/2,h/2-(c.sub?24:0));
          if(c.sub){ X2.font='600 26px Cinzel, Georgia, serif'; X2.fillStyle='#f6e7bf'; X2.shadowBlur=8; X2.fillText(c.sub,w/2,h/2+42); }
          if(c.url){ X2.font='600 22px Inter, sans-serif'; X2.fillStyle='#d9c9a0'; X2.fillText(c.url,w/2,h/2+84); } }
        else if(c.text){ const y=h*0.84; X2.font='700 40px Cinzel, Georgia, serif'; const tw=X2.measureText(c.text).width;
          X2.fillStyle='rgba(20,12,4,.55)'; X2.fillRect(w/2-tw/2-34,y-38,tw+68,76); X2.fillStyle='#f6e7bf'; X2.shadowColor='rgba(0,0,0,.7)'; X2.shadowBlur=8; X2.fillText(c.text,w/2,y+2); }
        X2.restore(); }
      // interface images over the view (window.__overlays [{img, x, y, w, h, a, press}], CSS px): a real button, grabbed
      // from the page (the capture hides the interface) — press 0..1 pushes it in
      for (const o of (window.__overlays || [])) if (o.img && o.img.complete && (o.a == null || o.a > 0)) { X2.save(); X2.setTransform(s,0,0,s,0,0); X2.globalAlpha = o.a == null ? 1 : o.a;
        const k = 1 - 0.08 * (o.press || 0), cx = o.x + o.w / 2, cy = o.y + o.h / 2; X2.drawImage(o.img, cx - o.w * k / 2, cy - o.h * k / 2, o.w * k, o.h * k);
        if (o.press) { X2.globalAlpha = 0.18 * o.press; X2.fillStyle = '#000'; X2.fillRect(cx - o.w * k / 2, cy - o.h * k / 2, o.w * k, o.h * k); } X2.restore(); }
      // a mouse pointer (window.__cursor {x, y, down, a}, CSS px): an arrow, a ring as it clicks
      const m=window.__cursor; if(m&&m.a>0){ X2.save(); X2.setTransform(s,0,0,s,0,0); X2.globalAlpha=m.a; X2.translate(m.x,m.y);
        if(m.down){ X2.strokeStyle='rgba(255,240,200,.9)'; X2.lineWidth=2; X2.beginPath(); X2.arc(0,0,8+m.down*14,0,6.283); X2.globalAlpha=m.a*(1-m.down); X2.stroke(); X2.globalAlpha=m.a; }
        X2.beginPath(); X2.moveTo(0,0); X2.lineTo(0,22); X2.lineTo(5.5,17); X2.lineTo(9.5,26); X2.lineTo(13,24.5); X2.lineTo(9,16); X2.lineTo(16,16); X2.closePath();
        X2.fillStyle='#fff'; X2.strokeStyle='#111'; X2.lineWidth=1.5; X2.shadowColor='rgba(0,0,0,.5)'; X2.shadowBlur=4; X2.fill(); X2.shadowBlur=0; X2.stroke(); X2.restore(); }
      return out.toDataURL('image/jpeg',0.93).slice(23);
    };
  });
  let n=0;
  const shoot=async(ms=DT)=>{ const d=await p.evaluate(ms=>window.__frame(ms), ms); fs.writeFileSync(path.join(out,`f${String(n++).padStart(5,'0')}.jpg`),Buffer.from(d,'base64')); return n; };
  const settle=async(frames,ms=DT)=>p.evaluate(({frames,ms})=>{ for(let i=0;i<frames;i++) window.__vclock.step(ms);
    if(!window.__glc && window.povWorld && povWorld()){ window.__glc=document.querySelector('canvas[data-engine]'); if(window.__glc) window.__keep(); } },{frames,ms});   // (the 3D canvas found before the first frame)
  return {shoot, settle, count:()=>n};
}
// a card's alpha over [a, z] seconds with 0.4 s fades
const cardAt=(t,a,z,f=0.4)=>ease((t-a)/f)*(1-ease((t-(z-f))/f));
function encode(dir, file){
  execSync(`ffmpeg -y -loglevel error -framerate ${FPS} -i ${dir}/f%05d.jpg -c:v libx264 -preset slow -crf 18 -pix_fmt yuv420p -movflags +faststart ${file}`);
  execSync(`ffmpeg -y -loglevel error -i ${file} -vf "select='not(mod(n\\,15))',scale=320:-1,tile=6x6" -frames:v 1 ${file.replace(/\.mp4$/,'-sheet.jpg')}`);
}
// A page element (the interface the capture hides) as an overlay image at its own place: the hiding lifted for the grab.
async function grabOverlay(p, sel){
  const r = await p.evaluate(sel => { const st = document.getElementById('__hide'), t = st.textContent; st.textContent = ''; window.__hideWas = t;
    const el = document.querySelector(sel); if (!el) return null; const b = el.getBoundingClientRect(); return { x: b.left, y: b.top, w: b.width, h: b.height }; }, sel);
  if (!r || !r.w) { await p.evaluate(() => { document.getElementById('__hide').textContent = window.__hideWas; }); return null; }
  const png = await (await p.$(sel)).screenshot({ omitBackground: true });
  await p.evaluate(() => { document.getElementById('__hide').textContent = window.__hideWas; });
  return { ...r, src: 'data:image/png;base64,' + png.toString('base64') };
}
module.exports={open,startCapture,encode,grabOverlay,ease,cardAt,FPS,DT,OUT};
