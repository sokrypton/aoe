// ---- RENDERING ----

// Offscreen-culling check for a point already in pre-scale/logical screen
// space (before render()'s translate/scale(ZOOM)/translate transform is
// applied). The actual visible logical window grows/shrinks with 1/ZOOM
// (zooming out reveals more world), so the margin must scale with it too —
// a fixed-pixel margin here would wrongly cull tiles/entities that are
// genuinely on screen once zoomed out.
function isOffscreen(sx, sy, margin){
  let halfW = (W/2)/ZOOM + margin;
  let halfH = (H/2)/ZOOM + margin;
  let cy = H/2 + topH;
  return sx < W/2-halfW || sx > W/2+halfW || sy < cy-halfH || sy > cy+halfH;
}

// Returns the effective fog level for a building across its whole footprint:
//   0 = all tiles unexplored (skip drawing)
//   1 = some explored but none currently visible (draw with shadow)
//   2 = at least one tile actively visible (draw normally)
// Memoized per building until the fog actually changes (updateFog in
// js/core.js calls invalidateBuildingFogMemo) — otherwise the w×h tile scan
// re-runs 2-3× per building per FRAME (render collect + draw loops, outline
// extent, minimap), pure waste since fog only mutates once per tick.
let _bflMemo = new Map();
function invalidateBuildingFogMemo(){ _bflMemo.clear(); }
function buildingFogLevel(e) {
  let memo = _bflMemo.get(e.id);
  if (memo !== undefined) return memo;
  let b = BLDGS[e.btype];
  let w = e.w !== undefined ? e.w : (b ? b.w : 1);
  let h = e.h !== undefined ? e.h : (b ? b.h : 1);
  let maxF = 0;
  outer: for (let dy = 0; dy < h; dy++)
    for (let dx = 0; dx < w; dx++) {
      let tf = (fog[e.y+dy] && fog[e.y+dy][e.x+dx]) || 0;
      if (tf > maxF) maxF = tf;
      if (maxF === 2) break outer;
    }
  _bflMemo.set(e.id, maxF);
  return maxF;
}

// The gold / stone / berry art standing on a tile, ground point (sx, cy).
// Shared by the map (drawTile) and the 3D eye view's billboards (js/pov3d.js).
// ---- Gold and stone: pov3d's ore boulders (refreshFeatures), projected ----
// Per tile a main boulder and two smaller ones round it, each a low seven-sided spun rock, flat-shaded by the 3D's
// light, worn lower as the deposit is mined. Drawn once per tile, state and zoom into a small cached image.
const ORE_PROFILE = [[0, 0], [0.95, 0], [1.02, 0.35], [0.82, 0.74], [0.4, 0.98], [0, 1]];
const oreCache = new Map();
const srgbToLin = c => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
const linToSrgb = c => Math.round(255 * Math.min(1, c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055));
// a face lit as the 3D lights it: ambient 0.69, the sun (0, 0.36, 0.31) — the left (+z) face its own colour, the top brighter
const oreLit = (hex, n) => { const l = Math.hypot(...n), f = 0.69 + Math.max(0, (0.36 * n[1] + 0.31 * n[2]) / l), v = parseInt(hex.slice(1), 16);
  return 'rgb(' + [v >> 16, (v >> 8) & 255, v & 255].map(c => linToSrgb(srgbToLin(c) * f)).join(',') + ')'; };
// A fixed 0..1 value per tile and channel n: natural variety that never flickers (both views)
function tileHash(x, y, n){ let v = (x * 73856093) ^ (y * 19349663) ^ (n * 83492791); v = Math.imul(v ^ (v >>> 13), 1274126177); return ((v ^ (v >>> 16)) >>> 0) / 4294967296; }
function drawOreTile(t, x, y, sx, cy){
  const gold = t.t === TERRAIN.GOLD, lvl = Math.round(Math.min(1, t.res / (gold ? 800 : 350)) * 16), sc = Math.max(0.25, Math.round((Math.abs(X.getTransform().a) || 1) * 8) / 8);   // (the zoom in eighths: a pinch reuses the images)
  const key = x + ',' + y + ',' + gold + ',' + lvl + ',' + sc.toFixed(2), W = 96, H = 72, OX = 48, OY = 52;
  let c = oreCache.get(key);
  if (!c) { if (oreCache.size > 3000) oreCache.clear(); c = document.createElement('canvas'); c.width = Math.ceil(W * sc); c.height = Math.ceil(H * sc);
    const Y = c.getContext('2d'); Y.scale(sc, sc); Y.translate(OX, OY); const keep = X; X = Y; try { c.glints = oreRocks(gold, lvl / 16, x, y); } finally { X = keep; } oreCache.set(key, c); }
  X.drawImage(c, sx - OX, cy - OY, W, H);
  // Gold's glints twinkle, as the 3D's (animateFeatures, js/pov3d.js): each a four-point star that swells and fades on
  // its own phase — drawn live over the cached rocks.
  c.glints.forEach(([gx, gy, rr], i) => { const tw = Math.max(0, Math.sin(animTick * 0.05 + (x * 13 + y * 7 + i * 2.3) % 6.28)) ** 3; if (tw < 0.05) return;
    X.fillStyle = '#fff8dc'; X.strokeStyle = 'rgba(120,80,0,0.5)'; X.lineWidth = 0.6; X.beginPath();
    for (let n = 0; n < 8; n++) { const a = n / 8 * 2 * Math.PI - Math.PI / 2, m = (n % 2 ? rr * 0.4 : rr) * tw * 1.5; X.lineTo(sx + gx + Math.cos(a) * m, cy + gy + Math.sin(a) * m); }
    X.closePath(); X.fill(); X.stroke(); });
}
// (in the cached image: the tile's centre at the origin, screen px; the 3D's numbers, in tiles — heights ×√3/2, the 2:1
// view's 30° elevation)
// One ore boulder q {bx, bz (tiles, its foot), ax, ay, az (half-width, height, half-depth), rot, col} at the origin:
// the 3D's low seven-sided spun rock, flat-shaded by its light, outlined (lw: half of it under the facets)
// A lone boulder at the origin (a camp's heap: q.bx = q.bz = 0) is the same rock every frame: baked once per shape and
// device scale, then blitted (oreRocks' whole tile is cached already: oreCache)
const _boulderArt = new Map();
function oreBoulder(q, lw = 3){
  if (!q.bx && !q.bz && !window._maskDraw) {
    const m = X.getTransform(), sc = Math.max(1, Math.ceil(Math.hypot(m.a, m.b) - 1e-6));
    const T = HALF_TW * Math.SQRT2, rr = Math.max(q.ax, q.az) * T * 1.2 + lw + 2, up = q.ay * T * Math.sqrt(3) / 2 + rr;
    const key = q.ax + ',' + q.ay + ',' + q.az + ',' + q.rot + ',' + q.col + ',' + lw + '|' + sc;
    let c = _boulderArt.get(key);
    if (!c) { if (_boulderArt.size > 500) _boulderArt.clear();
      c = document.createElement('canvas'); c.width = Math.ceil(2 * rr * sc); c.height = Math.ceil((up + rr) * sc);
      const cx = c.getContext('2d'); cx.scale(sc, sc); cx.translate(rr, up);
      const sv = X; X = cx; try { oreBoulderPaint(q, lw); } finally { X = sv; }
      _boulderArt.set(key, c); }
    X.drawImage(c, -rr, -up, 2 * rr, up + rr);
    return;
  }
  oreBoulderPaint(q, lw);
}
function oreBoulderPaint(q, lw){
  const T = HALF_TW * Math.SQRT2, TH3 = T * Math.sqrt(3) / 2, k = projKit(0), cr = Math.cos(q.rot), sr = Math.sin(q.rot);
  // the spun profile's rings (three's LatheGeometry: x = r·sin φ, z = r·cos φ), scaled, turned, placed — in tiles
  const ring = ORE_PROFILE.map(([pr, py]) => Array.from({ length: 7 }, (_, i) => { const ph = i / 7 * 2 * Math.PI, lx = pr * Math.sin(ph) * q.ax, lz = pr * Math.cos(ph) * q.az;
    return [q.bx + lx * cr + lz * sr, py * q.ay, q.bz - lx * sr + lz * cr]; }));
  const S = ring.map(rw => rw.map(([a, b, c2]) => k.P(a * T, b * TH3, c2 * T))), hull = loadHull(S.flat());
  X.beginPath(); X.moveTo(...hull[0]); for (const h of hull.slice(1)) X.lineTo(...h); X.closePath(); X.strokeStyle = '#000'; X.lineWidth = lw; X.lineJoin = 'round'; X.stroke();
  for (let j = 1; j < ring.length - 1; j++) for (let i = 0; i < 7; i++) { const i2 = (i + 1) % 7, A = ring[j][i], Bq = ring[j][i2], C = ring[j + 1][i2];
    const u = [Bq[0] - A[0], Bq[1] - A[1], Bq[2] - A[2]], v = [C[0] - A[0], C[1] - A[1], C[2] - A[2]];
    let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const mx = (A[0] + C[0]) / 2 - q.bx, mz = (A[2] + C[2]) / 2 - q.bz; if (n[0] * mx + n[2] * mz + n[1] * 0.3 < 0) n = n.map(e => -e);   // (outward)
    if (k.faces(n) <= 0) continue;
    const P4 = [S[j][i], S[j][i2], S[j + 1][i2], S[j + 1][i]]; X.beginPath(); X.moveTo(...P4[0]); for (const h of P4.slice(1)) X.lineTo(...h); X.closePath();
    X.fillStyle = oreLit(q.col, n); X.fill(); X.strokeStyle = X.fillStyle; X.lineWidth = 0.5; X.stroke(); }   // (its own colour round the edge: no hairline seams)
}
function oreRocks(gold, p, x, y){
  const T = HALF_TW * Math.SQRT2, TH3 = T * Math.sqrt(3) / 2, k = projKit(0), r = n => tileHash(x, y, n), size = 0.85 + 0.25 * r(20), kh = 0.25 + 0.75 * p, w = 0.8 + 0.2 * p;
  const cols = gold ? ['#e8b90f', '#d1a017', '#c99815'] : ['#9d9d9d', '#8c8c8c', '#95958f'];
  const B = [[0.19, 0.32, 1.08, 0.94], [0.11, 0.2, 0.94, 1.06], [0.1, 0.18, 1, 0.92]];   // [half, height, x-, z-stretch]: fat and squat
  const V = B.map((_, i) => size * (0.9 + r(4 + i * 5) * 0.2)), R = B.map(([half, , sx, sz], i) => half * Math.max(sx, sz) * w * V[i] * 1.02);
  const a1 = r(31) * 2 * Math.PI, rocks = B.map(([half, h, sx, sz], i) => {
    let bx = 0, bz = 0;
    if (i) { const a = i === 1 ? a1 : a1 + 1.2 + r(32) * (2 * Math.PI - 2.4), d = R[0] + R[i] + 0.03 + r(33 + i) * 0.05; bx = d * Math.cos(a); bz = d * Math.sin(a); }
    return { bx, bz, ax: half * sx * w * V[i], ay: h * kh * size * (0.9 + r(3 + i * 5) * 0.2), az: half * sz * w * V[i], rot: i * 0.7 + r(5 + i * 5) * 6.283, col: cols[i], R: R[i], half, v: V[i] }; });
  rocks.sort((a, b) => k.depth(a.bx, a.bz) - k.depth(b.bx, b.bz));
  // their shadows on the ground: an oval reaching out past each rock's foot (as the 3D's: 1.7 × its radius), the pile's in ONE fill
  X.fillStyle = SHADOW_FILL; X.beginPath();
  for (const q of rocks) { const g = k.P(q.bx * T, 0, q.bz * T), rx = q.R * T * 1.7; X.moveTo(g[0] + rx, g[1]); X.ellipse(g[0], g[1], rx, rx * 0.5, 0, 0, Math.PI * 2); }
  X.fill();
  const glints = [];   // [x, y (px from the tile's centre), radius]: where the gold glints (the 3D's spots) — drawOreTile twinkles them
  for (const q of rocks) {
    oreBoulder(q);
    if (gold) for (const [u, v] of q === rocks.find(o => o.half === 0.19) ? [[0.3, -0.2], [-0.35, 0.3]] : [[0.1, 0.1]]) {
      const g = k.P((q.bx + u * q.half * q.v) * T, q.ay * 1.02 * TH3, (q.bz + v * q.half * q.v) * T); glints.push([g[0], g[1], (q.half === 0.19 ? 2.6 : 1.8) * size]); }
  }
  return glints;
}
// ---- The berry bush: pov3d's (refreshFeatures), projected, cel-shaded as the trees ----
// A low mound of leaf puffs (three tiers), stripped in two steps as it's picked; berries on the leaves' upper sides,
// picked one by one (seeded per tile). Puffs and berries sorted by depth together: a berry round the back stays hidden.
const BUSH_PUFFS = [[-7, 0, 5.5, 0], [7, 0, 5, 0], [0, 0.07, 6.5, 0], [0, -0.1, 5.5, 0], [-3.5, 0, 5, 1], [4, -0.04, 4.5, 1], [0, 0, 4.5, 2]];   // [screen-x px, depth (tiles), r px, tier]
function drawBerryBush(t, x, y, sx, cy){
  const p = Math.min(1, t.res / 125), seed = x * 7 + y * 13, S = Math.SQRT1_2;
  const scr = (dx, dy, dz) => [sx + (dx - dz) * HALF_TW, cy + (dx + dz) * HALF_TH - dy * TREE_HPX, dx + dz];
  const puffs = BUSH_PUFFS.slice(0, p <= 0.33 ? 4 : p <= 0.66 ? 6 : 7).map(([px, depth, rPx, tier]) => { const r = rPx / TREE_PX;
    return { dx: px / TREE_PX * S + depth * S, dz: -px / TREE_PX * S + depth * S, dy: r * 0.8 + tier * 0.085, r }; });
  const items = puffs.map(q => ({ q, s: scr(q.dx, q.dy, q.dz), rr: q.r * TREE_PX }));
  for (let i = 0, n = Math.round(12 * p); i < n; i++) { const q = puffs[(seed + i * 5) % puffs.length], a = (seed + i) * 2.39996, up = 0.15 + 0.5 * (((seed + i * 3) % 4) / 4), h = Math.sqrt(1 - up * up);
    items.push({ berry: true, s: scr(q.dx + Math.cos(a) * h * q.r, q.dy + up * q.r, q.dz + Math.sin(a) * h * q.r), rr: 2.6 }); }
  items.sort((a, b) => a.s[2] - b.s[2]);
  X.fillStyle = SHADOW_FILL; X.beginPath(); X.ellipse(sx, cy + 1.5, 13, 4, 0, 0, Math.PI * 2); X.fill();   // on the ground, not floating
  X.strokeStyle = '#000'; X.lineWidth = 2.6; X.beginPath(); for (const it of items) if (!it.berry) { X.moveTo(it.s[0] + it.rr, it.s[1]); X.arc(it.s[0], it.s[1], it.rr, 0, Math.PI * 2); } X.stroke();   // one outline round the leaves
  // the leaves one lit mass (as the trees); a berry over them unless a nearer leaf puff covers it (round the back)
  const leafs = items.filter(it => !it.berry);
  litMass(leafs.map(it => ({ px: it.s[0], py: it.s[1], r: it.rr })), '#3c8a25', '#2a631b', 2.5, 3);
  for (const it of items) { if (!it.berry) continue; const [px, py, d] = it.s, r = it.rr;
    if (leafs.some(l => l.s[2] > d && Math.hypot(l.s[0] - px, l.s[1] - py) < l.rr - r * 0.5)) continue;
    X.fillStyle = '#cc3344'; X.beginPath(); X.arc(px, py, r, 0, Math.PI * 2); X.fill(); X.strokeStyle = '#000'; X.lineWidth = 0.8; X.stroke();
    X.fillStyle = '#ff99a8'; X.beginPath(); X.arc(px - r * 0.3, py - r * 0.3, r * 0.33, 0, Math.PI * 2); X.fill(); }   // (a glint)
}
// Resources with height (ore boulders, bushes) on a visible tile sort with the units (render.js 'res' records: a
// villager behind a bush is behind it); fogged, nothing walks there — they stay in the ground pass, under its fog
const isSortedRes = t => t === TERRAIN.GOLD || t === TERRAIN.STONE || t === TERRAIN.BERRIES;
function drawTileResourceAt(x, y){
  const p = mapToScreen(x, y), sx = Math.round(p.sx), sy = Math.round(p.sy);
  if (!isOffscreen(sx, sy, TW * 2)) drawTileResource(seenTile(x, y), x, y, sx, sy + HALF_TH);
}
function drawTileResource(t, x, y, sx, cy){
  if(t.t===TERRAIN.GOLD||t.t===TERRAIN.STONE){ drawOreTile(t, x, y, sx, cy); return; }
  if(t.t===TERRAIN.BERRIES) drawBerryBush(t, x, y, sx, cy);
}

// The ground as one image: a MAP×MAP canvas, a pixel per tile in its base colour, drawn through the iso grid's affine
// map (tile (x,y)'s top corner = origin + x·(HALF_TW, HALF_TH) + y·(−HALF_TW, HALF_TH)) lands every pixel as its
// tile's diamond — one drawImage for what was a path fill per tile. The fog overlay is a second such image, laid over
// the fogged tiles' ore and bushes, and the units shown there.
// The ground's picture, both views: GROUND_PX pixels a tile, painted once and mended where a tile changes (a tree
// felled, a farm laid, a building raised or razed). As the old game's: grass with a grain and a slow mottle, bare
// earth showing through in patches and worn in round the buildings, each running into the next along a speckled,
// ragged edge. Viewer-only: hashed noise, never the sim's.
// GROUND_PX: the picture's pixels a tile — the grain's size (fewer: bigger, blockier pixels). ?groundpx=N in the address
// tries another.
const GROUND_STYLE = (typeof location !== 'undefined' && new URLSearchParams(location.search).get('ground')) || 'toon';   // MOCK: the cartoon ground by default (?ground=grain: the painted, grainy one)
const GROUND_PX = (typeof location !== 'undefined' && Math.round(+new URLSearchParams(location.search).get('groundpx'))) || (GROUND_STYLE === 'grain' ? 20 : 32), GROUND_WEAR = 3;   // (the cartoon ground: finer, its edges smooth)
// The ground worn bare round buildings and deposits, GROUND_WEAR tiles out (false: grass up to their walls — under a Town
// Center, a deposit or a farm the ground is still its own, and paths still wear).
const GROUND_WEAR_ON = true;
// MOCK (the default; ?ground=grain for the old): the cartoon ground of the concept art — flat greens, clean-edged dirt with a darker rim, no grain
const GROUND_TOON = GROUND_STYLE === 'toon';
const TOON_GRASS = [98, 168, 58], TOON_GRASS2 = [93, 162, 55], TOON_DIRT = [196, 160, 104], TOON_DIRT2 = [190, 154, 100], TOON_DIRT_IN = [178, 142, 90], TOON_RIM = [138, 104, 62];
// The coast (the map an island: past its edge is sea — and any water tile): grass, a rim, sand, wet sand, a foam line,
// shallows; each [tone, its checker shade]. The sea past the map (pov3d buildSea, the 2D's drawSeaBeyond) takes the
// same water tones, so the two meet seamlessly.
const TOON_SAND = [[226, 200, 146], [220, 194, 141]], TOON_SAND_IN = [206, 178, 124], TOON_WET = [178, 156, 112], TOON_FOAM = [236, 246, 248],
  TOON_SHALLOW = [[118, 200, 214], [112, 194, 209]], TOON_SEA = [[70, 156, 210], [66, 150, 204]], TOON_DEEP = [[46, 112, 172], [43, 107, 166]];
// (the waterline sits SHORE_IN tiles inside a coast's edge, wandering ±SHORE_JIT: past the map's edge it's always water)
const SHORE_IN = 0.45, SHORE_JIT = 0.36, SHORE_R = 2;
// A grass or dirt pixel: its tile's shade of the checkerboard (as the old per-tile ground).
function _toonGrass(px, py){
  return ((Math.floor(px / GROUND_PX) + Math.floor(py / GROUND_PX)) & 1) ? TOON_GRASS2 : TOON_GRASS;   // (a checkerboard: every other tile a shade deeper)
}
function _toonDirt(px, py){
  return ((Math.floor(px / GROUND_PX) + Math.floor(py / GROUND_PX)) & 1) ? TOON_DIRT2 : TOON_DIRT;   // (the checkerboard, as the grass's)
}
let _gart = null;
const _gHash = (x, y, s) => { let h = (x * 374761393 + y * 668265263 + s * 2246822519) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const _gBase = new Map();   // a kind's colour: its palette's mean
function _gKind(t){ let c = _gBase.get(t); if (!c) { const cols = TCOL[t] || TCOL[0]; c = [0, 0, 0];
  for (const h of cols) for (let k = 0; k < 3; k++) c[k] += parseInt(h.slice(1 + 2 * k, 3 + 2 * k), 16) / cols.length; _gBase.set(t, c); } return c; }
const GROUND_DIRT = [172, 143, 92], GROUND_THIN = [160, 142, 82], GROUND_STRAW = [144, 142, 70], GROUND_DRY = [108, 142, 54], GROUND_SOIL = [122, 90, 56], GROUND_SPENT = [125, 106, 82];
// One noise layer over a block of pixels, laid out ahead: its value at pixel (px, py): smooth value noise at (wx·k, wy·k) — or wx / k: div —
// seeded s, but with each column's cell and blend, each row's, and each lattice corner's hash
// worked out once for the block — not again at every pixel.
function _gLayer(k, div, s, px0, px1, py0, py1, G){
  const at = p => { const w = (p + 0.5) / G; return div ? w / k : w * k; };
  const nx = px1 - px0, ny = py1 - py0, xc = new Int32Array(nx), xu = new Float64Array(nx), yc = new Int32Array(ny), yv = new Float64Array(ny);
  for (let i = 0; i < nx; i++) { const x = at(px0 + i), x0 = Math.floor(x), f = x - x0; xc[i] = x0; xu[i] = f * f * (3 - 2 * f); }
  for (let i = 0; i < ny; i++) { const y = at(py0 + i), y0 = Math.floor(y), f = y - y0; yc[i] = y0; yv[i] = f * f * (3 - 2 * f); }
  const lx = xc[0], ly = yc[0], w = xc[nx - 1] - lx + 2, h = yc[ny - 1] - ly + 2, T = new Float64Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) T[y * w + x] = _gHash(lx + x, ly + y, s);
  for (let i = 0; i < nx; i++) xc[i] -= lx; for (let i = 0; i < ny; i++) yc[i] = (yc[i] - ly) * w;
  return (i, j) => { const o = yc[j] + xc[i], a = T[o], b = T[o + 1], c = T[o + w], d = T[o + w + 1], u = xu[i], v = yv[j];
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; };
}
function _gPaint(A, tx0, ty0, tx1, ty1){   // repaint the tiles tx0..tx1 × ty0..ty1
  const G = GROUND_PX, D = A.d.data, OX = A.ox || 0, OY = A.oy || 0, NW = A.nw || MAP * G, K = A.kind,   // (OX/OY/NW: the pixel corner and row width D holds — a worker's block)
    W = GROUND_WEAR, R = Math.ceil(W), ORE = 1.5, FIELD = 0.8, src = [];   // (ORE: how far round a deposit the ground is bare; FIELD: round a farm, the earth its workers tread)
  const px0 = tx0 * G, px1 = (tx1 + 1) * G, py0 = ty0 * G, py1 = (ty1 + 1) * G, L = (k, div, s) => _gLayer(k, div, s, px0, px1, py0, py1, G);
  const kAt = (x, y) => { const ax = Math.floor(x), ay = Math.floor(y); return K[(ay < 0 ? 0 : ay > MAP - 1 ? MAP - 1 : ay) * MAP + (ax < 0 ? 0 : ax > MAP - 1 ? MAP - 1 : ax)]; };   // (the code of the tile at a point, clamped to the map)
  const J3 = L(1.3, false, 3), J4 = L(1.3, false, 4), P1 = L(6.5, true, 1), P2 = L(2.3, true, 2), P6 = L(1.4, false, 6), E13 = L(2.6, false, 13), G9 = L(3.1, false, 9), G10 = L(4, true, 10);
  const L11 = GROUND_WEAR_ON ? L(2.1, true, 11) : null, L12 = GROUND_WEAR_ON ? L(1.3, false, 12) : null;
  const C14 = L(1.6, true, 14), C15 = L(1.9, false, 15), wsrc = [];   // (the coast's wander; the water tiles near a tile)
  const PAL = [0, 1, 2, 3, 4, 5, 6, 7].map(_gKind), FOREST = TERRAIN.FOREST, BERRIES = TERRAIN.BERRIES, FARM = TERRAIN.FARM, GOLD = TERRAIN.GOLD, STONE = TERRAIN.STONE, GRASS = TERRAIN.GRASS;
  // tile by tile: what wears the ground near it — the built tiles and deposits within reach — is gathered once a tile,
  // not looked for again at each of its pixels
  for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) {
  src.length = 0; wsrc.length = 0;
  // the coast: near the map's edge (past it, sea) or near a water tile
  const nearEdge = tx < SHORE_R || ty < SHORE_R || tx >= MAP - SHORE_R || ty >= MAP - SHORE_R;
  for (let y = ty - SHORE_R; y <= ty + SHORE_R; y++) for (let x = tx - SHORE_R; x <= tx + SHORE_R; x++) {
    if (x >= 0 && y >= 0 && x < MAP && y < MAP && (K[y * MAP + x] & 7) === TERRAIN.WATER) wsrc.push(x, y); }
  const coast = nearEdge || wsrc.length > 0;
  if (GROUND_WEAR_ON) for (let y = ty - R; y <= ty + R; y++) for (let x = tx - R; x <= tx + R; x++) { if (x < 0 || y < 0 || x >= MAP || y >= MAP) continue;
    const k = K[y * MAP + x], ore = (k & 7) === GOLD || (k & 7) === STONE, w = k & 8 ? W : k & 64 ? FIELD : ore ? ORE : 0; if (w) src.push(x, y, w); }
  for (let py = ty * G; py < (ty + 1) * G; py++) { const j = py - py0, wy = (py + 0.5) / G;
  for (let px = tx * G; px < (tx + 1) * G; px++) { const i = px - px0;
    // (where it stands, in tiles — pushed about, so the edge between two kinds wanders off the grid)
    const wx = (px + 0.5) / G, h = _gHash(px, py, 5);
    const hj = GROUND_TOON ? 0 : 0.14, jx = wx + (J3(i, j) - 0.5) * 0.5 + (h - 0.5) * hj, jy = wy + (J4(i, j) - 0.5) * 0.5 + (_gHash(px, py, 8) - 0.5) * hj;
    // (under a tree or a bush, grass: its own shadow does the darkening — no dark floor as well)
    let k0 = kAt(jx, jy);
    // a field: tidy — its edge barely wandering (a ploughed rectangle, its corners softened), rimmed as the worn earth is
    const fx = wx + (J3(i, j) - 0.5) * 0.1, fy = wy + (J4(i, j) - 0.5) * 0.1, kf = kAt(fx, fy), farmRim = 0.09;
    if ((k0 | kf) & 64) k0 = kf;
    const onRim = (k0 & 64) && !((kAt(fx + farmRim, fy) & kAt(fx - farmRim, fy) & kAt(fx, fy + farmRim) & kAt(fx, fy - farmRim)) & 64);
    let t = k0 & 7; if (t === FOREST || t === BERRIES) t = GRASS;
    if (t === FARM) t = GRASS;   // (a farm marks one tile of its four: the field is told by what stands on it)
    let c = PAL[t];
    // a farm's tilled earth (its own art lays the furrows and crop on it); bare under the Town Center, trodden by all
    // who cross it, and under a deposit
    if (k0 & 64) c = onRim ? (GROUND_TOON ? TOON_DIRT_IN : GROUND_DIRT) : k0 & 32 ? GROUND_SPENT : GROUND_SOIL;   // (its edge a step of trodden earth into the worn margin round it)
    else if (k0 & 16 || t === GOLD || t === STONE) c = GROUND_TOON ? TOON_DIRT : GROUND_DIRT;
    else if (t === GRASS) {
      // bare earth: in patches of its own, and worn in round what is built (nearest built tile's edge)
      let wear = 0;
      for (let q = 0; q < src.length; q += 3) { const x = src[q], y = src[q + 1], w = src[q + 2];
        const dx = Math.max(x - wx, 0, wx - x - 1), dy = Math.max(y - wy, 0, wy - y - 1), d = Math.sqrt(dx * dx + dy * dy); if (d < w) wear = Math.max(wear, 1 - d / w); }
      const patch = P1(i, j) * 0.6 + P2(i, j) * 0.3 + P6(i, j) * 0.1;
      // (grass gives way to earth by degrees, a tone at a time — lush, drying, straw, thin, bare — each band speckled into
      // the next: a worn edge, in pixels, not a line and not a blur)
      // (round a building: bare for a tile or so out — its edge wandering in and out as a patch's own, not a frame round it)
      const lobe = wear > 0 ? (L11(i, j) - 0.5) * 1.1 + (L12(i, j) - 0.5) * 0.4 : 0;
      const m = Math.max((patch - 0.56) * 8, wear > 0 ? (wear - 0.3 + lobe * 0.6) * 1.9 : -9) +   // (as gentle a fall-off as a patch's own: bare for a tile out, thinning over the next)
        (GROUND_TOON ? 0 : (h - 0.5) * 0.3) + (E13(i, j) - 0.5) * 0.3;
      if (GROUND_TOON) c = m > 0.5 ? (m < 0.62 ? TOON_DIRT_IN : _toonDirt(px, py)) : m > 0.4 ? TOON_RIM : _toonGrass(px, py);   // (dirt inside a darker rim, a shade at its edge; grass in two tones)
      else c = m > 0.62 ? GROUND_DIRT : m > 0.44 ? GROUND_THIN : m > 0.27 ? GROUND_STRAW : m > 0.1 ? GROUND_DRY : c;
    }
    // the coast, as a patch's edge is drawn: a wandering line cut into bands — grass, a rim, sand, wet sand, foam, then
    // shallows (flat, as the sea beyond: no mottle on the water) — the waterline SHORE_IN inside the edge of the water
    let flat = false;
    if (coast) {
      let d = nearEdge ? Math.min(wx, wy, MAP - wx, MAP - wy) : 9;   // (past the map's edge: negative, tiles out)
      for (let q = 0; q < wsrc.length; q += 2) { const x = wsrc[q], y = wsrc[q + 1];
        const dx = Math.max(x - wx, 0, wx - x - 1), dy = Math.max(y - wy, 0, wy - y - 1), dd = Math.sqrt(dx * dx + dy * dy); if (dd < d) d = dd; }
      const dj = d - SHORE_IN + ((C14(i, j) - 0.5) * 0.75 + (C15(i, j) - 0.5) * 0.25) * SHORE_JIT * 2, odd = ((Math.floor(px / G) + Math.floor(py / G)) & 1);
      // the water: shallows, sea, deep by how far past the map's edge (sd) — the band edges wandering with the coast's own
      if (dj < 0) { const sd = -d, wn = C14(i, j) * 0.75 + C15(i, j) * 0.25;
        c = (sd < SEA_SHALLOW[0] + (wn - 0.5) * SEA_SHALLOW[1] ? TOON_SHALLOW : sd < SEA_OPEN[0] + (wn - 0.5) * SEA_OPEN[1] ? TOON_SEA : TOON_DEEP)[odd]; flat = true; }
      else if (dj < 0.07) { c = TOON_FOAM; flat = true; }
      else if (dj < 0.17) c = TOON_WET;
      else if (dj < 0.58) c = TOON_SAND[odd];
      else if (dj < 0.66) c = TOON_SAND_IN;
      else if (dj < 0.73) c = GROUND_TOON ? TOON_RIM : GROUND_DIRT;
    }
    // the grain, a blade-scale mottle, and a slow drift from lush to dry
    const lum = flat ? 1 : (GROUND_TOON ? 1 + (G10(i, j) - 0.5) * 0.1 : 1 + (h - 0.5) * 0.17 + (G9(i, j) - 0.5) * 0.16 * (0.4 + 0.6) + (G10(i, j) - 0.5) * 0.14), o = ((py - OY) * NW + px - OX) * 4;
    D[o] = c[0] * lum; D[o + 1] = c[1] * lum; D[o + 2] = c[2] * lum; D[o + 3] = 255;   // (the array clamps to 255 itself)
  } } }
}
// A tile's code: its kind, + 8 with a building on it that the viewer has seen (+ 16 too: a Town Center), + 64 a farm (+ 32: worked out) (kept under the shroud, as the fog's own
// memory; walls, gates and farms wear nothing).
function _gCode(x, y, old){
  const t = map[y][x], f = fog[y] ? fog[y][x] : 0; let b = old & 120;
  if (f === 2 || window.fogDisabled) { const e = t.occupied != null ? entitiesById.get(t.occupied) : null; b = e && e.type === 'building' && e.btype !== 'FARM' && !isWallBtype(e.btype) && !isGateBtype(e.btype) ? (e.btype === 'TC' ? 24 : 8) : e && e.btype === 'FARM' ? (e.exhausted ? 96 : 64) : 0; }
  return t.t | b;
}
// The first painting of the picture, off the page's thread, in square blocks shared out among workers — no pause at a
// match's start (a big map's picture is a second's work). Till a block comes back its tiles show their kind's plain
// colour. False where there are no workers (the picture is painted here, as before).
let _gWorkers = null, _gJob = 0;   // (_gJob: each painting's own number — a late block of an earlier one is dropped)
// GROUND_BLOCK: tiles a side a worker paints at a go; GROUND_NEAR: tiles from the camera that count as in view
const GROUND_BLOCK = 12, GROUND_NEAR = 20;   // (also the size of a block painted here, with no workers)
function _gPaintAway(A){
  if (typeof Worker === 'undefined' || typeof Blob === 'undefined' || MAP * GROUND_PX < 600) return false;
  if (!_gWorkers) { try {
    const consts = { TERRAIN, GROUND_DIRT, GROUND_THIN, GROUND_STRAW, GROUND_DRY, GROUND_SOIL, GROUND_SPENT, GROUND_WEAR, GROUND_WEAR_ON, GROUND_TOON, TOON_GRASS, TOON_GRASS2, TOON_DIRT, TOON_DIRT2, TOON_DIRT_IN, TOON_RIM,
      TOON_SAND, TOON_SAND_IN, TOON_WET, TOON_FOAM, TOON_SHALLOW, TOON_SEA, TOON_DEEP, SHORE_IN, SHORE_JIT, SHORE_R, SEA_SHALLOW, SEA_OPEN };
    const src = Object.entries(consts).map(([k, v]) => 'const ' + k + ' = ' + JSON.stringify(v) + ';').join('\n') + '\nlet MAP, GROUND_PX, _PAL, _K, _id; const _gKind = t => _PAL[t];\nconst _gHash = ' + _gHash + ';\n' + _gLayer + '\n' + _toonGrass + '\n' + _toonDirt + '\n' + _gPaint
      // (a job's map codes come once a worker; then its blocks, each painted into a buffer of its own and handed back)
      + '\nonmessage = e => { const m = e.data; if (m.K) { MAP = m.MAP; GROUND_PX = m.G; _PAL = m.PAL; _K = m.K; _id = m.id; return; } if (m.id !== _id) return;'
      + ' const G = GROUND_PX, nw = (m.tx1 - m.tx0 + 1) * G, A = { kind: _K, ox: m.tx0 * G, oy: m.ty0 * G, nw, d: { data: new Uint8ClampedArray(nw * (m.ty1 - m.ty0 + 1) * G * 4) } };'
      + ' _gPaint(A, m.tx0, m.ty0, m.tx1, m.ty1); postMessage({ id: m.id, tx0: m.tx0, ty0: m.ty0, tx1: m.tx1, ty1: m.ty1, near: m.near, mend: m.mend, buf: A.d.data.buffer }, [A.d.data.buffer]); };';
    const url = URL.createObjectURL(new Blob([src], { type: 'text/javascript' })), n = Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 2) - 1));
    _gWorkers = Array.from({ length: n }, () => new Worker(url));
  } catch (err) { _gWorkers = []; } }
  if (!_gWorkers.length) return false;
  // till then: each tile its kind's colour
  const G = GROUND_PX, M = ART_M, PAL = [0, 1, 2, 3, 4, 5, 6, 7].map(_gKind), n = _gWorkers.length, id = (A.id = ++_gJob);
  A.x.fillStyle = 'rgb(' + TOON_SEA[0] + ')'; A.x.fillRect(0, 0, A.c.width, A.c.height);   // (the sea ring, till painted)
  for (let y = 0; y < MAP; y++) for (let x = 0; x < MAP; x++) { const k = A.kind[y * MAP + x], t = k & 7, odd = (x + y) & 1;
    // (the cartoon ground: the checkerboard it will be — green, or tan where something is built or mined — so it only gains its patches)
    const c = GROUND_TOON ? (k & 64 ? GROUND_SOIL : k & 24 || t === TERRAIN.GOLD || t === TERRAIN.STONE ? (odd ? TOON_DIRT2 : TOON_DIRT) : odd ? TOON_GRASS2 : TOON_GRASS)
      : k & 64 ? GROUND_SOIL : k & 16 || t === TERRAIN.GOLD || t === TERRAIN.STONE ? GROUND_DIRT : PAL[t === TERRAIN.FOREST || t === TERRAIN.BERRIES || t === TERRAIN.FARM ? TERRAIN.GRASS : t];
    A.x.fillStyle = 'rgb(' + (c[0] | 0) + ',' + (c[1] | 0) + ',' + (c[2] | 0) + ')'; A.x.fillRect((x + M) * G, (y + M) * G, G, G); }
  // The order: ground the player has explored first (the rest is under the veil: nobody sees it painted), nearest the
  // camera first. The ones in view show at once; the 3D ground's texture (one upload of the whole picture a version)
  // takes those together, then the rest when all are in.
  const c = fromIso(camDX(), camDY()), B = GROUND_BLOCK, blocks = [];
  const seen = (x0, y0, x1, y1) => { if (window.fogDisabled) return true; for (let y = y0; y <= y1; y++) { const r = fog[y]; if (r) for (let x = x0; x <= x1; x++) if (r[x]) return true; } return false; };
  for (let y = -M; y < MAP + M; y += B) for (let x = -M; x < MAP + M; x += B) { const x1 = Math.min(MAP + M, x + B) - 1, y1 = Math.min(MAP + M, y + B) - 1;
    blocks.push({ x0: x, y0: y, x1, y1, seen: seen(x, y, x1, y1), d: Math.hypot((x + x1) / 2 - c.x, (y + y1) / 2 - c.y) }); }
  blocks.sort((a, b) => (b.seen - a.seen) || (a.d - b.d) || (a.y0 - b.y0) || (a.x0 - b.x0));
  for (const b of blocks) b.near = b.seen && b.d < GROUND_NEAR + B / 2;
  if (!blocks.some(b => b.near)) blocks[0].near = true;
  let near = blocks.filter(b => b.near).length;
  A.away = blocks.length;
  _gWorkers.forEach(w => { w.onmessage = e => { const m = e.data; if (_gart !== A || m.id !== A.id) return;   // (a new match since: dropped)
    const nw = (m.tx1 - m.tx0 + 1) * G, rows = (m.ty1 - m.ty0 + 1) * G;
    _gPut(A, (m.tx0 + M) * G, (m.ty0 + M) * G, nw, rows, new Uint8ClampedArray(m.buf), m.mend);   // (in the picture: past its sea ring)
    if (m.mend) { A.ver++;
      const q = A.pend.shift(); if (q) _gShown(A, ...q);   // (worker 0 mends in order: the oldest posted is this one)
      if (window.onGroundMended) window.onGroundMended(); return; }   // (the 3D ground takes it now, not at its next refresh)
    A.away--; if (m.near && --near === 0 || A.away === 0) { A.ver++; A.dirty = null; } }; });
  A.workers = true;
  const K = A.kind.slice();
  _gWorkers.forEach(w => w.postMessage({ id, MAP, G, PAL, K }));
  blocks.forEach((b, i) => _gWorkers[i % n].postMessage({ id, tx0: b.x0, ty0: b.y0, tx1: b.x1, ty1: b.y1, near: b.near }));
  return true;
}
// The picture, mended: { c: canvas, ver, dirty } — ver steps when it changed (the 3D ground's texture follows it); dirty:
// the pixel boxes mended since its reader last took them ([x, y, w, h]), or null when the whole picture is new.
// a mended box's codes, as now painted
function _gShown(A, x0, y0, x1, y1, K){ for (let y = y0; y <= y1; y++) A.shown.set(K.subarray(y * MAP + x0, y * MAP + x1 + 1), y * MAP + x0); }
// Is a farm's field in the ground's picture yet? (placed, its mend may still be in a worker: till then the field's own
// art lays its earth)
function groundShowsField(e){ const A = _gart; return !!(A && A.shown && A.shown[e.y * MAP + e.x] & 64); }
// Tiles tx0..tx1 × ty0..ty1 painted into a buffer of their own and put on the picture (no copy of the whole is kept: the
// canvas holds it — a medium map's picture is 44MB). mend: a change, for the 3D ground's next upload.
function _gBlock(A, tx0, ty0, tx1, ty1, mend){
  const G = GROUND_PX, nw = (tx1 - tx0 + 1) * G, rows = (ty1 - ty0 + 1) * G, B = { kind: A.kind, ox: tx0 * G, oy: ty0 * G, nw, d: { data: new Uint8ClampedArray(nw * rows * 4) } };
  _gPaint(B, tx0, ty0, tx1, ty1); _gPut(A, (tx0 + ART_M) * G, (ty0 + ART_M) * G, nw, rows, B.d.data, mend);
}
// A painted block onto the picture at pixel (px, py); a mend's kept, with its pixels, for the 3D ground's next upload
// (pov3d groundSubUpload) — past 32 it'll take the whole picture, so they're dropped then.
function _gPut(A, px, py, nw, rows, buf, mend){
  A.x.putImageData(new ImageData(buf, nw, rows), px, py);
  if (mend && A.dirty) { if (A.dirty.length >= 32) A.dirty = null; else A.dirty.push([px, py, nw, rows, buf]); }
}
// The ground's picture: the map and the sea round it, ART_M tiles a side (the map an island), GROUND_PX a tile — its pixel
// (0, 0) is tile (−ART_M, −ART_M). One picture for land, coast and sea, in both views: 2D lays it, 3D wears it.
const ART_M = 7;
function groundArt(){
  if (!_gart || _gart.n !== MAP || _gart.map !== map) { const G = GROUND_PX, M = ART_M, c = document.createElement('canvas'); c.width = c.height = (MAP + 2 * M) * G; const x = c.getContext('2d');
    _gart = { n: MAP, map, c, x, kind: new Uint16Array(MAP * MAP), ver: 0 };
    for (let y = 0; y < MAP; y++) for (let x2 = 0; x2 < MAP; x2++) _gart.kind[y * MAP + x2] = _gCode(x2, y, 0);
    _gart.shown = _gart.kind.slice(); _gart.pend = [];   // (shown: the codes as painted — a mend in a worker lands later)
    if (!_gPaintAway(_gart)) for (let y = -M; y < MAP + M; y += GROUND_BLOCK) for (let x2 = -M; x2 < MAP + M; x2 += GROUND_BLOCK)   // (no workers: here, a block at a time)
      _gBlock(_gart, x2, y, Math.min(MAP + M, x2 + GROUND_BLOCK) - 1, Math.min(MAP + M, y + GROUND_BLOCK) - 1, false);
    _gart.ver++; _gart.dirty = null; return _gart; }
  const A = _gart, K = A.kind, R0 = GROUND_WEAR_ON ? Math.ceil(GROUND_WEAR) + 1 : 1, ch = []; let x0, y0, x1, y1;
  if (A.away > 0) return A;   // (being painted in the workers: mended once it's all in — the tiles' codes wait till then)
  // (a change mends as far round as a building wears the ground)
  for (let y = 0; y < MAP; y++) for (let x = 0; x < MAP; x++) { const o = K[y * MAP + x], k = _gCode(x, y, o); if (k !== o) { K[y * MAP + x] = k; ch.push(x, y, R0); } }
  // (repainted in boxes, each round changes that lie together: a building is one box, a felled tree a small one —
  // never one box round two changes at opposite ends of the map)
  const boxes = [];
  for (let i = 0; i < ch.length; i += 3) { const x = ch[i], y = ch[i + 1], R = ch[i + 2]; let b = boxes.find(b => b[4] === R && x >= b[0] - R && x <= b[2] + R && y >= b[1] - R && y <= b[3] + R);
    if (!b) boxes.push(b = [x, y, x, y, R]); else { b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], y); } }
  // (in a worker when there are: a building's box is 30-90ms of painting on a phone. All to the one worker, in order, so
  // a later mend of a spot never lands under an earlier one; the codes go with them)
  const W0 = A.workers && boxes.length ? _gWorkers[0] : null;
  const snap = W0 ? K.slice() : K;
  if (W0) W0.postMessage({ id: A.id, MAP, G: GROUND_PX, PAL: [0, 1, 2, 3, 4, 5, 6, 7].map(_gKind), K: snap });
  for (const b of boxes) { const G = GROUND_PX, R = b[4]; x0 = Math.max(0, b[0] - R); y0 = Math.max(0, b[1] - R); x1 = Math.min(MAP - 1, b[2] + R); y1 = Math.min(MAP - 1, b[3] + R);
    if (W0) { W0.postMessage({ id: A.id, tx0: x0, ty0: y0, tx1: x1, ty1: y1, mend: true }); A.pend.push([x0, y0, x1, y1, snap]); continue; }
    _gBlock(A, x0, y0, x1, y1, true); _gShown(A, x0, y0, x1, y1, K); }
  if (boxes.length && !W0) A.ver++;
  return A;
}
// The sea past the map (the map an island): the ground's own picture paints it out to ART_M tiles (groundArt: shallows,
// sea, deep in bands whose edges wander with the coast); past that, the deep checker on out of sight. Wave lines roll in
// over it (2D: drawSeaWaves; 3D: pov3d's shaders, the same constants). Viewer-only.
const SEA_SHALLOW = [1.3, 1.2], SEA_OPEN = [4.6, 3.0];   // [band edge, its wander] in tiles past the map's edge (the open sea's edge stays inside ART_M)
// the waves rolling in: tiles a second shoreward, tiles apart, a line's width (of the gap); and how far out they're drawn
const SEA_WAVE_V = 0.22, SEA_WAVE_GAP = 1.7, SEA_WAVE_W = 0.05, SEA_WAVE_OUT = 12;
// The fog of war's veil — ONE image for the land and the sea round it, a pixel a tile: black till seen, shaded once out
// of sight (the land: fog; the sea: seaFog, core.js — lit by the same sight); { c, n: its side in tiles, m: its margin,
// ver }, null with the fog off. A hill's tiles are clear here (drawHillGround veils them, lifted). 2D lays it; 3D's ground
// reads it past the map's edge.
let _veil = null;
function fogVeil(){
  if (window.fogDisabled || typeof seaFog === 'undefined' || !seaFog || seaFog.n !== MAP) return null;
  const M = SEA_FOG_M, N = MAP + 2 * M;
  if (!_veil || _veil.n !== N) { const c = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d'); _veil = { n: N, m: M, c, x, d: x.createImageData(N, N), ver: 0 }; }
  const V = _veil, g = seaFog.g, D = V.d.data; let changed = false;
  for (let j = 0; j < N; j++) { const y = j - M, fr = fog[y];
    for (let i = 0; i < N; i++) { const x = i - M, k = (j * N + i) * 4; let a;
      if (x >= 0 && y >= 0 && x < MAP && y < MAP) { const f = fr ? fr[x] : 0; a = !f ? 255 : elevAny && hillTile(x, y) ? 0 : f === 1 ? 140 : 0; }
      else { const v = g[j * N + i]; a = v === 2 ? 0 : v ? 140 : 255; }
      if (D[k + 3] !== a) { D[k + 3] = a; changed = true; } } }
  if (changed) { V.x.putImageData(V.d, 0, 0); V.ver++; }
  return V;
}
let _seaDeep = null;
function drawSeaBeyond(o){
  if (!_seaDeep) { _seaDeep = document.createElement('canvas'); _seaDeep.width = _seaDeep.height = 2; const dx = _seaDeep.getContext('2d');
    for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) { dx.fillStyle = 'rgb(' + TOON_DEEP[(i + j) & 1] + ')'; dx.fillRect(i, j, 1, 1); } }
  X.save(); X.transform(HALF_TW, HALF_TH, -HALF_TW, HALF_TH, Math.round(o.sx), Math.round(o.sy)); X.imageSmoothingEnabled = false;
  X.fillStyle = X.createPattern(_seaDeep, 'repeat'); X.fillRect(-MAP * 4, -MAP * 4, MAP * 9, MAP * 9);   // (1 px a tile)
  X.restore();
}
// the waves as lines sliding shoreward, each a little wavy, a shade lighter
function drawSeaWaves(o){
  X.save(); X.transform(HALF_TW, HALF_TH, -HALF_TW, HALF_TH, Math.round(o.sx), Math.round(o.sy));
  const t = performance.now() / 1000, gap = SEA_WAVE_GAP, ph = (t * SEA_WAVE_V) % gap, wob = (a, b) => 0.18 * Math.sin(a * 0.55 + b) + 0.1 * Math.sin(a * 1.3 - b * 0.7);
  X.strokeStyle = 'rgba(' + TOON_FOAM + ',0.22)'; X.lineWidth = gap * SEA_WAVE_W; X.beginPath();
  for (let d = SEA_SHALLOW[0] + 0.9 - ph + gap; d < SEA_WAVE_OUT; d += gap) for (let side = 0; side < 4; side++) {
    let first = true;
    for (let a = side < 2 ? -d : 0; a <= (side < 2 ? MAP + d : MAP); a += 0.5) {   // (the top and bottom lines run on past the corners; the sides' stop at them)
      const r = d + wob(a, d * 2.1 + side), x = side < 2 ? a : side === 2 ? -r : MAP + r, y = side === 0 ? -r : side === 1 ? MAP + r : a;
      if (first) { X.moveTo(x, y); first = false; } else X.lineTo(x, y); } }
  X.stroke();
  X.restore();
}
// 2D: the veil over all (past it — past the sea's fog ring — nothing sees: black)
function drawFogVeil(o){
  const V = fogVeil(); if (!V) return;
  const M = V.m, F = MAP * 4;
  X.save(); X.transform(HALF_TW, HALF_TH, -HALF_TW, HALF_TH, Math.round(o.sx), Math.round(o.sy)); X.imageSmoothingEnabled = false;
  X.drawImage(V.c, -M, -M, V.n, V.n);
  X.fillStyle = '#000'; X.beginPath();
  X.rect(-F, -F, MAP + 2 * F, F - M); X.rect(-F, MAP + M, MAP + 2 * F, F - M); X.rect(-F, -M, F - M, MAP + 2 * M); X.rect(MAP + M, -M, F - M, MAP + 2 * M); X.fill();
  X.restore();
}
function drawGround(minX, maxX, minY, maxY){
  if (!map || map.length < MAP) return;   // (a match being set up: MAP already its size, its map not made yet)
  // (the map's corner on LEVEL ground: mapToScreen would lift the whole picture by the height of tile 0,0)
  const o = { sx: W / 2 - camDX(), sy: H / 2 + topH - camDY() }, M = ART_M;
  const seaInView = minX <= 0 || minY <= 0 || maxX >= MAP - 1 || maxY >= MAP - 1;   // (the view reaches past the map's edge: its sea is drawn)
  if (seaInView) drawSeaBeyond(o);   // (the deep sea out past the picture's ring)
  X.save(); X.transform(HALF_TW, HALF_TH, -HALF_TW, HALF_TH, Math.round(o.sx), Math.round(o.sy)); X.imageSmoothingEnabled = false;
  X.drawImage(groundArt().c, -M, -M, MAP + 2 * M, MAP + 2 * M); X.restore();   // (the picture: the map and its sea ring; crisp)
  if (seaInView) drawSeaWaves(o);
  // The trees' shadows: an oval under each (as the 3D's), all in ONE fill — a forest's don't pile up into black. Under
  // the veil: a shrouded wood's are dimmed with it. A felled tree's: under its stump, and along it as it goes down and lies.
  X.fillStyle = SHADOW_FILL; X.beginPath();
  const oval = (sx, cy, ax, ay) => { X.moveTo(sx + ax, cy); X.ellipse(sx, cy, ax, ay, 0, 0, Math.PI * 2); };
  for (let y = minY; y <= maxY; y++) for (let x = minX; x <= maxX; x++) { if (!fog[y] || !fog[y][x]) continue; const t = seenTile(x, y); if (!t || t.t !== TERRAIN.FOREST || t.res <= 0) continue;
    const p = mapToScreen(x, y), k = treeSize(x, y);
    if (t.res > 60) { const h1 = tileHash(x, y, 1), h2 = tileHash(x, y, 2), r = 0.54 * k * (0.9 + tileHash(x, y, 4) * 0.2) * Math.SQRT2;   // (its crown's reach; where its trunk stands: drawTreeEntity's nudge)
      oval(Math.round(p.sx) + Math.round((h1 - h2) * 0.2 * HALF_TW), Math.round(p.sy) + HALF_TH + Math.round((h1 + h2 - 1) * 0.2 * HALF_TH), r * HALF_TW, r * HALF_TH); continue; }
    const sx = Math.round(p.sx), cy = Math.round(p.sy) + HALF_TH, ft = treeFellTicks.get(x + ',' + y), u = ft === undefined ? 1 : Math.min(1, (tick - ft) / T30(40));
    oval(sx, cy, 0.14 * k * Math.SQRT2 * HALF_TW, 0.14 * k * Math.SQRT2 * HALF_TH);
    if (t.res > 20 || u < 1) for (const [a, along, across] of felledTreeShadow(k, u, 1.15)) oval(sx + a * Math.SQRT2 * HALF_TW, cy, along * Math.SQRT2 * HALF_TW, across * Math.SQRT2 * HALF_TH);   // (it falls toward screen right: along (1, −1) on the ground)
  }
  X.fill();
  // What stands in the shroud goes under its veil. With hills, in two layers — level ground and its veil first, then
  // the hills and theirs: a hill rises over the level ground behind it, so its tiles must go down after that veil
  // (laid before, the veil of a fogged flat tile behind darkened the lit slope in front of it).
  const shrouded = hill => {
    for (let y = minY; y <= maxY; y++) for (let x = minX; x <= maxX; x++) if (fog[y] && fog[y][x] === 1 && (hill === null || hillTile(x, y) === hill) && isSortedRes(seenTile(x, y).t)) drawTileResourceAt(x, y);
    if (typeof drawFoggedUnits === 'function') drawFoggedUnits(minX, maxX, minY, maxY, hill);   // (js/render.js)
  };
  shrouded(elevAny ? false : null);
  drawFogVeil(o);
  if (elevAny) {
    // A fogged hill tile is painted in its dimmed colour outright (two see-through layers meeting along an edge leave
    // a hairline, light or dark). Only the few that hold something shown in the shroud — ore, bushes, a unit — are
    // painted lit, with their own veil over what stands there.
    const veiled = new Set();
    for (let y = minY; y <= maxY; y++) for (let x = minX; x <= maxX; x++) if (fog[y] && fog[y][x] === 1 && hillTile(x, y) && isSortedRes(seenTile(x, y).t)) veiled.add(y * MAP + x);
    if (typeof unitUnderFog === 'function') for (const e of entities) if (unitUnderFog(e)) { const ex = Math.round(e.x), ey = Math.round(e.y);
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) veiled.add((ey + j) * MAP + ex + i); }
    drawHillGround(minX, maxX, minY, maxY, null, veiled); shrouded(true); if (veiled.size) drawHillGround(minX, maxX, minY, maxY, veiled);
  }
}
// The ground with hills (js/core.js): each tile a quad between its four LIFTED corners, shaded by how it faces the
// light (upper left: a slope rising toward +x is lit, one falling away is in shade). Tiles of one colour go down as
// ONE path — a fill a colour, not a fill a tile — each a hair oversize, so no seam shows between colours (the flat
// image has no pixels under a hill). A fogged tile takes its colour dimmed as the veil would (×0.45), but for those in
// `lit`. veil: the shroud's veil instead, over just those tiles.
// Only the tiles with any height are drawn this way: level ground at 0 — most of the map — is the flat image's.
const _hillCols = new Map();
function hillTile(x, y){ const n = MAP + 1, i = y * n + x; return elev[i] > 1e-6 || elev[i + 1] > 1e-6 || elev[i + n] > 1e-6 || elev[i + n + 1] > 1e-6; }
function hillShade(x, y){
  const n = MAP + 1, i = y * n + x, a = elev[i], b = elev[i + 1], c = elev[i + n], d = elev[i + n + 1];
  const dx = (b + d - a - c) / 2, dy = (c + d - a - b) / 2;
  return Math.max(-6, Math.min(6, Math.round((dx - 0.25 * dy) * 9)));   // (−6 … 6: thirteen shades)
}
function drawHillGround(minX, maxX, minY, maxY, veil, lit){
  const n = MAP + 1, ox = W / 2 - camDX(), oy = H / 2 + topH - camDY(), groups = new Map(), e = 0.6, G = GROUND_PX, art = veil ? null : groundArt().c;
  const add = (key, q) => { let g = groups.get(key); if (!g) groups.set(key, g = []); g.push(...q); };
  if (art) X.imageSmoothingEnabled = false;
  for (let y = minY; y <= maxY; y++) { const fr = fog[y]; if (!fr) continue;
    for (let x = minX; x <= maxX; x++) { const f = fr[x]; if (!f || (veil && !veil.has(y * MAP + x)) || !hillTile(x, y)) continue;
      const i = y * n + x;
      const tx = (x - y) * HALF_TW + ox, ty = (x + y) * HALF_TH + oy - elev[i] * ELEV_PX, rx = (x + 1 - y) * HALF_TW + ox, ry = (x + 1 + y) * HALF_TH + oy - elev[i + 1] * ELEV_PX;
      const bx = (x - y) * HALF_TW + ox, by = (x + y + 2) * HALF_TH + oy - elev[i + n + 1] * ELEV_PX, lx = (x - y - 1) * HALF_TW + ox, ly = (x + y + 1) * HALF_TH + oy - elev[i + n] * ELEV_PX;
      const q = [tx, ty - e, rx + e, ry, bx, by + e, lx - e, ly];
      if (veil) { add('rgba(0,0,0,0.55)', q); continue; }
      // the tile's piece of the picture, laid on its lifted quad: as two triangles, each its own exact (affine) fit — a
      // hair over, so no seam shows — then the slope's shade over it, and the shroud's dimming
      const tri = (ax, ay, px, py, qx, qy, u0, v0, u1, v1, u2, v2) => { X.save(); X.beginPath(); const cx = (ax + px + qx) / 3, cy = (ay + py + qy) / 3, gr = (a, c) => a + (a - c) * 0.06;
        X.moveTo(gr(ax, cx), gr(ay, cy)); X.lineTo(gr(px, cx), gr(py, cy)); X.lineTo(gr(qx, cx), gr(qy, cy)); X.closePath(); X.clip();
        const du1 = u1 - u0, dv1 = v1 - v0, du2 = u2 - u0, dv2 = v2 - v0, det = du1 * dv2 - du2 * dv1;
        const a = ((px - ax) * dv2 - (qx - ax) * dv1) / det, c = ((qx - ax) * du1 - (px - ax) * du2) / det, b = ((py - ay) * dv2 - (qy - ay) * dv1) / det, d = ((qy - ay) * du1 - (py - ay) * du2) / det;
        X.transform(a, b, c, d, ax - a * u0 - c * v0, ay - b * u0 - d * v0); X.drawImage(art, (x + ART_M) * G, (y + ART_M) * G, G, G, 0, 0, 1, 1); X.restore(); };
      tri(tx, ty, rx, ry, bx, by, 0, 0, 1, 0, 1, 1); tri(tx, ty, bx, by, lx, ly, 0, 0, 1, 1, 0, 1);
      const sh = hillShade(x, y); if (sh) add(sh < 0 ? 'rgba(0,0,0,' + (-sh * 0.055).toFixed(3) + ')' : 'rgba(255,255,255,' + (sh * 0.035).toFixed(3) + ')', q);
      if (f === 1 && !lit.has(y * MAP + x)) add('rgba(0,0,0,0.55)', q);
    } }
  for (const [col, g] of groups) { X.fillStyle = col; X.beginPath();
    for (let k = 0; k < g.length; k += 8) { X.moveTo(g[k], g[k + 1]); X.lineTo(g[k + 2], g[k + 3]); X.lineTo(g[k + 4], g[k + 5]); X.lineTo(g[k + 6], g[k + 7]); X.closePath(); }
    X.fill(); }
}

function drawStump(sx, cy, s, darken = false) {
  X.fillStyle = '#000000';
  X.beginPath();
  X.moveTo(sx - 4.5 * s, cy + 2 * s);
  X.lineTo(sx + 4.5 * s, cy + 2 * s);
  X.lineTo(sx + 3.2 * s, cy - 8 * s);
  X.lineTo(sx - 3.2 * s, cy - 8 * s);
  X.closePath(); X.fill();
  
  X.fillStyle = darken ? darkenColor(TREE_BARK) : TREE_BARK;
  X.beginPath();
  X.moveTo(sx - 3.5 * s, cy + 2 * s);
  X.lineTo(sx + 3.5 * s, cy + 2 * s);
  X.lineTo(sx + 2.2 * s, cy - 8 * s);
  X.lineTo(sx - 2.2 * s, cy - 8 * s);
  X.closePath(); X.fill();
  
  X.fillStyle = darken ? darkenColor(TREE_CUT) : TREE_CUT;
  X.beginPath();
  X.ellipse(sx, cy - 8 * s, 2.2 * s, 1.0 * s, 0, 0, Math.PI * 2); X.fill();
  X.strokeStyle = '#000000'; X.lineWidth = 1; X.stroke();
}

// One lit mass of puffs ({px, py, r}): all of it lit, then the base colour over it shifted (dx, dy) away from the light,
// clipped to it — the light's side keeps a rim that follows the bumps, with no highlight inside on each puff
function litMass(puffs, lit, base, dx, dy){
  const path = (ox, oy) => { X.beginPath(); for (const q of puffs) { X.moveTo(q.px + ox + q.r, q.py + oy); X.arc(q.px + ox, q.py + oy, q.r, 0, Math.PI * 2); } };
  X.fillStyle = lit; path(0, 0); X.fill();
  X.save(); path(0, 0); X.clip(); X.fillStyle = base; path(dx, dy); X.fill(); X.restore();
}
// ---- The tree: pov3d's (initFeatures / refreshFeatures), projected ----
// A round trunk into a cloud of puffs, one of three crown shapes (the round one, a taller, a wide spreading one), at
// the 3D's proportions (trunk ×1.8, crown ×1.5 the old art), turned per tree, its green a shade lighter or darker.
// World units (tiles); the 2:1 view: ground (x, z) → screen by the iso axes, heights ×√3/2.
const TREE_PX = HALF_TW * Math.SQRT2, TREE_HPX = TREE_PX * Math.sqrt(3) / 2;
const TREE_ART_H = 24 / TREE_HPX, TREE_TRUNK_H = TREE_ART_H * 1.8, TREE_CROWN_K = 1.5, TREE_TRUNK_R = 2.2 / TREE_PX * 1.35;
const TREE_CROWNS = (() => { const cr = 12 / TREE_PX, sm = 9 / TREE_PX, H = TREE_ART_H, S = Math.SQRT1_2;   // [r, x, y, z] puffs about the art's trunk top
  const ring = (n, rad, y, r, rot = Math.PI / 4) => Array.from({ length: n }, (_, i) => { const a = rot + i * 2 * Math.PI / n; return [r, Math.cos(a) * rad, y, Math.sin(a) * rad]; });
  const caps = (y, d) => [-1, 1].map(s => [sm, s * S * d, y, -s * S * d]);                       // across the screen
  return [[[cr, 0, H, 0], ...ring(4, cr * 0.8, H - 0.04, sm), ...caps(30 / TREE_HPX, 5 / TREE_PX)],
    [[cr * 0.9, 0, H + 0.05, 0], ...ring(3, cr * 0.65, H - 0.02, sm * 0.95, 0.3), ...caps(H + 0.2, 3 / TREE_PX), [sm * 0.8, 0, H + 0.3, 0]],
    [[cr, 0, H - 0.02, 0], ...ring(5, cr, H - 0.06, sm, 0.2), [sm, 0, H + 0.13, 0]]]
    .map(c => c.map(([r, x, y, z]) => [r * TREE_CROWN_K, x * TREE_CROWN_K, (y - H) * TREE_CROWN_K + TREE_TRUNK_H, z * TREE_CROWN_K])); })();
// one tree's body at (sx, cy) (its trunk's foot): crown shape, turn (rad), shade (0 dark … 2 light), fogged; part:
// 'trunk' or 'crown' alone (they sort apart: a unit under the canopy is over the trunk, under the crown), else both
function drawFullTreeBody(sx, cy, crown, rot, shade, darken = false, part = null){
  const cr = Math.cos(rot), sr = Math.sin(rot), scr = (x, y, z) => { const x1 = x * cr + z * sr, z1 = -x * sr + z * cr; return [sx + (x1 - z1) * HALF_TW, cy + (x1 + z1) * HALF_TH - y * TREE_HPX, x1 + z1]; };
  const puffs = TREE_CROWNS[crown].map(([r, x, y, z]) => { const [px, py, d] = scr(x, y, z); return { px, py, d, r: r * TREE_PX }; }).sort((a, b) => a.d - b.d);
  // the green (the 3D's hue, its lightness by shade), the crown lit as ONE mass: its lit rim up and left (the light's
  // side) — the crown filled lit, then filled again in the base green shifted away from the light, inside its outline
  const L = 0.41 + shade * 0.05, g3 = f => 'hsl(113,54%,' + Math.round(L * 100 * f) + '%)';
  const [base, mid] = darken ? ['#10300a', '#184010'] : [g3(0.78), g3(1.12)];
  const tw = TREE_TRUNK_R * TREE_PX, th = TREE_TRUNK_H * TREE_HPX, bark = darken ? darkenColor(TREE_BARK) : TREE_BARK;
  const trunk = () => { X.moveTo(sx - tw, cy); X.lineTo(sx - tw * 0.9, cy - th); X.lineTo(sx + tw * 0.9, cy - th); X.lineTo(sx + tw, cy); X.ellipse(sx, cy, tw, tw * 0.5, 0, 0, Math.PI); X.closePath(); };
  // one outline round the whole tree (stroked under the fills), then the trunk, then the puffs far to near
  X.lineJoin = 'round'; X.strokeStyle = '#000'; X.lineWidth = 2.6;
  X.beginPath(); if (part !== 'crown') trunk(); if (part !== 'trunk') for (const q of puffs) { X.moveTo(q.px + q.r, q.py); X.arc(q.px, q.py, q.r, 0, Math.PI * 2); } X.stroke();
  if (part !== 'crown') { X.fillStyle = bark; X.beginPath(); trunk(); X.fill(); }
  if (part !== 'trunk') litMass(puffs, mid, base, 5, 6);
}

// Tree-body art cache: a forest is hundreds of trees, redrawn again into the behind-occluder clip mask, so each body
// renders ONCE into an offscreen canvas and is blitted — its size variety a stretch of the blit, sway/fall a rotate
// about its foot. Keyed by crown × turn (4 steps) × shade × darken × ceil(ZOOM*dpr): a few dozen, no eviction.
const _treeArtCache = new Map();
// A cached art canvas cropped to its painted pixels (a trunk or a crown alone leaves most of the frame empty, and a
// blit's cost is its area): { canvas, ax, ay (the anchor in logical px), wL, hL }
function cropArt(cv, scale, ax, ay){
  const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data, W = cv.width, H = cv.height;
  let x0 = W, y0 = H, x1 = -1, y1 = -1;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (d[(y * W + x) * 4 + 3]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 < 0) return { canvas: cv, ax, ay, wL: 0, hL: 0 };
  const out = document.createElement('canvas'); out.width = x1 - x0 + 1; out.height = y1 - y0 + 1;
  out.getContext('2d').drawImage(cv, -x0, -y0);
  return { canvas: out, ax: ax - x0 / scale, ay: ay - y0 / scale, wL: out.width / scale, hL: out.height / scale };
}
function _treeArt(crown, rotStep, shade, darken, scale, part = null){
  const key = (((((crown * 4 + rotStep) * 3 + shade) * 2 + (darken ? 1 : 0)) * 64 + scale) * 3) + (part === 'trunk' ? 1 : part === 'crown' ? 2 : 0);   // (a number: ~2000 lookups a frame)
  let a = _treeArtCache.get(key);
  if(a) return a;
  const halfW = 46, above = 104, below = 8; // the body's extent about its foot
  const wL = 2*halfW, hL = above + below;
  const cv = document.createElement('canvas');
  cv.width = Math.ceil(wL*scale); cv.height = Math.ceil(hL*scale);
  const cx = cv.getContext('2d', { willReadFrequently: true });   // (a CPU canvas: cropArt reads it back — a GPU one stalls ~1 ms a read)
  cx.scale(scale, scale);
  const sv = X; X = cx;
  try { drawFullTreeBody(halfW, above, crown, rotStep * Math.PI / 2, shade, darken, part); } finally { X = sv; }
  a = cropArt(cv, scale, halfW, above);
  _treeArtCache.set(key, a);
  return a;
}
// part: 'trunk' or 'crown' (render.js sorts them apart), else the whole tree
// A tree's own size (both views: the art's per-tree noise).
function treeSize(x, y){ return 1.05 * (0.8 + ((x * 17 + y * 23) % 5) * 0.08); }
// A felled tree's shadow, u of the way down (0 standing … 1 lying): ovals [how far along the fall from the stump, half
// length along it, half width across], in tiles. The fall is toward screen right — along (1, −1)/√2 on the ground — and
// the shade slides out with the crown, growing long as it nears the ground (as the 3D tree lies: pov3d's fallers).
function felledTreeShadow(k, u, reach = 0.73){   // (reach: where its crown comes to rest — the 2D's lies longer than the 3D's)
  const e = u * u, d = reach * k * e, cr = 0.54 * k + (0.34 * k - 0.54 * k) * e;
  return e < 0.05 ? [[0, cr, cr]] : [[d, cr, cr], [d / 2 - 0.1 * k, (d + 0.2 * k) / 2, 0.09 * k]];
}
function drawTreeEntity(x,y,part=null){
  let f = fog[y] && fog[y][x];
  if (f === 0) return; // unexplored (black)

  let p=mapToScreen(x,y);
  let sx=Math.round(p.sx), sy=Math.round(p.sy);
  let cy=sy+HALF_TH;
  let t=seenTile(x,y);   // (in the fog: as last seen)
  if(!t || t.res<=0) return;

  // 1. Each tree its own (pov3d's): size, crown shape, turn, proportions, shade, a nudge off the grid
  const h = n => tileHash(x, y, n), s = treeSize(x, y);
  const kw = s * (0.9 + h(4) * 0.2), kh = s * (0.9 + h(5) * 0.22), crown = Math.floor(h(7) * 3), rotStep = Math.floor(h(3) * 4), shade = Math.min(2, Math.floor(h(9) * 3));
  sx += Math.round(((h(1) - h(2)) * 0.2) * HALF_TW); cy += Math.round(((h(1) + h(2) - 1) * 0.2) * HALF_TH);
  
  // 2. Dynamic Wind Sway — frozen in shroud (static snapshot when out of sight)
  let totalSway = 0;
  if (f === 2) {
    let windPhase = animTick * 0.015 + x * 0.45 + y * 0.35;
    let sway = Math.sin(windPhase) * 0.035;
    let gust = Math.max(0, Math.sin(animTick * 0.004 - (x + y) * 0.07) - 0.4) * 0.16;
    totalSway = sway + gust;
    // an axe's blow (treeHits2D, render-units): a jolt away from the chopper, settling — the 3D trunk's own shake
    const hit = treeHits2D.get(x + ',' + y), ht = hit ? (artNow() - hit.at) / 1000 : 9;
    if (ht < 1.2) totalSway += hit.side * 0.09 * Math.exp(-ht * 3.2) * Math.sin(ht * 26);
  }

  // Initialize fell tick for falling tree animation — treeFellTicks
  // (js/core.js), not a field on the tile itself; see its comment.
  let fellKey = x + ',' + y;
  if(t.res <= 60 && !treeFellTicks.has(fellKey)){
    treeFellTicks.set(fellKey, f === 2 ? tick : tick - T30(40));   // (first met in the fog already cut: it lies there, it doesn't fall)
  }

  // Calculate fall progress and angle — frozen in shroud (static snapshot)
  let fallAngle = 0;
  let isFalling = false;
  let fellTick = treeFellTicks.get(fellKey);
  if(f === 2 && fellTick !== undefined && fellTick > 0){
    let dt = tick - fellTick;
    if(dt < T30(40)){
      isFalling = true;
      let progress = dt / T30(40);
      fallAngle = progress * (Math.PI / 2.15); // Fall sideways
    }
  }

  let darken = (f === 1);

  if(t.res > 60 || isFalling){
    // Stage 1: Standing or falling full tree — blit the cached body, sway/fall
    // as a rotate about (sx,cy). Cache at ceil(ZOOM*dpr) so it stays crisp.
    let art = _treeArt(crown, rotStep, shade, darken, Math.max(1, Math.ceil(ZOOM*dpr)), part); // dpr: match the main ctx scale (core.js) for crisp edges
    X.save();
    X.translate(sx, cy);
    X.rotate(totalSway + fallAngle);
    X.scale(kw, kh);
    X.drawImage(art.canvas, -art.ax, -art.ay, art.wL, art.hL);
    X.restore();
  } else if(part === 'crown'){
    return; // (a cut tree is all on the ground: its trunk part draws it)
  } else if(t.res > 20){
    // Stage 2: Standing stump AND fallen tree lying on the ground
    drawStump(sx, cy, s, darken);
    let art = _treeArt(crown, rotStep, shade, darken, Math.max(1, Math.ceil(ZOOM*dpr)));
    X.save();
    X.translate(sx, cy);
    X.rotate(Math.PI / 2.15);
    X.scale(kw * 0.85, kh * 0.85);   // (a little smaller lying, as the 3D: mostly on its own square)
    X.drawImage(art.canvas, -art.ax, -art.ay, art.wL, art.hL);
    X.restore();
  } else {
    // Stage 3: Standing stump only
    drawStump(sx, cy, s, darken);
  }
}

// ---- MODULAR ISOMETRIC RENDERING HELPERS ----

// Draws a wall slab from a pillar centre toward a neighbour's.
// sx,sy: start screen pos (pillar center base)
// dx,dy: screen offset to the far end, on level ground (a tile: ±32, ±16)
// wallH: height of the wall slab in pixels
// lift: on hills, px the ground at a level-ground offset from (sx, sy) stands above it (wallLift) — every base point
// sits on its own ground, so the slab's foot follows the slope and meets its posts' feet.
function mixHex(a, b){ const n = h => parseInt(h.slice(1), 16), x = n(a), y = n(b), c = s => ((x >> s & 255) + (y >> s & 255)) >> 1; return '#' + (c(16) << 16 | c(8) << 8 | c(0)).toString(16).padStart(6, '0'); }
function drawWallLink(sx, sy, dx, dy, wallH, darken=false, d1=5, d2=5, colorL=null, colorTop=null, thick=4, capNear=false, mat='wood', lift=null, mitre=null, flush=false, flushEnd=false, tile=null) {

  let L = Math.sqrt(dx * dx + dy * dy);
  if (L === 0) return;
  // (an end with no trim runs on into the next slab — a post-less piece of a straight run: 2px past the meeting
  // point, so each one's soft end lies under the other's solid line; butted, or barely lapped, they leave a hairline
  // in the fill and a skip in the outline)
  const t0 = d1 ? d1 / L : -2 / L, t1 = d2 ? 1 - d2 / L : 1 + 2 / L;
  // (the ground's one crease along the way is the tile edge, half way)
  // A MITRED end (mitre = [start, end], each 0 or ±1): the slab meets another at a right angle with no post between —
  // a corner the wall wraps round. Its edge on the inside of the turn stops where the other slab's begins, its outer
  // edge runs on to the outer corner: the other slab's half-thickness either way (+1: the near edge is the inner one).
  const m1 = mitre ? mitre[0] : 0, m2 = mitre ? mitre[1] : 0, mE = thick * Math.sqrt(5) / 2 / L;
  // (the slab's reach along edge s; fill: a hair more at a mitre, so the two slabs' fills lap)
  // flush: the slab's side face lies in one plane with its post's (a stone wall leaving its own post: one piece of
  // masonry) — the face is painted a little way back over the post's corner line, and has no line of its own there.
  // flushEnd: the same at the post it arrives at (drawn again over that post, clipped to the join: wallPiece).
  const tsOf = (s, fill, face) => { const a = m1 ? s * m1 * mE - (fill ? 0.75 / L : 0) : flush && face ? t0 - 1.2 / L : t0, b = m2 ? 1 - s * m2 * mE + (fill ? 0.75 / L : 0) : flushEnd && face ? t1 + 1.2 / L : t1; return lift && a < 0.5 && b > 0.5 ? [a, 0.5, b] : [a, b]; };
  const ts = tsOf(1, false, true), f0 = ts[0], f1 = ts[ts.length - 1];   // (the visible side face's)

  // Across the slab, half its thickness, on screen (toward the viewer): thick px along a tile edge for a slab along the
  // other; a diagonal one — straight across the screen, or straight down it — the same thickness on the ground.
  let isAlongIsoY = (dx > 0) !== (dy > 0);
  const wx = dx / 64 + dy / 32, wy = dy / 32 - dx / 64, wl = Math.hypot(wx, wy), nx = -wy / wl * thick, ny = wx / wl * thick;
  let px = nx - ny, py = (nx + ny) / 2;
  if (py < -1e-6 || (Math.abs(py) < 1e-6 && px < 0)) { px = -px; py = -py; }
  const edgeOn = Math.abs(py) < 1e-6, across = dy === 0;   // straight down the screen: no side shows; straight across it: its front does
  // The point t of the way along, on the near (+1) or far (-1) edge, h px up.
  const Q = (t, s, h) => { const ox = dx * t + s * px, oy = dy * t + s * py; return [sx + ox, sy + oy - h - (lift ? lift(ox, oy) : 0)]; };
  const to = (q, move) => move ? X.moveTo(q[0], q[1]) : X.lineTo(q[0], q[1]);
  // A band between two edge lines, there along the first and back along the second.
  const band = (s1, h1, s2, h2, face) => { const A = tsOf(s1, true, face), B = tsOf(s2, true, face); X.beginPath(); A.forEach((t, i) => to(Q(t, s1, h1), !i)); for (let i = B.length - 1; i >= 0; i--) to(Q(B[i], s2, h2)); X.closePath(); };
  // …and its outline: the two long edges, and an end only where the slab stops short (a trim of 0 runs on into the
  // next slab — a post-less piece of a straight run: no seam there).
  // (at a mitre: the side face's end is the corner's edge — drawn; the walkway's runs on round the corner — not)
  // (a flush face: its foot and its far end only — its top edge is the walkway's near edge, drawn with the walkway,
  // which stops at the post: drawn here too, from the face's start, it ran on past the post's corner)
  const rim = (s1, h1, s2, h2, face) => { const A = tsOf(s1, false, face), B = tsOf(s2, false, face), e = B.length - 1, fl = face && (flush || flushEnd); X.beginPath(); A.forEach((t, i) => to(Q(t, s1, h1), !i));
    if (fl) { if (!flushEnd && !(m2 ? !face : d2 === 0)) to(Q(B[e], s2, h2)); if (!flush && (m1 ? face : d1 !== 0)) { to(Q(A[0], s1, h1), true); to(Q(B[0], s2, h2)); } }
    // (the start edge drawn out, not closePath: with the far end open the two long edges are separate subpaths)
    else { to(Q(B[e], s2, h2), m2 ? !face : d2 === 0); for (let i = e - 1; i >= 0; i--) to(Q(B[i], s2, h2)); if (m1 ? face : d1 !== 0) to(Q(A[0], s1, h1)); }
    X.lineCap = 'round'; X.stroke(); X.lineCap = 'butt'; };
  const seg = (a, b) => { X.beginPath(); to(a, true); to(b); X.stroke(); };
  const at = u => f0 + (f1 - f0) * u;

  X.strokeStyle = '#000'; X.lineWidth = 1.3; X.lineJoin = 'round';

  // Default palette by material: palisade wood (Dark age WALL/GATE) or the
  // stone greys (Feudal SWALL/SGATE — the original Stone Wall palette).
  // 'stonef' = FORTIFIED stone (the Fortified Wall tech): the same masonry — its tell is a post on every piece
  // (wallPostless, render-buildings.js).
  let stone = mat === 'stone' || mat === 'stonef';
  let pal = stone
    ? { a: '#aca392', b: '#cfc8b6', top: '#b7ad97' }
    : { a: WOOD.R, b: WOOD.L, top: WOOD.top }; // shared timber palette (render-buildings.js)
  let fillL = colorL || (across ? mixHex(pal.a, pal.b) : isAlongIsoY ? pal.a : pal.b);
  let fillTop = colorTop || pal.top;
  if (darken) {
    fillL = darkenColor(fillL);
    fillTop = darkenColor(fillTop);
  }

  // 1. Visible side face
  X.fillStyle = fillL;
  if (!edgeOn) { band(1, 0, 1, wallH, true); X.fill(); rim(1, 0, 1, wallH, true); }

  // Palisade texture: vertical stake seams across the visible side face,
  // so the wooden wall reads as driven beams rather than a flat slab
  if (mat === 'wood' && !colorL && !edgeOn) {
    X.save();
    X.strokeStyle='rgba(0,0,0,0.28)';X.lineWidth=1;
    // (stakes of one width along a post-less run: the seams by the whole tile step, one at the meeting point too)
    const n = across ? 7 : 4;
    // (tile = [where on its tile's run the slab starts, how much of a tile it spans]: the seams fall at the same places
    // on every tile, so they keep one rhythm from piece to piece)
    if (tile) { for (let k = Math.ceil(tile[0] * n - 1e-6); k / n < tile[0] + tile[1] + 1e-6; k++) { const t = (k / n - tile[0]) / tile[1]; if (t > f0 + 1e-3 && t < f1 - 1e-3) seg(Q(t, 1, 0), Q(t, 1, wallH)); } }
    else for (let i = d1 ? 1 : 0; i < n; i++) { const t = d1 && d2 ? at(i / n) : i / n; if (t > f0 + 1e-3 && t < f1 - 1e-3) seg(Q(t, 1, 0), Q(t, 1, wallH)); }
    X.restore();
  }

  // Stone masonry texture: horizontal course lines with staggered vertical
  // joints (light strokes per the seam-weight convention — hard black is
  // reserved for silhouettes)
  if (stone && !colorL && !edgeOn) {
    X.save();
    X.strokeStyle='rgba(0,0,0,0.13)';X.lineWidth=1;
    let courses = 3;
    // Along a post-less run the bricks keep one length across the meeting points: the joints by the whole tile step
    // (a third of it apart, the middle course half a brick off — one of its joints ON the meeting point). The course
    // lines run the slab's whole length, lap included: the next slab's face is painted over this one's lap, lines and
    // all, so they neither double nor stop short.
    const run = !(d1 && d2), cs = ts;
    const joint = (u, h0, h1) => { const t = tile ? (u - tile[0]) / tile[1] : run ? u : at(u); if (t > f0 + 1e-3 && t < f1 - 1e-3) seg(Q(t, 1, h0), Q(t, 1, h1)); };
    // (by the tile, as the planks: thirds of it, the middle course half a brick off)
    const thirds = o => { const a = []; for (let k = Math.floor((tile[0] - o) * 3) ; (k / 3 + o) < tile[0] + tile[1] + 1e-6; k++) a.push(k / 3 + o); return a; };
    const odd = tile ? thirds(1/6) : run ? [1/6, 3/6, 5/6] : [0.2, 0.5, 0.8], even = tile ? thirds(0) : run ? (d1 ? [1/3, 2/3] : [0, 1/3, 2/3]) : [0.35, 0.65];
    for (let c = 1; c < courses; c++) {
      let hy = wallH * c / courses;
      X.beginPath(); cs.forEach((t, i) => to(Q(t, 1, hy), !i)); X.stroke();
      // staggered vertical joints on this course band
      for (let u of c % 2 ? odd : even) joint(u, hy, hy - wallH / courses);
    }
    // top course joints — offset from the middle course below
    for (let u of odd) joint(u, wallH, wallH - wallH / courses);
    X.restore();
  }

  // 2. Top walkway face
  X.fillStyle = fillTop;
  band(-1, wallH, 1, wallH); X.fill(); rim(-1, wallH, 1, wallH, false);

  // 3. End cap face — closes the cut end exposed when d1/d2 trims the
  // link back from its endpoint (e.g. the gate door not reaching its post).
  // (…and a section ending flush at a lower one, still going up — d2 a hair, wallPiece's FLUSH: its end stands open to
  // the viewer, in the shade of the face that looks that way)
  const flushEnd2 = d2 > 0 && d2 < 0.1 && !edgeOn;
  if (capNear || flushEnd2 || (edgeOn && d2 !== 0)) {
    X.fillStyle = (flushEnd2 || capNear) && !colorL ? (darken ? darkenColor(isAlongIsoY ? pal.b : pal.a) : isAlongIsoY ? pal.b : pal.a) : fillL;
    X.beginPath(); to(Q(t1, -1, 0), true); to(Q(t1, 1, 0)); to(Q(t1, 1, wallH)); to(Q(t1, -1, wallH));
    X.closePath(); X.fill(); X.stroke();
  }
}

const darkenCache = new Map();
function darkenColor(col) {
  if (!col) return col;
  let cached = darkenCache.get(col);
  if (cached) return cached;
  
  let result = col;
  if (col.startsWith('#')) {
    let hex = col.substring(1);
    let r, g, b;
    if (hex.length === 6) {
      r = parseInt(hex.substring(0, 2), 16);
      g = parseInt(hex.substring(2, 4), 16);
      b = parseInt(hex.substring(4, 6), 16);
      r = Math.floor(r * 0.45);
      g = Math.floor(g * 0.45);
      b = Math.floor(b * 0.45);
      result = `rgb(${r},${g},${b})`;
    } else if (hex.length === 3) {
      r = parseInt(hex[0] + hex[0], 16);
      g = parseInt(hex[1] + hex[1], 16);
      b = parseInt(hex[2] + hex[2], 16);
      r = Math.floor(r * 0.45);
      g = Math.floor(g * 0.45);
      b = Math.floor(b * 0.45);
      result = `rgb(${r},${g},${b})`;
    }
  } else if (col.startsWith('rgb')) {
    let parts = col.match(/\d+/g);
    if (parts && parts.length >= 3) {
      let r = Math.floor(parseInt(parts[0]) * 0.45);
      let g = Math.floor(parseInt(parts[1]) * 0.45);
      let b = Math.floor(parseInt(parts[2]) * 0.45);
      result = `rgb(${r},${g},${b})`;
    }
  }
  darkenCache.set(col, result);
  return result;
}
