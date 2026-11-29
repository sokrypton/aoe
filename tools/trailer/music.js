// The game's music, rendered offline — js/audio.js alone in music.html, no game running, faster than real time and
// sample-exact — → out/music/<mood>.wav (to remix, e.g. in Suno). MOOD=peace0 (default: the opening tune) | peace1 |
// peace2 | war | danger | dragon; PHRASES=n (default: a peacetime tune once through).
// PLAN=peace0:30,danger:25,dragon:30 — moods in turn, each held that many seconds, with the game's transitions → out/music/plan.wav.
const path=require('path'), fs=require('fs'), {startServer,requireChromium,launchBrowser}=require('../lib/harness'), {OUT}=require('./lib');
const MOOD=process.env.MOOD||'peace0', PHRASES=+(process.env.PHRASES||0), PLAN=process.env.PLAN&&process.env.PLAN.split(',').map(x=>{const [m,s]=x.split(':'); return [m,+s];});
(async()=>{ const dir=path.join(OUT,'music'); fs.mkdirSync(dir,{recursive:true});
  const srv=await startServer('/tools/trailer/music.html'), b=await launchBrowser(requireChromium(),false), p=await b.newPage();
  p.on('pageerror',e=>console.log('ERR',e.message));
  await p.goto('http://127.0.0.1:'+srv.address().port+'/tools/trailer/music.html'); await p.waitForFunction(()=>window.renderMusic);
  const {b64,secs}=await p.evaluate(({MOOD,PHRASES,PLAN})=>PLAN?renderMusicPlan(PLAN):renderMusic(MOOD,PHRASES),{MOOD,PHRASES,PLAN});
  const f=path.join(dir,(PLAN?'plan':MOOD)+'.wav'); fs.writeFileSync(f,Buffer.from(b64,'base64')); console.log(f, secs.toFixed(1)+'s');
  await b.close(); srv.close();
})();
