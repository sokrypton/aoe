#!/usr/bin/env node
// ---- Headless self-play simulator (Playwright driver) ----
// Loads tools/sim.html in a real headless browser, calls window.runSimulation
// and reads the returned report object directly — no DOM scraping, live JS
// error capture, honest wall-clock timing (the old Chrome --dump-dom +
// --virtual-time-budget approach froze performance.now() and swallowed
// crashes into a blank page).
//
//   node tools/simulate.js                          # 1v1 standard, 40k ticks (~33 game-min)
//   node tools/simulate.js mode=2v2 diff=hard ticks=80000 seed=42
//   node tools/simulate.js rollback=1 | jq '.health.rollbackDeterministic'
//   node tools/simulate.js runs=5 mode=1v1          # 5 seeds, aggregated
//
// Args are key=value (order-independent):
//   script0=X script1=Y  AI scripts per side (alternating in 2v2): a name in ai-scripts/ (rusher, my-plan) or a file path
//   mode=1v1|2v2   diff=easy|standard|hard (or comma list: easy,hard)
//   map=small|medium|large   ticks=N   seed=N   rollback=1   fog=off   sidestep=0|1 (walkers keep right: WALKER_SIDESTEP, on by default)
//   runs=N         run N matches (seed varied per run) and print a summary
//   jobs=N         parallel matches for runs>1 (default: min(runs, cores-2, 6);
//                  jobs=1 = sequential — use for honest per-run tps numbers)
//   timeout=MS     per-match evaluate timeout (default scales with ticks)
//   headed=1       show the browser window (debugging)
//
// Exit codes: 0 clean · 1 findings/JS errors observed · 2 harness failure.

const http = require('http');
const fs = require('fs');
const path = require('path');

let chromium;
try {
  ({ chromium } = require('playwright-core'));
} catch {
  console.error('playwright-core is not installed. Run:  (cd tools && npm install)');
  process.exit(2);
}

const ROOT = path.resolve(__dirname, '..');
const MIME = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css',
  '.png': 'image/png', '.json': 'application/json', '.ico': 'image/x-icon',
};

function parseArgs(argv) {
  const o = {};
  for (const a of argv) {
    const m = a.match(/^([\w-]+)=(.*)$/);
    if (m) o[m[1]] = m[2];
    else console.error(`ignoring unrecognized arg: ${a}`);
  }
  return o;
}

// An AI script arg → its file text: a path, else a name in ai-scripts/ (.json or a .js preset).
function readAIScript(v) {
  const dir = path.join(ROOT, 'ai-scripts');
  const fp = [path.resolve(process.cwd(), v), path.join(dir, v + '.json'), path.join(dir, v + '.js')].find(f => fs.existsSync(f) && fs.statSync(f).isFile());
  if (!fp) { console.error(`no AI script "${v}" (a path, or one of: ${fs.readdirSync(dir).map(f => f.replace(/\.js(on)?$/, '')).join(', ')})`); process.exit(2); }
  return fs.readFileSync(fp, 'utf8');
}

// Minimal static server rooted at the repo (serves the JS the page imports).
// Path traversal is blocked; listens on an ephemeral port so parallel runs
// never collide.
function startServer() {
  return new Promise((resolve, reject) => {
    const srv = http.createServer((req, res) => {
      let rel = decodeURIComponent(req.url.split('?')[0]);
      if (rel === '/') rel = '/tools/sim.html';
      const fp = path.join(ROOT, rel);
      if (!fp.startsWith(ROOT + path.sep) || !fs.existsSync(fp) || fs.statSync(fp).isDirectory()) {
        res.writeHead(404); return res.end('not found');
      }
      res.writeHead(200, { 'Content-Type': MIME[path.extname(fp)] || 'application/octet-stream' });
      fs.createReadStream(fp).pipe(res);
    });
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => resolve(srv));
  });
}

// Prefer the system Chrome (no browser download), fall back to a bundled
// chromium if one was installed via `npx playwright install`.
async function launchBrowser(headed) {
  const attempts = [{ channel: 'chrome' }, { channel: 'chromium' }, {}];
  let lastErr;
  for (const opts of attempts) {
    try { return await chromium.launch({ headless: !headed, ...opts }); }
    catch (e) { lastErr = e; }
  }
  throw new Error('could not launch a browser (install Chrome, or: cd tools && npx playwright install chromium)\n' + lastErr.message);
}

// stdout to a pipe is async on macOS: wait for the flush before process.exit.
const out = s => new Promise(r => process.stdout.write(s, r));

async function runOne(browser, base, cfg, timeoutMs) {
  const page = await browser.newPage();
  const pageErrors = [];
  page.on('pageerror', e => pageErrors.push(String(e.message || e)));
  page.on('console', m => {
    if (m.type() !== 'error') return;
    const t = m.text();
    // Browser resource-load noise (favicon, an optional asset) is not a sim
    // error — only real uncaught exceptions (pageerror) and app-level
    // console.error should count.
    if (/Failed to load resource|favicon\.ico/i.test(t)) return;
    pageErrors.push('console.error: ' + t);
  });
  try {
    await page.goto(base + '/tools/sim.html', { waitUntil: 'load' });
    await page.waitForFunction(() => typeof window.runSimulation === 'function', { timeout: 15000 });
    let timer;
    const wedged = new Promise((_, rej) => { timer = setTimeout(() => rej(new Error(`seed ${cfg.seed}: no result after ${timeoutMs}ms (wedged sim or crashed page)`)), timeoutMs); });
    const report = await Promise.race([page.evaluate(c => window.runSimulation(c), cfg), wedged]).finally(() => clearTimeout(timer));
    // Fold in any errors the driver saw that the in-page listener missed.
    report.health.jsErrors = report.health.jsErrors || [];
    for (const e of pageErrors)
      if (!report.health.jsErrors.includes(e)) report.health.jsErrors.push(e);
    return report;
  } finally {
    await page.close().catch(() => {});
  }
}

// Group findings across a batch by shape (numbers → N) so near-identical
// findings from different seeds collapse into one count.
function aggregate(reports) {
  const findingCounts = {};
  const winners = {};
  for (const r of reports) {
    for (const f of r.findings || []) {
      const k = f.replace(/\d+/g, 'N');
      findingCounts[k] = (findingCounts[k] || 0) + 1;
    }
    const w = r.end.gameOver ? (r.end.won ? 'team0-side' : 'other-side') : 'unresolved';
    winners[w] = (winners[w] || 0) + 1;
  }
  const tps = reports.map(r => r.health.ticksPerSec).filter(x => x != null);
  return {
    batch: { runs: reports.length, config: { ...reports[0].config, seed: undefined } },
    winners,
    findingsAcrossRuns: findingCounts,
    avgTicksPerSec: tps.length ? Math.round(tps.reduce((a, b) => a + b, 0) / tps.length) : null,
    anyErrors: reports.some(r => (r.health.jsErrors || []).length > 0),
    watchdogFiresTotal: reports.reduce((a, r) => a + (r.health.watchdogFires || 0), 0),
    runs: reports.map(r => ({
      seed: r.config.seed, tick: r.end.tick, gameOver: r.end.gameOver, won: r.end.won,
      ages: r.end.ages, ageUpTicks: r.end.ageUpTicks, checksum: r.end.checksum, ticksPerSec: r.health.ticksPerSec,
      // Compact per-team end state — batch mode drops `final`, but wall/tower
      // counts are exactly what defensive-AI comparisons are measured on.
      final: (r.end.final || []).map(t => ({ age: t.age, vils: t.vils, walls: t.swalls + t.pwalls,
        towers: t.towers, mills: t.mills, techs: (t.techs||[]).length, wood: t.wood, stone: t.stone, defeated: t.defeated })),
      watchdogFires: r.health.watchdogFires || 0, watchdogSamples: r.health.watchdogSamples || [],
      findings: r.findings, jsErrors: r.health.jsErrors,
    })),
  };
}

(async () => {
  const a = parseArgs(process.argv.slice(2));
  const runs = Math.max(1, parseInt(a.runs || '1', 10));
  const ticks = parseInt(a.ticks || '40000', 10); // ~33 game-min at 20 ticks/game-second
  // scenario=<path.json>: build a hand-authored world (js/scenario.js) instead
  // of a procedural match. The JSON is read here and passed into the page.
  // Resolve relative to the repo ROOT (simulate.sh cd's into tools/, so a path
  // the user gives relative to the repo — e.g. scenarios/x.json — must anchor
  // to ROOT, not tools/). Absolute paths pass through.
  const scenario = a.scenario ? JSON.parse(fs.readFileSync(path.resolve(ROOT, a.scenario), 'utf8')) : null;
  const baseCfg = {
    mode: a.mode || '1v1',
    diff: a.diff || 'standard',
    map: a.map || undefined,
    ticks,
    seed: a.seed != null ? parseInt(a.seed, 10) : null,
    rollback: a.rollback === '1',
    bears: a.bears, // 'bears=0' disables wild bears (isolate eco/wave behavior from fauna losses)
    fog: a.fog,     // 'fog=off' runs an All-Visible match (the fog match-option's no-fog paths)
    sidestep: a.sidestep == null ? null : a.sidestep === '1', // 'sidestep=0': AoE2's pass-through instead of keeping right (WALKER_SIDESTEP, js/pathfinding.js; on in the game)
    scenario, // parsed scenario spec, or null
    // AI scripts per side (js/aiscript.js; the page compiles the text and fails loudly on errors)
    scripts: [a.script0, a.script1].map(v => v == null ? null : readAIScript(v)),
  };
  // Generous evaluate timeout: the sim yields between batches, so this only
  // caps a genuinely wedged run. Scales with the tick budget.
  const timeoutMs = parseInt(a.timeout || String(Math.max(60000, ticks * 3)), 10);

  let srv, browser;
  const cleanup = () => {
    if (browser) browser.close().catch(() => {});
    if (srv) srv.close();
  };
  process.on('SIGINT', () => { cleanup(); process.exit(130); });

  try {
    srv = await startServer();
    const base = 'http://127.0.0.1:' + srv.address().port;
    browser = await launchBrowser(a.headed === '1');
    browser.on('disconnected', () => { srv && srv.close(); });

    if (runs === 1) {
      const rep = await runOne(browser, base, baseCfg, timeoutMs);
      await out(JSON.stringify(rep, null, 1) + '\n');
      process.exitCode = (rep.health.jsErrors || []).length ? 1 : 0;
    } else {
      // PARALLEL batch: every run is an independent deterministic match in
      // its own page, so they scale with CPU cores instead of queueing.
      // Concurrency defaults to min(runs, cores-2, 6) — each page is a full
      // sim; beyond ~6 they contend and per-run tps drops (which would skew
      // ticksPerSec health stats more than it already does under parallelism;
      // findings/checksums/outcomes are unaffected — determinism is per-run).
      // jobs=1 restores the old strictly-sequential behavior (for honest tps
      // measurements).
      const os = require('os');
      const jobs = Math.max(1, Math.min(
        parseInt(a.jobs || String(Math.min(runs, Math.max(1, os.cpus().length - 2), 6)), 10), runs));
      const base0 = baseCfg.seed != null ? baseCfg.seed : 1;
      const reports = new Array(runs);
      let next = 0;
      const worker = async () => {
        while (next < runs) {
          const i = next++;
          const seed = base0 + i * 1000;
          const rep = await runOne(browser, base, { ...baseCfg, seed }, timeoutMs);
          reports[i] = rep;
          process.stderr.write(`run ${i + 1}/${runs} (seed ${seed}): ` +
            `${rep.end.gameOver ? (rep.end.won ? 'team0 side won' : 'other side won') : 'unresolved'}` +
            `, ${rep.findings.length} finding(s)\n`);
        }
      };
      await Promise.all(Array.from({length: jobs}, worker));
      await out(JSON.stringify(aggregate(reports), null, 1) + '\n');
      process.exitCode = reports.some(r => (r.health.jsErrors || []).length) ? 1 : 0;
    }
  } catch (err) {
    console.error('SIM HARNESS ERROR: ' + (err && err.stack || err));
    process.exitCode = 2;
  } finally {
    // Exit rather than await a graceful Chrome shutdown (~10s, longer than an 80k-tick match); Playwright kills its
    // browser on process exit.
    if (srv) srv.close();
    process.exit(process.exitCode || 0);
  }
})();
