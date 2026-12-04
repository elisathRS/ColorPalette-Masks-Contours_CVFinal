import { serve, browser, check, done } from '../../../_verify/lib.mjs';
const srv = await serve({ root: '.' });
// Chromium's built-in fake camera: no hardware, deterministic test pattern
// Full Chromium (new headless): the headless shell rejects getUserMedia with NotSupportedError.
const b = await browser({ channel: 'chromium', args: ['--use-fake-device-for-media-stream'] });

const granted = await b.newContext(); await granted.grantPermissions(['camera'], { origin: srv.url });
const p1 = await granted.newPage(); await p1.goto(srv.url + '/index.html');
const r = await p1.evaluate(() => window.run()); console.log(JSON.stringify(r));
check(r.ok && r.source.width > 0, `frame captured from the (fake) camera at ${r.source?.width}×${r.source?.height}`);
check(Math.max(r.w, r.h) === 200, 'frame downscaled to maxSide 200');
check(r.nonBlackShare > 0.2, 'frame has real pixels (not a black first frame)');
check(r.trackStates.every(s => s === 'ended') && r.srcCleared, 'all tracks stopped after one frame (camera light off)');
check(await p1.textContent('#status') === 'Photo taken', 'status announced');

const denied = await b.newContext();                       // no permission granted → headless denies the prompt
const p2 = await denied.newPage(); await p2.goto(srv.url + '/index.html');
const d = await p2.evaluate(() => window.run()); console.log(JSON.stringify(d));
check(!d.ok && d.code === 'DENIED', 'denied permission → NotAllowedError mapped to DENIED with recovery copy');
check(/Turn it on/.test(await p2.textContent('#status')), 'the user sees how to recover, not a spinner');
await b.close(); await srv.close(); done();
