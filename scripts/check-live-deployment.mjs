import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';

export const DEPLOYMENT_FILES = Object.freeze([
  'index.html',
  'manifest.webmanifest',
  'icon-192.png',
  'icon-512.png',
  'icon-maskable-512.png',
  'pwa.js',
  'sw.js',
  'offline.html',
  'app.js',
  'editorial.js',
  'data/attribution.json',
  'data/networks/transparency.json',
  'vaa/preview/results.js',
  'vaa/preview/copy.js',
  'vaa/preview/questionnaire.js',
  'vaalikone/teot/index.html',
  'vaalikone/ohjelmat/index.html',
  'about-project.js',
  'tietoa.html',
  'sv/om.html',
  'en/about.html',
  'attendance.js',
  'watchdog-app.js',
  'watchdog.css',
  'interests-app.js',
  'interests.css',
  'data/diffs/changelog_latest.json',
  'data/finance/mp-interests.json',
  'lawmaking-app.js',
  'lawmaking.css',
  'preparation-app.js',
  'preparation.css',
  'law-diffs.js',
  'law-diffs.css',
  'organization-app.js',
  'organization-data.js',
  'organization.css',
  'directory-search.js',
  'data/finance/org_loop_index.json',
  'data/lawmaking/pre_parliament.json',
  'data/lawmaking/diffs/index.json',
  'data/lawmaking/pevl_monitor.json',
  'data/lawmaking/eu_matters.json',
  'data/lawmaking/committee_experts.json',
  'data/lawmaking/citizens_initiatives.json',
  'ideology-app.js',
  'ideology.css',
  'rhetoric-profile.js',
  'rhetoric.css',
  'data/parliament/ideology-rebellion.json',
  'data/parliament/rhetoric-scorecard.json',
  'data/parliament/vote-anomalies.json',
  'theme-start.js',
  'home-overview.js',
  'home-overview.css',
  'home-calendar.js',
  'home-calendar-data.js',
  'home-calendar.css',
  'data/home-calendar.json',
  'art-theme.css',
  'brutalist-theme.css',
  'assets/vendor/barlow-condensed-700.woff2',
  'assets/home-rental-housing.webp',
  'assets/home-parliament-night.svg',
  'assets/home-parliament-1980.jpg',
  'bill-stories/catalogue.js',
  'bill-stories/home.js',
  'bill-stories/reader.js',
  'bill-stories/reader.css',
  'bill-stories/structure.js',
  'bill-stories/current-stories.js',
  'bill-stories/content-fi.js',
  'bill-stories/content-sv.js',
  'bill-stories/content-en.js',
  'bill-stories/icons.svg',
  'ai-insights-app.js',
  'ai-insights.js',
  'ai-insights.css',
  'following-app.js',
  'following-controls.js',
  'following-data.js',
  'following-store.js',
  'following.css',
  'relationships-app.js',
  'relationships.css',
  'relationship-navigation.js',
  'relationship-navigation.css',
  'relationship-shell.js',
  'relationship-visuals.js',
  'transparency-explorer.js',
  'transparency-explorer.css',
  'transparency-picker.js',
  'transparency-picker.css',
  'transparency-model.js',
  'transparency-canvas.js',
  'assets/vendor/cytoscape.esm.min.mjs',
  'relationship-labels.js',
  'relationship-tables.js',
  'relationship-evidence.js',
  'network-data.js',
  'network-format.js',
  'network-worker.js',
  'network-speech.js',
  'speech-topics.js',
  'network-institutions.js',
  'seo.js',
  'seo.css',
  'robots.txt',
  'sitemap.xml',
  'kansanedustajat.html',
  'lakiasiat.html',
  'aanestykset.html',
  'tietoa.html',
  'sv/om.html',
  'en/about.html',
  'budjetti.html',
  'vaalit-2023.html',
  'search-freshness.json',
  'data/search-votes.json',
  'vote-share.js',
  'sv/lagforslag.html',
  'en/bills.html',
  'favicon.svg',
  'favicon.ico',
  'data/networks/index.json',
  'data/networks/transparency.json',
  'styles.css',
  'navigation.css',
  'navigation.js',
  'assets/navigation-icons.svg',
  'app-utils.js',
  'legislation-labels.js',
  'parliament-data.js',
  'budget-utils.js',
  'budget-app.js',
  'budget.css',
  'joulurahat-app.js',
  'joulurahat.js',
  'joulurahat.css',
  'data/joulurahat.json',
  'civic-apps.js',
  'campaign-finance-app.js',
  'campaign-finance-data.js',
  'campaign-finance-list.js',
  'campaign-finance.css',
  'political-ads-app.js',
  'political-ads-results.js',
  'political-ads.css',
  'speech-research-app.js',
  'collection-state.js',
  'collection-tools.js',
  'filter-panels.js',
  'influence-controls.js',
  'member-insights.js',
  'simple-mode.js',
  'simple-civic.js',
  'simple.css',
  'speech-video.js',
  'civic-tools-app.js',
  'civic-tools.css',
  'civic-ui.js',
  'civic-ui.css',
  'budget-model.js',
  'budget-policies.js',
  'budget-sandbox.css',
  'vote-match.js',
  'vote-match-charts.js',
  'vote-match-questions.js',
  'pledge-data.js',
  'pledge-tracker.js',
  'network-dashboard.js',
  'network-dashboard-model.js',
  'network-dashboard-canvas.js',
  'budget-game-app.js',
  'games-app.js',
  'games-ui.js',
  'games.css',
  'triathlon-app.js',
  'triathlon-content.js',
  'triathlon.css',
  'political-quiz-app.js',
  'political-quiz-content.js',
  'weekly-quiz-content.js',
  'budget-challenge-app.js',
  'budget-challenge.css',
  'helsinki-day.js',
  'participation-tools-app.js',
  'participation-tools-copy.js',
  'participation-tools-data.js',
  'participation-tools.css',
  'promise-indices-app.js',
  'promise-indices.js',
  'promise-indices.css',
  'data/speech-videos.json',
  'data/promise-answers.json',
  'data/promise-evidence.json',
  'data/parliament/ballots-2026.json',
  'programmes-app.js',
  'assets/cat-logo.svg',
  'data/parliament/core.json',
  'data/parliament/overview.json',
  'data/budget.json',
  'data/elections-2023.json',
  'data/election-polls.json',
  'data/election-district-map.json',
  'election-district-map.js',
  'election-2027-app.js',
  'election-2027.css',
  'election-navigation.js',
  'election-simulator.js',
  'data/campaign-finance.json',
  'data/political-ads.json',
  'data/influence.json',
  'data/programmes.json',
  'data/ai-insights.json'
]);

const pause = ms => new Promise(resolve => setTimeout(resolve, ms));

async function remoteDigest(url, fetchImpl, timeoutMs) {
  const controller = new AbortController();
  let timer;
  const deadline = new Promise((_, reject) => {
    timer = setTimeout(() => {
      const error = new Error('Deployment asset request timed out');
      error.name = 'TimeoutError';
      reject(error);
      controller.abort();
    }, timeoutMs);
  });
  try {
    return await Promise.race([deadline, (async () => {
      const response = await fetchImpl(url, { signal: controller.signal, cache: 'no-store', redirect: 'follow', headers: { 'Cache-Control': 'no-cache' } });
      if (!response.ok) return { reason: 'HTTP ' + Number(response.status) };
      const hash = createHash('sha256');
      if (response.body?.getReader) {
        const reader = response.body.getReader();
        try {
          for (;;) {
            const { done, value } = await reader.read();
            if (done) break;
            hash.update(value);
          }
        } finally { reader.releaseLock(); }
      } else {
        hash.update(new Uint8Array(await response.arrayBuffer()));
      }
      return { digest: hash.digest('hex') };
    })()]);
  } catch (error) {
    return { reason: error?.name === 'TimeoutError' || error?.name === 'AbortError' ? 'request timed out' : 'request failed' };
  } finally {
    clearTimeout(timer);
  }
}

export async function stagedDeploymentFiles(local) {
  const read = async file => JSON.parse(await readFile(new URL(file, local), 'utf8'));
  const network = await read('data/networks/index.json');
  const log = await read('data/diffs/changelog_latest.json');
  const experts = await read('data/lawmaking/committee_experts.json');
  const diffs = await read('data/lawmaking/diffs/index.json');
  const directory = await read('data/finance/org_loop_index.json');
  const years = new Set(Object.values(experts.byMatter).flatMap(item => item.years));
  if (!/^[a-f0-9]{24}$/u.test(network.id)) throw new Error('Invalid network snapshot ID');
  const workers = ['network-worker.js', 'network-speech.js', 'network-institutions.js'];
  return [...DEPLOYMENT_FILES, ...workers.map(name => `data/networks/${network.id}/${name}`),
    ...[...years].map(year => {
      if (!/^\d{4}$/u.test(year)) throw new Error('Invalid expert statement year');
      return 'data/lawmaking/experts-' + year + '.json';
    }),
    ...Object.values(diffs).map(name => 'data/lawmaking/diffs/' + name),
    ...directory.rows.slice(0, 3).map(row => 'data/finance/org/' + row.id + '.json'),
    ...log.months.map(({ month }) => {
      if (!/^\d{4}-\d{2}$/u.test(month)) throw new Error('Invalid watchdog month');
      return `data/diffs/changelog_${month}.json`;
    })];
}

export async function verifyLiveDeployment({
  baseURL,
  localBase = new URL('../', import.meta.url),
  files = DEPLOYMENT_FILES,
  fetchImpl = globalThis.fetch,
  wait = pause,
  attempts = 6,
  delayMs = 10000,
  timeoutMs = 15000,
  concurrency = 4,
  log = console.log
} = {}) {
  const site = new URL(baseURL);
  if (site.protocol !== 'https:' || site.username || site.password) throw new Error('SITE_URL must be a public HTTPS URL without credentials');
  site.search = '';
  site.hash = '';
  if (!site.pathname.endsWith('/')) site.pathname += '/';
  const local = new URL(localBase);
  if (local.protocol !== 'file:') throw new Error('The deployment asset base must be a local file URL');
  if (!local.pathname.endsWith('/')) local.pathname += '/';
  if (!Array.isArray(files) || !files.length || files.some(file => typeof file !== 'string' || !file || /[\\?#:]/u.test(file) || file.startsWith('/') || file.split('/').some(part => part === '..' || part === '.'))) throw new Error('Deployment assets must be relative file paths');
  if (new Set(files).size !== files.length) throw new Error('Deployment asset paths must be unique');
  if (!Number.isInteger(attempts) || attempts < 1 || !Number.isInteger(concurrency) || concurrency < 1 || concurrency > 8 || !Number.isFinite(timeoutMs) || timeoutMs <= 0 || !Number.isFinite(delayMs) || delayMs < 0) throw new Error('Invalid deployment verification retry settings');
  if (typeof fetchImpl !== 'function' || typeof wait !== 'function') throw new Error('Deployment verification needs fetch and wait functions');
  const expected = new Map();
  for (const file of files) expected.set(file, createHash('sha256').update(await readFile(new URL(file, local))).digest('hex'));
  const token = Date.now().toString(36);
  let unmatched = [];
  for (let round = 1; round <= attempts; round++) {
    const results = new Array(files.length);
    let next = 0;
    // Recheck every asset each round so separate partial snapshots cannot combine into success.
    await Promise.all(Array.from({ length: Math.min(concurrency, files.length) }, async () => {
      while (next < files.length) {
        const index = next++, file = files[index], url = new URL(file, site);
        url.searchParams.set('__deployment', expected.get(file) + '-' + token + '-' + round);
        const result = await remoteDigest(url, fetchImpl, timeoutMs);
        results[index] = { file, matched: result.digest === expected.get(file), reason: result.reason || 'content differs' };
      }
    }));
    unmatched = results.filter(result => !result.matched);
    log('Live assets: ' + (files.length - unmatched.length) + '/' + files.length + ' match (attempt ' + round + '/' + attempts + ').');
    if (!unmatched.length) {
      log('Live deployment verified: ' + files.join(', ') + '.');
      return { matched: true, attempts: round, files: [...files] };
    }
    if (round < attempts) await wait(delayMs);
  }
  throw new Error('Live deployment did not match uploaded files after ' + attempts + ' attempts: ' + unmatched.map(result => result.file + ' (' + result.reason + ')').join(', '));
}

const modulePath = decodeURIComponent(new URL(import.meta.url).pathname).replace(/^\/(?=[A-Za-z]:\/)/u, '');
if (process.argv[1]?.replaceAll('\\', '/') === modulePath) {
  const localBase = new URL('../dist/',import.meta.url);
  verifyLiveDeployment({ baseURL: process.env.SITE_URL || 'https://vahtikissa.fi/', localBase, files: await stagedDeploymentFiles(localBase) })
    .catch(error => { console.error(error.message); process.exitCode = 1; });
}
