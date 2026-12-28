import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { setTimeout as wait } from 'node:timers/promises';
import { routeFromHash } from '../app-utils.js';
import { SITE_URL } from '../seo.js';
import { stories } from '../bill-stories/structure.js';
import { loadRecordPages } from './build-record-pages.mjs';

const read = file => readFile(new URL('../' + file, import.meta.url), 'utf8');
const origin = new URL(SITE_URL).origin;
const pages = await loadRecordPages();
pages.set('', await read('index.html'));
const data = JSON.parse(await read('data/parliament.json'));
const ids = key => new Set(data[key].map(item => String(item.id)));
const details = {
  members: ids('members'), votes: ids('votes'), legislation: ids('legislation'),
  stories: new Set(stories.flatMap(story => story.frames.map(frame => story.id + '/' + frame)))
};
const routes = new Set([
  'overview', 'following', 'meps', 'votes', 'sessions', 'legislation', 'stories', 'speeches', 'tools',
  'games', 'members', 'parties', 'programmes', 'elections/polls', 'elections', 'elections/funding',
  'budget', 'influence', 'relationships', 'about'
]);
const linked = new Set(), external = new Set();
const domains = new Set(['www.finlex.fi', 'data.finlex.fi', 'www.eduskunta.fi', 'api.eduskunta.fi',
  'verkkolahetys.eduskunta.fi', 'avoindata.eduskunta.fi', 'avoindata.tutkihallintoa.fi', 'www.valtiokonttori.fi']);

for (const [file, html] of pages) {
  if (file && !file.endsWith('.html')) continue;
  for (const [, href] of html.matchAll(/<a\b[^>]*?\bhref="([^"]+)"/g)) {
    const url = new URL(href.replaceAll('&amp;', '&'), SITE_URL + file);
    if (url.origin !== origin) {
      if (url.protocol === 'https:' && domains.has(url.host)) {
        url.hash = '';
        external.add(url.href);
      }
      continue;
    }
    if (url.pathname === '/' && url.hash.startsWith('#/')) {
      if (url.hash.startsWith('#/about?')) {
        const params = new URLSearchParams(url.hash.split('?')[1]);
        assert.equal(params.get('page'), SITE_URL + file);
        assert.ok(params.get('record'));
      } else if (!routes.has(url.hash.slice(2))) {
        const { page, id } = routeFromHash(url.hash);
        assert.ok(details[page]?.has(id), file + ' links to unknown route ' + href);
      }
      linked.add(url.hash);
    } else if (url.pathname.startsWith('/assets/')) {
      await read(url.pathname.slice(1));
    } else {
      assert.ok(pages.has(url.pathname.slice(1)), file + ' links to missing page ' + href);
      if (url.hash) assert.ok(pages.get(url.pathname.slice(1)).includes(`id="${url.hash.slice(1)}"`), href);
    }
  }
}
console.log(`Checked ${[...pages.keys()].filter(file => file.endsWith('.html')).length} generated pages and ${linked.size} unique app links. Found ${external.size} public source URLs.`);

// Keep network checks opt-in. A refusal or timeout does not establish a dead link.
async function checkHost([host, urls]) {
  const counts = {};
  let blocked = 0;
  for (const url of urls) {
    if (blocked >= 3) {
      counts.skipped = (counts.skipped || 0) + 1;
      continue;
    }
    let status;
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(12000), redirect: 'manual' });
      status = response.status;
      await response.body?.cancel();
      if (status !== 200) console.log(status, url, response.headers.get('location') || '');
    } catch (error) {
      status = error.cause?.code || error.name;
      console.log(status, url);
    }
    counts[status] = (counts[status] || 0) + 1;
    if (status === 404 || status === 410) process.exitCode = 1;
    if (status === 429) blocked = 3;
    else if (typeof status !== 'number' || status === 403 || status >= 500) blocked++;
    else blocked = 0;
    await wait(400);
  }
  console.log(host, counts);
}
if (process.argv.includes('--external')) {
  const groups = Object.groupBy([...external], url => new URL(url).host);
  await Promise.all(Object.entries(groups).map(checkHost));
}
