import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { escapeHTML as e } from '../app-utils.js';
import { stories, structure } from '../bill-stories/structure.js';
import { frames as fi } from '../bill-stories/content-fi.js';
import { frames as sv } from '../bill-stories/content-sv.js';
import { frames as en } from '../bill-stories/content-en.js';
import { SITE_URL, siteMetadata } from '../seo.js';

const project = fileURLToPath(new URL('../', import.meta.url));
const storyFrames = { fi, sv, en };
const parliamentAPI = 'https://api.eduskunta.fi/';
const repository = 'https://github.com/Savvyboi/vahtikissa';
const memberDirectory = { path: '/kansanedustajat.html', label: 'Kansanedustajat' };
const voteDirectory = { path: '/aanestykset.html', label: 'Äänestykset' };
const methods = { path: '/tietoa.html', label: 'Lähteet ja menetelmät' };
const billDirectories = {
  fi: { path: '/lakiasiat.html', label: 'Lakiasiat', prefix: '/esitykset' },
  sv: { path: '/sv/lagforslag.html', label: 'Lagförslag', prefix: '/sv/lagforslag' },
  en: { path: '/en/bills.html', label: 'Legislative stories', prefix: '/en/bills' }
};
const languages = ['fi', 'sv', 'en'];
const languageNames = ['Suomi', 'Svenska', 'English'];
const memberStatuses = {
  Nykyinen: 'Nykyinen kansanedustaja',
  Keskeytynyt: 'Edustajantoimi keskeytynyt',
  Entinen: 'Entinen kansanedustaja'
};
const number = new Intl.NumberFormat('fi-FI');

const absolute = path => new URL(path, SITE_URL).href;
const link = (url, label) => `<a href="${e(url)}">${e(label)}</a>`;
const app = (route, id) => `/#/${route}${id ? '/' + encodeURIComponent(id) : ''}`;
const list = items => `<ul>${items.map(item => `<li>${item}</li>`).join('')}</ul>`;
const section = (heading, content) => `<section><h2>${e(heading)}</h2>${content}</section>`;
const facts = rows => `<dl class="record-facts">${rows.map(([label, value]) =>
  `<div><dt>${e(label)}</dt><dd>${value}</dd></div>`).join('')}</dl>`;

function https(value) {
  const url = URL.parse(value || '');
  return url?.protocol === 'https:' && !url.username && !url.password ? url.href : null;
}

function dateParts(value, lang = 'fi') {
  if (!/^\d{4}-\d{2}-\d{2}(?:T|$)/u.test(value || '')) return null;
  const date = new Date(value);
  if (!Number.isFinite(+date)) return null;
  const format = new Intl.DateTimeFormat(lang, {
    dateStyle: 'medium', timeZone: value.length === 10 ? 'UTC' : 'Europe/Helsinki'
  });
  return { value, label: format.format(date) };
}

function time(date) {
  return `<time datetime="${e(date.value)}">${e(date.label)}</time>`;
}

function snippet(text, max = 160) {
  if (text.length <= max) return text;
  const end = text.lastIndexOf(' ', max - 1);
  return text.slice(0, end > max * .65 ? end : max - 1).trimEnd() + '…';
}

function sourceLinks(sources) {
  return list(sources.map(({ url, label }) => link(url, label)));
}

function pageHTML({ path, title, description, body, lang = 'fi', parent, variants, entity, sources = [] }) {
  const canonical = absolute(path);
  const meta = siteMetadata(lang);
  const pageTitle = `${title} | ${meta.name}`;
  const trail = [{ path: '/', label: meta.name }, parent, { path, label: title }].filter(Boolean);
  const breadcrumbId = canonical + '#breadcrumb';
  const image = absolute('/og-image.png');
  const schema = {
    '@context': 'https://schema.org',
    '@graph': [{
      '@type': 'WebPage', '@id': canonical, url: canonical, name: title, description, inLanguage: lang,
      isPartOf: { '@id': absolute('/#website') },
      breadcrumb: { '@id': breadcrumbId },
      ...(sources.length && { citation: sources.map(({ url }) => url) }),
      ...(entity?.['@type'] === 'Article' && { mainEntity: { '@id': entity['@id'] } }),
      ...(entity?.['@type'] === 'Person' && { about: entity })
    }, {
      '@type': 'BreadcrumbList', '@id': breadcrumbId,
      itemListElement: trail.map(({ path, label }, index) => ({
        '@type': 'ListItem', position: index + 1, name: label, item: absolute(path)
      }))
    }, ...(entity?.['@type'] === 'Article' ? [entity] : [])]
  };
  // Keep HTML parsing separate from JSON parsing, including for titles from public data.
  const json = JSON.stringify(schema).replaceAll('<', '\\u003c');
  const localeIndex = languages.indexOf(lang);
  const alternates = variants ? languages.map(language =>
    `<link rel="alternate" hreflang="${language}" href="${absolute(variants[language])}">`).join('\n')
    + `\n<link rel="alternate" hreflang="x-default" href="${absolute(variants.fi)}">` : '';
  const switcher = variants ? `<nav aria-label="${['Kieli', 'Språk', 'Language'][localeIndex]}" class="record-language">
    ${languages.map((language, index) => `<a href="${variants[language]}" hreflang="${language}" lang="${language}"${lang === language ? ' aria-current="page"' : ''}>${languageNames[index]}</a>`).join(' ')}
  </nav>` : '';
  const navigation = (lang === 'fi' ? [memberDirectory, billDirectories.fi, voteDirectory, methods] : [billDirectories[lang]])
    .filter(item => item.path !== path);
  const social = [
    ['title', pageTitle], ['description', description], ['image', image], ['image:alt', meta.imageAlt]
  ];
  return `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${e(pageTitle)}</title>
<meta name="description" content="${e(description)}">
<meta name="robots" content="index, follow, max-image-preview:large">
<link rel="canonical" href="${canonical}">
${alternates}
<meta property="og:url" content="${canonical}">
<meta property="og:type" content="${entity?.['@type'] === 'Article' ? 'article' : 'website'}">
<meta property="og:site_name" content="${e(meta.name)}">
<meta property="og:locale" content="${meta.locale}">
${social.map(([key, value]) => `<meta property="og:${key}" content="${e(value)}">`).join('\n')}
<meta name="twitter:card" content="summary_large_image">
${social.map(([key, value]) => `<meta name="twitter:${key}" content="${e(value)}">`).join('\n')}
<script type="application/ld+json">${json}</script>
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="/styles.css">
<link rel="stylesheet" href="/seo.css">
</head>
<body>
<main class="page record-page">
<nav aria-label="${['Sijainti sivustolla', 'Plats på webbplatsen', 'Breadcrumb'][localeIndex]}" class="record-breadcrumb">
  <ol role="list">${trail.slice(0, -1).map(({ path, label }) => `<li>${link(path, label)}</li>`).join('')}</ol>
</nav>
${switcher}
<h1>${e(title)}</h1>
${body}
${navigation.length ? `<nav aria-label="${['Tietosivut', 'Faktasidor', 'Reference pages'][localeIndex]}" class="record-links">
  ${navigation.map(({ path, label }) => link(path, label)).join(' ')}
</nav>` : ''}
</main>
</body>
</html>`;
}

function memberPages(add, { members, metadata }, profiles, publicPaths) {
  const entries = [...members].sort((a, b) => a.lastName.localeCompare(b.lastName, 'fi') || a.firstName.localeCompare(b.firstName, 'fi'));
  const directory = [];
  const profileDate = dateParts(profiles.metadata?.generatedAt);
  for (const member of entries) {
    const id = String(member.id);
    if (!/^\d+$/u.test(id)) continue;
    const profile = profiles.members[id];
    const name = [member.firstName, member.lastName].filter(Boolean).join(' ');
    if (!name || !profile) continue;
    const path = `/edustajat/${id}.html`;
    const status = Object.hasOwn(memberStatuses, profile.status) ? memberStatuses[profile.status] : '';
    const district = profile.district?.fi;
    const source = https(profile.pageUrl) || https(profile.sourceUrl) || parliamentAPI;
    const portrait = `/assets/members/${id}.webp`;
    const hasPortrait = publicPaths.has(portrait.slice(1));
    const description = snippet(`${[name, status, district].filter(Boolean).join(' · ')}. Äänestysmerkinnät, puheenvuorot ja edustajakaudet Eduskunnan avoimesta datasta.`);
    const start = dateParts(metadata.startDate);
    const voteUntil = dateParts(metadata.latest?.vote);
    const speechUntil = dateParts(metadata.latest?.speech);
    const termRows = (profile.terms || []).flatMap(term => {
      const from = dateParts(term.from), to = dateParts(term.to);
      return from ? [`${time(from)} – ${to ? time(to) : ''}`.trimEnd()] : [];
    });
    const rows = [
      ['Edustajantoimen tila', status], ['Vaalipiiri', district], ['Ammatti', profile.occupation?.fi]
    ].filter(([, value]) => value).map(([label, value]) => [label, e(value)]);
    const totals = [
      ['Äänestysmerkinnät', member.stats?.votes, voteUntil], ['Puheenvuorot', member.stats?.speeches, speechUntil]
    ].filter(([, count]) => Number.isInteger(count));
    add({
      path, title: name, description, parent: memberDirectory, sources: [{ url: source }],
      entity: { '@type': 'Person', name, url: absolute(path),
        ...(source !== parliamentAPI && { sameAs: source }), ...(hasPortrait && { image: absolute(portrait) }) },
      body: `${status ? `<p class="lead">${e(status)}${district ? ' · ' + e(district) : ''}</p>` : ''}
        ${hasPortrait ? `<img class="record-portrait" src="${portrait}" width="96" height="132" alt="">` : ''}
        ${rows.length ? facts(rows) : ''}
        ${termRows.length ? section('Edustajakaudet', list(termRows)) : ''}
        ${totals.length ? section('Toiminta seuranta-aineistossa', facts(totals.map(([label, count, until]) => [
          label, `${number.format(count)}${start && until ? ` <span class="record-period">(${time(start)}–${time(until)})</span>` : ''}`
        ])) + '<p>Äänestysmerkinnät sisältävät myös poissaolomerkinnät.</p>') : ''}
        ${section('Lähteet', list([link(source, 'Eduskunnan kansanedustajatiedot'), link(app('members', id), 'Äänestykset ja puheenvuorot interaktiivisessa näkymässä')])
          + (profileDate ? `<p>Taustatiedot ovat peräisin ${time(profileDate)} muodostetusta aineistosta.</p>` : ''))}`
    });
    directory.push(link(path, name) + [status, district].filter(Boolean).map(value => ' · ' + e(value)).join(''));
  }
  const intro = 'Selaa Vahtikissan seuranta-aineistossa olevia kansanedustajia. Tietosivut kokoavat viralliset taustatiedot, edustajakaudet ja tilastot.';
  add({ path: memberDirectory.path, title: 'Suomen kansanedustajat', description: intro,
    body: `<p class="lead">${intro}</p><p>${link(app('members'), 'Hae kansanedustajia nimellä tai puolueella')}</p>
    ${directory.length ? `<div class="record-directory">${list(directory)}</div>` : ''}` });
}

function billPaths(id) {
  const match = /^HE (\d+)\/(\d{4}) vp$/u.exec(id);
  if (!match) return null;
  return Object.fromEntries(languages.map(lang => [lang, `${billDirectories[lang].prefix}/he-${match[2]}-${match[1]}.html`]));
}

function votePages(add, bills, votes) {
  const entries = [];
  for (const vote of votes) {
    const bill = bills.get(vote.document);
    const source = https(vote.resultUrl);
    const date = dateParts(vote.date);
    if (!bill || !source || !date || !/^\d{4}-\d+-\d+$/u.test(vote.id) || !vote.question) continue;
    if (![vote.yes, vote.no, vote.abstain, vote.absent].every(value => Number.isInteger(value) && value >= 0)) continue;
    const path = `/aanestykset/${vote.id}.html`;
    const [year, session, sequence] = vote.id.split('-');
    const title = `${bill.id} – äänestys ${date.label} (${session}/${year}, nro ${sequence})`;
    const summary = `Äänestystulos ${vote.yes} jaa, ${vote.no} ei, ${vote.abstain} tyhjää ja ${vote.absent} poissa.`;
    const sources = [{ url: source, label: 'Eduskunnan virallinen äänestystieto' }];
    const minutes = https(vote.minutesUrl);
    if (minutes) sources.push({ url: minutes, label: 'Täysistunnon pöytäkirja' });
    add({ path, title, description: snippet(`${title}. ${summary} ${vote.question}`),
      parent: voteDirectory, sources,
      body: `<p class="lead">${e(vote.title || bill.title)}</p>
        <p>${link(billPaths(bill.id).fi, bill.title)} · ${time(date)} · ${e(vote.id)}</p>
        ${section('Mistä äänestettiin?', `<p>${e(vote.question)}</p>`)}
        ${section('Äänestystulos', `<p>${e(summary)}</p><p>JAA ja EI viittaavat yllä kuvattuihin äänestysvaihtoehtoihin.</p>`)}
        ${section('Lähteet', sourceLinks(sources) + `<p>${link(app('votes', vote.id), 'Katso kansanedustajien äänet')}</p>`)}` });
    entries.push({ path, id: bill.id, title, question: vote.question, summary });
  }
  const intro = 'Valittuihin lakiasioihin liittyvien eduskunnan äänestysten päivämäärät, äänestysvaihtoehdot ja tulokset virallisine lähteineen.';
  add({ path: voteDirectory.path, title: 'Eduskunnan äänestystulokset', description: intro,
    body: `<p class="lead">${intro}</p><p>${link(app('votes'), 'Hae kaikkia seuranta-aineiston äänestyksiä')}</p>
    ${entries.length ? list(entries.map(vote => `${link(vote.path, vote.title)} · ${e(vote.question)}`)) : ''}` });
  return entries;
}

function billPages(add, parliament) {
  const parliamentBills = new Map(parliament.legislation.map(bill => [bill.id, bill]));
  const bills = new Map(stories.map(story => [story.proposal, parliamentBills.get(story.proposal)
    || { id: story.proposal, title: storyFrames.fi[`${story.id}-${story.frames[0]}`].title }]));
  const votes = votePages(add, bills, parliament.votes);
  const directory = { fi: [], sv: [], en: [] };
  for (const story of stories) {
    const id = story.proposal;
    const bill = bills.get(id);
    const paths = billPaths(id);
    const official = https(bill.url || story.docket) || `https://www.eduskunta.fi/asiat-ja-aanestykset/valtiopaivaasiat/${encodeURIComponent(id)}`;
    const related = votes.filter(vote => vote.id === id);
    const relatedVotes = related.length ? section('Asiaan liittyvät äänestykset',
      list(related.map(vote => `${link(vote.path, vote.title)} · ${e(vote.question)}. ${e(vote.summary)}`))) : '';
    for (const [index, lang] of languages.entries()) {
      const frameIds = story.frames.map(frame => `${story.id}-${frame}`);
      const path = paths[lang];
      const copy = frameIds.map(frame => storyFrames[lang][frame]);
      const [intro] = copy;
      const title = intro.title;
      const docket = lang === 'sv' ? bill.documentSv || id.replace(/^HE (.+) vp$/u, 'RP $1 rd') : id;
      const description = snippet(intro.lead);
      const officialLabel = ['Käsittelytiedot · Eduskunta', 'Riksdagens behandlingsuppgifter', 'Parliamentary record'][index];
      const sources = new Map([[official, { url: official, label: officialLabel }]]);
      for (const [frameIndex, frame] of copy.entries()) {
        for (const [sourceIndex, label] of frame.sources.entries()) {
          const url = https(frame.sourceURLs?.[sourceIndex] || structure[frameIds[frameIndex]].urls[sourceIndex]);
          if (url && !sources.has(url)) sources.set(url, { url, label });
        }
      }
      const seen = new Set();
      const sections = copy.map((frame, frameIndex) => {
        const paragraphs = [frame.lead, ...frame.notes, ...frame.more]
          .filter(value => value && !seen.has(value) && seen.add(value));
        const body = paragraphs.map((value, paragraphIndex) =>
          `<p${!frameIndex && !paragraphIndex ? ' class="lead"' : ''}>${e(value)}</p>`).join('');
        return frameIndex ? section(frame.title, body) : body;
      }).join('');
      const citations = [...sources.values()];
      add({ path, lang, title, description, parent: billDirectories[lang], variants: paths, sources: citations,
        entity: { '@type': 'Article', '@id': absolute(path) + '#article', headline: title, inLanguage: lang,
          identifier: docket, mainEntityOfPage: { '@id': absolute(path) }, citation: [...sources.keys()] },
        body: `<article><p class="record-meta">${e(docket)}${intro.tag !== intro.step ? ' · ' + e(intro.tag) : ''}</p>
          ${sections}
          ${section(['Lähteet', 'Källor', 'Sources'][index], sourceLinks(citations))}
          ${lang === 'fi' ? relatedVotes : ''}
          <p>${link(`/#/stories/${story.id}/${story.frames[0]}`, ['Avaa interaktiivinen lakijuttu', 'Öppna den interaktiva artikeln', 'Open the interactive story'][index])}</p></article>` });
      directory[lang].push(`${link(path, title)} · ${e(docket)}`);
    }
  }
  const intros = [
    'Lue valituista hallituksen esityksistä, niiden käsittelystä ja vaikutuksista. Jokaisella sivulla on linkit virallisiin asiakirjoihin.',
    'Läs om utvalda regeringspropositioner, deras behandling och konsekvenser. Varje sida länkar till officiella handlingar.',
    'Read about selected Finnish government bills, their progress and their implications. Each story links to official records.'
  ];
  const variants = Object.fromEntries(languages.map(lang => [lang, billDirectories[lang].path]));
  for (const [index, lang] of languages.entries()) {
    add({ path: variants[lang], title: billDirectories[lang].label, lang, variants, description: intros[index],
      body: `<p class="lead">${intros[index]}</p>${list(directory[lang])}
        <p>${link(app('legislation'), ['Hae kaikkia valtiopäiväasioita', 'Sök bland riksdagsärenden', 'Search parliamentary matters'][index])}</p>` });
  }
}

function methodsPage(add) {
  const description = 'Vahtikissan viralliset datalähteet, eduskuntaseurannan kattavuus ja ohjeet tietojen tarkistamiseen ja viittaamiseen.';
  const sources = [
    { url: parliamentAPI, label: 'Eduskunnan avoin data · edustajat, äänestykset, puheenvuorot ja lakiasiat' },
    { url: 'https://avoindata.tutkihallintoa.fi/api-details#api=valtiontalous', label: 'Valtiokonttorin avoin data · valtion talousarvio ja toteutuma' },
    { url: 'https://pxdata.stat.fi/PxWeb/pxweb/fi/StatFin/StatFin__evaa/', label: 'Tilastokeskus · eduskuntavaalien tulokset' },
    { url: 'https://www.avoimuusrekisteri.fi/', label: 'Avoimuusrekisteri · ilmoitetut lobbausyhteydenotot' },
    { url: 'https://www.fsd.tuni.fi/pohtiva/vaalit/6', label: 'Pohtiva · vuoden 2023 puolueohjelmat' }
  ];
  add({ path: methods.path, title: 'Vahtikissan lähteet ja menetelmät', description, sources,
    body: `<p class="lead">Vahtikissa on riippumaton avoimen lähdekoodin palvelu, joka kokoaa Suomen eduskunnan ja muiden viranomaisten avointa dataa.</p>
      ${section('Aineiston kattavuus', '<p>Eduskuntaseuranta alkaa 2.4.2023. Edustajasivuilla näkyvät seuranta-aineistoon kirjatut äänestysmerkinnät ja puheenvuorot. Äänestysmerkintöihin sisältyvät poissaolot. Poissaolomerkintä ei kerro poissaolon syytä.</p>')}
      ${section('Viralliset datalähteet', sourceLinks(sources))}
      ${section('Tietojen tarkistaminen ja siteeraaminen', '<p>Kun viittaat tietoihin, mainitse sivun osoite, asiakirja- tai äänestystunnus ja tietojen päiväys. Tarkista mahdolliset korjaukset tai uudemmat päätökset sivulta linkitetystä virallisesta lähteestä.</p>'
        + `<p>${link(app('about'), 'Tarkemmat laskentamenetelmät')} · ${link(repository, 'Lähdekoodi')} · ${link(repository + '/issues', 'Ilmoita virheestä')}</p>`)}` });
}

export function recordPages(parliament, profiles, publicPaths) {
  const pages = new Map();
  const add = page => pages.set(page.path.slice(1), pageHTML(page));
  memberPages(add, parliament, profiles, publicPaths);
  billPages(add, parliament);
  methodsPage(add);
  const locations = [SITE_URL, ...[...pages.keys()].sort().map(absolute)];
  pages.set('sitemap.xml', '<?xml version="1.0" encoding="UTF-8"?>\n'
    + '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
    + locations.map(url => `  <url><loc>${e(url)}</loc></url>`).join('\n') + '\n</urlset>\n');
  return pages;
}

export async function loadRecordPages() {
  const read = async name => JSON.parse(await readFile(resolve(project, 'data', name + '.json'), 'utf8'));
  const [parliament, profiles, portraits] = await Promise.all([
    read('parliament'), read('member-profiles'), readdir(resolve(project, 'assets/members'))
  ]);
  return recordPages(parliament, profiles, new Set(portraits.map(name => 'assets/members/' + name)));
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const pages = await loadRecordPages();
  const directories = new Set([...pages.keys()].map(file => dirname(resolve(project, file))));
  await Promise.all([...directories].map(directory => mkdir(directory, { recursive: true })));
  await Promise.all([...pages].map(([file, body]) => writeFile(resolve(project, file), body)));
  console.log(`Generated ${pages.size - 1} search pages and sitemap.xml`);
}
