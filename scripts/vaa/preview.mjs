import { createReadStream } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { previewRecords } from './records.mjs';
import { createServer } from 'node:http';
import { pathToFileURL } from 'node:url';

const hub = new URL('../../vaa/preview/index.html', import.meta.url);
const page = [hub, 'text/html; charset=utf-8'];
const assets = new Map([
  ['/vaalikone', page],
  ['/theme-start.js', [new URL('../../theme-start.js', import.meta.url), 'text/javascript; charset=utf-8']],
  ['/vaalikone/teot', page],
  ['/vaalikone/ohjelmat', page],
  ['/vaalikone/menetelmat', page],
  ['/vaa/preview/preview.js', [new URL('./preview.js', hub), 'text/javascript; charset=utf-8']],
  ['/vaa/preview/copy.js', [new URL('./copy.js', hub), 'text/javascript; charset=utf-8']],
  ['/vaa/preview/preview.css', [new URL('./preview.css', hub), 'text/css; charset=utf-8']],
  ['/styles.css', [new URL('../../styles.css', import.meta.url), 'text/css; charset=utf-8']],
  ['/app-utils.js', [new URL('../../app-utils.js', import.meta.url), 'text/javascript; charset=utf-8']],
  ['/vote-match-questions.js', [new URL('../../vote-match-questions.js', import.meta.url), 'text/javascript; charset=utf-8']],
  ['/vote-match-overviews.js', [new URL('../../vote-match-overviews.js', import.meta.url), 'text/javascript; charset=utf-8']],
  ['/reading-mode.js', [new URL('../../reading-mode.js', import.meta.url), 'text/javascript; charset=utf-8']],
  ['/assets/cat-logo.svg', [new URL('../../assets/cat-logo.svg', import.meta.url), 'image/svg+xml']],
  ['/favicon.svg', [new URL('../../favicon.svg', import.meta.url), 'image/svg+xml']],
  ['/assets/home-parliament-1980.jpg', [new URL('../../assets/home-parliament-1980.jpg', import.meta.url), 'image/jpeg']],
  ['/assets/vendor/barlow-condensed-700.woff2', [new URL('../../assets/vendor/barlow-condensed-700.woff2', import.meta.url), 'font/woff2']],
  ['/art-theme.css', [new URL('../../art-theme.css', import.meta.url), 'text/css; charset=utf-8']],
  ['/brutalist-theme.css', [new URL('../../brutalist-theme.css', import.meta.url), 'text/css; charset=utf-8']],
]);

for (const name of ['model', 'policies', 'reveal', 'results', 'questionnaire']) {
  assets.set('/vaa/preview/' + name + '.js', [new URL('./' + name + '.js', hub), 'text/javascript; charset=utf-8']);
}

export function createVaaPreviewServer({ built = false } = {}) {
  const files = new Map(assets);
  if (built) {
    for (const [path, asset] of files) {
      if (asset === page) files.set(path, [new URL('../..' + path + '/index.html', import.meta.url), page[1]]);
    }
    files.set('/vaa/preview/records.json', [new URL('./records.json', hub), 'application/json; charset=utf-8']);
  }
  let records;
  return createServer((request, response) => {
    response.setHeader('X-Robots-Tag', 'noindex, nofollow');
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader('Cache-Control', 'no-store');
    response.setHeader('Content-Security-Policy', "default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'");
    if (!['GET', 'HEAD'].includes(request.method)) {
      response.writeHead(405, { Allow: 'GET, HEAD' }).end();
      return;
    }
    const path = request.url.split('?', 1)[0].replace(/\/$/u, '');
    if (!built && path === '/vaa/preview/records.json') {
      records ??= readFile(new URL('../../data/parliament.json', import.meta.url), 'utf8')
        .then(json => JSON.stringify(previewRecords(JSON.parse(json))));
      records.then(body => {
        response.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        response.end(request.method === 'HEAD' ? undefined : body);
      }).catch(error => {
        console.error(error.message);
        records = null;
        response.writeHead(503).end('Vote records unavailable');
      });
      return;
    }
    if (!path) {
      response.writeHead(302, { Location: '/vaalikone' }).end();
      return;
    }
    const asset = files.get(path);
    if (!asset) {
      response.writeHead(404).end('Not found');
      return;
    }
    const [file, type] = asset;
    if (request.method === 'HEAD') {
      response.writeHead(200, { 'Content-Type': type }).end();
      return;
    }
    const stream = createReadStream(file);
    response.once('close', () => stream.destroy());
    stream.once('error', () => {
      if (response.headersSent) response.destroy();
      else response.writeHead(500).end('Preview file unavailable');
    });
    stream.once('open', () => {
      response.writeHead(200, { 'Content-Type': type });
      stream.pipe(response);
    });
  });
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const port = Number(process.env.VAA_PREVIEW_PORT || 4181);
  const server = createVaaPreviewServer().listen(port, '127.0.0.1', () => {
    console.log(`VAA preview at http://127.0.0.1:${server.address().port}/vaalikone`);
  });
}
