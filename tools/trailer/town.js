// A town laid out by hand for the walk-through (walk.js), the way a player builds one: no AI — every unit given its
// job once and the game's own rules keep them at it (farmers farm, woodcutters and miners chop, mine and haul to their
// camps, builders build, carts trade, the Town Center and Barracks train). Team 0's own start is cleared away; the
// town stands mid-map (C).
//
//   ▓▓ woodline (the town's west side: no wall there) — lumber camps on its edge, woodcutters chopping in
//   ▓▓   stone ⛏   gold ⛏         ┌── north wall (a jog) ──┐
//   ▓▓   houses    [Market]         [Castle]     ← the front: Castle, Barracks and the army by the east gate
//   ▓▓  farms[TC]farms  · plaza · ═══ the street ═══ E gate → trail → the glade (the walk's start)
//   ▓▓   farms       Mill+farms   army  [Barracks]   a tower going up
//   ▓▓   houses along the south wall ─── S gate
async function buildTown(p, {C=45}={}){
  return p.evaluate(C=>{
    for(let t=0;t<NUM_TEAMS;t++) teamControllers[t]={type:'human'};
    // ---- clear: team 0's start gone, the town's square to bare grass (gaia's resources and animals off it too) ----
    const R=26, inBox=e=>e.x>=C-R&&e.x<C+R&&e.y>=C-R&&e.y<C+R;
    const gone=new Set(entities.filter(e=>e.team===0||(e.type==='unit'&&inBox(e))).map(e=>e.id));
    entities=entities.filter(e=>!gone.has(e.id)); gone.forEach(id=>entitiesById.delete(id)); corpses=[];
    for(let y=0;y<MAP;y++) for(let x=0;x<MAP;x++){ const t=map[y][x]; if(t.occupied!=null&&gone.has(t.occupied)) t.occupied=null; }
    for(let y=C-R;y<C+R;y++) for(let x=C-R;x<C+R;x++){ const t=map[y]&&map[y][x]; if(t&&!t.occupied) map[y][x]={t:TERRAIN.GRASS,res:0,occupied:null}; }
    passabilityChangedAt(0,0,MAP,MAP);
    teamAge[0]=2; Object.assign(resources[0],{food:20000,wood:20000,gold:20000,stone:20000});
    let seed=C*7+3; const rnd=()=>{ seed=(seed*16807)%2147483647; return seed/2147483647; };
    const put=(bt,x,y,complete=true)=>{ if(!canPlace(bt,x,y,0,true,true)) return null; const b=commitBuildingPlacement(bt,resolveBuildingPlacement(bt,x,y,0),0,complete); if(b&&complete) b.hp=b.maxHp; return b; };
    const unit=(u,x,y)=>createUnit(u,x,y,0);
    const order=(units,o)=>{ units=units.filter(Boolean); if(units.length) withCommandContext(0,units.map(u=>u.id),()=>execUnitCommand({kind:'command',unitIds:units.map(u=>u.id),tileX:o.x,tileY:o.y,targetId:o.target||null,buildTargetId:o.build||null,followId:null})); };
    const tile=(x,y,t,res)=>{ if(map[y]&&map[y][x]&&!map[y][x].occupied) map[y][x]={t,res,occupied:null}; };
    const free=(x,y)=>{ const t=map[y]&&map[y][x]; return t&&!t.occupied&&t.t===TERRAIN.GRASS&&!entities.some(e=>e.type==='unit'&&e.hp>0&&e.x===x&&e.y===y); };
    // ---- the land: the woodline (thick, ragged edge), the gold and stone by the north wall, woods round the outside ----
    for(let y=C-24;y<C+22;y++) for(let x=C-26;x<C-8;x++){ const edge=C-11+Math.round(Math.sin(y*0.7)*1.2+Math.sin(y*0.23)*1.5); if(x<=edge&&rnd()<0.96) tile(x,y,TERRAIN.FOREST,100); }
    for(let y=C-24;y<C-17;y++) for(let x=C-10;x<C+24;x++) if(rnd()<0.85) tile(x,y,TERRAIN.FOREST,100);
    for(let y=C+17;y<C+23;y++) for(let x=C-10;x<C+24;x++) if(rnd()<0.85) tile(x,y,TERRAIN.FOREST,100);
    for(const [x,y] of [[C+1,C-15],[C+2,C-15],[C+3,C-15],[C+1,C-14],[C+2,C-14],[C+3,C-14],[C+2,C-13]]) tile(x,y,TERRAIN.GOLD,800);
    for(const [x,y] of [[C-6,C-15],[C-5,C-15],[C-4,C-15],[C-6,C-14],[C-5,C-14]]) tile(x,y,TERRAIN.STONE,350);
    passabilityChangedAt(C-R,C-R,2*R,2*R);
    // ---- the wall: stone, from the woodline round to the woodline again, a jog in the north side; gates E, N, S ----
    const run=(ax,ay,bx,by)=>{ const dx=Math.sign(bx-ax), dy=Math.sign(by-ay); for(let x=ax,y=ay;;x+=dx,y+=dy){ put('SWALL',x,y); if(x===bx&&y===by) break; } };
    const V=[[C-9,C-16],[C+7,C-16],[C+7,C-12],[C+16,C-12],[C+16,C+10],[C+11,C+10],[C+11,C+15],[C-9,C+15]];
    for(let i=0;i<V.length-1;i++) run(...V[i],...V[i+1]);
    put('SGATE',C+16,C); put('SGATE',C-2,C-16); put('SGATE',C+1,C+15);
    for(const [x,y] of [[C+7,C-16],[C+16,C-12],[C+16,C+10],[C+11,C+15]]) put('TOWER',x,y);
    // ---- the town ----
    const tc=put('TC',C-3,C-1);
    // farms hugging the Town Center (its drop-off), the front (east) side left open for the street
    const farms=[]; for(const [x,y] of [[C-5,C-3],[C-3,C-3],[C-1,C-3],[C-5,C+3],[C-3,C+3],[C-1,C+3],[C-5,C-1],[C-5,C+1]]){ const f=put('FARM',x,y); if(f) farms.push(f); }
    // a Mill south-east of it, ringed by farms
    const mill=put('MILL',C+4,C+8);
    for(const [x,y] of [[C+2,C+6],[C+4,C+6],[C+6,C+6],[C+2,C+8],[C+6,C+8],[C+2,C+10],[C+4,C+10],[C+6,C+10]]){ const f=put('FARM',x,y); if(f) farms.push(f); }
    // berries on the woodline's edge, a Mill beside them, sheep penned by it
    for(let y=C-4;y<=C-1;y++) for(let x=C-8;x<=C-7;x++) tile(x,y,TERRAIN.BERRIES,125);
    passabilityChangedAt(C-8,C-4,2,4);
    const mill2=put('MILL',C-8,C+2);
    put('TOWER',C-7,C-6);
    const market=put('MARKET',C+3,C-8);
    const castle=put('CASTLE',C+10,C-10);
    const barracks=put('BARRACKS',C+12,C+5);
    const lc=[put('LCAMP',C-8,C-9), put('LCAMP',C-8,C+8)], mc=[put('MCAMP',C+4,C-13), put('MCAMP',C-4,C-13)];
    // houses: clusters against the walls and the woodline, a little ragged (no two rows alike)
    for(const [x0,y0,n] of [[C-9,C+12,7],[C-8,C+10,4],[C+3,C+13,5],[C+13,C+12,0],[C-9,C-14,3],[C+8,C-14,0],[C+14,C-1,0],[C+14,C+2,0],[C-2,C-11,4],[C-1,C+8,0]])
      for(let i=0;i<n;i++) put('HOUSE',x0+i+(rnd()<0.3?1:0),y0+(rnd()<0.35?1:0));
    for(const [x,y] of [[C+14,C-3],[C+14,C+3],[C+9,C+12],[C+10,C+13],[C+13,C-6],[C+14,C-8],[C+6,C-14],[C-1,C+12],
                        [C-6,C-9],[C-5,C-9],[C-6,C-8],[C-3,C-8],[C-2,C-8],[C-7,C-12],[C-6,C-12],[C-8,C-13],[C+1,C-6],[C+2,C-5],[C-1,C-6],
                        [C-6,C+8],[C-5,C+9],[C-7,C+10],[C-3,C+10],[C-2,C+9]]) put('HOUSE',x,y);
    // ---- the people, each at their job ----
    // (one south of the Town Center lies fallow: the walk's way out from under its tents crosses it)
    farms.forEach((f,i)=>{ if(f.x===C-3&&f.y===C+3) return; const n=i%3===0?2:1; for(let k=0;k<n;k++) order([unit('villager',f.x+k,f.y-1)],{x:f.x,y:f.y,build:f.id}); });
    // woodcutters along the woodline edge, by each camp
    for(const c of lc) if(c) for(let k=0;k<7;k++){ const y=c.y-3+k; let x=C-8; while(x>C-20&&map[y][x].t!==TERRAIN.FOREST) x--; const sx=x+2; if(free(sx,y)) order([unit('villager',sx,y)],{x,y}); }
    // miners at the gold and the stone
    for(let k=0;k<6;k++) order([unit('villager',C+1+k%3,C-12)],{x:C+1+k%3,y:C-14});
    for(let k=0;k<4;k++) order([unit('villager',C-6+k%3,C-13)],{x:C-6+k%3,y:C-14});
    // foragers at the berries; sheep by the west Mill, a shepherd with them
    for(let k=0;k<4;k++) order([unit('villager',C-6,C-4+k)],{x:C-7,y:C-4+k});
    for(let k=0;k<5;k++) unit('sheep',C-6+(k%3),C+5+(k>>1)*1);
    // sheep at the Town Center's door, one being butchered
    const sheep=[[C+2,C+2],[C+3,C+3],[C+2,C+4]].map(([x,y])=>unit('sheep',x,y)); if(sheep[0]) order([unit('villager',C+1,C+2), unit('villager',C+3,C+1)],{x:sheep[0].x,y:sheep[0].y,target:sheep[0].id});
    // a watch tower going up by the gate, builders on it
    const site=put('TOWER',C+13,C+8,false); if(site) for(let k=0;k<4;k++) order([unit('villager',C+12+k%2,C+9+(k>>1))],{x:site.x,y:site.y,build:site.id});
    // the army mustering between the Barracks and the street, the Castle's knights and trebuchet by its door
    const army=[]; [['militia',7],['spearman',7],['archer',7]].forEach(([u,n],r)=>{ for(let i=0;i<n;i++) army.push(unit(u,C+6+i,C+2+r)); });
    const knights=[]; for(let i=0;i<6;i++) knights.push(unit('knight',C+9+(i%3),C-5+Math.floor(i/3)));
    // battering rams drawn up behind the ranks, ready to go out with them
    const rams=[[C+8,C+6],[C+10,C+6],[C+9,C+8]].map(([x,y])=>unit('ram',x,y));
    unit('trebuchet',C+13,C-5);
    // trade carts: off to team 1's market (one put up for them by their Town Center if they've none)
    const t1tc=entities.find(e=>e.btype==='TC'&&e.team===1);
    let mk1=entities.find(e=>e.btype==='MARKET'&&e.team===1);
    if(!mk1&&t1tc) for(let r=5;r<14&&!mk1;r++) for(let a=0;a<12&&!mk1;a++){ const x=Math.round(t1tc.x+Math.cos(a/12*6.283)*r), y=Math.round(t1tc.y+Math.sin(a/12*6.283)*r);
      if(canPlace('MARKET',x,y,1,true,true)) { mk1=commitBuildingPlacement('MARKET',resolveBuildingPlacement('MARKET',x,y,1),1,true); if(mk1) mk1.hp=mk1.maxHp; } }
    const carts=[]; for(let i=0;i<3;i++) carts.push(unit('tradecart',C+3+i,C-5));
    if(mk1) carts.forEach(c=>order([c],{x:mk1.x,y:mk1.y,target:mk1.id}));
    // the Town Center and Barracks at work: villagers out to the woodline, militia out to the muster
    if(tc){ execCommand({kind:'rally',bldgId:tc.id,tileX:C-9,tileY:C},0); for(let i=0;i<5;i++) execCommand({kind:'train-unit',bldgId:tc.id,utype:'villager'},0); }
    if(barracks){ execCommand({kind:'rally',bldgId:barracks.id,tileX:C+9,tileY:C+5},0); for(let i=0;i<4;i++) execCommand({kind:'train-unit',bldgId:barracks.id,utype:'militia'},0); }
    const ids=a=>a.filter(Boolean).map(u=>u.id);
    return {C, gates:{e:{x:C+16,y:C}}, tc:tc&&tc.id, army:ids(army), knights:ids(knights), rams:ids(rams), carts:ids(carts), mk1:mk1&&mk1.id,
      n:{units:entities.filter(e=>e.team===0&&e.type==='unit').length, farms:farms.length, houses:entities.filter(e=>e.team===0&&e.btype==='HOUSE').length}};
  }, C);
}
module.exports={buildTown};
