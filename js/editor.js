// ---- SCENARIO EDITOR ----
// The whole in-browser scenario editor, loaded ONLY by editor.html (which sets
// window.__editorMode before any script). It reuses the real engine: the world
// is built with the same createUnit/createBuilding/restartGame the game uses,
// rendered by the same render() every frame via the same gameLoop(), and "Play"
// is literally clearing gamePaused so that loop starts stepping the sim. Nothing
// here runs in a normal game — index.html/classic.html never load this file.
//
// Output is the compact scenario spec that js/scenario.js loadScenario() already
// consumes (and simulate.sh / ?scenario= / the Load-Game button already accept),
// so a scene authored here drops straight into the Phase-1 pipeline.
(function(){
'use strict';

// Units offered in the palette (sheep_carcass is a dead-food node, not authored).
const EDITOR_UNITS = ['villager','militia','spearman','archer','scout','knight','ram','trebuchet','tradecart','sheep','bear','dragon'];
// Terrain paints. GRASS doubles as the terrain eraser.
const EDITOR_TERRAIN = ['GRASS','FOREST','GOLD','STONE','BERRIES','FARM','WATER'];
// All placeable buildings, in a sensible authoring order.
const EDITOR_BLDGS = ['TC','HOUSE','LCAMP','MCAMP','MILL','FARM','BARRACKS','MARKET','CASTLE','TOWER','PTOWER','WALL','GATE','SWALL','SGATE'];
const STANCES = ['aggressive','defensive','standground','passive'];
const MAP_SIZE_KEYS = ['small','medium','large','huge'];

// Reverse TERRAIN value -> name, for export.
const TERRAIN_NAME = {};
Object.keys(TERRAIN).forEach(k => { TERRAIN_NAME[TERRAIN[k]] = k; });

// Current tool + selectors.
let tool = { kind:'unit', key:'villager', team:0, stance:'aggressive' };
let editSeed = 1;
let controllers = ['human','human','human','human']; // per team, up to 4
let teamDiff = ['hard','hard','hard','hard'];         // per-team AI difficulty, kept when toggling human↔AI
let saveDetail = 'full';  // 'full' = lossless v3 snapshot (serializeGame); 'compact' = scenario spec
let running = false;      // true while the sim is unpaused (Play)
// Lossless snapshot (serializeGame, deep-cloned) captured at each edit→Play
// transition. Reset restores it — the world exactly as it was when you last
// pressed Play, INCLUDING any mid-game edits made while paused before that Play.
let playCheckpoint = null;
let painting = false;     // left-drag terrain paint
let panning = false, panLastX = 0, panLastY = 0;
let wallDragging = false; // left-drag wall run (reuses the game's wall-drag)
let minimapOn = true;     // (the game's own minimap, in its HUD place)

// Run fn with toasts suppressed. restartGame/startGame/loadScenario fire
// showMsg (e.g. "Difficulty: Medium") on every editor rebuild — noise here.
function silent(fn){
  let s = window.showMsg;
  window.showMsg = function(){};
  try { fn(); } finally { window.showMsg = s; }
}

// ---- world coord -> screen pixel (matches render()'s post-restore space).
// Inside render() a world point draws at (toIso().ix - camX + W/2) then the
// ZOOM transform scales it around (W/2, H/2+topH); that reduces to this. We
// draw the cursor AFTER render's X.restore(), i.e. in identity space, so we
// apply ZOOM + camera ourselves here.
function worldToScreen(wx, wy){
  let iso = toIso(wx, wy);
  return { x: (iso.ix - camX) * ZOOM + W/2,
           y: (iso.iy - camY) * ZOOM + (H/2 + topH) };
}

// ---------------------------------------------------------------- UI (DOM/CSS)
function injectStyle(){
  let css = `
    body.editor-ui #tutorial, body.editor-ui #see-map-btn, body.editor-ui #game-over-screen,
    body.editor-ui #chat-input-wrap, body.editor-ui #mp-status-panel,
    body.editor-ui #menu-btn { display: none !important; }
    body.editor-ui #game { cursor: crosshair; }
    /* The editor panel: left of the game's own interface (shifted clear of it on a wide screen; over it on a phone),
       collapsible to a tab. Game palette: wood and gold. */
    body.editor-ui { --edw: 300px; }
    @media (min-width: 760px) { body.editor-ui.ed-open #ui, body.editor-ui.ed-open #bottom { left: var(--edw) !important; width: calc(100% - var(--edw)) !important; } }
    #editor-panel { position: fixed; top: 0; left: 0; bottom: 0; width: var(--edw); max-width: 92vw; z-index: 500; display: flex; flex-direction: column;
      background: linear-gradient(180deg, #2c1b0e, #1c1108); color: #f3e6c8; font: 13px/1.35 Inter, system-ui, sans-serif;
      border-right: 3px double #bfa054; box-shadow: 4px 0 18px #0009; user-select: none; transition: transform .18s ease; }
    body.editor-ui:not(.ed-open) #editor-panel { transform: translateX(-100%); }
    #ed-handle { position: fixed; top: 50%; left: var(--edw); z-index: 501; width: 22px; height: 64px; margin-top: -32px; border: 0;
      border-radius: 0 9px 9px 0; background: #3a2614; color: #e8c04a; font-size: 13px; cursor: pointer; box-shadow: 3px 0 10px #0008; transition: left .18s ease; }
    body.editor-ui:not(.ed-open) #ed-handle { left: 0; }
    .ed-head { padding: 10px 12px 8px; border-bottom: 1px solid #5a3d22; display: flex; flex-direction: column; gap: 8px; }
    .ed-title { font: 700 14px Cinzel, Georgia, serif; color: #e8c04a; letter-spacing: .05em; display: flex; align-items: center; }
    .ed-title span { margin-left: auto; font: 600 11px Inter, sans-serif; color: #b8a27e; letter-spacing: 0; }
    .ed-line { display: flex; gap: 6px; }
    .ed-seg { display: flex; flex: 1; border: 1px solid #5a3d22; border-radius: 8px; overflow: hidden; }
    .ed-seg button { flex: 1; border: 0; background: #1a0f07; color: #b8a27e; font: 700 12.5px Inter, sans-serif; padding: 8px 4px; cursor: pointer; }
    .ed-seg button + button { border-left: 1px solid #5a3d22; }
    .ed-seg button.on { background: #e8c04a; color: #2a1a0e; }
    .ed-seg button.on.play { background: #3f8a2e; color: #fff; }
    .ed-b { border: 1px solid #5a3d22; background: #1a0f07; color: #f3e6c8; border-radius: 8px; font: 600 12px Inter, sans-serif; padding: 7px 9px; cursor: pointer; white-space: nowrap; }
    .ed-b:hover, .ed-seg button:hover:not(.on) { background: #3a2614; }
    .ed-tabs { display: flex; border-bottom: 1px solid #5a3d22; }
    .ed-tabs button { flex: 1; border: 0; background: none; color: #b8a27e; font: 600 12.5px Inter, sans-serif; padding: 10px 0; cursor: pointer; }
    .ed-tabs button.on { color: #e8c04a; box-shadow: inset 0 -2px #e8c04a; }
    .ed-body { flex: 1; overflow-y: auto; padding: 10px 12px 14px; }
    #editor-panel h3 { margin: 12px 0 7px; font: 700 10.5px Cinzel, Georgia, serif; letter-spacing: .12em; text-transform: uppercase; color: #e8c04a; }
    #editor-panel h3:first-child { margin-top: 0; }
    .ed-teams { display: flex; gap: 7px; }
    .ed-teams i { width: 30px; height: 30px; border-radius: 7px; cursor: pointer; display: block; box-shadow: inset 0 0 0 1px #0006; }
    .ed-teams i.on { outline: 2px solid #fff; outline-offset: 2px; }
    .ed-cats { display: grid; grid-template-columns: repeat(5, 1fr); gap: 4px; margin-top: 12px; }
    .ed-cats button { border: 1px solid #5a3d22; background: #1a0f07; color: #b8a27e; border-radius: 8px; padding: 6px 0 5px; cursor: pointer;
      display: flex; flex-direction: column; align-items: center; gap: 2px; font: 600 10px Inter, sans-serif; }
    .ed-cats button b { font-size: 17px; line-height: 20px; }
    .ed-cats button.on { border-color: #e8c04a; color: #f3e6c8; background: #3a2614; }
    .ed-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; }
    .ed-btn { border: 1px solid #5a3d22; background: #1a0f07; color: #b8a27e; border-radius: 8px; padding: 6px 2px 5px; cursor: pointer; min-height: 62px;
      display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 3px; font: 600 10.5px Inter, sans-serif; text-align: center; }
    .ed-btn .spr { width: 32px; height: 32px; display: block; pointer-events: none; }
    .ed-btn .em { font-size: 22px; line-height: 28px; }
    .ed-btn .sw { width: 34px; height: 24px; border-radius: 5px; box-shadow: inset 0 0 0 1px #0007; }
    .ed-btn.sel { border-color: #e8c04a; color: #f3e6c8; background: #3a2614; }
    .ed-row { display: flex; align-items: center; gap: 8px; margin: 6px 0; }
    .ed-row label { flex: 0 0 74px; color: #b8a27e; }
    .ed-row select, .ed-row input { flex: 1 1 auto; min-width: 0; background: #1a0f07; color: #f3e6c8; border: 1px solid #5a3d22; border-radius: 6px; padding: 5px 6px; font: 600 12px Inter, sans-serif; }
    .ed-res { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; margin: 6px 0; }
    .ed-res label { display: flex; align-items: center; gap: 5px; background: #1a0f07; border: 1px solid #5a3d22; border-radius: 6px; padding: 2px 6px; }
    .ed-res label span { width: 18px; height: 18px; flex: 0 0 18px; }
    .ed-res input { width: 100%; min-width: 0; background: none; border: 0; color: #f3e6c8; font: 600 12px Inter, sans-serif; padding: 4px 0; }
    .ed-techs { display: grid; grid-template-columns: 1fr 1fr; gap: 5px; }
    .ed-chip { border: 1px solid #5a3d22; background: #1a0f07; color: #b8a27e; border-radius: 7px; padding: 6px 6px; font: 600 11.5px Inter, sans-serif; cursor: pointer; text-align: left; }
    .ed-chip.sel { border-color: #6aa84f; color: #f3e6c8; background: #24401c; }
    .ed-sub { font: 600 10.5px Inter, sans-serif; color: #b8a27e; text-transform: uppercase; letter-spacing: .06em; margin: 10px 0 5px; }
    .ed-hint { color: #8a7a5a; font-size: 11px; margin-top: 14px; line-height: 1.5; }
  `;
  let s = document.createElement('style');
  s.textContent = css;
  document.head.appendChild(s);
}

function mkBtn(label, title, cls, onClick){
  let b = document.createElement('button');
  b.className = 'ed-btn' + (cls ? ' ' + cls : '');
  b.textContent = label;
  b.title = title || label;
  b.onclick = onClick;
  return b;
}

// Resolve a unit/building key to the best available sprite-sheet cell key,
// reusing the game's own iconKey() (age variants: TC→TC-dark, TOWER→WT-feudal,
// militia→militia at dark). Falls back through age variants, then null if the
// sheet has no cell for it (caller then shows the emoji).
function spriteKeyFor(key){
  let SC = window.SPRITE_CELLS || {};
  let k = (typeof iconKey === 'function') ? iconKey(key, 0) : key;
  if (SC[k]) return k;
  if (SC[key]) return key;
  let v = (typeof AGE_ICON_VARIANTS !== 'undefined') && AGE_ICON_VARIANTS[key];
  if (v) for (let a of [1, 2, 0]) if (v[a] && SC[v[a]]) return v[a];
  return null;
}

// A palette button that shows the in-game sprite icon (from sprites.png via the
// .icon-<cell> classes page-shell.js injects), or the emoji if no cell exists.
function mkIconBtn(key, emojiFallback, title, onClick){
  let b = document.createElement('button');
  b.className = 'ed-btn'; b.title = title;
  let sk = spriteKeyFor(key);
  if (sk) b.innerHTML = '<div class="spr sprite-icon icon-' + sk + '"></div>';
  else b.textContent = emojiFallback || '?';
  b.onclick = onClick;
  return b;
}

// Track the currently-selected palette button to move the .sel highlight.
let selBtn = null;
function selectToolBtn(btn){
  if (selBtn) selBtn.classList.remove('sel');
  selBtn = btn; if (btn) btn.classList.add('sel');
}
// Re-apply the .sel highlight to whatever button matches the current tool —
// used after a palette rebuild (map-size change / Reset / Clear) so the
// active tool stays visibly selected regardless of kind.
function selectByTool(){
  let root = byId('editor-panel'); if (!root) return;
  let want = tool.kind + ':' + (tool.key == null ? '' : tool.key);
  let btn = [...root.querySelectorAll('.ed-btn')].find(b => b.dataset.tool === want);
  selectToolBtn(btn || null);
}

// The panel: the Edit/Play switch, Reset, speed and the file actions above three tabs — Place (team, category, the
// things to place), Players (each team's controller, age, stock and techs), Map (size, seed).
let edTab = 'place';
const CATS = [['select', '↖', 'Select'], ['terrain', '🌲', 'Terrain'], ['unit', '⚔️', 'Units'], ['building', '🏰', 'Buildings'], ['erase', '🧹', 'Erase']];
const ANIMALS = new Set(['sheep', 'bear', 'dragon']);
let edCat = 'unit';
function el(tag, cls, txt){ const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }
function buildPalette(){
  const p = el('div'); p.id = 'editor-panel';
  // header: title, Edit/Play, Reset + speed, file
  const head = el('div', 'ed-head'); p.appendChild(head);
  const title = el('div', 'ed-title', 'Scenario Editor'); title.appendChild(el('span', null, (MAP_SIZE_KEYS.find(k => MAP_SIZES[k] === MAP) || '') + ' · seed ' + editSeed)); head.appendChild(title);
  const mode = el('div', 'ed-seg'); mode.id = 'ed-mode';
  const bEdit = el('button', running ? '' : 'on', '✎ Edit'), bPlay = el('button', running ? 'on play' : 'play', '▶ Play');
  bEdit.onclick = () => { if (running) togglePlay(); }; bPlay.onclick = () => { if (!running) togglePlay(); };
  mode.append(bEdit, bPlay);
  const l1 = el('div', 'ed-line'); l1.append(mode); head.appendChild(l1);
  const l2 = el('div', 'ed-line'), reset = el('button', 'ed-b', '↺ Reset'); reset.title = 'Back to the world as it was when you last pressed Play'; reset.onclick = resetToAuthored;
  const spd = el('div', 'ed-seg'); [1, 2, 4].forEach(v => { const b = el('button', GAME_SPEED === v ? 'on' : '', v + '×'); b.title = 'Simulation speed ' + v + '×'; b.onclick = () => { setGameSpeed(v); rebuildPalette(); }; spd.appendChild(b); });
  l2.append(reset, spd); head.appendChild(l2);
  const l3 = el('div', 'ed-line'), save = el('button', 'ed-b', '💾 Save'), det = el('button', 'ed-b', saveDetail === 'full' ? 'Full' : 'Compact');
  const load = el('button', 'ed-b', '📂 Open'), clr = el('button', 'ed-b', '🗑 Clear');
  load.onclick = loadScenarioFile; save.onclick = saveGame; clr.onclick = clearWorld;
  det.title = 'Save as: Full — a lossless game snapshot; Compact — a scenario spec (fresh entities)'; det.onclick = () => { saveDetail = saveDetail === 'full' ? 'compact' : 'full'; rebuildPalette(); };
  [load, save, det, clr].forEach(b => { b.style.flex = '1'; l3.appendChild(b); }); head.appendChild(l3);
  // tabs
  const tabs = el('div', 'ed-tabs'); [['place', 'Place'], ['players', 'Players'], ['map', 'Map']].forEach(([k, t]) => { const b = el('button', edTab === k ? 'on' : '', t); b.onclick = () => { edTab = k; rebuildPalette(); }; tabs.appendChild(b); });
  p.appendChild(tabs);
  const body = el('div', 'ed-body'); p.appendChild(body);
  const nTeams = Math.max(2, NUM_TEAMS);
  if (tool.team >= nTeams) { tool.team = 0; myTeam = 0; }   // (after loading a game with fewer teams)
  const teamChips = () => { const r = el('div', 'ed-teams'); for (let t = 0; t < nTeams; t++) { const i = el('i', t === tool.team ? 'on' : ''); i.style.background = teamColor(t); i.title = 'Player ' + (t + 1);
    i.onclick = () => { tool.team = t; myTeam = t; rebuildPalette(); }; r.appendChild(i); } return r; };
  if (edTab === 'place') buildPlaceTab(body, teamChips);
  else if (edTab === 'players') buildPlayersTab(body, teamChips);
  else buildMapTab(body);
  document.body.appendChild(p);
  if (!byId('ed-handle')) { const h = el('button', null, '◀'); h.id = 'ed-handle'; h.title = 'Show / hide the editor'; h.onclick = () => setPanelOpen(!document.body.classList.contains('ed-open')); document.body.appendChild(h); }
  byId('ed-handle').textContent = document.body.classList.contains('ed-open') ? '◀' : '▶';
  selectByTool();
}
function setPanelOpen(on){ document.body.classList.toggle('ed-open', on); const h = byId('ed-handle'); if (h) h.textContent = on ? '◀' : '▶'; if (typeof onResize === 'function') onResize(); }
function itemBtn(kind, key, label, visual){
  const b = el('button', 'ed-btn'); b.dataset.tool = kind + ':' + (key == null ? '' : key); b.title = label;
  if (visual) b.appendChild(visual); b.appendChild(el('span', null, label));
  b.onclick = () => { setTool(kind, key); selectToolBtn(b); }; return b;
}
function iconOf(key, emoji){ const sk = spriteKeyFor(key); if (sk) { const d = el('div', 'spr sprite-icon icon-' + sk); return d; } return el('span', 'em', emoji || '?'); }
function buildPlaceTab(body, teamChips){
  body.appendChild(el('h3', null, 'Place for')); body.appendChild(teamChips());
  const cats = el('div', 'ed-cats'); const cur = tool.kind === 'select' ? 'select' : tool.kind;
  CATS.forEach(([k, e, t]) => { const b = el('button', cur === k ? 'on' : ''); b.appendChild(el('b', null, e)); b.appendChild(el('span', null, t));
    b.onclick = () => { edCat = k; if (k === 'select' || k === 'erase') setTool(k, null); else if (tool.kind !== k) setTool(k, k === 'terrain' ? 'FOREST' : k === 'unit' ? 'villager' : 'HOUSE'); rebuildPalette(); };
    cats.appendChild(b); });
  body.appendChild(cats);
  const grid = (title, items) => { body.appendChild(el('h3', null, title)); const g = el('div', 'ed-grid'); items.forEach(b => g.appendChild(b)); body.appendChild(g); };
  if (cur === 'terrain') grid('Terrain', EDITOR_TERRAIN.map(t => { const sw = el('div', 'sw'); sw.style.background = (TCOL[TERRAIN[t]] && TCOL[TERRAIN[t]][0]) || '#4a8c2a';
    return itemBtn('terrain', t, t[0] + t.slice(1).toLowerCase(), sw); }));
  else if (cur === 'unit') {
    grid('Units', EDITOR_UNITS.filter(u => !ANIMALS.has(u)).map(u => itemBtn('unit', u, UNITS[u].name, iconOf(u, UNITS[u].icon))));
    grid('Animals', EDITOR_UNITS.filter(u => ANIMALS.has(u)).map(u => itemBtn('unit', u, UNITS[u].name, iconOf(u, UNITS[u].icon))));
    body.appendChild(el('h3', null, 'Stance')); const st = el('div', 'ed-seg');
    STANCES.forEach(k => { const b = el('button', tool.stance === k ? 'on' : '', { aggressive: 'Aggr.', defensive: 'Def.', standground: 'Hold', passive: 'Passive' }[k]); b.onclick = () => { tool.stance = k; ghostKey = ''; rebuildPalette(); }; st.appendChild(b); });
    body.appendChild(st);
  }
  else if (cur === 'building') grid('Buildings', EDITOR_BLDGS.map(k => itemBtn('building', k, BLDGS[k].name, iconOf(k, BLDGS[k].icon))));
  const hint = el('div', 'ed-hint');
  hint.textContent = cur === 'select' ? 'Click and drag to select, as in the game — the panel on the right shows what you picked.'
    : cur === 'erase' ? 'Click a unit or building to remove it, or a tile to clear it back to grass. Drag to sweep.'
    : 'Click to place, drag to paint a row. Walls: drag a run. Right-drag pans, the wheel zooms — in 2D and 3D.';
  body.appendChild(hint);
}
function buildPlayersTab(body, teamChips){
  body.appendChild(el('h3', null, 'Player')); body.appendChild(teamChips());
  const et = tool.team;
  const applyController = () => { controllers[et] = (controllers[et] === 'human') ? 'human' : ('ai:' + teamDiff[et]);
    if (typeof teamControllers !== 'undefined' && teamControllers) { teamControllers[et] = parseController(controllers[et]); if (typeof resetAIStates === 'function') resetAIStates(); } };
  const isAI = controllers[et] !== 'human';
  body.appendChild(el('div', 'ed-sub', 'Player ' + (et + 1)));
  body.appendChild(selectRow('Played by', ['human', 'ai'], isAI ? 'ai' : 'human', v => { controllers[et] = v === 'ai' ? 'ai:' + teamDiff[et] : 'human'; applyController(); rebuildPalette(); }));
  if (isAI) body.appendChild(selectRow('Difficulty', ['easy', 'standard', 'hard'], teamDiff[et], v => { teamDiff[et] = v; controllers[et] = 'ai:' + v; applyController(); }));
  const AGE_NAMES = ['Dark', 'Feudal', 'Castle'];
  body.appendChild(selectRow('Age', AGE_NAMES, AGE_NAMES[(typeof teamAge !== 'undefined' && teamAge ? teamAge[et] : 0) || 0], v => { if (typeof setTeamAge === 'function') setTeamAge(et, AGE_NAMES.indexOf(v)); }));
  body.appendChild(el('div', 'ed-sub', 'Stockpile'));
  const rs = (typeof resources !== 'undefined' && resources && resources[et]) || {}, res = el('div', 'ed-res');
  ['food', 'wood', 'gold', 'stone'].forEach(k => { const l = el('label'); l.title = k; l.appendChild(el('span', 'res-mini-icon icon-' + k)); const inp = el('input'); inp.type = 'number'; inp.min = 0; inp.value = rs[k] != null ? rs[k] : 0;
    inp.onchange = () => { if (resources && resources[et]) resources[et][k] = Math.max(0, inp.value | 0); }; l.appendChild(inp); res.appendChild(l); });
  body.appendChild(res);
  // starting techs, by age (a Castle tech brings its Feudal prerequisite; dropping a prerequisite drops what needs it)
  const setTeamTech = (key, on) => { if (typeof teamTechs === 'undefined' || !teamTechs) return; const bit = 1 << UPGRADE_BITS[key];
    if (on) { teamTechs[et] |= bit; const pre = TECH_PREREQ[key]; if (pre) teamTechs[et] |= (1 << UPGRADE_BITS[pre]); }
    else { teamTechs[et] &= ~bit; Object.entries(TECH_PREREQ).forEach(([dep, pre]) => { if (pre === key) teamTechs[et] &= ~(1 << UPGRADE_BITS[dep]); }); }
    rederiveTeamStats(et); rebuildPalette(); };
  body.appendChild(el('h3', null, 'Techs'));
  [[1, 'Feudal'], [2, 'Castle']].forEach(([age, name]) => { body.appendChild(el('div', 'ed-sub', name)); const g = el('div', 'ed-techs');
    Object.keys(UPGRADES).filter(k => UPGRADES[k].age === age).forEach(k => { const on = !!(teamTechs && (teamTechs[et] & (1 << UPGRADE_BITS[k])));
      const b = el('button', 'ed-chip' + (on ? ' sel' : ''), (on ? '✓ ' : '') + UPGRADES[k].name.replace(' Mail Armor', '').replace(' Armor', '')); b.title = UPGRADES[k].name + ' — ' + UPGRADES[k].desc; b.onclick = () => setTeamTech(k, !on); g.appendChild(b); });
    body.appendChild(g); });
  const all = el('div', 'ed-line'); all.style.marginTop = '8px';
  [['All techs', () => { if (teamTechs) { Object.keys(UPGRADES).forEach(k => teamTechs[et] |= (1 << UPGRADE_BITS[k])); rederiveTeamStats(et); rebuildPalette(); } }],
   ['No techs', () => { if (teamTechs) { teamTechs[et] = 0; rederiveTeamStats(et); rebuildPalette(); } }]].forEach(([t, fn]) => { const b = el('button', 'ed-b', t); b.style.flex = '1'; b.onclick = fn; all.appendChild(b); });
  body.appendChild(all);
}
function buildMapTab(body){
  body.appendChild(el('h3', null, 'Map'));
  const curSize = MAP_SIZE_KEYS.find(k => MAP_SIZES[k] === MAP) || 'medium';
  body.appendChild(selectRow('Size', MAP_SIZE_KEYS, curSize, v => { if (entities.length && !confirm('Change map size? This clears the current scene.')) { rebuildPalette(); return; } enterEditor(v); }));
  body.appendChild(inputRow('Seed', editSeed, v => { editSeed = (parseInt(v, 10) || 1) >>> 0; rebuildPalette(); }));
  const hint = el('div', 'ed-hint');
  hint.innerHTML = 'Edit: click to place or paint, right/middle-drag to pan, wheel to zoom, arrows to pan, Space to Play.<br>Play: it is the game — select, order, and use its own buttons; Reset returns to the world as it was when you pressed Play.';
  body.appendChild(hint);
}

function rebuildPalette(){
  let old = byId('editor-panel');
  if (old) old.remove();
  selBtn = null;
  buildPalette();
}
function actBtn(label, fn){ let b = document.createElement('button'); b.className = 'ed-act'; b.textContent = label; b.onclick = fn; return b; }
// Two (or more) action buttons side by side, each taking an equal share.
function actRow(...btns){ let r = document.createElement('div'); r.style.display = 'flex'; r.style.gap = '4px'; btns.forEach(b => { b.style.flex = '1 1 0'; r.appendChild(b); }); return r; }
function addSection(p, title, btns){
  let h = document.createElement('h3'); h.textContent = title; p.appendChild(h);
  let g = document.createElement('div'); g.className = 'ed-grid';
  btns.forEach(b => g.appendChild(b));
  p.appendChild(g);
}
function selectRow(label, opts, cur, fn){
  let row = document.createElement('div'); row.className = 'ed-row';
  let l = document.createElement('label'); l.textContent = label; row.appendChild(l);
  let sel = document.createElement('select');
  opts.forEach(o => { let op = document.createElement('option'); op.value = o; op.textContent = o; if (o === cur) op.selected = true; sel.appendChild(op); });
  sel.onchange = () => fn(sel.value);
  row.appendChild(sel); return row;
}
function inputRow(label, cur, fn){
  let row = document.createElement('div'); row.className = 'ed-row';
  let l = document.createElement('label'); l.textContent = label; row.appendChild(l);
  let inp = document.createElement('input'); inp.type = 'number'; inp.value = cur; inp.min = 0;
  inp.onchange = () => fn(inp.value);
  row.appendChild(inp); return row;
}

function setTool(kind, key){
  tool.kind = kind; tool.key = key;
  syncPlacing(); syncGameInput();
}
// The game's own input (select, orders, its HUD) runs in Play and with the Select tool; the editor's placement otherwise
function syncGameInput(){ window.__editorGameInput = running || tool.kind === 'select'; if (!window.__editorGameInput) { selected.length = 0; } }

// Show/hide the upper-right minimap overlay (CSS in injectStyle). render()
// draws the minimap every frame; toggling the body class resizes the wrap, so
// force a dims re-read (the ResizeObserver in render-fx.js also catches it).
function applyMinimap(){
  document.body.classList.toggle('ed-minimap', minimapOn);
  if (minimapOn && typeof miniDimsStale !== 'undefined') miniDimsStale = true;
}

// Drive the engine's own building ghost: setting the global `placing` to a
// building key makes render()'s drawGhost() preview the real building (sprite
// + footprint tint) for free. Cleared for non-building tools and during Play
// (so the game's mousedown never treats it as a build order).
function syncPlacing(){
  placing = (!window.__editorPlaying && tool.kind === 'building') ? tool.key : null;
  if (typeof syncGameInput === 'function') window.__editorGameInput = running || tool.kind === 'select';
}

// A detached, fully-formed unit used only to preview a placement (the engine
// has no unit "ghost" like it does for buildings). We build it with the real
// createUnit() — so every field drawUnit() reads is present — then pull it
// straight back out of the world so the sim never sees it. Cached per
// utype+team; rebuilt when the tool changes.
let ghostUnit = null, ghostKey = '';
function unitGhost(){
  let key = tool.key + ':' + tool.team;
  if (ghostKey !== key){
    let u = createUnit(tool.key, 0, 0, tool.team);
    let idx = entities.indexOf(u); if (idx >= 0) entities.splice(idx, 1);
    if (u) entitiesById.delete(u.id);
    if (u && tool.stance && typeof isSoldierUnit === 'function' && isSoldierUnit(u)) u.stance = tool.stance;
    ghostUnit = u; ghostKey = key;
  }
  return ghostUnit;
}

// ------------------------------------------------------------------- world/boot
function enterEditor(sizeKey){
  sizeKey = sizeKey || (MAP_SIZE_KEYS.find(k => MAP_SIZES[k] === MAP) || 'medium');
  running = false; window.__editorPlaying = false; playCheckpoint = null;
  NUM_TEAMS = 4;                      // author for up to 4 teams; export trims
  window.__scenarioMode = true;       // genMap()/init() skip default placement
  window.fogDisabled = true;          // whole authored map visible; combat engages
  window.__pendingMatchSeed = editSeed >>> 0;
  setMapSize(sizeKey);
  silent(() => restartGame('standard')); // full reset -> blank grass world; hides menu (no toast)
  window.__scenarioMode = false;      // mirror scenario.js (only genMap/init read it)
  // FFA: every team its own side. restartGame() sets 2v2 alliances for
  // NUM_TEAMS===4, which would make teams 0+1 (and 2+3) refuse to fight — not
  // what "place two sides and watch them battle" means in an editor.
  if (typeof resetTeamAlliance === 'function') resetTeamAlliance();
  if (typeof resetTeamColorMap === 'function') resetTeamColorMap();
  gameStarted = true;
  gamePaused = true;                  // start paused = edit mode
  // Center camera on the map middle.
  let iso = toIso(MAP/2, MAP/2);
  camX = iso.ix; camY = iso.iy;
  window.cameraFollowId = null;
  myTeam = tool.team; // building-ghost color + Play-mode controlled side
  syncPlacing();
  applyMinimap();
  updatePlayBtn();
  rebuildPalette();
}

// --------------------------------------------------------------------- placement
function applyTool(tx, ty){
  if (tx < 0 || ty < 0 || tx >= MAP || ty >= MAP) return;
  if (tool.kind === 'terrain'){
    let ty2 = TERRAIN[tool.key];
    let res = (typeof SCENARIO_RES_DEFAULT !== 'undefined' && SCENARIO_RES_DEFAULT[tool.key] != null)
      ? SCENARIO_RES_DEFAULT[tool.key] : 0;
    map[ty][tx] = { t: ty2, res, occupied: null };
    if (typeof markMapDirty === 'function') markMapDirty(tx, ty);
    if (typeof passabilityChanged === 'function') passabilityChanged();
  } else if (tool.kind === 'unit'){
    if (unitAtTile(tx, ty)) return; // one unit per tile — never stack (matters for drag-paint too)
    let u = createUnit(tool.key, tx, ty, tool.team);
    // Only soldiers carry a stance; forcing it on sheep/villagers/carts is
    // meaningless (they never auto-engage) and would leak into the export.
    if (u && tool.stance && typeof isSoldierUnit === 'function' && isSoldierUnit(u)) u.stance = tool.stance;
    if (typeof refreshPopulationCounts === 'function') refreshPopulationCounts();
  } else if (tool.kind === 'building'){
    // shared gate/tower/wall/regular placement; null = canPlace rejected it
    if (!editorPlace(tool.key, tx, ty) && window.showMsg) showMsg("Can't build there");
  } else if (tool.kind === 'erase'){
    eraseAt(tx, ty);
  }
}

// Place a COMPLETE building via the SAME shared primitives the game uses
// (resolveBuildingPlacement + commitBuildingPlacement, js/commands.js): gate
// footprint sizing, tower/stone-wall-on-wall replacement, and multi-tile
// occupancy all behave identically to gameplay — nothing reinvented here. The
// resolved gw/gh rides the entity and round-trips through the scenario spec
// (buildSpec exports w/h; loadScenario passes them back to createBuilding).
function editorPlace(btype, tx, ty){
  // Same placement rules as gameplay (gate-on-wall, no build on water/
  // resources, no overlap) — only the age gate is bypassed (ignoreAge=true).
  // The ghost uses the same check (drawGhost passes window.__editorMode), so
  // what the green/red preview shows is exactly what places.
  if (typeof canPlace === 'function' && !canPlace(btype, tx, ty, tool.team, true, true)) return null;
  let plan = resolveBuildingPlacement(btype, tx, ty, tool.team);
  return commitBuildingPlacement(btype, plan, tool.team, true);
}

// Commit a dragged wall run: place a wall of the drag material on each tile of
// the elbow line (skipping tiles already occupied). Reuses the game's
// getWallElbowTiles for the line/elbow, then the shared placement per tile.
function finalizeEditorWall(){
  let start = window.wallDragStart, end = window.wallDragEnd, corner = window.wallDragCorner || end;
  let btype = window.wallDragBtype || tool.key;
  if (start && end && typeof getWallElbowTiles === 'function'){
    // editorPlace → canPlace skips out-of-bounds / occupied / bad-terrain tiles.
    getWallElbowTiles(start, corner, end).forEach(t => editorPlace(btype, t.x, t.y));
  }
  if (typeof abortWallDrag === 'function') abortWallDrag();
}

// Any unit already standing on this tile (units rest on integer tiles in the
// editor, so a rounded compare is exact). Enforces one-unit-per-tile.
function unitAtTile(tx, ty){
  return entities.find(e => e.type === 'unit' && Math.round(e.x) === tx && Math.round(e.y) === ty);
}

function eraseAt(tx, ty){
  // Reuse the game's cursor hit-tests (they live in input.js, loaded here).
  let hit = getUnitUnderCursor(mouseX, mouseY) || getBuildingUnderCursor(mouseX, mouseY);
  if (hit){
    let idx = entities.indexOf(hit);
    if (idx >= 0) entities.splice(idx, 1);
    entitiesById.delete(hit.id);
    if (hit.type === 'building'){
      for (let dy = 0; dy < hit.h; dy++) for (let dx = 0; dx < hit.w; dx++){
        let mx = hit.x + dx, my = hit.y + dy;
        if (my < MAP && mx < MAP && map[my][mx] && map[my][mx].occupied === hit.id) map[my][mx].occupied = null;
      }
      if (typeof passabilityChanged === 'function') passabilityChanged();
    }
    if (typeof refreshPopulationCounts === 'function') refreshPopulationCounts();
    return;
  }
  // No entity under cursor -> reset the tile to plain grass.
  map[ty][tx] = { t: TERRAIN.GRASS, res: 0, occupied: null };
  if (typeof markMapDirty === 'function') markMapDirty(tx, ty);
  if (typeof passabilityChanged === 'function') passabilityChanged();
}

// ----------------------------------------------------------------- play / export
function togglePlay(){
  if (!running){
    // Checkpoint the CURRENT world (lossless, deep-cloned so the running sim
    // can't mutate it) — Reset returns here. Captured on EVERY Play, so it
    // reflects whatever you last set up, including mid-game edits made while
    // paused. serializeGame() returns live references, hence the clone.
    if (typeof serializeGame === 'function') playCheckpoint = JSON.parse(JSON.stringify(serializeGame()));
    // Wire controllers so AI teams act; soldiers of any team auto-engage.
    teamControllers = controllers.slice(0, NUM_TEAMS).map(parseController);
    if (typeof resetAIStates === 'function') resetAIStates();
    if (typeof refreshPopulationCounts === 'function') refreshPopulationCounts();
    // Enter PLAYER MODE: the game's own select/command input takes over (see
    // the __editorPlaying guards in input.js) so you can select units and
    // order them around; the editor's placement input stands down. You drive
    // the team the picker is on (myTeam, set on team-swatch click).
    running = true; window.__editorPlaying = true;
    selected.length = 0; syncPlacing();
    gamePaused = false;
  } else {
    // Back to EDIT MODE — on the LIVE simulated state. You can now place/delete
    // units, edit team state, etc. mid-game; they apply to the running world,
    // and pressing Play again continues from there (and re-checkpoints).
    running = false; window.__editorPlaying = false;
    selected.length = 0; syncPlacing();
    gamePaused = true;
  }
  updatePlayBtn();
}
function parseController(c){
  if (typeof c === 'string' && c.indexOf('ai') === 0){
    let d = c.split(':')[1];
    return { type:'ai', difficulty: (typeof AI_LEVELS !== 'undefined' && AI_LEVELS[d]) ? d : 'standard' };
  }
  return { type:'human' };
}
// the panel shows the mode; Play tucks the panel away (it is the game then), Edit brings it back
function updatePlayBtn(){
  if (!byId('editor-panel')) return;
  if (running) setPanelOpen(false); else if (window.innerWidth >= 760) setPanelOpen(true);   // (a phone: as it was left)
  rebuildPalette();
}

// Restore the last-Play checkpoint (undo the sim since then), keeping the user's
// current camera view. The checkpoint is a full serializeGame snapshot, so this
// is a lossless applySavedGame — exact entities/resources/age/rng/tick as they
// were the moment Play was pressed. Deep-cloned again on restore so repeated
// Resets keep working (applySavedGame assigns the arrays by reference).
function restoreCheckpoint(){
  if (!playCheckpoint) return false;
  let cx = camX, cy = camY, z = ZOOM;
  let nt = playCheckpoint.numTeams || NUM_TEAMS;
  if (myTeam >= nt) myTeam = 0;
  if (tool.team >= nt) tool.team = 0;
  silent(() => applySavedGame(JSON.parse(JSON.stringify(playCheckpoint))));
  window.fogDisabled = true;
  running = false; window.__editorPlaying = false; gameStarted = true; gamePaused = true;
  selected.length = 0; syncPlacing();
  camX = cx; camY = cy; ZOOM = z;
  return true;
}

function resetToAuthored(){
  if (!restoreCheckpoint()){ if (window.showMsg) showMsg('Nothing to reset to — press Play first'); return; }
  updatePlayBtn(); rebuildPalette();
  if (window.showMsg) showMsg('Reset to last Play');
}

function clearWorld(){
  if (entities.length && !confirm('Clear the whole scene?')) return;
  enterEditor();
}

function buildSpec(){
  let terrain = [];
  for (let y = 0; y < MAP; y++) for (let x = 0; x < MAP; x++){
    let c = map[y][x];
    if (!c || c.t === TERRAIN.GRASS) continue;
    let o = { t: TERRAIN_NAME[c.t], x, y };
    if (c.res) o.amount = c.res;
    terrain.push(o);
  }
  let ents = [], maxTeam = 1;
  entities.forEach(e => {
    if (e.team != null && e.team > maxTeam && e.team < 4) maxTeam = e.team;
    if (e.type === 'building') {
      let o = { b: e.btype, x: Math.round(e.x), y: Math.round(e.y), team: e.team };
      let def = BLDGS[e.btype];
      // Preserve a non-default footprint (gates sized by gateFootprint) so it
      // round-trips — loadScenario passes w/h back to createBuilding.
      if (def && (e.w !== def.w || e.h !== def.h)) { o.w = e.w; o.h = e.h; }
      ents.push(o);
    }
    else if (e.type === 'unit') {
      let o = { u: e.utype, x: Math.round(e.x), y: Math.round(e.y), team: e.team };
      if (e.stance) o.stance = e.stance;
      ents.push(o);
    }
  });
  // A team configured (age/techs/non-default controller) but with no placed
  // entities still counts — deriving numTeams from entities alone silently
  // dropped its per-team state from the spec.
  for (let t = maxTeam + 1; t < 4; t++){
    let hasTech = (typeof teamTechs !== 'undefined' && teamTechs && teamTechs[t]);
    let hasAge = (typeof teamAge !== 'undefined' && teamAge && teamAge[t]);
    if (hasTech || hasAge || (controllers[t] && controllers[t] !== 'human')) maxTeam = t;
  }
  let numTeams = Math.max(2, maxTeam + 1);
  let spec = {
    map: MAP_SIZE_KEYS.find(k => MAP_SIZES[k] === MAP) || MAP,
    seed: editSeed >>> 0,
    numTeams,
    controllers: controllers.slice(0, numTeams),
    terrain,
    entities: ents,
  };
  // Per-team AGE + RESOURCES from LIVE state — only when non-default, to keep a
  // compact scenario compact. loadScenario applies these (js/scenario.js).
  let ages = [], anyAge = false, res = [], anyRes = false;
  let dflt = (typeof freshTeamResources === 'function') ? freshTeamResources()[0] : { food:200, wood:200, gold:100, stone:200 };
  for (let t = 0; t < numTeams; t++){
    let a = (typeof teamAge !== 'undefined' && teamAge && teamAge[t]) || 0;
    ages.push(a); if (a) anyAge = true;
    let r = (typeof resources !== 'undefined' && resources) ? resources[t] : null;
    if (r){
      let o = { food: r.food|0, wood: r.wood|0, gold: r.gold|0, stone: r.stone|0 };
      if (r.prepaidFarms) o.prepaidFarms = r.prepaidFarms|0;
      res.push(o);
      if (o.food !== dflt.food || o.wood !== dflt.wood || o.gold !== dflt.gold || o.stone !== dflt.stone || o.prepaidFarms) anyRes = true;
    } else res.push(null);
  }
  if (anyAge) spec.ages = ages;
  if (anyRes) spec.resources = res;
  // Per-team starting techs (teamTechs bitmask) — only when any are set.
  let techs = [], anyTech = false;
  for (let t = 0; t < numTeams; t++){
    let m = (typeof teamTechs !== 'undefined' && teamTechs) ? (teamTechs[t]|0) : 0;
    techs.push(m); if (m) anyTech = true;
  }
  if (anyTech) spec.techs = techs;
  return spec;
}

// Editor tech toggles must be REVERSIBLE, so instead of applyTech's one-time
// +N sweeps this re-derives every spawn-time stat snapshot from the base
// tables + the CURRENT teamTechs mask — applyUnitTechStats (entities.js, the
// same derivation createUnit runs) for units, buildingMaxHpFor + farmFoodFor
// for buildings. Armor, gather rates and market fees are live hasUpgrade
// reads: nothing to re-derive for them.
function rederiveTeamStats(t){
  entities.forEach(e => {
    if (e.team !== t || e.hp <= 0) return;
    if (e.type === 'unit'){
      if (UNITS[e.utype]) applyUnitTechStats(e);
    } else if (e.type === 'building' && typeof buildingMaxHpFor === 'function'){
      let newMax = buildingMaxHpFor(t, e.btype);
      if (!e.complete) e.maxHp = newMax; // foundation hp IS build progress, not damage — leave it
      else if (e.hp === e.maxHp) { e.hp = newMax; e.maxHp = newMax; } // undamaged: exact, no rounding drift
      else { let f = e.hp / e.maxHp; e.maxHp = newMax; e.hp = Math.round(newMax * f); }
      // Farm food is a spawn-time snapshot too (farmFoodFor at creation);
      // authored farms start full, so standing crop follows the toggle.
      if (e.btype === 'FARM' && e.complete && !e.exhausted && map[e.y] && map[e.y][e.x])
        map[e.y][e.x].res = farmFoodFor(t);
    }
  });
}

function downloadJson(json, name){
  let blob = new Blob([json], { type: 'application/json' });
  let a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

function exportScenario(){
  let spec = buildSpec();
  downloadJson(JSON.stringify(spec, null, 2), 'scenario.json');
  if (window.showMsg) showMsg('Saved scenario.json (' + spec.entities.length + ' entities)');
}

// The unified Save. 'full' → a lossless v3 snapshot (serializeGame) that
// round-trips a real game (exact entities + resources/age/controllers/rng/tick).
// 'compact' → the scenario spec (buildSpec, now carrying ages/resources). Both
// files load back through the one loader (loadGame / editor Load).
function saveGame(){
  if (saveDetail === 'full' && typeof serializeGame === 'function'){
    downloadJson(JSON.stringify(serializeGame()), 'aoe-game.json');
    if (window.showMsg) showMsg('Saved full game (' + entities.length + ' entities)');
  } else {
    exportScenario();
  }
}

// Load a scenario .json from disk back INTO the editor (open a file picker,
// parse, hand to loadEditorScenario). Round-trips anything Save produced.
function loadScenarioFile(){
  let inp = document.createElement('input');
  inp.type = 'file'; inp.accept = 'application/json,.json';
  inp.onchange = () => {
    let f = inp.files && inp.files[0];
    if (!f) return;
    let r = new FileReader();
    r.onload = () => {
      let data;
      try { data = JSON.parse(r.result); }
      catch (e) { if (window.showMsg) showMsg('Invalid game/scenario JSON'); console.error('[editor] load failed:', e); return; }
      loadIntoEditor(data);
    };
    r.readAsText(f);
  };
  inp.click();
}

// Mirror the live sim's per-team controllers back into the editor's authoring
// array (used by buildSpec + Play), e.g. after loading a full save.
function syncControllersFromLive(){
  for (let t = 0; t < controllers.length; t++){
    let c = (typeof teamControllers !== 'undefined' && teamControllers) ? teamControllers[t] : null;
    if (c && c.type === 'ai'){ teamDiff[t] = c.difficulty || 'standard'; controllers[t] = 'ai:' + teamDiff[t]; }
    else controllers[t] = 'human';
  }
}

// The editor's single Load entry — accepts EITHER detail level (the unification):
//   - a full v4 snapshot (carries a `version` stamp) → applySavedGame, then
//     drop back into EDIT mode so you can tweak the loaded game and re-save;
//   - a compact scenario spec (no version) → loadEditorScenario (constructive,
//     forces 4 teams).
// Mirrors the game's loadGame() routing (version stamp, NOT map shape — the
// v4 map is a compact object) so the editor and the game read the same files.
function loadIntoEditor(data){
  data = data || {};
  if (data.version != null){
    // Clamp the selected team to the incoming save's team count BEFORE
    // applySavedGame — it runs updateUI, which reads resources[myTeam]; a stale
    // myTeam/tool.team (e.g. 3, from the picker) past the loaded numTeams would
    // crash there before rebuildPalette's clamp could fix it.
    let nt = data.numTeams || 2;
    if (myTeam >= nt) myTeam = 0;
    if (tool.team >= nt) tool.team = 0;
    silent(() => applySavedGame(data)); // exact restore: entities + resources/age/controllers/rng
    if (typeof matchSeed !== 'undefined') editSeed = matchSeed >>> 0;
    syncControllersFromLive();
    running = false; window.__editorPlaying = false; gameStarted = true; gamePaused = true;
    playCheckpoint = null; selected.length = 0;
    syncPlacing(); updatePlayBtn(); rebuildPalette();
    if (window.showMsg) showMsg('Loaded saved game (' + entities.length + ' entities)');
  } else {
    loadEditorScenario(data);
  }
}

// Build the loaded scenario's world, then re-establish EDIT state (paused, FFA,
// 4 teams so the palette works) and sync the palette selectors (seed,
// controllers, map size) to what was loaded. Forces numTeams:4 up front so
// every per-team sim array is sized for editing (same reason as resetToAuthored).
function loadEditorScenario(spec){
  spec = spec || {};
  editSeed = (spec.seed != null ? spec.seed : 1) >>> 0;
  controllers = ['human', 'human', 'human', 'human'];
  if (Array.isArray(spec.controllers)) spec.controllers.forEach((c, i) => {
    if (i < 4){ controllers[i] = c; let d = String(c).split(':')[1]; if (d) teamDiff[i] = d; }
  });
  silent(() => loadScenario(Object.assign({}, spec, { numTeams: 4 }))); // centers camera on the authored content
  window.fogDisabled = true;
  if (typeof resetTeamAlliance === 'function') resetTeamAlliance();
  if (typeof resetTeamColorMap === 'function') resetTeamColorMap();
  running = false; window.__editorPlaying = false; gameStarted = true; gamePaused = true;
  playCheckpoint = null; selected.length = 0;
  syncPlacing();
  updatePlayBtn(); rebuildPalette();
  if (window.showMsg) showMsg('Loaded scenario (' + (spec.entities ? spec.entities.length : 0) + ' entities)');
}

// ----------------------------------------------------------------------- cursor
// Apply render()'s own ZOOM+camera transform, run fn, restore. Lets us reuse
// engine draw helpers (drawUnit) that expect the in-render transform, from our
// post-restore overlay. Mirrors render()'s zoom transform (js/render.js).
function inWorldTransform(fn){
  X.save();
  const {ax, ay} = zoomAnchor();
  X.translate(ax, ay);
  X.scale(ZOOM, ZOOM);
  X.translate(-ax, -ay);
  fn();
  X.restore();
}

function tileDiamond(tx, ty, w, h, col, alpha){
  let c0 = worldToScreen(tx, ty), c1 = worldToScreen(tx + w, ty),
      c2 = worldToScreen(tx + w, ty + h), c3 = worldToScreen(tx, ty + h);
  X.save();
  X.lineWidth = 2; X.strokeStyle = col; X.fillStyle = col;
  X.globalAlpha = alpha; X.beginPath();
  X.moveTo(c0.x, c0.y); X.lineTo(c1.x, c1.y); X.lineTo(c2.x, c2.y); X.lineTo(c3.x, c3.y); X.closePath();
  X.fill(); X.globalAlpha = Math.min(1, alpha + 0.65); X.stroke();
  X.restore();
}

function drawEditorCursor(){
  if (window.__editorGameInput) return;            // Play / Select: no placement cursor
  if (map.length === 0 || typeof mouseX !== 'number') return;
  let t = screenToTile(mouseX, mouseY);
  if (!t || t.x < 0 || t.y < 0 || t.x >= MAP || t.y >= MAP) return;

  // Buildings: render()'s drawGhost() already previews the real building (we
  // keep `placing` set to the building key — see syncPlacing). Nothing to add.
  if (tool.kind === 'building') return;

  // Units: translucent real sprite at the hovered tile + a faint tile marker.
  if (tool.kind === 'unit'){
    tileDiamond(t.x, t.y, 1, 1, '#6f6', 0.18);
    let g = unitGhost();
    if (g){ g.x = t.x; g.y = t.y; g.path = []; g.moveT = 0;
      inWorldTransform(() => { X.save(); X.globalAlpha = 0.6; drawUnit(g); X.globalAlpha = 1; X.restore(); }); }
    return;
  }

  // Terrain / erase: a tinted tile diamond + short label.
  let col = tool.kind === 'erase' ? '#e44' : '#4cf';
  tileDiamond(t.x, t.y, 1, 1, col, 0.25);
  X.save();
  X.globalAlpha = 1; X.fillStyle = '#fff'; X.font = 'bold 12px system-ui, sans-serif';
  X.textAlign = 'center'; X.strokeStyle = '#000'; X.lineWidth = 3;
  let ctr = worldToScreen(t.x + 0.5, t.y + 0.5);
  let label = tool.kind === 'erase' ? 'erase' : tool.key;
  X.strokeText(label, ctr.x, ctr.y + 4); X.fillText(label, ctr.x, ctr.y + 4);
  X.restore();
}

// -------------------------------------------------------------------- input
function bindInput(){
  // Keep the mouse position current (screenToTile reads mouseX/mouseY).
  C.addEventListener('mousemove', e => {
    if (window.__editorGameInput) return; // Play / Select: the game owns the cursor
    mouseX = e.clientX; mouseY = e.clientY;
    if (panning){
      camX -= (e.clientX - panLastX) / ZOOM;
      camY -= (e.clientY - panLastY) / ZOOM;
      panLastX = e.clientX; panLastY = e.clientY;
      return;
    }
    if (wallDragging){ updateWallDrag(mouseX, mouseY); return; } // extend the wall run (ghost previews it)
    if (painting){ // drag: paint terrain / place units (one-per-tile) / sweep-erase — applyTool dispatches
      let t = screenToTile(mouseX, mouseY);
      if (t) applyTool(t.x, t.y);
    }
  });
  C.addEventListener('mousedown', e => {
    if (window.__editorGameInput) return; // Play / Select: the game handles select and orders
    if (e.button === 1 || e.button === 2){ // middle/right = pan
      panning = true; panLastX = e.clientX; panLastY = e.clientY; e.preventDefault(); return;
    }
    if (e.button !== 0) return;
    mouseX = e.clientX; mouseY = e.clientY;
    // (No rewind: edits after a Play apply to the LIVE simulated world — that's
    // the mid-game-edit flow. Reset restores the last-Play checkpoint instead.)
    // Walls drag out a run in one gesture (a plain click = one tile). Reuses
    // the game's wall-drag state; render()'s drawGhost previews the line.
    if (tool.kind === 'building' && typeof isWallBtype === 'function' && isWallBtype(tool.key)){
      startWallDrag(mouseX, mouseY); wallDragging = true; return;
    }
    let t = screenToTile(mouseX, mouseY);
    if (!t) return;
    applyTool(t.x, t.y);
    // Drag to paint terrain, place a row of units, or sweep-erase.
    if (tool.kind === 'terrain' || tool.kind === 'unit' || tool.kind === 'erase') painting = true;
  });
  window.addEventListener('mouseup', () => {
    if (wallDragging){ finalizeEditorWall(); wallDragging = false; }
    painting = false; panning = false;
  });
  C.addEventListener('contextmenu', e => e.preventDefault());
  // The 3D view: in Edit, a left press on its canvas is the editor's (placing, painting, walls) — taken before the
  // view's own input, run with the 3D pick standing in for screenToTile (window.__pick3D, iso.js). Right / middle drag
  // and the wheel stay the view's (pan, orbit, zoom); so does every press in Play or with the Select tool.
  const is3D = t => t && t.tagName === 'CANVAS' && t.hasAttribute && t.hasAttribute('data-engine');
  let ed3D = false;
  const at3D = (e, fn) => { const p = window.__povPickAt && window.__povPickAt(e.clientX, e.clientY); if (!p) return; mouseX = e.clientX; mouseY = e.clientY;
    window.__pick3D = p; try { fn(); } finally { window.__pick3D = null; } };
  window.addEventListener('pointerdown', e => {
    if (!is3D(e.target) || window.__editorGameInput || e.button !== 0) return;
    e.stopImmediatePropagation(); e.preventDefault(); ed3D = true;
    at3D(e, () => {
      if (tool.kind === 'building' && typeof isWallBtype === 'function' && isWallBtype(tool.key)) { startWallDrag(mouseX, mouseY); wallDragging = true; return; }
      const t = screenToTile(mouseX, mouseY); if (!t) return; applyTool(t.x, t.y);
      if (tool.kind === 'terrain' || tool.kind === 'unit' || tool.kind === 'erase') painting = true; });
  }, true);
  window.addEventListener('pointermove', e => {
    if (!ed3D) return; e.stopImmediatePropagation();
    at3D(e, () => { if (wallDragging) { updateWallDrag(mouseX, mouseY); return; } if (painting) { const t = screenToTile(mouseX, mouseY); if (t) applyTool(t.x, t.y); } });
  }, true);
  window.addEventListener('pointerup', e => {
    if (!ed3D) return; e.stopImmediatePropagation(); ed3D = false;
    at3D(e, () => { if (wallDragging) { finalizeEditorWall(); wallDragging = false; } painting = false; });
  }, true);
  // Wheel/trackpad zoom+pan is handled by the GAME's wheel listener (input.js),
  // which now runs in editor edit mode too — so pinch-zoom, two-finger-swipe
  // pan and wheel-notch zoom-around-cursor match normal gameplay exactly. (No
  // editor-specific wheel handler, to avoid double-zoom.)
  window.addEventListener('keydown', e => {
    let tag = (e.target && e.target.tagName) || '';
    if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return; // don't hijack the Seed field etc.
    if (e.key === ' '){ e.preventDefault(); togglePlay(); return; } // Space toggles Play in either mode
    if (window.__editorPlaying) return; // Play mode: game handles arrows/hotkeys
    let pan = 40 / ZOOM;
    if (e.key === 'ArrowLeft'){ camX -= pan; camY += pan; }
    else if (e.key === 'ArrowRight'){ camX += pan; camY -= pan; }
    else if (e.key === 'ArrowUp'){ camX -= pan; camY -= pan; }
    else if (e.key === 'ArrowDown'){ camX += pan; camY += pan; }
    else return;
  });
  // Minimap navigation: click/drag the overlay to move the camera. The game's
  // own minimap input lives inside the (editor-guarded) #game handlers, and the
  // overlay is pointer-events:auto so clicks land on the minimap canvas (MC),
  // not #game — so we start the drag here. The game's window-level mousemove +
  // mouseup (input.js) then drive/end minimapDragging, unguarded, for free.
  if (typeof MC !== 'undefined' && MC){
    MC.addEventListener('mousedown', e => {
      if (!minimapOn || window.__editorGameInput || typeof minimapJump !== 'function') return;   // (Play / Select: the game's own)
      e.preventDefault(); e.stopPropagation();
      minimapJump(e.clientX, e.clientY); // fresh click: respects the diamond hit-test
      minimapDragging = true;            // subsequent window mousemoves keep panning
    });
  }
}

// ------------------------------------------------------------------------- boot
// Append the cursor overlay to every rendered frame. render() is a mutable
// function binding (function declaration), and gameLoop() calls it by name, so
// reassigning it here makes the loop draw our cursor after the world each frame.
let _origRender = render;
render = function(){ _origRender(); if (window.__editorMode) drawEditorCursor(); };

injectStyle();
document.body.classList.toggle('ed-open', window.innerWidth >= 760);   // (a phone: the game first, the panel a tab away)
bindInput();
enterEditor('medium'); // builds the world, then the palette (rebuildPalette)

// Expose for the init.js editor-boot branch and for debugging/tests.
window.enterEditor = enterEditor;
window.editorBuildSpec = buildSpec;
window.loadEditorScenario = loadEditorScenario;
window.loadIntoEditor = loadIntoEditor;

})();
