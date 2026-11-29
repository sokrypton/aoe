// Determinism harness for lockstep multiplayer (see plan: deterministic
// lockstep replacing snapshot sync). Provides:
//   - simChecksum(): order-sensitive hash of all sim-relevant state, exact
//     float bits included, so two peers (or a live run vs a replay) can be
//     compared tick-by-tick.
//   - simEntityHashes(): per-entity sub-hashes for bisecting WHICH entity
//     diverged once a tick-level mismatch is found.
//   - DET.record*/DET.log: seed + per-tick command journal, dumpable and
//     replayable once commands are queue-scheduled.
//   - DET strict mode: while the sim tick runs, Math.random throws — catches
//     any sim call site that hasn't been migrated to the seeded sim PRNG.
// Everything is inert unless explicitly enabled; zero cost in normal play
// beyond one boolean check per tick.

const DET = {
  enabled: false,      // checksum history collection
  strict: false,       // Math.random tripwire during update()
  history: [],         // ring of {tick, sum} while enabled — every `every`th tick
  historyMax: 600,
  // Peers exchange one checksum per report, for a tick a full rollback window old, so hashing every tick was wasted
  // (it costs several sim ticks each: ~6ms at 1800 entities). Every peer uses the same stride and phase, so the
  // exchanged ticks line up; the odd phase keeps it off the round-number ticks where snapshots (every 20th) and the
  // AIs' decisions land, so the costs never stack into one long tick.
  every: 20, phase: 7,
  log: null,           // {seed, settings, commands:[{execTick, team, seq, cmd}]}
};

// FNV-1a-style 32-bit mix. Strings and floats are folded via their exact
// bits — 0.1+0.2 style drift MUST change the checksum, that's the point.
function detMix(h, v){
  h = (h ^ (v | 0)) >>> 0;
  return Math.imul(h, 0x01000193) >>> 0;
}
const _detF64 = new Float64Array(1);
const _detU32 = new Uint32Array(_detF64.buffer);
function detMixFloat(h, v){
  _detF64[0] = v;
  return detMix(detMix(h, _detU32[0]), _detU32[1]);
}
function detMixStr(h, s){
  if (s == null) return detMix(h, 0x9e3779b9);
  for (let i = 0; i < s.length; i++) h = detMix(h, s.charCodeAt(i));
  return h;
}

// Hash one entity's sim-relevant fields. Deliberately excludes cosmetic /
// local-only fields (smoothX/Y, animation phase, selection). Extend this
// when new sim state is added to entities — anything the sim READS on later
// ticks must be here, or desyncs in it will go undetected.
function detEntityHash(e){
  let h = 0x811c9dc5;
  h = detMix(h, e.id);
  h = detMixStr(h, e.type);
  h = detMixStr(h, e.btype || e.utype);
  h = detMix(h, e.team);
  h = detMixFloat(h, e.x);
  h = detMixFloat(h, e.y);
  h = detMixFloat(h, e.hp);
  h = detMixStr(h, e.task);
  h = detMix(h, e.target == null ? -1 : e.target);
  h = detMix(h, e.buildTarget == null ? -1 : e.buildTarget);
  h = detMix(h, e.garrisonTarget == null ? -1 : e.garrisonTarget);
  h = detMix(h, e.path ? e.path.length : -1);
  h = detMixFloat(h, e.moveT || 0);
  h = detMixFloat(h, e.progress || 0);
  h = detMixFloat(h, e.carrying || 0);
  h = detMixStr(h, e.carryType);
  // Per-tick action clocks — decremented every tick and read to gate the NEXT
  // attack / gather (logic.js updateUnit/updateBuilding). Unhashed, a diverged
  // reload/gather cadence is invisible until it moves hp or a resource count.
  h = detMix(h, e.atkCooldown || 0);
  h = detMix(h, e.gatherCooldown || 0);
  h = detMix(h, e.garrisonedIn == null ? -1 : e.garrisonedIn);
  h = detMix(h, e.complete ? 1 : 0);
  h = detMix(h, e.setup || 0);   // a trebuchet's set-up clock (sim-read: gates its moving and its shooting)
  if (e.guard) { const g = e.guard; h = detMixFloat(h, g.x); h = detMixFloat(h, g.y); h = detMix(h, g.tgt == null ? -1 : g.tgt); h = detMix(h, g.cd); h = detMix(h, g.scan); }   // a barracks' yard guard (sim-read)
  // Research rides the building entity — hash it so a divergent
  // research clock trips the checksum before it silently lands a mistimed
  // age-up or tech. target is a numeric age index OR a string tech key; fold
  // both slots so either divergence is caught.
  h = detMix(h, e.research ? e.research.tick : -1);
  h = detMix(h, e.research && typeof e.research.target === 'number' ? e.research.target : -1);
  h = detMixStr(h, e.research && typeof e.research.target === 'string' ? e.research.target : null);
  h = detMix(h, e.leashCooling ? 1 : 0); // bear leash hysteresis (sim-read)
  h = detMix(h, e.awake ? 1 : 0); h = detMix(h, e.spent ? 1 : 0); if (e.faceAng !== undefined) h = detMixFloat(h, e.faceAng); h = detMix(h, e.calmSince === undefined ? -1 : e.calmSince);
  h = detMix(h, e.rideLeft === undefined ? -1 : e.rideLeft); h = detMixFloat(h, e.eatLeft === undefined ? -1 : e.eatLeft); h = detMix(h, e.eatId === undefined ? -1 : e.eatId); h = detMix(h, e.offered ? 1 : 0); h = detMix(h, e.offerTo === undefined ? -1 : e.offerTo); h = detMix(h, e.homing ? 1 : 0); h = detMix(h, e.tameReadyAt || 0); h = detMix(h, e.flyTarget === undefined ? -1 : e.flyTarget);
  if (e.flyX !== undefined) { h = detMixFloat(h, e.flyX); h = detMixFloat(h, e.flyY); } // the dragon's sleep (sim-read)
  // Fields the sim reads on later ticks that previously went unhashed — a
  // divergence here only tripped the checksum once it eventually moved
  // hp/x/y, often far outside the resync window.
  h = detMixFloat(h, e.atk || 0);                 // age-up sweep mutates this
  // Sibling upgrade-mutated stats (UPGRADES, js/core.js), read on later ticks
  // like atk: range (fletching), speed+carryMax (wheelbarrow), maxHp (masonry/
  // fortified_wall). A diverged upgrade sweep is invisible until it moves a
  // position (speed), a resource return (carryMax), or an hp cap (maxHp).
  h = detMix(h, e.range || 0);
  h = detMixFloat(h, e.speed || 0);
  h = detMix(h, e.carryMax || 0);
  h = detMix(h, e.maxHp || 0);
  h = detMix(h, e.exhausted ? 1 : 0);             // farm lifecycle
  h = detMix(h, e.trainTick || 0);                // training clock
  h = detMixFloat(h, e.buildProgress || 0);       // construction clock
  // Multi-builder census (countSiteWorker, js/logic.js): lastWorkers sets the
  // shared build/repair rate NEXT tick; curWorkers/workTick roll into it.
  h = detMix(h, e.workTick || 0);
  h = detMix(h, e.curWorkers || 0);
  h = detMix(h, e.lastWorkers || 0);
  h = detMixFloat(h, e.repairAccum || 0);         // fractional repair-hp accrual
  h = detMix(h, e.rallyX == null ? -1 : e.rallyX);
  h = detMix(h, e.rallyY == null ? -1 : e.rallyY);
  h = detMix(h, e.rallyTargetId == null ? -1 : e.rallyTargetId);
  if (e.queue) { h = detMix(h, e.queue.length); for (let i = 0; i < e.queue.length; i++) h = detMixStr(h, e.queue[i]); }
  // Building garrison roster (js/logic.js): sim-mutated as units enter/eject
  // and drives arrow output + ejection order, so its contents ARE sim state.
  if (e.garrison) { h = detMix(h, e.garrison.length); for (let i = 0; i < e.garrison.length; i++) h = detMix(h, e.garrison[i]); }
  // Villager construction list (id order steers which foundation it builds
  // next — read/mutated all over js/logic.js).
  if (e.buildQueue) { h = detMix(h, e.buildQueue.length); for (let i = 0; i < e.buildQueue.length; i++) h = detMix(h, e.buildQueue[i]); }
  h = detMix(h, e.locked ? 1 : 0); // gate lock: read by walkable()/updateGates on later ticks
  h = detMix(h, e.rallyResourceType == null ? -1 : e.rallyResourceType); // auto-tasks spawned villagers (js/logic.js)
  h = detMix(h, e.gatherX == null ? -2 : e.gatherX); // villager tile claims steer OTHER villagers
  h = detMix(h, e.gatherY == null ? -2 : e.gatherY);
  h = detMix(h, e.explicitAttack === 'building' ? 2 : e.explicitAttack ? 1 : 0); // (what was ordered: a building's fall continues the assault)
  h = detMix(h, e.explicitReseed ? 1 : 0);
  h = detMixFloat(h, e.defendX || 0);
  h = detMixFloat(h, e.defendY || 0);
  h = detMix(h, e.savedTask ? 1 : 0);
  h = detMix(h, e.buildBackoffUntil || 0); // AI assigners read this on later ticks
  // Retry/throttle/avoid umbrellas (js/logic.js retryFail/avoidAdd): they
  // decide WHICH TICK pathfinding and give-up fire on — unhashed, a
  // divergence is invisible until it has already moved a position. Sorted
  // keys so JSON round-trips can't reorder the hash.
  if (e.retry) for (const k of Object.keys(e.retry).sort()) {
    h = detMixStr(h, k); h = detMix(h, e.retry[k].n); h = detMix(h, e.retry[k].next);
  }
  if (e.avoid) for (const k of Object.keys(e.avoid).sort()) {
    h = detMixStr(h, k); const a = e.avoid[k];
    h = detMix(h, a.length); for (let i = 0; i < a.length; i++) h = detMix(h, a[i]);
  }
  // THE exclusive standing order (issueOrder, js/commands.js) — explicit
  // per-field mix, never key iteration (JSON round-trips reorder keys).
  if (e.order) {
    h = detMixStr(h, e.order.kind);
    h = detMix(h, e.order.id == null ? -1 : e.order.id);
    h = detMixFloat(h, e.order.x == null ? -1 : e.order.x);
    h = detMixFloat(h, e.order.y == null ? -1 : e.order.y);
    // Convoy destination (follow → move conversion on leader death/arrival,
    // updateFollowOrder) — read on later ticks, so it IS sim state.
    h = detMix(h, e.order.gx == null ? -1 : e.order.gx);
    h = detMix(h, e.order.gy == null ? -1 : e.order.gy);
  } else {
    h = detMix(h, 0x51a17);
  }
  h = detMixStr(h, e.prevTask);
  // Stuck-watchdog watch entry (it force-clears tasks, so WHEN it fires is
  // sim state — see updateStuckWatchdog, js/logic.js).
  h = detMix(h, e.fledBearId == null ? -1 : e.fledBearId); // bear-hunt trigger (js/ai.js reads it)
  h = detMix(h, e.stepWait || 0); // blocked-lane wait counter (stepBlocked, js/pathfinding.js)
  h = detMixFloat(h, e.groupSpeed || 0); // formation pace cap (unitMoveSpeed, js/logic.js)
  h = detMix(h, e.stuck ? e.stuck.since : -1);
  h = detMixStr(h, e.stuck && e.stuck.sig);
  // Chase-progress watch (combatApproach, js/logic.js): decides WHEN a unit
  // gives up a target it can't advance on, so it's sim state.
  h = detMix(h, e.chaseProg ? e.chaseProg.since : -1);
  h = detMix(h, e.chaseProg ? e.chaseProg.id : -2);
  h = detMix(h, e.lastAtkTick == null ? -1 : e.lastAtkTick); // gates stuck-watchdog (js/logic.js)
  // Proven-unreachable stamp (stall resolver, js/logic.js): gates whether
  // retaliation and auto-acquire may re-lock that attacker — unhashed, a
  // diverged stamp changes future targeting invisibly.
  h = detMix(h, e.unreachUntil || 0);
  h = detMix(h, e.unreachId == null ? -1 : e.unreachId);
  // Trade cart route (updateTradeCart, js/logic.js): which Markets it shuttles
  // between and which leg it's on decide its pathing and gold delivery on later
  // ticks — unhashed, a diverged route is invisible until it moves gold/position.
  h = detMix(h, e.tradeHomeId == null ? -1 : e.tradeHomeId);
  h = detMix(h, e.tradeDestId == null ? -1 : e.tradeDestId);
  h = detMixStr(h, e.tradePhase);
  h = detMixStr(h, e.formation);      // its formation (set-formation): shapes its group orders
  h = detMix(h, e.formDir == null ? -1 : e.formDir);   // the way its last group order faced (a reform keeps it)
  h = detMixStr(h, e.stance);         // combat stance — now mid-game-settable via the HUD (set-stance cmd)
  h = detMix(h, e.retreatUntil || 0); // AI tactical retreat: gates retaliation/auto-acquire/retasking (js/ai.js, js/logic.js)
  h = detMix(h, e.lastEnemyHitTick == null ? -1 : e.lastEnemyHitTick); // retreat trigger (enemy-player hits only)
  h = detMix(h, e.lastMeleeHitTick == null ? -1 : e.lastMeleeHitTick); // ram rider-disembark trigger (melee only)
  if (e.possessed) h = detMix(h, 0x9055); // player-steered (the AI skips it); folded only when set
  h = detMix(h, e.lastDodgeTick || 0); // step-aside pacing (makeWayFor, js/loop.js): gates the next dodge
  h = detMix(h, e.dodgeCount || 0);   // …and the anti-dance stubbornness (isStubborn)
  if (e.idleFarm != null) h = detMix(h, e.idleFarm); // idle farmer's exhausted plot: it strolls to the centre (logic.js)
  if (e.freeVillagerQueued) h = detMix(h, 0xf7ee); // this queue holds the free rescue villager (refunds read it)
  if (e.woodDebt || e.stoneDebt) { h = detMixFloat(h, e.woodDebt || 0); h = detMixFloat(h, e.stoneDebt || 0); } // repair's fractional cost carry (logic.js)
  if (e.eatTicks) h = detMix(h, e.eatTicks); // a grazing sheep stands (it gates the wander roll, simRandom)
  if (e.gateProgress) h = detMixFloat(h, e.gateProgress); // a gate's door swing (isOpen, which walkable() reads, derives from it)
  if (e.pressWalk != null) h = detMix(h, e.pressWalk); // the tick it last pressed: a press under way walks on to contact (logic.js)
  if (e.salvage) for (const k of Object.keys(e.salvage).sort()) { h = detMixStr(h, k); h = detMix(h, e.salvage[k]); } // an upgrade site's undo (refundFoundation)
  return h >>> 0;
}

// ---- detEntityHash coverage guard (dev/test only — never the hot path) ----
// detEntityHash's field coverage is maintained BY HAND: a new sim-read entity
// field nobody folds in here desyncs invisibly (silent until it eventually
// moves x/y). detEntityCoverageGaps walks live entities and flags any key that
// is neither hashed nor on the viewer/derived allow-list, so a forgotten field
// fails a test (tools/behavior-tests.js) instead of a mystery MP desync. When it
// flags a key: fold it into detEntityHash AND list it in DET_HASHED_KEYS if the
// sim reads it on a later tick; otherwise add it to DET_UNHASHED_KEYS.
const DET_HASHED_KEYS = new Set([
  'id','type','btype','utype','team','x','y','hp','task','target','buildTarget','guard',
  'garrisonTarget','path','moveT','progress','carrying','carryType','atkCooldown',
  'gatherCooldown','garrisonedIn','complete','research','leashCooling','atk','range',
  'speed','carryMax','maxHp','exhausted','trainTick','buildProgress','workTick',
  'curWorkers','lastWorkers','repairAccum','rallyX','rallyY','rallyTargetId','queue',
  'garrison','buildQueue','locked','rallyResourceType','gatherX','gatherY',
  'explicitAttack','explicitReseed','defendX','defendY','savedTask','buildBackoffUntil','retry','avoid',
  'order','prevTask','fledBearId','stepWait','groupSpeed','stuck','chaseProg',
  'lastAtkTick','unreachUntil','unreachId','tradeHomeId','tradeDestId','tradePhase','lastDodgeTick','dodgeCount',
  'stance','formation','formDir','retreatUntil','lastEnemyHitTick','lastMeleeHitTick','possessed','idleFarm','freeVillagerQueued','awake','calmSince','spent','faceAng','rideLeft','eatLeft','eatId','offered','offerTo','homing','tameReadyAt','flyTarget','flyX','flyY','woodDebt','stoneDebt','eatTicks','gateProgress','salvage','pressWalk',
]);
// Viewer-only, cosmetic, constant-from-type, or derivable from already-hashed
// state — legitimately NOT hashed:
const DET_UNHASHED_KEYS = new Set([
  'fromX','fromY',        // render interpolation anchor (derived from x/path/moveT)
  'tx','ty',              // creation copy of x/y, not sim-mutated
  'dir','facing','facingNorth','pendingDir','pendingDirT', // sprite facing (render-only)
  'female','foodSrc','lastX','lastY','smoothX','smoothY', // cosmetic/render signals
  'buildTime',            // = BLDGS[btype].buildTime (derived from hashed btype)
  'food','maxFood',       // huntable/farm food capacity (constant, not sim-mutated)
  'w','h',                // footprint dims (constant from type)
  'homeX','homeY',        // animal wander anchor (set once to spawn pos, deterministic)
  'breathTick','breathX','breathY', // the dragon's flame for the renderers (the sim never reads them)
  'eatingGrass',          // = eatTicks > 0 that tick (the renderer's grazing pose)
  'lastHitTick',          // the minimap's hit blink (the sim reads lastEnemyHitTick/lastMeleeHitTick)
  'isOpen',               // = gateProgress > 0.5, recomputed every tick (loop.js) from hashed gateProgress
]);
// Entity keys present on live entities that are neither hashed nor allow-listed.
// Empty array === full coverage. Call from tests, never inside the tick.
function detEntityCoverageGaps(){
  const gaps = new Set();
  for (const e of entities) {
    for (const k in e) {
      if (!DET_HASHED_KEYS.has(k) && !DET_UNHASHED_KEYS.has(k)) gaps.add(k);
    }
  }
  return Array.from(gaps).sort();
}

// Full sim-state checksum for the current tick. Order-sensitive over the
// entities array (array order IS sim state under lockstep).
function simChecksum(){
  let h = 0x811c9dc5;
  h = detMix(h, tick);
  for (let i = 0; i < entities.length; i++) h = detMix(h, detEntityHash(entities[i]));
  for (let t = 0; t < resources.length; t++) {
    let r = resources[t];
    h = detMixFloat(h, r.food); h = detMixFloat(h, r.wood);
    h = detMixFloat(h, r.gold); h = detMixFloat(h, r.stone);
    h = detMix(h, r.prepaidFarms || 0);
    h = detMix(h, window.bellRinging && window.bellRinging[t] ? 1 : 0); // the town bell (the AI's shelter reaction reads it)
  }
  // GLOBAL commodity exchange prices (marketPrices, js/core.js) — one shared
  // table (AoE2), sim state mutated by execMarketTrade; a diverged price
  // desyncs every future buy/sell.
  h = detMix(h, marketPrices.food); h = detMix(h, marketPrices.wood); h = detMix(h, marketPrices.stone);
  for (let i = 0; i < projectiles.length; i++) {
    let p = projectiles[i];
    h = detMix(h, p.id);
    h = detMixFloat(h, p.x); h = detMixFloat(h, p.y);
    h = detMixFloat(h, p.tx); h = detMixFloat(h, p.ty);
    h = detMix(h, p.aimId == null ? -1 : p.aimId); // gaia stray-arrow gate reads it at impact (js/loop.js)
  }
  // Map tiles: terrain + remaining resources are sim state (gather
  // depletion, farm exhaust/reseed rewrite them) — unhashed, a divergent
  // tree stump only surfaced when some unit's position later differed.
  for (let y = 0; y < MAP; y++) {
    let row = map[y];
    for (let x = 0; x < MAP; x++) {
      h = detMix(h, row[x].t);
      if (row[x].res) h = detMixFloat(h, row[x].res);
    }
  }
  h = detMix(h, nextId);
  h = detMix(h, nextProjectileId);
  // Per-team explored/visible grids (teamExploredGrid, js/core.js): sim state
  // — tileHiddenForTeam gates placement/gather-tasking for EVERY team and
  // teamVisGrid feeds all spotting (entityVisibleToTeam: acquire/retention
  // and the AI's whole intel pipeline — information parity), so a divergent
  // grid steers decisions before it ever moves a position. Fold only
  // the set cells (position- and value-sensitive); the unexplored majority is
  // skipped, so it's cheap early and grows with the front, like the map-res
  // hash above. Tolerate absence for older states.
  // The fog setting is hashed WHEN SET (not as an unconditional 0/1): fog-on
  // checksums stay byte-comparable across versions (the cross-version
  // equivalence promise on end.checksum), while a peer disagreement still
  // trips loudly — the fog-off peer mixes this extra value AND skips the grid
  // fold the fog-on peer performs.
  if (window.fogDisabled) h = detMix(h, 0x0F06);
  // Skipped under All-Visible: the grids are unmaintained (updateTeamVision
  // early-returns) and every read short-circuits, so they're dead state.
  if (!window.fogDisabled && typeof teamExploredGrid !== 'undefined' && teamExploredGrid) {
    for (let t = 0; t < teamExploredGrid.length; t++) {
      let g = teamExploredGrid[t];
      if (!g) continue;
      let gh = t;
      for (let i = 0; i < g.length; i++) if (g[i]) gh = detMix(gh, i * 4 + g[i]);
      h = detMix(h, gh);
    }
  }
  // popUsed/popCap are deliberately NOT hashed: they are viewer-relative
  // caches of teamPopUsed(myTeam), legitimately different on host vs guest.
  // Seeded sim PRNG state (added with the PRNG migration); tolerate absence
  // so the harness works before that lands.
  if (typeof simRngState !== 'undefined') h = detMix(h, simRngState);
  // Per-team controllers + AI plan state (js/core.js): sim state — a
  // host/guest settings disagreement or an AI brain diverging under
  // rollback must trip the checksum instead of surfacing as slow mystery
  // desync. Scalar digest only (intel counts/wall progress fold into it).
  h = detMix(h, NUM_TEAMS);
  for (let t = 0; t < NUM_TEAMS; t++) {
    let c = teamControllers[t];
    h = detMix(h, c && c.type === 'ai' ? 1 : 0);
    let ai = AI_STATES && AI_STATES[t];
    if (ai) {
      h = detMix(h, ai.tick);
      h = detMix(h, ai.waveCount);
      h = detMix(h, ai.gateBuilt ? 1 : 0);
      h = detMix(h, ai.lastWaveTick == null ? -1 : ai.lastWaveTick);
      h = detMix(h, ai.lastWaveGlobalTick == null ? -1 : ai.lastWaveGlobalTick);
      h = detMix(h, ai.lastWaveSize || 0);                                  // the last attack's size (reported)
      h = detMix(h, ai.lastRaidTick == null ? -1 : ai.lastRaidTick);       // the Feudal raid cadence
      { const sq = ai.squad;                                                   // the field squad (controlAIMilitary)
        h = detMix(h, sq ? 1 : 0);
        if (sq) { h = detMix(h, sq.state); h = detMix(h, sq.x); h = detMix(h, sq.y); h = detMix(h, sq.raid); h = detMix(h, sq.power);
          h = detMix(h, sq.since); h = detMix(h, sq.best == null ? -1 : sq.best); h = detMix(h, sq.ids.length); for (const id of sq.ids) h = detMix(h, id); } }
      h = detMix(h, ai.militiaUntil == null ? -1 : ai.militiaUntil);        // civilian-militia window (bell suppression)
      h = detMix(h, ai.savingForAge ? 1 : 0);
      h = detMix(h, ai.lastAgeUpTick == null ? -1 : ai.lastAgeUpTick);
      // War-state memory: the bell reads lastBaseHitTick EVERY tick and the
      // under-attack doctrine (walls/eco/garrison-recall) gates on it —
      // both were unhashed sim state (pre-existing gap; seenWarTick is its
      // classifier cursor).
      h = detMix(h, ai.lastBaseHitTick == null ? -1 : ai.lastBaseHitTick);
      h = detMix(h, ai.seenWarTick == null ? -1 : ai.seenWarTick);
      h = detMix(h, ai.warNoticeTick == null ? -1 : ai.warNoticeTick);
      // Scout bookkeeping steers controlAIScouts/ensureAIScout on later ticks.
      h = detMix(h, ai.baseSurveyed ? 1 : 0);
      h = detMix(h, ai.surveyIdx || 0);
      h = detMix(h, ai.lastScoutTrainTick == null ? -1 : ai.lastScoutTrainTick);
      if (ai.intel) {
        // Intel MEMORY (information parity): remembered TC coords, contact
        // memory and the decaying strength table are all read on later
        // ticks (waves march on them) — every carried field folds in.
        // unitCounts stays out BY DESIGN: rebuilt before every read within
        // one updateAI call (derived, never carried — see freshAIIntel).
        h = detMix(h, ai.intel.strength || 0);
        h = detMix(h, ai.intel.tcSeen ? 1 : 0);
        h = detMix(h, ai.intel.tcX || 0);
        h = detMix(h, ai.intel.tcY || 0);
        h = detMix(h, ai.intel.tcTeam == null ? -1 : ai.intel.tcTeam);
        h = detMix(h, ai.intel.contactX == null ? -1 : ai.intel.contactX);
        h = detMix(h, ai.intel.contactY == null ? -1 : ai.intel.contactY);
        h = detMix(h, ai.intel.contactTick == null ? -1 : ai.intel.contactTick);
        for (let u = 0; u < NUM_TEAMS; u++) h = detMix(h, (ai.intel.strengthByTeam && ai.intel.strengthByTeam[u]) || 0);
      }
      if (ai.wallPlan) h = detMix(h, ai.wallPlan.reduce((s, p) => s + (p.done ? 1 : 0), 0));
      // The ring's geometry and its gates' state steer rallies, flanks and gate rebuilds on later ticks.
      h = detMix(h, ai.gateTile ? ai.gateTile.x : -1); h = detMix(h, ai.gateTile ? ai.gateTile.y : -1);
      h = detMix(h, ai.gatePairs ? ai.gatePairs.length : -1);
      if (ai.gatesDone) for (let gi = 0; gi < (ai.gatePairs ? ai.gatePairs.length : 0); gi++) h = detMix(h, ai.gatesDone[gi] ? 1 : 0);
      h = detMixFloat(h, ai.wallRadiusUsed || 0); h = detMixFloat(h, ai.wallCx || 0); h = detMixFloat(h, ai.wallCy || 0);
      if (ai.dangerZones) for (const z of ai.dangerZones) { h = detMix(h, z.x); h = detMix(h, z.y); h = detMix(h, z.until); h = detMix(h, z.bearId || -1); }
    }
    let hit = lastTeamHit && lastTeamHit[t];
    h = detMix(h, hit ? hit.tick : -1);
    h = detMix(h, hit && hit.coreTick != null ? hit.coreTick : -1);
    if (hit) { h = detMixFloat(h, hit.x); h = detMixFloat(h, hit.y); h = detMix(h, hit.core ? 1 : 0);   // (where: the siege hold / bell direction read it)
      h = detMixFloat(h, hit.coreX == null ? -1 : hit.coreX); h = detMixFloat(h, hit.coreY == null ? -1 : hit.coreY); }
    h = detMix(h, allianceOf(t));
    h = detMix(h, defeatedTeams && defeatedTeams[t] ? 1 : 0);
    h = detMix(h, teamAge && teamAge[t] || 0);
    h = detMix(h, teamTechs && teamTechs[t] || 0);
    h = aiScriptChecksum(h, t); // the seat's AI script and what it has set (js/aiscript.js)
  }
  h = scenarioChecksum(h); // scenario trigger state (js/triggers.js); unchanged without a script
  return h >>> 0;
}

// Per-entity hash list: when peers disagree on simChecksum at tick T, diff
// these arrays to find the first divergent entity instead of eyeballing
// the whole world.
function simEntityHashes(){
  return entities.map(e => ({ id: e.id, h: detEntityHash(e) }));
}

// Called from update() once per completed sim tick when DET.enabled.
function detAfterTick(){
  if (tick % DET.every !== DET.phase) return;
  DET.history.push({ tick: tick, sum: simChecksum() });
  if (DET.history.length > DET.historyMax) DET.history.shift();
}

// ---- Command journal (replay) ----
// detStartLog at match start (records the sim seed once the PRNG lands);
// detRecordCommand from the command queue's enqueue path so a full game is
// reproducible as {seed, settings, commands}.
function detStartLog(seed, settings){
  DET.log = { seed: seed, settings: settings || {}, commands: [] };
}
function detRecordCommand(execTick, team, seq, cmd){
  if (DET.log) DET.log.commands.push({ execTick: execTick, team: team, seq: seq, cmd: cmd });
}
// Console entry point (no in-code callers by design): paste `detDumpLog()`
// in devtools to export the seed+command journal for replay/diffing.
function detDumpLog(){
  return JSON.stringify(DET.log);
}

// ---- Non-deterministic-math tripwires ----
// While the sim tick runs in strict mode, any un-migrated call to an engine-
// defined math function throws immediately with a stack pointing at the
// offender. Math.random is non-deterministic; Math.hypot and the trig
// functions (sin/cos/tan/atan2) are spec'd as "implementation-dependent
// approximations" (unlike correctly-rounded Math.sqrt), so they can differ in
// the last bits across engines and desync — use the sim* replacements instead.
// Cosmetic code running outside update() is unaffected.
const _detTrapped = {}; // fn name -> original, captured lazily on first trap install
const DET_TRAP_FNS = {
  random: 'simRandom()',
  hypot:  'simHypot()',
  sin:    'simSin()',
  cos:    'simCos()',
  tan:    'simSin()/simCos()',
  atan2:  'simAtan2()',
};
function detEnterSim(){
  if (!DET.strict) return;
  for (let name in DET_TRAP_FNS){
    if (!(name in _detTrapped)) _detTrapped[name] = Math[name];
    Math[name] = function(){
      detExitSim(); // restore before throwing so cosmetic code keeps working after the trap fires
      throw new Error('DET: Math.' + name + ' called inside sim tick — migrate this call site to ' + DET_TRAP_FNS[name]);
    };
  }
}
function detExitSim(){
  for (let name in _detTrapped) Math[name] = _detTrapped[name];
}
