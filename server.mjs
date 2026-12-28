import { createReadStream } from 'node:fs';
import { realpath, stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, resolve } from 'node:path';
import { buildTransparencyData } from './scripts/build-transparency-graph.mjs';
import { buildParliamentData } from './scripts/build-parliament-data.mjs';
import { buildNetworkAnalytics } from './scripts/build-network-analytics.mjs';
import { buildSearchPages, inside, financeBody, projectRoot, publicFiles } from './scripts/public-site.mjs';
import { politicalAdsBody } from './scripts/sync-political-ads.mjs';
import { updateWatchdog, watchdogPages } from './etl/pipelines/watchdog.mjs';
import { helsinkiDate } from './campaign-finance-data.js';
import { readPolicy } from './etl/lib/editorial.mjs';

const directory = process.env.STATIC_SITE_DIR;
if (!directory) {
  await buildParliamentData();
  await buildNetworkAnalytics();
  await buildTransparencyData();
}
const root = await realpath(directory ? resolve(projectRoot, directory) : projectRoot);
const allowed = directory ? null : await publicFiles(root);
const policy = allowed ? await readPolicy() : null;
const searchPages = allowed ? await buildSearchPages(root, allowed, new Date(), undefined, policy) : null;
const watchdog = allowed ? await updateWatchdog(root, JSON.parse(await financeBody(root)), new Date(), JSON.parse(searchPages.get('data/influence.json'))) : null;
let logDay, logPages;
const mime = {
  '.webmanifest': 'application/manifest+json',
  '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css',
  '.json': 'application/json', '.woff2':'font/woff2', '.txt': 'text/plain', '.xml': 'application/xml',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon'
};
const finance = 'data/campaign-finance.json';
const politicalAds = 'data/political-ads.json';
const port = Number(process.env.PORT || 4173);
createServer(async (request, response) => {
  if (!['GET', 'HEAD'].includes(request.method)) {
    response.writeHead(405, { Allow: 'GET, HEAD' }).end();
    return;
  }
  try {
    const raw = request.url.split('?')[0];
    const path = decodeURIComponent(raw.slice(1)) + (raw.endsWith('/') ? 'index.html' : '');
    if (path.endsWith('.json')) response.setHeader('Link', '</data/attribution.json>; rel="describedby"');
    if (!raw.startsWith('/') || path.includes('\\') || path.includes(':')
      || path.split('/').some(piece => !piece || piece.startsWith('.'))) throw new Error('Invalid public path');
    if (watchdog && path.startsWith('data/diffs/')) {
      const today = helsinkiDate();
      if (today !== logDay) {
        logPages = watchdogPages(watchdog, today, policy);
        logDay = today;
      }
      const body = logPages.get(path);
      if (!body) throw new Error('Unknown changelog');
      response.writeHead(200, {
        'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store',
        'Content-Length': Buffer.byteLength(body), 'X-Content-Type-Options': 'nosniff'
      });
      response.end(request.method === 'HEAD' ? undefined : body);
      return;
    }
    if (searchPages?.has(path)) {
      const body = searchPages.get(path);
      response.writeHead(200, {
        'Content-Type': mime[extname(path)] + '; charset=utf-8',
        'Content-Length': Buffer.byteLength(body),
        'Cache-Control': 'no-cache',
        'X-Content-Type-Options': 'nosniff'
      });
      response.end(request.method === 'HEAD' ? undefined : body);
      return;
    }
    if (!directory && (path === finance || path === politicalAds)) {
      const body = await (path === finance ? financeBody(root) : politicalAdsBody(root));
      response.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
      response.end(request.method === 'HEAD' ? undefined : body);
      return;
    }
    if (allowed && !allowed.has(path)) throw new Error('Unknown public asset');
    const candidate = resolve(root, path);
    const file = await realpath(candidate);
    if (file !== candidate || !inside(root, file)) throw new Error('Path is outside the public directory or linked');
    const info = await stat(file);
    if (!info.isFile()) throw new Error('Not a public file');
    response.writeHead(200, {
      'Content-Type': mime[extname(file)] || 'application/octet-stream',
      'Content-Length': info.size,
      'Cache-Control': path === finance || path === politicalAds ? 'no-store' : 'no-cache',
      'X-Content-Type-Options': 'nosniff'
    });
    if (request.method === 'HEAD') response.end();
    else createReadStream(file).on('error', error => response.destroy(error)).pipe(response);
  } catch {
    response.writeHead(404).end('Not found');
  }
}).listen(port, () => console.log('http://localhost:' + port));
