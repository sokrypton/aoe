// Sprite sheet (sprites.png) covers most BLDGS/UNITS keys directly (class
// names match btype/utype: icon-HOUSE, icon-villager, etc). Age-variant
// buildings/units instead have age-suffixed cells (icon-TC-castle,
// icon-WT-feudal, icon-militia-feudal…) and are always looked up through
// iconKey()+AGE_ICON_VARIANTS — there is no bare icon-TC/icon-TOWER cell.
// Anything with no cell (no selection, cancel-only actions) falls back to
// the emoji glyph. Derived from the ONE cell registry (SPRITE_CELLS,
// js/page-shell.js) — naming a new cell there is the only step; this set
// follows.
const SPRITE_ICON_KEYS = new Set(Object.keys(window.SPRITE_CELLS));
// Tech keys that have a full-cell research icon (`up-<key>` in SPRITE_CELLS,
// rows 8-9). Shown via `sprite-icon icon-up-<key>` inside a .research-tile.
const SPRITE_UP_KEYS = new Set(Object.keys(window.SPRITE_CELLS).filter(k => k.startsWith('up-')).map(k => k.slice(3)));

// Market trade cell metadata shared by both skins' exchange UIs: tooltip
// text, affordability cost and the submit handler for one buy/sell cell.
// Transactions run in execMarketTrade (deterministic, js/commands.js).
function wireMktCell(cell, dir, res){
  let price=marketPricesFor(myTeam)[res];
  let gold=dir==='buy'?price:Math.floor(price*marketSellRatio(myTeam)/100);
  let resLabel=res.charAt(0).toUpperCase()+res.slice(1);
  cell.dataset.tipType='action';
  cell.dataset.tipLabel=(dir==='buy'?'Buy 100 ':'Sell 100 ')+resLabel;
  cell.dataset.tipDesc=dir==='buy'
    ?('Spend '+price+' gold to receive 100 '+resLabel+'. Buying raises its price.')
    :('Sell 100 '+resLabel+' for '+gold+' gold. Selling lowers its price.');
  // Feeds refreshActionAffordability: buying costs gold, selling costs a
  // full lot of the resource (same cost-key letters as BLDGS/UNITS costs).
  cell.dataset.cost=JSON.stringify(dir==='buy'?{g:price}:{[res[0]]:MARKET_LOT});
  cell.onclick=()=>{
    if(gameOver)return;
    if(cell.classList.contains('disabled')){
      showMsg('Not enough resources!');
      if(window.playSound)playSound('error');
      return;
    }
    submitCommand({kind:'market-trade',dir,resType:res});
  };
  return gold;
}

// CLASSIC skin's exchange: AoE2-style rows of real 52px command buttons in
// the grid — [Buy][food][wood][stone] / [Sell][food][wood][stone], the
// live gold price printed on each button.
function appendMktGridRows(act){
  ['buy','sell'].forEach(dir=>{
    let row=document.createElement('div');
    row.className='mkt-grid-row';
    let lab=document.createElement('div');
    lab.className='mkt-lab';
    lab.textContent=dir==='buy'?'Buy':'Sell';
    row.appendChild(lab);
    ['food','wood','stone'].forEach(res=>{
      let cell=document.createElement('div');
      cell.className='act-btn mkt-btn mkt-cell';
      let gold=wireMktCell(cell, dir, res);
      cell.innerHTML=`<div class="btn-emoji sprite-icon icon-${res}"></div>`
        +`<div class="mkt-btn-price">${gold}</div>`;
      row.appendChild(cell);
    });
    act.appendChild(row);
  });
}

// MOBILE popup's exchange widget (two labeled rows of compact cells with
// the price beside each icon) — see refreshMktPopup.
function buildMktExchange(){
  const RES=['food','wood','stone'];
  let wrap=document.createElement('div');wrap.className='mkt-exchange';
  const makeRow=(dir)=>{
    let row=document.createElement('div');row.className='mkt-row';
    let lab=document.createElement('div');lab.className='mkt-row-label';
    lab.textContent=dir==='buy'?'Buy':'Sell';
    row.appendChild(lab);
    RES.forEach(res=>{
      let cell=document.createElement('div');cell.className='mkt-cell';
      let gold=wireMktCell(cell, dir, res);
      cell.innerHTML=`<div class="mkt-ico sprite-icon icon-${res}"></div>`
        +`<div class="mkt-price">${gold}</div>`;
      row.appendChild(cell);
    });
    return row;
  };
  wrap.appendChild(makeRow('buy'));
  wrap.appendChild(makeRow('sell'));
  return wrap;
}

// Mobile-skin Market POPUP: a dismissible card over the battlefield (the
// inline exchange filled the whole landscape rail). Auto-opens when a
// Market is selected, ✕ hides it for that selection, the strip's Trade
// button toggles it back. Pass null to hide (selection changed/game over);
// the hidden flag resets then so the next Market selection opens fresh.
function refreshMktPopup(mkt){
  let pop=byId('mkt-popup');
  if(!mkt){
    window.__mktPopupHidden=false;
    if(pop)pop.style.display='none';
    return;
  }
  if(window.__mktPopupHidden){ if(pop)pop.style.display='none'; return; }
  if(!pop){
    pop=document.createElement('div');
    pop.id='mkt-popup';
    document.body.appendChild(pop);
  }
  pop.style.display='';
  pop.innerHTML=`<div id="mkt-popup-head"><span class="sprite-icon icon-MARKET" id="mkt-popup-ico"></span><span>Market</span><button type="button" id="mkt-popup-x">✕</button></div>`;
  pop.querySelector('#mkt-popup-x').onclick=()=>{ window.__mktPopupHidden=true; pop.style.display='none'; };
  pop.appendChild(buildMktExchange());
  applyPopupPos(pop, 'mkt');   // re-apply a dragged position (innerHTML rebuilds every price tick)
  makePopupDraggable(pop, pop.querySelector('#mkt-popup-head'), 'mkt'); // (re)wire the freshly-rebuilt header as the drag handle
  refreshActionAffordability();
}

// A popup card dragged by its header (the Market's exchange, the Formation picker): `key` names where its position is
// kept (window.__popupPos[key]) across rebuilds and reopens, clamped to the viewport (it may have resized); none kept,
// the CSS default (centred above the bottom bar) stands. Pointer events (mouse + touch); the ✕ isn't a handle, and the
// tappable cells aren't in the header, so taps on them are never swallowed. Pointer capture + stopPropagation keep the
// drag off the canvas (no pan).
function applyPopupPos(pop, key){
  let p=(window.__popupPos||{})[key]; if(!p) return;
  let r=pop.getBoundingClientRect();
  let left=Math.max(0, Math.min(p.left, window.innerWidth - r.width));
  let top =Math.max(0, Math.min(p.top,  window.innerHeight - r.height));
  pop.style.left=left+'px'; pop.style.top=top+'px'; pop.style.right='auto'; pop.style.bottom='auto'; pop.style.transform='none';
}
function makePopupDraggable(pop, head, key){
  if(!head) return;
  head.style.cursor='move'; head.style.touchAction='none'; head.style.userSelect='none';
  head.addEventListener('pointerdown', e=>{
    if(e.target.closest('button')) return; // the close button, not a drag
    e.preventDefault(); e.stopPropagation();
    let r=pop.getBoundingClientRect();
    let startL=r.left, startT=r.top, px=e.clientX, py=e.clientY, w=r.width, h=r.height;
    pop.style.left=startL+'px'; pop.style.top=startT+'px'; pop.style.right='auto'; pop.style.bottom='auto'; pop.style.transform='none';
    try{ head.setPointerCapture(e.pointerId); }catch(_){} // synthetic/edge pointers may reject capture
    let move=ev=>{
      let nl=Math.max(0, Math.min(startL+(ev.clientX-px), window.innerWidth - w));
      let nt=Math.max(0, Math.min(startT+(ev.clientY-py), window.innerHeight - h));
      pop.style.left=nl+'px'; pop.style.top=nt+'px';
      (window.__popupPos=window.__popupPos||{})[key]={left:nl, top:nt};
    };
    let up=()=>{ head.removeEventListener('pointermove',move); head.removeEventListener('pointerup',up); };
    head.addEventListener('pointermove',move);
    head.addEventListener('pointerup',up);
  });
}

// ---- Formations + stances (js/commands.js FORMATIONS, set-formation / set-stance) ----
const STANCE_BTNS=[
  {stance:'aggressive', label:'Aggressive',   desc:'Attacks any enemy it sees and pursues.'},
  {stance:'defensive',  label:'Defensive',    desc:'Attacks nearby enemies but returns to its post.'},
  {stance:'standground',label:'Stand Ground', desc:'Holds position; attacks only what comes into range.'},
  {stance:'passive',    label:'No Attack',    desc:'Never attacks or retaliates.'},
];
const FORMATION_BTNS=[
  {key:'line',      label:'Line',      desc:'Ranks across the march: melee in front, archers behind, siege at the back.'},
  {key:'staggered', label:'Staggered', desc:'A line with double the gaps: siege splash finds fewer.'},
  {key:'box',       label:'Box',       desc:'Melee round the outside, archers and siege safe inside.'},
  {key:'flank',     label:'Flank',     desc:'The line split in two, a gap between the halves.'},
];
// The selection's formation when they all share one (unset is Line), else null.
function commonFormation(sel){ let f=s=>s.formation||'line'; return sel.every(s=>f(s)===f(sel[0]))?f(sel[0]):null; }
// A formation's little diagram: front ranks red, the rest blue, the march upward.
function formationSVG(k){
  const R=[], B=[], dot=(x,y,c)=>`<circle cx="${x}" cy="${y}" r="2.6" fill="${c}" stroke="#1a0d04" stroke-width="0.8"/>`;
  if(k==='line'){ for(let i=0;i<5;i++){ R.push([5+i*5,11]); B.push([5+i*5,19]); } }
  if(k==='staggered'){ for(let i=0;i<3;i++) R.push([5+i*10,10]); for(let i=0;i<2;i++) B.push([10+i*10,21]); }
  if(k==='box'){ for(const [x,y] of [[6,6],[15,6],[24,6],[24,15],[24,24],[15,24],[6,24],[6,15]]) R.push([x,y]); B.push([15,15]); }
  if(k==='flank'){ for(let i=0;i<2;i++){ R.push([4+i*5,11]); R.push([21+i*5,11]); B.push([4+i*5,19]); B.push([21+i*5,19]); } }
  return `<svg viewBox="0 0 30 30" width="100%" height="100%">${R.map(p=>dot(p[0],p[1],'#d6453a')).join('')}${B.map(p=>dot(p[0],p[1],'#3a78d6')).join('')}</svg>`;
}
function stanceBtn(sb, common, ids){
  let btn=document.createElement('div');btn.className='act-btn'+(common===sb.stance?' stance-on':'');
  btn.dataset.tipType='action'; btn.dataset.tipLabel=sb.label; btn.dataset.tipDesc=sb.desc;
  btn.innerHTML=`<div class="btn-emoji sprite-icon icon-stance-${sb.stance}"></div><div class="btn-label">${sb.label}</div>`;
  btn.onclick=()=>{ if(gameOver)return; submitCommand({kind:'set-stance',unitIds:ids,stance:sb.stance}); };
  return btn;
}
function formationBtn(fb, cf, ids){
  let btn=document.createElement('div');btn.className='act-btn'+(cf===fb.key?' stance-on':'');
  btn.dataset.tipType='action'; btn.dataset.tipLabel=fb.label+' Formation'; btn.dataset.tipDesc=fb.desc;
  btn.innerHTML=`<div class="btn-emoji form-ico">${formationSVG(fb.key)}</div><div class="btn-label">${fb.label}</div>`;
  btn.onclick=()=>{ if(gameOver)return; submitCommand({kind:'set-formation',unitIds:ids,formation:fb.key}); };
  return btn;
}
// The Formation popup (mobile skin, two or more units): the four formations over the four stances (siege in it: formations alone),
// the selection's own lit. Open while window.__formPopupOpen and an own army selection lasts; rebuilt as commands land (updateUI → refreshFormPopup).
function refreshFormPopup(){
  let pop=byId('form-popup');
  let sel=selected.filter(s=>s&&s.type==='unit'&&s.team===myTeam&&s.hp>0&&formsUp(s)), stances=sel.every(isSoldierUnit);   // (siege: formations alone)
  let fits=sel.length>1 && sel.length===selected.length;   // (one soldier: its stances sit on the bar)
  let ok=!isClassicUI && !gameOver && window.__formPopupOpen && fits;
  if(!ok){ if(window.__formPopupOpen && !fits) window.__formPopupOpen=false; if(pop) pop.style.display='none'; return; }
  if(!pop){ pop=document.createElement('div'); pop.id='form-popup'; document.body.appendChild(pop); }
  pop.style.display='';
  let ids=sel.map(s=>s.id), cf=commonFormation(sel), st=s=>(s.order&&s.order.kind==='scout')?'auto':(s.stance||'aggressive'), cs=sel.every(s=>st(s)===st(sel[0]))?st(sel[0]):null;   // (auto-scouting: its own tile lit, no stance — the bar's posture rule)
  pop.innerHTML=`<div class="form-popup-head"><span>Formation</span><button type="button" class="form-popup-x">✕</button></div><div class="form-row"></div>`+(stances?`<div class="form-popup-sub">Stance</div><div class="form-row"></div>`:'');
  pop.querySelector('.form-popup-x').onclick=()=>{ window.__formPopupOpen=false; updateUI(); };
  let rows=pop.querySelectorAll('.form-row');
  FORMATION_BTNS.forEach(fb=>rows[0].appendChild(formationBtn(fb, cf, ids)));
  if(stances) STANCE_BTNS.forEach(sb=>rows[1].appendChild(stanceBtn(sb, cs, ids)));
  applyPopupPos(pop, 'form'); makePopupDraggable(pop, pop.querySelector('.form-popup-head'), 'form');
}

// Re-tapping an already-SELECTED Market reopens a dismissed exchange popup
// — clicking the building again is the natural "show me the trade screen"
// gesture, and since the selection doesn't change, no rebuild fires to do
// it implicitly. Called from the canvas tap (js/input.js) and the HUD
// selection tile. No-op in classic (inline exchange) and for anything
// that isn't an own completed Market.
function maybeReopenMktPopup(ent){
  if(isClassicUI || !ent || ent.type!=='building' || ent.btype!=='MARKET'
    || !ent.complete || ent.team!==myTeam) return;
  window.__mktPopupHidden=false;
  refreshMktPopup(ent);
}

// True when every selected thing is an own military unit that can take a
// Guard Position flag — the same eligibility filter execGuard applies
// deterministically (js/commands.js). Rams count: they never auto-engage,
// but holding a spot is a valid order for them.
function allGuardable(sel){
  // Delegates to guardEligible (js/commands.js, same global scope) — the
  // single eligibility filter, so the button can never drift from what
  // execGuard actually accepts.
  return sel.length>0 && sel.every(s=>s.team===myTeam&&guardEligible(s));
}

// Container-first Garrison "load mode" button (TC/tower/ram). Arming sets the
// viewer-local window.settingGarrison; subsequent taps (garrisonLoadTap,
// js/input.js) send units in until Done. Shown for a selected own container
// with free seats; toggles Garrison<->Done while armed on THIS container.
function appendGarrisonLoadBtn(act, container){
  let armed = window.settingGarrison === container.id;
  let btn=document.createElement('div');
  // Highlighted while load mode is active; NO "Done" state — stop by pressing
  // the return arrow (deselectAll clears settingGarrison), not this button.
  btn.className='act-btn'+(armed?' stance-on':'');
  btn.dataset.tipType='action';
  btn.dataset.tipLabel='Garrison';
  btn.dataset.tipDesc='Tap this, then tap units to send them inside for shelter (archers add arrows). Use Ungarrison to send them back out.';
  btn.innerHTML=`<div class="btn-emoji sprite-icon icon-garrison-in"></div><div class="btn-label">Garrison</div>`;
  btn.onclick=()=>{
    if(gameOver)return;
    window.settingGarrison = container.id; // arm (idempotent); stop via the return arrow
    if(typeof showMsg==='function') showMsg('Tap units to garrison — press the return arrow when done');
    updateUI();
  };
  act.appendChild(btn);
}

// Ungarrison-ALL button: releases everyone inside a container at once (vs the
// per-unit eject in the garrison grid). Shown for a loaded container.
function appendGarrisonEjectBtn(act, container){
  let btn=document.createElement('div');
  btn.className='act-btn';
  btn.dataset.tipType='action';
  btn.dataset.tipLabel='Ungarrison';
  btn.dataset.tipDesc='Send everyone inside back out.';
  btn.innerHTML=`<div class="btn-emoji sprite-icon icon-garrison-out"></div><div class="btn-label">Ungarrison</div>`;
  btn.onclick=()=>{
    if(gameOver)return;
    submitCommand({kind:'eject-garrison', bldgId:container.id, all:true});
  };
  act.appendChild(btn);
}

// Villager task -> resource carried, used by the selection card, the tile
// tooltip and the topbar villager counts alike.
const TASK_RES = { chop: 'wood', mine_gold: 'gold', mine_stone: 'stone', forage: 'food', farm: 'food' };

// THE skin-detection signal — everything in this file keys off this one
// binding (page-shell.js sets both window.UI_VARIANT and the body class
// from the same value; checking them interchangeably invited the two
// mechanisms to disagree on a page that sets only one).
let isClassicUI = document.body.classList.contains('classic-ui');

// ---- Stat-chip formatting: ONE place for the ⚔️/🏹/🛡️/🏃 chips and the
// TC/tower arrow numbers. Three consumers render these — the train-button
// tooltip (descriptorForActBtn), the selection-tile tooltip
// (descriptorForSelTile) and the classic info card (updateUI) — and they
// must always show the same numbers for the same thing. ----
// labeled=true spells the stats out as words ("⚔️ Attack 5") — the classic
// selection card has the room and reads friendlier; tooltips and the mobile
// card keep the compact emoji-only form (default).
function unitStatChips(u, labeled){
  const chips = [];
  const L = labeled ? {atk:'Attack ', range:'Range ', armor:'Armor ', speed:'Speed '} : {atk:'', range:'', armor:'', speed:''};
  if (u.atk > 0) chips.push(`⚔️ ${L.atk}${u.atk}`);
  if (u.range > 0) chips.push(`🏹 ${L.range}${u.range}`);
  if (u.armor && (u.armor.m > 0 || u.armor.p > 0)) chips.push(`🛡️ ${L.armor}${u.armor.m}/${u.armor.p}`);
  if (u.speed > 0) chips.push(`🏃 ${L.speed}${u.speed.toFixed(2)}`);
  return chips;
}
// A building's attack: the TC's and towers' arrows, the barracks' yard guard (melee: no range — guard: true); null for
// everything else. TC has no atk/range in BLDGS (its literals live here), towers read their own entry.
function buildingArrowStats(btype, team = myTeam){
  if (btype === 'BARRACKS') return { atk: barracksGuardAtk(team), range: null, guard: true };
  if (!firesArrows(btype)) return null;
  if (btype === 'TC') return { atk: 5, range: 6 };
  return { atk: BLDGS[btype].atk, range: BLDGS[btype].range };
}

// Units whose LOOK changes with age get age-specific icon cells. Falls
// back to the base key for missing ages. Militia's BASE cell (row 0,
// col 1: plain peasant swordsman, no shield) is the Dark look — matching
// the in-game render, where the shield/helm only appear from Feudal on
// (js/render-units.js) — and the round-shield cell is the Feudal look.
const AGE_ICON_VARIANTS = {
  militia:  {1:'militia-feudal', 2:'militia-castle'},
  spearman: {2:'spearman-castle'},
  archer:   {2:'archer-castle'},
  scout:    {2:'scout-castle'},
  // Town Center portrait by age: Dark = wooden, Feudal = stone, Castle = the
  // fortified blue-tent keep. Every age is mapped to an age-suffixed cell —
  // there is no bare "TC" icon cell (see SPRITE_CELLS in page-shell.js).
  TC:       {0:'TC-dark', 1:'TC-feudal', 2:'TC-castle'},
  // Watch Tower by age (Feudal+; Dark has none — that's PTOWER). WT- cells.
  TOWER:    {1:'WT-feudal', 2:'WT-castle'},
  // Home button = the current age's Town Center top (keep + flag). Base
  // 'home' cell is the fallback when teamAge is unknown (pre-match).
  home:     {0:'home-dark', 1:'home-feudal', 2:'home-castle'},
};
// Cost rendered as mini resource-icon+number chips overlaid on the action
// button. Desktop keeps costs in the hover tooltip (.cost is display:none
// there so icons stay big); coarse-pointer devices show the chips instead,
// because touch has no hover tooltip and costs were simply invisible on
// mobile. CSS: .cost-chips in styles.css.
function costChips(cost, extraCls){
  const CLS = { f:'food', w:'wood', g:'gold', s:'stone' };
  return '<span class="cost cost-chips' + (extraCls ? ' ' + extraCls : '') + '">' + Object.entries(cost||{})
    .map(([k,v])=>`<span class="cost-chip"><span class="res-mini-icon icon-${CLS[k]||k}"></span>${v}</span>`)
    .join('') + '</span>';
}

function iconKey(type, team = myTeam){
  let v = AGE_ICON_VARIANTS[type];
  let k = v && teamAge ? v[teamAge[team]] : null;
  return k || type;
}
// window.bellRinging is per-team ([team 0, team 1]), maintained by
// ringTownBell/soundAllClear in js/logic.js. In single-player team 1 is the
// AI's bell; in multiplayer it's the guest's own.
function myBellActive(){
  return !!(window.bellRinging && window.bellRinging[myTeam]);
}

// Classic-only HP slot under the portrait (see #sel-hp in page-shell.js).
// Mobile keeps the HP block inline in #sel-details and never fills this.
function setSelHp(html){
  let el=byId('sel-hp');
  if(el) el.innerHTML=html;
}

// Character mode's corner button (#eye-btn, beside idle/bell/home): a drawn eye, not the emoji.
const EYE_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.5 12S6 6 12 6s9.5 6 9.5 6-3.5 6-9.5 6S2.5 12 2.5 12z" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"/><circle cx="12" cy="12" r="3.3" fill="currentColor"/></svg>';
function eyeBtnClick(){
  let inEyes = window.povEyesUnit ? window.povEyesUnit() : null;
  if (inEyes != null) window.povEyes(inEyes);                                                     // out
  else if (selected.length === 1 && selected[0].type === 'unit') window.povEyes(selected[0].id);  // in
  updateUI();
}
// The 2D/3D switch (#view-btn): one tap, the same switch as Settings → View. Not offered in character mode, which is 3D by nature.
function viewBtnClick(){ if (window.setViewMode) setViewMode(povWorld() ? '2d' : '3d'); refreshViewBtn(); }
// The ride countdown: up for as long as the viewer's team has the dragon; a tap selects it and goes to it.
function myDragon(){ return entities.find(e => e.utype === 'dragon' && e.rideLeft !== undefined && e.team === myTeam); }
function refreshDragonTimer(){
  const el = byId('dragon-timer'); if (!el) return;
  const d = gameStarted ? myDragon() : null, key = d ? dragonRideSeconds(d) : -1;
  if (el._key === key) return; el._key = key;
  el.style.display = d ? '' : 'none'; if (!d) return;
  byId('dragon-timer-text').textContent = 'Dragon  ' + Math.floor(key / 60) + ':' + String(key % 60).padStart(2, '0');
  byId('dragon-timer-fill').style.width = Math.min(100, d.rideLeft / DRAGON_RIDE * 100) + '%';
  el.classList.toggle('ending', key <= 10);
}
function dragonTimerClick(){ const d = myDragon(); if (!d) return; selected = [d]; jumpCameraToTile(d.x, d.y); }
function refreshViewBtn(){
  let btn = byId('view-btn'); if (!btn) return;
  let on = gameStarted && !gameOver && !!window.setViewMode && !(window.povEyesUnit && povEyesUnit() != null);
  let to = on ? (povWorld() ? '2D' : '3D') : '';
  if (btn._to === to) return;
  btn._to = to;
  btn.style.display = on ? 'flex' : 'none';
  btn.firstChild.textContent = to;
  btn.dataset.tipLabel = 'Switch to ' + to;
  btn.dataset.tipDesc = to === '3D' ? 'See the world in 3D.' : 'Return to the 2D map.';
}
function setPortraitIcon(port, key, fallbackEmoji){
  [...port.classList].filter(c=>c==='sprite-icon'||c.startsWith('icon-')).forEach(c=>port.classList.remove(c));
  if (SPRITE_ICON_KEYS.has(key)) {
    // The sprite renders on an INNER layer (clipper > img) instead of the
    // tile's own background: skins can then ZOOM the img past the sheet
    // cell's baked-in empty margins (the clipper crops the spill) without
    // touching the tile's border/box. Mobile leaves it unscaled.
    port.textContent='';
    let s=document.createElement('div');
    s.className='tile-sprite';
    s.innerHTML='<div class="tile-sprite-img sprite-icon icon-'+key+'"></div>';
    port.appendChild(s);
  } else {
    port.textContent = fallbackEmoji || '';
  }
}



// Whose selection this is, when it is not yours: name in their colour + Ally/Enemy.
function refreshSelOwner(){
  let el = byId('sel-owner'); if (!el) return;
  let t = (gameStarted && !gameOver && selected.length && selected.every(s => s.team === selected[0].team)) ? selected[0].team : -1;
  if (t === myTeam || !isPlayerTeam(t)) t = -1;
  if (el._team === t) return;
  el._team = t;
  show(el, t >= 0, 'flex');
  byId('sel-info').classList.toggle('has-owner', t >= 0);
  if (t < 0) return;
  el.textContent = '';
  let name = document.createElement('div'); name.className = 'so-name';
  let sw = document.createElement('span'); sw.className = 'pl-sw'; sw.style.background = teamColor(t);
  let nm = document.createElement('b'); nm.textContent = teamName(t);
  name.append(sw, nm);
  let rel = document.createElement('div'); rel.className = 'so-rel ' + (sameSide(t, myTeam) ? 'ally' : 'enemy');
  rel.textContent = (isPlayerTeam(myTeam) ? (sameSide(t, myTeam) ? 'Ally' : 'Enemy') : 'Player') + (seatHasPerson(t) ? '' : ' · AI');
  el.append(name, rel);
}

// AoE2-style score from what a team has standing: a tenth of the cost of its
// living units, finished buildings, researched techs and ages. Viewer-only.
function teamScores(){
  const worth = c => c ? (c.f || 0) + (c.w || 0) + (c.g || 0) + (c.s || 0) : 0;
  let sum = Array.from({length: NUM_TEAMS}, () => 0);
  for (let e of entities) {
    if (!isPlayerTeam(e.team) || !(e.hp > 0)) continue;
    if (e.type === 'unit') sum[e.team] += worth(UNITS[e.utype] && UNITS[e.utype].cost);
    else if (e.type === 'building' && e.complete) sum[e.team] += worth(BLDGS[e.btype] && BLDGS[e.btype].cost);
  }
  for (let t = 0; t < NUM_TEAMS; t++) {
    for (let k in UPGRADES) if (hasUpgrade(t, k)) sum[t] += worth(UPGRADES[k].cost);
    for (let a = 1; a <= (teamAge ? teamAge[t] : 0); a++) sum[t] += worth(AGES[a].cost);
  }
  return sum.map(v => Math.floor(v / 10));
}

const PL_AGE_MARK = ['I', 'II', 'III', 'IV'];
let plOpen = null, plKey = '', plNextAt = 0;
function playerListOpen(){
  if (plOpen === null) {
    let v = null; try { v = localStorage.getItem('aoePlayerList'); } catch (e) {}
    plOpen = v !== null ? v === '1' : (window.innerWidth >= 700 && window.innerHeight >= 600);
  }
  return plOpen;
}
function togglePlayerList(){
  plOpen = !playerListOpen(); plKey = ''; plNextAt = 0;
  try { localStorage.setItem('aoePlayerList', plOpen ? '1' : '0'); } catch (e) {}
  refreshPlayerList();
}
// One row per player, my side first; rebuilt at most once a second and only when a row changes.
function refreshPlayerList(){
  let box = byId('player-list'); if (!box) return;
  // (not in a scenario: its instruction card owns this corner)
  if (!gameStarted || !teamControllers || scenarioScript) {
    if (box.style.display !== 'none') { box.style.display = 'none'; document.body.classList.remove('pl-open'); }
    plKey = ''; return;
  }
  let now = performance.now();
  if (now < plNextAt) return;
  plNextAt = now + 1000;
  let open = playerListOpen(), scores = teamScores();
  let away = typeof missingSeats !== 'undefined' ? missingSeats : [];
  let mine = isPlayerTeam(myTeam) ? allianceOf(myTeam) : -1;
  let rows = Array.from({length: NUM_TEAMS}, (_, t) => t).sort((a, b) =>
    ((allianceOf(a) === mine ? 0 : 1) - (allianceOf(b) === mine ? 0 : 1)) || (allianceOf(a) - allianceOf(b)) || (a - b));
  let sides = [...new Set(rows.map(allianceOf))];
  let key = open + '|' + rows.map(t => [t, teamName(t), teamColor(t), teamAge ? teamAge[t] : 0, scores[t],
    defeatedTeams && defeatedTeams[t] ? 1 : 0, seatHasPerson(t) ? 1 : 0, away.includes(t) ? 1 : 0].join(':')).join('|');
  box.style.display = '';
  if (key === plKey) return;
  plKey = key;
  box.classList.toggle('collapsed', !open);
  document.body.classList.toggle('pl-open', open);
  byId('pl-title').textContent = open ? 'Players' : 'Players ' + NUM_TEAMS;
  let body = byId('pl-body'); body.textContent = '';
  if (!open) return;
  const cell = (cls, text) => { let s = document.createElement('span'); s.className = cls; if (text !== undefined) s.textContent = text; return s; };
  let last = -1;
  for (let t of rows) {
    let row = document.createElement('div');
    row.className = 'pl-row' + (t === myTeam ? ' me' : '') + (defeatedTeams && defeatedTeams[t] ? ' out' : '')
      + (last >= 0 && allianceOf(t) !== last ? ' gap' : '');
    last = allianceOf(t);
    let sw = cell('pl-sw'); sw.style.background = teamColor(t);
    let tag = away.includes(t) ? 'away' : !seatHasPerson(t) ? 'AI' : '';
    row.append(sw, cell('pl-side', sides.indexOf(allianceOf(t)) + 1), cell('pl-name', teamName(t)));
    if (tag) row.append(cell('pl-tag', tag));
    row.append(cell('pl-age', PL_AGE_MARK[teamAge ? teamAge[t] : 0]), cell('pl-score', scores[t]));
    body.append(row);
  }
}

function updateUI(){
  refreshPlayerList();
  refreshViewBtn(); refreshDragonTimer();
  // resourceStore(myTeam): team 0's `res` for the host/single-player, or
  // `aiRes` for a multiplayer guest playing team 1 — so the topbar shows
  // whichever side THIS browser tab actually controls.
  let myResources = resourceStore(myTeam);
  let currentFood = Math.floor(myResources.food);
  let currentWood = Math.floor(myResources.wood);
  let currentGold = Math.floor(myResources.gold);
  let currentStone = Math.floor(myResources.stone);
  // Pop cap/used likewise computed for myTeam rather than the team-0-only
  // popUsed/popCap globals (those stay as team-0-specific caches refreshed
  // by refreshPopulationCounts() each tick — teamPopUsed/teamPopCap are
  // pure functions over `entities`, safe to call directly for any team).
  let myPopUsed = teamPopUsed(myTeam);
  let myPopCap = teamPopCap(myTeam);

  // Home button reflects the current age's Town Center (top-half keep icon).
  // Cheap: only rewrite the class when the age variant actually changes.
  let homeIconEl = document.querySelector('#home-btn .sprite-icon');
  if (homeIconEl) {
    let hk = 'icon-' + iconKey('home');
    if (!homeIconEl.classList.contains(hk)) homeIconEl.className = 'btn-emoji sprite-icon ' + hk;
  }

  // Calculate idle villagers count
  let idleVils = entities.filter(e => e.team === myTeam && e.type === 'unit' && e.utype === 'villager' && !e.task && !e.target && !e.garrisonedIn && e.path.length === 0);
  let currentIdleCount = idleVils.length;

  // Count of my villagers currently ASSIGNED to each resource, for the topbar
  // indicator. This keys off the persistent assignment, not transient state, so
  // the number holds steady while a villager walks to/from a drop-off rather
  // than flickering. A gatherer's assignment lives in e.task; while it's making
  // a drop-off run e.task is 'return' and the real job is stashed in e.prevTask.
  // Only the final return after its resource is gone has no prevTask — there we
  // fall back to the load in hand so it still counts until it goes idle.
  // Sheep are the exception: hunting isn't a gather task at all, it's driven by
  // e.target pointing at a sheep/sheep_carcass (task stays null), so we detect
  // that separately — otherwise shepherds flickered in and out of the food count
  // as they cycled between eating (no task) and returning (task 'return').
  let vilRes = {food:0, wood:0, gold:0, stone:0};
  for (let e of entities) {
    if (e.team === myTeam && e.type === 'unit' && e.utype === 'villager') {
      let r = e.task === 'return'
        ? (TASK_RES[e.prevTask] || (e.carrying > 0 ? e.carryType : null))
        : TASK_RES[e.task];
      if (!r && e.target != null) {
        let t = entitiesById.get(e.target);
        if (t && (t.utype === 'sheep' || t.utype === 'sheep_carcass')) r = 'food';
      }
      if (r && vilRes[r] !== undefined) vilRes[r]++;
    }
  }
  
  // Selection key
  let currentSelListKey = selected.map(s => s.id).join(',');
  if (currentSelListKey !== (window.lastSelListKey || '')) {
    window.currentVillagerMenu = 'main';
    window.lastSelListKey = currentSelListKey;
  }
  
  // Selected detail key
  let currentSelectionDetails = '';
  if (selected.length > 0) {
    let e = selected[0];
    currentSelectionDetails = `${e.id}:${e.hp}:${e.maxHp}:${e.complete ? 1 : 0}:${e.buildProgress || 0}`;
    // Research state (target only, NOT tick — tick changes every frame), so the
    // strip rebuilds the instant research starts/ends on the selected building:
    // train buttons grey out (paused) and the research grid refreshes. Covers any
    // researching building (TC age-up, Barracks tech), not just the TC's ageKey.
    if (e.type === 'building') currentSelectionDetails += ':r' + (e.research ? e.research.target : '-');
    // Gate lock state, so the Lock/Unlock button label flips the instant the
    // toggle lands (the button is derived from selected gates' .locked).
    if (e.type === 'building' && isGateBtype(e.btype)) currentSelectionDetails += ':gl' + selected.filter(s => s.locked).length;
    // Auto Scout state, so the toggle button label flips the instant it lands.
    if (e.utype === 'villager') currentSelectionDetails += ':tc' + (teamHasTC(myTeam) ? 1 : 0);   // (the build menu offers a Town Center with none standing)
    if (e.utype === 'dragon' && e.rideLeft !== undefined) currentSelectionDetails += ':ride' + dragonRideSeconds(e);
    if (e.type === 'unit' && e.utype === 'scout') currentSelectionDetails += ':as' + selected.filter(s => s.order && s.order.kind === 'scout').length;
    // Stance, so the highlighted stance button moves the instant a set-stance
    // command lands. This is the COARSE gate (updateUI early-returns unless
    // stateChanged) — the selKey below then rebuilds the strip. Both need it.
    if (e.type === 'unit') currentSelectionDetails += ':st' + selected.filter(s => s.type === 'unit').map(s => (s.stance || '-') + (s.formation || '')).join('.');
    if (e.type === 'unit') currentSelectionDetails += ':fp' + (window.__formPopupOpen ? 1 : 0);   // (the Formation popup opened or closed)
    // Guard state (posture highlight): whether each unit holds a post, so the
    // Guard tile lights/unlights the instant a guard or stance command lands.
    if (e.type === 'unit') currentSelectionDetails += ':gd' + selected.filter(s => s.type === 'unit').map(s => (s.order && GUARD_ORDER_KINDS.has(s.order.kind)) ? 1 : 0).join('');
    if (e.queue) {
      // Structural signature only (queue contents), NOT trainTick: progress
      // changes every tick, and keying on it rebuilt the whole details panel
      // 30+ times a second — destroying the clickable queue slots under the
      // cursor (flashing hover, eaten cancel clicks). Live progress is
      // patched onto the stable DOM below instead.
      currentSelectionDetails += `:${e.queue.join(',')}`;
    }
    // Target-driven work (sheep harvesting) has no task, so key on task OR
    // target OR a carried load — otherwise the card wouldn't refresh as a
    // butcher's food count ticks up.
    if (e.task || e.target || e.carrying) {
      currentSelectionDetails += `:${e.task}:${e.carrying || 0}:${e.target || e.buildTarget || (e.order && e.order.id) || 0}`;
    }
    let b = BLDGS[e.btype];
    if (b && b.isFarm) {
      let tr = (map[e.y] && map[e.y][e.x]) ? map[e.y][e.x].res : 0;
      currentSelectionDetails += `:${tr}`;
    }
    // Market exchange prices are global and drift when ANY player trades —
    // fold them into the dirty key so a selected Market's price labels (and
    // the buy costs feeding affordability) refresh when this team trades.
    if (e.btype === 'MARKET' && e.complete) {
      let mp = marketPricesFor(myTeam);
      currentSelectionDetails += `:mkt${mp.food}_${mp.wood}_${mp.stone}`;
    }
    // Prepaid-reseed count: consuming a prepaid reseed moves no resources
    // (they were spent at prepay time), so the Mill's badge and card line
    // need the count in the dirty key explicitly.
    if (e.btype === 'MILL' && e.complete) {
      currentSelectionDetails += `:pf${resourceStore(myTeam).prepaidFarms || 0}`;
    }
    // Include camera-lock state so toggling it (which changes no other
    // tracked field) still passes the dirty-state check below and refreshes
    // the '.cam-locked' portrait indicator immediately.
    currentSelectionDetails += `:cam${window.cameraFollowId === e.id ? 1 : 0}`;
    // Multi-select renders a live per-unit HP bar for every selected unit
    // (not just selected[0]), so the dirty check needs all of their HP too.
    if (selected.length > 1) {
      currentSelectionDetails += ':grid' + selected.map(s => s.id + '_' + s.hp).join(',');
    }
    // Garrison grid on a selected building — needs members + their HP in the
    // dirty key so the panel refreshes as units enter/leave/heal.
    if (selected.length === 1 && e.garrison && e.garrison.length > 0) {
      currentSelectionDetails += ':gar' + e.garrison.map(id => {
        let u = entitiesById.get(id);
        return u ? id + '_' + u.hp : id;
      }).join(',');
    }
  }

  // Initialize dirty state tracker if not present
  if (!window.lastUIState) {
    window.lastUIState = {
      food: -1, wood: -1, gold: -1, stone: -1,
      popUsed: -1, popCap: -1, idleCount: -1,
      gameOver: null, gameStarted: null, selectedKey: null,
      selectionDetails: null, placing: null, currentVillagerMenu: null, undoAvail: false, eyesUnit: null,
      settingRally: null
    };
  }

  // Age signal for the dirty check: current age index + whether a Town Center
  // is advancing the age (and toward what) — so the age crest and the idle-box
  // age display both refresh on advance/start/cancel. Age-up lives at the TC
  // (numeric research target); tech buildings host UPGRADES only.
  let myAgeUpBldg = (teamAge && isPlayerTeam(myTeam))
    ? entities.find(en => en.team === myTeam && en.btype === 'TC' && en.research && typeof en.research.target === 'number') : null;
  let ageKey = (teamAge && isPlayerTeam(myTeam))
    ? teamAge[myTeam] + ':' + (myAgeUpBldg ? myAgeUpBldg.research.target : '-') : '';

  let lu = window.lastUIState;
  let undoNow = typeof window.undoAvailable==='function' && window.undoAvailable();
  let eyesNow = window.povEyesUnit ? window.povEyesUnit() : null;   // character mode on/off (the corner eye button)
  let stateChanged = (
    currentFood !== lu.food || currentWood !== lu.wood ||
    currentGold !== lu.gold || currentStone !== lu.stone ||
    myPopUsed !== lu.popUsed || myPopCap !== lu.popCap ||
    currentIdleCount !== lu.idleCount || gameOver !== lu.gameOver ||
    gameStarted !== lu.gameStarted || currentSelListKey !== lu.selectedKey ||
    currentSelectionDetails !== lu.selectionDetails || placing !== lu.placing ||
    window.currentVillagerMenu !== lu.currentVillagerMenu ||
    !!window.settingRally !== !!lu.settingRally ||
    !!window.settingGuard !== !!lu.settingGuard ||
    window.settingGarrison !== lu.settingGarrison ||
    myBellActive() !== !!lu.bellActive ||
    ageKey !== lu.ageKey ||
    // Undo availability is computed BELOW the gate (it feeds selKey), so it
    // has to be part of the dirty check too — otherwise the Undo arrow only
    // appears when something ELSE happens to dirty the HUD. A placement's
    // foundation arrives a few ticks after the click (lockstep delay), so
    // without this the button never showed for "send a villager to build".
    undoNow !== !!lu.undoAvail ||
    eyesNow !== lu.eyesUnit
  );

  // Live training-progress patch: runs every frame on the EXISTING DOM (bar
  // width only), so the interactive buttons are never rebuilt mid-hover/
  // mid-click. The fill lives ON the active unit's train button (same
  // anatomy as the Advance Age research fill below). Full rebuilds happen
  // only on structural changes via the dirty key above.
  if (selected.length === 1 && selected[0].queue && selected[0].queue.length > 0) {
    let u = UNITS[selected[0].queue[0]];
    if (u) {
      let pct = Math.floor(selected[0].trainTick / trainDurationFor(selected[0].team, selected[0].queue[0]) * 100);
      // querySelectorAll: the fill lives on the train button, and (classic
      // skin) the front queue slot's darkness veil drains as it trains.
      document.querySelectorAll('#actions .training-active .btn-progress-fill')
        .forEach(fill => { fill.style.width = pct + '%'; });
      document.querySelectorAll('#sel-queue .queue-slot .train-veil')
        .forEach(veil => { veil.style.height = (100 - pct) + '%'; });
    }
  }
  // Same live patch for the research fill (age-up Advance button OR
  // an active tech cell — both carry .research-progress-fill) — smooth every
  // frame; the buttons themselves only rebuild on structural changes. target
  // is a numeric age index OR a string tech key.
  if (selected.length === 1 && selected[0].research) {
    let r = selected[0].research;
    let rt = researchDurationFor(selected[0].team, r.target);
    let pct = (r.tick / rt * 100).toFixed(1) + '%';
    document.querySelectorAll('#actions .research-progress-fill').forEach(fill => { fill.style.width = pct; });
  }

  if (!stateChanged) return;

  // Update cached state
  lu.food = currentFood;
  lu.wood = currentWood;
  lu.gold = currentGold;
  lu.stone = currentStone;
  lu.popUsed = myPopUsed;
  lu.popCap = myPopCap;
  lu.idleCount = currentIdleCount;
  lu.gameOver = gameOver;
  lu.gameStarted = gameStarted;
  lu.selectedKey = currentSelListKey;
  lu.selectionDetails = currentSelectionDetails;
  lu.placing = placing;
  lu.currentVillagerMenu = window.currentVillagerMenu;
  lu.undoAvail = undoNow;
  lu.eyesUnit = eyesNow;
  lu.settingRally = !!window.settingRally;
  lu.settingGuard = !!window.settingGuard;
  lu.settingGarrison = window.settingGarrison;
  lu.bellActive = myBellActive();
  lu.ageKey = ageKey;

  // Perform actual DOM updates
  byId('r-food').textContent=currentFood;
  byId('r-wood').textContent=currentWood;
  byId('r-gold').textContent=currentGold;
  byId('r-stone').textContent=currentStone;
  for (let k of ['food','wood','gold','stone']) {
    let el = byId('rv-'+k);
    if (!el) continue;
    let n = vilRes[k];
    // Box always reserves its space (CSS toggles visibility, not display), so
    // the resource numbers never shift when villagers move on/off a resource.
    el.classList.toggle('on', n > 0);
    if (n > 0) el.textContent = n;
  }
  let popEl = byId('r-pop');
  if (popEl) popEl.textContent = `${myPopUsed}/${myPopCap}`;
  let ageEl = byId('r-age');
  if (ageEl && teamAge) {
    let crest = ageEl.parentElement.querySelector('.res-icon');
    if (crest) crest.className = 'res-icon sprite-icon icon-age-' + AGES[teamAge[myTeam]].key;
    ageEl.textContent = myAgeUpBldg
      ? `→ ${AGES[myAgeUpBldg.research.target].name.replace(' Age','')}…`
      : AGES[teamAge[myTeam]].name.replace(' Age','');
    ageEl.parentElement.title = myAgeUpBldg
      ? 'Advancing to the ' + AGES[myAgeUpBldg.research.target].name + ' — researching at the Town Center.'
      : 'Your current age. Advance at the Town Center to unlock new units and buildings.';
  }
  
  let bellBtn = byId('bell-btn');
  if(bellBtn) {
    if(gameStarted && !gameOver) {
      bellBtn.style.display = 'flex';
      bellBtn.innerHTML = '<span class="btn-emoji sprite-icon icon-bell"></span>';
      bellBtn.classList.toggle('bell-active', myBellActive());
      bellBtn.dataset.tipLabel = 'Town Bell';
      bellBtn.dataset.tipDesc = myBellActive()
        ? 'Bell is ringing — villagers are hiding in Town Centers and towers. Click to sound the all clear.'
        : 'Ring the town bell: all villagers run to garrison in the nearest Town Center or tower.';
    } else {
      bellBtn.style.display = 'none';
    }
  }

  // Character mode's corner button: there whenever it can act — a single unit selected (in), or you're in character
  // mode (out, lit green) even after the selection moved on, so the way back is always one tap.
  let eyeBtn = byId('eye-btn');
  if(eyeBtn) {
    let inEyes = window.povEyesUnit ? window.povEyesUnit() : null;
    let one = selected.length===1 && selected[0].type==='unit' && selected[0].hp>0 ? selected[0] : null;
    let show = gameStarted && !gameOver && !!window.povEyes && (inEyes!=null || !!one);
    eyeBtn.style.display = show ? 'flex' : 'none';
    if (show) {
      if (!eyeBtn.firstChild) eyeBtn.innerHTML = '<span class="btn-emoji">' + EYE_SVG + '</span>';
      eyeBtn.classList.toggle('eye-on', inEyes!=null);
      eyeBtn.dataset.tipLabel = 'Character mode';
      eyeBtn.dataset.tipDesc = inEyes!=null ? 'Leave character mode and return to the map (Esc).' : 'Follow the selected unit in 3D from right behind it — steer your own with W/A/S/D, zoom in for its eyes.';
    }
  }

  let idleBtn = byId('idle-btn');
  if(idleBtn) {
    if(currentIdleCount > 0) {
      idleBtn.style.display = 'flex';
      idleBtn.innerHTML = `<span class="btn-emoji sprite-icon icon-idle"></span><div class="idle-badge">${currentIdleCount}</div>`;
      idleBtn.classList.add('idle-active');
      idleBtn.dataset.tipLabel = 'Idle Villager';
      idleBtn.dataset.tipDesc = `${currentIdleCount} villager${currentIdleCount>1?'s are':' is'} idle. Click to select and cycle through them; double-click for all of them.`;
    } else {
      idleBtn.style.display = 'none';
      idleBtn.classList.remove('idle-active');
    }
  }

  let act=byId('actions');
  let selKey=currentSelListKey+':'+placing+':'+(window.currentVillagerMenu||'main')+':'+currentIdleCount+':'+!!window.settingRally+':'+!!window.settingGuard
    +':u'+(undoNow?1:0)
    +':'+myBellActive()+':'+(selected[0]&&selected[0].garrison?selected[0].garrison.length:0)
    +':garr'+(window.settingGarrison||0)
    // age + research flip which buttons EXIST (locked ones are hidden, wall/
    // gate slots upgrade to stone at Feudal, the tech list changes) —
    // the panel must rebuild then. Fold the selected building's research TARGET
    // (not just a bool: tech→tech switches) and the team's researched-tech
    // bitmask (a tech completing anywhere drops it / reveals its successor).
    +':'+(teamAge?teamAge[myTeam]:0)+':'+(selected[0]&&selected[0].research?selected[0].research.target:'-')
    +':tech'+(teamTechs&&isPlayerTeam(myTeam)?teamTechs[myTeam]:0)
    // State the buttons DISPLAY that can change while the selection stays
    // put: the training queue (count badges + which button hosts the
    // progress fill), the Mill's banked-reseed badge, and market prices
    // (exchange labels + buy costs). Without these, queueing a unit didn't
    // show its badge until the building was re-selected.
    +':'+(selected[0]&&selected[0].queue?selected[0].queue.join('.'):'')
    // Auto Scout state: the button EXISTS only while some selected scout
    // isn't auto-scouting, so the strip must rebuild when the command lands.
    +':as'+selected.filter(s=>s.type==='unit'&&s.order&&s.order.kind==='scout').length
    // Stance: the highlighted stance button must refresh when a set-stance
    // command lands (the button set is fixed, but which one is `stance-on`
    // changes). Fold the selection's stances into the key.
    +':st'+selected.filter(s=>s.type==='unit').map(s=>(s.stance||'-')+(s.formation||'')).join('.')
    +':fp'+(window.__formPopupOpen?1:0)   // (the Formation popup opened or closed: its button lit, the popup built)
    // Guard state: the Guard tile's highlight (and the fact that a stance clears
    // it) must refresh the strip when a guard/stance command lands.
    +':gd'+selected.filter(s=>s.type==='unit').map(s=>(s.order&&GUARD_ORDER_KINDS.has(s.order.kind))?1:0).join('')
    +':'+(selected[0]&&selected[0].btype==='MILL'?(resourceStore(myTeam).prepaidFarms||0):'')
    +':'+(selected[0]&&selected[0].btype==='MARKET'?(mp=>mp.food+'.'+mp.wood+'.'+mp.stone)(marketPricesFor(myTeam)):'')
    // Construction state flips the whole strip: an in-progress foundation
    // shows Cancel Build, a finished one shows its train/research actions. Key
    // on the FLAGS (complete/exhausted), NOT buildProgress — the latter changes
    // every tick and would rebuild the strip 30×/s (eating queue-slot clicks).
    // Without this the strip never refreshed when a building finished while
    // still selected.
    +':bld'+selected.filter(s=>s.type==='building').map(s=>(s.complete?'c':'')+(s.exhausted?'e':'')).join('.');
  let rebuildActions=selKey!==lastSelKey;
  lastSelKey=selKey;
  let bottomEl = byId('bottom');
  if (bottomEl) {
    let isSubMenu = window.currentVillagerMenu === 'eco' || window.currentVillagerMenu === 'mil';
    bottomEl.classList.toggle('menu-active', isSubMenu);
  }
  let minimapWrap = byId('minimap-wrap');
  if (minimapWrap) {
    minimapWrap.classList.toggle('build-active', !!(placing || window.isDraggingWall));
  }
  if(rebuildActions){
    act.innerHTML='';
    // The classic queue lane (#sel-queue, center panel) is rebuilt in the
    // same pass as the action buttons — clear it on the same cadence.
    let sq=byId('sel-queue');
    if(sq) sq.innerHTML='';
    // Selection changed: unless the new selection is an own completed
    // Market, retire the exchange popup (and reset its dismissed flag).
    let mktSel = selected.length===1 && selected[0].type==='building'
      && selected[0].btype==='MARKET' && selected[0].complete && selected[0].team===myTeam;
    if(!isClassicUI && !mktSel) refreshMktPopup(null);
    if(!isClassicUI) refreshFormPopup();   // (closes itself when the soldiers are no longer the selection; relit as commands land)
  }

  // "Back" — leftmost action button whenever anything is selected, a
  // full-size mobile-friendly tap target (same size as every other action
  // button). A RETURN arrow, not an ✖: deselectAll() steps back ONE level
  // per press (cancel placement → cancel rally → leave submenu → deselect),
  // so for a villager the same arrow pressed repeatedly walks back out of
  // the build submenus and finally exits.
  let undoReady = !placing && !window.settingRally && !window.settingGuard && !window.settingGarrison
    && !(window.currentVillagerMenu==='eco'||window.currentVillagerMenu==='mil')
    && undoNow;
  if(rebuildActions && (selected.length>0 || undoReady) && gameStarted && !gameOver){
    let backBtn=document.createElement('div');
    backBtn.className='act-btn back-btn framed';
    // Inside a villager build SUBMENU the back arrow is the only way back
    // to the main build panel — the classic skin hides .back-btn (desktop
    // steps back with Esc), but it must still show for this one case, so
    // tag it (see .submenu-back in classic-style.css).
    if(window.currentVillagerMenu==='eco'||window.currentVillagerMenu==='mil') backBtn.classList.add('submenu-back');
    backBtn.dataset.tipType='action';
    // Selecting, commanding and placing are all ACTIONS — with no mode armed
    // the arrow UNDOES the last one (restore the previous selection, walk the
    // units back, or cancel the foundation) instead of merely deselecting.
    backBtn.dataset.tipLabel=undoReady?'Undo':'Back';
    backBtn.dataset.tipDesc=undoReady
      ? 'Undo the last action: restore the previous selection, send units back where they were, or cancel the foundation just placed.'
      : 'Go back one step: cancel placement or targeting, leave a submenu, or deselect.';
    backBtn.innerHTML=`<div class="btn-emoji sprite-icon icon-back"></div>`+(undoReady?`<div class="btn-label">Undo</div>`:``);
    backBtn.onclick=()=>{
      if(undoReady && window.undoLastAction) window.undoLastAction();
      else if(window.deselectAll) window.deselectAll();
    };
    act.appendChild(backBtn);

    // Bulk Cancel Build — when the whole selection is own unfinished
    // foundations (the wall-chain double-tap/double-click produces exactly
    // this), one button refunds them all. The single-foundation Cancel
    // Build lives in the building card below; this is its multi twin.
    if(selected.length>1 && selected.every(s=>s.type==='building'&&s.team===myTeam&&!s.complete&&!s.exhausted)){
      let ids=selected.map(s=>s.id);
      let bulkBtn=document.createElement('div');
      bulkBtn.className='act-btn framed';
      bulkBtn.dataset.tipType='action';
      bulkBtn.dataset.tipLabel='Cancel Construction';
      bulkBtn.dataset.tipDesc='Stop building all '+ids.length+' selected foundations and refund their full cost.';
      bulkBtn.innerHTML=`<div class="btn-emoji sprite-icon icon-cancel"></div><div class="btn-label">Cancel ×${ids.length}</div><span class="cost">full refund</span>`;
      bulkBtn.onclick=()=>{
        requestDeleteOwned(ids);
        if(netRole==='guest'&&typeof showMsg==='function')showMsg(ids.length+' foundations cancelled (refunded)');
        selected=[];
        updateUI();
      };
      act.appendChild(bulkBtn);
    }

    // Upgrade — shows when the selection holds ANY own COMPLETED upgradeable wood
    // piece (wall / palisade gate / palisade watch tower) whose stone target is
    // unlocked. Double-click a wall to grab the whole connected run — walls, gates
    // AND towers, wood and stone — and this upgrades every wood piece at once;
    // already-stone pieces ride along and are skipped (here and in
    // execUpgradeWalls). Instantly salvages each old piece (HP-scaled refund) and
    // swaps it into a normal construction site villagers build up. Chips show the
    // NET cost after salvage.
    let upg=selected.filter(s=>s.type==='building'&&s.team===myTeam&&WALL_STONE_MATCH[s.btype]&&s.complete&&!s.exhausted&&isUnlocked(myTeam,WALL_STONE_MATCH[s.btype]));
    if(upg.length>0){
      let ids=upg.map(s=>s.id);
      let cost={};
      upg.forEach(s=>{
        Object.entries(BLDGS[WALL_STONE_MATCH[s.btype]].cost)
          .forEach(([k,v])=>{cost[k]=(cost[k]||0)+v;});
        Object.entries(upgradeSalvage(s))
          .forEach(([k,v])=>{cost[k]=(cost[k]||0)-v;});
      });
      Object.keys(cost).forEach(k=>{if(cost[k]<=0)delete cost[k];});
      let allGates=upg.every(s=>s.btype==='GATE');
      let allTowers=upg.every(s=>s.btype==='PTOWER');
      let tipLabel=allTowers?'Upgrade to Watch Tower':(allGates?'Upgrade to Stone Gate':'Upgrade to Stone');
      let tipDesc=(allTowers
        ?'Rebuild the selected palisade tower'+(ids.length>1?'s':'')+' as '+(ids.length>1?'stone Watch Towers.':'a stone Watch Tower.')
        :'Rebuild the selected palisade '+(allGates?'gate'+(ids.length>1?'s':''):'piece'+(ids.length>1?'s':''))+' in stone.')
        +' Salvages the old piece (refund scales with HP); villagers build the new one.';
      let upIcon=allTowers?iconKey('TOWER'):(allGates?'SGATE':'SWALL'); // age-suffixed WT- cell; no bare TOWER icon
      let upBtn=document.createElement('div');
      upBtn.className='act-btn'; // building icon has no baked frame → keep the button's own border
      upBtn.dataset.tipType='action';
      upBtn.dataset.tipLabel=tipLabel;
      upBtn.dataset.tipDesc=tipDesc;
      upBtn.dataset.cost=JSON.stringify(cost);
      upBtn.innerHTML=`<div class="btn-emoji sprite-icon icon-${upIcon}"></div><div class="btn-label">${allTowers?'To Tower':'To Stone'}${ids.length>1?' ×'+ids.length:''}</div>${costChips(cost)}`;
      upBtn.onclick=()=>{
        submitCommand({kind:'upgrade-walls',unitIds:ids});
      };
      act.appendChild(upBtn);
    }
    // Lock / unlock gate (AoE2): shown when every selected building is an own
    // complete gate. A locked gate seals its doorway to everyone (incl. allies)
    // so you can shut a raider out through your own wall line. Toggles all
    // selected gates to the same state — lock if any is currently open.
    if(selected.length>0 && selected.every(s=>s.type==='building'&&s.team===myTeam&&isGateBtype(s.btype)&&s.complete&&!s.exhausted)){
      let gateIds=selected.map(s=>s.id);
      let wantLock=selected.some(s=>!s.locked); // any unlocked → lock all; else unlock all
      let lockBtn=document.createElement('div');
      // NOT 'framed': the lock/unlock sprite cells are bare glyphs with no
      // frame baked into the art (unlike the SGATE/econ/mil icons), so the
      // plain .act-btn wooden border is what gives them the same framed look.
      lockBtn.className='act-btn';
      lockBtn.dataset.tipType='action';
      lockBtn.dataset.tipLabel=wantLock?'Lock Gate':'Unlock Gate';
      lockBtn.dataset.tipDesc=wantLock
        ?'Seal the gate so nothing passes, including allies. Shuts a raider out.'
        :'Reopen the gate so your units and allies pass through again.';
      // Icon shows current STATE (not the action): an OPEN padlock while the
      // gate is unlocked, a CLOSED padlock while it's locked. The label still
      // names the action (Lock/Unlock). wantLock is true when a gate is
      // currently OPEN, so the icon is the opposite of the action.
      lockBtn.innerHTML=`<div class="btn-emoji sprite-icon icon-gate-${wantLock?'unlock':'lock'}"></div><div class="btn-label">${wantLock?'Lock':'Unlock'}${gateIds.length>1?' ×'+gateIds.length:''}</div>`;
      lockBtn.onclick=()=>{
        submitCommand({kind:'gate-lock',bldgIds:gateIds,locked:wantLock});
      };
      act.appendChild(lockBtn);
    }
  }

  // Multi-select: the portrait+stats card is replaced by a grid of icons
  // (AoE2-style). AoE2 groups identical unit types into a single icon with
  // a count badge — selecting 5 archers shows one archer portrait "x5", not
  // five identical icons — and only fans out to one-icon-per-type when the
  // selection is mixed. Rebuilt only when the selection or any selected
  // unit's HP changes (see currentSelectionDetails).
  renderSelectionGrid(currentSelListKey, myAgeUpBldg);
  refreshSelOwner();

  let port = byId('sel-portrait');
  if(gameOver){
    if(!isClassicUI) refreshMktPopup(null); // no trading over the end screen
    if(!isClassicUI) refreshFormPopup();
    let iWon = didIWin();
    if (port) { setPortraitIcon(port, null, iWon ? '🏆' : '💀'); port.classList.remove('cam-locked'); }
    setSelHp('');
    // Mobile (index.html): the trophy/skull icon alone carries the outcome —
    // no text rows next to it. Classic keeps the AoE2-style worded card.
    let modern = !isClassicUI;
    byId('sel-name').textContent = modern ? '' : (iWon?'VICTORY!':'DEFEAT!');
    byId('sel-details').textContent = modern ? '' : ((window.scenarioEndLine && scenarioEndLine(iWon)) || (iWon?'You destroyed the enemy Town Center!':'Your Town Center was destroyed!'));
    return;
  }
  if(!gameStarted){
    if (port) { setPortraitIcon(port, 'logo', '⚔️'); port.classList.remove('cam-locked'); }
    setSelHp('');
    byId('sel-name').textContent='Choose Difficulty';
    byId('sel-details').textContent='Select Easy, Medium, or Hard to begin';
    return;
  }

  if(selected.length===0){
    setSelHp('');
    // Nothing selected: the modern skin (index.html) surfaces the current
    // AGE here — its top-bar age chip is hidden on mobile (cramped), so
    // this idle box is where age lives. Classic keeps the title.
    let modern = !isClassicUI;
    if (modern && teamAge && isPlayerTeam(myTeam)) {
      let ageIdx = teamAge[myTeam];
      // Crest ONLY — no age name text. While advancing, show the TARGET
      // age's crest instead (the research progress itself lives on the
      // TC's Advance button).
      let crestIdx = myAgeUpBldg ? myAgeUpBldg.research.target : ageIdx;
      if (port) { setPortraitIcon(port, 'age-' + AGES[crestIdx].key, '🏛️'); port.classList.remove('cam-locked'); }
      // Desktop card reveals these beside the crest (single-sel); narrow widths
      // keep the crest alone (#sel-stats hidden). Age name + advancing status.
      byId('sel-name').textContent = AGES[crestIdx].name;
      byId('sel-details').textContent = myAgeUpBldg ? 'Advancing…' : '';
      return;
    }
    if (port) { setPortraitIcon(port, 'logo', '⚔️'); port.classList.remove('cam-locked'); }
    byId('sel-name').textContent='Age of Epochs';
    byId('sel-details').textContent='Select a unit or building';
    return;
  }
  let e=selected[0];
  if(e.type==='building'){
    let b=BLDGS[e.btype];
    if (port) { setPortraitIcon(port, iconKey(e.btype, e.team), b.icon); port.classList.remove('cam-locked'); }
    byId('sel-name').textContent=b.name;
    let hpPct = Math.max(0, Math.min(100, Math.floor(e.hp / e.maxHp * 100)));
    // Cyan while under construction — the same one-bar consolidation as the
    // in-world bar (render-buildings.js): HP grows with construction, so
    // this bar IS the build progress; cyan keeps the low fill from reading
    // as damage. No separate "Building: X%" text row.
    let hpColor = '#2b8a3e';
    if (!e.complete) hpColor = '#00e5ff';
    else if (hpPct < 20) hpColor = '#cc3333';
    else if (hpPct < 50) hpColor = '#d9a711';
    // Queue state lives on the train buttons themselves (count badge +
    // progress fill, see the b.builds block below), so the card always
    // shows the normal HP/garrison/dropoff info.
    let det;
    {
      // Classic: AoE2's read — the bar sits directly under the portrait at
      // the portrait's width, numbers beneath it (#sel-hp). Mobile keeps
      // the "HP: x/y" text + thin bar in the details column.
      let hpBlock = isClassicUI
        ? `<div class="hp-bar-bg"><div class="hp-bar-fill" style="width: ${hpPct}%; background-color: ${hpColor};"></div></div><div class="hp-num">${Math.ceil(e.hp)}/${e.maxHp}</div>`
        : `HP: ${Math.ceil(e.hp)}/${e.maxHp}<div class="hp-bar-bg"><div class="hp-bar-fill" style="width: ${hpPct}%; background-color: ${hpColor};"></div></div>`;
      setSelHp(isClassicUI ? hpBlock : '');
      det = isClassicUI ? '' : hpBlock;

      let arrows = buildingArrowStats(e.btype, e.team);
      if(arrows) {
        // Classic spells the stats out, one recessed chip per stat. (The barracks' guard: melee, in its yard.)
        let aChips = isClassicUI
          ? [`⚔️ Attack ${arrows.atk}`, arrows.guard ? `🔱 Yard guard` : `🏹 Range ${arrows.range}`]
          : [`⚔️ ${arrows.atk}`, arrows.guard ? `🔱 Yard` : `🏹 ${arrows.range}`];
        det += `<div class="det-stats"><span class="sel-combat-stats">${aChips.map(c=>`<span class="stat-chip">${c}</span>`).join('')}</span></div>`;
      }
      // The TC card skips the garrison line — its count already shows on the
      // building itself (the number by the flag) and in the garrison grid.
      if((e.type!=='building'||e.complete) && garrisonCap(e) > 0 && e.btype !== 'TC') {
        det += `<div class="det-row">Garrison: ${garrisonCount(e)}/${garrisonCap(e)}${garrisonCount(e)>0?' (+'+Math.min(garrisonCount(e),5)+' arrows)':''}</div>`;
      }
      // (No "Building: X%" row while under construction — the cyan HP bar
      // above carries the progress, matching the in-world bar.)
      if(e.complete || e.exhausted) {
        // No "Provides N population" (House) or "Dropoff: food" (Mill) info
        // lines — what the building does is implied by the building, and on
        // the narrow portrait card these text rows read as extra grey bars
        // under the HP bar. Camp dropoffs keep their line for now.
        if(b.drop && e.btype !== 'MILL' && !b.pop) {
          det+=`<div class="det-row">Dropoff: ${b.drop}</div>`;
        }
        else if(b.isFarm){
          if(e.exhausted){
            det+=`<div class="det-row det-alert">EXHAUSTED</div>`;
            if(e.buildProgress > 0) {
              det+=`<div class="det-row">Reseeding: ${Math.floor(e.buildProgress/e.buildTime*100)}%</div>`;
            }
          } else {
            let tr=map[e.y]&&map[e.y][e.x]?map[e.y][e.x].res:0;
            det+=`<div class="det-row">Food remaining: ${tr}</div>`;
          }
        }
      }
    }
    byId('sel-details').innerHTML=det;
    if(rebuildActions&&e.team===myTeam){
      // Garrison (load mode) for BUILDINGS (TC/tower) — HIDDEN for now, kept
      // fully wired so it's a one-line flip to bring back. The ram keeps its own
      // Garrison button (block near the posture row). Would show for a complete
      // container with free seats; reverse is the garrison grid's per-unit eject.
      const GARRISON_LOADMODE_BUILDINGS = false;
      if(GARRISON_LOADMODE_BUILDINGS && e.complete && garrisonCap(e)>0 && ramSeatsFree(e)>0 && selected.length===1)
        appendGarrisonLoadBtn(act, e);
      // Cancel Construction — a full-size action button so touch players
      // can abort a mis-placed foundation (desktop always had the
      // Delete/Backspace path to deleteOwnedEntity; there is no key on a
      // phone). Full refund, same rule as the key (js/logic.js's
      // deleteOwnedEntity). Only for a genuine in-progress foundation —
      // an exhausted farm mid-reseed is not a cancellable purchase.
      if(!e.complete && !e.exhausted && selected.length===1){
        let cancelBuildBtn=document.createElement('div');
        cancelBuildBtn.className='act-btn framed';
        cancelBuildBtn.dataset.tipType='action';
        cancelBuildBtn.dataset.tipLabel='Cancel Construction';
        cancelBuildBtn.dataset.tipDesc='Stop building this and refund its full cost.';
        // Same anatomy as every other action button: sprite icon (the
        // icon-cancel red X) + label + cost line.
        cancelBuildBtn.innerHTML=`<div class="btn-emoji sprite-icon icon-cancel"></div><div class="btn-label">Cancel Build</div><span class="cost">full refund</span>`;
        cancelBuildBtn.onclick=()=>{
          requestDeleteOwned([e.id]);
          // The guest's copy vanishes on the next sync (~65ms); give the
          // instant local feedback the host path gets from
          // deleteOwnedEntity's own showMsg.
          if(netRole==='guest'&&typeof showMsg==='function')showMsg(b.name+' cancelled (refunded)');
          selected=[];
          updateUI();
        };
        act.appendChild(cancelBuildBtn);
      }
      if(e.complete && b.builds){
        // Locked (future-age) units are HIDDEN, not greyed — AoE2-style:
        // the menu only offers what you can actually train right now.
        // Queue feedback lives ON each train button: the actively-training
        // unit's button carries a bottom progress fill (same anatomy as
        // Advance Age), and any queued unit shows a count badge. The badge
        // is DISPLAY-ONLY (pointer-events:none): a rapid second tap lands
        // exactly where the badge appears, and a corner tap that CANCELLED
        // the unit just queued was a nasty surprise — clicks pass through
        // to the button, so double-tap = queue two. Cancelling lives in the
        // classic skin's queue slots below.
        // A building researching (age-up at the TC, a tech at the Barracks…)
        // PAUSES its training (updateBuildingResearch, js/logic.js) — grey the
        // train buttons out and swallow their clicks so you can't queue units
        // that won't move. selKey folds in research state, so this rebuilds when
        // research starts/ends.
        let bldgResearching = !!e.research;
        b.builds.filter(ut=>isUnlocked(myTeam,ut)).forEach(ut=>{
          let u=UNITS[ut];
          let btn=document.createElement('div');btn.className='act-btn'+(bldgResearching?' upg-busy':'');
          btn.dataset.tipType='unit';
          btn.dataset.tipKey=ut;
          // Show the RESCUE villager as "Free" (unitTrainCost, js/logic.js) so a
          // broke player at 0 villagers sees it's a free way back in, not a
          // 50-food cost they can't meet — cost chip AND hover tooltip.
          let effCost = ut==='villager' ? unitTrainCost(myTeam, ut, e.queue||[]) : u.cost;
          let isFree = ut==='villager' && !Object.keys(effCost).length;
          btn.dataset.cost=JSON.stringify(effCost);
          if(isFree) btn.dataset.free='1';
          // Units without a sprites.png cell (ram) fall back to their emoji
          // glyph, same rule as setPortraitIcon.
          let trainIcon=SPRITE_ICON_KEYS.has(iconKey(ut))
            ?`<div class="btn-emoji sprite-icon icon-${iconKey(ut)}"></div>`
            :`<div class="btn-emoji">${u.icon||''}</div>`;
          // "Free" reuses the SAME cost-chip box (border/background) as a normal
          // cost, just with text instead of a resource icon+number.
          btn.innerHTML=`${trainIcon}<div class="btn-label">${u.name}</div>${isFree?'<span class="cost cost-chips"><span class="cost-chip cost-free">Free</span></span>':costChips(effCost)}`;
          let queued=e.queue?e.queue.filter(q=>q===ut).length:0;
          if(queued>0){
            btn.innerHTML+=`<div class="queue-count" title="${queued} queued">${queued}</div>`;
          }
          if(e.queue&&e.queue.length>0&&e.queue[0]===ut){
            let pct=Math.floor(e.trainTick/trainDurationFor(e.team,ut)*100);
            btn.classList.add('training-active');
            btn.innerHTML+=`<div class="btn-progress-fill" style="position:absolute;left:0;bottom:0;height:3px;background:#fc0;width:${pct}%;"></div>`;
          }
          if(!bldgResearching) btn.onclick=()=>trainUnit(e,ut);
          act.appendChild(btn);
        });


        // Rally Point button — lets mobile players set rally without right-click
        if (e.complete) {
          if (window.settingRally) {
            // Show cancel button while in rally-setting mode
            let cancelBtn=document.createElement('div');
            cancelBtn.className='act-btn rally-btn rally-active';
            cancelBtn.id='rally-cancel-btn';
            cancelBtn.dataset.tipType='action';
            cancelBtn.dataset.tipLabel='Cancel Rally';
            cancelBtn.dataset.tipDesc='Click to stop setting the rally point.';
            cancelBtn.innerHTML=`<div class="btn-emoji sprite-icon icon-rally"></div><div class="btn-label">Tap map to<br>set rally</div>`;
            cancelBtn.onclick=()=>{ window.settingRally=false; showMsg('Rally cancelled'); updateUI(); };
            act.appendChild(cancelBtn);
          } else {
            let rallyBtn=document.createElement('div');
            rallyBtn.className='act-btn rally-btn';
            rallyBtn.id='rally-set-btn';
            rallyBtn.dataset.tipType='action';
            rallyBtn.dataset.tipLabel='Set Rally Point';
            rallyBtn.dataset.tipDesc='New units walk to the rally point after training.';
            rallyBtn.innerHTML=`<div class="btn-emoji sprite-icon icon-rally"></div><div class="btn-label">Set Rally</div>`;
            rallyBtn.onclick=()=>{
              if(gameOver)return;
              window.settingRally=true;
              showMsg('Tap the map to set rally point');
              updateUI();
            };
            act.appendChild(rallyBtn);
          }
        }
        // CLASSIC skin: the queue as its own STRIP of small slot buttons in
        // the CENTER panel's #sel-queue lane (real AoE2 shows the training
        // queue in the info panel, and the wide center card has the room).
        // One recessed slot per queued unit, click cancels it (full
        // refund); the front slot wears the training veil. Classic hides
        // the count badge via CSS and shows this instead; the mobile skin
        // gets no cancel affordance at all (deliberate — see badge comment
        // above).
        if (isClassicUI && e.queue && e.queue.length > 0) {
          let strip = document.createElement('div');
          strip.className = 'queue-strip-row';
          e.queue.forEach((ut, idx) => {
            let u = UNITS[ut];
            let slot = document.createElement('div');
            slot.className = 'queue-slot' + (idx === 0 ? ' training-active' : '');
            slot.dataset.tipType = 'action';
            slot.dataset.tipLabel = 'Queued: ' + (u ? u.name : ut);
            slot.dataset.tipDesc = 'Click to cancel and refund.';
            let icon = SPRITE_ICON_KEYS.has(iconKey(ut))
              ? `<div class="btn-emoji sprite-icon icon-${iconKey(ut)}"></div>`
              : `<div class="btn-emoji">${u && u.icon || ''}</div>`;
            // AoE2's training read: the un-trained fraction of the FRONT
            // slot is veiled in darkness that drains upward as the unit
            // trains (live-patched with the fills every frame).
            slot.innerHTML = icon + `<div class="queue-x">✕</div>`
              + (idx === 0
                ? `<div class="train-veil" style="height:${100 - Math.floor(e.trainTick / trainDurationFor(e.team, e.queue[0]) * 100)}%;"></div>`
                : '');
            slot.onclick = () => cancelQueue(e.id, idx);
            strip.appendChild(slot);
          });
          let lane = byId('sel-queue');
          (lane || act).appendChild(strip);
        }
      }

      // ---- Research: everything you can research at this building sits together
      // INSIDE one PARCHMENT box, styled as an unrolled SCROLL (rolled ends,
      // spanning the panel) — visually distinct from the wooden unit-train
      // buttons so ACTIONS read apart from UNITS. It holds the TC's Advance-Age
      // tile (aging is a research action) plus the building's tech tiles
      // (BLDGS.researches). canResearch hides owned/age-locked/prereq-missing (the
      // "which replaces which" slots). A building researches ONE thing at a time —
      // the in-progress tile shows a fill, the rest go busy.
      if(e.complete && b.researches){
        let r=e.research;
        let techs=b.researches.filter(k=>canResearch(myTeam,k)||(r&&r.target===k));
        let canAge=e.btype==='TC'&&teamAge&&teamAge[myTeam]<AGES.length-1;
        if(canAge||techs.length){
          let box=document.createElement('div');box.className='research-box';
          // ONE builder for BOTH age-up and every tech, so their layout/states can't
          // drift apart. Each entry = a .research-item COLUMN: an icon button
          // (.research-tile, holds .research-icon = sprite + progress fill) with the
          // price a SIBLING below it — so hover/click land on the icon only.
          // state: 'progress' | 'busy' | 'ready'.
          // The fill rides in a TRACK: a bare 3px bar reading 0% at kickoff was
          // indistinguishable from no bar at all, so the sunk track (outlined,
          // full width) is what says "this one is running".
          const PROG='<div class="research-progress-track"><div class="btn-progress-fill research-progress-fill" style="width:0%;"></div></div>';
          const addItem = (o) => {
            let item=document.createElement('div');item.className='research-item';
            let btn=document.createElement('div');btn.className='act-btn research-tile';
            if(o.id) btn.id=o.id;
            if(o.target) btn.dataset.research=o.target; // (the scenario guide finds it: js/scenario-ui.js)
            btn.dataset.tipType='action'; btn.dataset.tipLabel=o.tipLabel;
            if(o.tipDesc) btn.dataset.tipDesc=o.tipDesc;
            if(o.cost) btn.dataset.tipCost=JSON.stringify(o.cost);
            btn.innerHTML=`<div class="research-icon">${o.icon}${o.state==='progress'?PROG:''}</div>`;
            if(o.state==='progress'){
              btn.classList.add('training-active');
              if(isClassicUI) btn.onclick=()=>{ submitCommand({kind:'cancel-research',bldgId:e.id}); };
            } else if(o.state==='busy'){
              item.classList.add('upg-busy'); // building busy on another research
            } else { // ready
              if(o.cost) btn.dataset.cost=JSON.stringify(o.cost); // affordability greying
              btn.onclick=()=>{ submitCommand({kind:'research',bldgId:e.id,target:o.target}); };
            }
            item.appendChild(btn);
            // price BELOW the icon (mobile shows it, classic hides it). The in-progress
            // tile keeps its price in the layout but INVISIBLE (.cost-reserved): the
            // chips are what set an item's width, so dropping them mid-research
            // narrowed the tile and slid the rest of the band sideways on click.
            if(o.cost) item.insertAdjacentHTML('beforeend', costChips(o.cost, o.state==='progress' ? 'cost-reserved' : ''));
            box.appendChild(item);
          };
          // Advance-Age (TC only) first; numeric research target = in progress.
          if(canAge){
            let next=AGES[teamAge[myTeam]+1];
            if(r&&typeof r.target==='number'){
              addItem({ id:'advance-progress-btn', state:'progress', cost:AGES[r.target].cost,
                icon:`<div class="btn-emoji sprite-icon icon-age-${AGES[r.target].key}"></div>`,
                tipLabel:'Researching '+AGES[r.target].name,
                tipDesc:'Advancing to the next Age — villager training paused.'+(isClassicUI?' Click to cancel and refund.':'') });
            } else {
              addItem({ state:r?'busy':'ready', target:'age', cost:next.cost,
                icon:`<div class="btn-emoji sprite-icon icon-age-${next.key}"></div>`,
                tipLabel:'Advance to '+next.name,
                tipDesc:(teamAge[myTeam]===0
                  ? 'Unlocks spearmen, archers, scouts, watch towers, and stone walls.'
                  : 'Unlocks the knight and Castle-age technologies.')
                  +' The Town Center pauses villager training while researching.' });
            }
          }
          techs.forEach(k=>{
            let c=UPGRADES[k];
            addItem({
              state: (r&&r.target===k)?'progress':(r?'busy':'ready'), target:k, cost:c.cost,
              icon: SPRITE_UP_KEYS.has(k)?`<div class="btn-emoji sprite-icon icon-up-${k}"></div>`:`<div class="btn-emoji">🔬</div>`,
              tipLabel:c.name, tipDesc:c.desc });
          });
          act.appendChild(box);
        }
      }

      if(e.complete && e.btype === 'MILL') {
        let prepaid=resourceStore(myTeam).prepaidFarms||0;
        // reseed icon has no baked frame → plain act-btn (keeps its border),
        // matching the train buttons rather than the framed action glyphs.
        let btn=document.createElement('div');btn.className='act-btn';
        btn.dataset.tipType='action';
        btn.dataset.tipLabel='Prepay Farm Reseed';
        btn.dataset.tipDesc=`Pre-pays ${FARM_RESEED_COST.w} Wood to auto-reseed an exhausted farm. Queued reseeds are used first.`;
        btn.dataset.tipCost=JSON.stringify(FARM_RESEED_COST);
        btn.dataset.cost=JSON.stringify(FARM_RESEED_COST);
        btn.innerHTML=`<div class="btn-emoji sprite-icon icon-reseed"></div><div class="btn-label">Prepay Reseed</div>${costChips(FARM_RESEED_COST)}`;
        // Banked reseeds use the SAME queue language as unit training: index
        // shows a count badge on the button; classic shows one cancellable
        // slot per reseed in the #sel-queue lane (click to refund its wood),
        // exactly like the training queue.
        if(!isClassicUI && prepaid>0)btn.innerHTML+=`<div class="queue-count queue-count-static" title="${prepaid} reseed${prepaid>1?'s':''} prepaid">${prepaid}</div>`;
        btn.onclick=()=>prepayFarm();
        act.appendChild(btn);
        if(isClassicUI && prepaid>0){
          let strip=document.createElement('div');
          strip.className='queue-strip-row';
          for(let i=0;i<prepaid;i++){
            let slot=document.createElement('div');
            slot.className='queue-slot'; // no training-active/veil — reseeds are instant banked credits
            slot.dataset.tipType='action';
            slot.dataset.tipLabel='Prepaid reseed';
            slot.dataset.tipDesc=`Click to cancel and refund ${FARM_RESEED_COST.w} Wood.`;
            slot.innerHTML=`<div class="btn-emoji sprite-icon icon-reseed"></div><div class="queue-x">✕</div>`;
            slot.onclick=()=>cancelReseed();
            strip.appendChild(slot);
          }
          let lane=byId('sel-queue');
          (lane||act).appendChild(strip);
        }
      }
      if(b.isFarm && e.exhausted) {
        let btn=document.createElement('div');btn.className='act-btn'; // reseed icon has no baked frame → keep the button border
        btn.dataset.tipType='action';
        btn.dataset.tipLabel='Reactivate Farm';
        btn.dataset.tipDesc=`Spends ${FARM_RESEED_COST.w} Wood to restore this exhausted farm to full capacity (${BLDGS.FARM.food} Food).`;
        btn.dataset.tipCost=JSON.stringify(FARM_RESEED_COST);
        btn.dataset.cost=JSON.stringify(FARM_RESEED_COST);
        btn.innerHTML=`<div class="btn-emoji sprite-icon icon-reseed"></div><div class="btn-label">Reactivate</div>${costChips(FARM_RESEED_COST)}`;
        btn.onclick=()=>reactivateFarm(e);
        act.appendChild(btn);
      }
      // Market commodity exchange (buildMktExchange below): CLASSIC shows
      // it inline in the command grid as before; the MOBILE skin shows a
      // dismissible POPUP over the battlefield instead — the inline widget
      // filled the whole landscape rail and buried the other buttons, and
      // the popup has room for bigger prices. The strip gets a Trade
      // button that reopens the popup after ✕.
      if(e.complete && e.btype === 'MARKET'){
        if (isClassicUI) {
          // AoE2-style: the exchange is two full-width rows of REAL square
          // command buttons — Buy food/wood/stone, then Sell — price
          // printed on each button, row label recessed like the queue
          // lane. Appended last so the train/rally buttons stay put.
          appendMktGridRows(act);
        } else {
          let pbtn=document.createElement('div');pbtn.className='act-btn';
          pbtn.id='mkt-trade-btn';
          pbtn.dataset.tipType='action';
          pbtn.dataset.tipLabel='Trade';
          pbtn.dataset.tipDesc='Open the Market exchange to buy and sell resources for gold.';
          pbtn.innerHTML=`<div class="btn-emoji sprite-icon icon-gold"></div><div class="btn-label">Trade</div>`;
          pbtn.onclick=()=>{ window.__mktPopupHidden=!window.__mktPopupHidden; refreshMktPopup(e); };
          act.insertBefore(pbtn, act.querySelector('.rally-btn'));
          refreshMktPopup(e);
        }
      }
    }
  } else {
    if (port) {
      setPortraitIcon(port, iconKey(e.utype, e.team), UNITS[e.utype].icon);
      port.classList.toggle('cam-locked', window.cameraFollowId===e.id);
    }
    // Use the unit's real name (Scout Cavalry, Militia, …) instead of a
    // generic "Soldier". Uniform multi-selections pluralize; mixed ones get
    // a group label.
    const UNIT_PLURALS = {villager:'Villagers', militia:'Militia', spearman:'Spearmen',
      archer:'Archers', scout:'Scout Cavalry', sheep:'Sheep', sheep_carcass:'Sheep Carcasses', bear:'Bears'};
    let unitName = UNITS[e.utype] ? UNITS[e.utype].name : e.utype;
    if (selected.length > 1) {
      let allSame = selected.every(s => s.utype === e.utype);
      if (allSame) {
        unitName = UNIT_PLURALS[e.utype] || unitName;
      } else {
        unitName = selected.every(s => s.utype !== 'villager' && s.utype !== 'sheep' && s.utype !== 'sheep_carcass') ? 'Army' : 'Mixed Group';
      }
    }
    byId('sel-name').textContent = unitName + (selected.length > 1 ? ` (${selected.length})` : '');
    let hpPct = Math.max(0, Math.min(100, Math.floor(e.hp / e.maxHp * 100)));
    let hpColor = '#2b8a3e';
    if (hpPct < 20) hpColor = '#cc3333';
    else if (hpPct < 50) hpColor = '#d9a711';
    let isCarcass = e.utype === 'sheep_carcass';
    // Same classic-vs-mobile HP routing as the building card above:
    // classic = portrait-width bar with numbers beneath, mobile = text + bar.
    let hpBlock = isClassicUI
      ? `<div class="hp-bar-bg"><div class="hp-bar-fill" style="width: ${hpPct}%; background-color: ${isCarcass ? '#e2b13c' : hpColor};"></div></div><div class="hp-num">${isCarcass ? 'Food ' : ''}${e.hp}/${e.maxHp}</div>`
      : (isCarcass ? `Food remaining: ${e.hp}/${e.maxHp}` : `HP: ${e.hp}/${e.maxHp}`)
        +`<div class="hp-bar-bg"><div class="hp-bar-fill" style="width: ${hpPct}%; background-color: ${isCarcass ? '#e2b13c' : hpColor};"></div></div>`;
    setSelHp(isClassicUI ? hpBlock : '');
    let det = isClassicUI ? '' : hpBlock;
    if (e.utype === 'dragon' && e.rideLeft !== undefined) det += `<div>Yours for ${dragonRideSeconds(e)}s</div>`;

    // Display combat stats for military units
    let uData = UNITS[e.utype];
    if (uData && e.utype !== 'sheep' && e.utype !== 'sheep_carcass') {
      // Combat numbers get their own class: the mobile skin hides them
      // (.sel-combat-stats{display:none} in styles.css — space is tight and
      // the long-press/hover tooltips carry the same numbers), while the
      // job/carrying/idle status icons after them stay visible everywhere.
      let combat = unitStatChips(uData, isClassicUI);
      let stats = [];
      if (combat.length) stats.push(`<span class="sel-combat-stats">${combat.map(c=>`<span class="stat-chip">${c}</span>`).join('')}</span>`);
      // Job shown purely as resource icon + carried amount, on the stats row
      // after the walk rate: [wood]0 = lumberjack heading out, [wood]7 =
      // hauling 7 wood. The resource comes from the task when the hands are
      // empty. Builders get 🔨 (no resource), idle villagers 💤.
      let resType=e.carrying>0?e.carryType:TASK_RES[e.task];
      // Sheep work is target-driven (no task): a villager killing or
      // butchering a sheep is on food duty — show [food] with the live count.
      if(!resType && e.target){
        let tgt=entitiesById.get(e.target);
        if(tgt&&(tgt.utype==='sheep'||tgt.utype==='sheep_carcass'))resType='food';
      }
      // Status entries are .stat-chips too (classic renders every chip as
      // its own recessed tile; mobile keeps the compact icon-only look —
      // the word labels are classic-only).
      if(resType){
        stats.push(`<span class="stat-chip" title="${resType}: carrying ${e.carrying}"><span class="res-mini-icon icon-${resType}"></span>${isClassicUI?'Carrying ':''}${e.carrying}</span>`);
      } else if(e.task==='build') stats.push(`<span class="stat-chip" title="Building">🔨${isClassicUI?' Building':''}</span>`);
      else if(e.task==='garrison') stats.push(`<span class="stat-chip" title="Running to shelter">🏰${isClassicUI?' Sheltering':''}</span>`);
      else if(e.utype==='villager' && !e.task && !e.target && e.path.length===0) stats.push(`<span class="stat-chip" title="Idle">💤${isClassicUI?' Idle':''}</span>`);
      det += `<div class="det-stats">${stats.join('')}</div>`;
    }

    byId('sel-details').innerHTML=det;

    // The build menu requires EVERY selected unit to be a buildable-capable
    // villager, not just selected[0] — AoE2 only offers an action when all
    // selected units share it (select a villager + a scout together and you
    // get no build/train options at all, only the commands both can do).
    // Gating on just e here would show "Build Economic/Military" for a
    // mixed villager+scout selection merely because the villager happened
    // to be first in the array.
    // Auto Scout toggle — shown only when the selection is all own scouts. The
    // explore/stop glyph differs so the on/off state reads even in the classic
    // skin (which hides button labels). Command is deterministic (js/commands.js).
    // Posture row (AoE2 stances + Guard + Auto Scout) — ONE mutually-exclusive
    // set of dispositions, exactly one highlighted at a time. A unit's EFFECTIVE
    // posture is: auto-scouting > guarding (a placed anchor) > its stance. The
    // three off-switch each other in the sim (execSetStance/execGuard/
    // execAutoScout each clear the others), so the highlight can never show two,
    // and the behavior always matches the lit tile. Stances render for all-
    // soldier selections; Guard for anything guardable (soldiers + rams); Auto
    // Scout for all-scout selections. Reuses the rally flag sprite for Guard.
    // Selection is KEPT so the player can keep adjusting (AoE2-style).
    let allSoldiers = selected.length>0 && selected.every(s=>s.type==='unit'&&s.team===myTeam&&isSoldierUnit(s));
    let allArmy = selected.length>0 && selected.every(s=>s.type==='unit'&&s.team===myTeam&&formsUp(s));   // (formations: soldiers and siege)
    let allScouts   = selected.length>0 && selected.every(s=>s.type==='unit'&&s.utype==='scout'&&s.team===myTeam);
    let guardRow    = allGuardable(selected);
    // A selected own ram: Garrison-IN (load mode, while it has free seats) and
    // Ungarrison (release everyone, while it holds riders). Both can show for a
    // partially-loaded ram.
    if(rebuildActions && selected.length===1 && selected[0].type==='unit'
       && selected[0].utype==='ram' && selected[0].team===myTeam){
      let ram=selected[0];
      if(ramSeatsFree(ram)>0) appendGarrisonLoadBtn(act, ram);
      if(ram.garrison && ram.garrison.length>0) appendGarrisonEjectBtn(act, ram);
    }
    if(rebuildActions && (allSoldiers || allArmy || guardRow)){
      let ids = selected.map(s=>s.id);
      // Guard tile is HIDDEN for soldiers for now — the four stances already
      // cover "hold this area" (Defensive/Stand Ground), so a separate flag
      // just multiplied near-identical options. The whole guard implementation
      // stays wired (execGuard, ram guard, rally-spawn posts); flip this to
      // re-expose the soldier flag later. Rams keep it (no stance to fall back
      // on). Note: soldiers can still CARRY a guard post (new units guard their
      // rally flag) — we just don't surface the button.
      const GUARD_FOR_SOLDIERS = false;
      let showGuard = guardRow && (!allSoldiers || GUARD_FOR_SOLDIERS);
      // Effective posture of a unit, and the common one across the selection
      // (null if mixed) — drives which single tile is highlighted. When the
      // Guard tile isn't shown, a guarding unit falls back to its stance so it
      // still lights SOMETHING (rather than pointing at an absent Guard tile).
      let posture = s => (s.order&&s.order.kind==='scout') ? 'auto' : ((showGuard && s.order && GUARD_ORDER_KINDS.has(s.order.kind)) ? 'guard' : (s.stance||'aggressive'));
      let common = selected.every(s=>posture(s)===posture(selected[0])) ? posture(selected[0]) : null;

      // Stances and formations (soldiers only — rams carry neither). Classic: AoE2's inline rows. Mobile: ONE button
      // (the current formation) that opens the Formation popup — four stance buttons and
      // four formation buttons buried everything else on a phone.
      // A formation needs a group: one soldier gets its four stances on the bar (one siege engine: nothing).
      let forms = allArmy && selected.length>1;
      if(allArmy && (forms || allSoldiers)){
        if(isClassicUI || !forms){
          if(allSoldiers) STANCE_BTNS.forEach(sb=>act.appendChild(stanceBtn(sb, common, ids)));
          let cf=commonFormation(selected);
          if(forms) FORMATION_BTNS.forEach(fb=>act.appendChild(formationBtn(fb, cf, ids)));
        } else {
          let cf=commonFormation(selected), fb=FORMATION_BTNS.find(f=>f.key===cf)||FORMATION_BTNS[0];
          let btn=document.createElement('div');btn.className='act-btn'+(window.__formPopupOpen?' stance-on':'');
          btn.dataset.tipType='action'; btn.dataset.tipLabel='Formation'; btn.dataset.tipDesc=allSoldiers?'Formation and stance.':'Formation.';
          btn.innerHTML=`<div class="btn-emoji form-ico">${formationSVG(fb.key)}</div><div class="btn-label">${fb.label}</div>`;
          btn.onclick=()=>{ if(gameOver)return; window.__formPopupOpen=!window.__formPopupOpen; updateUI(); };
          act.appendChild(btn);
        }
      }

      // Guard — a flag-the-ground order (rams for now; soldiers hidden via
      // GUARD_FOR_SOLDIERS above). Highlighted while the selection holds a
      // post; while arming it flips to a Cancel tile.
      if(showGuard){
        if(window.settingGuard){
          let btn=document.createElement('div');btn.className='act-btn stance-on rally-btn';
          btn.dataset.tipType='action';
          btn.dataset.tipLabel='Cancel Guard';
          btn.dataset.tipDesc='Click to stop setting the guard position.';
          btn.innerHTML=`<div class="btn-emoji sprite-icon icon-rally"></div><div class="btn-label">Tap map to<br>guard</div>`;
          btn.onclick=()=>{ window.settingGuard=false; showMsg('Guard cancelled'); updateUI(); };
          act.appendChild(btn);
        } else {
          let btn=document.createElement('div');btn.className='act-btn'+(common==='guard'?' stance-on':'');
          btn.dataset.tipType='action';
          btn.dataset.tipLabel='Guard';
          btn.dataset.tipDesc='Tap ground, a building, or a unit to guard it. Guards chase briefly, then return. Move relocates the post; another stance ends it.';
          btn.innerHTML=`<div class="btn-emoji sprite-icon icon-rally"></div><div class="btn-label">Guard</div>`;
          btn.onclick=()=>{ if(gameOver)return; window.settingGuard=true; showMsg('Tap the map to set guard position'); updateUI(); };
          act.appendChild(btn);
        }
      }

      // Auto Scout (scouts only) — frontier explore that avoids fights.
      // Highlighted while active; pick another posture (or order it somewhere)
      // to stop. Kept in the row so it reads as one of the dispositions.
      if(allScouts){
        let btn=document.createElement('div');btn.className='act-btn'+(common==='auto'?' stance-on':'');
        btn.dataset.tipType='action';
        btn.dataset.tipLabel='Auto Scout';
        btn.dataset.tipDesc='The scout explores unmapped areas and avoids fights. Pick another stance or give an order to stop.';
        btn.innerHTML=`<div class="btn-emoji sprite-icon icon-compass"></div><div class="btn-label">Auto Scout</div>`;
        // Auto Scout is a dispatch task, not an adjust-in-place toggle: like a
        // build/gather order it DESELECTS the scout so the player can get on
        // with other things (the highlight is for when you re-select it).
        btn.onclick=()=>{ if(gameOver)return; submitCommand({kind:'auto-scout',unitIds:ids,on:true}); deselectAfterTask(); };
        act.appendChild(btn);
      }
    }
    let allVillagers = selected.every(s=>s.type==='unit'&&s.utype==='villager'&&s.team===myTeam);
    if(rebuildActions&&allVillagers){
      window.currentVillagerMenu = window.currentVillagerMenu || 'main';

      if (window.currentVillagerMenu === 'main') {
        // Main Building Menus
        const menuButtonDefs = [
          { name: 'Build Economic', key: 'Q', iconClass: 'icon-econ', action: 'eco',
            tipLabel: 'Economic Buildings', tipDesc: 'Build resource drop sites, mills, houses, and farms.' },
          { name: 'Build Military', key: 'W', iconClass: 'icon-mil', action: 'mil',
            tipLabel: 'Military Buildings', tipDesc: 'Build barracks to train soldiers and towers to defend your base.' }
        ];
        menuButtonDefs.forEach(bi => {
          let btn=document.createElement('div');btn.className='act-btn menu-btn framed';
          btn.dataset.menu=bi.action; // (the scenario guide finds it: js/scenario-ui.js)
          btn.dataset.tipType='action';
          btn.dataset.tipLabel=bi.tipLabel;
          btn.dataset.tipDesc=bi.tipDesc;
          btn.innerHTML=`<div class="btn-emoji sprite-icon ${bi.iconClass}"></div><div class="btn-label">${bi.name}</div><span class="cost">[${bi.key}]</span>`;
          btn.onclick=()=>{
            if(gameOver)return;
            window.currentVillagerMenu = bi.action;
            updateUI();
          };
          act.appendChild(btn);
        });
      } else if (window.currentVillagerMenu === 'eco') {
        // (No submenu Back button — the global leftmost return arrow steps
        // back to the main panel; see the "Back" button at the top of
        // updateUI.)

        // Economic Sub-Menu
        // Ordered by importance: pop cap first, then food, then the drop
        // sites. The Town Center is offered only with none standing: a lost
        // one can be built again (placeBuilding holds the one-a-team rule).
        let builds=[
          {type:'HOUSE',label:'House',key:'Q'},
          {type:'FARM',label:'Farm',key:'W'},
          {type:'LCAMP',label:'Lumber Camp',key:'E'},
          {type:'MILL',label:'Mill',key:'R'},
          {type:'MCAMP',label:'Mining Camp',key:'T'},
          {type:'MARKET',label:'Market',key:'Y'}, // Feudal-gated; hidden until then by the filter below
          {type:'TC',label:'Town Center',key:'U'}
        ].filter(bi=>isUnlocked(myTeam,bi.type)&&(bi.type!=='TC'||!teamHasTC(myTeam))); // future-proofed via AGE_REQ
        builds.forEach(bi=>{
          let btn=document.createElement('div');btn.className='act-btn';
          btn.dataset.tipType='building';
          btn.dataset.tipKey=bi.type;
          let bData=BLDGS[bi.type];
          btn.dataset.cost=JSON.stringify(bData.cost);
          // Buildings without a sprites.png cell (MARKET) fall back to their
          // emoji glyph — same rule as the train buttons above.
          let bIcon=SPRITE_ICON_KEYS.has(iconKey(bi.type))
            ?`<div class="btn-emoji sprite-icon icon-${iconKey(bi.type)}"></div>`
            :`<div class="btn-emoji">${bData.icon||''}</div>`;
          btn.innerHTML=`${bIcon}<div class="btn-label">${bi.label}</div>${costChips(bData.cost)}`;
          btn.onclick=()=>{
            if(gameOver)return;
            placing=bi.type;
            showMsg((isMobile?'Tap':'Click')+' to place '+bi.label);
          };
          act.appendChild(btn);
        });
      } else if (window.currentVillagerMenu === 'mil') {
        // (No submenu Back button — the global leftmost return arrow steps
        // back to the main panel; see the "Back" button at the top of
        // updateUI.)

        // Military Sub-Menu
        // Locked entries are hidden. Once Feudal unlocks stone, E/R become the
        // Stone Wall/Gate — but palisade (wood) stays buildable in EVERY age
        // (AoE2: cheap 2-wood, fast, never removed), so it's kept as separate
        // trailing entries (T/Y) rather than being hidden behind stone.
        let builds=[
          {type:'BARRACKS',label:'Barracks',key:'Q'}
        ];
        // W = best unlocked tower (same convention as E/R walls): the stone
        // Watch Tower takes the slot at Feudal, the wooden Palisade Watch
        // Tower stays buildable in every age on a trailing key.
        if(isUnlocked(myTeam,'TOWER')){
          builds.push({type:'TOWER',label:'Watch Tower',key:'W'});
        } else {
          builds.push({type:'PTOWER',label:'Palisade Tower',key:'W'});
        }
        if(isUnlocked(myTeam,'SWALL')){
          builds.push({type:'SWALL',label:'Stone Wall',key:'E'});
          builds.push({type:'SGATE',label:'Stone Gate',key:'R'});
          builds.push({type:'WALL',label:'Palisade',key:'T'});
          builds.push({type:'GATE',label:'Palisade Gate',key:'Y'});
        } else {
          builds.push({type:'WALL',label:'Palisade',key:'E'});
          builds.push({type:'GATE',label:'Palisade Gate',key:'R'});
        }
        if(isUnlocked(myTeam,'TOWER')){
          builds.push({type:'PTOWER',label:'Palisade Tower',key:'U'});
        }
        builds.push({type:'CASTLE',label:'Castle',key:'I'});   // Castle-gated: the filter below hides it till then
        builds=builds.filter(bi=>isUnlocked(myTeam,bi.type));
        builds.forEach(bi=>{
          let btn=document.createElement('div');btn.className='act-btn';
          btn.dataset.tipType='building';
          btn.dataset.tipKey=bi.type;
          let bData=BLDGS[bi.type];
          btn.dataset.cost=JSON.stringify(bData.cost);
          btn.innerHTML=`<div class="btn-emoji sprite-icon icon-${iconKey(bi.type)}"></div><div class="btn-label">${bi.label}</div>${costChips(bData.cost)}`;
          btn.onclick=()=>{
            if(gameOver)return;
            placing=bi.type;
            showMsg((isMobile?'Tap':'Click')+' to place '+bi.label);
          };
          act.appendChild(btn);
        });
      }
    }
  }

  // One bar, one divider: actions left, selection right. The selection card
  // grows with its tile count (styles.css caps it at the bar minus one
  // action-button slot); when the strip has NO real buttons — the back
  // arrow is corner-docked, not a strip occupant — this class lifts the cap
  // and the card may take the whole bar.
  {
    let actEl = byId('actions');
    let barEl = byId('bottom');
    if (actEl && barEl) barEl.classList.toggle('no-actions', !actEl.querySelector(':scope > *:not(.back-btn)'));
  }

  refreshActionAffordability();
}

// The selection GRID (the multi-select tile strip and its garrison row).
// Keyed rebuilds off currentSelListKey; myAgeUpBldg feeds the age tile.
function renderSelectionGrid(currentSelListKey, myAgeUpBldg){
  let selInfo=byId('sel-info');
  let selGrid=byId('sel-grid');
  let isMulti=selected.length>1;
  // A selected own building — or a ram carrying riders (AoE2 garrison-rams) —
  // with units inside reuses the multi-select grid to show its garrison
  // (AoE2-style); clicking an icon releases one of them.
  let garrisonSel = !isMulti && selected.length===1
    && (selected[0].type==='building' || selected[0].utype==='ram')
    && selected[0].team===myTeam && selected[0].garrison && selected[0].garrison.length>0
    ? selected[0] : null;
  // Mobile skin: SINGLE selections render through the same grid as groups —
  // one gold tile with an HP strip, no name, no separate portrait card. The
  // selection panel is one visual language whether 1 or 40 things are
  // selected. Classic keeps its AoE2 portrait + name + stats readout.
  // !gameOver everywhere below: the end-of-match branch writes VICTORY!/
  // DEFEAT! into #sel-name/#sel-details, and a selection surviving into
  // game over (the normal DEFEAT case) must not leave those hidden behind
  // the grid classes.
  let singleGrid = !isClassicUI && !isMulti && !garrisonSel && selected.length===1 && !gameOver;
  // NULL selection is a tile too: the age crest renders through the same
  // grid as any single selection — same style, same spacing, one language
  // for the panel in every state. (Classic keeps its title/portrait box.)
  let idleCrest = !isClassicUI && selected.length===0 && gameStarted && !gameOver
    && typeof teamAge !== 'undefined' && teamAge && isPlayerTeam(myTeam);
  // Game over on mobile renders the outcome (🏆/💀) as the SAME single tile as
  // every other selection state, so the panel keeps one width and position and
  // never shifts ("slides") into the portrait+stats card. Classic keeps its
  // worded card.
  let gameOverTile = !isClassicUI && gameOver;
  let iWonOutcome = gameOver ? (typeof didIWin==='function' && didIWin()) : false;
  // (No separate 'has-selection' class: in the mobile skin EVERY selection
  // state — single, group, garrison, idle crest — goes through the grid,
  // and .multi-select already hides the whole #sel-stats card; classic
  // never had a rule for it. One class, one meaning.)
  if(selInfo) selInfo.classList.toggle('multi-select', ((isMulti||!!garrisonSel||singleGrid||idleCrest) && !gameOver) || gameOverTile);
  // Single unit/building or the age crest: desktop CSS reveals the #sel-stats
  // readout beside the tile. Multi-select/garrison stay tiles-only.
  if(selInfo) selInfo.classList.toggle('single-sel', singleGrid || idleCrest);
  // The grid gets its OWN dirty key: only what it actually renders (selection
  // membership, per-unit HP, garrison members). Keying it on the full
  // currentSelectionDetails rebuilt every icon ~30×/s while watching a
  // construction or a gathering villager — per-tick fields (buildProgress,
  // farm res, carried amount, cam flag) the grid doesn't even display.
  let gridKey = currentSelListKey;
  if (isMulti || singleGrid) gridKey += ':' + selected.map(s => s.id + '_' + s.hp).join(',')
    + ':cam' + (window.cameraFollowId || 0)
    // Grid tiles draw age-variant icons (iconKey: TC/Tower/walls change with
    // age). The selection membership + hp don't change on an age advance, so
    // without folding the age in, a building kept selected through Advance
    // rendered its stale (previous-age) tile until the selection changed.
    + ':gage' + (teamAge && isPlayerTeam(myTeam) ? teamAge[myTeam] : '');
  if (idleCrest) {
    // myAgeUpBldg was already computed for the age dirty-key at the top of
    // this function — no second full-entities scan.
    gridKey += ':idleage' + (myAgeUpBldg ? 'adv' + myAgeUpBldg.research.target : teamAge[myTeam]);
  }
  if (gameOverTile) gridKey += ':over' + (iWonOutcome ? 1 : 0);
  if (garrisonSel) gridKey += ':gar' + garrisonSel.garrison.map(id => {
    let u = entitiesById.get(id);
    return u ? id + '_' + u.hp : id;
  }).join(',');
  if(selGrid && gridKey!==(window.lastSelGridDetails||'')){
    window.lastSelGridDetails=gridKey;
    selGrid.innerHTML='';
    // Buckets a flat unit/building list into same-type groups, preserving
    // first-seen order so the grid doesn't reshuffle every refresh.
    let groupByType=(list)=>{
      let order=[], groups=new Map();
      list.forEach(s=>{
        let key=s.type==='building'?s.btype:s.utype;
        if(!groups.has(key)){ groups.set(key,[]); order.push(key); }
        groups.get(key).push(s);
      });
      return order.map(key=>{
        let members=groups.get(key);
        let data=members[0].type==='building'?BLDGS[key]:UNITS[key];
        return {key,data,members};
      });
    };
    let renderGroup=(g, {title, onClick, onRemove})=>{
      let icon=document.createElement('div');
      icon.className='sel-unit-icon';
      setPortraitIcon(icon, iconKey(g.key, g.members[0].team), g.data&&g.data.icon);
      // Rich hover tooltip (desktop): the classic skin's full readout —
      // live HP, combat stats, a villager's job — resolved from these ids
      // at hover time (descriptorForSelTile). dataset, not title: a native
      // title would double up with the custom #tooltip.
      // A single selection shows the #sel-stats readout beside the tile, so
      // skip its tooltip (it would duplicate that).
      if(!singleGrid){
        icon.dataset.tileIds=g.members.map(m=>m.id).join(',');
        icon.dataset.tipName=(g.data&&g.data.name||g.key)+(g.members.length>1?' ×'+g.members.length:'');
      }
      let avgHpPct=Math.max(0,Math.min(100,Math.round(
        g.members.reduce((sum,u)=>sum+u.hp/u.maxHp,0)/g.members.length*100)));
      let hpColor='#2b8a3e';
      if(avgHpPct<20) hpColor='#cc3333';
      else if(avgHpPct<50) hpColor='#d9a711';
      let bar=document.createElement('div');bar.className='sel-unit-hp';
      let fill=document.createElement('div');fill.className='sel-unit-hp-fill';
      fill.style.width=avgHpPct+'%';
      fill.style.background=hpColor;
      bar.appendChild(fill);
      icon.appendChild(bar);
      if(g.members.length>1){
        let badge=document.createElement('div');
        badge.className='sel-unit-count';
        badge.textContent=g.members.length;
        icon.appendChild(badge);
      }
      if(!singleGrid) icon.dataset.tipDesc=title(g);
      icon.onclick=(ev)=>onClick(g,ev);
      if(onRemove) icon.oncontextmenu=(ev)=>{ ev.preventDefault(); onRemove(g,ev); };
      // Single-unit tile: double-click/tap toggles camera follow (with the
      // green lock glow).
      if(g.members.length===1 && g.members[0].type==='unit'){
        icon.ondblclick=()=>{ if(window.toggleCameraFollow) toggleCameraFollow(); };
        icon.classList.toggle('cam-locked', window.cameraFollowId===g.members[0].id);
      }
      selGrid.appendChild(icon);
    };
    if(garrisonSel){
      let members=garrisonSel.garrison.map(id=>entitiesById.get(id)).filter(Boolean);
      groupByType(members).forEach(g=>{
        renderGroup(g, {
          title: ()=>`Click to release one from garrison.`,
          onClick: (g)=>{
            if(gameOver)return;
            let victim=g.members[0];
            submitCommand({ kind: 'eject-garrison', bldgId: garrisonSel.id, unitId: victim.id });
          }
        });
      });
    } else if(isMulti || singleGrid){
      groupByType(selected).forEach(g=>{
        renderGroup(g, {
          title: g=>g.members.length===1
            ? '' // no hint text on a single tile — stats speak for themselves
            : `Click: select only this group. Shift-click: remove it from the selection.`,
          onClick: (g,ev)=>{
            if(ev.shiftKey) selected=selected.filter(u=>!g.members.includes(u));
            else {
              selected=g.members.slice();
              if(g.members.length===1) maybeReopenMktPopup(g.members[0]);
            }
            updateUI();
          },
          onRemove: (g)=>{
            selected=selected.filter(u=>!g.members.includes(u));
            updateUI();
          }
        });
      });
    } else if(idleCrest){
      // NULL SELECTION tile: the current age's crest (or the TARGET age's
      // while advancing) drawn as the exact same tile as a single selection.
      let advU = myAgeUpBldg; // computed once at the top of updateUI
      let crestIdx = advU ? advU.research.target : teamAge[myTeam];
      let icon = document.createElement('div');
      icon.className = 'sel-unit-icon';
      setPortraitIcon(icon, 'age-' + AGES[crestIdx].key, '🏛️');
      // No tooltip: the expanded card (desktop) shows the age name beside the
      // crest; narrow widths keep the crest alone.
      selGrid.appendChild(icon);
    } else if(gameOverTile){
      // OUTCOME tile: the trophy/skull drawn as the exact same single tile as
      // any selection — icon only, no text — so the panel keeps its shape at
      // game over.
      let icon = document.createElement('div');
      icon.className = 'sel-unit-icon outcome-tile';
      setPortraitIcon(icon, null, iWonOutcome ? '🏆' : '💀');
      icon.dataset.tipName = iWonOutcome ? 'Victory' : 'Defeat';
      selGrid.appendChild(icon);
    }
  }
}

// Grey out action buttons whose cost can't currently be paid. Runs on every
// dirty updateUI pass (resource totals are part of the dirty check), so
// buttons wake up the moment the resources come in — no rebuild needed.
function refreshActionAffordability(){
  document.querySelectorAll('#actions .act-btn[data-cost], .mkt-cell[data-cost]').forEach(btn=>{
    let cost;
    try{ cost=JSON.parse(btn.dataset.cost); }catch(_){ return; }
    btn.classList.toggle('disabled', !canAfford(myTeam,cost));
  });

}
// Swallow clicks on disabled buttons before their own onclick fires.
byId('actions').addEventListener('click', function(e){
  let btn = e.target.closest && e.target.closest('.act-btn.disabled, .mkt-cell.disabled');
  if(btn){
    e.stopPropagation();
    e.preventDefault();
    showMsg('Not enough resources!');
    if (window.playSound) playSound('error');
  }
}, true);

// Desktop swipe: drag anywhere on the actions bar to scroll it horizontally
// (touch devices scroll natively via overflow-x). A drag past a small
// threshold suppresses the click that would otherwise fire on the button
// under the cursor when the mouse is released.
(function(){
  let bar=byId('actions');
  if(!bar||!bar.addEventListener)return;
  let dragging=false,dragMoved=false,startX=0,startScroll=0;
  bar.addEventListener('mousedown',e=>{
    dragging=true;dragMoved=false;startX=e.clientX;startScroll=bar.scrollLeft;
  });
  window.addEventListener('mousemove',e=>{
    if(!dragging)return;
    let dx=e.clientX-startX;
    if(Math.abs(dx)>5)dragMoved=true;
    if(dragMoved)bar.scrollLeft=startScroll-dx;
  });
  window.addEventListener('mouseup',()=>{dragging=false;});
  bar.addEventListener('click',e=>{
    if(dragMoved){e.stopPropagation();e.preventDefault();dragMoved=false;}
  },true);
  // Mouse wheel scrolls the bar horizontally too.
  bar.addEventListener('wheel',e=>{
    if(bar.scrollWidth>bar.clientWidth){
      bar.scrollLeft+=(e.deltaX||e.deltaY);
      e.preventDefault();
    }
  },{passive:false});
})();

// Resolver only — the queueUnit mutation is execTrainUnit (js/commands.js),
// run at the scheduled tick for both roles.
function trainUnit(bldg,utype){
  if(gameOver)return;
  submitCommand({ kind: 'train-unit', bldgId: bldg.id, utype });
}

// Resolver only — mutation is execCancelQueue (js/commands.js).
function cancelQueue(bldgId,idx){
  if(gameOver)return;
  submitCommand({ kind: 'cancel-queue', bldgId, idx });
}

function showMsg(txt){
  if (window.__resim) return; // rollback resim replays past ticks silently (js/lockstep.js)
  let el=byId('msg');el.textContent=txt;el.style.opacity='1';
  // The help hint shares the same screen spot — yield to the message
  let hint=byId('help-hint');
  if(hint)hint.style.opacity='0';
  // Cancel the previous message's hide timer, or a message shown ~1.9s
  // after another gets hidden almost immediately by the stale timer.
  clearTimeout(window._msgTimer);
  window._msgTimer=setTimeout(()=>el.style.opacity='0',2000);
}


window.toggleTownBell = function() {
  if (gameOver || !gameStarted) return;
  // Executed by execCommand's 'town-bell' case (js/commands.js) with this
  // client's team at the scheduled tick.
  submitCommand({ kind: 'town-bell', ringing: !myBellActive() });
};

// "Never mind" — cancels one level at a time (Escape-style), since fully
// deselecting a villager just because you changed your mind about which
// building to place is more disruptive than helpful:
//   1. Actively placing a building → just cancel the placement, keep the
//      villager(s) selected so they can pick something else.
//   2. Targeting a rally point → just cancel that, keep selection.
//   3. Browsing the eco/mil build submenu → back out to the main villager
//      panel, keep selection.
//   4. Nothing pending → fully deselect.
window.deselectAll = function() {
  if (placing) {
    placing = null;
  } else if (window.settingRally) {
    window.settingRally = false;
  } else if (window.settingGuard) {
    window.settingGuard = false;
  } else if (window.settingGarrison) {
    window.settingGarrison = null;
  } else if (window.currentVillagerMenu === 'eco' || window.currentVillagerMenu === 'mil') {
    window.currentVillagerMenu = 'main';
  } else {
    selected = [];
    window.currentVillagerMenu = 'main';
  }
  updateUI();
};

window.selectIdleVillager = function() {
  if (gameOver || !gameStarted) return;
  let idleVils = entities.filter(e => e.team === myTeam && e.type === 'unit' && e.utype === 'villager' && !e.task && !e.target && !e.garrisonedIn && e.path.length === 0);
  if (idleVils.length === 0) {
    showMsg('No idle villagers!');
    return;
  }
  // A double click / double tap (or '.' twice quickly) takes them ALL — the first press already centred on one.
  const now = performance.now(), dbl = now - (window.lastIdleVilAt || -1e9) < 380;
  window.lastIdleVilAt = dbl ? -1e9 : now;
  if (dbl) {
    selected = idleVils;
    if (window.playSound) window.playSound('select_villager');
    showMsg('Selected ' + idleVils.length + ' idle villager' + (idleVils.length > 1 ? 's' : ''));
    updateUI();
    return;
  }

  window.lastIdleVilIndex = window.lastIdleVilIndex || 0;
  let vil = idleVils[window.lastIdleVilIndex % idleVils.length];
  window.lastIdleVilIndex++;
  
  selected = [vil];
  
  // Center camera
  jumpCameraToTile(vil.x, vil.y);

  if (window.playSound) window.playSound('select_villager');
  showMsg('Selected idle villager');
  updateUI();
};

// ',' hotkey — AoE2's idle-military cycle, the army-side twin of
// selectIdleVillager above. "Idle" = no target, no task, standing still.
window.selectIdleMilitary = function() {
  if (gameOver || !gameStarted) return;
  let mil = entities.filter(e => e.team === myTeam && e.type === 'unit' && !e.garrisonedIn &&
    isArmyUnit(e.utype) &&
    !e.task && !e.target && e.path.length === 0);
  if (mil.length === 0) { showMsg('No idle soldiers!'); return; }
  window.lastIdleMilIndex = window.lastIdleMilIndex || 0;
  let u = mil[window.lastIdleMilIndex % mil.length];
  window.lastIdleMilIndex++;
  selected = [u];
  jumpCameraToTile(u.x, u.y);
  if (window.playSound) window.playSound('select_military');
  showMsg('Selected idle soldier');
  updateUI();
};

// (isClassicUI is declared once at the top of this file.)
// Short landscape viewport (landscape phone OR a tiny desktop window): the
// HUD moves from a bottom bar to a LEFT VERTICAL RAIL (see the matching
// @media (orientation: landscape) and (max-height:500px) block in
// styles.css — keep the two conditions aligned). Height is the scarce
// dimension in landscape; the rail costs abundant width instead. Not gated
// on isMobile: a desktop window squeezed short has the same problem.
window.isMobileLandscape = function() {
  return !isClassicUI
    && window.innerWidth > window.innerHeight && window.innerHeight <= 500;
};

window.updateBottomHeight = function() {
  let w = window.innerWidth;
  // The classic layout wraps its action buttons into a real 3-row grid
  // (see classic-style.css) instead of the mobile skin's single scrolling
  // row, so it needs a taller bar to fit them — not width-responsive since
  // classic isn't trying to support small screens. 174 = 3 rows × 52px
  // + 2 × 3px gaps + 2 × 6px #actions padding.
  bottomH = isClassicUI ? 174 : (isMobile ? (w <= 380 ? 90 : 96) : 80);
  topH = isMobile ? (w <= 600 ? 46 : 36) : 36;
  // Landscape rail overlays the canvas' LEFT edge — there is no bottom bar
  // at all, so the world gets the full height below the topbar. No
  // horizontal inset is introduced on purpose: the engine has no left/right
  // HUD concept (world centered at W/2 everywhere), players pan freely, and
  // a slight auto-center bias under the rail is a fine trade for not
  // touching every screen-projection site.
  if (window.isMobileLandscape()) {
    bottomH = 0;
    topH = 36;
  }
  H = window.innerHeight - bottomH;
  W = w;
  
  let C = byId('game');
  if (C) {
    let X = C.getContext('2d');
    // Use the GLOBAL dpr (js/core.js) — it caps at 2x on mobile for render
    // cost; a raw devicePixelRatio here silently undid that cap on every
    // resize/rotate (this function runs at load too).
    let needW = W * dpr, needH = window.innerHeight * dpr;
    // ONLY touch the backing store when the pixel size actually changed:
    // assigning C.width/C.height CLEARS the canvas and resets the transform.
    // iOS Safari fires a stream of `resize` events (often with identical
    // dimensions) as its toolbar animates in/out during a pan — re-clearing on
    // each one made the whole screen flicker while reviewing the map. Guarding
    // it (as the minimap already does) keeps the resize idempotent.
    if (C.width !== needW || C.height !== needH) {
      C.width = needW;
      C.height = needH;
      C.style.width = W + 'px';
      C.style.height = window.innerHeight + 'px';
      if (X) X.scale(dpr, dpr); // transform was reset by the width/height write
    } else {
      // Size unchanged — refresh the CSS box only (never clears), leaving the
      // existing dpr transform intact.
      C.style.width = W + 'px';
      C.style.height = window.innerHeight + 'px';
    }
  }
  // Exposes the current bar heights to CSS. Only classic-style.css reads
  // these (to size/place the corner minimap against the real bar height
  // instead of a hardcoded duplicate number) — inert on the default page.
  document.documentElement.style.setProperty('--bottom-h', bottomH + 'px');
  document.documentElement.style.setProperty('--top-h', topH + 'px');
};

window.updateBottomHeight();

function prepayFarm() {
  if (gameOver) return;
  // Never mutate directly — out-of-band writes desync lockstep peers
  // (same rule as the Delete key). This one spends resources and
  // increments a counter with no unit/building reference needed at all.
  submitCommand({ kind: 'prepay-farm' }); // mutation: prepayFarmNow (js/commands.js)
}

function reactivateFarm(farm) {
  if (gameOver) return;
  if (!farm.exhausted) return;
  submitCommand({ kind: 'reactivate-farm', bldgId: farm.id }); // mutation: reactivateFarmNow (js/commands.js)
}

// Cancel one banked reseed (classic queue-slot click) — refunds its wood, like
// cancelling a queued unit. Mutation: cancelReseedNow (js/commands.js).
function cancelReseed() {
  if (gameOver) return;
  submitCommand({ kind: 'cancel-reseed' });
}

window.prepayFarm = prepayFarm;
window.reactivateFarm = reactivateFarm;
window.cancelReseed = cancelReseed;

// ==============================
// ---- HOVER TOOLTIP SYSTEM ----
// ==============================
// Desktop-only. Suppressed entirely on touch devices.
// Shows rich info (name, desc, HP, stats, cost) for:
//   • Action buttons (.act-btn) in the bottom panel
//   • Units and buildings hovered on the game canvas
// ==============================

(function() {
  const TIP = byId('tooltip');
  if (!TIP) return;

  // Resource key → human-readable label
  const RES_LABEL = { f: 'Food', w: 'Wood', g: 'Gold', s: 'Stone' };

  // Build the inner HTML for a tooltip given a data descriptor object:
  //   { name, desc?, hp?, maxHp?, stats?, cost? }
  function buildTipHTML(d) {
    let html = `<div class="tip-name">${d.name}</div>`;
    if (d.desc) html += `<div class="tip-desc">${d.desc}</div>`;

    // Stats line (attack, range, speed…)
    if (d.stats && d.stats.length) {
      html += `<div class="tip-stats">${d.stats.join('  ')}</div>`;
    }

    // HP bar
    if (d.hp != null && d.maxHp != null) {
      const pct = Math.max(0, Math.min(100, Math.floor(d.hp / d.maxHp * 100)));
      const col = pct < 20 ? '#cc3333' : pct < 50 ? '#d9a711' : '#2b8a3e';
      html += `<div class="tip-hp-bar"><div class="tip-hp-fill" style="width:${pct}%;background:${col};"></div></div>`;
      html += `<div style="font-size:10px;color:#d1c499;">HP: ${d.hp}/${d.maxHp}</div>`;
    }

    // Cost breakdown with resource icons ("Free" for the rescue villager).
    if (d.free) {
      html += '<div class="tip-cost"><div class="tip-cost-row">Free</div></div>';
    } else if (d.cost) {
      const entries = Object.entries(d.cost);
      if (entries.length) {
        html += '<div class="tip-cost">';
        entries.forEach(([k, v]) => {
          // k may be short ('f','w','g','s') or full ('food','wood','gold','stone')
          let shortKey = k;
          if (k === 'food') shortKey = 'f';
          else if (k === 'wood') shortKey = 'w';
          else if (k === 'gold') shortKey = 'g';
          else if (k === 'stone') shortKey = 's';
          const resName = RES_LABEL[shortKey] || k;
          // Map to sprite icon class
          const iconClass = {f:'food',w:'wood',g:'gold',s:'stone'}[shortKey] || shortKey;
          html += `<div class="tip-cost-row">` +
            `<span class="tip-cost-icon icon-${iconClass}"></span>` +
            `<span class="tip-cost-label">${resName}: <b>${v}</b></span>` +
            `</div>`;
        });
        html += '</div>';
      }
    }
    return html;
  }

  // Position the tooltip against the hovered BUTTON's rect — never over it
  // (cursor-chasing placement flipped onto the button at viewport edges).
  // Centered above, flips below when there's no room, clamped horizontally.
  function positionTip(el) {
    const GAP = 8;
    const r = el.getBoundingClientRect();
    const tw = TIP.offsetWidth || 220;
    const th = TIP.offsetHeight || 80;
    const vw = window.innerWidth;

    let left = r.left + r.width / 2 - tw / 2;
    left = Math.max(4, Math.min(left, vw - tw - 4));

    let top = r.top - th - GAP;       // prefer above the button
    if (top < 4) top = r.bottom + GAP; // no room: below it

    TIP.style.left = left + 'px';
    TIP.style.top  = top  + 'px';
  }

  function showTip(html, el) {
    TIP.innerHTML = html;
    TIP.classList.add('visible');
    positionTip(el);
  }

  function hideTip() {
    TIP.classList.remove('visible');
  }

  // ---- Action button hover: show unit/building being trained or placed ----
  // Delegated listener on #bottom catches all .act-btn children even after
  // updateUI() rebuilds them. Tooltip content is driven entirely by data
  // attributes (tipType, tipKey, tipLabel, tipDesc) set on each button.

  // Build the tooltip descriptor for an .act-btn from its data attributes
  // (desktop hover; mobile long-press inspection was tried and removed —
  // the release-tap suppression interfered with normal button taps).
  // Returns null when the button carries no tip.
  function descriptorForActBtn(el) {
    const tipType  = el.dataset.tipType;   // 'unit' | 'building' | 'action'
    const tipKey   = el.dataset.tipKey;    // utype or btype key
    const tipLabel = el.dataset.tipLabel;  // plain-text label for 'action' type
    const tipDesc  = el.dataset.tipDesc;   // plain-text description for 'action' type

    if (!tipType) return null;

    let d = null;
    if (tipType === 'unit') {
      const u = UNITS[tipKey];
      if (!u) return null;
      const stats = [`❤️ ${u.hp}`, ...unitStatChips(u)];
      // Prefer the button's EFFECTIVE cost (dataset.cost) so a free rescue
      // villager reads "Free" here too, not its normal 50-food price.
      let cost = u.cost;
      if (el.dataset.cost) { try { cost = JSON.parse(el.dataset.cost); } catch(_){} }
      d = { name: u.name, desc: u.desc || null, stats, cost, free: el.dataset.free === '1' };
    } else if (tipType === 'building') {
      const b = BLDGS[tipKey];
      if (!b) return null;
      const stats = [`❤️ ${b.hp}`];
      const arrows = buildingArrowStats(tipKey);
      if (arrows) stats.push(`⚔️ ${arrows.atk}`, arrows.guard ? '🔱 Yard guard' : `🏹 ${arrows.range}`);
      if (b.armor && (b.armor.m > 0 || b.armor.p > 0)) stats.push(`🛡️ ${b.armor.m}/${b.armor.p}`);
      d = { name: b.name, desc: b.desc || null, stats, cost: b.cost };
    } else if (tipType === 'action') {
      // Plain action buttons (rally, eco/mil menu, back, reseed, reactivate)
      let cost = null;
      try { cost = el.dataset.tipCost ? JSON.parse(el.dataset.tipCost) : null; } catch(_) {}
      d = { name: tipLabel || '', desc: tipDesc || null, cost };
    }
    return d;
  }

  // Selection tiles carry the CLASSIC skin's full readout in their hover
  // tooltip — live HP, combat stats, and a villager's current job —
  // resolved from the tile's entity ids at hover time, so the numbers are
  // current even though the tile itself only shows an icon + HP strip.
  function descriptorForSelTile(el) {
    const name = el.dataset.tipName || '';
    const desc = el.dataset.tipDesc || null;
    const ids = (el.dataset.tileIds || '').split(',').filter(Boolean).map(Number);
    const members = ids.map(id => entitiesById.get(id)).filter(m => m && m.hp > 0);
    if (!members.length) return name ? { name, desc } : null;
    const e = members[0];
    const d = { name, desc, stats: [] };
    d.hp = members.length === 1 ? Math.ceil(e.hp)
      : Math.round(members.reduce((s, m) => s + m.hp, 0) / members.length);
    d.maxHp = e.maxHp;
    if (e.type === 'unit') {
      const u = UNITS[e.utype];
      if (u) d.stats.push(...unitStatChips(u));
      if (members.length === 1 && e.utype === 'villager') {
        // Same icon+count chip the classic card uses ([wood] 7), not prose —
        // buildTipHTML injects stats as HTML, so the sprite chip just works.
        let rt = e.carrying > 0 ? e.carryType : TASK_RES[e.task];
        if (rt) d.stats.push(`<span class="res-mini-icon icon-${rt}"></span> ${e.carrying || 0}`);
        else if (e.task === 'build') d.stats.push('🔨 building');
        else if (!e.task && !e.target && e.path.length === 0) d.stats.push('💤 idle');
      }
    } else if (e.type === 'building') {
      const b = BLDGS[e.btype];
      const arrows = buildingArrowStats(e.btype, e.team);
      if (arrows) d.stats.push(`⚔️ ${arrows.atk}`, arrows.guard ? '🔱 Yard guard' : `🏹 ${arrows.range}`);
      if (b && b.armor && (b.armor.m > 0 || b.armor.p > 0)) d.stats.push(`🛡️ ${b.armor.m}/${b.armor.p}`);
      if ((e.type!=='building'||e.complete) && garrisonCap(e) > 0) d.stats.push(`Garrison ${garrisonCount(e)}/${garrisonCap(e)}`);
      if (!e.complete && !e.exhausted) d.stats.push(`Building ${Math.floor(e.buildProgress / e.buildTime * 100)}%`);
    }
    return d;
  }

  byId('bottom').addEventListener('mouseover', function(e) {
    if (typeof recentTouch === 'function' && recentTouch()) { hideTip(); return; }

    // Dispatch on the DATA, not on a class list: any element that carries
    // tip dataset attributes gets a tooltip (act-btns, selection tiles,
    // market cells, whatever comes next) — a hardcoded class walk silently
    // orphaned the market cells' fully-authored tooltips.
    let el = e.target.closest && e.target.closest('[data-tile-ids],[data-tip-name],[data-tip-type]');
    if (!el || !this.contains(el)) { hideTip(); return; }

    const d = (el.dataset.tileIds != null || el.dataset.tipName != null)
      ? descriptorForSelTile(el)
      : descriptorForActBtn(el);
    if (d) showTip(buildTipHTML(d), el);
    else hideTip();
  });

  byId('bottom').addEventListener('mouseout', function(e) {
    // Only hide when leaving #bottom entirely (not just moving between children)
    if (!this.contains(e.relatedTarget)) hideTip();
  });

  // ---- Top-bar & menu button hover: plain label/desc tooltips ----
  // Same rich tooltip as action buttons, driven by data-tip-label/-desc set
  // either statically in index.html (map/home/menu) or dynamically in
  // updateUI() (bell/idle).
  function attachSimpleTips(container) {
    if (!container) return;
    container.addEventListener('mouseover', function(e) {
      if (typeof recentTouch === 'function' && recentTouch()) { hideTip(); return; }
      let el = e.target;
      while (el && el !== this.parentElement) {
        if (el.dataset && el.dataset.tipLabel) break;
        el = el.parentElement;
      }
      if (!el || !el.dataset || !el.dataset.tipLabel) { hideTip(); return; }
      showTip(buildTipHTML({ name: el.dataset.tipLabel, desc: el.dataset.tipDesc || null }), el);
    });
    container.addEventListener('mouseout', function(e) {
      if (!this.contains(e.relatedTarget)) hideTip();
    });
  }
  attachSimpleTips(byId('pop-wrap'));
  attachSimpleTips(byId('menu-btn'));
  attachSimpleTips(byId('fs-btn'));
  attachSimpleTips(byId('chat-btn'));

})();
