// ---- MULTIPLAYER: PeerJS connection plumbing ----
// This file only owns the WebRTC connection lifecycle — a HOST-RELAY STAR:
// every guest holds exactly one DataConnection to the host, and the host
// holds one per guest in a seat-keyed registry (netGuests below). Guests
// never talk to each other directly; js/net-relay.js forwards what needs
// forwarding. This file knows nothing about game state; js/lockstep.js
// (command exchange + resync) and js/net-sync.js (host-crash recovery)
// register themselves via onNetMessage() below rather than this file
// reaching into game logic directly.
//
// Guest identity: each browser generates one persistent token
// (localStorage) and announces it in a 'hello' right after connecting.
// The host binds token → seat, so a reconnect (new tab, new PeerJS id,
// same browser) lands on the same seat. Binding is EXACT-token-only — no
// takeover heuristics (a fresh unknown connection mid-match is denied,
// not guessed into a seat; pre-match it just gets a fresh lobby seat).
//
// Message envelope: every message sent over the DataConnection is a plain
// object {type: 'cmd-ls'|'tick'|'hello'|'bye'|..., ...payload}.
//
// Every message is compressed before it hits the wire: JSON.stringify →
// deflate-raw (via the browser's built-in CompressionStream) → raw bytes.
// Measured on a real ~13KB mid-game sync payload, this shrinks it to
// ~1.8KB (~7x) — JSON's repeated key names and structure compress far
// better than anything a hand-rolled key-shortening scheme would realistic-
// ally achieve, for zero ongoing maintenance cost. Applied uniformly to
// 'cmd' messages too (not just 'sync') for one code path — they're tiny
// enough that compression overhead is negligible either way. (Resync/
// recovery state payloads are far larger and benefit even more.)
//
// Since every send is already fully-encoded bytes, the connection uses
// PeerJS's serialization:'none' — sending the ArrayBuffer/Uint8Array
// straight over the RTCDataChannel with no further object-tree encoding
// layer (BinaryPack) in between.

let netPeer = null;
let netMessageHandlers = [];

// ---- HOST-SIDE GUEST REGISTRY ----
// seat -> {conn, seat, token, name, connected, lastRecvAt, kicked}.
// `seat` is the lobby seat index == the sim team id (host is always 0, so
// guest seats are 1..7). A record outlives its connection: a drop marks it
// connected=false but keeps token/seat so the same browser can rejoin its
// own seat mid-match. Only an explicit teardown (or the lobby splicing a
// departed seat) removes records.
let netGuests = new Map();
// Connections that have opened but not yet sent 'hello' — nothing but
// hello/proto is accepted from them, and they're closed if the hello
// never arrives (deadline enforced by the heartbeat sweep below).
let netPendingConns = [];
const NET_HELLO_DEADLINE_MS = 5000;

function netGuestBySeat(seat){ return netGuests.get(seat) || null; }
function netGuestByConn(conn){
  for (const r of netGuests.values()) if (r.conn === conn) return r;
  return null;
}
function netConnectedGuestSeats(){
  let seats = [];
  for (const r of netGuests.values()) if (r.connected) seats.push(r.seat);
  return seats;
}
// Honor-system reclaim: seats a returning guest with an UNKNOWN identity may
// pick from — a human seat whose guest is currently disconnected and not kicked.
// (Loading a saved MP game seeds every human seat as disconnected, so all of
// them are offerable.) The host still binds the claim, so it stays authoritative.
// A person may still sit here: a town's own seat while it is a player's (not handed to the AI for good); a seat
// sharing a town always.
function netSeatOpen(seat){ return seat >= NUM_TEAMS ? seat < seatCount() : !teamControllers[seat] || seatHasPerson(seat); }
function reclaimableSeats(){
  let out = [];
  for (const r of netGuests.values()) {
    if (r.connected || r.kicked) continue;
    if (!netSeatOpen(r.seat)) continue;
    out.push({
      seat: r.seat,
      name: r.name || seatName(r.seat),
      color: (typeof teamColorMap !== 'undefined' && teamColorMap && teamColorMap[seatTeam(r.seat)]) || null,
    });
  }
  out.sort((a, b) => a.seat - b.seat);
  return out;
}
// On the host, the netConnected global means "at least one guest is
// connected" — kept true/false here so the many existing role-agnostic
// `netConnected` checks (chat gate, net-stats, save resume) keep working.
function updateHostConnected(){
  if (netRole === 'host') netConnected = netConnectedGuestSeats().length > 0;
}

// The persistent identity announced in 'hello' is TWO-part, because one
// browser can legitimately run several tabs of the same game (local
// testing does this constantly):
//   token — per-BROWSER (localStorage): survives tab close, so a player
//           who lost their tab can reopen the link and reclaim their seat.
//   tab   — per-TAB (sessionStorage): survives reload of the same tab,
//           distinct across tabs, so two local tabs never collide.
// Binding rules (hostHandleHello): exact token+tab match always rebinds
// (same tab reloading — supersede its half-dead old connection even if the
// watchdog hasn't noticed yet); token match against a DISCONNECTED record
// rebinds (tab closed, new tab reclaiming the seat); anything else is a
// new client. Plain Math.random fallback is fine — transport identity,
// not sim.
function mpRandomId(){
  return (typeof crypto !== 'undefined' && crypto.randomUUID) ? crypto.randomUUID()
    : Math.random().toString(36).slice(2) + Date.now().toString(36);
}
function mpClientToken(){
  try {
    let t = localStorage.getItem('aoeMpClientId');
    if (!t) { t = mpRandomId(); localStorage.setItem('aoeMpClientId', t); }
    return t;
  } catch (e) {
    // Storage blocked (rare) — a per-page token still allows same-tab flows.
    if (!window.__mpMemToken) window.__mpMemToken = 'mem-' + mpRandomId();
    return window.__mpMemToken;
  }
}
function mpTabId(){
  try {
    let t = sessionStorage.getItem('aoeMpTabId');
    if (!t) { t = mpRandomId(); sessionStorage.setItem('aoeMpTabId', t); }
    return t;
  } catch (e) {
    if (!window.__mpMemTab) window.__mpMemTab = 'mem-' + mpRandomId();
    return window.__mpMemTab;
  }
}

// Bumped whenever the sync/command wire format changes incompatibly (seq
// numbers, payload fields, new message types the peer must understand).
// Both peers exchange it right after connecting (onNetConnectionOpen,
// js/init.js) — this is a static GitHub Pages game, so one player having a
// stale cached build while the other has today's is a very real failure
// mode that otherwise surfaces as inexplicable desync instead of a clear
// "refresh your page".
const NET_PROTOCOL_VERSION = 55; // v55: a steered villager gathers on its own but holds a full load till the player banks it; units keep apart by their drawn size — walkers by their length (crowdedAhead), standing units by their bodies (separateUnits), walkers meeting head-on keep right (WALKER_SIDESTEP on) — sim trajectories differ; v54: a barracks' yard guard (e.guard: a spearman who strikes from inside its yard — sim rule, hashed); v53: fighters step in without walking into bodies (press hysteresis: pressWalk hashed), chasers share one approach plan with claimed contact tiles, the AI's field squad grows to commitPercent of the army in waveCap groups — sim trajectories differ; v52: formations laid on whole tiles turned to 8 directions, siege takes a formation, a new formation reforms the group at once (formDir hashed); v51: formations — e.formation (hashed) and the 'set-formation' command; v50: a trebuchet sees 18 tiles (AoC LOS; sim vision: peers must agree); v49: AI reaction time in real seconds (aiReactTicks/aiPace), easy AI eased, units train only where they belong; v48: a unit nudged off its tile centre beside a building steps onto it to make contact (sim rule: a hauler no longer freezes); v47: knights train at the Castle; the dragon takes its next prey at once and pivots faster standing (sim rules); v46: a trebuchet hits a unit 15% of the time (AoC accuracy; sim rules: peers must agree); v45: the Castle and the Trebuchet (new building and unit, its set-up clock hashed); v44: the ridden dragon aims its fire at its target; v43: it picks its own targets (sim rules: peers must agree). v42: shared towns — several players on one team: commands are keyed by seat, lockstep-start/-resume carry yourSeat + co (js/core.js coSeats), lobby seats carry `with`; v41: the match's Dragon option rides lockstep-start ('dragon'); an Easy AI spares villagers only while their town stands; v40: AI: no houses past the population limit, builds houses ahead when rich, cuts wood beyond a bare town; press-to-contact keeps findPath's corner rule; v39: AI camps keep their distance from earlier camps (retired ones too); v38: the AI keeps a walking lane round what it builds; v37: a dragon brought down mid-meal lets its sheep go; the knockout counts only a finished Town Center; v36: the dragon's ride is two minutes of game time (30 s at 4x, a minute at 2x, two at 1x); v35: a sheep is offered to the dragon by ordering it onto it (offerTo), not by grazing near; v34: the dragon eats its offering before the ride (eatLeft / eatId / offered: sim state); v33: the dragon can be ridden (a sheep offered to it: flight, its own hashed state, 'dragon-fire'), a lost Town Center can be rebuilt, the AI never resigns — an older peer would desync; v32: a dropped player no longer pauses the match — 'match-presence' (missing seats + the shared pause flag), 'pause-request', and the stand-in set-controller; v31: a menu no longer pauses a multiplayer match (guest-menu and the menu match-pause are gone); v30: the input-delay cap is wall time (inputDelayMax), so an older peer would drop far-ahead commands; v29: trade gold strictly by Market distance (tradeGold: none inside the deadzone, paid for the route it ends on); v28: up to 10 seats; v27: chasers re-aim on per-unit ticks and chase searches are budgeted per tick (combatApproach) — sim trajectories differ; v26: up to 8 seats, the 'huge' map size and the 5-8 player ring layout (setMapSize) — an older peer would build a different map; v25: AI scripts — an AI seat's plan rides its controller (lobby seats aiPlan/aiScript, lockstep-start), its levers in AI state (hashed); v24: tick reports carry `sl` (how early each sender's commands arrived) and each peer adapts its own input delay; v23: snapshots/resync carry the map packed (terrain + resources arrays; occupancy re-derived), checksums every 10th tick; v22: snapshots/resync carry the scenario trigger script + state (js/triggers.js), the 'scenario-signal' command; v21: the field-squad AI army, region-based reachability and local region mending, AI economy/shelter changes — sim trajectories differ, mixed versions would desync; v20: vision refreshes at the START of the tick, archers' own attack line at spawn, resync carries numTeams + resends a guest's pending commands (deduped by team+seq) — mixed versions would desync; v19: character-mode 'halt' command (a steered unit stops where it is) + the 2026-09 sim changes (2 farmers per farm, AI shelter break-out / wave join, timebase fixes) — mixed versions would desync; v18: character mode — autopilot + possess commands (e.possessed hashed, the AI skips it); v17: Ballistics (projectiles lead a moving target) plus footprint-aware attack approach/acquire and closest-approach walks — sim trajectories differ, so mixed versions would desync; v16: manual research — per-team teamTechs bitmask replaces auto-applied age-up upgrades (techs researched at their owning buildings, age-up at the TC), folded into simChecksum + snapshots, so mixed versions would desync; v15: honor-system seat reclaim — host offers a 'seat-list' of reclaimable (disconnected human) seats to an unknown-identity mid-match/save-load joiner instead of a flat denial, guest answers 'claim-seat'; ALSO the checksum now folds 6 more entity fields (atkCooldown/gatherCooldown/range/speed/carryMax/maxHp), so mixed versions would desync; v14: AI information parity — vision-grid AI spotting (aiVisibleEnemies via entityVisibleToTeam), phase-anchored vision refresh cadence (VISION_REFRESH_PERIOD), intel memory (dense decaying strengthByTeam, contact + remembered-TC marches, ghost-clearing) and tileHiddenForTeam applying to AI teams: sim semantics changed, mixed versions would desync; v13: the exclusive order slot (e.order replaces guard*/followId/autoScout/moveGoal on entities; sim leash/acquire/order semantics changed — mixed versions would desync); v12: host-relay star for up to 4 players — 'hello'/'welcome' seat binding, relayed cmd-ls/tick/chat carry `from`, per-recipient yourSeat/yourTeam in lobby-sync/lockstep-start/lockstep-resume, match-pause/set-controller; v11: pre-match lobby handshake (lobby-open/lobby-sync/lobby-seat, js/lobby.js) + names/colors in lockstep-start/lockstep-resume; ALSO genMap main-stone/gold placement search widened (js/map.js) — same seed yields a different map than v10, so mixed versions would desync; v10: battering ram is a trainable sim unit (js/core.js UNITS.ram); v9: age-up upgrade cards change sim math (js/core.js UPGRADES); v8: age system — teamAge + TC research in snapshots and simChecksum (js/core.js AGES)

// CompressionStream/DecompressionStream are stream-based (write in, read
// chunks out), so both directions are inherently async. A single already-
// fully-buffered input (our whole JSON string) drains in one microtask
// hop or two, but the ORDER two overlapping async calls happen to resolve
// in is not guaranteed to match the order they were started — and the
// rest of the system (e.g. lockstep's resync barrier assuming commands
// sent before the resync arrive before it) depends on messages being
// processed in the order they were sent/received. Each direction gets its own promise chain
// below so sends/receives are always processed strictly in call order,
// regardless of individual compress/decompress timing.
async function compressMessage(msg){
  let bytes = new TextEncoder().encode(JSON.stringify(msg));
  let cs = new CompressionStream('deflate-raw');
  let writer = cs.writable.getWriter();
  writer.write(bytes);
  writer.close();
  let chunks = [];
  let total = 0;
  let reader = cs.readable.getReader();
  while (true) {
    let { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    total += value.length;
  }
  let out = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) { out.set(c, offset); offset += c.length; }
  return out;
}

async function decompressMessage(data){
  let bytes = data instanceof Uint8Array ? data : new Uint8Array(data);
  let ds = new DecompressionStream('deflate-raw');
  let writer = ds.writable.getWriter();
  writer.write(bytes);
  writer.close();
  let chunks = [];
  let total = 0;
  let reader = ds.readable.getReader();
  while (true) {
    let { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    total += value.length;
  }
  let out = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) { out.set(c, offset); offset += c.length; }
  return JSON.parse(new TextDecoder().decode(out));
}

// Running totals of actual wire bytes (measured post-compression, not the
// pre-compression JSON size). Displayed in the classic skin's #net-stats
// readout below; also handy from the console when debugging sync traffic.
let netBytesSent = 0;
let netBytesReceived = 0;

// ---- NET STATS (upper-right, next to the fullscreen button) ----
// Upload/download rate + total transferred, refreshed once a second, in
// BOTH skins — but only where there's chrome room for it: hidden on touch
// devices and whenever the window is too narrow for the readout to coexist
// with the resource bar and the fullscreen/menu buttons. Display-only —
// the counters above accumulate regardless.
(function(){
  let lastSent = 0, lastRecv = 0, lastT = performance.now(), lastTick = 0;
  const fmtRate = bps => bps >= 100 * 1024
    ? (bps / (1024 * 1024)).toFixed(2) + ' MB/s'
    : (bps / 1024).toFixed(1) + ' KB/s';
  setInterval(() => {
    const el = byId('net-stats');
    if (!el) return;
    const ls = typeof lockstepEnabled === 'function' && lockstepEnabled();
    // The net/sim readout is a CLASSIC-skin feature only. The modern skin
    // (index.html) keeps its chrome clean — no transfer stats in its top
    // bar at any size. Classic shows the full ↑/↓/Σ·tps readout on desktop
    // and a compact tps/delay line on mobile lockstep matches.
    const classic = document.body.classList.contains('classic-ui');
    const roomFor = !(typeof isMobile !== 'undefined' && isMobile) && window.innerWidth >= 700;
    const active = classic && (roomFor || (isMobile && ls)) && netRole && netConnected;
    el.style.display = active ? 'flex' : 'none';
    if (!active) return;
    const now = performance.now(), dt = (now - lastT) / 1000 || 1;
    const up = (netBytesSent - lastSent) / dt;
    const down = (netBytesReceived - lastRecv) / dt;
    // Sim pace: ticks actually produced per real second. Full rate is
    // TPS*GAME_SPEED (40 at the default 2x, TPS=20); lower means the lockstep gate
    // (connection) or the device itself can't keep up. d = current input
    // delay in ticks (the adaptive buffer, js/lockstep.js).
    const t = Math.floor(tick);
    const tps = gameStarted && !gamePaused ? Math.max(0, Math.round((t - lastTick) / dt)) : 0;
    lastTick = t;
    lastSent = netBytesSent; lastRecv = netBytesReceived; lastT = now;
    const simTxt = ls ? (tps + 'tps d' + INPUT_DELAY_TICKS) : (tps + 'tps');
    if (roomFor) {
      const totalMB = ((netBytesSent + netBytesReceived) / (1024 * 1024)).toFixed(2);
      el.textContent = '↑ ' + fmtRate(up) + '  ↓ ' + fmtRate(down) + '  Σ ' + totalMB + ' MB  ·  ' + simTxt;
    } else {
      el.textContent = simTxt; // compact mobile lockstep readout
    }
  }, 1000);
  // The 1s cadence would leave the box overlapping the resource bar for up
  // to a second after a shrink — hide immediately on resize instead.
  window.addEventListener('resize', () => {
    const el = byId('net-stats');
    if (el && window.innerWidth < 700) el.style.display = 'none';
  });
})();

// Dev-only fault injection, settable from the console (nothing in the app
// sets these). Chrome's network throttling does NOT touch WebRTC, so this
// is the practical way to reproduce real-link conditions on one machine:
//   NET_TEST_DELAY_MS = 300      // serial per-message delay (throughput cap)
//   NET_TEST_DROP_RATE = 0.05    // randomly drop 5% of outgoing messages
let sendQueue = Promise.resolve();
function queueSend(conn, msg){
  sendQueue = sendQueue
    .then(() => compressMessage(msg))
    .then(bytes => window.NET_TEST_DELAY_MS
      ? new Promise(res => setTimeout(() => res(bytes), window.NET_TEST_DELAY_MS))
      : bytes)
    .then(bytes => {
      // NET_TEST_LATENCY_MS: PARALLEL per-message latency (unlike
      // NET_TEST_DELAY_MS above, which serializes and therefore caps
      // throughput) — the realistic way to fake link RTT. Equal timeout
      // per message keeps FIFO ordering.
      if (window.NET_TEST_LATENCY_MS) {
        let delayed = bytes;
        setTimeout(() => {
          if (!netConnected || !conn) return;
          netBytesSent += delayed.length;
          try { conn.send(delayed); } catch (e) {}
        }, window.NET_TEST_LATENCY_MS);
        return;
      }
      if (window.NET_TEST_DROP_RATE && Math.random() < window.NET_TEST_DROP_RATE) return;
      netBytesSent += bytes.length;
      conn.send(bytes);
    })
    .catch(err => console.error('Net send failed (message dropped):', err));
}

let recvQueue = Promise.resolve();
// `conn` is passed on the HOST so the message can be attributed to a seat
// at dispatch time (after the async decompress — the binding may complete
// between arrival and dispatch, and FIFO ordering guarantees the hello
// that binds it is processed first). Guests pass nothing: their only link
// is the host.
function queueReceive(data, conn){
  netBytesReceived += (data instanceof Uint8Array ? data : new Uint8Array(data)).length;
  recvQueue = recvQueue
    .then(() => decompressMessage(data))
    .then(msg => {
      if (netRole === 'host' && conn) {
        if (!msg || typeof msg !== 'object') return;
        if (msg.type === 'hello') { hostHandleHello(msg, conn); return; }
        // A seat-picker answer arrives on a still-unbound conn (the joiner was
        // offered a list, never seated) — handle it before the rec lookup.
        if (msg.type === 'claim-seat') { hostHandleClaimSeat(msg, conn); return; }
        let rec = netGuestByConn(conn);
        if (!rec) {
          // Unbound connection: nothing but proto is meaningful before
          // its hello arrives — drop everything else unattributed.
          if (msg.type === 'proto') {
            let pend = netPendingConns.find(p => p.conn === conn);
            if (pend) pend.protoV = msg.v; // gate seating on it in hostHandleHello
            dispatchNetMessage(msg, { conn });
          }
          return;
        }
        dispatchNetMessage(msg, { seat: rec.seat });
      } else {
        dispatchNetMessage(msg);
      }
    })
    .catch(err => console.error('Net receive failed (message dropped):', err));
}

// Registers a callback invoked for every incoming message; lockstep.js,
// net-sync.js, and chat.js each add one for the message types they care
// about, rather than this file needing to know payload shapes.
// Handlers receive (msg, src): on the HOST, src.seat identifies which
// guest sent it (bound via the hello handshake — this is the ONLY place a
// message's origin comes from; any team/seat field a guest put in the
// payload itself is never trusted). On a guest, src is undefined — the
// only sender is the host, and relayed messages carry the host-stamped
// `from` seat in the payload.
function onNetMessage(handler){
  netMessageHandlers.push(handler);
}

function dispatchNetMessage(msg, src){
  if (!msg || typeof msg !== 'object' || !msg.type) return;
  netMessageHandlers.forEach(h => {
    try { h(msg, src); } catch (err) { console.error('Net message handler failed:', err); }
  });
}

// PeerJS's own 'close' event is NOT reliable for an abrupt tab close/kill:
// WebRTC often can't signal a clean close when the page just vanishes, so
// 'close' can arrive very late or never (confirmed by testing an actual
// browser-context close — the peer sat "connected" indefinitely). A
// lightweight heartbeat is the robust way to detect this ourselves rather
// than trusting the transport to always tell us: both sides send a tiny
// 'ping' periodically (through the same compressed pipeline as everything
// else — negligible size), and a watchdog flags the connection as dead if
// nothing at all has arrived in a while, regardless of whether PeerJS ever
// fires 'close'.
// Pings are tiny (a few dozen bytes through the already-compressed
// pipeline) so a fast interval costs nothing bandwidth-wise — the real
// constraint is keeping enough margin over it that a single delayed/
// dropped packet, or a backgrounded tab's setInterval throttling, doesn't
// misfire as a false "disconnected" — hence the 4x margin.
const NET_HEARTBEAT_MS = 1000;
const NET_TIMEOUT_MS = 4000;
let lastNetRecvAt = 0;

// GUEST-side loss of the (single) host link. The host's per-guest
// equivalent is handleGuestConnectionLost below.
function handleConnectionLost(){
  if (!netConnected) return; // already handled (real 'close' or a prior watchdog trip) — don't double-fire
  netConnected = false;
  netConn = null;
  if (window.onNetConnectionClosed) window.onNetConnectionClosed();
}

// HOST-side loss of ONE guest. The record stays in the registry
// (connected=false) so the same token can rejoin its seat — only teardown
// or the lobby removing the seat deletes it.
function handleGuestConnectionLost(seat){
  let rec = netGuests.get(seat);
  if (!rec || !rec.connected) return; // already handled — don't double-fire
  rec.connected = false;
  rec.conn = null;
  updateHostConnected();
  if (window.onGuestConnectionClosed) window.onGuestConnectionClosed(seat);
}

setInterval(() => {
  const now = performance.now();
  if (netRole === 'host') {
    for (const rec of netGuests.values()) {
      if (!rec.connected) continue;
      queueSend(rec.conn, { type: 'ping' });
      if (now - rec.lastRecvAt > NET_TIMEOUT_MS) handleGuestConnectionLost(rec.seat);
    }
    // Sweep connections that opened but never sent their hello. A conn parked
    // on the seat-picker (awaitingClaim) has sent its hello and is waiting on a
    // human — spare it.
    netPendingConns = netPendingConns.filter(p => {
      if (p.awaitingClaim) return true;
      if (now - p.openedAt > NET_HELLO_DEADLINE_MS) {
        try { p.conn.close(); } catch (e) {}
        return false;
      }
      return true;
    });
  } else if (netConnected) {
    queueSend(netConn, { type: 'ping' });
    if (now - lastNetRecvAt > NET_TIMEOUT_MS) handleConnectionLost();
  }
}, NET_HEARTBEAT_MS);

// GUEST side: wire the single connection to the host.
function wireGuestConnection(conn){
  netConn = conn;
  lastNetRecvAt = performance.now();
  conn.on('open', () => {
    netConnected = true;
    lastNetRecvAt = performance.now();
    if (window.onNetConnectionOpen) window.onNetConnectionOpen();
  });
  conn.on('data', (data) => {
    // A superseded connection (guest reconnected; old conn's close hasn't
    // landed yet) must neither feed the liveness watchdog nor dispatch
    // stale messages — same netConn guard the 'close' handler uses.
    if (netConn !== conn) return;
    lastNetRecvAt = performance.now();
    queueReceive(data);
  });
  conn.on('close', () => {
    if (netConn === conn) handleConnectionLost();
  });
  conn.on('error', (err) => {
    console.error('PeerJS connection error:', err);
    if (window.showMsg) showMsg('Connection error — see console');
  });
}

// HOST side: wire an incoming connection. It starts life unbound (pending)
// and only joins the registry once its 'hello' names a token — see
// hostHandleHello. The proto version announcement goes out immediately so
// even a client that will be denied learns about a version mismatch.
function wireHostConnection(conn){
  netPendingConns.push({ conn, openedAt: performance.now() });
  conn.on('open', () => {
    queueSend(conn, { type: 'proto', v: NET_PROTOCOL_VERSION });
  });
  conn.on('data', (data) => {
    let rec = netGuestByConn(conn);
    if (rec) rec.lastRecvAt = performance.now();
    queueReceive(data, conn);
  });
  conn.on('close', () => {
    let rec = netGuestByConn(conn);
    if (rec) handleGuestConnectionLost(rec.seat);
    netPendingConns = netPendingConns.filter(p => p.conn !== conn);
  });
  conn.on('error', (err) => {
    console.error('PeerJS connection error:', err);
  });
}

// The hello names the guest's persistent identity (token + tab — see
// mpClientToken above for the binding rules). A match reclaims its seat,
// superseding any half-dead old connection (the identity-based version of
// the old "always accept the new connection" rule). Unknown identity →
// ask the session layer (js/init.js / js/lobby.js own the seating rules)
// for a fresh seat; null means denied.
function hostHandleHello(msg, conn){
  // A guest on a different protocol version would desync — turn it away at the
  // seating gate rather than seat it into a doomed match. proto is FIFO-ordered
  // ahead of hello, so its version is already recorded on the pending conn
  // (queueReceive). A client that never announced proto falls through as before.
  let pend = netPendingConns.find(p => p.conn === conn);
  if (pend && pend.protoV != null && pend.protoV !== NET_PROTOCOL_VERSION) {
    denyGuestConn(conn, 'version');
    return;
  }
  // Exact same tab (reload) → its record, even if still marked connected.
  // Same browser, different/new tab → only a DISCONNECTED record (a live
  // record with that token is a second local tab, which is a new client).
  let rec = null;
  if (msg.token) {
    for (const r of netGuests.values()) {
      if (r.token !== msg.token) continue;
      if (msg.tab && r.tab === msg.tab) { rec = r; break; }
      if (!r.connected && !rec) rec = r;
    }
  }
  if (rec) {
    if (rec.kicked) { denyGuestConn(conn, 'kicked'); return; }
    if (rec.conn && rec.conn !== conn) { try { rec.conn.close(); } catch (e) {} }
    rec.conn = conn;
    rec.tab = msg.tab || rec.tab;
    rec.connected = true;
    rec.lastRecvAt = performance.now();
    if (msg.name) rec.name = msg.name;
  } else {
    let seat = (typeof window.assignGuestSeat === 'function') ? window.assignGuestSeat(msg) : null;
    if (seat == null) {
      // Mid-match unknown identity (cross-device / cleared storage / a fresh
      // page after a save-load): offer the honor-system reclaim list instead of
      // a flat denial. The conn stays pending (awaitingClaim spares it from the
      // hello-deadline sweep) until it answers with claim-seat.
      let seats = reclaimableSeats();
      if (seats.length) {
        let pend = netPendingConns.find(p => p.conn === conn);
        if (pend) pend.awaitingClaim = true;
        queueSend(conn, { type: 'seat-list', seats });
        return;
      }
      denyGuestConn(conn, (typeof mpMatchStarted !== 'undefined' && mpMatchStarted) ? 'in-progress' : 'full');
      return;
    }
    rec = {
      conn, seat,
      token: msg.token || null,
      tab: msg.tab || null,
      name: msg.name || '',
      connected: true,
      lastRecvAt: performance.now(),
      kicked: false,
    };
    netGuests.set(seat, rec);
  }
  netPendingConns = netPendingConns.filter(p => p.conn !== conn);
  updateHostConnected();
  if (typeof mpMatchStarted !== 'undefined' && mpMatchStarted) persistMpSessionMap();
  queueSend(conn, { type: 'welcome', seat: rec.seat });
  if (window.onNetConnectionOpen) window.onNetConnectionOpen(rec.seat);
}

// Honor-system reclaim answer: the joiner picked a seat from the offered list.
// Re-validate it's still open (another returning guest may have grabbed it in
// the race — first claim wins), then bind THIS connection to the seat's record,
// rebinding its token so the device auto-rejoins on a later plain refresh.
function hostHandleClaimSeat(msg, conn){
  let seat = msg.seat;
  let rec = netGuestBySeat(seat);
  let stillOpen = rec && !rec.connected && !rec.kicked && netSeatOpen(seat);
  if (!stillOpen) {
    // Taken or invalid — re-offer the updated list, or deny if nothing's left.
    let seats = reclaimableSeats();
    if (seats.length) queueSend(conn, { type: 'seat-list', seats });
    else denyGuestConn(conn, (typeof mpMatchStarted !== 'undefined' && mpMatchStarted) ? 'in-progress' : 'full');
    return;
  }
  if (rec.conn && rec.conn !== conn) { try { rec.conn.close(); } catch (e) {} }
  rec.conn = conn;
  rec.token = msg.token || rec.token; // honor-system rebind: later refreshes on this device auto-rejoin
  rec.tab = msg.tab || rec.tab;
  rec.connected = true;
  rec.lastRecvAt = performance.now();
  if (msg.name) rec.name = msg.name;
  netPendingConns = netPendingConns.filter(p => p.conn !== conn);
  updateHostConnected();
  if (typeof mpMatchStarted !== 'undefined' && mpMatchStarted) persistMpSessionMap();
  queueSend(conn, { type: 'welcome', seat: rec.seat });
  if (window.onNetConnectionOpen) window.onNetConnectionOpen(rec.seat);
}

function denyGuestConn(conn, reason){
  queueSend(conn, { type: 'join-denied', reason });
  netPendingConns = netPendingConns.filter(p => p.conn !== conn);
  // Give the denial a moment to flush through the async send queue before
  // closing — close() drops anything still buffered.
  setTimeout(() => { try { conn.close(); } catch (e) {} }, 500);
}

// ---- ICE: how two browsers find a route ----
// STUN from two providers (one blocked still leaves the other), plus
// Cloudflare TURN for pairs with no direct route (cellular, client-isolated
// Wi-Fi, strict NAT). PeerJS's own default TURN hosts no longer resolve.
// Credentials are minted by worker/ (aoe-turn). ?relay=1 forces relay-only on
// that page (a debug switch; one side forcing it routes the whole link).
const NET_TURN_ENDPOINT = 'https://aoe-turn.sokrypton.workers.dev/';
const NET_TURN_WAIT_MS = 5000;
const NET_STUN = { urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] };
// One object shared by every Peer: PeerJS reads it at each negotiation, so
// credentials that land late still serve the next connection.
const NET_ICE = { iceServers: [NET_STUN] };
if (typeof location !== 'undefined' && new URLSearchParams(location.search).get('relay')) NET_ICE.iceTransportPolicy = 'relay';
let netRelay = null; // the TURN server in use, if any

// Fetched on the first connect, not at page load (solo play never needs it).
// A failed fetch is retried on the next connect.
let netTurnFetch = null;
function netFetchTurn(){
  if (!netTurnFetch) {
    netTurnFetch = fetch(NET_TURN_ENDPOINT)
      .then(r => r.ok ? r.json() : Promise.reject(new Error('HTTP ' + r.status)))
      .then(data => {
        let servers = Array.isArray(data.iceServers) ? data.iceServers : data.iceServers ? [data.iceServers] : [];
        let turn = servers.find(s => s && s.username && s.credential);
        if (!turn) throw new Error('no TURN in the answer');
        netRelay = turn;
        NET_ICE.iceServers = [NET_STUN, ...servers];
      })
      .catch(e => { console.warn('TURN credentials:', e); netTurnFetch = null; });
  }
  return netTurnFetch;
}
// The wait is measured from the fetch, never from page load: a race from load
// loses to boot on a slow device and leaves the host with no relay at all.
function netTurnReady(){
  return Promise.race([netFetchTurn(), new Promise(r => setTimeout(r, NET_TURN_WAIT_MS))]);
}
function netNewPeer(id){ return id ? new Peer(id, { config: NET_ICE }) : new Peer({ config: NET_ICE }); }
// Bumped by teardownNet: a session begun before a teardown never creates its
// Peer once the TURN wait ends (its promise just stays pending).
let netSessionEpoch = 0;

// Keep the HOST's signaling registration alive. Losing the signaling socket
// (sleep, backgrounded tab, server hiccup) doesn't touch live DataConnections,
// but the host's id dies with it, so a later (re)join would target a dead id.
// reconnect() re-registers the same id; a failed attempt surfaces as another
// 'disconnected'/'error', retried with backoff 1s→15s. PeerJS re-emits 'open'
// after every reconnect, so session setup on 'open' must run once.
let netSignalTimer = 0, netSignalBackoff = 1000;
function netClearSignalRetry(){ clearTimeout(netSignalTimer); netSignalTimer = 0; netSignalBackoff = 1000; }
function netKeepSignaling(p){
  // Checked when the timer fires, not when scheduled: PeerJS's destroy()
  // emits 'disconnected' before it marks itself destroyed.
  let retry = () => {
    if (netSignalTimer) return;
    netSignalTimer = setTimeout(() => {
      netSignalTimer = 0;
      if (p === netPeer && !p.destroyed && p.disconnected) p.reconnect();
    }, netSignalBackoff);
    netSignalBackoff = Math.min(15000, netSignalBackoff * 2);
  };
  p.on('disconnected', retry);
  p.on('error', () => { if (p.disconnected) retry(); });
  p.on('open', () => { if (p === netPeer) netClearSignalRetry(); });
}

// Why a DataConnection didn't open, from its RTCPeerConnection.
function netIceWhy(conn){
  let pc = conn && conn.peerConnection;
  if (!pc) return 'no connection attempted';
  return 'ICE ' + pc.iceConnectionState + ', connection ' + pc.connectionState + (netRelay ? '' : ', no relay');
}

// Host side: create a Peer, wait for a guest to connect to it.
// Resolves with this host's peerId (to embed in the shareable link) once
// PeerJS's cloud signaling server has assigned one.
//
// `desiredId`, when given, asks PeerJS's signaling server for that EXACT
// id instead of a random one — used when re-hosting from a loaded save
// (js/save.js's serializeGame() stores the host peer id that was active at
// save time). Requesting the same id back lets the ORIGINAL guest's own
// already-running attemptReconnect() loop (js/init.js, which keeps retrying
// against its cached host id every few seconds) silently succeed on its
// own, with no new link needed — otherwise a host reloading its whole page
// and re-hosting always got a fresh random id, permanently stranding that
// guest's tab retrying against an id that no longer exists (confirmed by
// an actual two-browser-context test: the guest sat showing "Attempting to
// reconnect…" forever). The id might not be immediately available again
// right after the old session dies (server-side cleanup lag, or someone
// else's tab happening to hold it) — falls back to a fresh random id
// rather than failing hosting outright if so.
// `strict`: reject on 'unavailable-id' instead of falling back to a random
// id. The ?host= resume flow (js/init.js's enterHostResumeMode) NEEDS the
// exact id back — the guest's reconnect loop is retrying that id and only
// that id, so a silent random fallback would strand it forever; the caller
// retries after a delay instead (the signaling server takes a few seconds
// to release a dead session's id). The save-file re-host flow keeps the
// non-strict fallback: a brand-new guest just uses whatever link is shown.
function hostSession(desiredId, strict){
  let epoch = netSessionEpoch;
  if (typeof Peer !== 'undefined') netRole = 'host';
  return netTurnReady().then(() => new Promise((resolve, reject) => {
    if (epoch !== netSessionEpoch) return; // torn down during the TURN wait
    if (typeof Peer === 'undefined') { reject(new Error('PeerJS library not loaded')); return; }
    netRole = 'host';

    let finish = (peer) => {
      netPeer = peer;
      netClearSignalRetry();
      netKeepSignaling(peer);
      netPeer.on('connection', (conn) => {
        // Star topology: every incoming connection is wired as pending and
        // earns a seat via its 'hello' (token → same seat on reconnect,
        // fresh token → lobby seating rules). See wireHostConnection.
        wireHostConnection(conn);
      });
      resolve(netPeer.id);
    };

    let settled = false;
    let peer = netNewPeer(desiredId);
    peer.on('open', () => { if (settled) return; settled = true; finish(peer); });
    peer.on('error', (err) => {
      if (settled) return;
      if (desiredId && err.type === 'unavailable-id') {
        if (strict) {
          // Destroy the half-made peer so its error/retry state can't
          // linger, then let the caller decide (retry after a delay).
          try { peer.destroy(); } catch (e) {}
          reject(err);
          return;
        }
        // The exact id we wanted isn't free yet — fall back to a fresh
        // random one instead of failing hosting outright. Only the
        // ORIGINAL guest's reconnect benefits from the exact id match; a
        // brand-new guest just uses whatever link is shown regardless.
        let fallback = netNewPeer();
        fallback.on('open', () => { if (settled) return; settled = true; finish(fallback); });
        fallback.on('error', (err2) => {
          console.error('PeerJS host error (fallback):', err2);
          reject(err2);
        });
        return;
      }
      console.error('PeerJS host error:', err);
      reject(err);
    });
  }));
}

// Guest side: create our own Peer, then connect directly to the host's id
// (obtained from the ?join= URL param — see autoJoinFromUrl in init.js).
function joinSession(hostPeerId){
  let epoch = netSessionEpoch;
  if (typeof Peer !== 'undefined') netRole = 'guest';
  return netTurnReady().then(() => new Promise((resolve, reject) => {
    if (epoch !== netSessionEpoch) return; // torn down during the TURN wait
    if (typeof Peer === 'undefined') { reject(new Error('PeerJS library not loaded')); return; }
    netRole = 'guest';
    // A reconnect attempt calls this again with a previous (now-dead) Peer
    // still sitting in netPeer — destroy it first so its signaling socket
    // doesn't linger, rather than just silently orphaning it.
    if (netPeer) { try { netPeer.destroy(); } catch (e) {} }
    netPeer = netNewPeer();
    // The promise otherwise only settles on the DataConnection's 'open' or a
    // Peer-level 'error'. An ICE/connection failure where neither ever fires
    // (host id alive but the connection hangs) would leave attemptReconnect's
    // .catch unreached — no retry ever rescheduled, guest stuck on
    // "Attempting to reconnect…" forever. Settle exactly once, with a hard
    // deadline covering both the signaling handshake and the connect.
    let settled = false;
    const settle = (fn, arg) => { if (!settled) { settled = true; clearTimeout(joinDeadline); fn(arg); } };
    // 15s: a relayed (TURN over TCP/TLS) route can take several seconds to open.
    let conn = null;
    const joinDeadline = setTimeout(() => {
      let why = netIceWhy(conn);
      console.error('PeerJS join timed out:', why);
      try { netPeer.destroy(); } catch (e) {}
      settle(reject, new Error('join timed out (' + why + ')'));
    }, 15000);
    netPeer.on('open', () => {
      if (conn) return; // re-'open' after a signaling reconnect: already connecting
      // serialization:'binary' (PeerJS's bundled BinaryPack/msgpack encoder)
      // — 'none' isn't a constructor this PeerJS build actually registers
      // (confirmed by hitting "this._serializers[t.serialization] is not a
      // constructor" when tried). BinaryPack still wraps our pre-compressed
      // Uint8Array as a binary blob efficiently (small framing overhead,
      // not re-inflating it), so this is still nearly all of the deflate
      // win. Host's inbound `connection` listener just inherits whatever
      // mode the connecting peer — us — requested.
      conn = netPeer.connect(hostPeerId, { reliable: true, serialization: 'binary' });
      wireGuestConnection(conn);
      conn.on('open', () => settle(resolve));
    });
    netPeer.on('error', (err) => {
      console.error('PeerJS guest error:', err);
      settle(reject, err);
    });
  }));
}

// Tear the whole transport down: connection, peer, role. The complement of
// hostSession/joinSession — used when the user deliberately leaves
// multiplayer (cancel hosting, Play Again after a finished MP match), not
// for transient drops (those keep the peer alive for reconnects). Session-
// level cleanup (reconnect timer, myTeam, match flags) lives in init.js's
// leaveMpSession(), which wraps this.
function teardownNet(){
  netSessionEpoch++;
  netConnected = false;
  if (netConn) { try { netConn.close(); } catch (e) {} }
  netConn = null;
  for (const rec of netGuests.values()) {
    if (rec.conn) { try { rec.conn.close(); } catch (e) {} }
  }
  netGuests.clear();
  netPendingConns.forEach(p => { try { p.conn.close(); } catch (e) {} });
  netPendingConns = [];
  if (netPeer) { try { netPeer.destroy(); } catch (e) {} netPeer = null; }
  netClearSignalRetry(); // after destroy: it schedules one via 'disconnected'
  netRole = null;
}

function sendToHost(msg){
  if (netRole === 'guest' && netConn && netConnected) queueSend(netConn, msg);
}

function sendToGuest(seat, msg){
  if (netRole !== 'host') return;
  let rec = netGuests.get(seat);
  if (rec && rec.connected && rec.conn) queueSend(rec.conn, msg);
}

function broadcastToGuests(msg, exceptSeat){
  if (netRole !== 'host') return;
  for (const rec of netGuests.values()) {
    if (rec.connected && rec.conn && rec.seat !== exceptSeat) queueSend(rec.conn, msg);
  }
}

// Persist the seat<->token bindings (plus the host peer id) so a host
// page that dies mid-match can rebind rejoining guests to their exact
// seats after a ?host= crash-resume — that flow has no save file, only
// this. Written whenever the registry changes during a live match, read
// by enterHostResumeMode (js/init.js).
function persistMpSessionMap(){
  if (netRole !== 'host' || !netPeer || !netPeer.id) return;
  try {
    localStorage.setItem('aoeMpSessionMap', JSON.stringify({
      hostPeerId: netPeer.id,
      seatTokens: [...netGuests.values()].map(r => ({ seat: r.seat, token: r.token, tab: r.tab, name: r.name, kicked: !!r.kicked })),
    }));
  } catch (e) {}
}

// Pre-seed the registry with DISCONNECTED records (from a save file's
// seatTokens or the persisted session map) so returning guests' hellos
// token-match straight back onto their old seats — the same rebind path a
// live reconnect uses. Mid-match, an identity that matches nothing is
// denied, so this seeding IS the guest list.
function netSeedGuestRecords(seatTokens){
  for (const st of seatTokens || []) {
    if (!st || st.seat == null || !st.token || netGuests.has(st.seat)) continue;
    netGuests.set(st.seat, {
      conn: null, seat: st.seat, token: st.token, tab: st.tab || null,
      name: st.name || '', connected: false, lastRecvAt: 0, kicked: !!st.kicked,
    });
  }
}

// Lobby seats and registry seats are the same index space, and pre-match
// seat REMOVAL (a guest leaves the lobby, an AI seat is deleted) splices
// the lobby array — every later seat shifts down by one, and the registry
// must follow or connections would feed the wrong team's command stream.
// Only legal before the match starts (team ids crystallize at Start).
// The lobby moved seats (lobbyNormalize, js/lobby.js: shared-town seats go last): to[old] = new.
function netGuestsRemap(to){
  const recs = [...netGuests.values()];
  netGuests.clear();
  for (const r of recs) { if (to[r.seat] != null) r.seat = to[r.seat]; netGuests.set(r.seat, r); }
}
function netGuestsReindexAfterSeatRemoval(seat){
  let recs = [...netGuests.values()];
  netGuests.clear();
  for (const r of recs) {
    if (r.seat === seat) continue; // the removed seat's own record dies with it
    if (r.seat > seat) r.seat--;
    netGuests.set(r.seat, r);
  }
  updateHostConnected();
}

// Deliberately turn a guest away (lobby kick, mid-match kick). Sends the
// denial, closes the connection, and either forgets the record entirely
// (lobby kick — they may rejoin fresh) or keeps it flagged kicked=true
// (mid-match — their hello must keep being denied). connected flips false
// BEFORE close() so the close event's handleGuestConnectionLost no-ops —
// the caller owns the seat cleanup.
function netCloseGuest(seat, reason, keepRecord){
  let rec = netGuests.get(seat);
  if (!rec) return;
  let conn = rec.conn;
  rec.conn = null;
  rec.connected = false;
  if (keepRecord) rec.kicked = true; else netGuests.delete(seat);
  if (conn) {
    queueSend(conn, { type: 'join-denied', reason });
    setTimeout(() => { try { conn.close(); } catch (e) {} }, 500);
  }
  updateHostConnected();
  if (typeof mpMatchStarted !== 'undefined' && mpMatchStarted) persistMpSessionMap();
}

// ---- HOST RELAY ----
// The star's one forwarding rule: a guest's cmd-ls/tick/chat is repeated
// to every OTHER guest, stamped with the sender's seat (`from`). The host
// stamps from the connection's seat binding — never from anything the
// guest wrote in the payload — and guests trust `from` because their only
// link is the host. Never forwarded back to the sender, and guests hold
// no guest-to-guest links, so loops are impossible. Everything else
// (lobby, resync, pause, proto) is host<->guest point-to-point.
// Guest tick reports are forwarded WITHOUT their checksum fields:
// checksums are compared host<->guest only (the host is the resync
// authority), so relaying them would be noise.
const NET_RELAY_TYPES = new Set(['cmd-ls', 'tick', 'chat']);
onNetMessage((msg, src) => {
  if (netRole !== 'host' || !src || src.seat == null) return;
  if (!NET_RELAY_TYPES.has(msg.type)) return;
  let fwd = msg.type === 'tick'
    ? { type: 'tick', t: msg.t, sl: msg.sl, from: src.seat }
    : Object.assign({}, msg, { from: src.seat });
  broadcastToGuests(fwd, src.seat);
});
