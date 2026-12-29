import { copyFile, mkdir, readFile, readdir, realpath, rm, stat, writeFile } from 'node:fs/promises';
import { dirname, isAbsolute, relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { helsinkiDate } from '../campaign-finance-data.js';
import { pruneFinance } from './sync-campaign-finance.mjs';
import { stagedPoliticalAds } from './sync-political-ads.mjs';
import { officialAds } from './political-ads-public.mjs';
import { loadRecordPages } from './build-record-pages.mjs';
import { writeInterests } from '../etl/pipelines/interests.mjs';
import { updateWatchdog, watchdogPages } from '../etl/pipelines/watchdog.mjs';
import { buildOrganizationPages } from '../etl/pipelines/organizations.mjs';
import { publicInfluence, publicInsights, publicParliament, publicProfiles, readPolicy, reviewFields, reviewKey } from '../etl/lib/editorial.mjs';
import { overviews } from '../vote-match-overviews.js';
import { summarizeExperts, registryNames, matchRegistryName } from '../etl/pipelines/experts.mjs';
import { credits, catalogue, attribution as creditFor } from './attribution.mjs';
import { readElectionIdentities, verifiedAnswers, writeReviewQueue, linkCandidates } from '../etl/lib/election-identities.mjs';

export const projectRoot = fileURLToPath(new URL('../', import.meta.url));
const filesAtRoot = ['404.html','LICENSE','THIRD_PARTY_NOTICES.md','manifest.webmanifest','robots.txt','index.html','offline.html'];
// Keep the public bulk Parliament download alongside the smaller route-specific files.
const dataFiles = ['parliament', 'joulurahat', 'budget', 'elections-2023', 'election-polls', 'election-district-map',
  'influence', 'programmes', 'member-profiles', 'member-contacts', 'speech-analytics', 'speech-videos',
  'promise-evidence', 'promise-answers', 'ai-insights', 'home-calendar', 'speech-search', 'speech-wordclouds',
  'finance/mp-interests', 'lawmaking/pre_parliament', 'lawmaking/diffs/index'];

export function inside(root, path) {
  const rel = relative(root, path);
  return rel !== '..' && !rel.startsWith('..' + sep) && !isAbsolute(rel);
}

export async function publicFiles(root = projectRoot) {
  const read = async path => JSON.parse(await readFile(resolve(root, path), 'utf8'));
  const files = new Set([...filesAtRoot, ...dataFiles.map(name => 'data/' + name + '.json')]);
  const addDirectory = async (directory, pattern) => {
    for (const entry of await readdir(resolve(root, directory), { withFileTypes: true })) {
      if (entry.isFile() && pattern.test(entry.name)) files.add((directory === '.' ? '' : directory + '/') + entry.name);
    }
  };

  await writeInterests();
  await addDirectory('.', /^[a-z0-9-]+\.(?:js|css|ico|png|svg)$/u);
  await addDirectory('bill-stories', /\.(?:js|css|svg)$/u);
  await addDirectory('assets', /\.(?:jpg|svg|txt|webp)$/u);
  await addDirectory('assets/vendor', /\.(?:woff2|mjs|txt)$/u);
  await addDirectory('vaa/preview', /\.(?:js|css|html|json)$/u);
  for (const path of ['vaalikone','vaalikone/teot','vaalikone/ohjelmat','vaalikone/menetelmat']) {
    files.add(path + '/index.html');
  }
  await addDirectory('data', /^speech-texts-\d+\.json$/u);
  await addDirectory('data/parliament', /^(?!speech-texts-|speech-search-|cloud-)[a-z0-9-]+\.json$/u);
  const diffs = await read('data/lawmaking/diffs/index.json');
  for (const file of Object.values(diffs)) {
    if (!/^he-\d+-\d{4}-vp\.json$/u.test(file)) throw new Error('Invalid law comparison path');
    files.add('data/lawmaking/diffs/' + file);
  }
  await addDirectory('data/lawmaking', /^(?:pevl_monitor|eu_matters|committee_experts|experts-\d{4}|citizens_initiatives)\.json$/u);
  await addDirectory('data/eu', /^(?:index-)?(?:fi|sv|en)\.json$/u);
  const ai = publicInsights(await read('data/ai-insights.json'), await readPolicy());
  for (const records of Object.values(ai.records || {})) {
    for (const { file } of Object.values(records)) {
      if (/^[a-f0-9]{64}\.json$/u.test(file || '')) files.add('data/ai/' + file);
    }
  }
  const [network, transparency] = await Promise.all([read('data/networks/index.json'), read('data/networks/transparency.json')]);
  if (![network.id, transparency.id].every(id => /^[a-f0-9]{24}$/u.test(id))) throw new Error('Invalid network snapshot ID');
  files.add('data/networks/index.json');
  files.add('data/networks/transparency.json');
  for (const name of [...Object.keys(network.files), ...Object.keys(network.code)]) {
    if (!/^[a-z0-9-]+\.m?js(?:on)?$/u.test(name)) throw new Error('Invalid network output path');
    // The full reference extraction is used by offline reviewers. The browser loads a separate evaluation sample.
    if (name !== 'reference-extraction.json') files.add(`data/networks/${network.id}/${name}`);
  }
  for (const name of ['graph', 'evidence']) {
    files.add(`data/networks/transparency-${transparency.id}/${name}.json`);
  }
  return files;
}

export async function buildSearchPages(root, files, now = new Date(), finance, policy) {
  const pages = await loadRecordPages();
  const read = async file => JSON.parse(await readFile(resolve(root, 'data', file + '.json'), 'utf8'));
  policy ??= await readPolicy();
  const summaries = {};
  for (const [id, text] of Object.entries(overviews)) {
    const key = reviewKey([id, text]);
    if (policy.suppress.ai.includes('question:' + id) || policy.suppress.ai.includes(key)) continue;
    summaries[id] = { ...text, ...reviewFields(policy, key), review_key: key };
  }
  const module = await readFile(resolve(root, 'vote-match-overviews.js'), 'utf8');
  pages.set('vote-match-overviews.js', module.replace(
    /export const overviews = \{[\s\S]*?\n\};/u, () => 'export const overviews = ' + JSON.stringify(summaries, null, 2) + ';'
  ));
  const influence = publicInfluence(await read('influence'), policy);
  const ai = publicInsights(await read('ai-insights'), policy);
  for (const entries of Object.values(ai.records)) {
    for (const { file } of Object.values(entries)) {
      if (!file || !policy.reviews[file]) continue;
      const path = 'data/ai/' + file;
      const brief = await read('ai/' + file.slice(0, -5));
      pages.set(path, JSON.stringify({ ...brief, ...reviewFields(policy, file), attribution: creditFor(path) }));
    }
  }
  const attribution = { modified_by: 'Vahtikissa', sources: [credits.parliament, credits.register] };
  pages.set('data/influence.json', JSON.stringify({ ...influence, attribution }));
  const parliamentCredit = creditFor('data/parliament.json');
  const [answers, election, parliament, identities] = await Promise.all([
    read('promise-answers'), read('elections-2023'), read('parliament'), readElectionIdentities()
  ]);
  const published = publicParliament(parliament, policy);
  const parliamentStamp = published.metadata.last_fetched_at;
  for (const kind of ['votes', 'legislation', 'members', 'speeches']) {
    for (const item of published[kind]) {
      if (!item.last_fetched_at && parliamentStamp) {
        item.last_fetched_at = parliamentStamp;
        item.fetch_scope = 'snapshot';
      }
    }
  }
  const pending = [];
  const verified = verifiedAnswers(answers, election, published.members, identities.candidates, pending);
  await writeReviewQueue('questionnaire', pending);
  pages.set('data/promise-answers.json', JSON.stringify({ ...verified, attribution: verified.attribution,
    credits: creditFor('data/promise-answers.json') }));
  pages.set('data/ai-insights.json', JSON.stringify({ ...ai, attribution: creditFor('data/ai-insights.json') }));
  for (const [file, ids] of [
    ['member-contacts', ['parliament']], ['speech-videos', ['parliament']], ['speech-wordclouds', ['parliament']],
    ['speech-analytics', ['parliament']], ['home-calendar', ['parliament']], ['programmes', ['programmes']],
    ['promise-evidence', ['parliament', 'programmes', 'treasury']], ['election-polls', ['statistics']], ['joulurahat', ['parliament']],
    ['parliament', ['parliament']], ['member-profiles', ['parliament']], ['parliament/core', ['parliament']],
    ['parliament/overview', ['parliament']], ['budget', ['treasury']], ['elections-2023', ['statistics']],
    ['lawmaking/pre_parliament', ['ministry']], ['finance/mp-interests', ['parliament', 'register']]
  ]) {
    const data = file === 'parliament' ? published : file === 'member-profiles'
      ? publicProfiles(await read(file), policy) : await read(file);
    if (file === 'elections-2023') {
      const roster = data.candidates.map(candidate => ({ ...candidate, year: 2023,
        key: candidate.id.slice(0, 2) + candidate.id.slice(-4) }));
      const linked = linkCandidates(roster, published.members, identities.candidates);
      data.candidates = data.candidates.map((candidate,index) => ({
        ...candidate, ...(linked[index].mpId && { mpId: linked[index].mpId })
      }));
    }
    if (file === 'member-profiles' && data.metadata.last_fetched_at) {
      for (const profile of Object.values(data.members)) {
        if (!profile.last_fetched_at) {
          profile.last_fetched_at = data.metadata.last_fetched_at;
          profile.fetch_scope = 'snapshot';
        }
      }
    }
    data.attribution = { ...attribution, sources: ids.map(id => credits[id]) };
    pages.set('data/' + file + '.json', JSON.stringify(data));
  }
  if (policy.suppress.members.length) {
    for (const name of ['member-contacts', 'speech-wordclouds']) {
      const data = publicProfiles(await read(name), policy);
      pages.set('data/' + name + '.json', JSON.stringify({ ...data, attribution: parliamentCredit }));
    }
    const ids = new Set(published.speeches.map(s => s.id));
    const visible = {};
    for (const file of files) {
      if (!file.startsWith('data/speech-texts-')) continue;
      const texts = await read(file.slice(5, -5));
      const filtered = Object.fromEntries(Object.entries(texts).filter(([id]) => ids.has(id)));
      Object.assign(visible, filtered);
      pages.set(file, JSON.stringify(filtered));
    }
    const analytics = await read('speech-analytics');
    for (const topic of Object.values(analytics.topics)) {
      topic.members = topic.members.filter(row => !policy.suppress.members.includes(String(row.mpId)));
    }
    pages.set('data/speech-analytics.json', JSON.stringify({ ...analytics, attribution: parliamentCredit }));
    const { buildSpeechSearchIndex } = await import('./sync-data.mjs');
    const speeches = published.speeches.map(row => ({ ...row, text: visible[row.id] }));
    pages.set('data/speech-search.json', JSON.stringify(buildSpeechSearchIndex(speeches)));
  }
  const index = await read('lawmaking/committee_experts');
  const years = {};
  const register = new Set(influence.lobbying.map(row => row.companyId));
  const names = registryNames(influence.lobbying);
  for (const year of new Set(Object.values(index.byMatter).flatMap(matter => matter.years))) {
    const path = 'lawmaking/experts-' + year;
    const data = await read(path);
    // Recheck both kinds of evidence against the current published register.
    for (const row of data.rows) {
      if (row.identity !== 'business-id' || !register.has(row.y_tunnus)) {
        delete row.y_tunnus;
        row.is_registered_lobbyist = false;
      }
      matchRegistryName(row, names);
    }
    years[year] = data.rows;
    pages.set('data/' + path + '.json', JSON.stringify({ ...data, attribution }));
  }
  pages.set('data/lawmaking/committee_experts.json', JSON.stringify({
    ...index, ...summarizeExperts(years, index.excluded), attribution
  }));
  const organizations = await buildOrganizationPages(root, JSON.parse(finance ?? await financeBody(root, now)), helsinkiDate(now), influence);
  for (const [file, body] of organizations) pages.set(file,body);
  pages.set('data/attribution.json', JSON.stringify(catalogue([...files, ...pages.keys()])));
  return pages;
}

export async function buildPublicSite() {
  const root = await realpath(projectRoot);
  const destination = resolve(root, 'dist');
  const files = await publicFiles(root);
  const read = async file => JSON.parse(await readFile(resolve(root, 'data', file + '.json'), 'utf8'));
  const now = new Date();
  const finance = await financeBody(root, now);
  const pages = await buildSearchPages(root, files, now, finance);
  pages.set('data/campaign-finance.json', JSON.stringify({ ...JSON.parse(finance), attribution: creditFor('data/campaign-finance.json') }));
  const state = await updateWatchdog(root, JSON.parse(finance), now, JSON.parse(pages.get('data/influence.json')));
  for (const [file, body] of watchdogPages(state, helsinkiDate(now), await readPolicy())) pages.set(file, body);
  const ads = officialAds(JSON.parse(await stagedPoliticalAds(root)));
  pages.set('data/political-ads.json', JSON.stringify({ ...ads, attribution: creditFor('data/political-ads.json') }));
  const networks = await read('networks/index');
  delete networks.files['reference-extraction.json'];
  files.delete('data/networks/index.json');
  pages.set('data/networks/index.json', JSON.stringify({ ...networks, attribution: creditFor('data/networks/index.json') }));
  pages.set('data/attribution.json', JSON.stringify(catalogue([...files, ...pages.keys()])));
  for (const path of pages.keys()) files.delete(path);
  let bytes = [...pages.values()].reduce((total, body) => total + Buffer.byteLength(body), 0);
  const entries = [...files];
  for (let offset = 0; offset < entries.length; offset += 64) {
    await Promise.all(entries.slice(offset, offset + 64).map(async file => {
      const source = resolve(root, file);
      if (await realpath(source) !== source) throw new Error('Linked public source: ' + file);
      const info = await stat(source);
      if (!info.isFile()) throw new Error('Invalid public source: ' + file);
      bytes += info.size;
    }));
  }
  const filesCount = entries.length + pages.size;
  if (bytes > 995_000_000) {
    throw new Error(`Public artifact exceeds its budget: ${bytes} bytes in ${filesCount} files`);
  }
  // The fixed build directory is disposable. Refuse to follow a link here.
  const existing = await realpath(destination).catch(error => {
    if (error.code !== 'ENOENT') throw error;
    return null;
  });
  if (existing && existing !== destination) throw new Error('The dist output directory is linked');
  if (!inside(root, destination) || destination === root) throw new Error('Invalid public output directory');
  await rm(destination, { recursive: true, force: true });
  const directories = new Set([...entries, ...pages.keys()].map(file => dirname(resolve(destination, file))));
  await Promise.all([...directories].map(directory => mkdir(directory, { recursive: true })));
  for (let offset = 0; offset < entries.length; offset += 64) {
    await Promise.all(entries.slice(offset, offset + 64).map(file => copyFile(resolve(root, file), resolve(destination, file))));
  }
  await Promise.all([...pages].map(([file, body]) => writeFile(resolve(destination, file), body)));
  console.log(`Public site: ${filesCount} files, ${(bytes / 1e6).toFixed(1)} MB`);
}

export async function financeBody(root, now = new Date()) {
  const path = resolve(root, 'data/campaign-finance.json');
  const raw = await realpath(path).then(file => {
    if (file !== path || !inside(root, file)) throw new Error('Linked finance snapshot');
    return readFile(file, 'utf8');
  }).catch(error => {
    if (error.code !== 'ENOENT') throw error;
    return '{}';
  });
  const snapshot = pruneFinance({ years: [], receipts: [], statements: [], ...JSON.parse(raw) }, helsinkiDate(now));
  if (snapshot.candidates.length) {
    const table = await readElectionIdentities();
    const parliament = publicParliament(JSON.parse(await readFile(resolve(root, 'data/parliament.json'), 'utf8')), await readPolicy());
    snapshot.candidates = linkCandidates(snapshot.candidates, parliament.members, table.candidates);
    const approved = snapshot.contributions?.filter(row => table.donations[row.verification]?.key === row.candidateKey);
    snapshot.contributions = approved?.length ? approved : null;
    if (snapshot.candidateCoverage) {
      const profiles = JSON.parse(await readFile(resolve(root, 'data/member-profiles.json'), 'utf8'));
      snapshot.candidateCoverage.matched = snapshot.candidates.filter(row => profiles.members[row.mpId]?.status === 'Nykyinen').length;
    }
  }
  return JSON.stringify(snapshot);
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) await buildPublicSite();
