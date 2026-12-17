import { createServer } from 'node:http';
import { buildTransparencyData } from './scripts/build-transparency-graph.mjs';
await buildTransparencyData();
import { buildParliamentData } from './scripts/build-parliament-data.mjs';
await buildParliamentData();
import { buildNetworkAnalytics } from './scripts/build-network-analytics.mjs';
import { loadRecordPages } from './scripts/build-record-pages.mjs';
import { previewRecords } from './scripts/vaa/records.mjs';
import { politicalAdsBody } from './scripts/sync-political-ads.mjs';
await buildNetworkAnalytics();
import { readFile, stat } from 'node:fs/promises';
import { basename, extname, join, normalize } from 'node:path';
const root = new URL('.', import.meta.url).pathname.replace(/^\/(.:)/, '$1');
const mime = { '.webmanifest':'application/manifest+json', '.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.ico':'image/x-icon','.woff2':'font/woff2','.txt':'text/plain; charset=utf-8','.xml':'application/xml; charset=utf-8' };
const port = Number(process.env.PORT || 4173);
const records = await loadRecordPages();
records.set('vaa/preview/records.json', JSON.stringify(previewRecords(JSON.parse(await readFile(join(root,'data/parliament.json'), 'utf8')))));
createServer(async (req, res) => {
  try {
    const pathname = decodeURIComponent(new URL(req.url, 'http://local').pathname);
    const generated = records.get(pathname.slice(1));
    if (generated !== undefined) {
      res.writeHead(200, { 'content-type': mime[pathname.endsWith('/') ? '.html' : extname(pathname)], 'cache-control': 'no-cache' });
      res.end(generated);
      return;
    }
    let file = normalize(join(root, pathname === '/' ? 'index.html' : pathname));
    if (!file.startsWith(normalize(root))) throw new Error('bad path');
    if (/^political-ads-source\.json(?:[^\w-]|$)/iu.test(basename(file))) throw new Error('Private source file');
    if (file === normalize(join(root, 'data/political-ads.json'))) {
      const body = await readFile(file).catch(error => {
        if (error.code !== 'ENOENT') throw error;
        return politicalAdsBody();
      });
      res.writeHead(200, { 'content-type': mime['.json'], 'cache-control': 'no-cache' });
      res.end(body);
      return;
    }
    if ((await stat(file)).isDirectory()) file = join(file, 'index.html');
    const body = await readFile(file);
    res.writeHead(200, { 'content-type': mime[extname(file)] || 'application/octet-stream', 'cache-control': 'no-cache' });
    res.end(body);
  } catch {
    res.writeHead(404);
    res.end('Not found');
  }
}).listen(port, () => console.log(`http://localhost:${port}`));
