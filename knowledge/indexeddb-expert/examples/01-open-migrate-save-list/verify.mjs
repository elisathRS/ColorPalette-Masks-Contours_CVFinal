import { serve, browser, check, done } from '../../../_verify/lib.mjs';
const srv = await serve({ root: '.' });
const b = await browser(); const ctx = await b.newContext(); const page = await ctx.newPage();
await page.goto(srv.url + '/index.html'); await page.waitForSelector('text=ready');
const seeded = await page.evaluate(() => window.seed()); console.log(JSON.stringify(seeded));
await page.reload(); await page.waitForSelector('text=ready');               // survives a refresh
const r = await page.evaluate((id) => window.readBack(id), seeded.a); console.log(JSON.stringify(r));
check(r.version === 1 && r.stores.join() === 'history,palettes,settings,thumbnails', 'v1 schema created by the migration (4 stores)');
check(r.names.join() === 'Forest,Sunset', 'cursor on createdAt with "prev" lists newest first, after a reload');
check(r.warm.join() === 'Sunset', 'multiEntry tags index finds palettes by one tag');
check(r.favs.join() === 'Forest', 'favorite index with 0|1 values finds favorites');
check(r.history === 2, 'history event written in the same transaction as each palette');
check(r.blobIsBlob && r.blobSize === seeded.blobSize && r.blobType === 'image/webp', 'thumbnail Blob round-trips (same size and type)');
const g = await page.evaluate(() => window.booleanIndexGotcha()); console.log(JSON.stringify(g));
check(g.stored === 2 && g.indexed === 0, 'booleans are not valid keys: records are stored but NOT in the favorite index');
check(await page.evaluate(() => window.olderVersion()) === 'VersionError', 'opening with a lower version than stored → VersionError');
await b.close(); await srv.close(); done();
