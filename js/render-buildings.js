// Shared wood palette — one brown per ROLE, used by every building so
// timber reads as the same material everywhere:
//   L/R/top:      structural timber (palisade walls/gates, dark-age tower)
//   plankL/R:     plank walls (barracks, mill huts, dark-age TC keep)
//   beam:         half-timber framing beams
//   post:         poles and posts (camps, TC courtyard, fences)
const WOOD = {
  L: '#bd8850', R: '#a06f3d', top: '#b07c46',
  plankL: '#b89868', plankR: '#987848',
  beam: '#6e5138', post: '#8a6a4a'
};

// Draws a 3D isometric building block with Left/Right walls and Flat or Peaked roof.
// topLight: soften the FRONT rim edges (where the top face meets the walls)
// to the light course-line stroke — used on blocks that carry merlons so
// the battlement reads as continuous masonry instead of stacked boxes.
// Back (silhouette) edges and wall sides/bottoms stay hard black.
// plain: no material pass (course lines, base shade, roofline light) — a wall's or a gate's stone post, whose masonry
// is the wall's own, run on round it (drawPostMasonry).
// Shingles on a 2D roof face (screen points, [x, y] or {x, y}): a→b its ridge (a = b: an apex), d below a and c below b
// its eave — n courses parallel to the eave, their joints staggered course to course about every `step` px (as the 3D's
// '|shingles' texture). Viewer-only.
function drawShingles2D(a, b, c, d, n = 5, step = 5){
  const P = o => Array.isArray(o) ? o : [o.x, o.y], L = (p, q, t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
  a = P(a); b = P(b); c = P(c); d = P(d);
  X.save(); X.strokeStyle = 'rgba(0,0,0,0.2)'; X.lineWidth = 0.9; X.beginPath();
  for (let i = 1; i < n; i++) { const f = i / n; X.moveTo(...L(a, d, f)); X.lineTo(...L(b, c, f)); }
  for (let i = 0; i < n; i++) { const p0 = L(a, d, i / n), q0 = L(b, c, i / n), p1 = L(a, d, (i + 1) / n), q1 = L(b, c, (i + 1) / n);
    const k = Math.max(1, Math.round(Math.hypot(q1[0] - p1[0], q1[1] - p1[1]) / step));
    for (let j = 0; j < k; j++) { const g = (j + (i % 2 ? 0.75 : 0.25)) / k; X.moveTo(...L(p0, q0, g)); X.lineTo(...L(p1, q1, g)); } }
  X.stroke(); X.restore();
}
function drawBuildingBlock(sx,sy,bw,bhh,bh,wallL,wallR,roofType,roofH,roofL,roofR,darken=false,topLight=false,plain=false){
  let strokeColor = '#000000';
  X.strokeStyle = strokeColor;
  X.lineWidth = 1.3;
  X.lineJoin = 'round';

  if (darken) {
    wallL = darkenColor(wallL);
    wallR = darkenColor(wallR);
    roofL = darkenColor(roofL);
    roofR = darkenColor(roofR);
  }

  // 1+2. Wall Faces (skewed 2:1)
  X.fillStyle=wallL;X.beginPath();
  X.moveTo(sx-bw,sy+bhh-bh);X.lineTo(sx,sy+bhh*2-bh);
  X.lineTo(sx,sy+bhh*2);X.lineTo(sx-bw,sy+bhh);X.closePath();X.fill();
  if(!topLight)X.stroke();
  X.fillStyle=wallR;X.beginPath();
  X.moveTo(sx,sy+bhh*2-bh);X.lineTo(sx+bw,sy+bhh-bh);
  X.lineTo(sx+bw,sy+bhh);X.lineTo(sx,sy+bhh*2);X.closePath();X.fill();
  if(!topLight)X.stroke();
  if(topLight){
    // hard outline: wall sides, bottoms, center seam — skip the top edges
    X.beginPath();
    X.moveTo(sx-bw,sy+bhh-bh);X.lineTo(sx-bw,sy+bhh);X.lineTo(sx,sy+bhh*2);
    X.lineTo(sx+bw,sy+bhh);X.lineTo(sx+bw,sy+bhh-bh);
    X.moveTo(sx,sy+bhh*2);X.lineTo(sx,sy+bhh*2-bh);
    X.stroke();
  }

  // 3. Roof (Flat top face or Peaked gable slopes)
  if(roofType==='flat'){
    // Fill left half facet
    X.fillStyle=roofL;X.beginPath();
    X.moveTo(sx-bw,sy+bhh-bh);X.lineTo(sx,sy-bh);
    X.lineTo(sx,sy+bhh*2-bh);X.closePath();X.fill();
    // Fill right half facet
    X.fillStyle=roofR;X.beginPath();
    X.moveTo(sx,sy-bh);X.lineTo(sx+bw,sy+bhh-bh);
    X.lineTo(sx,sy+bhh*2-bh);X.closePath();X.fill();
    if(topLight){
      // back (silhouette) edges hard, front rim edges light
      X.beginPath();
      X.moveTo(sx-bw,sy+bhh-bh);X.lineTo(sx,sy-bh);X.lineTo(sx+bw,sy+bhh-bh);X.stroke();
      X.save();
      X.strokeStyle='rgba(0,0,0,0.13)';X.lineWidth=1;
      X.beginPath();
      X.moveTo(sx-bw,sy+bhh-bh);X.lineTo(sx,sy+bhh*2-bh);X.lineTo(sx+bw,sy+bhh-bh);X.stroke();
      X.restore();
    } else {
      // Stroke outer boundary only
      X.beginPath();
      X.moveTo(sx,sy-bh);X.lineTo(sx+bw,sy+bhh-bh);
      X.lineTo(sx,sy+bhh*2-bh);X.lineTo(sx-bw,sy+bhh-bh);X.closePath();X.stroke();
    }
  } else if(roofType==='peaked'){
    // Left roof slope
    X.fillStyle=roofL;X.beginPath();
    X.moveTo(sx,sy-bh-roofH);X.lineTo(sx,sy+bhh*2-bh-roofH);
    X.lineTo(sx,sy+bhh*2-bh);X.lineTo(sx-bw,sy+bhh-bh);X.closePath();X.fill();X.stroke();
    // Right roof slope
    X.fillStyle=roofR;X.beginPath();
    X.moveTo(sx,sy-bh-roofH);X.lineTo(sx,sy+bhh*2-bh-roofH);
    X.lineTo(sx,sy+bhh*2-bh);X.lineTo(sx+bw,sy+bhh-bh);X.closePath();X.fill();X.stroke();
    if(!plain) for(const E of [[sx-bw,sy+bhh-bh],[sx+bw,sy+bhh-bh]]) drawShingles2D([sx,sy-bh-roofH],[sx,sy-bh-roofH],[sx,sy+bhh*2-bh],E,4);   // (a face: the apex down to its two eave corners; a thatch is laid over them)
  } else if(roofType==='conical'){
    // Left conical slope
    X.fillStyle=roofL;X.beginPath();
    X.moveTo(sx,sy-bh-roofH);X.lineTo(sx-bw,sy+bhh-bh);
    X.lineTo(sx,sy+bhh*2-bh);X.closePath();X.fill();X.stroke();
    // Right conical slope
    X.fillStyle=roofR;X.beginPath();
    X.moveTo(sx,sy-bh-roofH);X.lineTo(sx+bw,sy+bhh-bh);
    X.lineTo(sx,sy+bhh*2-bh);X.closePath();X.fill();X.stroke();
    if(!plain) for(const E of [[sx-bw,sy+bhh-bh],[sx+bw,sy+bhh-bh]]) drawShingles2D([sx,sy-bh-roofH],[sx,sy-bh-roofH],[sx,sy+bhh*2-bh],E,5);
  }

  if (plain) return;
  // Material pass: translucent overlays that work with any wall/roof color —
  // horizontal course lines (stone courses / plank rows), a shadow band at
  // the wall base, a highlight under the roofline, and a ridge highlight on
  // peaked roofs.
  X.save();
  X.lineWidth = 1;
  X.strokeStyle = 'rgba(0,0,0,0.13)';
  for (let t of [0.3, 0.55, 0.8]) {
    X.beginPath();
    X.moveTo(sx - bw, sy + bhh - bh + bh * t);
    X.lineTo(sx, sy + bhh * 2 - bh + bh * t);
    X.lineTo(sx + bw, sy + bhh - bh + bh * t);
    X.stroke();
  }
  X.fillStyle = 'rgba(0,0,0,0.10)';
  X.beginPath();
  X.moveTo(sx - bw, sy + bhh - bh + bh * 0.8); X.lineTo(sx, sy + bhh * 2 - bh + bh * 0.8);
  X.lineTo(sx, sy + bhh * 2); X.lineTo(sx - bw, sy + bhh); X.closePath(); X.fill();
  X.beginPath();
  X.moveTo(sx, sy + bhh * 2 - bh + bh * 0.8); X.lineTo(sx + bw, sy + bhh - bh + bh * 0.8);
  X.lineTo(sx + bw, sy + bhh); X.lineTo(sx, sy + bhh * 2); X.closePath(); X.fill();
  X.strokeStyle = 'rgba(255,255,255,0.18)';
  X.beginPath();
  X.moveTo(sx - bw, sy + bhh - bh + 1.5); X.lineTo(sx, sy + bhh * 2 - bh + 1.5);
  X.lineTo(sx + bw, sy + bhh - bh + 1.5);
  X.stroke();
  // (no white "ridge highlight" down peaked roofs' front edge — at the
  // small scale every peaked roof is drawn at, it reads as a stray gray
  // line rather than a specular edge)
  X.restore();
}

// A camp's shed (drawBuildingBlock's pyramid roof), as the 3D's: plank walls, rows of shingles across both roof faces;
// thatch (the Dark Age): a straw pyramid, taller, strands down both faces
function drawCampShed(sx,sy,bw,bhh,bh,roofH,wallL,wallR,roofL,roofR,darken,thatch=false,seed=0){
  if(thatch){ roofH+=4; roofL=darken?darkenColor(THATCH_2D):THATCH_2D; roofR=darken?darkenColor(THATCH_2D_DARK):THATCH_2D_DARK; }
  drawBuildingBlock(sx,sy,bw,bhh,bh,wallL,wallR,'peaked',roofH,roofL,roofR,darken);
  const apex=[sx,sy-bh-roofH], C=[sx,sy+bhh*2-bh], L=[sx-bw,sy+bhh-bh], R=[sx+bw,sy+bhh-bh], at=(a,b,t)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
  if(thatch){ const pt=q=>({x:q[0],y:q[1]}); for(const E of [L,R]) drawThatch2D(pt(apex),pt(apex),pt(C),pt(E),seed+(E===L?0:7),null,darken,false); return; }
}

// Worn dirt clearing a camp's footprint sits on, so an open-sided shelter
// (no walls of its own to ground it) doesn't look like it's floating on
// untouched grass.
function drawCampClearing(sx,sy,bw,bhh,darken=false){
  X.fillStyle = darken ? darkenColor('#8a7252') : '#8a7252';
  X.strokeStyle = 'rgba(0,0,0,0.25)';
  X.lineWidth = 1;
  // The full tile diamond — (sx,sy)/(sx+bw,sy+bhh)/(sx,sy+bhh*2)/(sx-bw,sy+bhh)
  // are exactly the building's footprint tile corners (the same diamonds drawGround
  // uses for terrain), not a smaller inset shape. In iso view the building's
  // base should cover its whole ground tile, not float as a patch within it.
  X.beginPath();
  X.moveTo(sx,sy);X.lineTo(sx+bw,sy+bhh);X.lineTo(sx,sy+bhh*2);X.lineTo(sx-bw,sy+bhh);X.closePath();
  X.fill();X.stroke();
}

// Sortable market parts: tile-space anchors (offsets from e.x/e.y) for the
// per-part draw proxies render.js emits for a complete market, back→front.
// Each anchor is the tile under that prop's screen position in the MARKET
// branch of drawBuilding — keep the two in step. 'ground' (the plaza) is
// implicit and sorts under everything on the footprint.
const MARKET_PART_ANCHORS = {
  // Symmetric layout: one stall on each of the three back/side corner
  // tiles, open wares on the front corner tile. No central banner — the
  // striped canopies alone carry the team read.
  stall_b: [0.5, 0.5],
  stall_l: [0.5, 2.5],
  stall_r: [2.5, 0.5],
  wares:   [2.5, 2.5],
};

// Farm crop grid in field-space (0..1 across the full 2x2 field): rows are
// parallel to the top-right edge, sheaf columns along each row. The whole
// field draws FLAT in the ground layer (see the FARM branch + render.js),
// so this is pure layout, not a depth-sorting contract.
const FARM_CROP_ROWS = [0.14, 0.32, 0.5, 0.68, 0.86];   // (centred on the field: as far in from its front as its back)
// A sheaf of ripe wheat, both views' (render-buildings' field, pov3d's cropGeo): WHEAT_STALKS stalks from one foot, each a
// long grain ear at its top. Art px: x across the screen from the foot (bx at the foot, tx at the top), h up, z into it
// (3D only: the clump's depth), tone 0/1: the ear's gold. Per farm only the seed mod 5 and mod 3 enter (lean, height) —
// pov3d shares a field geometry among farms by that.
const WHEAT_STALKS = 7, WHEAT_EAR = [1.15, 2.4];   // (the ear's half-width and half-length, art px)
// its two golds, stalk by stalk (a stalk's tone): a deep one and a bright one, ear and stalk alike, so the fan reads strand by strand
const WHEAT_GOLD = { stalk: ['#9a7426', '#c4a23e'], ear: ['#cf9322', '#f4d354'] };
function wheatClump(n, fseed){
  const lean = (((n * 13 + fseed) % 5) - 2) * 0.55, H = 7.5 + (((n * 3 + fseed) % 3) - 1) * 0.8, out = [];
  for (let k = 0; k < WHEAT_STALKS; k++) { const c = k - (WHEAT_STALKS - 1) / 2, v = ((n * 7 + k * 5) % 7) / 6;
    out.push({ bx: c * 0.35, tx: c * 1.25 + lean, h: H * (1 - Math.abs(c) * 0.07) * (0.92 + 0.14 * v), z: ((k * 2 + n) % 3 - 1) * 0.9, tone: (k + n) % 2 }); }
  return out;
}
const FARM_CROP_COLS = 6;
// How much of a farm's crop stands, both views': its food left — or, being built, how far along it is, the sheaves
// coming up one by one in the order the harvest takes them (each sheaf n stands while this is past its threshold).
function farmCropShown(e){
  if (window._ghostDraw) return 1;   // (a placement preview: the field it will be)
  // (sown: sheaf k comes up over the build's k-th 1/N and stands from its end — half a step behind the harvest's thresholds)
  if (!e.complete) return e.buildTime ? Math.min(1, (e.buildProgress || 0) / e.buildTime) - 0.5 / (FARM_CROP_ROWS.length * FARM_CROP_COLS) : 0;
  const t = map[e.y] && map[e.y][e.x]; return (t ? t.res : 0) / (farmFoodFor(e.team) || e.maxFood || 300);
}
// A field being sown: the sheaf coming up now — its rank in that order ((n·7 + seed) mod N) and how far up, 0–1 — or null
function farmSprout(e){
  if (e.complete) return null;
  const N = FARM_CROP_ROWS.length * FARM_CROP_COLS, f = farmCropShown(e) * N, k = Math.floor(f + 0.5);
  return k < N ? { k, g: f + 0.5 - k } : null;
}
function farmSheafU(ri, i){
  // per-row ±0.02 stagger keeps the planting from reading as a rigid grid
  return (i + 1) / (FARM_CROP_COLS + 1) + ((ri % 2) ? 0.02 : -0.02);
}

// Stone-paved plaza the market sits on — same footprint diamond as
// drawCampClearing. Cartoon-flat: big one-tile slabs (3x3), a couple of
// seeded lighter slabs for variety, no running-bond micro-joints and no
// clip pass (both dissolved into noise zoomed out).
function drawMarketPlaza(sx,sy,bw,bhh,seed,darken=false){
  // pt(a,b): bilinear point in the footprint diamond, a along N→E (tile x),
  // b along N→W (tile y); the diamond is an affine cell so this is exact.
  const pt=(a,b)=>({x:sx+(a-b)*bw, y:sy+(a+b)*bhh});
  X.fillStyle = darken ? darkenColor('#b7b2a6') : '#b7b2a6';
  X.strokeStyle = 'rgba(0,0,0,0.25)';
  X.lineWidth = 1;
  X.beginPath();
  X.moveTo(sx,sy);X.lineTo(sx+bw,sy+bhh);X.lineTo(sx,sy+bhh*2);X.lineTo(sx-bw,sy+bhh);X.closePath();
  X.fill();X.stroke();
  const N=3; // one big slab per tile
  // lighter slabs first, so joints stroke over them
  X.fillStyle='rgba(255,255,255,0.06)';
  for(let j=0;j<N;j++)for(let i=0;i<N;i++){
    if((i*3+j*5+seed)%4) continue;
    let p0=pt(i/N,j/N),p1=pt((i+1)/N,j/N),p2=pt((i+1)/N,(j+1)/N),p3=pt(i/N,(j+1)/N);
    X.beginPath();X.moveTo(p0.x,p0.y);X.lineTo(p1.x,p1.y);X.lineTo(p2.x,p2.y);X.lineTo(p3.x,p3.y);X.closePath();X.fill();
  }
  // joints: two bold lines each way along the tile seams
  X.strokeStyle='rgba(0,0,0,0.13)';X.lineWidth=1;
  for(let j=1;j<N;j++){
    let a=pt(0,j/N),b=pt(1,j/N);
    X.beginPath();X.moveTo(a.x,a.y);X.lineTo(b.x,b.y);X.stroke();
    let c=pt(j/N,0),d=pt(j/N,1);
    X.beginPath();X.moveTo(c.x,c.y);X.lineTo(d.x,d.y);X.stroke();
  }
  // (No inset seat-shadow band: the offset line read as a drawing mistake,
  // not shading — the outlined slab plus the prop shadows ground it fine.)
}

// Open-sided "camp" shelter: a peaked roof on visible corner posts with no
// wall faces, so the prop pile underneath reads through — distinguishes
// resource camps from solid buildings (TC/Barracks/etc.) in silhouette.
//
// Draws only the roof + pennant — NOT any of the 3 support posts. All posts
// sit at the same ground level as (or in front of) the prop pile placed
// between them, so they must be painted *after* the props or the pile's
// fills (e.g. a log's end-cap) paint over them. Call drawCampPosts() once
// the props are drawn to finish the shelter.
function drawCampShelter(sx,sy,bw,bhh,postH,roofH,postColor,roofL,roofR,teamColor,teamColorDark,darken=false){
  if (darken) { roofL = darkenColor(roofL); roofR = darkenColor(roofR); }
  X.lineJoin='round';

  // Peaked roof sitting atop the posts (same math as drawBuildingBlock's
  // peaked roof, anchored at eave height postH instead of a solid wall's bh)
  let bh=postH;
  X.strokeStyle='#000000';X.lineWidth=1.3;
  X.fillStyle=roofL;X.beginPath();
  X.moveTo(sx,sy-bh-roofH);X.lineTo(sx,sy+bhh*2-bh-roofH);
  X.lineTo(sx,sy+bhh*2-bh);X.lineTo(sx-bw,sy+bhh-bh);X.closePath();X.fill();X.stroke();
  X.fillStyle=roofR;X.beginPath();
  X.moveTo(sx,sy-bh-roofH);X.lineTo(sx,sy+bhh*2-bh-roofH);
  X.lineTo(sx,sy+bhh*2-bh);X.lineTo(sx+bw,sy+bhh-bh);X.closePath();X.fill();X.stroke();

  // Small team-colored pennant at the ridge apex so the camp's owner reads
  // at a glance, same as every other building's team trim/flag.
  let tcc = darken ? darkenColor(teamColor) : teamColor;
  let tccD = darken ? darkenColor(teamColorDark) : teamColorDark;
  let apexX=sx, apexY=sy-bh-roofH;
  X.strokeStyle='#000000';X.lineWidth=1.3;
  X.beginPath();X.moveTo(apexX,apexY);X.lineTo(apexX,apexY-10);X.stroke();
  X.fillStyle=tcc;X.beginPath();
  X.moveTo(apexX,apexY-10);X.lineTo(apexX+9,apexY-7);X.lineTo(apexX,apexY-4);X.closePath();
  X.fill();X.stroke();
  X.fillStyle=tccD;X.beginPath();
  X.moveTo(apexX,apexY-9);X.lineTo(apexX+6,apexY-7);X.lineTo(apexX,apexY-5);X.closePath();
  X.fill();
}

// Draws all 3 of the camp shelter's support posts (left, right, front-center).
// Must be called AFTER any props placed under the canopy, not as part of
// drawCampShelter() — every post shares ground level with (or is nearer the
// camera than) the prop pile between them, so drawing posts first let a
// prop's fill (e.g. a log's end-cap) paint right over a post.
function drawCampPosts(sx,sy,bw,bhh,postH,postColor,darken=false){
  let pc = darken ? darkenColor(postColor) : postColor;
  X.lineJoin='round';
  [[sx-bw,sy+bhh],[sx+bw,sy+bhh],[sx,sy+bhh*2]].forEach(([gx,gy])=>{
    X.strokeStyle=pc;X.lineWidth=4;
    X.beginPath();X.moveTo(gx,gy);X.lineTo(gx,gy-postH);X.stroke();
    X.strokeStyle='#000000';X.lineWidth=1;
    X.beginPath();X.moveTo(gx,gy);X.lineTo(gx,gy-postH);X.stroke();
  });
}

// Draws a skewed wooden door sits flat against the Left Wall
function drawDoorLeft(sx,sy,bw,bhh,color,darken=false){
  let c = darken ? darkenColor(color) : color;
  X.fillStyle=c;X.beginPath();
  X.moveTo(sx-bw*0.625,sy+bhh*1.375);X.lineTo(sx-bw*0.375,sy+bhh*1.625);
  X.lineTo(sx-bw*0.375,sy+bhh*1.625-8);X.lineTo(sx-bw*0.625,sy+bhh*1.375-8);X.closePath();
  X.fill();
  X.strokeStyle='#000000';X.lineWidth=1;X.stroke();
}

// Post-and-rail fence for the barracks yard: round-capped posts plus two
// rails strung along each polyline (drawn in two passes so props can
// stand in front of the back edge but behind the front edges).
function drawBarracksFence(posts, railPaths, darken, k = 1){   // k: the art's scale (posts, rails, their bodies' widths)
  let postC = darken ? darkenColor(WOOD.post) : WOOD.post;
  posts.forEach(p=>{
    X.strokeStyle='#000';X.lineWidth=1.4*k+1.6;X.lineCap='round';
    X.beginPath();X.moveTo(p.x,p.y);X.lineTo(p.x,p.y-9*k);X.stroke();
    X.strokeStyle=postC;X.lineWidth=1.4*k;
    X.beginPath();X.moveTo(p.x,p.y);X.lineTo(p.x,p.y-9*k);X.stroke();
    X.lineCap='butt';
  });
  [3.5*k,7*k].forEach(h=>{
    railPaths.forEach(path=>{
      X.strokeStyle='#000';X.lineWidth=0.9*k+1.3;
      X.beginPath();path.forEach((p,i)=>i?X.lineTo(p.x,p.y-h):X.moveTo(p.x,p.y-h));X.stroke();
      X.strokeStyle=postC;X.lineWidth=0.9*k;
      X.beginPath();path.forEach((p,i)=>i?X.lineTo(p.x,p.y-h):X.moveTo(p.x,p.y-h));X.stroke();
    });
  });
}

// The Dark barracks' stockade: sharpened stakes (back to front), one lashing rail across them.
function drawBarracksStakes(pts, railPaths, h, railH, darken, k = 1){   // k: the art's scale (h, railH come scaled)
  const postC = darken ? darkenColor(WOOD.post) : WOOD.post, w = 1.3 * k;
  X.strokeStyle = '#000'; X.lineWidth = 0.9 * k + 1.3;
  railPaths.forEach(path => { X.beginPath(); path.forEach((p, i) => i ? X.lineTo(p.x, p.y - railH) : X.moveTo(p.x, p.y - railH)); X.stroke(); });
  X.strokeStyle = postC; X.lineWidth = 0.9 * k;
  railPaths.forEach(path => { X.beginPath(); path.forEach((p, i) => i ? X.lineTo(p.x, p.y - railH) : X.moveTo(p.x, p.y - railH)); X.stroke(); });
  X.fillStyle = postC; X.strokeStyle = '#000'; X.lineWidth = 1; X.lineJoin = 'round';
  for (const p of pts) { X.beginPath(); X.moveTo(p.x - w, p.y + 0.5 * k); X.lineTo(p.x - w, p.y - h + 2.2 * k); X.lineTo(p.x, p.y - h); X.lineTo(p.x + w, p.y - h + 2.2 * k); X.lineTo(p.x + w, p.y + 0.5 * k); X.closePath(); X.fill(); X.stroke(); }
}

// Mirror of drawDoorLeft: skewed door flat against the Right Wall
function drawDoorRight(sx,sy,bw,bhh,color,darken=false){
  let c = darken ? darkenColor(color) : color;
  X.fillStyle=c;X.beginPath();
  X.moveTo(sx+bw*0.625,sy+bhh*1.375);X.lineTo(sx+bw*0.375,sy+bhh*1.625);
  X.lineTo(sx+bw*0.375,sy+bhh*1.625-8);X.lineTo(sx+bw*0.625,sy+bhh*1.375-8);X.closePath();
  X.fill();
  X.strokeStyle='#000000';X.lineWidth=1;X.stroke();
}

// Draws a flagpole and team-colored waving flag on top of a keep
function drawWavingFlag(sx,sy,bh,color,colorDark,poleLen=22){
  // Pole base sits at sy-bh-2; poleLen lets tall buildings (TC) plant the
  // base on an actual surface and still fly the flag clear of the roofline.
  let top=sy-bh-2-poleLen;
  X.strokeStyle='#000000';X.lineWidth=1.5;
  X.beginPath();X.moveTo(sx,sy-bh-2);X.lineTo(sx,top);X.stroke(); // pole
  X.fillStyle='#000000';X.beginPath();X.arc(sx,top-1.5,1.6,0,Math.PI*2);X.fill(); // finial
  // Cloth: sampled ribbon flying left off the pole. A wave travels along
  // the fabric (phase advances with distance from the hoist); amplitude is
  // zero at the pole (it's pinned there) and grows toward the free end,
  // plus a slight quadratic sag. Two superposed sines keep the motion from
  // looking metronomic.
  const L=17, H=8.5, N=8;
  let t=animTick*0.13;
  let lift=(u)=>Math.sin(t-u*4.2)*3.0*u + Math.sin(t*0.63-u*7.0)*0.9*u + 2.4*u*u;
  let pts=[];
  for(let i=0;i<=N;i++){
    let u=i/N;
    pts.push({x:sx-L*u, y:top+1+lift(u), u});
  }
  X.fillStyle=color;X.lineWidth=1.3;X.lineJoin='round';
  X.beginPath();
  X.moveTo(pts[0].x,pts[0].y);
  for(let p of pts)X.lineTo(p.x,p.y);
  for(let i=N;i>=0;i--)X.lineTo(pts[i].x,pts[i].y+H);
  X.closePath();X.fill();
  // Fold shading: segments where the cloth surface tips away from the
  // upper-left light (top edge descending toward the pole) read darker.
  X.fillStyle=colorDark;
  for(let i=0;i<N;i++){
    if(pts[i+1].y-pts[i].y>0.6){
      X.beginPath();
      X.moveTo(pts[i].x,pts[i].y+0.65);X.lineTo(pts[i+1].x,pts[i+1].y+0.65);
      X.lineTo(pts[i+1].x,pts[i+1].y+H-0.65);X.lineTo(pts[i].x,pts[i].y+H-0.65);
      X.closePath();X.fill();
    }
  }
  // outline over the shading so the silhouette stays crisp
  X.strokeStyle='#000000';
  X.beginPath();
  X.moveTo(pts[0].x,pts[0].y);
  for(let p of pts)X.lineTo(p.x,p.y);
  for(let i=N;i>=0;i--)X.lineTo(pts[i].x,pts[i].y+H);
  X.closePath();X.stroke();
}

// Timber building under a gable roof: the ridge runs back-left to
// front-right, showing one roof slope to the camera and a triangular
// gable end above the front-right wall. Overhangs are pure translations
// along the ridge / down-slope directions so all edges stay iso-parallel.
// Returns key anchor points so callers can place props.
// One open-sided tent-annex roof for the TC courtyard: two identical
// quad faces meeting at an apex line (left face toward ax-48, right toward
// ax+48). The TC draws this twice, at the left and right quadrant.
// Open-sided canvas awning over one courtyard quadrant (the TC sprite's): striped fabric leaning from the keep wall (high)
// down to the outer posts (low). side: -1 = left quadrant, +1 = right quadrant. TC_CANVAS (both views): stripes, the
// sag between keep and eave, the fold across each stripe, the drape between the corner posts (art px), the tan lit and
// shaded.
// thick: the 3D cloth's thickness (art px), its edge showing along the open sides, the posts ending inside it (the 2D's a sheet).
// wind: how far the cloth lifts and settles in the wind (art px; still where it's tied: the keep, a peak, each post),
// windRate its pace on the flags' clock (animTick).
const TC_CANVAS = { n: 6, sag: 4, fold: 1.6, drape: 6, wind: 0.8, windRate: 0.035, thick: 2.5, tan: '#e3c991', tanD: '#c9ad73' };
function drawTCAnnexRoof(sx, sy, side, tc, tcD, darken, { hK = 28, hO = 18, soft = 1, out = [0, 0] } = {}){   // hK, hO: its height at the keep edge / outer eave; soft: its sag and drape ×; out: its keep edge moved out (px)
  let s = side;
  // ground corners of the quadrant diamond
  let K1 = { x: sx + 48*s + out[0], y: sy + 24 + out[1] }; // keep side corner
  let K2 = { x: sx + out[0],        y: sy + 48 + out[1] }; // keep front corner
  let O1 = { x: sx + 96*s, y: sy + 48 }; // outer side corner
  let O2 = { x: sx + 48*s, y: sy + 72 }; // outer front corner
  let up = (p, h) => ({ x: p.x, y: p.y - h });
  let K1r = up(K1,hK), K2r = up(K2,hK), O1r = up(O1,hO), O2r = up(O2,hO);
  // the canvas at (u across, 0..1; t down the slope, 0..1): sagging between keep and eave, each stripe's middle sunk
  // between its seams (the 3D's canvasAwning); stripes team and tan by turns, lit by its side
  const C = TC_CANVAS, n = C.n, lit = s < 0, dk = c => darken ? darkenColor(c) : c, L = (p, q, t) => ({ x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t });
  const cols = [dk(lit ? tc : tcD), dk(lit ? C.tan : C.tanD)];
  const at = (u, t) => { const p = L(L(K1r, K2r, u), L(O1r, O2r, u), t), c = (u * n) % 1; return { x: p.x, y: p.y + C.sag * soft * 4 * t * (1 - t) + C.fold * t * (2 - t) * Math.sin(Math.PI * c) + C.drape * soft * 4 * u * (1 - u) * t * t - clothWind(u, t, s + sx * 0.01) }; };   // (straight along its batten at the keep, the folds deepening to the eave)
  const M = 8, run = (u, t0, t1) => { for (let j = 0; j <= M; j++) { const q = at(u, t0 + (t1 - t0) * j / M); X.lineTo(q.x, q.y); } };
  X.lineJoin = 'round';
  for (let i = 0; i < n; i++) for (let h = 0; h < 2; h++) {
    // each half-stripe; the half turned from the light a shade darker
    const u0 = (i + h / 2) / n, u1 = (i + (h + 1) / 2) / n;
    X.fillStyle = cols[i % 2]; X.beginPath(); const p0 = at(u0, 0); X.moveTo(p0.x, p0.y); run(u0, 0, 1); run(u1, 1, 0); X.closePath(); X.fill();
    if (h === (lit ? 1 : 0)) { X.fillStyle = 'rgba(0,0,0,0.1)'; X.fill(); }
  }
  X.strokeStyle = '#000'; X.lineWidth = 1.3; X.beginPath();
  for (let j = 0; j <= 12; j++) { const q = at(j / 12, 0); j ? X.lineTo(q.x, q.y) : X.moveTo(q.x, q.y); }
  for (let j = 0; j <= M; j++) { const q = at(0, j / M); X.lineTo(q.x, q.y); }
  for (let j = 0; j <= n * 8; j++) { const q = at(j / (n * 8), 1); X.lineTo(q.x, q.y); }   // (the eave as the cloth hangs: its folds)
  for (let j = M; j >= 0; j--) { const q = at(1, j / M); X.lineTo(q.x, q.y); }
  X.stroke();
}

// The Market's stall tents (both views; the TC's canvas, TC_CANVAS's stripes): n stripes a face, the peak's rise, the
// sag, fold and drape (art px), the 3D cloth's thickness.
// The wind on a canvas at (u across 0..1, t down from its tied edge 0..1), art px: one slow, gentle swell across it,
// nothing where it's tied (t 0, and each post at u 0 and 1), most at the eave between the posts. ph: this cloth's own
// phase, so neighbours don't move as one. Viewer-only (animTick).
function clothWind(u, t, ph){ const C = TC_CANVAS, a = animTick * C.windRate + ph; return C.wind * t * t * Math.sin(Math.PI * u) * Math.sin(a - 1.2 * u); }
const MARKET_TENT = { n: 3, rise: 9, sag: 1.5, fold: 1, drape: 3, thick: 2 };
function drawGableBlock(sx, sy0, W, hh, wallH, roofH, wallL, wallR, roofC, beamC, darken, afterWalls, noBackEave){
  let wl=darken?darkenColor(wallL):wallL;
  let wr=darken?darkenColor(wallR):wallR;
  let rl=darken?darkenColor(roofC):roofC;
  let beam=darken?darkenColor(beamC):beamC;
  X.strokeStyle='#000';X.lineWidth=1.3;X.lineJoin='round';
  // Walls
  X.fillStyle=wl;X.beginPath();
  X.moveTo(sx-W,sy0+hh-wallH);X.lineTo(sx,sy0+hh*2-wallH);X.lineTo(sx,sy0+hh*2);X.lineTo(sx-W,sy0+hh);X.closePath();X.fill();X.stroke();
  X.fillStyle=wr;X.beginPath();
  X.moveTo(sx,sy0+hh*2-wallH);X.lineTo(sx+W,sy0+hh-wallH);X.lineTo(sx+W,sy0+hh);X.lineTo(sx,sy0+hh*2);X.closePath();X.fill();X.stroke();
  // Corner post
  X.strokeStyle=beam;X.lineWidth=1.6;
  X.beginPath();X.moveTo(sx,sy0+hh*2-wallH);X.lineTo(sx,sy0+hh*2);X.stroke();
  // Caller-specific wall detailing (e.g. the house's half-timber studs),
  // painted between the walls and the roof so the eave overhang still
  // covers the stud tops exactly as before the refactor.
  if(afterWalls) afterWalls();
  // Roof anchor geometry (needed before the back panel below)
  let Rp={x:sx+W,y:sy0+hh-wallH}, Bp={x:sx,y:sy0+hh*2-wallH}, Lp={x:sx-W,y:sy0+hh-wallH};
  let M1={x:sx+W*0.5,y:sy0+hh*1.5-wallH-roofH};
  let M2={x:sx-W*0.5,y:sy0+hh*0.5-wallH-roofH};
  let vR={x:(M2.x-M1.x)*0.10, y:(M2.y-M1.y)*0.10};
  let vF={x:(M1.x-M2.x)*0.13, y:(M1.y-M2.y)*0.13}; // front eave projects past the gable face
  let vS={x:(Lp.x-M2.x)*0.10, y:(Lp.y-M2.y)*0.10};
  let M2e={x:M2.x+vR.x, y:M2.y+vR.y};
  let M1e={x:M1.x+vF.x, y:M1.y+vF.y};
  let EL={x:Lp.x+vR.x+vS.x, y:Lp.y+vR.y+vS.y};
  let EB={x:Bp.x+vF.x+vS.x, y:Bp.y+vF.y+vS.y};
  // Gable-end triangle above the front-right wall, with a center stud
  X.fillStyle=wr;X.strokeStyle='#000';X.lineWidth=1.3;
  X.beginPath();X.moveTo(Bp.x,Bp.y);X.lineTo(Rp.x,Rp.y);X.lineTo(M1.x,M1.y);X.closePath();X.fill();X.stroke();
  X.strokeStyle=beam;X.lineWidth=1.6;
  X.beginPath();X.moveTo((Bp.x+Rp.x)/2,(Bp.y+Rp.y)/2);X.lineTo(M1.x,M1.y);X.stroke();
  // BACK slope's overhanging eave: the strip of the far roof panel that
  // projects past the gable face, running down the gable's right edge
  // from the peak — darker team color (it faces away from the light).
  if(!noBackEave){
    let dn={x:(Rp.x-M1.x)*0.10, y:(Rp.y-M1.y)*0.10}; // down-slope overhang
    X.fillStyle=rl;X.strokeStyle='#000';X.lineWidth=1.3;
    X.beginPath();
    X.moveTo(M1.x, M1.y); X.lineTo(M1e.x, M1e.y);
    X.lineTo(Rp.x+dn.x+vF.x, Rp.y+dn.y+vF.y);
    X.lineTo(Rp.x+dn.x, Rp.y+dn.y);
    X.closePath();X.fill();X.stroke();
    X.fillStyle='rgba(0,0,0,0.3)';
    X.fill();
  }
  // Front roof slope with iso-parallel overhangs
  X.fillStyle=rl;X.strokeStyle='#000';X.lineWidth=1.3;
  X.beginPath();X.moveTo(M2e.x,M2e.y);X.lineTo(M1e.x,M1e.y);X.lineTo(EB.x,EB.y);X.lineTo(EL.x,EL.y);X.closePath();X.fill();X.stroke();
  drawShingles2D(M2e, M1e, EB, EL);   // (a thatch is laid over them)
  return {M1,M2,Rp,Bp,Lp,M1e,M2e,EL,EB};
}

// A house's own layout, the same in 2D and 3D (viewer-only, from its tile): one brace per face, in one of the outer bays
// (between a corner post and a stud), and the chimney along the ridge.
const HOUSE_BRACE = [[0.055, 0.3325], [0.3875, 0.6125], [0.945, 0.6675]];                 // a bay's brace: bottom u → top u
function houseLayout(e){
  const h = n => tileHash(e.x, e.y, n);
  return { chimney: 0.25 + h(13) * 0.5, braceBay: f => h(14 + f.charCodeAt(0) + +f[1]) < 0.5 ? 0 : 2 };
}

// Dark Age thatch (every first-age roof, as the 3D's THATCH): the straw colours, then strands down a slope (ridge
// a→b, eaves c→d, clipped to it) and the owner's ridge roll along a→b (ridge: false for a cone or a pyramid's faces)
const THATCH_2D = '#d2ac58', THATCH_2D_DARK = '#a8873e';
function drawThatch2D(a, b, c, d, seed, tc, darken, ridge = true){
  X.save(); X.beginPath(); X.moveTo(a.x,a.y); X.lineTo(b.x,b.y); X.lineTo(c.x,c.y); X.lineTo(d.x,d.y); X.closePath(); X.clip();
  X.strokeStyle = 'rgba(120,85,25,0.35)'; X.lineWidth = 1;
  const n = Math.max(8, Math.round(Math.hypot(b.x - a.x, b.y - a.y) / 1.3));
  for (let i = 0; i < n; i++) { const t = (i + 0.5) / n, r = tileHash(seed, i, 40), p = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }, q = { x: d.x + (c.x - d.x) * t, y: d.y + (c.y - d.y) * t }, s0 = r * 0.5, s1 = s0 + 0.35 + r * 0.3;
    X.beginPath(); X.moveTo(p.x + (q.x - p.x) * s0, p.y + (q.y - p.y) * s0); X.lineTo(p.x + (q.x - p.x) * s1, p.y + (q.y - p.y) * s1); X.stroke(); }
  X.restore();
  if (!ridge) return;
  X.lineCap = 'round'; X.strokeStyle = '#000'; X.lineWidth = 4.2; X.beginPath(); X.moveTo(a.x, a.y); X.lineTo(b.x, b.y); X.stroke();
  X.strokeStyle = darken ? darkenColor(tc) : tc; X.lineWidth = 2.6; X.stroke(); X.lineCap = 'butt';
}

// Small team pennant on a short pole (for houses/small buildings)
function drawPennant(px,py,color,darken){
  let c = darken ? darkenColor(color) : color;
  X.strokeStyle='#000';X.lineWidth=1.2;
  X.beginPath();X.moveTo(px,py);X.lineTo(px,py-8);X.stroke();
  X.fillStyle=c;X.beginPath();
  X.moveTo(px,py-8);X.lineTo(px+7,py-6);X.lineTo(px,py-4);X.closePath();X.fill();X.stroke();
}

// Draws animated chimney smoke puffs
// The near roof slope of each house as last drawn (screen points) — a wall run into it redraws the roof over its end.
const houseRoof2D = new WeakMap();
function drawChimneySmoke(cx,cy){
  if (window._roofRedraw) return;   // (the roof redrawn over a wall: its smoke once is enough)
  X.fillStyle='rgba(180,180,180,0.4)';
  let smokeOffset = (animTick % 60) / 60;
  let syy = cy - smokeOffset * 18;
  let sxx = cx + Math.sin(animTick*0.08)*2;
  X.beginPath();X.arc(sxx,syy,2.5+smokeOffset*4,0,Math.PI*2);X.fill();
}

// Draws animated rotating windmill sails
function drawWindmillSails(hx,hy,id,scale=1,canvasCol='#f0ead8',canvasCol2=null){
  let rot = animTick * 0.012 + id*0.5; // slow, ponderous turn — mills are heavy

  // Front-facing rotor: the fan spins in a (slightly flattened)
  // screen-plane circle, sails alternating canvas colors around the hub.
  const ux=1, uy=0, vx=0, vy=0.95;

  for(let i=0; i<4; i++){
    let a = rot + i * Math.PI / 2;

    let dx = Math.cos(a)*ux + Math.sin(a)*vx;
    let dy = Math.cos(a)*uy + Math.sin(a)*vy;
    let px = -Math.sin(a)*ux + Math.cos(a)*vx;
    let py = -Math.sin(a)*uy + Math.cos(a)*vy;

    let L = 27*scale; // spar length
    let tx = hx + dx * L;
    let ty = hy + dy * L;

    // 1. Spar (whole arm): black underlay + wood core
    X.strokeStyle = '#000000';
    X.lineWidth = 3;
    X.beginPath(); X.moveTo(hx, hy); X.lineTo(tx, ty); X.stroke();
    X.strokeStyle = '#8B4513';
    X.lineWidth = 1.5;
    X.beginPath(); X.moveTo(hx, hy); X.lineTo(tx, ty); X.stroke();

    // 2. Canvas sail sheet on the trailing side of the spar, slightly
    // wider at the tip than at the root (real sails flare outward)
    let r0 = 7*scale;               // sheet starts clear of the hub
    let x1 = hx + dx * r0,        y1 = hy + dy * r0;
    let x2 = tx,                  y2 = ty;
    let x3 = tx + px * 8*scale,   y3 = ty + py * 8*scale;
    let x4 = x1 + px * 5*scale,   y4 = y1 + py * 5*scale;
    // Striped canvas: the batten boundaries split each sail into panels
    // that alternate white / team color along its length
    const TS=[0, 0.3, 0.55, 0.8, 1];
    let onSpar=t=>({x:x1+(x2-x1)*t, y:y1+(y2-y1)*t});
    let onEdge=t=>({x:x4+(x3-x4)*t, y:y4+(y3-y4)*t});
    for(let k=0;k<TS.length-1;k++){
      let a1=onSpar(TS[k]), a2=onSpar(TS[k+1]);
      let b1=onEdge(TS[k]), b2=onEdge(TS[k+1]);
      X.fillStyle = (canvasCol2 && k%2) ? canvasCol2 : canvasCol;
      X.beginPath();
      X.moveTo(a1.x,a1.y);X.lineTo(a2.x,a2.y);X.lineTo(b2.x,b2.y);X.lineTo(b1.x,b1.y);
      X.closePath();X.fill();
    }
    X.strokeStyle = '#000000';
    X.lineWidth = 1.3;
    X.beginPath();
    X.moveTo(x1, y1); X.lineTo(x2, y2); X.lineTo(x3, y3); X.lineTo(x4, y4);
    X.closePath(); X.stroke();

    // 3. Sail battens: crossbars at the panel boundaries
    X.save();
    X.strokeStyle='rgba(0,0,0,0.28)';X.lineWidth=0.9;
    for(let t of [0.3, 0.55, 0.8]){
      let a=onSpar(t), b=onEdge(t);
      X.beginPath();X.moveTo(a.x,a.y);X.lineTo(b.x,b.y);X.stroke();
    }
    // leading-edge board along the spar side of the canvas
    X.strokeStyle='rgba(0,0,0,0.2)';
    X.beginPath();X.moveTo(x1,y1);X.lineTo(x2,y2);X.stroke();
    X.restore();
  }

  // Hub: wooden boss with a shadowed rim and a bright center pin
  X.fillStyle='#6d5138';
  X.beginPath();X.arc(hx,hy,3.8*scale,0,Math.PI*2);X.fill();
  X.strokeStyle='#000000';X.lineWidth=1.1;X.stroke();
  X.fillStyle='#a08050';
  X.beginPath();X.arc(hx-0.5,hy-0.5,1.6*scale,0,Math.PI*2);X.fill();
}
// Main function to draw building entities
// Shared by TOWER/WALL/GATE for locating an adjacent building to link to.
function getConnectedBuilding(tx, ty){
  // O(1) via the tile occupancy grid — every building footprint tile holds
  // the owner's id (see placement in js/logic.js). The old full entities
  // scan ran 1-4× per WALL/TOWER/GATE per frame: ~10-60k entity checks a
  // frame for a decent wall ring.
  // A placement ghost that ISN'T a valid placement must not sprout wall-link
  // stubs toward nearby walls (a gate/tower merely hovering near a wall looked
  // connected). Suppress all connection lookups for an invalid ghost; a valid
  // ghost (a gate snapped onto a wall) still previews its joins.
  if(window._ghostDraw && !window._ghostValid) return undefined;
  if(ty<0||ty>=MAP||tx<0||tx>=MAP)return undefined;
  // Placement ghosts (esp. a multi-tile wall drag) overlay their own not-yet-
  // placed tiles here, so the SAME WALL rendering links them to each other and
  // to existing walls — without ever touching the sim occupancy grid.
  if(window._ghostTiles){ let g=window._ghostTiles.get(ty*MAP+tx); if(g) return g; }
  let id=map[ty][tx].occupied;
  if(!id)return undefined;
  let en=entitiesById.get(id);
  return en&&en.type==='building'?en:undefined;
}
// 'wood' (palisade), 'stone', or null (TOWER/PTOWER — connect to both).
// A gate's door as drawn: eased toward the sim's gateProgress, which swings in a few big steps (a quarter of the way a
// step) — drawn straight, the door jumped. On the art's clock; the 3D eases its own the same way.
const _gateDrawn = new Map();
function gateDrawn(e){
  const want = e.gateProgress || 0, now = artNow(); let g = _gateDrawn.get(e.id);
  if (!g) _gateDrawn.set(e.id, g = { v: want, at: now });
  const dt = Math.min(0.25, Math.max(0, now - g.at) / 1000); g.at = now;
  g.v += (want - g.v) * Math.min(1, dt * GATE_EASE); return g.v;
}
const GATE_EASE = 9;   // (1/s: most of the way in a third of a second)
function wallMat(bt){
  if (bt === 'WALL' || bt === 'GATE') return 'wood';
  if (bt === 'SWALL' || bt === 'SGATE') return 'stone';
  return null;
}
// Entity-aware material: stone walls owned by a Fortified Wall team render
// as 'stonef' (the tech's visual tell: a post on every piece — wallPostless).
function wallMatOf(b){
  let m = wallMat(b.btype);
  return m === 'stone' && hasUpgrade(b.team, 'fortified_wall') ? 'stonef' : m;
}
// A tower's stub toward a neighbour: that run's material; to another tower, stone only between two stone towers (a tower
// has no wall material of its own). The 3D's tower links (towerLink, js/pov3d.js) use the same.
function towerLinkMat(e, n){
  if (!isTowerBtype(n.btype)) return wallMatOf(n) || 'wood';
  return e.btype === 'TOWER' && n.btype === 'TOWER' ? wallMatOf({ btype: 'SWALL', team: e.team }) : 'wood';
}
// mat: restrict to one material family (towers always connect). Omitted =>
// any wall-like neighbor.
function isWallLike(b, mat){
  if (!b) return false;
  if (isTowerBtype(b.btype)) return true;
  let m = wallMat(b.btype);
  if (!m) return false;
  return !mat || m === mat;
}
// Wall-like tiles link only S and E to ANY wall-like neighbour, so two runs a
// tile apart would rung together into a ladder. A link is a "rung" — a cross
// perpendicular to the run its tiles belong to — when both ends sit on a rail
// crossing it AND it isn't itself continuing a run along its own axis; drop
// those to keep side-by-side parallels separate. (A nested-ring corner still
// meets: a local rule can't unpick a tile boxed in on all four sides, and a
// joined double-wall corner reads better than a broken ring.) Shared by WALL,
// TOWER, PTOWER and GATE — every structure that draws these link stubs.
function _wlLike(tx, ty){ return isWallLike(getConnectedBuilding(tx, ty)); }
// A tower or a gate there — what a tower or a gate draws a wall stub toward (a WALL piece runs to them itself: wallPiece).
function _wlStub(tx, ty){ const b = getConnectedBuilding(tx, ty); return isWallLike(b) && !isWallBtype(b.btype); }
// THE LAYOUT — which pieces join, which have a post — goes by every piece there, finished or going up: founding a
// piece changes the wall at once (the end post it will replace comes down, the new part starts from the ground), and
// nothing changes when it is done. Only the new part's HEIGHT follows its construction (wlRise).
// A wall section rises with the pieces it joins: the fraction of its height it stands at between (x, y) and
// (x2, y2) — the less built of the two (in eighths: a finished neighbour's art is baked on it), from a board on the
// ground the moment the piece is founded: the section is laid with it, not added when it is done.
function wlRise(x, y, x2, y2){
  const pr = b => !b || b.complete || window._ghostDraw ? 1 : Math.max(1, Math.ceil(Math.max(0, Math.min(1, (b.buildProgress || 0) / (b.buildTime || 1))) * 8)) / 8;
  return Math.min(pr(getConnectedBuilding(x, y)), pr(getConnectedBuilding(x2, y2)));
}
// Whether to draw a piece's link stubs toward its neighbours this pass.
// In a SELECTION OUTLINE, only a WALL keeps its stubs: they're part of the wall
// (clicking a stub selects that wall, so the highlight must match what you
// clicked). A TOWER or GATE is a discrete structure whose stubs belong to the
// adjoining wall run, not the piece — its outline is just its own body. A GATE
// placement ghost also drops them (a hovering gate shouldn't sprout wall stubs;
// the transient neighbour lookup flashed a mismatched-material link). Normal
// render always draws them.
function drawsWallStubs(e){
  if (window._selOutline && !isWallBtype(e.btype)) return false;
  if (window._ghostDraw && isGateBtype(e.btype) && !window._ghostTiles) return false;   // (one that FITS is on the overlay: it joins as it will)
  return true;
}
// THE wall-linking rules, for the 2D here and the 3D (wallArms, js/pov3d.js). like(x, y): a wall-like piece stands there.
// Side by side, (x,y) -> (x+dx,y+dy): joined, but for a RUNG — a cross-link INSIDE a doubled wall: the edge two full
// squares of pieces share (one on each side of it). So a doubled wall is two rails closed at its ends (one thick
// wall, not a ladder), a ring inside a ring stays two rings, and a staircase, a corner, a T and a 2x2 block keep
// every join.
// OFF (WALL_RUNGS): every side-by-side pair joins. Dropping rungs made the joins depend on pieces two tiles away, so a
// wall going up or coming down re-linked the walls round it; joined to everything, a join changes only with its own
// two pieces.
const WALL_RUNGS = false;
function wallRung(like, x, y, dx, dy){
  if (!WALL_RUNGS) return false;
  const px = dy, py = dx;   // across the link: along the rails
  return like(x-px, y-py) && like(x+px, y+py) && like(x+dx-px, y+dy-py) && like(x+dx+px, y+dy+py);
}
// Corner to corner, (x,y) -> (x+dx,y+dy): joined unless a piece stands on either tile between them (the wall turns
// through that one) — or it is a rung, as above, inside a doubled DIAGONAL wall (its rails run the other diagonal).
// Units never cut a corner (findPath), so a diagonal run is as closed as a straight one.
function wallDiag(like, x, y, dx, dy){
  if (!WALL_DIAGONALS || !like(x+dx, y+dy) || like(x+dx, y) || like(x, y+dy)) return false;
  return !(like(x-dx, y+dy) && like(x+dx, y-dy) && like(x, y+2*dy) && like(x+2*dx, y));
}
// A WALL piece joined only corner to corner stands TURNED, square to its run (a post in a diagonal fence).
function wallTurned(like, x, y){
  if (!like(x, y)) return false;
  for (const [dx, dy] of [[1, 0], [0, 1]]) { if (like(x+dx, y+dy) && !wallRung(like, x, y, dx, dy)) return false; if (like(x-dx, y-dy) && !wallRung(like, x-dx, y-dy, dx, dy)) return false; }
  return wallDiag(like, x, y, 1, -1) || wallDiag(like, x, y, 1, 1) || wallDiag(like, x, y, -1, 1) || wallDiag(like, x, y, -1, -1);
}
// A wall piece's run STOPS against what stands its way (dx, dy) — the map's edge, or a building that isn't a wall-like
// neighbour — met head on: straight on into it, or a run's last piece; never by a run passing alongside (it would stub
// into every tile it passes). at(x, y): what stands there. Both views: how far past the tile's edge the stretch runs on
// to the face there (bldFaceIn; 0 at the edge), else -1 — and -1 where the building has no face near its edge to meet.
function wallStop(like, at, x, y, dx, dy){
  const off = wallOffMap(x, y, dx, dy), n = off ? null : at(x + dx, y + dy);
  if (!off && (!n || like(x + dx, y + dy))) return -1;
  if (!like(x - dx, y - dy) && (like(x + dy, y + dx) || like(x - dy, y - dx))) return -1;
  return n ? bldFaceIn(n, x, y, dx, dy) : 0;
}
const WALL_FACE_MAX = 0.15;   // (deeper in — a camp's shed or shaft, the mill's tower — it would cross the building's open ground)
// A straight run's last piece stopping that way has its end post out at the face, flush against it: { dx, dy, o } — o
// the post's centre off the piece's (tiles), t its half width. (Not at a corner or a junction: its post holds those.)
function wallStopShift(like, at, x, y, t){
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const d = wallStop(like, at, x, y, dx, dy); if (d < 0) continue;
    if (wallStopBare(like, at, x, y, dx, dy)) return null;
    if (like(x + dy, y + dx) || like(x - dy, y - dx) || wallStop(like, at, x, y, -dx, -dy) >= 0) return null;
    return { dx, dy, o: 0.5 + d - t }; }
  return null;
}
// …but into a house, no post: the run goes on into its wall (a post against so small a building is clutter) — that
// stop counts as a join (wallBare's cj).
const WALL_STOP_BARE = new Set(['HOUSE']);
function wallStopBare(like, at, x, y, dx, dy){ if (wallOffMap(x, y, dx, dy)) return false; const n = at(x + dx, y + dy);
  return !!n && WALL_STOP_BARE.has(n.btype) && wallStop(like, at, x, y, dx, dy) >= 0; }
// A wall piece's way (dx, dy) off the map.
function wallOffMap(x, y, dx, dy){ const ox = x + dx, oy = y + dy; return ox < 0 || oy < 0 || ox >= MAP || oy >= MAP; }
// How far inside its footprint building b's face stands where a wall piece on (x, y) meets it, heading (dx, dy): the
// nearest of its solid parts (buildingSolidBlocks) the wall's width touches; -1 if none (a court, a yard, a farm) or
// that stands deeper than WALL_FACE_MAX.
const WALL_HALF_T = 0.14;   // (a stone wall's half thickness, in tiles)
function bldFaceIn(b, x, y, dx, dy){
  const c = dx ? y + 0.5 : x + 0.5; let d = 0.5, hit = false;
  for (const [P, , canopy] of buildingSolidBlocks(b)) { if (canopy) continue;
    const us = P.map(q => q[0]), vs = P.map(q => q[1]), u0 = Math.min(...us), u1 = Math.max(...us), v0 = Math.min(...vs), v1 = Math.max(...vs);
    if ((dx ? v1 : u1) <= c - WALL_HALF_T || (dx ? v0 : u0) >= c + WALL_HALF_T) continue;
    hit = true; d = Math.min(d, Math.max(0, dx > 0 ? u0 - x - 1 : dx < 0 ? x - u1 : dy > 0 ? v0 - y - 1 : y - v1)); }
  return hit && d <= WALL_FACE_MAX ? d : -1;
}
// A WALL piece in the middle of a straight run — two joins, opposite each other — has no post: the wall runs through.
// Posts stand at a run's ends, its corners and its junctions — and, on a FORTIFIED stone wall (the Fortified Wall
// tech: 'stonef'), on every piece: a run of bastions is part of that tech's look (wallPostless).
function wallBare(like, x, y, cj){
  if (!like(x, y)) return false;
  let n = 0, sx = 0, sy = 0;
  for (const [dx, dy] of [[1, 0], [0, 1]]) for (const s of [1, -1]) if ((like(x + s*dx, y + s*dy) && !(s > 0 ? wallRung(like, x, y, dx, dy) : wallRung(like, x - dx, y - dy, dx, dy))) || (cj && cj(s*dx, s*dy))) { n++; sx += s*dx; sy += s*dy; }
  for (const [dx, dy] of [[1, -1], [1, 1], [-1, 1], [-1, -1]]) if (wallDiag(like, x, y, dx, dy)) { n++; sx += dx; sy += dy; }
  return n === 2 && sx === 0 && sy === 0;
}
// The wall piece at (x, y) has the plain post, square to the tiles (not turned, not mid-run, not under a gate's).
function _wlPlainPost(x, y){ const b = getConnectedBuilding(x, y); return !!b && isWallBtype(b.btype) && !wallPostless(b, _wlLike) && !wallTurned(_wlLike, x, y) && !wallIsGatePost(x, y); }
// (a tower's and a gate's own slabs run on to the centre of a post-less piece beside them: their end trim is 0 there)
// A WALL piece at a plain CORNER — two joins, at right angles, both to WALL pieces — has no post either: the two walls
// meet in a mitre and the walkway wraps round (drawWallLink's mitre). The directions of its two joins, else null.
function wallCorner(b, like){
  if (!b || !isWallBtype(b.btype) || wallMatOf(b) === 'stonef' || !WALL_WRAP) return null;
  const x = b.x, y = b.y, out = [];
  for (const [dx, dy] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) {
    if (!like(x + dx, y + dy) || (dx + dy > 0 ? wallRung(like, x, y, dx, dy) : wallRung(like, x + dx, y + dy, -dx, -dy))) continue;
    const n = getConnectedBuilding(x + dx, y + dy); if (!n || !isWallBtype(n.btype)) return null;
    out.push([dx, dy]);
  }
  for (const [dx, dy] of [[1, -1], [1, 1], [-1, 1], [-1, -1]]) if (wallDiag(like, x, y, dx, dy)) return null;
  return out.length === 2 && out[0][0] * out[1][0] + out[0][1] * out[1][1] === 0 ? out : null;
}
const WALL_WRAP = false;   // (built, off: the corner keeps its raised post — the stonework is what runs on round it)
// The mitre of a slab running (ux, uy) at the corner piece on tile (x, y) — 0: no corner there; +1: the slab's near
// edge (toward +x for a slab along y, +y for one along x) is the inside of the turn; -1: the outside.
function wallMitre(x, y, ux, uy){
  const c = wallCorner(getConnectedBuilding(x, y), _wlLike); if (!c) return 0;
  const v = c.find(d => d[0] * ux + d[1] * uy === 0);   // the other wall's way
  return v ? ((ux ? v[1] : v[0]) > 0 ? 1 : -1) : 0;
}
function wallPostless(b, like, cj){ return !!b && isWallBtype(b.btype) && wallMatOf(b) !== 'stonef' && wallBare(like, b.x, b.y, cj); }
function _wlStop(x, y, dx, dy){ return wallStop(_wlLike, getConnectedBuilding, x, y, dx, dy); }
function _wlBare(x, y){ return wallPostless(getConnectedBuilding(x, y), _wlLike, (dx, dy) => wallStopBare(_wlLike, getConnectedBuilding, x, y, dx, dy)) && !wallIsGatePost(x, y); }
// A gate on a diagonal run (one tile: gateDiagRun, js/core.js) at (x, y): its run, 1 or 2 — else 0.
function diagGateAt(x, y){ const b = getConnectedBuilding(x, y); return b && isGateBtype(b.btype) && (b.w || 1) === 1 && (b.h || 1) === 1 ? gateDiagRun(x, y, _wlLike) : 0; }
// The wall piece at (x, y) stands under such a gate's post (the gate draws the post, and the door to it).
function wallIsGatePost(x, y){ return diagGateAt(x+1, y-1) === 1 || diagGateAt(x-1, y+1) === 1 || diagGateAt(x+1, y+1) === 2 || diagGateAt(x-1, y-1) === 2; }
function _wlTurned(x, y){ const b = getConnectedBuilding(x, y); return !!b && isWallBtype(b.btype) && wallTurned(_wlLike, x, y); }
function wallSouthRung(x, y){ return wallRung(_wlLike, x, y, 0, 1); } // vertical link (x,y) -> (x,y+1)
function wallEastRung(x, y){ return wallRung(_wlLike, x, y, 1, 0); }  // horizontal link (x,y) -> (x+1,y)
// A piece's two forward diagonal links, as drawWallLink offsets: to (x+1,y-1) — straight across the screen — and to
// (x+1,y+1), straight down it. (The other two are those neighbours' own.)
const WALL_DIAGS = [[1, -1, 64, 0], [1, 1, 0, 32]];
// On hills, a wall piece drawn about tile (x, y)'s centre: px the ground at a level-ground screen offset from that centre
// stands above it (drawWallLink's lift, drawWallPost). null on flat ground.
function wallLift(x, y){
  if (!elevAny) return null;
  const cx = x + 0.5, cy = y + 0.5, h0 = groundH(cx, cy);
  return (ox, oy) => (groundH(cx + (ox / HALF_TW + oy / HALF_TH) / 2, cy + (oy / HALF_TH - ox / HALF_TW) / 2) - h0) * ELEV_PX;
}
// A wall's post, its foot on the sloping ground and its cap parallel to it (drawBuildingBlock's flat block on the level).
// A locked gate's padlock, centred a little above (mx, my) — the 2D map's, and the 3D view's overlay (js/pov3d.js).
function drawPadlock(c, mx, my){
  c.save();
  c.lineWidth = 1.3; c.strokeStyle = '#2a2a2a';
  c.beginPath(); c.arc(mx, my - 3, 4, Math.PI, 0); c.stroke(); // shackle
  c.fillStyle = '#e8c84a';
  c.beginPath(); c.rect(mx - 5, my - 2, 10, 9); c.fill(); c.stroke(); // body
  c.fillStyle = '#2a2a2a';
  c.fillRect(mx - 0.9, my + 1.5, 1.8, 3.6); // keyhole
  c.restore();
}
// A stone post's masonry, as its wall's (drawWallLink): the same courses, a third of the wall's height each, on up
// the post, and one joint to a brick on each face, a course about — the bond turns the corner with the wall. (sx, cy):
// the post's centre on the ground; hw: half its width on screen; lift: on a hill, as drawWallPost.
const WALL_COURSE = 14 / 3;
function drawPostMasonry(sx, cy, hw, ph, lift){
  const P = (ox, oy, h) => [sx + ox, cy + oy - h - (lift ? lift(ox, oy) : 0)];
  X.save(); X.strokeStyle = 'rgba(0,0,0,0.13)'; X.lineWidth = 1;
  for (let k = 1; k * WALL_COURSE < ph + 0.5; k++) {
    const h = k * WALL_COURSE, a = P(-hw, 0, Math.min(h, ph)), b = P(0, hw / 2, Math.min(h, ph)), c = P(hw, 0, Math.min(h, ph));
    if (h < ph - 1) { X.beginPath(); X.moveTo(a[0], a[1]); X.lineTo(b[0], b[1]); X.lineTo(c[0], c[1]); X.stroke(); }
    const side = k % 2 ? -1 : 1, j0 = P(side * hw / 2, hw / 4, h - WALL_COURSE), j1 = P(side * hw / 2, hw / 4, Math.min(h, ph));   // (this course's joint: the left face, then the right)
    X.beginPath(); X.moveTo(j0[0], j0[1]); X.lineTo(j1[0], j1[1]); X.stroke();
  }
  X.restore();
}
function drawWallPost(sx, cy, pw, ph, wallL, wallR, cap, darken, lift){
  if (darken) { wallL = darkenColor(wallL); wallR = darkenColor(wallR); cap = darkenColor(cap); }
  const P = (ox, oy, h) => [sx + ox, cy + oy - h - lift(ox, oy)];
  const l = P(-pw, 0, 0), b = P(0, pw / 2, 0), r = P(pw, 0, 0), L = P(-pw, 0, ph), B = P(0, pw / 2, ph), R = P(pw, 0, ph), T = P(0, -pw / 2, ph);
  const quad = (fill, a, b2, c, d) => { X.fillStyle = fill; X.beginPath(); X.moveTo(a[0], a[1]); X.lineTo(b2[0], b2[1]); X.lineTo(c[0], c[1]); X.lineTo(d[0], d[1]); X.closePath(); X.fill(); X.stroke(); };
  X.strokeStyle = '#000000'; X.lineWidth = 1.3; X.lineJoin = 'round';
  quad(wallL, L, B, b, l); quad(wallR, B, R, r, b); quad(cap, T, R, B, L);
}
// A turned post (wallTurned): square to the screen — its front face and its cap. hw, hd: half its width, half its depth (px).
function drawWallPostTurned(sx, cy, hw, hd, ph, front, cap, darken, lift){
  if (darken) { front = darkenColor(front); cap = darkenColor(cap); }
  const P = (ox, oy, h) => [sx + ox, cy + oy - h - (lift ? lift(ox, oy) : 0)];
  const quad = (fill, a, b, c, d) => { X.fillStyle = fill; X.beginPath(); X.moveTo(a[0], a[1]); X.lineTo(b[0], b[1]); X.lineTo(c[0], c[1]); X.lineTo(d[0], d[1]); X.closePath(); X.fill(); X.stroke(); };
  X.strokeStyle = '#000000'; X.lineWidth = 1.3; X.lineJoin = 'round';
  quad(front, P(-hw, hd, 0), P(hw, hd, 0), P(hw, hd, ph), P(-hw, hd, ph));
  quad(cap, P(-hw, -hd, ph), P(hw, -hd, ph), P(hw, hd, ph), P(-hw, hd, ph));
}
// ONE wall piece's art, TILE BY TILE: everything a piece draws stands on its own tile — its post, and a stretch of wall
// out to the tile's edge on each side a wall-like neighbour stands (two opposite neighbours and no post: one stretch,
// edge to edge). So a piece is what you click and what its outline shows, it rises and falls alone (its own height:
// wlRise), and a neighbour's coming or going changes nothing here but the post. One exception: toward a tower or a
// gate's post it runs ON to that post (they draw no wall of their own toward a wall piece).
// The placed piece, its bake and its ghost all draw through this. Returns { key (what the art depends on),
// art(sx, sy, tc, darken, lift, pillar, links) } — (sx, sy): the piece's anchor as drawBuilding has it.
function wallPiece(x, y, mat){
  const pillarH = 22, isWood = mat === 'wood', pw = isWood ? 7 : 9, lthick = pw / 2;
  const pf = !isWood ? ['#cfc8b6', '#aca392', '#b7ad97'] : [WOOD.L, WOOD.R, WOOD.top];
  // At its post a stretch is trimmed so its near-end edge lands on the post's FRONT vertical edge and its back top
  // corner on the BACK one — outlines coincide instead of doubling. At a tower's or a gate post's: POST_AT from its centre.
  const dPost = lthick * Math.sqrt(5) / 2, POST_AT = 8, FLUSH = 0.01;
  const rise = wlRise(x, y, x, y), wallH = 14 * rise;
  // How the piece ends toward (dx, dy): 0 — no neighbour; 1 — at the tile's edge; 2 — at the neighbour's post; 3 — at
  // what it stops against (wallStop: a building's face, the map's edge).
  const end = (dx, dy) => { const n = getConnectedBuilding(x + dx, y + dy); if (!isWallLike(n)) return _wlStop(x, y, dx, dy) >= 0 ? 3 : 0;
    if (isWallBtype(n.btype)) return 1; if (!isGateBtype(n.btype)) return 2;
    const len = Math.max(n.w || 1, n.h || 1), i = (n.w || 1) >= (n.h || 1) ? x + dx - n.x : y + dy - n.y; return i === 0 || i === len - 1 ? 2 : 1; };
  // …and its trim there: at an edge it runs on into the neighbour's stretch (0: lapped, no end line) when that stands
  // as high as this; else it ends flush, its end drawn (a piece going up beside a finished one).
  const trim = (dx, dy, k) => k === 2 ? POST_AT : k === 3 ? FLUSH : k === 1 && isWallBtype(getConnectedBuilding(x + dx, y + dy).btype) && wlRise(x + dx, y + dy, x + dx, y + dy) === rise ? 0 : FLUSH;
  // A run's last piece stopping against something: its post out at the face (wallStopShift) — drawn about there, the
  // stretch behind it run on by as much, none past it.
  const sh = wallStopShift(_wlLike, getConnectedBuilding, x, y, pw / 64), shk = sh ? sh.dx + ',' + sh.dy + ',' + sh.o.toFixed(3) : '';
  const end1 = (dx, dy) => sh && dx === sh.dx && dy === sh.dy ? 0 : end(dx, dy);
  const N = end1(0, -1), S = end1(0, 1), W = end1(-1, 0), E = end1(1, 0), bare = _wlBare(x, y), plain = !bare;
  const tN = trim(0, -1, N), tS = trim(0, 1, S), tW = trim(-1, 0, W), tE = trim(1, 0, E);
  const art = (sx, sy, tc, darken, lift, pillar = true, links = true) => {
    if (sh) { const ox = (sh.dx - sh.dy) * 32 * sh.o, oy = (sh.dx + sh.dy) * 16 * sh.o, L = lift; sx += ox; sy += oy; if (L) lift = (px, py) => L(px + ox, py + oy); }
    const pcy = sy + 20 - pw / 2, ly = sy + 15.5;   // the post's centre on the ground; the stretches' line
    // A stretch along the tile step (vx, vy), from s0 to s1 tiles off the piece's centre (drawn toward the viewer:
    // drawWallLink's near end is its last).
    // (its near end closed where it stops at a tower's or a gate's post: that post hides it — but not one being placed,
    // which is seen through)
    const run = (vx, vy, s0, s1, dA, dB, flush, flushEnd) => drawWallLink(sx + vx * s0, ly + vy * s0, vx * (s1 - s0), vy * (s1 - s0), wallH, darken, dA, dB, null, tc, lthick, s1 === 1, mat,
      lift ? (ox, oy) => lift(ox + vx * s0, oy + vy * s0) : null, null, flush, flushEnd, [s0 + 0.5, s1 - s0]);
    const far = (k, dx, dy) => (k === 2 ? 1 : k === 3 ? 0.5 + _wlStop(x, y, dx, dy) : 0.5) + (sh && dx === -sh.dx && dy === -sh.dy ? sh.o : 0);
    if (bare) {   // the run through: one stretch
      if (links) { if (N && S) run(-32, 16, -far(N, 0, -1), far(S, 0, 1), tN, tS); else run(32, 16, -far(W, -1, 0), far(E, 1, 0), tW, tE); }
      return;
    }
    // behind the post first, then the post, then what stands in front of it
    if (links && N) run(-32, 16, -far(N, 0, -1), 0, tN, dPost);
    if (links && W) run(32, 16, -far(W, -1, 0), 0, tW, dPost);
    if (pillar) {
      if (lift) drawWallPost(sx, pcy, pw, pillarH, pf[0], pf[1], tc, darken, lift);
      else drawBuildingBlock(sx, sy + 20 - pw, pw, pw / 2, pillarH, pf[0], pf[1], 'flat', 0, tc, tc, darken, false, !isWood);
      if (!isWood) drawPostMasonry(sx, pcy, pw, pillarH, lift);
    }
    // Stone: a stretch's face and the post's are one wall — the stretch arriving from behind is drawn again over the
    // join (clipped to it, below the walkway), run on a hair, with no line there…
    if (pillar && links && !isWood) for (const [k, t, vx, ex, kd] of [[W, tW, 32, -pw, [-1, 0]], [N, tN, -32, pw, [0, -1]]]) { if (!k) continue;
      const P = (px, py, h) => [sx + px, pcy + py - h - (lift ? lift(px, py) : 0)], q = ex < 0 ? 1 : -1;
      X.save(); X.beginPath();
      [P(ex - 3 * q, -1.5, -1.5), P(ex + 2.4 * q, 1.2, -1.5), P(ex + 2.4 * q, 1.2, wallH - 0.3), P(ex - 3 * q, -1.5, wallH - 0.3)].forEach((c, i) => i ? X.lineTo(c[0], c[1]) : X.moveTo(c[0], c[1])); X.closePath(); X.clip();
      run(vx, 16, -far(k, ...kd), 0, t, dPost, false, true);
      X.restore();
    }
    if (!links) return;
    // …and the one leaving it has no line at the post — unless BOTH leave it: their faces meet in front of the post, in
    // a corner that keeps its line.
    const flush = !isWood && !(S && E);
    if (S) run(-32, 16, 0, far(S, 0, 1), dPost, tS, flush);
    if (E) run(32, 16, 0, far(E, 1, 0), dPost, tE, flush);
  };
  return { art, key: '' + N + S + W + E + (bare ? 1 : 0) + shk + '|' + rise + '|' + tN + ',' + tS + ',' + tW + ',' + tE };
}
// A stone block on any rectangle of ground (drawBuildingBlock's look — its light, its outline, its courses — which only
// takes a square): at(u, v) → screen; its two seen faces, the left (along u at v1) and the right (along v at u1), and
// its flat top, from y0 up to y1 (art px). under: px of shade at its top (an overhang above throws it).
function drawIsoBox(at, u0, v0, u1, v1, y0, y1, cL, cR, cT, darken, under = 0){
  if (darken) { cL = darkenColor(cL); cR = darkenColor(cR); cT = darkenColor(cT); }
  const P = (u, v, y) => { const [x, yy] = at(u, v); return [x, yy - y]; }, h = y1 - y0;
  const W0 = P(u0, v1, y0), S0 = P(u1, v1, y0), E0 = P(u1, v0, y0), W1 = P(u0, v1, y1), S1 = P(u1, v1, y1), E1 = P(u1, v0, y1), N1 = P(u0, v0, y1);
  const poly = (pts, fill) => { X.fillStyle = fill; X.beginPath(); X.moveTo(...pts[0]); for (const q of pts.slice(1)) X.lineTo(...q); X.closePath(); X.fill(); };
  poly([W1, S1, S0, W0], cL); poly([S1, E1, E0, S0], cR); poly([N1, E1, S1, W1], cT);
  X.save(); X.lineWidth = 1; X.strokeStyle = 'rgba(0,0,0,0.13)';   // (the courses, and the top's front rim: light seams)
  for (let y = y0 + 7; y < y1 - 2; y += 7) { const a = P(u0, v1, y), b = P(u1, v1, y), c = P(u1, v0, y); X.beginPath(); X.moveTo(...a); X.lineTo(...b); X.lineTo(...c); X.stroke(); }
  X.beginPath(); X.moveTo(...W1); X.lineTo(...S1); X.lineTo(...E1); X.stroke();
  const band = (ya, yb, fill) => { X.fillStyle = fill; X.beginPath(); X.moveTo(...P(u0, v1, yb)); X.lineTo(...P(u1, v1, yb)); X.lineTo(...P(u1, v0, yb)); X.lineTo(...P(u1, v0, ya)); X.lineTo(...P(u1, v1, ya)); X.lineTo(...P(u0, v1, ya)); X.closePath(); X.fill(); };
  if (h > 10) band(y0, y0 + h * 0.2, 'rgba(0,0,0,0.10)');   // (drawBuildingBlock's: the foot of the wall a little darker)
  if (under) band(y1 - under, y1, SHADOW_FILL);
  else { X.strokeStyle = 'rgba(255,255,255,0.18)'; X.beginPath(); X.moveTo(...P(u0, v1, y1 - 1.5)); X.lineTo(...P(u1, v1, y1 - 1.5)); X.lineTo(...P(u1, v0, y1 - 1.5)); X.stroke(); }
  X.restore();
  X.strokeStyle = '#000'; X.lineWidth = 1.3; X.lineJoin = 'round';   // (the hard outline: the silhouette and the near corner)
  X.beginPath(); X.moveTo(...W1); X.lineTo(...N1); X.lineTo(...E1); X.lineTo(...E0); X.lineTo(...S0); X.lineTo(...W0); X.closePath();
  X.moveTo(...S0); X.lineTo(...S1); X.stroke();
}
// A crenellated top (the Castle's parts): merlons the TC's size (0.2 tile, 7px), one every ~half tile along each edge,
// flush with it, corners shared; drawn back to front. Shared with pov3d (castleMerlonSpots).
function castleMerlonSpots(q){
  const [u0, v0, u1, v1] = q.b, s = CASTLE_MERLON / 2, out = [], seen = new Set();
  const add = (u, v) => { const k = u.toFixed(3) + ',' + v.toFixed(3); if (!seen.has(k)) { seen.add(k); out.push([u, v]); } };
  const nu = Math.max(1, Math.round((u1 - u0) / 0.5)), nv = Math.max(1, Math.round((v1 - v0) / 0.5)), on = ed => !q.edge || q.edge === ed;   // (each side its own count; a curtain: its outer edge alone)
  for (let i = 0; i <= nu; i++) { const uu = u0 + s + (u1 - u0 - 2 * s) * i / nu; if (on('v0')) add(uu, v0 + s); if (on('v1')) add(uu, v1 - s); }
  for (let i = 0; i <= nv; i++) { const vv = v0 + s + (v1 - v0 - 2 * s) * i / nv; if (on('u0')) add(u0 + s, vv); if (on('u1')) add(u1 - s, vv); }
  return out.sort((a, b) => (a[0] + a[1]) - (b[0] + b[1]));
}
const CASTLE_MERLON = 0.2;
// near: null all of them, false only the far half (behind its middle), true only the near half; crew: who stands among
// them ([u, v, draw]), each drawn in its place back to front
function castleMerlons(q, at, cL, cR, cT, darken, near = null, crew = []){
  const w = CASTLE_MERLON * HALF_TW, mid = (q.b[0] + q.b[1] + q.b[2] + q.b[3]) / 2;   // (a square s tiles across: s × HALF_TW either side on screen)
  const items = castleMerlonSpots(q).filter(([u, v]) => near === null || (u + v >= mid) === near).concat(crew).sort((a, b) => a[0] + a[1] - b[0] - b[1]);
  for (const [u, v, draw] of items) { if (draw) { draw(); continue; } const [mx, my] = at(u, v); drawMerlonBlock(mx, my - q.y1 - w / 2, w, w / 2, 7, cL, cR, cT, cT, darken); }
}
// One merlon block: two wall faces + a two-tone cap. Hard-outlined on
// sides and tops, but the BOTTOM seam gets the light course-line stroke
// (matching the material pass) so the merlon reads as continuous with the
// masonry it stands on rather than a loose block. Shared by the TC's big
// merlons and every bastion cap (tower, gate posts, barracks).
function drawMerlonBlock(mx, my, bw, bhh, bh, wl, wr, cl, cr, darken){
  if (darken) { wl=darkenColor(wl); wr=darkenColor(wr); cl=darkenColor(cl); cr=darkenColor(cr); }
  X.strokeStyle = '#000000'; X.lineWidth = 1.3; X.lineJoin = 'round';
  let bL=[mx-bw,my+bhh], bB=[mx,my+bhh*2], bR=[mx+bw,my+bhh];           // base corners
  let tL=[mx-bw,my+bhh-bh], tB=[mx,my+bhh*2-bh], tR=[mx+bw,my+bhh-bh];  // wall tops
  let tT=[mx,my-bh];                                                    // cap back vertex
  X.fillStyle = wl; X.beginPath();
  X.moveTo(...tL); X.lineTo(...tB); X.lineTo(...bB); X.lineTo(...bL); X.closePath(); X.fill();
  X.fillStyle = wr; X.beginPath();
  X.moveTo(...tB); X.lineTo(...tR); X.lineTo(...bR); X.lineTo(...bB); X.closePath(); X.fill();
  // cap: two-tone fills, but outline the diamond PERIMETER only — a
  // stroked center seam read as an extra line across the top
  X.fillStyle = cl; X.beginPath();
  X.moveTo(...tT); X.lineTo(...tB); X.lineTo(...tL); X.closePath(); X.fill();
  X.fillStyle = cr; X.beginPath();
  X.moveTo(...tT); X.lineTo(...tR); X.lineTo(...tB); X.closePath(); X.fill();
  X.beginPath();
  X.moveTo(...tT); X.lineTo(...tR); X.lineTo(...tB); X.lineTo(...tL); X.closePath(); X.stroke();
  // hard outline: sides, wall-top edges, center seam — no bottom
  X.beginPath();
  X.moveTo(...bL); X.lineTo(...tL); X.lineTo(...tB); X.lineTo(...tR); X.lineTo(...bR);
  X.moveTo(...tB); X.lineTo(...bB);
  X.stroke();
  // light bottom seam
  X.save();
  X.strokeStyle = 'rgba(0,0,0,0.13)'; X.lineWidth = 1;
  X.beginPath(); X.moveTo(...bL); X.lineTo(...bB); X.lineTo(...bR); X.stroke();
  X.restore();
}

// GATE's 4-merlon battlement cap, shared between its back and front posts.
function drawBastionMerlons(cx, cy, colorL, colorR, darken){
  let m = [
    { x: cx,      y: cy - 35 }, // Top
    { x: cx - 10, y: cy - 30 }, // Left
    { x: cx + 10, y: cy - 30 }, // Right
    { x: cx,      y: cy - 25 }  // Bottom
  ];
  m.forEach(p => drawMerlonBlock(p.x, p.y, 4, 2, 5, '#c8c0ae', '#a89f8d', colorL, colorR, darken));
}

// Per-age look tables (owner's teamAge). Restraint by design: only the
// NON-team wood/plaster fills shift — team-color roofs/trim stay untouched
// so team identity always wins. One accessory change max per building
// (TC merlons+flag are Castle-only; see below).
const AGE_WALLS = [
  { gl: '#e0c294', gr: '#c2a06e' },  // dark: rough wattle/daub
  { gl: '#ebd2b0', gr: '#d2b48c' },  // feudal: today's plastered look
  { gl: '#e8dcc8', gr: '#cfc0a4' }   // castle: whitewashed/limewashed
];
// Adds one building's ground-shadow diamond to the CURRENT canvas path
// (no fill here). All shadows are accumulated and filled ONCE per frame in
// render.js before any building paints — a union fill means overlapping
// shadows of adjacent wall segments don't double-darken, and no shadow can
// land on top of an already-drawn neighbor. Footprint grown slightly and
// nudged toward the lower-right (away from the upper-left light); FARM is
// a flat field — nothing to cast.
// The shadow a building casts on the ground, both views: each solid block of it — its base outline (tile-corner
// coordinates) and its height (tiles) — throws its outline along the light (from the upper left of the screen: SHADOW_CAST
// tiles a tile of height), and the shadow is all the ground between: the hull of the base and the thrown outline. A list
// of convex outlines, each a fan from its first point; where they overlap they darken once (one fill; one stencil bit).
// The Town Center: its keep, and its two decks (lower; the yard in front is open). The barracks: its hall, not the
// yard. A camp: its hut. None for a farm, or the market (open paving: its stalls cast their own). A site: its base only.
const SHADOW_CAST = [0.5, -0.12];
// The Castle, both views and its shadow: a courtyard ringed by curtain walls between four corner towers, the keep
// standing free in the middle. Groups in the 2D's paint order (back to front: each
// before anything whose footprint lies past it in u or v), each of parts — b: [u0, v0, u1, v1] (tiles from the
// footprint's corner, 4×4), y0..y1 (art px), and kind: 'shaft' (a tower: slits), 'crown' (its overhanging top), 'wall'
// (a curtain: a wall walk behind merlons on its `edge` — the outside), 'keep'
// (windows), 'roof' (a team spire rising `rise` from y0). Crenellated: crown, wall (one edge).
const CASTLE_WALL_H = 28;
// (a tower's arrow slits face the field only: its outward faces, by which corner it stands in)
const CASTLE_TOWER = (u, v) => [{ b: [u + 0.04, v + 0.04, u + 0.96, v + 0.96], y0: 0, y1: 44, kind: 'shaft', out: [u ? 'x1' : 'x0', v ? 'z1' : 'z0'] }, { b: [u, v, u + 1, v + 1], y0: 44, y1: 51, kind: 'crown' }];
const CASTLE_WALL = (b, edge) => [{ b, y0: 0, y1: CASTLE_WALL_H, kind: 'wall', edge }];
const CASTLE_PARTS = [
  CASTLE_TOWER(0, 0),
  CASTLE_WALL([0.08, 0.96, 0.5, 3.04], 'u0'), CASTLE_WALL([0.96, 0.08, 3.04, 0.5], 'v0'),
  [{ b: [1.35, 1.35, 2.65, 2.65], y0: 0, y1: 60, kind: 'keep' }, { b: [1.29, 1.29, 2.71, 2.71], y0: 60, y1: 67, kind: 'crown' }, { b: [1.45, 1.45, 2.55, 2.55], y0: 67, rise: 30, kind: 'roof' }],
  CASTLE_TOWER(0, 3), CASTLE_TOWER(3, 0),
  CASTLE_WALL([3.5, 0.96, 3.92, 3.04], 'u1'),
  CASTLE_WALL([0.96, 3.5, 3.04, 3.92], 'v1'),
  CASTLE_TOWER(3, 3),
];
// The Barracks, both views: on its compound grid (a along the hall, b across: hall walls b = ±13, a = ±30; the yard to
// b = 51), heights as fractions of the hall wall. Two storeys split by a timber rail (railV): windows in the upper one,
// the shields hung low on the studs between them.
// Dark: planks under thatch, a stake stockade; Feudal: plaster and half-timber; Castle: the lower storey stone, flush.
const BARRACKS_ART = {
  windows: [-20, 0, 20], winV: [0.62, 0.18], winW: 4.8,
  shields: [-10, 10], shieldV: 0.27, shieldR: 3,
  studs: [-10, 10], railV: [0.5, 0.56],
  // the Dark stockade's stakes: the near end, the front, the far end (from a stake's width off the hall)
  stakes: [].concat(
    Array.from({ length: 8 }, (_, i) => [-30, 16 + 35 * i / 7]),
    Array.from({ length: 11 }, (_, i) => [-30 + 60 * (i + 1) / 12, 51]),
    Array.from({ length: 8 }, (_, i) => [30, 16 + 35 * i / 7])),
  stakeH: 11, stakeRail: 5,
};
// A heater shield's outline in shield radii (x across, y up): a flat top, the sides curving in to the point.
const BARRACKS_SHIELD = [[-1, 0.9], [1, 0.9]].concat(
  Array.from({ length: 6 }, (_, i) => { const t = (i + 1) / 6; return [Math.cos(t * Math.PI / 2), 0.9 - 2.2 * Math.sin(t * Math.PI / 2) ** 1.4]; }),
  Array.from({ length: 5 }, (_, i) => { const t = (5 - i) / 6; return [-Math.cos(t * Math.PI / 2), 0.9 - 2.2 * Math.sin(t * Math.PI / 2) ** 1.4]; }));
// The lumber camp's hoist (Feudal on), both views: its rope's length at the animation clock (authored ticks: animTick, pov3d's
// aTick) — the log hauled up from lo to hi, a pause at the loft, let down, a pause on the ground. Viewer-only.
function hoistLength({ lo, hi, phase }, clk){ const u = ((clk / 520 + phase) % 1 + 1) % 1, e = v => v * v * (3 - 2 * v);
  const k = u < 0.4 ? e(u / 0.4) : u < 0.5 ? 1 : u < 0.9 ? 1 - e((u - 0.5) / 0.4) : 0; return lo + (hi - lo) * k; }
// The mining camp's shaft house (Feudal on), tile-local, shared by drawBuilding MCAMP and pov3d's shaftHouse: an open
// shed on four posts round a fire pit, its hipped roof (ov: the eaves past the posts) closing in a collar (rc; its
// opening ho) under a head-frame (cap at H) whose wheel (wr, axle at wy) winds a bucket between lo and hi.
const SHAFT = (() => { const b0 = 0.05, wH = b0 + 0.34, Yr = wH + 0.2, H = 1.12, wr = 0.13;
  return { cx: 0.6, cz: 0.38, hw: 0.29, ov: 0.064, b0, wH, Yr, Yc: Yr + 0.06, rc: 0.13, ho: 0.095, H, wr, wy: H + 0.035 + wr + 0.015, po: 0.15, lo: b0 - 0.1, hi: H - 0.13, cyc: 320 }; })();
function shaftLift(clk){ const u = ((clk / SHAFT.cyc) % 1 + 1) % 1, e = v => v * v * (3 - 2 * v);   // the bucket's height 0..1: up, a pause, down, a pause
  return u < 0.42 ? e(u / 0.42) : u < 0.55 ? 1 : u < 0.95 ? 1 - e((u - 0.55) / 0.4) : 0; }
function buildingShadowPolys(e){
  return buildingSolidBlocks(e).map(([P, H]) => { const k = e.complete === false ? 0 : H; return k ? convexHull(P.concat(P.map(q => [q[0] + SHADOW_CAST[0] * k, q[1] + SHADOW_CAST[1] * k]))) : P; });
}
// A building's solid parts: [ground polygon (tiles), height (tiles), canopy] — its shadow's casters (buildingShadowPolys)
// and the faces a wall stops against (bldFaceIn: never a canopy — cloth on posts, open below).
function buildingSolidBlocks(e){
  if (e.btype === 'FARM') return [];
  const b = BLDGS[e.btype], w = e.w !== undefined ? e.w : b.w, h = e.h !== undefined ? e.h : b.h, x = e.x, y = e.y;   // (a gate is 1×3 or 3×1 as placed)
  const rect = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], bt = e.btype;
  let blocks;
  if (bt === 'MARKET') { const r = 21 / 64 + 0.045;   // its three stall tents (pov3d's MARKET: on the corner tiles, eaves 20px up)
    blocks = [[0, 0], [0, w - 1], [w - 1, 0]].map(([tx, ty]) => [rect(x + tx + 0.5 - r, y + ty + 0.5 - r, x + tx + 0.5 + r, y + ty + 0.5 + r), 20 / ART_HPX, true]); }
  else if (bt === 'TC') blocks = [[rect(x, y, x + w / 2, y + h / 2), 1.6],   // (the keep)
     [rect(x + w / 2, y, x + w, y + h / 2), 0.6, true], [rect(x, y + h / 2, x + w / 2, y + h), 0.6, true]];   // (its awnings: canopies)
  else if (bt === 'BARRACKS') { const k = w / 3; blocks = [[rect(x, y + 0.14 * k, x + 1.22 * k, y + 2.95 * k), 0.75]]; }   // (pov3d's hall, BP(±30, ∓13))
  else if (bt === 'LCAMP' && teamAge && isPlayerTeam(e.team) && teamAge[e.team] >= 1) blocks = [[rect(x + 0.36, y + 0.1, x + 0.94, y + 0.6), 0.75]];   // (its Feudal+ two-storey shed)
  else if (bt === 'MCAMP' && teamAge && isPlayerTeam(e.team) && teamAge[e.team] >= 1) { const S = SHAFT, R = S.hw + S.ov, cx = x + S.cx, cz = y + S.cz;   // (its shaft house: the roof, the head-frame)
    blocks = [[rect(cx - R, cz - R, cx + R, cz + R), S.Yr], [rect(cx - 0.1, cz - 0.1, cx + 0.1, cz + 0.1), S.wy + S.wr]]; }
  else if (bt === 'LCAMP' || bt === 'MCAMP') blocks = [[rect(x + 1 - 0.625, y, x + 1, y + 0.625), 0.5]];                  // (campHut's box)
  else if (bt === 'MILL') { const r = 0.36 * w; blocks = [[Array.from({ length: 12 }, (_, i) => [x + w / 2 + r * Math.cos(i * Math.PI / 6), y + h / 2 + r * Math.sin(i * Math.PI / 6)]), 1]]; }
  else if (bt === 'CASTLE') blocks = CASTLE_PARTS.flat().filter(q => q.kind !== 'crown').map(q => [rect(x + q.b[0], y + q.b[1], x + q.b[2], y + q.b[3]), (q.kind === 'roof' ? q.y0 + q.rise * 0.6 : q.y1) / ART_HPX]);
  else if (isTowerBtype(bt)) blocks = [[rect(x + 0.5 - 0.27, y + 0.5 - 0.27, x + 0.5 + 0.27, y + 0.5 + 0.27), 1.1]];   // (its shaft: narrower than its tile)
  else if (isWallBtype(bt)) blocks = wallShadowBlocks(e);
  else if (isGateBtype(bt)) {   // its two end posts, the door between (pov3d's wallModel: posts 14/32 wide, 28px tall; door 16px)
    const along = w >= h, n = Math.max(w, h), P = 7 / 32, d = 2 / 32, a0 = [x + 0.5, y + 0.5], a1 = along ? [x + n - 0.5, y + 0.5] : [x + 0.5, y + n - 0.5];
    blocks = [[rect(a0[0] - P, a0[1] - P, a0[0] + P, a0[1] + P), 28 / ART_HPX], [rect(a1[0] - P, a1[1] - P, a1[0] + P, a1[1] + P), 28 / ART_HPX],
      [along ? rect(a0[0], a0[1] - d, a1[0], a1[1] + d) : rect(a0[0] - d, a0[1], a1[0] + d, a1[1]), 16 / ART_HPX]]; }
  else blocks = [[rect(x, y, x + w, y + h), 0.6]];
  return blocks;
}
// A building's footprint as its selection takes it (both views' outline and click area), in tiles from its corner: the
// whole, but a Town Center's open front court — under neither awning — is the ground's, and a tower takes none (its shape).
function footParts(e, w, h){ if (isTowerBtype(e.btype)) return [];   // (a tower: its own shape alone, as a wall's)
  if (e.btype !== 'TC') return [[0, 0, w, h]]; const m = w / 2;
  return [[0, 0, m, m], [m, 0, w, m], [0, m, m, h]]; }
// A wall piece's solid parts, as its model draws them (tile-centric: wallPiece, pov3d's wallArms): a stretch from its
// centre to each edge a wall-like neighbour stands at — on into a tower's or a gate's tile, to its post — and its post
// (none where a run passes straight through, bare). Heights from the art: a stretch 14px, a post 22px.
const ART_HPX = HALF_TW * Math.SQRT2 * Math.sqrt(3) / 2;   // (the art's vertical px per tile: pov3d's HPX)
function wallShadowBlocks(e){
  const x = e.x, y = e.y, t = (e.btype === 'SWALL' ? 9 : 7) / 64, out = [], sh = wallStopShift(_wlLike, getConnectedBuilding, x, y, t);
  const cx = x + 0.5 + (sh ? sh.dx * sh.o : 0), cy = y + 0.5 + (sh ? sh.dy * sh.o : 0);   // (the post's centre; the stretches from there)
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const n = getConnectedBuilding(x + dx, y + dy), like = isWallLike(n);
    // (a tower's or a gate's: on to its post; what it stops against: to that face — or, its post out there, none)
    if (sh && dx === sh.dx && dy === sh.dy) continue;
    const st = like ? -1 : _wlStop(x, y, dx, dy), r = like ? (isWallBtype(n.btype) ? 0.5 : 0.75) : st >= 0 ? 0.5 + st : 0;
    if (!r) continue;
    const ex = cx + dx * r, ey = cy + dy * r;
    out.push([[[Math.min(cx, ex) - (dy ? t : 0), Math.min(cy, ey) - (dx ? t : 0)], [Math.max(cx, ex) + (dy ? t : 0), Math.min(cy, ey) - (dx ? t : 0)],
      [Math.max(cx, ex) + (dy ? t : 0), Math.max(cy, ey) + (dx ? t : 0)], [Math.min(cx, ex) - (dy ? t : 0), Math.max(cy, ey) + (dx ? t : 0)]], 14 / ART_HPX]); }
  if (!_wlBare(x, y)) out.push([[[cx - t, cy - t], [cx + t, cy - t], [cx + t, cy + t], [cx - t, cy + t]], 22 / ART_HPX]);
  return out.length ? out : [[[[cx - t, cy - t], [cx + t, cy - t], [cx + t, cy + t], [cx - t, cy + t]], 22 / ART_HPX]];
}
// The convex hull of points [x, y] (monotone chain), in order round it.
function convexHull(pts){
  const P = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]), cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), lo = [], up = [];
  for (const p of P) { while (lo.length > 1 && cr(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
  for (let i = P.length - 1; i >= 0; i--) { const p = P[i]; while (up.length > 1 && cr(up[up.length - 2], up[up.length - 1], p) <= 0) up.pop(); up.push(p); }
  lo.pop(); up.pop(); return lo.concat(up);
}
function buildingShadowPath(e){
  const b = BLDGS[e.btype], fw = e.w !== undefined ? e.w : b.w, fh = e.h !== undefined ? e.h : b.h;
  const c = groundToScreen(e.x + fw / 2, e.y + fh / 2); if (isOffscreen(c.sx, c.sy, buildingCullMargin(fw, fh))) return;
  for (const poly of buildingShadowPolys(e)) { poly.forEach(([u, v], i) => { const q = groundToScreen(u, v); i ? X.lineTo(q.sx, q.sy) : X.moveTo(q.sx, q.sy); }); X.closePath(); }
}

// Art that only changes with a few known inputs (a farm's standing crop, a camp's ore heap) baked once into an offscreen
// canvas at the device scale and blitted after — the trees' approach (_treeArt). One bake per owner (a WeakMap: never
// a field on a sim object), redone when its key changes. (l, t, w, h): the art's box about its anchor (ax, ay), logical
// px; draw(ox, oy) paints it anchored there. Not for the ghost/mask passes (no owner state, silhouettes).
const _bakes = new WeakMap();
// The Town Center, drawn from pov3d's MODELS.TC geometry — world tiles across, art px up — projected into the keep's
// authored frame (sx, sy: its top corner; tcS: its scale). Dark a plank keep, Feudal plaster over stone between two timber
// rings, Castle stone with lighter corner stones, shields and merlons. part: 'back' (keep, the frame and goods
// under the cloth) / 'front' (the awnings, the flag) / null (both).
function drawTC2D(e, sx, sy, tcS, part, a, tc, tcD, darken){
  const W = e.w || 4, mid = W / 2, s = HALF_TW / tcS, U = HALF_TW * Math.SQRT2 * Math.sqrt(3) / 2 / tcS;   // px a tile across, px a world unit up
  const Q = (x, h, z) => [sx + (x - z) * s, sy + (x + z) * s / 2 - h];
  const dk = c => darken ? darkenColor(c) : c, wood = a === 0;
  const cOut = a >= 1 ? 0.1 : 0;   // (the cloths hang from under the beam round the keep: from its outer face, Feudal on)
  const keepH = 74, hK = a === 1 ? 40 : 36, hO = 30, rimW = mid * 10 / 96 * (a === 1 ? 0.6 : 1), rimD = 5, F = keepH - rimD;
  const path = (pts, closed = true) => { X.beginPath(); pts.forEach((p, i) => i ? X.lineTo(p[0], p[1]) : X.moveTo(p[0], p[1])); if (closed) X.closePath(); };
  const fill = (pts, c) => { path(pts); X.fillStyle = c; X.fill(); };
  const ink = (pts, closed = true, c = '#000', w = 1.3) => { path(pts, closed); X.strokeStyle = c; X.lineWidth = w; X.lineJoin = 'round'; X.stroke(); };
  const SEAM = 'rgba(0,0,0,0.13)';
  // the two front faces: 'L' (z = mid, u along x; lit) and 'R' (x = mid, u along z); o: proud of the face (tiles)
  const onF = (f, u, h, o = 0) => f === 'L' ? Q(u, h, mid + o) : Q(mid + o, h, u);
  const quad = (f, u0, u1, h0, h1, o = 0) => [onF(f, u0, h0, o), onF(f, u1, h0, o), onF(f, u1, h1, o), onF(f, u0, h1, o)];
  // an axis box's three seen faces (+z cL, +x cR, top cT); line 'hull' (its silhouette), 'ink' (every edge) or null
  const box = (x0, z0, x1, z1, h0, h1, cL, cR, cT, line = 'hull') => {
    const a0 = Q(x0, h0, z1), b0 = Q(x1, h0, z1), c0 = Q(x1, h0, z0), a1 = Q(x0, h1, z1), b1 = Q(x1, h1, z1), c1 = Q(x1, h1, z0), d1 = Q(x0, h1, z0);
    fill([a0, b0, b1, a1], dk(cL)); fill([b0, c0, c1, b1], dk(cR)); fill([a1, b1, c1, d1], dk(cT || cL));
    if (line) ink([a0, b0, c0, c1, d1, a1], true, '#000', 1.1);
    if (line === 'ink') { ink([a1, b1, c1], false, '#000', 1.1); ink([b0, b1], false, '#000', 1.1); }
  };
  // a ring band round the keep, 0.1 proud (the 3D's ringBeam: the cloths' beam, the Feudal top plate): its two front sides
  // (the back ones hide behind the keep); topAll: its whole top shows (at the keep's top, seen from above), else the near one
  const ringBand = (y0, y1, [cL, cR, cT], topAll) => { const o = 0.1;
    const outer = [Q(-o, y1, -o), Q(mid + o, y1, -o), Q(mid + o, y1, mid + o), Q(-o, y1, mid + o)];
    // its outline as ONE closed stroke — foot, ends, the back edge round the corners — so its corners join evenly
    const sil = [Q(-o, y0, mid + o), Q(mid + o, y0, mid + o), Q(mid + o, y0, -o), Q(mid + o, y1, -o), Q(-o, y1, -o), Q(-o, y1, mid + o)];
    // (its top round the back corners too, but behind the keep above it — none at the keep's top: all of it shows)
    const clipKeep = () => { if (topAll) return; const d = a >= 2 ? 0.03 : 0, H = keepH + 8;   // (Castle: its corner piers, a hair proud, up past the merlons)
      X.beginPath(); X.rect(-1e4, -1e4, 2e4, 2e4); const k = [Q(-d, y1, mid + d), Q(mid + d, y1, mid + d), Q(mid + d, y1, -d), Q(mid + d, H, -d), Q(-d, H, -d), Q(-d, H, mid + d)];
      X.moveTo(...k[0]); for (const q of k.slice(1)) X.lineTo(...q); X.closePath(); X.clip('evenodd'); };
    X.save(); clipKeep(); fill(outer, dk(cT)); X.restore();
    box(mid, -o, mid + o, mid, y0, y1, cL, cR, cT, null); box(-o, mid, mid + o, mid + o, y0, y1, cL, cR, cT, null);   // its two front sides
    ink([Q(-o, y1, mid + o), Q(mid + o, y1, mid + o), Q(mid + o, y1, -o)], false); ink([Q(mid + o, y0, mid + o), Q(mid + o, y1, mid + o)], false);   // (its creases)
    X.save(); clipKeep(); ink(sil, true); X.restore();
  };


  // a standing round (a post, a barrel, a sack: r1 its top's radius), lit from the left, its silhouette inked; top: its
  // lid's colour (null: hidden, under the cloth)
  const round = (cx, cz, r0, r1, h0, h1, col, top) => {
    const B = Q(cx, h0, cz), T = Q(cx, h1, cz), w0 = r0 * s * Math.SQRT2, w1 = r1 * s * Math.SQRT2, c = dk(col);
    const g = X.createLinearGradient(B[0] - w0, 0, B[0] + w0, 0); g.addColorStop(0, shadeHex(c, 1.12)); g.addColorStop(0.45, c); g.addColorStop(1, shadeHex(c, 0.72));
    X.beginPath(); X.moveTo(B[0] - w0, B[1]); X.ellipse(B[0], B[1], w0, w0 / 2, 0, Math.PI, 0, true); X.lineTo(T[0] + w1, T[1]); X.ellipse(T[0], T[1], w1, w1 / 2, 0, 0, Math.PI, true); X.closePath();
    X.fillStyle = g; X.fill(); X.strokeStyle = '#000'; X.lineWidth = 1.1; X.stroke();
    if (top) { X.beginPath(); X.ellipse(T[0], T[1], w1, w1 / 2, 0, 0, Math.PI * 2); X.fillStyle = dk(top); X.fill(); X.beginPath(); X.ellipse(T[0], T[1], w1, w1 / 2, 0, Math.PI, Math.PI * 2); X.strokeStyle = '#000'; X.stroke(); }
  };
  // a log (or a round beam) from p0 to p1 (world [x, y, z]), radius r: rounded by its light, its ends' outer halves inked.
  // o.cap: the end face's colour at the end turned to the camera; o.top/o.bot: ink that long edge (else a seam);
  // o.black: [t0, t1] stretches (0..1 along it) inked on both edges — where it runs out past a corner
  const rod = (p0, p1, r, col, o = {}) => {
    const A = Q(p0[0], p0[1] * U, p0[2]), B = Q(p1[0], p1[1] * U, p1[2]), L = Math.hypot(B[0] - A[0], B[1] - A[1]), d = [(B[0] - A[0]) / L, (B[1] - A[1]) / L];
    let n = [-d[1], d[0]]; if (n[1] > 0) n = [-n[0], -n[1]];   // (the side toward the sky)
    const alongX = Math.abs(p1[0] - p0[0]) >= Math.abs(p1[2] - p0[2]), va = [0, -U * r], vb = alongX ? [-s * r, s * r / 2] : [s * r, s * r / 2];
    const ext = Math.hypot(va[0] * n[0] + va[1] * n[1], vb[0] * n[0] + vb[1] * n[1]), c = dk(col);
    const M = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2], g = X.createLinearGradient(M[0] - n[0] * ext, M[1] - n[1] * ext, M[0] + n[0] * ext, M[1] + n[1] * ext);
    g.addColorStop(0, shadeHex(c, 0.68)); g.addColorStop(0.5, c); g.addColorStop(0.85, shadeHex(c, 1.13)); g.addColorStop(1, shadeHex(c, 1.05));
    const ell = (P, k) => { X.save(); X.transform(va[0] * k, va[1] * k, vb[0] * k, vb[1] * k, P[0], P[1]); X.moveTo(1, 0); X.arc(0, 0, 1, 0, Math.PI * 2); X.restore(); };
    X.beginPath(); ell(A, 1); X.fillStyle = g; X.fill(); X.strokeStyle = '#000'; X.lineWidth = 1.1; X.stroke();
    X.beginPath(); ell(B, 1); X.fill(); X.stroke();
    const up = (P, k) => [P[0] + n[0] * ext * k, P[1] + n[1] * ext * k], at = t => [A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t];
    fill([up(A, 1), up(B, 1), up(B, -1), up(A, -1)], g);
    ink([up(A, -1), up(B, -1)], false, o.bot ? '#000' : 'rgba(40,24,10,0.45)', o.bot ? 1.1 : 1);
    if (o.top) ink([up(A, 1), up(B, 1)], false, '#000', 1.1);
    for (const [t0, t1] of o.black || []) { ink([up(at(t0), 1), up(at(t1), 1)], false, '#000', 1.1); ink([up(at(t0), -1), up(at(t1), -1)], false, '#000', 1.1); }
    if (o.cap) { const P = p1[0] + p1[2] > p0[0] + p0[2] ? B : A; X.beginPath(); ell(P, 0.8); X.fillStyle = dk(o.cap); X.fill(); }
  };
  // a window in a front face: a dark opening, its sill and the jamb turned to the light seen inside, an inked frame
  const win = (f, uc, hc, w, h) => {
    const O = quad(f, uc - w / 2, uc + w / 2, hc - h / 2, hc + h / 2), T = 0.08, I = quad(f, uc - w / 2, uc + w / 2, hc - h / 2, hc + h / 2, -T);
    X.save(); path(O); X.clip();
    fill(O, dk('#1c1a17'));
    fill([O[0], O[1], I[1], I[0]], dk(a >= 1 ? '#8f877a' : '#5a4029'));   // the sill
    fill([O[0], I[0], I[3], O[3]], dk(a >= 1 ? '#6e675c' : '#4a3626'));   // the jamb
    X.restore(); ink(O, true, '#000', 1.1);
  };
  // the keep's flat top: the rim round a recessed team deck (F), the far inner walls of the recess; rimC its colour
  const deckTop = (rimC, wallL, wallR) => {
    const R = [Q(0, keepH, 0), Q(mid, keepH, 0), Q(mid, keepH, mid), Q(0, keepH, mid)];
    fill(R, dk(rimC));
    const i0 = rimW, i1 = mid - rimW, O = [Q(i0, keepH, i0), Q(i1, keepH, i0), Q(i1, keepH, i1), Q(i0, keepH, i1)];
    X.save(); path(O); X.clip();
    fill([Q(i0, keepH, i0), Q(i1, keepH, i0), Q(i1, F, i0), Q(i0, F, i0)], dk(shadeHex(wallL, 0.78)));   // the far inner walls (z = i0 looks +z,
    fill([Q(i0, keepH, i0), Q(i0, keepH, i1), Q(i0, F, i1), Q(i0, F, i0)], dk(shadeHex(wallR, 0.78)));   // x = i0 looks +x), in the recess's shade
    const D = [Q(i0, F, i0), Q(i1, F, i0), Q(i1, F, i1), Q(i0, F, i1)], deck = dk(shadeHex(tc, 0.85));
    fill(D, deck); X.strokeStyle = 'rgba(0,0,0,0.16)'; X.lineWidth = 1; X.beginPath();
    for (let i = 1; i < 6; i++) { const t = i0 + (i1 - i0) * i / 6, p = Q(i0, F, t), q = Q(i1, F, t); X.moveTo(p[0], p[1]); X.lineTo(q[0], q[1]); }   // (boards along x)
    X.stroke();
    if (rimD > 1) fill([Q(i0, F, i0), Q(i1, F, i0), Q(i1, F, i0 + 0.22), Q(i0 + 0.22, F, i0 + 0.22), Q(i0 + 0.22, F, i1), Q(i0, F, i1)], 'rgba(0,0,0,0.13)');   // the far walls' shadow
    X.restore();
    ink([O[3], O[0], O[1]], false, SEAM, 1);   // (the far edges, where the rim drops to the walls: the near ones show no step)
  };
  const shadeUnder = () => {   // under the decks the keep's two front walls are in their shade, up to where the cloths meet them
    const dH = hK - 1.75; fill([Q(0, 0, mid), Q(mid, 0, mid), Q(mid, 0, 0), Q(mid, dH, 0), Q(mid, dH, mid), Q(0, dH, mid)], SHADOW_FILL);
  };
  // stone courses on a front face: light mortar seams, the joints staggered course to course
  const stone = (f, u0, u1, h0, h1, ch = 7, bw = 0.42, o = 0) => {
    X.save(); path(quad(f, u0, u1, h0, h1, o)); X.clip(); X.strokeStyle = SEAM; X.lineWidth = 1; X.beginPath();
    for (let h = h0, j = 0; h < h1; h += ch, j++) { const p = onF(f, u0, h, o), q = onF(f, u1, h, o); if (h > h0) { X.moveTo(p[0], p[1]); X.lineTo(q[0], q[1]); }
      for (let u = u0 + (j % 2 ? bw / 2 : 0) + bw * 0.5; u < u1; u += bw) { const m = onF(f, u, h, o), m2 = onF(f, u, Math.min(h + ch, h1), o); X.moveTo(m[0], m[1]); X.lineTo(m2[0], m2[1]); } }
    X.stroke(); X.restore();
  };

  // the garrison up on the deck: drawn after it, before the near parapet (logs, merlons) that stands in front of them
  const crew = () => { if (e.complete && e.garrison && e.garrison.length) drawRoofArchers2D(e, sx, sy, tcS, { top: keepH, inset: (mid - 2 * rimW) / mid, depth: rimD, hp: 5 }); };
  if (part !== 'front') {
    fill([Q(0, 0, 0), Q(mid, 0, 0), Q(mid, 0, mid), Q(0, 0, mid)], dk('#b7ad97')); ink([Q(0, 0, 0), Q(mid, 0, 0), Q(mid, 0, mid), Q(0, 0, mid)]);   // the keep's paving

    {
      const sY = hK - 0.02 * U, stoneAge = a >= 2;
      const wL = wood ? WOOD.plankL : stoneAge ? '#c7bea9' : '#f0e4c6', wR = wood ? WOOD.plankR : stoneAge ? '#a9a18f' : '#d6c9a8';
      fill(quad('L', 0, mid, 0, keepH), dk(wL)); fill(quad('R', 0, mid, 0, keepH), dk(wR));
      if (wood) for (const f of ['L', 'R']) {   // Dark: plank walls — the board seams, two studs flanking the window (the old keep's)
        X.strokeStyle = SEAM; X.lineWidth = 1; X.beginPath(); for (let h = 8; h < keepH; h += 8) { const p = onF(f, 0, h), q = onF(f, mid, h); X.moveTo(p[0], p[1]); X.lineTo(q[0], q[1]); } X.stroke();
        for (const u of [0.22, 0.78]) fill(quad(f, mid * u - 0.03, mid * u + 0.03, 0, keepH, 0.004), dk(f === 'L' ? '#6e5138' : '#5e452f')); }
      if (stoneAge) { stone('L', 0, mid, 0, keepH); stone('R', 0, mid, 0, keepH); }
      shadeUnder();
      if (a === 1) {   // the stone ground storey, a hair proud, up to where the cloths meet the keep
        const d = 0.012; fill(quad('L', -d, mid + d, 0, sY, d), dk('#cfc6b3')); fill(quad('R', -d, mid + d, 0, sY, d), dk('#b2aa98'));   // (its top: a hair's lip under the storey above)
        ink([Q(-d, sY, mid + d), Q(-d, 0, mid + d), Q(mid + d, 0, mid + d), Q(mid + d, 0, -d), Q(mid + d, sY, -d)], false); ink([Q(-d, sY, mid + d), Q(mid + d, sY, mid + d), Q(mid + d, sY, -d)], false);   // (its back edges hide behind the storey above)
        stone('L', -d, mid + d, 0, sY, 7, 0.42, d); stone('R', -d, mid + d, 0, sY, 7, 0.42, d);
      }
      // the windows: two a face (Dark: one, between its studs)
      for (const f of ['L', 'R']) for (const u of wood ? [0.5] : stoneAge ? [0.24, 0.76] : [0.34, 0.66]) win(f, mid * u, keepH * (a === 1 ? 0.75 : 0.68), (wood ? 8 : 6) / 32 * W / 3, 14);
      // the outline of the walls (the box's silhouette and its front corner)
      ink([Q(0, 0, mid), Q(mid, 0, mid), Q(mid, 0, 0), Q(mid, keepH, 0), Q(0, keepH, 0), Q(0, keepH, mid)]);
      ink([Q(mid, 0, mid), Q(mid, keepH, mid)], false);
      if (a === 1) ringBand(keepH - 6, keepH, ['#5e4330', '#4d3727', '#7a5a40'], true);   // (its top the rim's planks: one band round the deck)   // Feudal: the storey framed by a plate round its top (the 3D's)
      if (stoneAge) {   // a team shield centred on each face: the team's colour, gold quarters
        const w = 8 / U, h = 10, y0 = keepH * 0.66 - h / 2;
        for (const f of ['L', 'R']) { const c = mid / 2, o = 0.012;
          fill(quad(f, c - w / 2, c + w / 2, y0, y0 + h, o), dk(f === 'L' ? tc : tcD));
          fill(quad(f, c, c + w / 2, y0 + h / 2, y0 + h, o), dk(f === 'L' ? '#e6c34a' : '#c9a838')); fill(quad(f, c - w / 2, c, y0, y0 + h / 2, o), dk(f === 'L' ? '#e6c34a' : '#c9a838')); }
      }
      // the top: the rim round the recessed deck (Feudal planks, Castle plain stone)
      const mH = 7, q = rimW - 0.03, pd = 0.025;
      const pier = (cx, cz) => { const ux = cx ? -1 : 1, uz = cz ? -1 : 1;   // a corner pier, a little proud of both walls, up through the corner merlon
        const x0 = Math.min(cx - ux * pd, cx + ux * q), x1 = Math.max(cx - ux * pd, cx + ux * q), z0 = Math.min(cz - uz * pd, cz + uz * q), z1 = Math.max(cz - uz * pd, cz + uz * q);
        // its faces as far as they show: a side face turned inward runs inside the keep below the rim, so only its
        // proud sliver shows there (above the rim, beside the merlons, all of it)
        const top = keepH + mH, inX = x1 < mid - 1e-6, inZ = z1 < mid - 1e-6, cL = '#e4ddcc', cR = '#c6bfae';
        const back = inX && inZ, h0 = back ? keepH : 0;   // (the far pier: only its top, above the rim)
        const fL = inZ && !back ? [Q(mid, 0, z1), Q(x1, 0, z1), Q(x1, top, z1), Q(x0, top, z1), Q(x0, keepH, z1), Q(mid, keepH, z1)] : [Q(x0, h0, z1), Q(x1, h0, z1), Q(x1, top, z1), Q(x0, top, z1)];
        const fR = inX && !back ? [Q(x1, 0, mid), Q(x1, 0, z1), Q(x1, top, z1), Q(x1, top, z0), Q(x1, keepH, z0), Q(x1, keepH, mid)] : [Q(x1, h0, z1), Q(x1, h0, z0), Q(x1, top, z0), Q(x1, top, z1)];
        const sil = back ? [Q(x0, h0, z1), Q(x1, h0, z1), Q(x1, h0, z0), Q(x1, top, z0), Q(x0, top, z0), Q(x0, top, z1)]
          : inX ? [Q(x0, 0, z1), Q(x1, 0, z1), Q(x1, 0, mid), Q(x1, keepH, mid), Q(x1, keepH, z0), Q(x1, top, z0), Q(x0, top, z0), Q(x0, top, z1)]
          : inZ ? [Q(mid, 0, z1), Q(x1, 0, z1), Q(x1, 0, z0), Q(x1, top, z0), Q(x0, top, z0), Q(x0, top, z1), Q(x0, keepH, z1), Q(mid, keepH, z1)]
          : [Q(x0, 0, z1), Q(x1, 0, z1), Q(x1, 0, z0), Q(x1, top, z0), Q(x0, top, z0), Q(x0, top, z1)];
        return { k: x0 + z0 + q, f: () => { fill(fL, dk(cL)); fill(fR, dk(cR)); fill([Q(x0, top, z1), Q(x1, top, z1), Q(x1, top, z0), Q(x0, top, z0)], dk('#ece6d8'));
          if (!inZ) { X.save(); path(fL); X.clip(); stone('L', x0, x1, 0, top, 9, 0.3, z1 - mid); X.restore(); }
          if (!inX) { X.save(); path(fR); X.clip(); stone('R', z0, z1, 0, top, 9, 0.3, x1 - mid); X.restore(); }
          ink(sil, true, '#000', 1.1); } }; };
      if (stoneAge) pier(0, 0).f();   // (the far one: the deck hides all but its top)
      if (stoneAge) deckTop('#cdc4b0', '#cdc4b0', '#b3ab98'); else if (wood) deckTop('#c8a878', WOOD.plankL, WOOD.plankR); else deckTop('#7a5a40', '#7a5a40', '#664a34');
      crew();
      if (a !== 1) ink([Q(0, keepH, mid), Q(mid, keepH, mid), Q(mid, keepH, 0)], false);   // (Feudal: the top plate covers this edge)
      if (stoneAge) {   // merlons on the rim, one piece with the walls (no seam at their foot), and the corner piers rising through
        // the corner ones; drawn back to front
        const parts = [];
        for (const m of [1, 2]) { const t = (mid - rimW) * m / 3; parts.push([t, 0], [0, t], [t, mid - rimW], [mid - rimW, t]); }
        const all = parts.map(([x0, z0]) => ({ k: x0 + z0 + rimW, f: () => {
          const x1 = x0 + rimW, z1 = z0 + rimW, a0 = Q(x0, keepH, z1), b0 = Q(x1, keepH, z1), c0 = Q(x1, keepH, z0), a1 = Q(x0, keepH + mH, z1), b1 = Q(x1, keepH + mH, z1), c1 = Q(x1, keepH + mH, z0), d1 = Q(x0, keepH + mH, z0);
          const lC = z1 >= mid - 1e-6 ? wL : '#cdc4b0', rC = x1 >= mid - 1e-6 ? wR : '#b3ab98';   // (an outer face is the wall's own)
          fill([a0, b0, b1, a1], dk(lC)); fill([b0, c0, c1, b1], dk(rC)); fill([a1, b1, c1, d1], dk('#d9d1bf'));
          ink([a0, a1, d1, c1, c0], false); ink([a1, b1, c1], false); ink([b0, b1], false); } }));
        for (const [cx, cz] of [[mid, 0], [0, mid], [mid, mid]]) all.push(pier(cx, cz));
        all.sort((p, q2) => p.k - q2.k).forEach(p => p.f());
      }
      // the beam each cloth hangs from, along the wall (Feudal a timber, Castle a stone ledge)
      if (!wood) {
      ringBand(hK, hK + 6, a === 1 ? ['#5e4330', '#4d3727', '#6e5040'] : ['#d8d0bd', '#bab29f', '#e2dbca'], false);
      }
    }

    // Under each cloth: posts at its eave corners (its frame taken to run just under the cloth), the goods
    // lined along the eave (the ground under the cloth stays free to walk); back to front
    const C = TC_CANVAS, soft = 0.45, run = W - mid - cOut;
    const under = (dd, uu) => { const t = (dd - cOut) / run, u = uu / mid, c = (u * C.n) % 1; return hK + (hO - hK) * t - (C.sag * soft * 4 * t * (1 - t) + C.fold * t * (2 - t) * Math.sin(Math.PI * c) + C.drape * soft * 4 * u * (1 - u) * t * t) - C.thick * 0.6; };
    const pi = 0.09, ps = 0.045, postC = '#5e4632';
    const items = [];
    for (const side of [0, 1]) {   // 0: the right cloth (x past the keep), 1: the left (z past it); P(along the eave, out from the keep)
      const P = (v, w2) => side ? [v, w2] : [w2, v], L = mid - 2 * pi - 0.5, G = t => P(pi + 0.25 + L * t, W - 0.32);
      const add = (xz, f) => items.push({ k: xz[0] + xz[1], f });
      if (a >= 2) for (const v of [pi, mid - pi]) { const [px, pz] = P(v, W - pi); add([px, pz - 0.01], () => box(px - 0.08, pz - 0.08, px + 0.08, pz + 0.08, 0, 0.16 * U, '#d6cdbb', '#b8b0a0', '#e0d8c8', 'hull')); }
      for (const v of [pi, mid - pi]) { const [px, pz] = P(v, W - pi); add([px, pz], () => round(px, pz, ps, ps, a >= 2 ? 0.16 * U : 0, under(W - mid - pi, v) + 1, postC, null)); }   // (each up into the cloth where it stands; Castle: from its plinth's top)
      // the goods
      const barrel = t => { const [x, z] = G(t); add([x, z], () => round(x, z, 0.13, 0.13, 0, 0.31 * U, '#a9804e', '#c9a273')); };
      const sack = (t, col) => { const [x, z] = G(t); add([x, z], () => round(x, z, 0.14, 0.075, 0, 0.24 * U, col, shadeHex(col, 1.05))); };
      const crate = (t, h = 0.27) => { const [x, z] = G(t); add([x, z], () => box(x - h / 2, z - h / 2, x + h / 2, z + h / 2, 0, h * U, '#c9a26e', '#a8834f', '#dbb987', 'hull')); };
      if (!side) { barrel(0); barrel(0.3); sack(0.62, '#e3d3a8');
        if (a >= 1) { const [x, z] = G(1); add([x, z], () => { round(x, z, 0.09, 0.09, 0, 0.14 * U, '#7a5a3a', '#94714c'); box(x - 0.05, z - 0.11, x + 0.05, z + 0.11, 0.14 * U, 0.21 * U, '#4d5257', '#3b3f43', '#61676d', 'hull'); }); }
        else barrel(1); }
      else { if (wood) { const [x, z] = G(0.2); add([x, z], () => { for (const [dy, dz] of [[0.06, -0.1], [0.06, 0.01], [0.06, 0.12], [0.15, -0.045], [0.15, 0.065]]) rod([x - 0.24, dy, z + dz], [x + 0.24, dy, z + dz], 0.055, '#9c7046', { cap: '#d9b98a', top: true, bot: true }); }); }
        else { crate(0); crate(0.3, 0.22); }
        sack(0.65, '#c9a46a'); sack(1, '#e3d3a8'); }
    }
    items.sort((p, q2) => p.k - q2.k).forEach(it => it.f());
  }
  if (part !== 'back') {
    drawTCAnnexRoof(sx, sy, -1, tc, tcD, darken, { hK, hO, soft: 0.45, out: [-s * cOut, s * cOut / 2] });
    drawTCAnnexRoof(sx, sy, +1, tc, tcD, darken, { hK, hO, soft: 0.45, out: [s * cOut, s * cOut / 2] });
    if (e.complete) drawWavingFlag(sx, sy, F - 26, dk(tc), dk(tcD), a >= 2 ? keepH + 28 - F : 42);
  }
}
// A TC's garrisoned villagers up on its keep (render-units' roofCrew: where each stands, walking, aiming), as
// drawPerson2D figures — each villager's own look with a bow — in the keep's authored frame (sx, sy: its top corner;
// tcS: its scale), the front parapet hiding their legs. Viewer-only.
const roofFigs2D = new WeakMap();
function drawRoofArchers2D(e, sx, sy, tcS, deck = { top: 60, inset: 38 / 48, depth: 5, hp: 5 }){   // deck: the keep top's height, the floor's inset and drop, the parapet over it (art px)
  const R = roofCrew(e), cd = e.atkCooldown || 0;
  if (R.down) return;   // (inside the keep: the 2D's keep stands whole, so out of sight)
  let figs = roofFigs2D.get(e); if (!figs) roofFigs2D.set(e, figs = []);
  // the keep floor's diamond (the recess: inset 38/48, dropped 5), u along world x, v along world y
  const rcx = sx, rcy = sy + 24 - deck.top, ins = ([x, y]) => [rcx + (x - rcx) * deck.inset, rcy + (y - rcy) * deck.inset + deck.depth];
  const N = ins([sx, rcy - 24]), E = ins([sx + 48, rcy]), S = ins([sx, rcy + 24]), W = ins([sx - 48, rcy]);
  const at = (u, v) => [N[0] + u * (E[0] - N[0]) + v * (W[0] - N[0]), N[1] + u * (E[1] - N[1]) + v * (W[1] - N[1])];
  const order = R.figs.map((f, i) => i).sort((a, b) => (R.figs[a].u + R.figs[a].v) - (R.figs[b].u + R.figs[b].v));   // back to front
  X.save();
  const hp = deck.hp;   // the parapet's top over the floor: what stands behind it below that line is hidden
  X.beginPath(); X.moveTo(W[0], W[1] - hp); X.lineTo(S[0], S[1] - hp); X.lineTo(E[0], E[1] - hp); X.lineTo(E[0], E[1] - 200); X.lineTo(W[0], W[1] - 200); X.closePath(); X.clip();
  for (const i of order) {
    const c = R.figs[i], vil = entitiesById.get(e.garrison[i]);
    let f = figs[i]; if (!f) figs[i] = f = { id: -1e6 - e.id * 16 - i, type: 'unit', utype: 'archer', __civ: true, path: [], facing: 1, hp: 1 };
    Object.assign(f, { team: e.team, female: !!(vil && vil.female), x: c.x, y: c.y, dir: c.hd / (Math.PI / 4), atkCooldown: R.firing && !c.moving ? cd : 0, target: R.firing && !c.moving ? e.id : null });
    f.path = c.moving ? [{ x: c.x, y: c.y }] : [];   // (walking along the parapet)
    const [px, py] = at(c.u, c.v);
    X.save(); X.translate(px, py); X.scale(UNIT_SCALE / tcS, UNIT_SCALE / tcS); drawPerson2D(f); X.restore();
  }
  X.restore();
}
// A Castle's garrison figure (render-units' castleYard) for drawPerson2D, its look the garrisoned villager's: up a
// tower, with a bow (drawRoofArchers2D's), loosing with the volleys
const yardFigs2D = new WeakMap();
// A barracks' yard spearman (barracksCrew, render-units) drawn by the 2D person rig: a stand-in unit at his spot, on his
// clock — walking, thrusting (his reload set so the swing lands on his t), or falling (his age as a corpse's)
const yardSpear2D = new WeakMap();
function drawYardSpear2D(c, f){
  let o = yardSpear2D.get(f); if (!o) yardSpear2D.set(f, o = { id: -3e7 - c.e.id * 4 - f.i, type: 'unit', utype: 'spearman', path: [], facing: 1, hp: 1, carrying: 0 });
  Object.assign(o, { team: c.team, x: f.x - 0.5, y: f.z - 0.5, dir: f.hd / (Math.PI / 4), __deathAge: f.kind === 'die' ? f.t : undefined, path: [] });
  o.__act = f.kind === 'die' ? null : { kind: f.kind, t: f.t, opt: { unit: 'spearman', eq: soldierGear(o) } };
  const p = mapToScreen(o.x, o.y); X.save(); X.translate(Math.round(p.sx), Math.round(p.sy + HALF_TH)); X.scale(UNIT_SCALE, UNIT_SCALE); drawPerson2D(o); X.restore();   // (a unit's size, where he stands)
}
function castleYardFig2D(e, f, Y){
  let figs = yardFigs2D.get(e); if (!figs) yardFigs2D.set(e, figs = new Map());
  let o = figs.get(f.id); if (!o) figs.set(f.id, o = { id: -1e7 - f.id, type: 'unit', path: [], facing: 1, hp: 1, carrying: 0 });   // (its own drawn state: not the parked villager's)
  const shoot = f.top && Y.firing;
  Object.assign(o, { utype: f.top ? 'archer' : 'villager', __civ: f.top, team: e.team, female: f.female, x: e.x - 0.5 + f.u, y: e.y - 0.5 + f.v, dir: f.hd / (Math.PI / 4),
    atkCooldown: shoot ? e.atkCooldown || 0 : 0, target: shoot ? e.id : null });
  o.path = f.moving ? [{ x: o.x, y: o.y }] : [];
  return o;
}
// A farm's standing wheat, in the wind (its field baked without it: drawBaked). The 3D's sway (pov3d's wheat shader):
// a stalk's own plus a gust rolling over the field, by its spot in the world, on the animation clock — its top led
// 0.29·wave·height px aside. Each sheaf a cached sprite (by tone and height: all the clump's shape), sheared for its
// lean and the wind; the sheaf coming up on a field being sown also scaled from its foot.
const _farmWheat = new WeakMap(), _wheatSprites = new Map(); let _wheatSc = 0;
const WHEAT_SPR = { w: 26, h: 22, ox: 13, oy: 19 };   // (art px; the foot at ox, oy)
function wheatSprite(n, fseed, darken, sc){
  const k = (n % 2) + '|' + ((n * 3 + fseed) % 3) + '|' + (darken ? 1 : 0); let c = _wheatSprites.get(k); if (c) return c;
  c = document.createElement('canvas'); c.width = Math.ceil(WHEAT_SPR.w * sc); c.height = Math.ceil(WHEAT_SPR.h * sc);
  const x = c.getContext('2d'); x.scale(sc, sc);
  const gold = col => darken ? darkenColor(col) : col, lean = (((n * 13 + fseed) % 5) - 2) * 0.55, px = WHEAT_SPR.ox, py = WHEAT_SPR.oy;
  const clump = wheatClump(n, fseed).sort((a, b) => b.z - a.z).map(s => ({ ...s, tx: s.tx - lean })), [E0, E1] = WHEAT_EAR;
  x.lineWidth = 1; x.lineCap = 'round';
  for (const t of [0, 1]) { x.strokeStyle = gold(WHEAT_GOLD.stalk[t]); x.beginPath(); for (const s of clump) if (s.tone === t) { x.moveTo(px + s.bx, py); x.lineTo(px + s.tx, py - s.h); } x.stroke(); }
  for (const s of clump) { const a = Math.atan2(s.tx - s.bx, s.h);
    x.fillStyle = gold(WHEAT_GOLD.ear[s.tone]); x.beginPath(); x.ellipse(px + s.tx + Math.sin(a) * E1 * 0.8, py - s.h - Math.cos(a) * E1 * 0.8, E0, E1, a, 0, Math.PI * 2); x.fill(); }
  _wheatSprites.set(k, c); return c;
}
// Who stands among a farm's wheat this frame (render.js, before drawing): their feet, by farm — the stalks part round them
const _wheatWalkers = new Map(), _farmWheatAt = new WeakMap(); let _wheatFrame = 0;
// the farms whose sheaves might stand about a foot: its tile's, and the ones beside it (sheaves reach a tile edge)
function farmsAboutFoot(f, out){ const rx = Math.round(f.wx), ry = Math.round(f.wy); out.length = 0;
  for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [-1, 0], [0, -1], [1, 1]]) { const fm = buildingAtTile(rx + dx, ry + dy, b => b.btype === 'FARM'); if (fm && !out.includes(fm)) out.push(fm); } return out; }
function wheatWalkersFrame(list){
  _wheatWalkers.clear(); _wheatFrame++; const near = [];
  for (const e of list) { if (e.type !== 'unit' || e.garrisonedIn || e.hp <= 0 || (e.utype === 'dragon' && dragonAloft(e))) continue;
    const f = unitFootScreen(e); for (const fm of farmsAboutFoot(f, near)) { let a = _wheatWalkers.get(fm); if (!a) _wheatWalkers.set(fm, a = []); a.push(f); } }
}
// After a unit is drawn: the sheaves standing just in front of its feet, again, over its legs (as it wades through)
function wheatOverUnit(e){
  if (window._maskDraw || !_wheatWalkers.size) return;
  const f = unitFootScreen(e), near = farmsAboutFoot(f, []);
  for (const fm of near) { const at = _farmWheatAt.get(fm); if (at && at.frame === _wheatFrame) drawFarmWheat(fm, at.sx, at.sy, at.darken, f); }
}
function drawFarmWheat(e, sx, sy, darken, over){
  const L = _farmWheat.get(e); if (!L || !L.length) return;
  if (!over) _farmWheatAt.set(e, { sx, sy, darken, frame: _wheatFrame });
  const walkers = _wheatWalkers.get(e), R = 14.5;   // (R: 0.32 tile, the 3D's push reach, in px with the iso squash undone)
  const sc = Math.ceil(ZOOM * (window.devicePixelRatio || 1)); if (sc !== _wheatSc) { _wheatSprites.clear(); _wheatSc = sc; }
  const M = X.getTransform(), fseed = e.x * 7 + e.y * 13, N = FARM_CROP_ROWS.length * FARM_CROP_COLS, sp = farmSprout(e), at = animTick, w = e.w || 2, h = e.h || 2;
  for (const q of L) {
    const g = sp && (q.n * 7 + fseed) % N === sp.k ? sp.g : 1; if (g < 0.03) continue;
    const bx = sx + q.dx, by = sy + q.dy;
    if (over && !(by > over.y && by - over.y < 13 && Math.abs(bx - over.x) < 12)) continue;   // (over a unit: only the sheaves before its legs)
    const H = 7.5 + (((q.n * 3 + fseed) % 3) - 1) * 0.8, lean = (((q.n * 13 + fseed) % 5) - 2) * 0.55;
    const wx = e.x + w * farmSheafU(q.ri, q.i), wz = e.y + h * FARM_CROP_ROWS[q.ri];
    const wave = Math.sin(at * 0.05 + wx * 2.3 + wz * 1.7) * 0.35 + Math.max(0, Math.sin(at * 0.03 - (wx - wz) * 1.6)) * 0.9;
    let push = 0;   // a unit among the stalks: they lean away from it (as the 3D's), never folding flat
    if (walkers) for (const f of walkers) { const ddx = bx - f.x, ddy = (by - f.y) * 2, d = Math.hypot(ddx, ddy); if (d < R && d > 0.01) push += ddx / d * Math.min((1 - d / R) * 1.6, 0.55) * H; }
    const k = -(lean + 0.294 * wave * H + push) / H, px = bx, py = by;   // (the shear: its top led lean + sway + push aside)
    X.setTransform(M.a * g, M.b * g, (M.a * k + M.c) * g, (M.b * k + M.d) * g, M.a * px + M.c * py + M.e, M.b * px + M.d * py + M.f);
    X.drawImage(wheatSprite(q.n, fseed, darken, sc), -WHEAT_SPR.ox, -WHEAT_SPR.oy, WHEAT_SPR.w, WHEAT_SPR.h);
  }
  X.setTransform(M);
}
function drawBaked(owner, key, ax, ay, l, t, w, h, draw){
  const sc = Math.ceil(ZOOM * (window.devicePixelRatio || 1)), k = key + '|' + sc;
  let bk = _bakes.get(owner);
  if (!bk || bk.k !== k) {
    const c = document.createElement('canvas'); c.width = Math.ceil(w * sc); c.height = Math.ceil(h * sc);
    const cx = c.getContext('2d'); cx.scale(sc, sc);
    const sv = X; X = cx; try { draw(-l, -t); } finally { X = sv; }
    _bakes.set(owner, bk = { k, c });
  }
  X.drawImage(bk.c, ax + l, ay + t, w, h);
}

// How far past the screen edge a building's footprint centre may sit and still show: half its diamond's width plus its
// art's height (the conservative pad the outline boxes use) — a flat 100px culled a 4x4 Town Center half in view.
function buildingCullMargin(fw, fh){ return (fw + fh) / 2 * HALF_TW + 60 + 18 * Math.max(fw, fh) + 16; }

// pov3d's shaftHouse, projected (tile-local → screen; SHAFT), back to front: the floor, the pit and its fire, the far
// post, the bucket below the eaves, the other posts, the beam ring, the roof, the collar, the head-frame (far legs, the
// bucket in it, near legs, braces), its cap, the wheel between its bearing blocks. A site: the frame, no fire or wheel.
function drawShaftHouse2D(sx, sy, e, tc, darken){
  const S=SHAFT, W=(x,y,z)=>[sx+(x-z)*HALF_TW, sy+(x+z)*HALF_TH-y*TREE_HPX], dk=c=>darken?darkenColor(c):c, done=e.complete;
  const poly=(pts,col,line=true)=>{X.fillStyle=col;X.beginPath();X.moveTo(...pts[0]);for(const q of pts.slice(1))X.lineTo(...q);X.closePath();X.fill();if(line)X.stroke();};
  // a box: its three faces filled, one outline round the silhouette (per-face strokes swamp thin posts in black)
  const box=(x0,z0,x1,z1,y0,y1,top,left,right,lw=1.2)=>{ poly([W(x0,y0,z1),W(x1,y0,z1),W(x1,y1,z1),W(x0,y1,z1)],left,false); poly([W(x1,y0,z0),W(x1,y0,z1),W(x1,y1,z1),W(x1,y1,z0)],right,false);
    poly([W(x0,y1,z0),W(x1,y1,z0),W(x1,y1,z1),W(x0,y1,z1)],top,false); poly([W(x0,y1,z0),W(x1,y1,z0),W(x1,y0,z0),W(x1,y0,z1),W(x0,y0,z1),W(x0,y1,z1)],'rgba(0,0,0,0)',false); X.lineWidth=lw; X.stroke(); X.lineWidth=1.2; };
  const {cx,cz,hw,b0,wH,Yr,Yc,rc,ho,H,wr,wy,po}=S, X0=cx-hw, X1=cx+hw, Z0=cz-hw, Z1=cz+hw, TW=dk('#8a6a44'), TL=dk('#a5835a'), TD=dk('#6e5138');
  const seam=dk('#2e2216'), up=shaftLift(animTick), by=S.lo+up*(S.hi-S.lo);
  X.strokeStyle='#000';X.lineWidth=1.2;X.lineJoin='round';
  box(X0-0.03,Z0-0.03,X1+0.03,Z1+0.03,0,b0,dk('#b3ab9b'),dk('#a39a89'),dk('#8f8778'));                        // the stone floor
  if(done){ poly([W(cx-po,b0,cz-po),W(cx+po,b0,cz-po),W(cx+po,b0,cz+po),W(cx-po,b0,cz+po)],'#14110e',false);            // the pit, its glow and flames
    const k=0.6+0.4*Math.sin(animTick*0.08)*Math.sin(animTick*0.031), g=po*0.6;
    poly([W(cx-g,b0,cz-g),W(cx+g,b0,cz-g),W(cx+g,b0,cz+g),W(cx-g,b0,cz+g)],dk(`rgb(255,${Math.round(77+77*k)},${Math.round(15*k)})`),false); }
  const flames=()=>{
    for(const [dx,dz,fh,col,ph] of [[-0.05,-0.03,0.09,'#ff7a1a',0],[0.05,0.04,0.11,'#ffb02e',2],[0,0,0.15,'#ffd44a',4],[-0.03,0.05,0.08,'#ff7a1a',1],[0.05,-0.05,0.08,'#ff7a1a',3]]){
      const h=fh*(0.75+0.25*Math.sin(animTick*0.21+ph)+0.12*Math.sin(animTick*0.47+ph*2)), [fx,fy]=W(cx+dx,b0,cz+dz), [,ty]=W(cx+dx,b0+h,cz+dz);
      X.fillStyle=dk(col);X.beginPath();X.moveTo(fx-2.6,fy);X.lineTo(fx+2.6,fy);X.lineTo(fx,ty);X.closePath();X.fill(); } };
  const pr=0.022, post=(px,pz)=>box(px-pr,pz-pr,px+pr,pz+pr,b0,wH-0.04,TL,TW,TD,0.9);
  const bucket=()=>{ const [rx,ry]=W(cx,by+0.1,cz), [,ty]=W(cx,wy-wr,cz); X.strokeStyle=dk('#3a3027');X.lineWidth=1;X.beginPath();X.moveTo(rx,ry);X.lineTo(rx,ty);X.stroke();
    const r0=0.055, r1=0.062, [bx,b1]=W(cx,by,cz), [,b2]=W(cx,by+0.1,cz), e0=r0*HALF_TW*Math.SQRT2, e1=r1*HALF_TW*Math.SQRT2;
    X.strokeStyle='#000';X.lineWidth=1.2;X.fillStyle=dk('#5c4430');X.beginPath();X.moveTo(bx-e1,b2);X.lineTo(bx-e0,b1);X.ellipse(bx,b1,e0,e0/2,0,Math.PI,0,true);X.lineTo(bx+e1,b2);X.closePath();X.fill();X.stroke();
    X.fillStyle=dk('#e8b90f');X.beginPath();X.ellipse(bx,b2,e1,e1/2,0,0,Math.PI*2);X.fill();X.stroke(); };
  post(X0+pr,Z0+pr);
  // the bucket down the pit: seen only through its mouth (above the floor, or within the opening), the fire over it
  if(done){ const sunk=by<b0;
    if(sunk){ const [,fy]=W(cx,b0,cz), m=[W(cx-po,b0,cz-po),W(cx+po,b0,cz-po),W(cx+po,b0,cz+po),W(cx-po,b0,cz+po)];
      X.save();X.beginPath();X.moveTo(-1e5,-1e5);X.lineTo(1e5,-1e5);X.lineTo(1e5,fy);X.lineTo(-1e5,fy);X.closePath();   // (both clockwise: their union)
      X.moveTo(...m[0]);for(const q of m.slice(1))X.lineTo(...q);X.closePath();X.clip(); }
    bucket(); if(sunk) X.restore(); flames(); }                                                                 // (the roof hides it up there)
  post(X1-pr,Z0+pr); post(X0+pr,Z1-pr); post(X1-pr,Z1-pr);
  const bt=0.044, y0=wH-0.04;   // the beam ring: the far beams' inner faces, the near beams' outer
  poly([W(X0,y0,Z0+bt),W(X1,y0,Z0+bt),W(X1,wH,Z0+bt),W(X0,wH,Z0+bt)],TD); poly([W(X0+bt,y0,Z0),W(X0+bt,y0,Z1),W(X0+bt,wH,Z1),W(X0+bt,wH,Z0)],TD);
  poly([W(X0,y0,Z1),W(X1,y0,Z1),W(X1,wH,Z1),W(X0,wH,Z1)],TW); poly([W(X1,y0,Z0),W(X1,y0,Z1),W(X1,wH,Z1),W(X1,wH,Z0)],TD);
  // the roof: four hipped faces, the far two first — lit from the upper left (top > left > right)
  const R=hw+S.ov, base=[[cx-R,cz-R],[cx+R,cz-R],[cx+R,cz+R],[cx-R,cz+R]], tip=[[cx-rc,cz-rc],[cx+rc,cz-rc],[cx+rc,cz+rc],[cx-rc,cz+rc]], rl=dk(tc);
  for(const [i,shade] of [[0,0.1],[3,0],[1,0.28],[2,0.14]]){ const j=(i+1)%4, q=[W(base[i][0],wH,base[i][1]),W(base[j][0],wH,base[j][1]),W(tip[j][0],Yr,tip[j][1]),W(tip[i][0],Yr,tip[i][1])];
    poly(q,rl); if(shade){X.fillStyle=`rgba(0,0,0,${shade})`;X.beginPath();X.moveTo(...q[0]);for(const p of q.slice(1))X.lineTo(...p);X.closePath();X.fill();}
    drawShingles2D(q[3],q[2],q[1],q[0],3); X.strokeStyle='#000';X.lineWidth=1.2;X.beginPath();X.moveTo(...q[0]);for(const p of q.slice(1))X.lineTo(...p);X.closePath();X.stroke(); }
  // the collar: a box round the shaft, open on top
  box(cx-rc,cz-rc,cx+rc,cz+rc,Yr-0.03,Yc,TL,TW,TD,0.9);
  const hole=[W(cx-ho,Yc,cz-ho),W(cx+ho,Yc,cz-ho),W(cx+ho,Yc,cz+ho),W(cx-ho,Yc,cz+ho)], dp=0.08;   // the opening: dark, its far inner walls
  X.save(); poly(hole,'#14110e',false); X.clip();
  poly([W(cx-ho,Yc,cz-ho),W(cx+ho,Yc,cz-ho),W(cx+ho,Yc-dp,cz-ho),W(cx-ho,Yc-dp,cz-ho)],TD,false); poly([W(cx-ho,Yc,cz-ho),W(cx-ho,Yc,cz+ho),W(cx-ho,Yc-dp,cz+ho),W(cx-ho,Yc-dp,cz-ho)],TW,false);
  X.restore(); X.beginPath();X.moveTo(...hole[0]);for(const q of hole.slice(1))X.lineTo(...q);X.closePath();X.strokeStyle=seam;X.lineWidth=0.7;X.stroke();X.strokeStyle='#000';X.lineWidth=1.2;
  // the head-frame: legs from the collar's corners, tapering to the cap
  const lb=0.105, lt=0.07, leg=(sx_,sz_,y)=>{ const r=lb+(lt-lb)*(y-Yc)/(H-Yc); return W(cx+sx_*r,y,cz+sz_*r); }, ym=(Yc+H)/2;
  // the timbers at the 3D's own girth (poles 0.022, braces 0.014 — a hair's breadth of black each), so the tower stays
  // open between its legs as in 3D; fatter 2D legs close it into a dark column
  const beam=(a,b,wa,wb,col)=>{ const dx=b[0]-a[0], dy=b[1]-a[1], l=Math.hypot(dx,dy)||1, nx=-dy/l/2, ny=dx/l/2;
    const q=[[a[0]+nx*wa,a[1]+ny*wa],[b[0]+nx*wb,b[1]+ny*wb],[b[0]-nx*wb,b[1]-ny*wb],[a[0]-nx*wa,a[1]-ny*wa]]; poly(q,col,false);
    X.lineWidth=0.9;X.beginPath();X.moveTo(...q[0]);X.lineTo(...q[1]);X.moveTo(...q[2]);X.lineTo(...q[3]);X.stroke();X.lineWidth=1.2; };   // (its ends butt into other timber: un-inked)
  const gw=HALF_TW*Math.SQRT2*2, Leg=(i,j)=>beam(leg(i,j,Yc),leg(i,j,H),0.022*gw,0.022*gw,TW), brace=(a,b)=>beam(leg(...a,ym),leg(...b,ym),0.014*gw,0.014*gw,TL);
  Leg(-1,-1); brace([-1,-1],[1,-1]); brace([-1,-1],[-1,1]);                                                      // back to front: the far leg and its braces,
  if(done&&by+0.1>Yc-0.1){ const A=W(cx-rc,Yc,cz+rc), B=W(cx+rc,Yc,cz+rc), C=W(cx+rc,Yc,cz-rc);   // the bucket up in it: only above the collar's near rim
    X.save();X.beginPath();X.moveTo(...A);X.lineTo(...B);X.lineTo(...C);X.lineTo(C[0],C[1]-400);X.lineTo(A[0],A[1]-400);X.closePath();X.clip(); bucket(); X.restore(); }
  brace([1,-1],[1,1]); brace([-1,1],[1,1]); Leg(1,-1); Leg(-1,1); Leg(1,1);                                     // the near braces, the legs over their ends
  box(cx-0.1,cz-0.1,cx+0.1,cz+0.1,H,H+0.035,TL,TW,TD,0.9);                                                          // the cap
  const blk=s_=>box(cx-0.025,cz+s_*0.035-(s_<0?0.03:0),cx+0.025,cz+s_*0.035+(s_>0?0.03:0),H+0.035,wy+0.02,TL,TW,TD,0.9);
  blk(-1);                                                                                                      // the far bearing block, the wheel, the near one
  if(done){ const ang=-up*(S.hi-S.lo)/wr, ring=Array.from({length:28},(_,i)=>{const a=i/28*Math.PI*2;return W(cx+Math.cos(a)*wr,wy+Math.sin(a)*wr,cz);});
    X.lineCap='round';X.beginPath();
    for(const a of [ang,ang+Math.PI/2]){X.moveTo(...W(cx-Math.cos(a)*wr,wy-Math.sin(a)*wr,cz));X.lineTo(...W(cx+Math.cos(a)*wr,wy+Math.sin(a)*wr,cz));}
    X.strokeStyle='#000';X.lineWidth=2.8;X.stroke();X.strokeStyle=dk('#a5835a');X.lineWidth=1.5;X.stroke();
    X.strokeStyle='#000';X.lineWidth=3.2;X.beginPath();ring.forEach((q,i)=>i?X.lineTo(...q):X.moveTo(...q));X.closePath();X.stroke();X.strokeStyle=dk('#86643f');X.lineWidth=1.9;X.stroke();X.lineCap='butt'; }
  X.strokeStyle='#000';X.lineWidth=1.2; blk(1);
  X.fillStyle=dk('#3a3027');X.beginPath();X.arc(...W(cx,wy,cz+0.065),1,0,Math.PI*2);X.fill();                 // the axle's end
  if(done){ const [mx,my]=W(cx-0.1,wy+wr,cz+0.1); drawChimneySmoke(mx,my-4); }                              // smoke risen through the tower, clear of the wheel
}
function drawBuilding(e, part = null){
  let b=BLDGS[e.btype];
  if(!b)return; // unknown btype: skip this entity instead of crashing the whole frame on b.w
  // A wall standing where a gate, a tower or a stone piece is being placed (ghostOverlay): it will be gone — not drawn.
  if (window._ghostTiles && !window._ghostDraw && !window._maskDraw && !e.ghost && isWallBtype(e.btype)) { const g = window._ghostTiles.get(e.y * MAP + e.x); if (g && g.btype !== e.btype) return; }

  // (standing in the world, on the ground's own picture — not a ghost, a silhouette or the gallery: there a yard or a
  // camp keeps its painted pad)
  const inWorld = !window._ghostDraw && !window._maskDraw && !e.ghost && e.id >= 0 && typeof groundArt === 'function';
  let ownerAge = (teamAge && isPlayerTeam(e.team)) ? teamAge[e.team] : 0;
  let aw = AGE_WALLS[ownerAge] || AGE_WALLS[1];
  let cx=e.x+b.w/2,cy=e.y+b.h/2;
  let p=groundToScreen(cx,cy);
  let sx=Math.round(p.sx), sy=Math.round(p.sy);
  if(isOffscreen(sx,sy,buildingCullMargin(e.w||b.w, e.h||b.h)))return;
  let bw=b.w*HALF_TW, bhh=b.h*HALF_TH;
  sy-=bhh;
  // A selection outline / a click test (_footDraw): the building's whole footprint is part of it — a farm between its
  // rows, a yard, the ground under an awning — so the outline goes round the whole, not round each post and prop.
  if (window._footDraw && !isWallBtype(e.btype) && !isGateBtype(e.btype)) { X.fillStyle = '#000'; X.beginPath();
    const P = (u, v) => [sx + (u - v) * HALF_TW, sy + (u + v) * HALF_TH];   // (footprint tiles from its back corner)
    for (const [u0, v0, u1, v1] of footParts(e, b.w, b.h)) { X.moveTo(...P(u0, v0)); X.lineTo(...P(u1, v0)); X.lineTo(...P(u1, v1)); X.lineTo(...P(u0, v1)); X.closePath(); }
    X.fill(); }
  // Compute fog level once for the full footprint; used to gate animations and overlay
  let f = window._ghostDraw ? 2 : buildingFogLevel(e);
  let visible = f === 2; // actively in sight — show live animations
  let darken = !window._ghostDraw && f === 1;
  // Foundation scaffold fade — skipped in the occluder-mask pass (_maskDraw):
  // the behind-building outline needs FULL footprint coverage to clip a crisp
  // ring, even while the building itself renders translucent under construction.
  // (a site fades in as it's built — not a farm: its field is the finished one's, its sheaves coming up show the progress)
  if(!e.complete && e.btype!=='FARM' && !window._ghostDraw && !window._maskDraw) X.globalAlpha=0.5+e.buildProgress/e.buildTime*0.5;
  let tc=teamColor(e.team);
  let tcD=teamColorDark(e.team);
  let bh=10;

  let strokeColor = '#000000';
  X.strokeStyle = strokeColor;
  X.lineWidth = 1.3;
  X.lineJoin = 'round';

  if(e.btype==='TC'){
    // The keep art below is authored for the original 3x3 footprint: sx is
    // the footprint's top screen corner and every offset is measured from
    // there (48px = 3*HALF_TH is that corner's height above the footprint
    // centre). For a larger footprint (now 4x4) scale the entire drawing up
    // about the footprint centre so it fills the bigger diamond
    // proportionally, then run the authored art unchanged against its 3x3
    // reference corner. Keeps one source of truth for the keep geometry.
    let tcS = b.w / 3;
    let tcCx = sx, tcCy = sy + bhh; // footprint centre in screen space
    sy = tcCy - 48;                 // authored 3x3 top corner
    X.save();
    X.translate(tcCx, tcCy); X.scale(tcS, tcS); X.translate(-tcCx, -tcCy);
    bh = 74 * tcS; // scaled keep height, for overlays drawn after restore()
    // Depth split (see the TC proxy branch in render.js): 'back' = the keep, its paving and posts (sorts a tile behind
    // centre), 'front' = the cloths, posts and goods under them, the flag (a tile ahead). null draws the whole building
    // (selection outline, placement ghost, minimap).
    drawTC2D(e, sx, sy, tcS, part, ownerAge, tc, tcD, darken);
    X.restore();
    // The keep part paints first and must not run the shared overlays (HP
    // bar, garrison flag, progress) — those belong to the front pass / the
    // whole-building null pass, same as the gate's back post.
    if(part === 'back'){ X.globalAlpha = 1; return; }
  }
  else if(e.btype==='HOUSE'){
    // Cottage: Dark planks under thatch, Feudal+ timber-framed under shingles; its brace and chimney per house (houseLayout).
    // Base spans the full tile diamond (W/hh = HALF_TW/HALF_TH), so all
    // four wall corners land exactly on the tile's edges.
    // Shared gable geometry (walls, gable end, team-colored roof slope,
    // course lines) via drawGableBlock. House-only detailing: half-timber
    // studs and mid-rails (painted via the afterWalls hook, i.e. between
    // the walls and the roof), then a pennant and the chimney below.
    let W=32, hh=16, wallH=16, roofH=20;
    bh=32;
    let sy0=sy+bhh-hh; // center on tile
    // Per-age wall texture:
    //  DARK   — bare plank walls: vertical board seams in the light
    //           interior-seam stroke (framing beams over brown planks had
    //           too little contrast and read as mud)
    //  FEUDAL — plaster with half-timber framing in the shared beam brown
    //  CASTLE — whitewash with darker oak framing so the timber still
    //           reads against the paler wall
    let hwL = ownerAge === 0 ? WOOD.plankL : aw.gl;
    let hwR = ownerAge === 0 ? WOOD.plankR : aw.gr;
    let beamCol = ownerAge >= 2 ? '#57432e' : WOOD.beam;
    let beam=darken?darkenColor(beamCol):beamCol;
    // its layout (houseLayout, as the 3D): the door's face and bay, a brace per face, the chimney along the ridge.
    // A face point (u along it as the 3D's, v up the wall): z1 is the left face, x1 the right (its u runs right → left).
    const HL = houseLayout(e), thatch = ownerAge === 0;   // (every Dark building is thatched, as the 3D)
    const FP = { z1: (u, v) => [sx - W + W * u, sy0 + hh + hh * u - wallH * v], x1: (u, v) => [sx + W * (1 - u), sy0 + hh * 2 - hh * (1 - u) - wallH * v] };
    const quad = (f, u0, u1, v0, v1, col) => { const P = FP[f]; X.fillStyle = col; X.beginPath(); X.moveTo(...P(u0, v0)); X.lineTo(...P(u1, v0)); X.lineTo(...P(u1, v1)); X.lineTo(...P(u0, v1)); X.closePath(); X.fill(); };
    let {M1,M2,M1e,M2e,EL,EB} = drawGableBlock(sx, sy0, W, hh, wallH, roofH,
      hwL, hwR, thatch ? THATCH_2D : tc, beamCol, darken, ()=>{
        for (const f of ['z1', 'x1']) {
          if (ownerAge === 0) { // plank seams: vertical board joints
            X.strokeStyle='rgba(0,0,0,0.22)';X.lineWidth=1;
            for (const t of [0.25,0.5,0.75]) { X.beginPath(); X.moveTo(...FP[f](t, 0)); X.lineTo(...FP[f](t, 1)); X.stroke(); }
          } else { // half-timbering (the 3D's timberFrame): sill, plate, corner posts, two studs, one brace — filled beams, no ink
            quad(f, 0, 1, 0, 0.09, beam); quad(f, 0, 1, 0.91, 1, beam); quad(f, 0, 0.055, 0, 1, beam); quad(f, 0.945, 1, 0, 1, beam);
            for (const t of [0.36, 0.64]) quad(f, t - 0.0275, t + 0.0275, 0.09, 0.91, beam);
            const [ua, ub] = HOUSE_BRACE[HL.braceBay(f)]; X.strokeStyle = beam; X.lineWidth = 2;
            X.beginPath(); X.moveTo(...FP[f](ua, 0.09)); X.lineTo(...FP[f](ub, 0.91)); X.stroke();
          }
        }
      });
    if (thatch) drawThatch2D(M2e, M1e, EB, EL, e.id, tc, darken);
    if (!window._maskDraw && !window._ghostDraw) houseRoof2D.set(e, [M2e, M1e, EB, EL]);   // (a wall run into it redraws this over its end)
    // (no pennant — the house stays clean)
    // Big 3D brick chimney poking through the roof slope: an iso block
    // with two shaded faces, a wider cap slab, and a dark flue opening.
    // FEUDAL+ only — the Dark-age cottage has a bare roof (a brick
    // chimney is part of the town growing up).
    if (ownerAge >= 1) {
      let cru={x:M2.x+(M1.x-M2.x)*HL.chimney, y:M2.y+(M1.y-M2.y)*HL.chimney};
      let cre={x:EL.x+(EB.x-EL.x)*HL.chimney, y:EL.y+(EB.y-EL.y)*HL.chimney};
      let bx=cru.x+(cre.x-cru.x)*0.3, by=cru.y+(cre.y-cru.y)*0.3;
      let topY=by-16, w=5, hh2=2.5;
      let brickL=darken?darkenColor('#9a4a34'):'#9a4a34';
      let brickR=darken?darkenColor('#7c3826'):'#7c3826';
      let capL=darken?darkenColor('#8d857a'):'#8d857a';
      let capR=darken?darkenColor('#6f675c'):'#6f675c';
      X.strokeStyle='#000';X.lineWidth=1.2;X.lineJoin='round';
      // Shaft: left (lit) and right (shaded) faces, sinking into the roof
      X.fillStyle=brickL;X.beginPath();
      X.moveTo(bx-w,topY+hh2);X.lineTo(bx,topY+hh2*2);X.lineTo(bx,by+hh2*2);X.lineTo(bx-w,by+hh2);X.closePath();X.fill();X.stroke();
      X.fillStyle=brickR;X.beginPath();
      X.moveTo(bx,topY+hh2*2);X.lineTo(bx+w,topY+hh2);X.lineTo(bx+w,by+hh2);X.lineTo(bx,by+hh2*2);X.closePath();X.fill();X.stroke();
      // Mortar course lines on the lit face
      X.strokeStyle='rgba(0,0,0,0.2)';X.lineWidth=1;
      for(let t of [0.35,0.7]){
        let yy=topY+(by-topY)*t;
        X.beginPath();X.moveTo(bx-w,yy+hh2);X.lineTo(bx,yy+hh2*2);X.stroke();
      }
      // Cap slab: a wider stone diamond with visible thickness
      let cw=w+2, chh=hh2+1, capY=topY-3;
      X.strokeStyle='#000';X.lineWidth=1.2;
      X.fillStyle=capR;X.beginPath(); // slab side skirts
      X.moveTo(bx-cw,capY+chh);X.lineTo(bx,capY+chh*2);X.lineTo(bx+cw,capY+chh);
      X.lineTo(bx+cw,capY+chh+3);X.lineTo(bx,capY+chh*2+3);X.lineTo(bx-cw,capY+chh+3);
      X.closePath();X.fill();X.stroke();
      X.fillStyle=capL;X.beginPath(); // slab top face
      X.moveTo(bx,capY);X.lineTo(bx+cw,capY+chh);X.lineTo(bx,capY+chh*2);X.lineTo(bx-cw,capY+chh);X.closePath();X.fill();X.stroke();
      // Dark flue opening in the middle of the cap
      X.fillStyle=darken?darkenColor('#1c1208'):'#1c1208';X.beginPath();
      X.moveTo(bx,capY+chh-1.6);X.lineTo(bx+3,capY+chh);X.lineTo(bx,capY+chh+1.6);X.lineTo(bx-3,capY+chh);X.closePath();X.fill();X.stroke();
      if(e.complete && visible) drawChimneySmoke(bx,capY-4);
    }
  }
  else if(e.btype==='BARRACKS'){
    // Drawn at the screen's own scale. The compound is laid out on a grid authored in units of a 2×2 footprint
    // (BARRACKS_ART, the 3D's BP too): k = its footprint over that — grid points and the art's sizes are ×k (and the
    // widths of strokes that ARE a body: a post, a rail, a spear); ink outlines stay their own width.
    const k = b.w / 2, bkCx = sx, bkCy = sy + bhh;   // (the footprint's centre)
    bh = 32 * k;
    // The cavalry's horse (horseRig2D, the unit renderer's rig) standing three-quarter toward the yard's front (its head
    // and ears read; in profile the lowered white head ran into its neck), riderless, grazing on the
    // shared cycle (horseGrazePose, as the 3D yard); drawn a little smaller than a mount, as the yard's props are.
    let drawYardHorse=(hx,hy,knight,graze=false)=>{
      const P0=HORSE_PAL[knight?'knight':'scout'], C=darken?Object.fromEntries(Object.entries(P0).map(([k,v])=>[k,darkenColor(v)])):P0;
      const gp=graze&&visible?horseGrazePose(animTick/30,e.id*0.37%1):{neck:0,head:0,tail:0};
      const rig=horseRig2D(0,{legs:[[0,0],[0,0],[0,0],[0,0]],bob:0,nod:0,tail:gp.tail*0.5},C,darken?darkenColor(tc):tc,gp,1.25/k);   // (its ink at its own width)
      X.save();X.translate(hx,hy);X.scale(k*1.05/1.35,k*1.05/1.35);rig.back();if(rig.front)rig.front();X.restore();
    };
    // Shared compound geometry: everything (hall, yard, fence, props)
    // lives on one parallelogram grid. BP(a,b) maps a (along the NE long
    // axis, ±bL) and b (across, hall wall at b=bD, yard front at b=bYF)
    // to screen.
    // bYF=51 pushes the yard's front to the plot boundary: the left end
    // edge is parallel to the plot's front-left edge (1 unit inside), and
    // at b=51 the right front corner just meets the front-right edge.
    const bL=30, bD=13, bYF=51;
    const BP=(a,b)=>({x:bkCx+(a+b-20)*k, y:bkCy+(-a/2+b/2-9)*k});

    // 0. Training-yard pad FIRST (ground layer): a full-length
    // parallelogram running the hall's entire front, wall line to fence.
    let Y1=BP(-bL,bD), Y2=BP(bL,bD), Y3=BP(bL,bYF), Y4=BP(-bL,bYF);
    // (in the game the yard is the ground's own worn earth — groundArt; the pad is kept where there is no such
    // ground: a ghost, a silhouette, the gallery)
    if(!inWorld){
    X.fillStyle=darken ? darkenColor('#bfa38a') : '#bfa38a';X.beginPath();
    X.moveTo(Y1.x,Y1.y);X.lineTo(Y2.x,Y2.y);X.lineTo(Y3.x,Y3.y);X.lineTo(Y4.x,Y4.y);
    X.closePath();X.fill();
    X.strokeStyle='#000000';X.lineWidth=1.2;X.stroke();
    }
    // rake marks: light lines parallel to the hall
    X.save();X.strokeStyle='rgba(0,0,0,0.08)';X.lineWidth=1;
    [22.5,32,41.5].forEach(b=>{
      let p1=BP(-bL,b), p2=BP(bL,b);
      X.beginPath();X.moveTo(p1.x,p1.y);X.lineTo(p2.x,p2.y);X.stroke();
    });
    X.restore();

    // 1. The hall: half-length L along the NE axis, half-depth D across (on the
    // yard grid: its NW back wall lies on the plot's back-left edge, its SE
    // wall on the yard's back edge). roofH > D/2 keeps the back slope's eave
    // hidden. Per age (BARRACKS_ART, as the 3D): Dark planks under thatch;
    // Feudal plaster and half-timber with shields; Castle a stone
    // ground storey under whitewash and oak.
    {
      // g=0: a ridge overhang past the gable planes projects to a ~1px black
      // sliver, so the roof ends exactly at the gable faces.
      const L=30, D=13, wallH=24*k, roofH=12*k, g=0, BA=BARRACKS_ART;
      const P=BP;
      const up=(p,h)=>({x:p.x, y:p.y-h});
      const dk=c=>darken?darkenColor(c):c;
      let Wc=P(-L,-D), Sc=P(-L,D), Ec=P(L,D);
      let R1=up(P(-L,0),wallH+roofH), R1e=up(P(-L-g,0),wallH+roofH), R2e=up(P(L+g,0),wallH+roofH);
      const wood=ownerAge===0, stone=ownerAge>=2;
      let wl=dk(wood?WOOD.plankL:aw.gl), wr=dk(wood?WOOD.plankR:aw.gr);
      const beam=dk(stone?'#57432e':WOOD.beam);
      const thatchB = ownerAge === 0;   // (Dark: thatch, as every first-age roof)
      let rl=dk(thatchB ? THATCH_2D : tc);
      // a point on the lit gable end (b across it) or the yard wall (a along it), v up the wall in wall heights;
      // o: out from the wall (the stone storey stands proud)
      const GF=(b,v,o=0)=>up(P(-L-o,b),v*wallH), LF=(a,v,o=0)=>up(P(a,D+o),v*wallH);
      const quad=(F,u0,u1,v0,v1,col,o=0)=>{X.fillStyle=col;X.beginPath();
        let p=F(u0,v0,o);X.moveTo(p.x,p.y);p=F(u1,v0,o);X.lineTo(p.x,p.y);p=F(u1,v1,o);X.lineTo(p.x,p.y);p=F(u0,v1,o);X.lineTo(p.x,p.y);X.closePath();X.fill();};
      X.strokeStyle='#000';X.lineWidth=1.3;X.lineJoin='round';
      // BACK roof slope first: it recedes NW at screen slope 0.19/unit
      // while the ridge climbs 0.5/unit, so it shows as a strip above the
      // ridge. Eave at v=-(D+2).
      {
        let bo={x:-(D+2)*k, y:(D+2)*(12/D-0.5)*k};
        let rd=dk(thatchB ? THATCH_2D_DARK : tcD);
        X.fillStyle=rd;X.beginPath();
        X.moveTo(R1e.x,R1e.y);X.lineTo(R2e.x,R2e.y);
        X.lineTo(R2e.x+bo.x,R2e.y+bo.y);X.lineTo(R1e.x+bo.x,R1e.y+bo.y);
        X.closePath();X.fill();X.stroke();
      }
      // the two faces, each with its wall's own texture clipped to it
      const gablePath=()=>{X.beginPath();X.moveTo(Wc.x,Wc.y);X.lineTo(Sc.x,Sc.y);X.lineTo(Sc.x,Sc.y-wallH);X.lineTo(R1.x,R1.y);X.lineTo(Wc.x,Wc.y-wallH);X.closePath();};
      const longPath=()=>{X.beginPath();X.moveTo(Sc.x,Sc.y);X.lineTo(Ec.x,Ec.y);X.lineTo(Ec.x,Ec.y-wallH);X.lineTo(Sc.x,Sc.y-wallH);X.closePath();};
      // each face: its wall, then (Castle) the stone lower storey flush in it, then its beams over both
      const [rv0,rv1]=BA.railV;
      const faceTex=(path,F,u0,u1,studs,stoneCol)=>{
        X.save();path();X.clip();
        if(wood){ // plank seams: vertical board joints in the light interior-seam stroke
          X.strokeStyle='rgba(0,0,0,0.22)';X.lineWidth=1;
          const n=Math.round(Math.abs(u1-u0)/5.5);
          for(let i=1;i<n;i++){const u=u0+(u1-u0)*i/n,p=F(u,0),q=F(u,1.5);X.beginPath();X.moveTo(p.x,p.y);X.lineTo(q.x,q.y);X.stroke();}
        } else {
          if(stone){ // the stone storey: two courses, its joints staggered (the Castle's masonry), up to the rail
            quad(F,u0,u1,0,rv0,stoneCol);
            X.strokeStyle='rgba(0,0,0,0.13)';X.lineWidth=1;X.beginPath();
            const m=F(u0,rv0/2),n=F(u1,rv0/2);X.moveTo(m.x,m.y);X.lineTo(n.x,n.y);
            for(let k=0;k<2;k++){const sh=k?3.5:0,dir=Math.sign(u1-u0);
              for(let u=u0+dir*(3.5+sh);dir*(u1-u)>1;u+=dir*7){const p=F(u,rv0*k/2),q=F(u,rv0*(k+1)/2);X.moveTo(p.x,p.y);X.lineTo(q.x,q.y);}}
            X.stroke();
          }
          // half-timbering (the 3D's): sill (Feudal), the storey rail, plate, corner posts, studs — filled beams, no ink
          const B=1.6, lo=stone?rv1:0.09;
          if(!stone)quad(F,u0,u1,0,0.09,beam);
          quad(F,u0,u1,rv0,rv1,beam);quad(F,u0,u1,0.91,1,beam);
          quad(F,u0,u0+B*Math.sign(u1-u0),stone?rv0:0,1,beam);quad(F,u1-B*Math.sign(u1-u0),u1,stone?rv0:0,1,beam);
          for(const t of studs)quad(F,t-B/2,t+B/2,lo,0.91,beam);
        }
        X.restore();
      };
      X.fillStyle=wl;gablePath();X.fill();faceTex(gablePath,GF,-D,D,[],dk('#ded5c2'));X.strokeStyle='#000';X.lineWidth=1.3;gablePath();X.stroke();
      X.fillStyle=wr;longPath();X.fill();faceTex(longPath,LF,-L,L,BA.studs,dk('#bcb29b'));X.strokeStyle='#000';X.lineWidth=1.3;longPath();X.stroke();
      // Windows facing the yard (the hall sleeps the garrison)
      X.fillStyle=dk('#2a2a2a');X.strokeStyle='#000';X.lineWidth=0.9;
      for(const a of BA.windows){
        const w2=BA.winW/2, p0=LF(a-w2,BA.winV[0]), p1=LF(a+w2,BA.winV[0]), p2=LF(a+w2,BA.winV[0]+BA.winV[1]), p3=LF(a-w2,BA.winV[0]+BA.winV[1]);
        X.beginPath();X.moveTo(p0.x,p0.y);X.lineTo(p1.x,p1.y);X.lineTo(p2.x,p2.y);X.lineTo(p3.x,p3.y);X.closePath();X.fill();X.stroke();
      }
      if(!wood){
        // Heater shields hung on the studs between the windows, in team colour (the wall's shaded side)
        for(const a of BA.shields){
          const c=LF(a,BA.shieldV);
          X.save();X.translate(c.x,c.y);X.transform(1,-0.5,0,1,0,0);X.scale(1,-1);
          X.fillStyle=dk(tcD);X.strokeStyle='#000';X.lineWidth=1;
          const sR=BA.shieldR*k;X.beginPath();BARRACKS_SHIELD.forEach(([u,w],i)=>i?X.lineTo(u*sR,w*sR):X.moveTo(u*sR,w*sR));X.closePath();X.fill();X.stroke();
          X.restore();
        }
      }
      // Roof: the visible front slope, eaves overhanging
      let Se=up(P(-L-g,D+2), wallH-1.2*k), Ee=up(P(L+g,D+2), wallH-1.2*k);
      X.fillStyle=rl;X.strokeStyle='#000';X.lineWidth=1.3;
      X.beginPath();X.moveTo(R1e.x,R1e.y);X.lineTo(R2e.x,R2e.y);
      X.lineTo(Ee.x,Ee.y);X.lineTo(Se.x,Se.y);X.closePath();X.fill();X.stroke();
      drawShingles2D(R1e, R2e, Ee, Se);   // (a thatch is laid over them)
      if (thatchB) drawThatch2D(R1e, R2e, Ee, Se, e.id, tc, darken);
      // the team flag on the ridge's far end
      if(e.complete && visible) drawWavingFlag(R2e.x, bkCy-60*k+28, 26, tc, tcD, 22*k);   // (its pole's foot at the ridge's far end)
    }

    // Right-end fence edge FIRST so the yard props (horse especially)
    // stand in front of its rails
    // (Dark: a stockade of sharpened stakes; from Feudal the post-and-rail fence)
    const yardFence=(far)=>{
      if(ownerAge>0){
        if(far) drawBarracksFence([BP(bL,26),BP(bL,38.5)],[[BP(bL,bD),BP(bL,bYF)]],darken,k);
        else drawBarracksFence([BP(-bL,bD),BP(-bL,26),BP(-bL,38.5),BP(-bL,bYF),BP(-15,bYF),BP(0,bYF),BP(15,bYF),BP(bL,bYF)],[[BP(-bL,bD),BP(-bL,bYF),BP(bL,bYF)]],darken,k);
        return;
      }
      const BA=BARRACKS_ART, pts=BA.stakes.filter(([A])=>(A===bL)===far).map(([A,B])=>BP(A,B)).sort((p,q)=>p.y-q.y||p.x-q.x);
      drawBarracksStakes(pts, far?[[BP(bL,bD),BP(bL,bYF)]]:[[BP(-bL,bD),BP(-bL,bYF),BP(bL,bYF)]], BA.stakeH*k, BA.stakeRail*k, darken, k);
    };
    yardFence(true);

    // Cavalry spot at the FAR end of the yard (right corner): one horse
    // with a haystack — a bay when scouts unlock at Feudal, swapped for
    // the knight's white charger at Castle.
    if(ownerAge >= 1){
      let hp0=BP(14,33);
      // the haystack under its muzzle (drawn first: the horse's lowered head is over it, eating), its near rails over it
      let hayC=darken?darkenColor('#d9b44a'):'#d9b44a';
      let hpH=BP(18,42);
      let hx2=hpH.x, hy2=hpH.y;
      X.fillStyle=hayC;X.strokeStyle='#000';X.lineWidth=1;
      X.beginPath();
      X.moveTo(hx2-5*k,hy2);
      X.quadraticCurveTo(hx2-3.6*k,hy2-5*k,hx2,hy2-5.3*k);
      X.quadraticCurveTo(hx2+3.6*k,hy2-5*k,hx2+5*k,hy2);
      X.ellipse(hx2,hy2,5*k,2*k,0,0,Math.PI);
      X.closePath();X.fill();X.stroke();
      X.save();X.strokeStyle='rgba(0,0,0,0.3)';X.lineWidth=0.7;
      X.beginPath();X.moveTo(hx2-2.6*k,hy2-1.4*k);X.lineTo(hx2-0.9*k,hy2-3.6*k);
      X.moveTo(hx2+0.9*k,hy2-3.8*k);X.lineTo(hx2+2.6*k,hy2-1.4*k);X.stroke();
      X.restore();
      drawYardHorse(hp0.x, hp0.y, ownerAge >= 2, true); // grazing at the haystack
    }

    // Straw training dummies. Dark age (militia only) drills at TWO
    // dummies, mirrored around the yard center; from Feudal the left one
    // is replaced by the archery target / spear rack / horse gear.
    let drawDummy=(pt)=>{
      let dxp=pt.x, dyp=pt.y;
      const pole=()=>{X.beginPath();X.moveTo(dxp,dyp);X.lineTo(dxp,dyp-13*k);X.moveTo(dxp-6*k,dyp-9.5*k);X.lineTo(dxp+6*k,dyp-9.5*k);X.stroke();};
      X.strokeStyle='#000';X.lineWidth=1.4*k+1.4;X.lineCap='round';pole();
      X.strokeStyle=darken ? darkenColor('#8a6a4a') : '#8a6a4a';X.lineWidth=1.4*k;pole();
      X.lineCap='butt';
      X.fillStyle=darken ? darkenColor('#c8ab7a') : '#c8ab7a'; // burlap torso
      X.strokeStyle='#000';X.lineWidth=1;
      X.beginPath();X.ellipse(dxp,dyp-6*k,3.2*k,4.2*k,0,0,Math.PI*2);X.fill();X.stroke();
      X.fillStyle=darken ? darkenColor('#e8c04a') : '#e8c04a'; // straw head
      X.beginPath();X.arc(dxp,dyp-14.5*k,2.6*k,0,Math.PI*2);X.fill();X.stroke();
    };
    for(const [A,B] of barracksDummies(ownerAge)) drawDummy(BP(A,B));

    // Archery target: round straw butt on an A-frame stand — the ARCHER
    // tell, so it only appears once archers unlock at Feudal
    if(ownerAge >= 1){
      let tp0=BP(-15,40); // open front-left ground, nothing crowding it
      let tgx=tp0.x, tgy=tp0.y;
      const legs=()=>{X.beginPath();X.moveTo(tgx-3.2*k,tgy);X.lineTo(tgx,tgy-7*k);X.moveTo(tgx+3.2*k,tgy);X.lineTo(tgx,tgy-7*k);X.stroke();};
      X.strokeStyle='#000000';X.lineWidth=k+0.8;X.lineCap='round';legs();
      X.strokeStyle=darken ? darkenColor(WOOD.post) : WOOD.post;X.lineWidth=k;legs();
      X.lineCap='butt';
      X.strokeStyle='#000000';X.lineWidth=1;
      X.fillStyle=darken ? darkenColor('#e8c04a') : '#e8c04a'; // straw butt
      X.beginPath();X.arc(tgx,tgy-9*k,4.4*k,0,Math.PI*2);X.fill();X.stroke();
      X.fillStyle=darken ? darkenColor('#f5f2e9') : '#f5f2e9';
      X.beginPath();X.arc(tgx,tgy-9*k,2.8*k,0,Math.PI*2);X.fill();X.stroke();
      X.fillStyle=darken ? darkenColor('#c03a2b') : '#c03a2b';
      X.beginPath();X.arc(tgx,tgy-9*k,1.3*k,0,Math.PI*2);X.fill();X.stroke();

      // Spear rack (the SPEARMAN tell, also Feudal): two spears leaning
      // on a low rail at the front-left fence
      let rp0=BP(-15,26); // open ground, 10 units clear of the left fence
      let rx=rp0.x, ry=rp0.y;
      const frame=()=>{X.beginPath();X.moveTo(rx-4*k,ry);X.lineTo(rx-4*k,ry-6*k);X.moveTo(rx+4*k,ry);X.lineTo(rx+4*k,ry-6*k);X.moveTo(rx-5*k,ry-5.5*k);X.lineTo(rx+5*k,ry-5.5*k);X.stroke();};
      X.strokeStyle='#000';X.lineWidth=0.9*k+1.1;X.lineCap='round';frame();
      X.strokeStyle=darken ? darkenColor(WOOD.post) : WOOD.post;X.lineWidth=0.9*k;frame();
      X.lineCap='butt';
      let shaft=darken ? darkenColor('#8a5a2b') : '#8a5a2b';
      [[-2,1],[1.5,2.5]].forEach(([ox,ox2])=>{
        const sh=()=>{X.beginPath();X.moveTo(rx+ox*k,ry+k);X.lineTo(rx+ox2*k,ry-13*k);X.stroke();};
        X.strokeStyle='#000';X.lineWidth=0.9*k+1;sh();
        X.strokeStyle=shaft;X.lineWidth=0.9*k;sh();
        X.fillStyle=darken ? darkenColor('#c8c8c8') : '#c8c8c8';X.strokeStyle='#000';X.lineWidth=0.8;
        X.beginPath();X.moveTo(rx+(ox2-1)*k,ry-13*k);X.lineTo(rx+(ox2+1)*k,ry-13*k);X.lineTo(rx+ox2*k,ry-16*k);X.closePath();X.fill();X.stroke();
      });
    }

    // 3D post-and-rail fence along the LEFT END and the long FRONT edge
    // (the right end was drawn earlier, behind the props): posts at
    // corners and evenly along the run, two rails between.
    // its yard's spearmen (barracksCrew: drilling, or out at a foe), before the front fence
    if (e.complete && !darken && !window._ghostDraw && !window._maskDraw) { const c = barracksCrew(e);
      for (const f of c.figs.filter(f => !f.out).sort((a, b) => (a.x + a.z) - (b.x + b.z))) drawYardSpear2D(c, f); }
    yardFence(false);
  }
  else if(e.btype==='MARKET'){
    // Open-air bazaar on a flagstone plaza: striped-awning stalls on posts,
    // goods under each, a freestanding wares cluster, and a central team
    // banner. No enclosed hall (deliberate — see the market plan). 3x3
    // footprint, so bw=96/bhh=48; stalls are small props across the tile.
    //
    // The plaza is WALKABLE (see walkable() in pathfinding.js), so when the
    // market is complete render.js pushes one sortable proxy per part
    // (MARKET_PART_ANCHORS) instead of a single drawable — units then paint
    // between the stalls correctly. `part` selects one piece; part===null
    // (outlines, pixel-hit, construction site) draws everything back→front.
    bh=44;
    let only = p => part === null || part === p;
    if(only('ground')){
      drawMarketPlaza(sx, sy, bw, bhh, e.id, darken);
      // Soft prop shadows on the pavement, in the ground layer so plaza
      // walkers draw over them. Shadow, not shape — skip in the mask pass
      // (the union building-shadow pass skips MARKET entirely).
      if(!window._maskDraw){
        X.fillStyle=SHADOW_FILL;
        [[0,0.42,21],[-64,1.09,21],[64,1.09,21],[0,1.75,15]].forEach(([dx,k,rx])=>{
          X.beginPath();X.ellipse(sx+dx,sy+bhh*k,rx,rx*0.45,0,0,Math.PI*2);X.fill();
        });
      }
      if(part){ X.globalAlpha=1; return; }
    }

    let canvasL = darken?darkenColor('#efe7d2'):'#efe7d2';
    let canvasR = darken?darkenColor('#d6ccb2'):'#d6ccb2';
    let postC   = darken?darkenColor(WOOD.post):WOOD.post;
    let tccF    = darken?darkenColor(tc):tc;    // lit (front-left) faces
    let tccR    = darken?darkenColor(tcD):tcD;  // shaded (front-right) faces

    // Goods pile centered on (cx,cy): 'crate'|'sacks'|'basket'|'amphorae'.
    let drawGood=(cx,cy,type)=>{
      X.strokeStyle='#000';X.lineWidth=1.1;X.lineJoin='round';
      if(type==='crate'){
        const a=9,b=5.2,hh=12, UX=0.894,UY=0.447, VX=-0.894,VY=0.447;
        let A=[cx-a*UX-b*VX, cy-a*UY-b*VY]; // back
        let B=[cx+a*UX-b*VX, cy+a*UY-b*VY]; // right
        let C=[cx+a*UX+b*VX, cy+a*UY+b*VY]; // front (near)
        let D=[cx-a*UX+b*VX, cy-a*UY+b*VY]; // left
        let wR=darken?darkenColor('#87673c'):'#87673c';
        let wL=darken?darkenColor('#a07a48'):'#a07a48';
        let wT=darken?darkenColor('#b58a52'):'#b58a52';
        X.fillStyle=wR;X.beginPath();X.moveTo(B[0],B[1]-hh);X.lineTo(C[0],C[1]-hh);X.lineTo(C[0],C[1]);X.lineTo(B[0],B[1]);X.closePath();X.fill();X.stroke();
        X.fillStyle=wL;X.beginPath();X.moveTo(C[0],C[1]-hh);X.lineTo(D[0],D[1]-hh);X.lineTo(D[0],D[1]);X.lineTo(C[0],C[1]);X.closePath();X.fill();X.stroke();
        X.fillStyle=wT;X.beginPath();X.moveTo(A[0],A[1]-hh);X.lineTo(B[0],B[1]-hh);X.lineTo(C[0],C[1]-hh);X.lineTo(D[0],D[1]-hh);X.closePath();X.fill();X.stroke();
        X.save();X.strokeStyle='rgba(0,0,0,0.28)';X.lineWidth=0.8;
        X.beginPath();X.moveTo(C[0],C[1]-hh*0.5);X.lineTo(D[0],D[1]-hh*0.5);X.stroke();X.restore();
      } else if(type==='sacks'){
        // The SAME plump tied-neck grain sack the trade cart hauls
        // (cartRig2D, js/render-units.js) — stall goods and cart cargo
        // read as one and the same trade. One big + one smaller behind.
        let sc =darken?darkenColor('#cdb98c'):'#cdb98c';
        let sc2=darken?darkenColor('#b6a074'):'#b6a074';
        let tie=darken?darkenColor(WOOD.beam):WOOD.beam;
        let sack=(ax,ay,s)=>{
          X.fillStyle=sc;X.beginPath();X.ellipse(ax,ay,5.2*s,5.6*s,0,0,Math.PI*2);X.fill();X.stroke();
          X.beginPath();X.ellipse(ax+1.6*s,ay-6.3*s,1.9*s,1.3*s,0.5,0,Math.PI*2);X.fill();X.stroke();
          X.strokeStyle=tie;X.lineWidth=1.2;
          X.beginPath();X.moveTo(ax-0.6*s,ay-5.1*s);X.lineTo(ax+2.4*s,ay-4.5*s);X.stroke();
          X.strokeStyle='#000';X.lineWidth=1.1;
          X.fillStyle=sc2;X.beginPath();X.ellipse(ax+1.1*s,ay+1.9*s,2.2*s,2.5*s,0,0,Math.PI*2);X.fill();
        };
        sack(cx-6.5,cy+0.5,1.0);
        sack(cx+3.5,cy+1,1.65);
      } else if(type==='gold'){
        // Gold for sale: a stack of INGOT BARS — long, low iso bricks in a
        // 2+1 pyramid, the unmistakable "pile of gold bars" read.
        let gT=darken?darkenColor('#ffd95e'):'#ffd95e';
        let gL=darken?darkenColor('#f0b429'):'#f0b429';
        let gR=darken?darkenColor('#c98b1d'):'#c98b1d';
        let bar=(bx,by)=>{
          const a=8,b=3.2,hh=4.4, UX=0.894,UY=0.447, VX=-0.894,VY=0.447;
          let A=[bx-a*UX-b*VX, by-a*UY-b*VY], B=[bx+a*UX-b*VX, by+a*UY-b*VY];
          let C=[bx+a*UX+b*VX, by+a*UY+b*VY], D=[bx-a*UX+b*VX, by-a*UY+b*VY];
          X.fillStyle=gR;X.beginPath();X.moveTo(B[0],B[1]-hh);X.lineTo(C[0],C[1]-hh);X.lineTo(C[0],C[1]);X.lineTo(B[0],B[1]);X.closePath();X.fill();X.stroke();
          X.fillStyle=gL;X.beginPath();X.moveTo(C[0],C[1]-hh);X.lineTo(D[0],D[1]-hh);X.lineTo(D[0],D[1]);X.lineTo(C[0],C[1]);X.closePath();X.fill();X.stroke();
          X.fillStyle=gT;X.beginPath();X.moveTo(A[0],A[1]-hh);X.lineTo(B[0],B[1]-hh);X.lineTo(C[0],C[1]-hh);X.lineTo(D[0],D[1]-hh);X.closePath();X.fill();X.stroke();
        };
        bar(cx-3.8,cy+3.2);
        bar(cx+5.5,cy+4.2);
        bar(cx+1,cy-2.2); // top bar bridging the two
      } else if(type==='stone'){
        // Stone for sale: two chunky iso blocks + one on top, grey triple
        // (top brightest, left lit, right shaded).
        let sT=darken?darkenColor('#9aa09e'):'#9aa09e';
        let sL=darken?darkenColor('#7e8583'):'#7e8583';
        let sR=darken?darkenColor('#5f6664'):'#5f6664';
        let block=(bx,by,a,b,hh)=>{
          const UX=0.894,UY=0.447, VX=-0.894,VY=0.447;
          let A=[bx-a*UX-b*VX, by-a*UY-b*VY], B=[bx+a*UX-b*VX, by+a*UY-b*VY];
          let C=[bx+a*UX+b*VX, by+a*UY+b*VY], D=[bx-a*UX+b*VX, by-a*UY+b*VY];
          X.fillStyle=sR;X.beginPath();X.moveTo(B[0],B[1]-hh);X.lineTo(C[0],C[1]-hh);X.lineTo(C[0],C[1]);X.lineTo(B[0],B[1]);X.closePath();X.fill();X.stroke();
          X.fillStyle=sL;X.beginPath();X.moveTo(C[0],C[1]-hh);X.lineTo(D[0],D[1]-hh);X.lineTo(D[0],D[1]);X.lineTo(C[0],C[1]);X.closePath();X.fill();X.stroke();
          X.fillStyle=sT;X.beginPath();X.moveTo(A[0],A[1]-hh);X.lineTo(B[0],B[1]-hh);X.lineTo(C[0],C[1]-hh);X.lineTo(D[0],D[1]-hh);X.closePath();X.fill();X.stroke();
        };
        block(cx-4.8,cy+4,6,3.9,7);
        block(cx+5.8,cy+4.8,5.3,3.5,6);
        block(cx+0.8,cy-3.4,5,3.4,6);
      } else { // logs — the LUMBER CAMP's iso log pile (same recipe: round-
        // capped stroke along the SE axis, lit top edge, pale cut end with
        // a growth ring), so market timber matches camp timber.
        // Lighter warm brown than the camp's — matches the crate's wood
        // palette so the wares corner reads as one set.
        let logCol=darken?darkenColor(TREE_BARK):TREE_BARK;
        let endCol=darken?darkenColor(TREE_CUT):TREE_CUT;
        const UX=0.894, UY=0.447;   // SE ground direction
        const VX=-0.894, VY=0.447;  // SW ground direction
        let isoLog=(lx,ly,L,r)=>{
          let x1=lx-L*UX, y1=ly-L*UY, x2=lx+L*UX, y2=ly+L*UY;
          X.lineCap='round';
          X.strokeStyle='#000000';X.lineWidth=r*2+2.4;
          X.beginPath();X.moveTo(x1,y1);X.lineTo(x2,y2);X.stroke();
          X.strokeStyle=logCol;X.lineWidth=r*2;
          X.beginPath();X.moveTo(x1,y1);X.lineTo(x2,y2);X.stroke();
          X.lineCap='butt';
          X.save();X.strokeStyle='rgba(255,255,255,0.25)';X.lineWidth=1;
          X.beginPath();X.moveTo(x1,y1-r+1.2);X.lineTo(x2,y2-r+1.2);X.stroke();
          X.restore();
          X.strokeStyle='#000000';X.lineWidth=1.2;
          X.fillStyle=endCol;
          X.beginPath();X.ellipse(x2,y2,r*0.88,r,0,0,Math.PI*2);X.fill();X.stroke();
          X.save();X.strokeStyle='rgba(0,0,0,0.35)';X.lineWidth=0.8;
          X.beginPath();X.ellipse(x2,y2,r*0.45,r*0.52,0,0,Math.PI*2);X.stroke();X.restore();
          X.strokeStyle='#000';X.lineWidth=1.1;
        };
        // painter's order: farther ground log, nearer one, stacked on top
        isoLog(cx-VX*5.5,cy-VY*5.5+2,10,4);
        isoLog(cx+VX*5.5,cy+VY*5.5+2,10,4);
        isoLog(cx,cy-4.5,10,4);
      }
    };

    // One market stall: a little peaked tent (MARKET_TENT — the TC's canvas): four striped faces from a centre peak down to
    // the eaves, sagging and folded, draped between the four round posts; its goods underneath.
    let stall=(cx,cyc,good)=>{
      const w=21,h=10.5,H=20,T=MARKET_TENT,n=T.n;
      let corners={T:[cx,cyc-h],R:[cx+w,cyc],B:[cx,cyc+h],L:[cx-w,cyc]};
      // a round post (the TC's), up to just under the eave corner
      let post=(g)=>{ const r=1.6, top=g[1]-H+1;
        X.fillStyle=postC; X.fillRect(g[0]-r,top,r,g[1]-top); X.fillStyle=darken?darkenColor('#7c5f40'):'#7c5f40'; X.fillRect(g[0],top,r,g[1]-top);
        X.strokeStyle='#000'; X.lineWidth=1; X.beginPath(); X.moveTo(g[0]-r,top); X.lineTo(g[0]-r,g[1]); X.ellipse(g[0],g[1],r,r/2,0,Math.PI,0,true); X.lineTo(g[0]+r,top); X.stroke(); };
      // back + side posts, then goods, then the near (front) post over them; the tent over all
      post(corners.T);post(corners.L);post(corners.R);
      drawGood(cx,cyc+0.5,good);
      post(corners.B);
      const up=p=>[p[0],p[1]-H], apex=[cx,cyc-H-T.rise], L2=(p,q,t)=>[p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t];
      // a face from eave corner a to b (u 0..1), t from the peak (0) down to the eave (1)
      const face=(a,b,lit)=>{
        const A=up(a),B=up(b),cols=[lit?tccF:tccR, darken?darkenColor(lit?TC_CANVAS.tan:TC_CANVAS.tanD):(lit?TC_CANVAS.tan:TC_CANVAS.tanD)];
        const at=(u,t)=>{ const e=L2(A,B,u),p=L2(apex,e,t),c=(u*n)%1; return [p[0],p[1]+T.sag*4*t*(1-t)+T.fold*t*(2-t)*Math.sin(Math.PI*c)+T.drape*4*u*(1-u)*t*t-0.6*clothWind(u,t,cx*0.07+a[0]*0.03)]; };
        const M=6, run=(u,t0,t1)=>{ for(let j=0;j<=M;j++){ const q=at(u,t0+(t1-t0)*j/M); X.lineTo(q[0],q[1]); } };
        for(let i=0;i<n;i++) for(let hh=0;hh<2;hh++){ const u0=(i+hh/2)/n,u1=(i+(hh+1)/2)/n;
          X.fillStyle=cols[i%2]; X.beginPath(); X.moveTo(apex[0],apex[1]); run(u0,0,1); run(u1,1,0); X.closePath(); X.fill();
          if(hh===(lit?1:0)){ X.fillStyle='rgba(0,0,0,0.1)'; X.fill(); } }
        X.strokeStyle='#000'; X.lineWidth=1.3; X.lineJoin='round'; X.beginPath(); X.moveTo(apex[0],apex[1]); run(0,0,1);
        for(let j=0;j<=n*6;j++){ const q=at(j/(n*6),1); X.lineTo(q[0],q[1]); } run(1,1,0); X.stroke();
      };
      // back faces first, then the front two (lit: those turned to the upper-left light)
      face(corners.T,corners.L,true); face(corners.R,corners.T,false);
      face(corners.L,corners.B,true); face(corners.B,corners.R,false);
    };

    // Parts painted back → front (in the proxy path each `only()` hits one).
    // Screen offsets here must stay in step with MARKET_PART_ANCHORS:
    // one stall per back/side corner TILE (the market's trade goods — grain,
    // gold, stone), wood pile + crate on the front corner. Corner tile
    // centers: (±64, bhh) sides, (0, bhh/3) back, (0, bhh*5/3) front.
    if(only('stall_b')) stall(sx,    sy+bhh/3,   'sacks'); // back corner: grain
    if(only('stall_l')) stall(sx-64, sy+bhh,     'gold');  // left corner: gold
    if(only('stall_r')) stall(sx+64, sy+bhh,     'stone'); // right corner: stone
    if(only('wares')){ // open-ground wares on the front corner: crate
      // tucked BEHIND the log pile (drawn first, logs lap over it)
      drawGood(sx+8, sy+bhh*1.56, 'crate');
      drawGood(sx-4, sy+bhh*1.72, 'logs');
    }
    // Only the last-sorted part (wares) falls through to the shared tail
    // (HP/progress bars), so those draw once per market, on top.
    if(part !== null && part !== 'wares'){ X.globalAlpha=1; return; }
  }
  else if(e.btype==='LCAMP'){
    bh=30;
    // Worn dirt clearing, enlarged past the tile so the oversized props
    // (log pile / ore cart) still sit on worked ground
    if(!inWorld) drawCampClearing(sx, sy, bw, bhh, darken);   // (in the game: the ground's own worn earth)
    // pov3d's LCAMP, projected (tile-local tiles → screen). Dark: a small plank shack in the back-right quadrant, a log pile
    // and a chopping stump. Feudal on: a two-storey shed, its gable to the view — a loft door high in it, a hoist beam out
    // over it hauling a log up and down (hoistLength); sawn planks stacked beside it, the stump front-left; Castle on a plinth.
    // Drawn back to front: planks, plinth, walls, the beam (under the roof's overhang), roof, the stump, the hanging log.
    const W=(x,y,z)=>[sx+(x-z)*HALF_TW, sy+(x+z)*HALF_TH-y*TREE_HPX], dk=c=>darken?darkenColor(c):c, N=28;
    const poly=(pts,col,line=true)=>{X.fillStyle=col;X.beginPath();X.moveTo(...pts[0]);for(const q of pts.slice(1))X.lineTo(...q);X.closePath();X.fill();if(line)X.stroke();};
    const path=pts=>{X.beginPath();X.moveTo(...pts[0]);for(const q of pts.slice(1))X.lineTo(...q);X.closePath();};
    const hull=pts=>{ pts=pts.slice().sort((p,q)=>p[0]-q[0]||p[1]-q[1]); const cr=(o,a,b)=>(a[0]-o[0])*(b[1]-o[1])-(a[1]-o[1])*(b[0]-o[0]), lo=[], hi=[];
      for(const p of pts){while(lo.length>1&&cr(lo[lo.length-2],lo[lo.length-1],p)<=0)lo.pop();lo.push(p);}
      for(const p of pts.slice().reverse()){while(hi.length>1&&cr(hi[hi.length-2],hi[hi.length-1],p)<=0)hi.pop();hi.push(p);}
      return lo.slice(0,-1).concat(hi.slice(0,-1)); };
    const bark=dk(TREE_BARK), cut=dk(TREE_CUT);
    const log=(cx,y,cz,len,r)=>{   // a plain log along x: the hull of its two end circles, lit along its top, its near (+x) end cut with a ring
      const end=(x,k=1)=>Array.from({length:N},(_,i)=>{const t=i/N*Math.PI*2;return W(x,y+Math.sin(t)*r*k,cz+Math.cos(t)*r*k);});
      const x0=cx-len/2, x1=cx+len/2, body=hull(end(x0).concat(end(x1)));
      path(body); X.fillStyle=bark; X.fill();
      X.save(); path(body); X.clip(); const [a1,b1]=W(x0,y+r*0.7,cz-r*0.25), [a2,b2]=W(x1,y+r*0.7,cz-r*0.25);
      X.strokeStyle='rgba(255,255,255,0.16)'; X.lineWidth=r*TREE_HPX*0.5; X.beginPath(); X.moveTo(a1,b1); X.lineTo(a2,b2); X.stroke(); X.restore();
      X.strokeStyle='#000'; X.lineWidth=1.2; path(body); X.stroke();
      path(end(x1)); X.fillStyle=cut; X.fill(); X.stroke();
      X.save(); X.strokeStyle='rgba(0,0,0,0.28)'; X.lineWidth=0.8; path(end(x1,0.5)); X.stroke(); X.restore(); };
    const stump=(cx,cz)=>{ const r=0.1, h=9/TREE_HPX, ring=y=>Array.from({length:N},(_,i)=>{const t=i/N*Math.PI*2;return W(cx+Math.cos(t)*r,y,cz+Math.sin(t)*r);});
      const body=hull(ring(0).concat(ring(h))); path(body); X.fillStyle=bark; X.fill(); X.strokeStyle='#000'; X.lineWidth=1.2; X.stroke();
      path(ring(h)); X.fillStyle=cut; X.fill(); X.stroke();
      X.save(); X.strokeStyle='rgba(0,0,0,0.28)'; X.lineWidth=0.8; X.beginPath(); X.ellipse(...W(cx,h,cz),r*HALF_TW*0.8,r*HALF_TH*0.8,0,0,Math.PI*2); X.stroke(); X.restore(); };
    X.strokeStyle='#000';X.lineWidth=1.2;X.lineJoin='round';
    if(ownerAge===0){
      drawCampShed(sx+14, sy+8, 20, 10, 14, 8, '#b89868','#987848','#8a6a48','#715539', darken, true, e.id);
      drawDoorRight(sx+14, sy+8, 20, 10, '#5c3d24', darken);
      drawPennant(sx+14, sy-14, tc, darken);
      if(e.complete){
        const rr=0.075*1.3, ll=0.5*1.3, lz=0.81;                                                       // (1.3× the 3D's: a pile to read at the 2D's scale)
        log(0.29,rr,lz-rr,ll,rr); log(0.29,rr,lz+rr,ll,rr); log(0.29,rr*(1+Math.sqrt(3)),lz,ll,rr);    // far ground log, near one, the one in their groove
        stump(0.8,0.82);
      }
    } else {
      const b0=ownerAge>=2?0.12:0, x0=0.36, z0=0.1, x1=0.94, z1=0.6, wallH=0.58, rise=0.28, xm=(x0+x1)/2, wt=b0+wallH, R=b0+wallH+rise;
      const top=R-0.05, bz=z1+0.17, lr=0.07;
      if(e.complete){   // the sawn planks stacked beside it
        const a=0.06,b=0.28,c=0.1,d=0.56,h=0.14;
        poly([W(a,0,d),W(b,0,d),W(b,h,d),W(a,h,d)],dk('#d6b588')); poly([W(b,0,c),W(b,0,d),W(b,h,d),W(b,h,c)],dk('#b8956a')); poly([W(a,h,c),W(b,h,c),W(b,h,d),W(a,h,d)],dk('#e2c49a'));
        X.save();X.strokeStyle='rgba(0,0,0,0.25)';X.lineWidth=0.8;X.beginPath();for(let j=1;j<4;j++){const y=h*j/4;X.moveTo(...W(a,y,d));X.lineTo(...W(b,y,d));X.lineTo(...W(b,y,c));}X.stroke();X.restore(); }
      if(b0){ const a=x0-0.02,b=x1+0.02,c=z0-0.02,d=z1+0.02;   // the stone plinth
        poly([W(a,0,d),W(b,0,d),W(b,b0,d),W(a,b0,d)],dk('#c9c1af')); poly([W(b,0,c),W(b,0,d),W(b,b0,d),W(b,b0,c)],dk('#a9a190')); }
      poly([W(x1,b0,z0),W(x1,b0,z1),W(x1,wt,z1),W(x1,wt,z0)],dk('#987848'));                               // the side wall
      poly([W(x0,b0,z1),W(x1,b0,z1),W(x1,wt,z1),W(xm,R,z1),W(x0,wt,z1)],dk('#b89868'),false);               // the gable — its top edges not inked: the roof's
      X.beginPath();X.moveTo(...W(x0,wt,z1));X.lineTo(...W(x0,b0,z1));X.lineTo(...W(x1,b0,z1));X.lineTo(...W(x1,wt,z1));X.stroke();   // edge outlines them (the far one peeked out under the back eave: a double line)
      X.save();X.strokeStyle='rgba(0,0,0,0.2)';X.lineWidth=0.8;X.beginPath();                               // board seams
      for(let y=b0+0.08;y<wt;y+=0.08){X.moveTo(...W(x0,y,z1));X.lineTo(...W(x1,y,z1));X.lineTo(...W(x1,y,z0));}X.stroke();X.restore();
      { const c=xm, w=0.12, y=b0+0.42, h=0.14; poly([W(c-w/2,y,z1),W(c+w/2,y,z1),W(c+w/2,y+h,z1),W(c-w/2,y+h,z1)],dk('#3e2a1a')); }   // the loft door
      { const c=(z0+z1)/2, w=0.09, y=b0+0.26, h=0.09; poly([W(x1,y,c-w/2),W(x1,y,c+w/2),W(x1,y+h,c+w/2),W(x1,y+h,c-w/2)],dk('#3e2a1a')); }   // a window
      if(e.complete){ const [a1,b1]=W(xm,top,z1-0.05), [a2,b2]=W(xm,top,bz); X.lineCap='round';   // the hoist beam (under the roof's overhang: drawn before it)
        X.strokeStyle='#000';X.lineWidth=4.2;X.beginPath();X.moveTo(a1,b1);X.lineTo(a2,b2);X.stroke();X.strokeStyle=dk('#6e5138');X.lineWidth=2.2;X.stroke();X.lineCap='butt';X.lineWidth=1.2; }
      // the roof (pov3d's roofOn): eaves 0.05 out past the side walls, 0.08 past each gable — its two slopes, inked once at each
      // edge (no drawn thickness: as the house's, drawGableBlock — a thickness strip doubled the line)
      const t=0.035, se=0.05, ov=0.08, slope=rise/((x1-x0)/2), ev=wt+t-slope*se, za=z0-ov, zb=z1+ov;
      X.strokeStyle='#000';X.lineWidth=1.2;
      for(const [xe,shade] of [[x0-se,0],[x1+se,0.14]]){ const q=[W(xe,ev,za),W(xe,ev,zb),W(xm,R+t,zb),W(xm,R+t,za)];   // team shingles, the right slope shaded
        poly(q,dk(tc),false); if(shade){path(q);X.fillStyle=`rgba(0,0,0,${shade})`;X.fill();}
        drawShingles2D(W(xm,R+t,za),W(xm,R+t,zb),W(xe,ev,zb),W(xe,ev,za)); X.strokeStyle='#000';X.lineWidth=1.2; path(q); X.stroke(); }
      if(e.complete){   // the stump (behind the load), then the rope from the beam's end and the log on it, hauled up and down (hoistLength, as the 3D's)
        stump(0.22,0.8);
        const hy=top-0.02, L=hoistLength({lo:hy-(b0+lr+0.02), hi:0.12, phase:(e.x*3.1+e.y*1.7)%1}, animTick);
        X.strokeStyle=dk('#3a3027');X.lineWidth=1;X.beginPath();X.moveTo(...W(xm,hy,bz-0.02));X.lineTo(...W(xm,hy-L,bz-0.02));X.stroke();
        log(xm,hy-L,bz-0.02,0.4,lr);
        const [a1,b1]=W(xm,top,zb), [a2,b2]=W(xm,top,bz); X.lineCap='round';   // the beam's end past the roof, over the log (it hangs from under it)
        X.strokeStyle='#000';X.lineWidth=4.2;X.beginPath();X.moveTo(a1,b1);X.lineTo(a2,b2);X.stroke();X.strokeStyle=dk('#6e5138');X.lineWidth=2.2;X.stroke();X.lineCap='butt';X.lineWidth=1.2; }
    }
  }
  else if(e.btype==='MCAMP'){
    bh=ownerAge===0?30:58;
    // Worn dirt clearing, enlarged past the tile so the oversized props
    // (log pile / ore heaps) still sit on worked ground
    if(!inWorld) drawCampClearing(sx, sy, bw, bhh, darken);   // (in the game: the ground's own worn earth)
    if(ownerAge===0){   // Dark timber mine shed in the back-right quadrant
      drawCampShed(sx+14, sy+8, 20, 10, 12, 7, '#7a6a55','#635546','#55483a','#463b2f', darken, true, e.id);
      drawDoorRight(sx+14, sy+8, 20, 10, '#2e2519', darken);
      drawPennant(sx+14, sy-10, tc, darken);
    } else drawShaftHouse2D(sx, sy, e, tc, darken);
    if(e.complete){
      const W=(x,y,z)=>[sx+(x-z)*HALF_TW, sy+(x+z)*HALF_TH-y*TREE_HPX], dk=c=>darken?darkenColor(c):c;
      for (const [x,z,r,y,col] of [[0.24,0.78,0.06,0,'#d1a017'],[0.34,0.72,0.055,0,'#c99815'],[0.3,0.88,0.065,0,'#e8b90f'],[0.4,0.84,0.05,0,'#d1a017'],[0.32,0.8,0.05,0.07,'#e8b90f']].sort((p,q)=>(p[0]+p[1])-(q[0]+q[1]))) {   // the gold heap (pov3d's)
        X.save();X.translate(...W(x,y,z));oreBoulder({bx:0,bz:0,ax:r,ay:r*1.4,az:r,rot:(e.x+x)*5.3+(e.y+z)*2.9,col:dk(col)},2);X.restore(); }
      if(ownerAge===0) for (const [x,z,r,col] of [[0.6,0.96,0.07,'#8c8c8c'],[0.8,0.8,0.15,'#9d9d9d']]) {      // the boulders, far to near
        X.save();X.translate(...W(x,0,z));oreBoulder({bx:0,bz:0,ax:r,ay:r*1.7,az:r,rot:(e.x+x)*7.1+(e.y+z)*3.3,col:dk(col)},2.4);X.restore(); }
      else for (const [x,z,r,y] of [[0.84,0.9,0.06,0],[0.9,0.76,0.055,0],[0.73,0.88,0.045,0],[0.8,0.8,0.07,0],[0.85,0.82,0.05,0.07]].sort((p,q)=>(p[0]+p[1])-(q[0]+q[1]))) {   // the stone heap (pov3d's)
        X.save();X.translate(...W(x,y,z));oreBoulder({bx:0,bz:0,ax:r,ay:r*1.4,az:r,rot:(e.x+x)*7.1+(e.y+z)*3.3,col:dk('#9d9d9d')},2);X.restore(); }
      X.strokeStyle='#000000';X.lineWidth=1.2;
    }
  }
  else if(e.btype==='MILL'){
    // Age-progressed mill body under a tall pointed cone cap:
    //  DARK    — hexagonal timber smock: three visible plank facets
    //  FEUDAL+ — round stone tower mill: curved silhouette, cylindrical
    //            shading bands, masonry courses
    bh=72;
    let by = sy + bhh;                 // tower centered on the 2x2 footprint
    // Dark's hex smock tapers hard; the stone tower keeps a gentler taper
    // so it reads as a CYLINDER with a slight batter, not a cone
    let W0=ownerAge===0 ? bw*0.52 : bw*0.46, W1=ownerAge===0 ? bw*0.27 : bw*0.36;
    let H=48, ty=by-H;
    const lerp=(a,b,t)=>a+(b-a)*t;
    const wAt=t=>lerp(W0,W1,t);        // half-width at height-fraction t (0=base,1=top)
    const yAt=t=>lerp(by,ty,t);
    const dip=t=>wAt(t)*0.40;          // how far the front of the ring bulges below the side corners
    X.lineJoin='round';
    // front surface bottom at height t — the round body's bottom curve has
    // control depth dip*2.2, so the CURVE itself sits at dip*1.1 mid-front
    let frontY=t=>yAt(t)+dip(t)*(ownerAge===0?1:1.1);

    if(ownerAge===0){
      // Hexagonal prism: side corners at ±wAt, front corners at ±0.4·wAt
      // dropped by dip() — three facets lit left→front→right per the light
      const k=0.4;
      let vx=t=>{let w=wAt(t),y=yAt(t),d=dip(t);return {
        L:{x:sx-w,y}, FL:{x:sx-w*k,y:y+d}, FR:{x:sx+w*k,y:y+d}, R:{x:sx+w,y}};};
      let b0=vx(0), b1=vx(1);
      let quad=(p1,p2,p3,p4,col)=>{
        X.fillStyle=darken?darkenColor(col):col;X.beginPath();
        X.moveTo(p1.x,p1.y);X.lineTo(p2.x,p2.y);X.lineTo(p3.x,p3.y);X.lineTo(p4.x,p4.y);
        X.closePath();X.fill();X.stroke();
      };
      X.strokeStyle='#000';X.lineWidth=1.2;
      quad(b0.L,b0.FL,b1.FL,b1.L, WOOD.plankL);
      quad(b0.FL,b0.FR,b1.FR,b1.FL, '#a8845a');
      quad(b0.FR,b0.R,b1.R,b1.FR, WOOD.plankR);
      // plank courses across all three facets
      X.save();X.strokeStyle='rgba(0,0,0,0.15)';X.lineWidth=1;
      [0.2,0.4,0.6,0.8].forEach(t=>{
        let v=vx(t);
        X.beginPath();X.moveTo(v.L.x,v.L.y);X.lineTo(v.FL.x,v.FL.y);
        X.lineTo(v.FR.x,v.FR.y);X.lineTo(v.R.x,v.R.y);X.stroke();
      });
      X.restore();
    } else {
      // Round tower: one silhouette with curved bottom/top rings, shaded
      // as a cylinder — lit band on the left rolling to shadow on the
      // right (flat bands, keeping the game's flat-color language)
      // five shading steps rolling light→dark across the curve — more
      // subdivisions sell the roundness
      let shades=['#ded7c5','#cfc8b6','#b7ad97','#a49a84','#8f8672'];
      if(darken) shades=shades.map(darkenColor);
      let path=()=>{
        X.beginPath();
        X.moveTo(sx-W0,by);
        X.quadraticCurveTo(sx,by+dip(0)*2.2,sx+W0,by);
        X.lineTo(sx+W1,ty);
        X.quadraticCurveTo(sx,ty+dip(1)*2.2,sx-W1,ty);
        X.closePath();
      };
      X.save(); path(); X.clip();
      X.fillStyle=shades[0]; X.fillRect(sx-W0-2,ty-dip(1)*2-2,W0*4,H+dip(0)*4+4);
      // band boundaries taper with the body so the shading follows the form
      let band=(f,col)=>{
        X.fillStyle=col;X.beginPath();
        X.moveTo(sx+f*W0,frontY(0)+2);X.lineTo(sx+f*W1,frontY(1)-8);
        X.lineTo(sx+W0*2,ty-20);X.lineTo(sx+W0*2,by+30);X.closePath();X.fill();
      };
      [-0.42,-0.05,0.34,0.66].forEach((f,i)=>band(f,shades[i+1]));
      // masonry courses: curved rings + staggered joints
      X.strokeStyle='rgba(0,0,0,0.13)';X.lineWidth=1;
      [0.18,0.36,0.54,0.72,0.9].forEach((t,ci)=>{
        let w=wAt(t), y=yAt(t);
        X.beginPath();X.moveTo(sx-w,y);
        X.quadraticCurveTo(sx,y+dip(t)*2.2,sx+w,y);X.stroke();
        let joints = ci%2 ? [-0.55,-0.1,0.35] : [-0.35,0.1,0.55];
        joints.forEach(f=>{
          let jx=sx+f*w, jy=y+dip(t)*2.2*(1-(f*f))*0.5; // approx on the ring curve
          X.beginPath();X.moveTo(jx,jy);X.lineTo(jx,jy-3);X.stroke();
        });
      });
      X.restore();
      X.strokeStyle='#000';X.lineWidth=1.2; path(); X.stroke();
    }

    // Door at the front center of the base, leaning with the taper
    let doorC=darken?darkenColor('#3a2612'):'#3a2612';
    let dhw0=4.5, dhw1=4.5*wAt(13/H)/wAt(0);
    let dy0=frontY(0)-0.5;
    X.fillStyle=doorC;X.strokeStyle='#000';X.lineWidth=1;
    X.beginPath();
    X.moveTo(sx-dhw0,dy0);X.lineTo(sx+dhw0,dy0);
    X.lineTo(sx+dhw1,frontY(13/H));X.lineTo(sx-dhw1,frontY(13/H));X.closePath();
    X.fill();X.stroke();

    // ---- Tall pointed cone cap: Dark thatch (fatter, taller, straw strands), later wood ----
    // Two-tone halves filled WITHOUT strokes, then one silhouette stroke —
    // no center seam line splitting the cone.
    const thatchM = ownerAge === 0, W1c = W1;
    { const W1 = W1c + (thatchM ? 4 : 0);
    let capH=thatchM ? 27 : 22;
    let cl=darken?darkenColor(thatchM?THATCH_2D:WOOD.L):(thatchM?THATCH_2D:WOOD.L), cr=darken?darkenColor(thatchM?THATCH_2D_DARK:WOOD.R):(thatchM?THATCH_2D_DARK:WOOD.R);
    let capBaseY=frontY(1);
    X.fillStyle=cl;X.beginPath();
    X.moveTo(sx,ty-capH);X.lineTo(sx-W1-1,ty);
    X.quadraticCurveTo(sx-W1*0.4,capBaseY+1,sx,capBaseY+1);X.closePath();X.fill();
    X.fillStyle=cr;X.beginPath();
    X.moveTo(sx,ty-capH);X.lineTo(sx+W1+1,ty);
    X.quadraticCurveTo(sx+W1*0.4,capBaseY+1,sx,capBaseY+1);X.closePath();X.fill();
    X.strokeStyle='#000';X.lineWidth=1.2;
    X.beginPath();
    X.moveTo(sx,ty-capH);X.lineTo(sx-W1-1,ty);
    X.quadraticCurveTo(sx-W1*0.4,capBaseY+1,sx,capBaseY+1);
    X.quadraticCurveTo(sx+W1*0.4,capBaseY+1,sx+W1+1,ty);
    X.closePath();X.stroke();
    if (thatchM) for (const sd of [-1, 1]) drawThatch2D({x:sx,y:ty-capH}, {x:sx,y:ty-capH}, {x:sx,y:capBaseY+1}, {x:sx+sd*(W1+1),y:ty}, e.id + sd, null, darken, false);
    }

    if(e.complete && visible){
      // Front-mounted fan, hub centered on the cap. Sails alternate
      // white canvas / team color so ownership reads while the fan still
      // looks like cloth.
      let hubY=ty+W1*0.55; // at the cap's base edge, where a real windshaft exits
      drawWindmillSails(sx, hubY, e.id, 1.75, '#f0ead8', darken?darkenColor(tc):tc);
    }
  }
  else if(e.btype==='CASTLE'){
    // CASTLE_PARTS, back to front: stone blocks (the TC keep's masonry, lit the same), merlons the TC's size round every
    // crenellated top, arrow slits in the towers, windows in the keep, the gate's arch, the keep's team spire and flag.
    const at = (u, v) => [sx + (u - v) * HALF_TW, sy + (u + v) * HALF_TH];
    const cL = '#ded5c2', cR = '#bcb29b', cT = '#ece4d2', ink = darken ? darkenColor('#1c1c1c') : '#1c1c1c';
    const onFace = (u, v, m, fn) => { const [fx, fy] = at(u, v); X.save(); X.translate(fx, fy); X.transform(1, m, 0, 1, 0, 0); fn(); X.restore(); };
    const slit = (h0, h, w) => { X.fillStyle = ink; X.fillRect(-w / 2, -h0 - h, w, h); };
    let front = null;   // (a crown under a spire: its far merlons go before the spire, its near ones after)
    // the garrison in its yard (render-units' castleYard), each drawn before the first part standing in front of it;
    // round the back, out of sight
    const Y = e.complete && visible ? castleYard(e) : null;
    const hidden = f => f.u < 0.08 || (f.v < 0.08 && f.u < 3.92);
    let yard = Y ? Y.list.filter(f => !f.top && !hidden(f)) : [];
    // a tower's crew, among its crown's merlons ([u, v, draw] for castleMerlons)
    const towerCrew = q => Y ? Y.list.filter(f => { const T = f.top && CASTLE_TOWERS[CASTLE_POSTS[f.post].t]; return T && T.tu === Math.round(q.b[0]) && T.tv === Math.round(q.b[1]); })
      .map(f => [f.u, f.v, () => { const [px, py] = at(f.u, f.v); X.save(); X.translate(px, py - CASTLE_TOP); X.scale(UNIT_SCALE, UNIT_SCALE); drawPerson2D(castleYardFig2D(e, f, Y)); X.restore(); }]) : [];
    const yardFig = f => { const [px, py] = at(f.u, f.v); X.save(); X.translate(px, py); X.scale(UNIT_SCALE, UNIT_SCALE); drawPerson2D(castleYardFig2D(e, f, Y)); X.restore(); };
    const yardBefore = grp => { const now = yard.filter(f => grp.some(q => (q.b[0] >= f.u && q.b[3] > f.v) || (q.b[1] >= f.v && q.b[2] > f.u)));
      if (now.length) { now.sort((a, b) => a.u + a.v - b.u - b.v).forEach(yardFig); yard = yard.filter(f => !now.includes(f)); } };
    for (const grp of CASTLE_PARTS) { yardBefore(grp); for (const q of grp) {
      const [u0, v0, u1, v1] = q.b, n = u1 - u0, [tx, ty] = at(u0, v0), um = (u0 + u1) / 2, vm = (v0 + v1) / 2;
      if (q.kind === 'roof') { drawBuildingBlock(tx, ty - q.y0, n * HALF_TW, n * HALF_TH, 0, tc, tcD, 'conical', q.rise - n * HALF_TH, tc, tcD, darken, false, true);
        if (front) { castleMerlons(front, at, cL, cR, cT, darken, true); front = null; } continue; }
      const over = grp[grp.indexOf(q) + 1];   // (a crown overhanging it: its shade along the top)
      drawIsoBox(at, u0, v0, u1, v1, q.y0, q.y1, cL, cR, cT, darken, over && over.kind === 'crown' ? 6 : 0);
      // (its two seen faces: the left, along u at v1 — slope +½ — and the right, along v at u1 — slope −½)
      if (q.kind === 'shaft') { if (q.out.includes('z1')) onFace(um, v1, 0.5, () => slit(20, 10, 2.6)); if (q.out.includes('x1')) onFace(u1, vm, -0.5, () => slit(20, 10, 2.6)); }
      if (q.kind === 'keep') for (const [fu, fv, m] of [[um, v1, 0.5], [u1, vm, -0.5]]) onFace(fu, fv, m, () => { X.fillStyle = ink; X.beginPath(); X.moveTo(-3.5, -36); X.lineTo(-3.5, -44); X.arc(0, -44, 3.5, Math.PI, 0); X.lineTo(3.5, -36); X.closePath(); X.fill(); });
      const spired = q.kind === 'crown' && grp[grp.indexOf(q) + 1] && grp[grp.indexOf(q) + 1].kind === 'roof';
      if (q.kind === 'wall' || q.kind === 'crown') castleMerlons(q, at, cL, cR, cT, darken, spired ? false : null, grp[0].kind === 'shaft' ? towerCrew(q) : []);
      if (spired) front = q;
    } }
    yardBefore([{ b: [99, 99, 99, 99] }]);   // (the rest: out in front)
    const [kx, ky] = at(2, 2); bh = 92;
    if (e.complete && visible) drawWavingFlag(kx, ky - 95, 0, tc, tcD, 30);   // (flying clear over the keep's merlons)
  }
  else if(isTowerBtype(e.btype)){
    // TOWER and its dark-age wooden kin PTOWER share one body: PTOWER is a
    // shorter timber shaft that ALWAYS wears the peaked cap (no stone/merlon
    // age progression — upgrading swaps btype to TOWER outright, see
    // execUpgradeWalls). Base block, arrow slits, wall-link stubs and flag are
    // otherwise identical; only material/height/slit-size/cap/flag differ.
    let isP = e.btype === 'PTOWER';
    bh = isP ? 30 : 36;
    let linkY = sy + 16;
    let wallH = 14;

    // Watch Tower — 3 stacked blocks. Base is shifted so its
    // front-bottom vertex lands on linkY (sy+16), same as wall pillars,
    // so the wall link's near edge meets the tower with no gap. Drawn
    // before the links (like WALL's pillar) since the links extend
    // toward the viewer and should overlap the tower's base, not be
    // hidden behind it.
    // Age look (tower unlocks at Feudal): FEUDAL keeps the peaked
    // team-color cap; CASTLE swaps it for a crenellated flat top —
    // same wood→stone→merlons progression as the TC and barracks tower.
    // The tower IS a gate bastion, just taller — same 14x7 footprint,
    // same stone-wall palette (GATE/WALL pf stone), same merlon cap —
    // so a tower embedded in a wall run reads as kin to the gate posts.
    // Feudal wears a peaked team-color roof; Castle swaps it for merlons.
    let pfS = isP ? [WOOD.L, WOOD.R, WOOD.top] : ['#cfc8b6', '#aca392', '#b7ad97'];
    let towerH = isP ? 32 : 40; // gate posts use pillarH 22
    // topLight at every age: the crown's front rim edges take the light
    // seam stroke — a hard black diamond outline showed as a dark ring
    // around the base of the Feudal peaked cap (which is 12 wide vs 14).
    drawBuildingBlock(sx, linkY-7, 14, 7, towerH, pfS[0], pfS[1], 'flat', 0, pfS[2], pfS[2], darken, true);
    // arrow slits on BOTH visible faces — arrows can come from either side
    // (palisade tower's shorter shaft carries slightly smaller slits)
    let slitY = isP ? sy - 2 : sy - 4, slitH = isP ? 5 : 6, slitLen = isP ? 8 : 10;
    X.fillStyle = '#1c1c1c';
    X.save(); X.translate(sx-7, slitY); X.transform(1,0.5,0,1,0,0);
    X.fillRect(-1.2,-slitH,2.4,slitLen); X.restore();
    X.save(); X.translate(sx+7, slitY); X.transform(1,-0.5,0,1,0,0);
    X.fillRect(-1.2,-slitH,2.4,slitLen); X.restore();
    if (!isP && ownerAge >= 2) {
      // +28 (not the gate's +22): seats the side merlons' bases ON the
      // crown's top face — at the gate's height the small float is masked
      // by the door behind, here it read as merlons hovering in air
      drawBastionMerlons(sx, linkY - towerH + 28, '#e0d8c6', '#c4bba6', darken);
    } else {
      drawBuildingBlock(sx, linkY - towerH - 6, 12, 6, 4, pfS[0], pfS[1], 'peaked', 8, tc, tcD, darken);
    }

    // South and East links can both originate from this same corner
    // point, same as GATE's front post (which also has two links
    // diverging from one vertex) — use d1=8 there too so the two stubs
    // clear each other instead of clipping at the shared vertex.
    // South neighbor (y+1) — towers join runs of EITHER material; the link
    // stub takes the neighbor's material so it reads as that run continuing.
    if (drawsWallStubs(e)) {
    let sN = getConnectedBuilding(e.x, e.y + 1);
    if (isWallLike(sN) && !isWallBtype(sN.btype)) {
      let m2 = towerLinkMat(e, sN), lt2 = m2!=='wood'?4.5:3.5;
      drawWallLink(sx, linkY - 0.5, -32, 16, wallH * wlRise(e.x, e.y, e.x, e.y + 1), darken, 8, _wlBare(e.x, e.y + 1) ? 0 : m2!=='wood'?5:lt2*Math.sqrt(5)/2, null, tc, lt2, false, m2, wallLift(e.x, e.y));
    }

    // East neighbor (x+1)
    let eN = getConnectedBuilding(e.x + 1, e.y);
    if (isWallLike(eN) && !isWallBtype(eN.btype)) {
      let m3 = towerLinkMat(e, eN), lt3 = m3!=='wood'?4.5:3.5;
      drawWallLink(sx, linkY - 0.5, 32, 16, wallH * wlRise(e.x, e.y, e.x + 1, e.y), darken, 8, _wlBare(e.x + 1, e.y) ? 0 : m3!=='wood'?5:lt3*Math.sqrt(5)/2, null, tc, lt3, false, m3, wallLift(e.x, e.y));
    }
    for (const [ddx, ddy, ox, oy] of WALL_DIAGS) if (wallDiag(_wlLike, e.x, e.y, ddx, ddy)) {
      let m4 = wallMatOf(getConnectedBuilding(e.x + ddx, e.y + ddy)) || 'wood', lt4 = m4!=='wood'?4.5:3.5;
      drawWallLink(sx, linkY - 0.5, ox, oy, wallH, darken, 8, _wlBare(e.x + ddx, e.y + ddy) ? 0 : lt4 * 1.3, null, tc, lt4, false, m4, wallLift(e.x, e.y));
    }
    }

    // Castle: pole planted on the back merlon's cap (sy-40), matching the
    // TC. Feudal / palisade: pole rises from the peaked cap's apex (sy-42).
    if (e.complete && visible) drawWavingFlag(sx, sy, (!isP && ownerAge < 2) ? 40 : 32, tc, tcD);
  }
  else if(isWallBtype(e.btype)){
    bh=14;
    // The piece's art — its post, and the slabs to its forward neighbours, in its own material — is wallPiece's (shared
    // with its ghost). part 'body' = the post only, 'link' = the slabs only: the hit test (input.js wallGateHitPart)
    // renders each in isolation to tag a click as pillar vs walkway. A finished tile in the plain pass is the same art
    // until something wallPiece reads changes: baked (drawBaked). Sites, ghosts, the hit-test parts and the silhouette
    // passes draw live.
    let mat = wallMatOf(e);
    const W = wallPiece(e.x, e.y, mat);
    // (on hills the bake is keyed on the ground it stands on: its own tile's corners)
    const lift = wallLift(e.x, e.y), slack = lift ? 32 : 0; let lay = '';
    if (lift) { const n = MAP + 1; for (let j = 0; j <= 1; j++) for (let i = 0; i <= 1; i++) lay += Math.round(elev[Math.min(MAP, e.y + j) * n + Math.min(MAP, e.x + i)] * ELEV_PX * 2) + ','; }
    // (on a hill the bake sits at its exact height, not the nearest pixel: neighbours rounded apart leave a step where
    // a run passes from one to the next)
    const lh = lift ? groundH(e.x + 0.5, e.y + 0.5) * ELEV_PX : 0, sub = lift ? Math.round(p.sy + lh) - lh - Math.round(p.sy) : 0;
    // (a silhouette pass — outlines behind trees and buildings, the selection ring — needs only the piece's shape:
    // the image the frame's own draw baked)
    const sil = window._maskDraw && part === null && e.complete && !window._ghostDraw ? _bakes.get(e) : null;
    if (sil) X.drawImage(sil.c, sx - 48, sy + sub - 24 - slack, 96, 66 + 2 * slack);
    else if (part === null && e.complete && !window._ghostDraw && !window._maskDraw && !window._selOutline)
      drawBaked(e, mat + '|' + tc + '|' + (darken ? 1 : 0) + '|' + W.key + '|' + lay, sx, sy + sub, -48, -24 - slack, 96, 66 + 2 * slack, (ax, ay) => W.art(ax, ay, tc, darken, lift));
    else W.art(sx, sy, tc, darken, lift, part !== 'link', part !== 'body');
    if (part === 'body') { X.globalAlpha = 1; return; }
    // A house it runs into behind it (wallStopBare): the house's eave hangs over the wall's end — the house again, over
    // it, clipped to its roof's near slope (houseRoof2D, grown a pixel: its outline — more takes in the house's wall under the eave)
    if (part === null && !window._maskDraw && !window._ghostDraw && !window._selOutline) for (const [dx, dy] of [[0, -1], [-1, 0]]) {
      if (!wallStopBare(_wlLike, getConnectedBuilding, e.x, e.y, dx, dy)) continue;
      const hb = getConnectedBuilding(e.x + dx, e.y + dy), R = houseRoof2D.get(hb); if (!R) continue;
      const mx = R.reduce((t, q) => t + q.x, 0) / R.length, my = R.reduce((t, q) => t + q.y, 0) / R.length, a = X.globalAlpha;
      X.save(); X.beginPath();
      R.forEach((q, i) => { const d = Math.hypot(q.x - mx, q.y - my) || 1, k = (d + 1) / d, px = mx + (q.x - mx) * k, py = my + (q.y - my) * k; i ? X.lineTo(px, py) : X.moveTo(px, py); });
      X.closePath(); X.clip(); X.globalAlpha = 1; window._roofRedraw = true; drawBuilding(hb); window._roofRedraw = false; X.restore(); X.globalAlpha = a; }
  }

  else if(isGateBtype(e.btype)){
    let mat = wallMatOf(e);
    // (stone: the walls' own two greys — the gate's posts and its wall run are one piece of masonry)
    let pf = mat !== 'wood' ? ['#cfc8b6', '#aca392', '#b0b0a4'] : [WOOD.L, WOOD.R, WOOD.top];
    // Link stubs must match the wall runs they join: the palisade is
    // skinnier (3.5 half-thickness) than stone (4.5), and the far-end
    // trim is the matching pillar-face distance so no gap opens.
    let lth = mat !== 'wood' ? 4.5 : 3.5;   // (the walls' own half-thickness: a stub runs on into a post-less piece)
    let dEnd = mat !== 'wood' ? 5 : lth * Math.sqrt(5) / 2;
    let pillarH = 28;
    bh = pillarH;
    let t1sx, t1sy, t2sx, t2sy;
    let wallLineNS = e.h > e.w;
    // Gate length in tiles (2 or 3). The two bastion posts sit at the two
    // ENDS of the run and the sliding door spans between them, so the far
    // post is (n-1) tile-steps from the near one. One +x tile step is
    // (+32,+16) on screen; one +y step is (-32,+16).
    let n = Math.max(e.w, e.h);
    if (wallLineNS) {
      // N-S Gate (footprint 1xN) - NE-SW direction
      t1sx = sx;                 t1sy = sy + 16;
      t2sx = sx - 32 * (n - 1);  t2sy = sy + 16 + 16 * (n - 1);
    } else {
      // E-W Gate (footprint Nx1) - NW-SE direction
      t1sx = sx;                 t1sy = sy + 16;
      t2sx = sx + 32 * (n - 1);  t2sy = sy + 16 + 16 * (n - 1);
    }

    // On a diagonal run (one tile: diagGateAt): the posts stand on the wall pieces either side, the door between them.
    const dg = diagGateAt(e.x, e.y);
    if (dg === 1) { t1sx = sx - 64; t2sx = sx + 64; t1sy = t2sy = sy + 16; }
    else if (dg === 2) { t1sx = t2sx = sx; t1sy = sy - 16; t2sy = sy + 48; }
    let dx = t2sx - t1sx, dy = t2sy - t1sy;
    let gp = visible ? gateDrawn(e) : 0; // frozen closed in shroud
    let slideY = gp * 26;

    // part 'body' (hit test, input.js): the posts + door WITHOUT the wall
    // stubs, which visually belong to the adjoining run — so a click on a stub
    // doesn't select the gate. Enters both post blocks; stubs are skipped below.
    if (part === 'back' || part === null || part === 'body') {
      // 1. Draw back post (Tower 1 - larger bastion centered at t1sy-7)
      // Pre-Castle the post top is team-colored like the wall walkways
      // (single flat color); at Castle the merlons take over the cap.
      let postTop = ownerAge >= 2 ? pf[2] : tc;
      // (on a diagonal run the posts stand turned, square to it)
      if (dg) drawWallPostTurned(t1sx, t1sy, 14 * Math.SQRT1_2, 7 * Math.SQRT1_2, pillarH, mixHex(pf[0], pf[1]), postTop, darken, null);
      else { drawBuildingBlock(t1sx, t1sy - 7, 14, 7, pillarH, pf[0], pf[1], 'flat', 0, postTop, postTop, darken, mat !== 'wood' && ownerAge >= 2, mat !== 'wood'); if (mat !== 'wood') drawPostMasonry(t1sx, t1sy, 14, pillarH, null); }

      // Battlements only on the STONE gate — a timber palisade gate has
      // plain post tops; the merlons are part of the Feudal upgrade look.
      if (!dg && mat !== 'wood' && ownerAge >= 2) drawBastionMerlons(t1sx, t1sy, '#e0d8c6', '#c4bba6', darken);

      // 1. Draw connection links for Post 1 (back post centered at t1sy).
      // Skipped for 'body' (hit test), the selection outline, and gate ghosts:
      // the stubs belong to the adjoining run, not the gate (drawsWallStubs).
      let wallH = 14;
      if (part !== 'body' && !dg && drawsWallStubs(e)) {
      if (wallLineNS) {
        // N-S Gate: Post 1 is at (e.x, e.y). Perpendicular connection goes East (x+1).
        if (_wlStub(e.x + 1, e.y)) {
          drawWallLink(t1sx, t1sy - 0.5, 32, 16, wallH * wlRise(e.x, e.y, e.x + 1, e.y), darken, 5, _wlBare(e.x + 1, e.y) ? 0 : dEnd, null, tc, lth, false, mat, wallLift(e.x, e.y));
        }
      } else {
        // E-W Gate: Post 1 is at (e.x, e.y). Perpendicular connection goes South (y+1).
        if (_wlStub(e.x, e.y + 1)) {
          drawWallLink(t1sx, t1sy - 0.5, -32, 16, wallH * wlRise(e.x, e.y, e.x, e.y + 1), darken, 5, _wlBare(e.x, e.y + 1) ? 0 : dEnd, null, tc, lth, false, mat, wallLift(e.x, e.y));
        }
      }
      }

      if (part === 'back') {
        X.globalAlpha = 1;
        return;
      }
    }

    // Sliding solid wood gate door — its OWN depth layer (gate_door proxy)
    // anchored at the archway centre, so a unit on the far side sorts BEHIND
    // it (occluded/silhouetted) instead of drawing in front of an origin-
    // anchored slab. Same style/placement as a wall extension (drawWallLink),
    // wood-brown, sliding up into the bastions as gateProgress 0->1. Stays
    // exactly PARALLEL to the run (any per-end twist read as the whole gate
    // rotating) and is TRANSLATED in the GROUND PLANE — the ground-plane
    // perpendicular in iso is the run mirrored (ux,-uy); a screen-space
    // perpendicular dipped the door below the ground line. null draws it here
    // in back->door->front order; 'body' (hit test) includes it.
    if (part === null || part === 'door' || part === 'body') {
      if (e.complete) {
        let Lg = Math.hypot(dx, dy), ux = dx / Lg, uy = dy / Lg;
        const GT = 1; // ground-plane shift away from the viewer, in px
        drawWallLink(t1sx + ux * GT, t1sy - slideY - uy * GT, dx, dy,
                     16, darken, dg === 1 ? 14 * Math.SQRT1_2 : dg === 2 ? 7 * Math.SQRT1_2 : 9, dg === 1 ? 14 * Math.SQRT1_2 : dg === 2 ? 7 * Math.SQRT1_2 : 9, '#8b5a2b', '#a5723a', 2, true);
      }
      if (part === 'door') { X.globalAlpha = 1; return; }
    }

    if (part === 'front' || part === null || part === 'body') {
      // 2. Draw front post (Tower 2 - larger bastion centered at t2sy-7)
      let postTop2 = ownerAge >= 2 ? pf[2] : tc;
      if (dg) drawWallPostTurned(t2sx, t2sy, 14 * Math.SQRT1_2, 7 * Math.SQRT1_2, pillarH, mixHex(pf[0], pf[1]), postTop2, darken, null);
      else { drawBuildingBlock(t2sx, t2sy - 7, 14, 7, pillarH, pf[0], pf[1], 'flat', 0, postTop2, postTop2, darken, mat !== 'wood' && ownerAge >= 2, mat !== 'wood'); if (mat !== 'wood') drawPostMasonry(t2sx, t2sy, 14, pillarH, null); }

      // Battlements only on the STONE gate (see back post above).
      if (!dg && mat !== 'wood' && ownerAge >= 2) drawBastionMerlons(t2sx, t2sy, '#e0d8c6', '#c4bba6', darken);

      // Draw connection links for Post 2 (front post centered at t2sy).
      // Skipped for 'body' (hit test), the selection outline, and gate ghosts
      // (drawsWallStubs) — the stubs belong to the adjoining run, not the gate.
      let wallH = 14;
      if (part !== 'body' && !dg && drawsWallStubs(e)) {
      if (wallLineNS) {
        // N-S Gate: Post 2 is the far post at (e.x, e.y+n-1). Parallel goes
        // South (y+n), Perpendicular goes East (x+1, y+n-1).
        if (_wlStub(e.x, e.y + n)) {
          drawWallLink(t2sx, t2sy - 0.5, -32, 16, wallH * wlRise(e.x, e.y + n - 1, e.x, e.y + n - 1 + 1), darken, 8, _wlBare(e.x, e.y + n - 1 + 1) ? 0 : dEnd, null, tc, lth, false, mat, wallLift(e.x, e.y + n - 1));
        }
        if (_wlStub(e.x + 1, e.y + n - 1)) {
          drawWallLink(t2sx, t2sy - 0.5, 32, 16, wallH * wlRise(e.x, e.y + n - 1, e.x + 1, e.y + n - 1), darken, 8, _wlBare(e.x + 1, e.y + n - 1) ? 0 : dEnd, null, tc, lth, false, mat, wallLift(e.x, e.y + n - 1));
        }
      } else {
        // E-W Gate: Post 2 is the far post at (e.x+n-1, e.y). Parallel goes
        // East (x+n, y), Perpendicular goes South (x+n-1, y+1).
        if (_wlStub(e.x + n, e.y)) {
          drawWallLink(t2sx, t2sy - 0.5, 32, 16, wallH * wlRise(e.x + n - 1, e.y, e.x + n - 1 + 1, e.y), darken, 8, _wlBare(e.x + n - 1 + 1, e.y) ? 0 : dEnd, null, tc, lth, false, mat, wallLift(e.x + n - 1, e.y));
        }
        if (_wlStub(e.x + n - 1, e.y + 1)) {
          drawWallLink(t2sx, t2sy - 0.5, -32, 16, wallH * wlRise(e.x + n - 1, e.y, e.x + n - 1, e.y + 1), darken, 8, _wlBare(e.x + n - 1, e.y + 1) ? 0 : dEnd, null, tc, lth, false, mat, wallLift(e.x + n - 1, e.y));
        }
      }
      } // end stubs (skipped for 'body')
      // Locked-gate indicator: a small padlock floating over the sealed door,
      // so a locked gate reads differently from one that's merely swung shut.
      // Only when in view (never leak a lock state through the shroud).
      if (e.locked && visible) {
        drawPadlock(X, (t1sx + t2sx) / 2, (t1sy + t2sy) / 2 - 22);
      }
    }
  }
  else if(e.btype==='FARM'){
    bh=0;
    // (a flat field, unchanged between bites: baked — drawBaked — keyed by its food, cap, exhaustion and fog)
    const field=(sx,sy,live)=>{
      // AoE2-style FLAT farm: bed, furrows and wheat all draw in one pass in
      // the ground layer (render.js emits a single ground-layer proxy far
      // below the depth contest), so units and buildings always draw over
      // the field. part is 'ground' (in-game) or null (gallery/ghost/mask) —
      // both mean "draw everything".
      // Fraction of food LEFT — drives how much wheat still stands (below). Divide
      // by the farm's CURRENT capacity (farmFoodFor, incl. horse-collar/heavy-plow
      // bonuses the tile was seeded with); e.maxFood is only the un-upgraded base,
      // so an upgraded farm would read >1.0 and sit visually full until its bonus
      // food is gone. Each gather cycle drops tile.res by 1, so the field thins
      // sheaf-by-sheaf as it's worked — roughly one per villager carry-trip.
      let growth=farmCropShown(e);
      // Ground-level footprint corners and the raised bed (tilled soil sits
      // a few px proud of the grass, with visible dirt sides on the two
      // camera-facing edges — that lift is what makes the field read 3D).
      // (in the game the soil is the ground's own — tilled earth with a ragged edge, groundArt: no raised bed, no outline;
      // the bed is kept where there is no such ground: a ghost, a silhouette, the gallery)
      // (a preview or a silhouette: flat, as the field will lie — only the gallery, with no ground art, raises a bed)
      const inGround=part==='ground', flat=inGround||window._ghostDraw||window._maskDraw, bedH=flat?0:2.5;
      let cT={x:sx,y:sy}, cR={x:sx+bw,y:sy+bhh}, cB={x:sx,y:sy+bhh*2}, cL={x:sx-bw,y:sy+bhh};
      let up=c=>({x:c.x,y:c.y-bedH});
      let rT=up(cT), rR=up(cR), rB=up(cB), rL=up(cL);
      // exhausted soil is paler and greyer — worked-out dirt
      let dead=e.exhausted;
      let soil    = dead ? '#7d6a52' : '#7a5a38';
      let ridgeDk = dead ? '#6f5d47' : '#6b4d2e'; // furrow strip
      let sideSW  = dead ? '#5f5040' : '#5e4527'; // bed side, SW-facing (lit side)
      let sideSE  = dead ? '#4f4234' : '#4b371f'; // bed side, SE-facing (shaded)
      if(darken){ soil=darkenColor(soil); ridgeDk=darkenColor(ridgeDk); sideSW=darkenColor(sideSW); sideSE=darkenColor(sideSE); }
      // Furrow/crop-row geometry
      let rowEnds=t=>[
        {x:rT.x+(rL.x-rT.x)*t, y:rT.y+(rL.y-rT.y)*t},
        {x:rR.x+(rB.x-rR.x)*t, y:rR.y+(rB.y-rR.y)*t}
      ];
      X.lineWidth=1.2;X.lineJoin='round';X.strokeStyle='#000';
      if(flat&&(!inGround||!groundShowsField(e))){   // the tilled earth the ground paints (or will: a preview, a field just placed), its rim a step of trodden earth
        X.fillStyle=soil;X.beginPath();X.moveTo(rT.x,rT.y);X.lineTo(rR.x,rR.y);X.lineTo(rB.x,rB.y);X.lineTo(rL.x,rL.y);X.closePath();X.fill();
        X.strokeStyle=darken?darkenColor('#b28e5a'):'#b28e5a';X.lineWidth=2;X.stroke();X.lineWidth=1.2;X.strokeStyle='#000';
      }
      if(!flat){
      // bed side faces (front-left and front-right edges, extruded to ground)
      X.fillStyle=sideSW;X.beginPath();
      X.moveTo(rL.x,rL.y);X.lineTo(rB.x,rB.y);X.lineTo(cB.x,cB.y);X.lineTo(cL.x,cL.y);X.closePath();X.fill();X.stroke();
      X.fillStyle=sideSE;X.beginPath();
      X.moveTo(rB.x,rB.y);X.lineTo(rR.x,rR.y);X.lineTo(cR.x,cR.y);X.lineTo(cB.x,cB.y);X.closePath();X.fill();X.stroke();
      // bed top
      X.fillStyle=soil;X.beginPath();
      X.moveTo(rT.x,rT.y);X.lineTo(rR.x,rR.y);X.lineTo(rB.x,rB.y);X.lineTo(rL.x,rL.y);X.closePath();X.fill();
      X.strokeStyle='rgba(0,0,0,0.35)';X.stroke();
      }
      // Furrows, cartoon-flat: the soil top IS the lit surface; one bold
      // dark strip under each crop row suggests the ploughing — no per-ridge
      // lit/trough shading (that read as botanical realism and dissolved
      // into noise zoomed out).
      for(const t of FARM_CROP_ROWS){
        let [a0,b0]=rowEnds(t+0.02), [a1,b1]=rowEnds(t+0.07);
        X.fillStyle=ridgeDk;X.beginPath();
        X.moveTo(a0.x,a0.y);X.lineTo(b0.x,b0.y);X.lineTo(b1.x,b1.y);X.lineTo(a1.x,a1.y);X.closePath();X.fill();
      }
      let rows=FARM_CROP_ROWS;
      const COLS=FARM_CROP_COLS;
      // Sheaf base position, shared by the crop and stubble passes so the
      // harvested field lines up with where the wheat stood.
      let tuftAt=(t,ri,i)=>{
        let [a,b2]=rowEnds(t);
        let u=farmSheafU(ri,i);
        return {x:a.x+(b2.x-a.x)*u, y:a.y+(b2.y-a.y)*u};
      };
      // AoE2-style HARVEST-DOWN: a farm is a full RIPE (golden) crop when fresh
      // and is progressively CUT as its food is eaten — each sheaf stands at full
      // height with grain heads until the food fraction drops past its own harvest
      // threshold, then it becomes a stubble stump. Fresh = dense gold, worked =
      // thinning to stubble, exhausted = all stubble on pale dirt. The crop never
      // "un-grows" (no green stage): less food simply means less standing crop.
      // Sheaf read matches the gathering villager's shoulder sheaf (render-units).
      const NSHEAF=rows.length*COLS;
      // Per-FARM seed (anchor tile — same scheme as the berry bushes) so adjacent
      // farms aren't identical clones: it varies each field's sheaf jitter, lean,
      // height and the ORDER sheaves are cut as the field is worked down.
      let fseed=e.x*7+e.y*13, sprout=farmSprout(e);
      const gold = c => darken ? darkenColor(c) : c, stalkCols = WHEAT_GOLD.stalk.map(gold), earCols = WHEAT_GOLD.ear.map(gold);
      let stub     = darken ? darkenColor('#9a7f4a') : '#9a7f4a';
      rows.forEach((t,ri)=>{
        for(let i=0;i<COLS;i++){
          let n=ri*COLS+i;
          let p=tuftAt(t,ri,i);
          // Subtle off-grid jitter so sheaves look hand-sown, not stamped — small
          // enough that the planted-in-rows read holds (the furrows stay straight).
          p={x:p.x+(((n*5+fseed)%5)-2)*0.5, y:p.y+(((n*11+fseed)%3)-1)*0.5};
          // Scattered harvest order: a coprime multiplier permutes the sheaves
          // (gcd(7,NSHEAF)=1); +fseed rotates it per farm so each field thins in
          // its own patchy pattern rather than every farm alike.
          let thresh=(((n*7+fseed)%NSHEAF + 0.5)/NSHEAF), gk=sprout&&(n*7+fseed)%NSHEAF===sprout.k?sprout.g:1;
          if(!dead && (growth>thresh || gk<1) && live) live.push({n, ri, i, dx:p.x-sx, dy:p.y-sy});   // (in the world: swaying, drawn each frame)
          else if(!dead && (growth>thresh || (gk<1 && gk>0.03))){
            // standing ripe sheaf: the 3D's (wheatClump) — its stalks fanned from one foot, a plump grain ear on each in two
            // golds, back to front, no ink (as the 3D's wheat)
            // (the sheaf coming up — farmSprout — drawn as far up as it's got: its stalks and ears scaled from the foot)
            const clump=wheatClump(n,fseed).sort((a,b)=>b.z-a.z).map(s=>gk<1?{...s,tx:s.bx+(s.tx-s.bx)*gk,h:s.h*gk}:s), E0=WHEAT_EAR[0]*gk, E1=WHEAT_EAR[1]*gk;
            X.lineWidth=1;X.lineCap='round';
            for(const t of [0,1]){ X.strokeStyle=stalkCols[t];X.beginPath(); for(const s of clump) if(s.tone===t){ X.moveTo(p.x+s.bx,p.y); X.lineTo(p.x+s.tx,p.y-s.h); } X.stroke(); }
            X.lineCap='butt';
            for(const s of clump){ const a=Math.atan2(s.tx-s.bx,s.h);
              X.fillStyle=earCols[s.tone]; X.beginPath(); X.ellipse(p.x+s.tx+Math.sin(a)*E1*0.8,p.y-s.h-Math.cos(a)*E1*0.8,E0,E1,a,0,Math.PI*2); X.fill(); }
          } else if(e.complete){
            // cut stubble stump where the sheaf stood (a field being sown: bare soil, the sheaf still to come)
            X.strokeStyle=stub;X.lineWidth=1.6;
            X.beginPath();X.moveTo(p.x,p.y);X.lineTo(p.x-0.5,p.y-2.5);X.stroke();
          }
        }
      });
      // a fallen straw or two once the field has been worked down
      if(!dead && e.complete && growth<0.6){
        X.strokeStyle=stub;X.lineWidth=1.6;
        let s=tuftAt(rows[1],1,0);
        X.beginPath();X.moveTo(s.x+2,s.y+2);X.lineTo(s.x+7.5,s.y+3.5);X.stroke();
      }
      X.lineWidth=1.1;
      // (No corner fence posts — the raised bed alone frames the field.)
    };
    const farmCap=farmFoodFor(e.team)||e.maxFood||300, farmRes=map[e.y]&&map[e.y][e.x]?map[e.y][e.x].res:0;
    if(window._ghostDraw||window._maskDraw) field(sx,sy);
    else { drawBaked(e, farmRes+'|'+farmCap+'|'+(e.exhausted?1:0)+'|'+(darken?1:0)+(typeof groundShowsField!=='function'||groundShowsField(e)?'':'|own')+(e.complete?'':'|s'+Math.floor(farmCropShown(e)*FARM_CROP_ROWS.length*FARM_CROP_COLS*5)), sx, sy, -bw-6, -18, 2*bw+12, 2*bhh+24, (x,y)=>{ const L=[]; field(x,y,L); _farmWheat.set(e,L); });
      drawFarmWheat(e, sx, sy, darken); }
  }

  X.globalAlpha=1;

  // Progress bars, HP, selection — only when actively visible (not in fog).
  // Skipped in the mask pass (_maskDraw): these float ABOVE the roof and are
  // UI, not body — a silhouette/occluder clip (and the baked-building cache)
  // must not include them, and their per-frame values would freeze if baked.
  if (!window._ghostDraw && !window._maskDraw && (f === 2 || sameSide(e.team, myTeam))) {
  // ONE bar per building: HP grows with construction (AoE2, logic.js), so
  // the HP bar doubles as the progress bar while incomplete — cyan fill to
  // read as "under construction" (the low fill would otherwise look like
  // damage), and damage taken mid-build shows as the fill lagging the
  // scaffold. Green/red is reserved for a completed, damaged building.
  if(e.hp<e.maxHp&&bh>0){
    let bww=b.w*24;
    let hpY=sy-bh-11;
    X.fillStyle='#000000';X.fillRect(sx-bww/2-1,hpY,bww+2,6); // black border box
    X.fillStyle=!e.complete?'#012c33':'#300';X.fillRect(sx-bww/2,hpY+1,bww,4);
    X.fillStyle=!e.complete?'#00ffff':(e.hp/e.maxHp>0.5?'#0c0':'#c00');
    X.fillRect(sx-bww/2,hpY+1,bww*e.hp/e.maxHp,4);
  }
  // Garrison count — just the number, planted beside this building's own
  // team flag (only the TC and towers can ever hold a garrison, and all
  // fly their flag at the very top of the structure using this same sx/sy).
  if(e.team===myTeam&&e.garrison&&e.garrison.length>0){
    let flagX=sx, flagY;
    if(e.btype==='TC') flagY=sy-bh-28; // tracks the (age/size-scaled) keep top; sy-88 at 3x3
    else if(e.btype==='TOWER') flagY=sy-54;
    else if(e.btype==='PTOWER') flagY=sy-46;
    else flagY=sy-bh-11; // fallback, shouldn't normally trigger
    let label=String(e.garrison.length);
    X.font='bold 12px sans-serif';X.textAlign='left';
    let tw2=X.measureText(label).width+9;
    X.fillStyle='rgba(0,0,0,0.6)';
    X.fillRect(flagX+3,flagY-9,tw2,15);
    X.fillStyle='#ffd700';
    X.fillText(label,flagX+7,flagY+2);
    X.textAlign='left';
  }
  // Train / research progress — stacked with the HP bar ABOVE the roof
  // (below the footprint they'd eat map space under every producing
  // building). When the HP bar is showing (hp<max), the progress
  // bar tucks in just beneath it; otherwise it takes the HP bar's spot.
  let progY = (e.hp < e.maxHp && bh > 0) ? sy - bh - 4 : sy - bh - 11;
  if(e.queue&&e.queue.length>0){
    let pct=e.trainTick/trainDurationFor(e.team,e.queue[0]);
    let bww=b.w*24;
    X.fillStyle='#000000';X.fillRect(sx-bww/2-1,progY,bww+2,5); // black border box
    X.fillStyle='#003';X.fillRect(sx-bww/2,progY+1,bww,3);
    X.fillStyle='#0af';X.fillRect(sx-bww/2,progY+1,bww*pct,3);
  }
  // Research (age-up or tech) — same bar, gold fill, updates every frame
  // (smooth, unlike the throttled panel text). target is a numeric age index
  // OR a string tech key (js/commands.js execResearch).
  if(e.research){
    let rt=researchDurationFor(e.team, e.research.target);
    let pct=e.research.tick/rt;
    let bww=b.w*24;
    X.fillStyle='#000000';X.fillRect(sx-bww/2-1,progY,bww+2,5);
    X.fillStyle='#330';X.fillRect(sx-bww/2,progY+1,bww,3);
    X.fillStyle='#fc0';X.fillRect(sx-bww/2,progY+1,bww*pct,3);
  }
  } // end fog-aware UI
}



