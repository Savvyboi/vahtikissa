import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { SITE_NAME, SITE_URL, siteMetadata } from '../seo.js';
import { loadRecordPages } from '../scripts/build-record-pages.mjs';
import { freshnessFile, searchFreshness } from '../scripts/search-freshness.mjs';

const source = path => readFile(new URL('../' + path, import.meta.url), 'utf8');

test('homepage metadata gives every supported language a descriptive title and snippet', () => {
  assert.equal(SITE_URL, 'https://vahtikissa.fi/');
  assert.equal(SITE_NAME, 'Vahtikissa');
  assert.equal(siteMetadata().title, 'Vahtikissa – eduskunnan äänestykset ja kansanedustajat');
  const locales = { fi: 'fi_FI', sv: 'sv_FI', en: 'en_GB' };
  const descriptions = new Set();
  for (const [language, locale] of Object.entries(locales)) {
    const metadata = siteMetadata(language);
    assert.equal(metadata.locale, locale);
    assert.match(metadata.title, /Vahtikissa|Vaktkatt/);
    assert.ok(metadata.title.length > SITE_NAME.length + 10);
    assert.ok(metadata.description.length > 50);
    assert.doesNotMatch(metadata.description, /undefined|null/);
    descriptions.add(metadata.description);
  }
  assert.equal(descriptions.size, 3, 'Each interface language has its own snippet');
  assert.deepEqual(siteMetadata('unsupported'), siteMetadata('fi'));
});

test('route and detail metadata explain the content being viewed', () => {
  for (const language of ['fi', 'sv', 'en']) {
    const homepage = siteMetadata(language);
    const votes = siteMetadata(language, { page: 'votes' });
    const members = siteMetadata(language, { page: 'members' });
    const member = siteMetadata(language, { page: 'members', id: '123' }, 'Testi Edustaja');
    assert.notEqual(votes.title, homepage.title);
    assert.notEqual(votes.description, homepage.description);
    assert.notEqual(members.description, votes.description);
    assert.match(member.title, /Testi Edustaja/);
    assert.match(member.description, /Testi Edustaja/);
    assert.doesNotMatch(siteMetadata(language, { page: 'missing' }).title, /undefined|null/);
    assert.equal(member.locale, homepage.locale);
  }
});

test('new analysis, relationship, follow, preparation and committee routes have localized metadata', () => {
  const routes = ['relationships', 'following', 'analyysi', 'rahoitus', 'valmistelussa', 'organisaatio', 'muutosloki', 'valiokunnat'];
  for (const language of ['fi', 'sv', 'en']) {
    for (const page of routes) {
      const metadata = siteMetadata(language, { page });
      assert.match(metadata.title, /\S+ \| /, `${language}/${page} has a dedicated title`);
      assert.ok(metadata.description.length > 45, `${language}/${page} has a useful description`);
      assert.doesNotMatch(metadata.title + metadata.description, /undefined|null/);
    }
  }
});

test('initial HTML has a substantive homepage, synchronized social tags and structured data', async () => {
  const html = await source('index.html');
  assert.match(html, /<title>Vahtikissa – eduskunnan äänestykset ja kansanedustajat<\/title>/);
  const main = html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/)?.[1];
  assert.ok(main, 'Homepage content is delivered in the HTTP response');
  assert.match(main, /class="[^"]*site-introduction/);
  assert.match(main, /<h1\b[^>]*>[^<]+<\/h1>/);
  assert.match(main, /<h2\b/);
  assert.match(main, /href="https:\/\/api\.eduskunta\.fi\//);
  assert.doesNotMatch(main, /<noscript\b/);
  for (const key of ['og:title', 'og:description', 'og:locale', 'og:url', 'og:image', 'twitter:title', 'twitter:description', 'twitter:image']) {
    assert.equal((html.match(new RegExp(`(?:name|property)="${key}"`, 'g')) || []).length, 1, key + ' appears once');
  }
  assert.equal((html.match(/rel="canonical"/g) || []).length, 1);
  assert.match(html, new RegExp(`<link[^>]*rel="canonical"[^>]*href="${SITE_URL.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"`));
  const script = html.match(/<script\b(?=[^>]*id="site-structured-data")(?=[^>]*type="application\/ld\+json")[^>]*>([\s\S]*?)<\/script>/);
  assert.ok(script, 'Structured data is present before JavaScript runs');
  const structured = JSON.parse(script[1]);
  assert.equal(structured['@context'], 'https://schema.org');
  const graph = structured['@graph'] || [structured];
  for (const type of ['WebSite', 'WebApplication']) {
    const item = graph.find(item => item['@type'] === type || Array.isArray(item['@type']) && item['@type'].includes(type));
    assert.ok(item, type + ' describes the service');
    assert.equal(item.url, SITE_URL);
    assert.equal(item.name, SITE_NAME);
  }
});

test('sitemap lists real canonical pages and crawler discovery does not block site assets', async () => {
  const [sitemap, robots] = await Promise.all([source('sitemap.xml'), source('robots.txt')]);
  const urls = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(match => match[1]);
  assert.equal(urls[0], SITE_URL);
  assert.ok(urls.every(url => !new URL(url).hash && !new URL(url).search && url.startsWith(SITE_URL)));
  assert.match(sitemap, /http:\/\/www\.sitemaps\.org\/schemas\/sitemap\/0\.9/);
  assert.match(robots, /User-agent:\s*\*/i);
  assert.match(robots, /Sitemap:\s*https:\/\/vahtikissa\.fi\/sitemap\.xml/i);
  assert.doesNotMatch(robots, /^Disallow:\s*\/(?:\s*$|(?:assets|data|.*\.js)(?:\/|\s*$))/im);
});

test('generated sitemap pages have unique metadata and are reachable through HTML links', async () => {
  const [pages, homepage] = await Promise.all([loadRecordPages(), source('index.html')]);
  const sitemap = pages.get('sitemap.xml');
  const votes = JSON.parse(pages.get('data/search-votes.json'));
  const { entries } = JSON.parse(pages.get(freshnessFile));
  pages.delete('sitemap.xml');
  pages.delete('data/search-votes.json');
  pages.delete(freshnessFile);
  pages.set('', homepage);
  const paths = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(([, url]) => {
    assert.equal(new URL(url).origin, new URL(SITE_URL).origin);
    assert.ok(!new URL(url).hash && !new URL(url).search);
    return new URL(url).pathname.slice(1);
  });
  assert.deepEqual(paths.sort(), [...pages.keys()].sort());
  const reachable = new Set(['']);
  const titles = new Set();
  for (const path of reachable) {
    const html = pages.get(path);
    for (const [, target] of html.matchAll(/<a\b[^>]* href="\/([^"#?]*)"/g)) {
      assert.ok(pages.has(target), 'Missing HTML page: ' + target);
      reachable.add(target);
    }
    assert.deepEqual([...html.matchAll(/rel="canonical" href="([^"]+)"/g)].map(([, url]) => url), [SITE_URL + path]);
    const [, title] = html.match(/<title>([^<]+)<\/title>/);
    assert.ok(!titles.has(title), 'Duplicate page title: ' + title);
    titles.add(title);
    if (!path) continue;
    assert.match(html, /<script src="\/theme-start\.js" data-follow-system><\/script>/u);
    assert.match(html, /href="\/brutalist-theme\.css(?:\?[^"]*)?"/u);
    const graph = JSON.parse(html.match(/<script type="application\/ld\+json">([^<]+)<\/script>/)[1])['@graph'];
    assert.equal(graph.find(node => node['@type'] === 'WebPage').url, SITE_URL + path);
    assert.equal(graph.find(node => node['@type'] === 'BreadcrumbList').itemListElement.at(-1).item, SITE_URL + path);
    const alternateLinks = [...html.matchAll(/rel="alternate" hreflang="([^"]+)" href="([^"]+)"/g)].map(([, lang, url]) => [lang, url]);
    for (const [lang, url] of alternateLinks) {
      const alternate = pages.get(new URL(url).pathname.slice(1));
      assert.ok(alternate);
      assert.ok(alternate.includes(`<html lang="${lang === 'x-default' ? 'fi' : lang}" data-theme="art">`));
      assert.deepEqual([...alternate.matchAll(/rel="alternate" hreflang="([^"]+)" href="([^"]+)"/g)].map(([, lang, url]) => [lang, url]), alternateLinks);
    }
  }
  assert.equal(reachable.size, pages.size);
  assert.ok([...reachable].some(path => path.startsWith('edustajat/')));
  assert.ok([...reachable].some(path => path.startsWith('aanestykset/')));
  assert.ok([...reachable].some(path => path.startsWith('en/bills/')));
  assert.deepEqual(votes.map(id => `aanestykset/${id}.html`), paths.filter(path => path.startsWith('aanestykset/')));
  for (const path of ['budjetti.html', 'vaalit-2023.html', 'aanestykset/2025-130-9.html']) {
    assert.ok(entries[path]?.hash, path + ' content is tracked for sitemap dates');
    assert.match(pages.get(path), /<table><caption>/u);
  }
  assert.match(pages.get('aanestykset/2025-130-9.html'), /<a href="\/edustajat\/1504\.html">Pauli Aalto-Setälä<\/a>/u);
  assert.match(pages.get('aanestykset/2025-130-9.html'), /<title>Rahapelit .*HE 16\/2025 vp/u);
  assert.ok(pages.has('esitykset/he-2026-174.html'));
  for (const [lang, methods, directory] of [
    ['fi', 'tietoa.html', 'lakiasiat.html'],
    ['sv', 'sv/om.html', 'sv/lagforslag.html'],
    ['en', 'en/about.html', 'en/bills.html']
  ]) {
    const html = pages.get(methods);
    assert.ok(html.includes(`<html lang="${lang}"`));
    assert.match(html, /<header class="record-header">[\s\S]*?<a href="\/">/);
    assert.equal([...html.matchAll(/<a [^>]+hreflang=/g)].length, 3);
    assert.ok(html.includes(`href="/${directory}"`));
    assert.ok(pages.get(directory).includes(`href="/${methods}"`));
  }
});

test('sitemap dates advance only for changed page content', () => {
  const first = searchFreshness(new Map([['vote.html', 'same'], ['budget.html', 'old']]), {}, new Date('2026-11-28'));
  const pages = new Map([['vote.html', 'same'], ['budget.html', 'new'], ['election.html', 'first']]);
  const next = searchFreshness(pages, first.entries, new Date('2026-11-29'));
  assert.equal(next.entries['vote.html'].lastmod, '2026-11-28');
  assert.equal(next.entries['budget.html'].lastmod, '2026-11-29');
  assert.equal(next.entries['election.html'].lastmod, '2026-11-29');
  const unknown = searchFreshness(pages, null, new Date('2026-11-30'));
  assert.equal(unknown.entries['vote.html'].lastmod, undefined);
  assert.equal(searchFreshness(pages, unknown.entries, new Date('2026-12-01')).entries['vote.html'].lastmod, undefined);
});

test('cat favicon raster dimensions and ICO frames match browser declarations', async () => {
  const pngs = new Map();
  for (const [filename, size] of [
    ['favicon-16x16.png', 16], ['favicon-32x32.png', 32], ['favicon-48x48.png', 48],
    ['favicon-96x96.png', 96], ['apple-touch-icon.png', 180]
  ]) {
    const bytes = await readFile(new URL('../' + filename, import.meta.url));
    assert.deepEqual([...bytes.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10], filename + ' is PNG');
    assert.equal(bytes.toString('ascii', 12, 16), 'IHDR');
    assert.equal(bytes.readUInt32BE(16), size, filename + ' width');
    assert.equal(bytes.readUInt32BE(20), size, filename + ' height');
    pngs.set(size, bytes);
  }
  const ico = await readFile(new URL('../favicon.ico', import.meta.url));
  assert.equal(ico.readUInt16LE(0), 0);
  assert.equal(ico.readUInt16LE(2), 1, 'The file is an icon');
  assert.equal(ico.readUInt16LE(4), 3, 'The icon has three size variants');
  const dimensions = [];
  for (let frame = 0; frame < 3; frame++) {
    const entry = 6 + frame * 16;
    const width = ico[entry] || 256, height = ico[entry + 1] || 256;
    dimensions.push(width);
    assert.equal(width, height);
    const length = ico.readUInt32LE(entry + 8), offset = ico.readUInt32LE(entry + 12);
    assert.ok(offset >= 54 && offset + length <= ico.length, 'The frame points to a complete image');
    assert.deepEqual(ico.subarray(offset, offset + length), pngs.get(width), width + 'px ICO frame matches the cat favicon PNG');
  }
  assert.deepEqual(dimensions.sort((a, b) => a - b), [16, 32, 48]);
});

test('polls and simulator have their own localized metadata alongside the 2023 archive', () => {
  for (const language of ['fi', 'sv', 'en']) {
    const archive = siteMetadata(language, { page: 'elections' });
    const polls = siteMetadata(language, { page: 'elections', id: 'polls' }, 'Polls');
    const simulator = siteMetadata(language, { page: 'elections', id: 'simulator' }, 'Simulator');
    assert.match(archive.title, /2023/);
    assert.match(polls.title, /2027/);
    assert.match(simulator.title, /2027/);
    assert.notEqual(polls.description, simulator.description);
  }
});
