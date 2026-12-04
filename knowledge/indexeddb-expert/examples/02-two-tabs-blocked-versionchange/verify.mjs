import { serve, browser, check, done } from '../../../_verify/lib.mjs';
const srv = await serve({ root: '.' });
const b = await browser();
const wait = (ms) => new Promise(r => setTimeout(r, ms));

async function scenario(polite) {
  const ctx = await b.newContext();                              // fresh profile = fresh IndexedDB
  const oldTab = await ctx.newPage(); const newTab = await ctx.newPage();
  await oldTab.goto(`${srv.url}/tab.html?polite=${polite}`); await newTab.goto(`${srv.url}/tab.html?polite=1`);
  await oldTab.evaluate(() => window.open1(1));                  // old code holds a v1 connection
  const opening = newTab.evaluate(() => window.open1(2));        // new deploy asks for v2
  const res = await Promise.race([opening, wait(1500).then(() => 'still-pending')]);
  const out = { res, oldLog: await oldTab.evaluate(() => log), newLog: await newTab.evaluate(() => log),
    oldBanner: await oldTab.textContent('#banner'), newBanner: await newTab.textContent('#banner') };
  if (res === 'still-pending') {                                  // user closes the stale tab → upgrade proceeds
    await oldTab.close(); out.afterClose = await opening; out.newLogAfter = await newTab.evaluate(() => log);
  }
  await ctx.close(); return out;
}

const good = await scenario(1); console.log('polite:', JSON.stringify(good));
check(good.res === 2, 'with onversionchange → db.close(), the v2 open succeeds at once');
check(good.oldLog.includes('versionchange 1→2') && good.oldLog.includes('closed'), 'old tab received versionchange 1→2 and closed its connection');
check(/updated in another tab/.test(good.oldBanner), 'old tab tells the user to reload');
check(good.newLog.includes('upgrade 1→2') && !good.newLog.some(l => l.startsWith('blocked')), 'new tab ran the 1→2 migration without being blocked');

const bad = await scenario(0); console.log('ignoring:', JSON.stringify(bad));
check(bad.res === 'still-pending', 'if the old tab ignores versionchange, the v2 open hangs (would be an infinite spinner without a timeout)');
check(bad.newLog.includes('blocked 1→2') && /Close other tabs/.test(bad.newBanner), 'new tab gets a blocked event and shows guidance');
check(bad.afterClose === 2 && bad.newLogAfter.includes('upgrade 1→2'), 'closing the stale tab unblocks the upgrade');
await b.close(); await srv.close(); done();
