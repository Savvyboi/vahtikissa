import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { escapeHTML as e, hydrateBallots } from '../app-utils.js';
import { budgetTotals } from '../budget-utils.js';
import { stories as allStories, structure } from '../bill-stories/structure.js';
import { frames as fi } from '../bill-stories/content-fi.js';
import { frames as sv } from '../bill-stories/content-sv.js';
import { frames as en } from '../bill-stories/content-en.js';
import { SITE_URL, siteMetadata } from '../seo.js';
import { correctionLink, snapshotTime } from '../editorial.js';
import { publicParliament, publicProfiles, readPolicy } from '../etl/lib/editorial.mjs';
import { sourceCredits, photos } from './attribution.mjs';
import { freshnessFile, readSearchFreshness, searchFreshness } from './search-freshness.mjs';

const project = fileURLToPath(new URL('../', import.meta.url));
const storyFrames = { fi, sv, en };
const parliamentAPI = 'https://api.eduskunta.fi/';
const repository = 'https://github.com/Savvyboi/vahtikissa';
const memberDirectory = { path: '/kansanedustajat.html', label: 'Kansanedustajat' };
const voteDirectory = { path: '/aanestykset.html', label: 'Äänestykset' };
const methods = {
  fi: { path: '/tietoa.html', label: 'Lähteet ja menetelmät' },
  sv: { path: '/sv/om.html', label: 'Källor och metoder' },
  en: { path: '/en/about.html', label: 'Sources and methods' }
};
const budgetPage = { path: '/budjetti.html', label: 'Valtion budjetti' };
const electionsPage = { path: '/vaalit-2023.html', label: 'Eduskuntavaalit 2023' };
const pilotBills = {
  'HE 174/2026 vp': 'Vuoden 2027 tuloverotus',
  'HE 94/2025 vp': 'Perintö- ja lahjaveron muutokset',
  'HE 116/2025 vp': 'Toimeentulotuen muutokset',
  'HE 160/2024 vp': 'Opiskelijoiden asumisen tuen muutokset'
};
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
const decimal = new Intl.NumberFormat('fi-FI', { maximumFractionDigits: 1 });
const choices = { yes: 'Jaa', no: 'Ei', abstain: 'Tyhjää', absent: 'Poissa', other: 'Muu merkintä' };

const absolute = path => new URL(path, SITE_URL).href;
const link = (url, label) => `<a href="${e(url)}">${e(label)}</a>`;
const app = (route, id) => `/#/${route}${id ? '/' + encodeURIComponent(id) : ''}`;
const list = items => `<ul>${items.map(item => `<li>${item}</li>`).join('')}</ul>`;
const section = (heading, content) => `<section><h2>${e(heading)}</h2>${content}</section>`;
const facts = rows => `<dl class="record-facts">${rows.map(([label, value]) =>
  `<div><dt>${e(label)}</dt><dd>${value}</dd></div>`).join('')}</dl>`;

function recordTable(caption, headers, rows) {
  const header = headers.map(label => `<th scope="col">${e(label)}</th>`).join('');
  const body = rows.map(([first, ...others]) => `<tr><th scope="row">${first}</th>
    ${others.map(value => `<td>${e(value)}</td>`).join('')}</tr>`).join('');
  return `<div class="record-table" role="region" aria-label="${e(caption)}" tabindex="0">
    <table><caption>${e(caption)}</caption><thead><tr>${header}</tr></thead><tbody>${body}</tbody></table>
  </div>`;
}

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

function pageHTML({ path, title, description, body, lang = 'fi', parent, variants, entity, sources = [], record, metadata }) {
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
  const navigation = (lang === 'fi' ? [memberDirectory, billDirectories.fi, voteDirectory, budgetPage, electionsPage, methods.fi]
    : [billDirectories[lang], methods[lang]])
    .filter(item => item.path !== path);
  const back = ['Takaisin sovellukseen', 'Tillbaka till appen', 'Back to app'][localeIndex];
  const social = [
    ['title', pageTitle], ['description', description], ['image', image], ['image:alt', meta.imageAlt]
  ];
  return `<!doctype html>
<html lang="${lang}" data-theme="art">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light dark">
<script src="/theme-start.js" data-follow-system></script>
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
<link rel="apple-touch-icon" href="/apple-touch-icon.png" sizes="180x180">
<link rel="manifest" href="/manifest.webmanifest">
<link rel="stylesheet" href="/styles.css?v=20261211">
<link rel="stylesheet" href="/seo.css">
<link rel="stylesheet" href="/art-theme.css">
<link rel="stylesheet" href="/brutalist-theme.css?v=coverage">
</head>
<body>
<div class="page record-page">
<header class="record-header">
  <nav aria-label="${['Sijainti sivustolla', 'Plats på webbplatsen', 'Breadcrumb'][localeIndex]}" class="record-breadcrumb">
    <ol role="list"><li><a href="/"><span aria-hidden="true">←</span> ${e(meta.name)} · ${back}</a></li>${parent ? `<li>${link(parent.path, parent.label)}</li>` : ''}</ol>
  </nav>
  ${switcher}
</header>
<main>
<h1>${e(title)}</h1>
${record ? `<p class="record-notice">${correctionLink(lang, canonical, record)} ${snapshotTime(lang, metadata)}</p>` : ''}
${body}
</main>
<footer>
<nav aria-label="${['Tietosivut', 'Faktasidor', 'Reference pages'][localeIndex]}" class="record-links">
  ${navigation.map(({ path, label }) => link(path, label)).join(' ')}
  ${link(methods[lang].path + '#publisher', ['Julkaisija ja yhteystiedot', 'Utgivare och kontakt', 'Publisher and contact'][localeIndex])}
  ${link(methods[lang].path + '#privacy', ['Tietosuojaseloste', 'Dataskyddsbeskrivning', 'Privacy notice'][localeIndex])}
</nav>
${sourceCredits(lang, path === budgetPage.path ? ['treasury'] : path === electionsPage.path ? ['statistics']
  : path === methods[lang].path ? ['parliament', 'register', 'ministry', 'treasury', 'statistics']
  : path.includes('esitykset/') || path.includes('bills/') || path.includes('lagforslag/') ? ['parliament', 'ministry', 'register'] : ['parliament'])}
</footer>
</div>
</body>
</html>`;
}

function memberPages(add, { members, metadata }, profiles) {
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
      path, title: name, description, parent: memberDirectory, sources: [{ url: source }], record: id, metadata: profile.last_fetched_at ? profile : profiles.metadata,
      entity: { '@type': 'Person', name, url: absolute(path),
        ...(source !== parliamentAPI && { sameAs: source }) },
      body: `${status ? `<p class="lead">${e(status)}${district ? ' · ' + e(district) : ''}</p>` : ''}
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

function votePages(add, bills, { votes, ballots, members, metadata }, memberPaths) {
  const selected = votes.filter(vote => bills.has(vote.document));
  const byVote = new Map(selected.map(vote => [vote.id, []]));
  for (const ballot of ballots) {
    byVote.get(Array.isArray(ballot) ? ballot[0] : ballot.voteId)?.push(ballot);
  }
  const entries = [];
  for (const vote of selected) {
    const bill = bills.get(vote.document);
    const source = https(vote.resultUrl);
    const date = dateParts(vote.date);
    if (!bill || !source || !date || !/^\d{4}-\d+-\d+$/u.test(vote.id) || !vote.question) continue;
    if (![vote.yes, vote.no, vote.abstain, vote.absent].every(value => Number.isInteger(value) && value >= 0)) continue;
    const path = `/aanestykset/${vote.id}.html`;
    const [year, session, sequence] = vote.id.split('-');
    const title = `${bill.topic} – äänestys ${date.label} (${bill.id}, ${session}/${year}, nro ${sequence})`;
    const summary = `Äänestystulos ${vote.yes} jaa, ${vote.no} ei, ${vote.abstain} tyhjää ja ${vote.absent} poissa.`;
    const sources = [{ url: source, label: 'Eduskunnan virallinen äänestystieto' }];
    const minutes = https(vote.minutesUrl);
    if (minutes) sources.push({ url: minutes, label: 'Täysistunnon pöytäkirja' });
    const rows = hydrateBallots(byVote.get(vote.id), members).sort((a, b) =>
      a.lastName.localeCompare(b.lastName, 'fi') || a.firstName.localeCompare(b.firstName, 'fi')
    ).map(({ mpId, firstName, lastName, party, choice }) => {
      const name = [firstName, lastName].filter(Boolean).join(' ') || `Edustaja ${mpId}`;
      const profile = `/edustajat/${mpId}.html`;
      return [memberPaths.has(profile) ? link(profile, name) : e(name),
        party ? party.toUpperCase() : '—', choices[choice] || choices.other];
    });
    add({ path, title, description: snippet(`${bill.topic}. ${summary} ${vote.question}`),
      parent: voteDirectory, sources, trackChanges: true, record: vote.id, metadata: vote.last_fetched_at ? vote : metadata,
      body: `<p class="lead">${e(vote.title || bill.title)}</p>
        <p>${link(billPaths(bill.id).fi, bill.title)} · ${time(date)} · ${e(vote.id)}</p>
        ${section('Mistä äänestettiin?', `<p>${e(vote.question)}</p>`)}
        ${section('Äänestystulos', `<p>${e(summary)}</p><p>JAA ja EI viittaavat yllä kuvattuihin äänestysvaihtoehtoihin.</p>`)}
        ${rows.length ? section('Miten kansanedustajat äänestivät?', recordTable('Kansanedustajien äänet', ['Kansanedustaja', 'Ryhmä', 'Ääni'], rows)) : ''}
        ${section('Lähteet', sourceLinks(sources) + `<p>${link(app('votes', vote.id), 'Avaa interaktiivinen äänestysnäkymä')}</p>`)}` });
    entries.push({ path, voteId: vote.id, id: bill.id, title, question: vote.question, summary });
  }
  const intro = 'Valittuihin lakiasioihin liittyvien eduskunnan äänestysten päivämäärät, äänestysvaihtoehdot ja tulokset virallisine lähteineen.';
  add({ path: voteDirectory.path, title: 'Eduskunnan äänestystulokset', description: intro,
    body: `<p class="lead">${intro}</p><p>${link(app('votes'), 'Hae kaikkia seuranta-aineiston äänestyksiä')}</p>
    ${entries.length ? list(entries.map(vote => `${link(vote.path, vote.title)} · ${e(vote.question)}`)) : ''}` });
  return entries;
}

function billPages(add, parliament, memberPaths, policy) {
  const stories = allStories.filter(story => !policy?.suppress.legislation.includes(story.proposal));
  const parliamentBills = new Map(parliament.legislation.map(bill => [bill.id, bill]));
  const bills = new Map(stories.map(story => [story.proposal, {
    id: story.proposal, title: storyFrames.fi[`${story.id}-${story.frames[0]}`].title,
    ...parliamentBills.get(story.proposal), topic: story.names[0]
  }]));
  const pilot = Object.entries(pilotBills).flatMap(([id, topic]) => {
    const bill = parliamentBills.get(id);
    return bill && !bills.has(id) && https(bill.url) ? [{ ...bill, topic }] : [];
  });
  for (const bill of pilot) bills.set(bill.id, bill);
  const votes = votePages(add, bills, parliament, memberPaths);
  const directory = { fi: [], sv: [], en: [] };
  const relatedVotes = id => {
    const related = votes.filter(vote => vote.id === id);
    return related.length ? section('Asiaan liittyvät äänestykset',
      list(related.map(vote => `${link(vote.path, vote.title)} · ${e(vote.question)}. ${e(vote.summary)}`))) : '';
  };
  for (const story of stories) {
    const id = story.proposal;
    const bill = bills.get(id);
    const paths = billPaths(id);
    const official = https(bill.url || story.docket) || `https://www.eduskunta.fi/asiat-ja-aanestykset/valtiopaivaasiat/${encodeURIComponent(id)}`;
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
      add({ path, lang, title, description, parent: billDirectories[lang], variants: paths, sources: citations, record: id, metadata: bill.last_fetched_at ? bill : parliament.metadata,
        entity: { '@type': 'Article', '@id': absolute(path) + '#article', headline: title, inLanguage: lang,
          identifier: docket, mainEntityOfPage: { '@id': absolute(path) }, citation: [...sources.keys()] },
        body: `<article><p class="record-meta">${e(docket)}${intro.tag !== intro.step ? ' · ' + e(intro.tag) : ''}</p>
          ${sections}
          ${section(['Lähteet', 'Källor', 'Sources'][index], sourceLinks(citations))}
          ${lang === 'fi' ? relatedVotes(id) : ''}
          <p>${link(`/#/stories/${story.id}/${story.frames[0]}`, ['Avaa interaktiivinen lakijuttu', 'Öppna den interaktiva artikeln', 'Open the interactive story'][index])}</p></article>` });
      directory[lang].push(`${link(path, title)} · ${e(docket)}`);
    }
  }
  const extra = [];
  for (const bill of pilot) {
    const path = billPaths(bill.id).fi;
    const title = `${bill.topic} – ${bill.id}`;
    const latest = dateParts(bill.latestDate);
    const [, proposal, year] = /^HE (\d+)\/(\d{4}) vp$/u.exec(bill.id);
    const sources = [{ url: bill.url, label: 'Asian käsittely · Eduskunta' },
      { url: `https://www.finlex.fi/fi/hallituksen-esitykset/${year}/${proposal}`, label: 'Hallituksen esitys · Finlex' }];
    add({ path, title, parent: billDirectories.fi, description: snippet(bill.title), sources, trackChanges: true, record: bill.id, metadata: bill.last_fetched_at ? bill : parliament.metadata,
      body: `<p class="lead">${e(bill.title)}</p>
        ${facts([['Asiakirjatunnus', e(bill.id)],
          ...(bill.decision ? [['Ratkaisu Eduskunnan aineistossa', e(bill.decision)]] : []),
          ...(latest ? [['Viimeisin merkintä aineistossa', time(latest)]] : [])])}
        ${relatedVotes(bill.id)}
        ${section('Lähteet', sourceLinks(sources))}
        <p>${link(app('legislation', bill.id), 'Avaa interaktiivinen käsittelynäkymä')}</p>` });
    extra.push(link(path, title));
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
        ${lang === 'fi' && extra.length ? section('Lisää lakiasioita ja äänestyksiä', list(extra)) : ''}
        <p>${link(app('legislation'), ['Hae kaikkia valtiopäiväasioita', 'Sök bland riksdagsärenden', 'Search parliamentary matters'][index])}</p>` });
  }
  return votes;
}

function methodsPages(add, editor) {
  const variants = Object.fromEntries(languages.map(lang => [lang, methods[lang].path]));
  for (const [index, lang] of languages.entries()) {
    const local = (fi, sv, en) => [fi, sv, en][index];
    const sources = [
      { url: parliamentAPI, label: local(
        'Eduskunnan avoin data · edustajat, äänestykset, puheenvuorot ja lakiasiat',
        'Riksdagens öppna data · ledamöter, omröstningar, anföranden och riksdagsärenden',
        'Parliament of Finland open data · MPs, votes, speeches and legislative matters') },
      { url: 'https://avoindata.tutkihallintoa.fi/api-details#api=valtiontalous', label: local(
        'Valtiokonttorin avoin data · valtion talousarvio ja toteutuma',
        'Statskontorets öppna data · statsbudgeten och dess utfall',
        'State Treasury open data · national budget and actual spending') },
      { url: 'https://pxdata.stat.fi/PxWeb/pxweb/fi/StatFin/StatFin__evaa/', label: local(
        'Tilastokeskus · eduskuntavaalien tulokset', 'Statistikcentralen · resultat i riksdagsval',
        'Statistics Finland · parliamentary election results') },
      { url: 'https://www.avoimuusrekisteri.fi/', label: local(
        'Avoimuusrekisteri · ilmoitetut lobbausyhteydenotot', 'Öppenhetsregistret · rapporterade lobbykontakter',
        'Transparency Register · reported lobbying contacts') },
      { url: 'https://www.fsd.tuni.fi/pohtiva/vaalit/6', label: local(
        'Pohtiva · vuoden 2023 puolueohjelmat', 'Pohtiva · partiernas valprogram 2023', 'Pohtiva · 2023 party platforms') }
    ];
    const description = local(
      'Vahtikissa on riippumaton avoimen lähdekoodin palvelu, joka kokoaa Suomen eduskunnan ja muiden viranomaisten avointa dataa.',
      'Vaktkatt är en oberoende tjänst med öppen källkod som samlar öppna data från Finlands riksdag och andra myndigheter.',
      'Vahtikissa is an independent, open-source service that brings together open data from the Finnish Parliament and other public authorities.');
    const coverage = local(
      'Eduskuntaseuranta alkaa 2.4.2023. Edustajasivuilla näkyvät seuranta-aineistoon kirjatut äänestysmerkinnät ja puheenvuorot. Äänestysmerkintöihin sisältyvät poissaolot. Poissaolomerkintä ei kerro poissaolon syytä.',
      'Uppföljningen av riksdagen börjar den 2 april 2023. Ledamöternas sidor visar registrerade röster och anföranden under perioden. Röstningsuppgifterna omfattar också frånvaro. Orsaken till frånvaron framgår inte.',
      'Coverage starts on 2 April 2023. MP profiles show recorded votes and speeches during this period. Voting records include absences but do not explain why an MP was absent.');
    const citation = local(
      'Kun viittaat tietoihin, mainitse sivun osoite, asiakirja- tai äänestystunnus ja tietojen päiväys. Tarkista mahdolliset korjaukset tai uudemmat päätökset sivulta linkitetystä virallisesta lähteestä.',
      'Ange sidans adress, dokumentets eller omröstningens identifierare och uppgifternas datum när du hänvisar till uppgifterna. Följ länken till den officiella källan för att kontrollera rättelser eller senare beslut.',
      'When citing data, include the page URL, the document or vote ID and the date of the data. Follow the link to the official source to check for corrections or later decisions.');
    const more = [
      link(app('about'), local('Tarkemmat laskentamenetelmät', 'Så görs beräkningarna', 'How calculations work')),
      link(repository, local('Lähdekoodi', 'Källkod', 'Source code')),
      link(app('about'), local('Korjauspyyntö', 'Begär rättelse', 'Request a correction'))
    ];
    add({ path: variants[lang], lang, variants, description, sources,
      title: local('Vahtikissan lähteet ja menetelmät', 'Vaktkatts källor och metoder', 'Vahtikissa sources and methods'),
      body: `<p class="lead">${e(description)}</p>
        <section id="publisher"><h2>${local('Julkaisija ja yhteystiedot', 'Utgivare och kontakt', 'Publisher and contact')}</h2>
          <p>${local('Vahtikissa on yksityinen, riippumaton julkaisu. Sivuston ylläpitäjälle voi lähettää korjaus- ja poistopyynnöt sähköpostitse.', 'Vaktkatt är en privat, oberoende publikation. Skicka begäran om rättelse eller radering till webbplatsens ansvariga via e-post.', 'Vahtikissa is an independent personal publication. Send correction or removal requests to the site operator by email.')}</p>
          ${editor ? `<p>${local("Vastaava toimittaja", "Ansvarig redaktör", "Responsible editor")} · ${e(editor.name)} · <a href="mailto:${e(editor.email)}">${e(editor.email)}</a></p>` : ''}
          <p>${link(app('about'), local('Yhteystiedot ja korjauslomake', 'Kontakt och rättelseformulär', 'Contact and correction form'))}</p>
        </section>
        <section id="privacy"><h2>${local('Tietosuojaseloste', 'Dataskyddsbeskrivning', 'Privacy notice')}</h2>
          <p>${local('Äänestysvertailu ja vaalikone laskevat tulokset selaimessa. Vastaukset säilyvät sivun muistissa. Palvelu ei lähetä vastauksia tai tuloksia palvelimelle eikä seuraa niitä analytiikalla.', 'Röstjämförelsen och valkompassen beräknar resultaten i webbläsaren. Svaren finns i sidans minne. Tjänsten skickar inga svar eller resultat till servern och spårar dem inte med analysverktyg.', 'The vote matcher and election questionnaire calculate results in your browser. Answers stay in page memory. The service sends neither answers nor results to a server and uses no analytics to track them.')}</p>
          <p>${local('Selain tallentaa kieli- ja näkymäasetukset sekä valitsemasi seurannat. Voit tyhjentää seurannat Seuratut-sivulla ja poistaa sivuston tiedot selaimen asetuksista.', 'Webbläsaren sparar språk, visningsinställningar och dina val på sidan Följer. Du kan rensa valen där och ta bort webbplatsens data i webbläsarens inställningar.', 'Your browser stores language and display preferences and the items you follow. Clear your selections on Following or remove the site data in your browser settings.')}</p>
          <p>${local('GitHub Pages toimittaa sivuston tiedostot. Korjauslomake avaa sähköpostiluonnoksen. Lähettäessäsi viestin ylläpitäjä saa sen sisällön ja sähköpostiosoitteesi pyynnön käsittelyä varten.', 'GitHub Pages levererar webbplatsens filer. Rättelseformuläret öppnar ett e-postutkast. När du skickar meddelandet får webbplatsens ansvariga innehållet och din e-postadress för att hantera ärendet.', 'GitHub Pages serves the site files. The correction form opens an email draft. When you send it, the operator receives your message and email address to handle your request.')}</p>
          <p>${local('Palvelu julkaisee viranomaisten aineistoista tietoja edustajien tehtävistä, äänistä ja ilmoituksista. Journalistiseen henkilötietojen käsittelyyn sovellettavista poikkeuksista säädetään tietosuojalain 27 §:ssä.', 'Tjänsten publicerar myndighetsuppgifter om ledamöternas uppdrag, röster och anmälningar. Undantagen för journalistisk behandling av personuppgifter finns i 27 § i dataskyddslagen.', 'The service publishes official records about MPs’ roles, votes and disclosures. Section 27 of Finland’s Data Protection Act sets out exceptions for processing personal data for journalistic purposes.')} ${link('https://www.finlex.fi/fi/lainsaadanto/2018/1050#chp_6__sec_27', 'Finlex · 1050/2018, 27 §')}</p>
        </section>
        ${section(local('Aineiston kattavuus', 'Materialets omfattning', 'Data coverage'), `<p>${e(coverage)}</p>`)}
        ${section(local('Viralliset datalähteet', 'Officiella datakällor', 'Official data sources'), sourceLinks(sources))}
        ${section(local('Valokuvat', 'Fotografier', 'Photographs'), list(Object.values(photos).map(photo =>
          link(photo.source, photo.credit) + ' · ' + link(photo.license, 'CC BY 4.0'))))}
        ${section(local('Tietojen tarkistaminen ja siteeraaminen', 'Kontrollera och hänvisa till uppgifter', 'Checking and citing data'),
          `<p>${e(citation)}</p><p>${more.join(' · ')}</p>`)}` });
  }
}

function civicPages(add, budget, elections) {
  const treasury = [{
    url: 'https://avoindata.tutkihallintoa.fi/api-details#api=valtiontalous',
    label: 'Valtiokonttori · valtion talousarvion ja toteuman avoin data'
  }];
  const years = [...budget.years].sort((a, b) => b.year - a.year);
  const latest = years[0];
  const million = value => number.format(Math.round(value / 1e6));
  const budgetRows = years.map(year => {
    const planned = budgetTotals(year, 'budget');
    const actual = budgetTotals(year, 'actual');
    return [e(year.year), million(planned.expense), million(actual.expense),
      million(planned.revenue), million(actual.revenue), `1–${year.latestMonth}/${year.year}`];
  });
  const latestBudget = decimal.format(budgetTotals(latest, 'budget').expense / 1e9);
  const budgetIntro = `Valtion talousarvion menot vuodelle ${latest.year} olivat aineiston mukaan ${latestBudget} miljardia euroa. Vertaa talousarviota ja toteumaa vuodesta ${years.at(-1).year} alkaen.`;
  add({ ...budgetPage, title: 'Suomen valtion budjetti', description: budgetIntro, sources: treasury, trackChanges: true,
    body: `<p class="lead">${e(budgetIntro)}</p>
      ${section('Talousarvio ja toteuma vuosittain',
        '<p>Talousarvio sisältää lisätalousarviot. Toteumat kattavat vain taulukossa ilmoitetut kuukaudet. Tulot esitetään ilman nettolainanottoa.</p>'
        + recordTable('Valtion talousarvion ja toteuman luvut, miljoonaa euroa',
          ['Vuosi', 'Menot, talousarvio', 'Menot, toteuma', 'Tulot, talousarvio', 'Tulot, toteuma', 'Toteuman kattavuus'], budgetRows))}
      ${section('Lähteet', sourceLinks(treasury))}
      <p>${link(app('budget'), 'Tutki budjettia hallinnonaloittain')}</p>` });

  const statistics = [{
    url: 'https://pxdata.stat.fi/PxWeb/pxweb/fi/StatFin/StatFin__evaa/',
    label: 'Tilastokeskus · eduskuntavaalien virallinen tilasto'
  }];
  const parties = [...elections.parties].sort((a, b) => b.seats - a.seats || b.votes - a.votes);
  const partyNames = {
    KOK: 'Kansallinen Kokoomus (KOK)', PS: 'Perussuomalaiset (PS)', SDP: 'Suomen Sosialidemokraattinen Puolue (SDP)',
    KESK: 'Suomen Keskusta (KESK)', VIHR: 'Vihreä liitto (VIHR)', VAS: 'Vasemmistoliitto (VAS)',
    RKP: 'Ruotsalainen kansanpuolue (RKP)', KD: 'Suomen Kristillisdemokraatit (KD)', LIIK: 'Liike Nyt (LIIK)'
  };
  const partyName = party => partyNames[party.name.fi] || party.name.fi;
  const winner = parties[0];
  const { turnout, voters, seats } = elections.summary;
  const electionIntro = `Vuoden 2023 eduskuntavaaleissa eniten paikkoja sai ${partyName(winner)}, ${number.format(winner.seats)} paikkaa. Äänestysprosentti oli ${decimal.format(turnout)} %.`;
  add({ ...electionsPage, title: 'Eduskuntavaalien 2023 tulokset', description: electionIntro, sources: statistics, trackChanges: true,
    body: `<p class="lead">${e(electionIntro)}</p>
      ${facts([['Äänestäneet', number.format(voters)], ['Paikat yhteensä', number.format(seats)]])}
      ${section('Valtakunnallinen tulos',
        recordTable('Puolueiden äänet ja paikat vuoden 2023 eduskuntavaaleissa',
          ['Puolue tai ryhmä', 'Ääniä', 'Osuus äänistä', 'Paikkoja'],
          parties.map(party => [e(partyName(party)), number.format(party.votes),
            `${decimal.format(party.share)} %`, number.format(party.seats)])))}
      ${section('Lähteet', sourceLinks(statistics))}
      <p>${link(app('elections'), 'Katso vaalipiirien tulokset ja valitut kansanedustajat')}</p>` });
}

export function recordPages(parliament, profiles, { budget, elections, previous, now = new Date(), policy }) {
  const pages = new Map();
  const tracked = new Map();
  const add = page => {
    const file = page.path.slice(1);
    pages.set(file, pageHTML(page));
    if (page.trackChanges) tracked.set(file, JSON.stringify([page.title, page.description, page.body]));
  };
  memberPages(add, parliament, profiles);
  const memberPaths = new Set([...pages.keys()].filter(file => file.startsWith('edustajat/')).map(file => '/' + file));
  const votes = billPages(add, parliament, memberPaths, policy);
  methodsPages(add, policy?.responsible_editor);
  civicPages(add, budget, elections);
  const state = searchFreshness(tracked, previous, now);
  const locations = ['', ...[...pages.keys()].sort()];
  pages.set('sitemap.xml', '<?xml version="1.0" encoding="UTF-8"?>\n'
    + '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
    + locations.map(file => {
      const lastmod = state.entries[file]?.lastmod;
      return `  <url><loc>${e(absolute(file))}</loc>${lastmod ? `<lastmod>${lastmod}</lastmod>` : ''}</url>`;
    }).join('\n') + '\n</urlset>\n');
  pages.set(freshnessFile, JSON.stringify(state));
  pages.set('data/search-votes.json', JSON.stringify(votes.map(({ voteId }) => voteId).sort()));
  return pages;
}

export async function loadRecordPages({ published = false, now } = {}) {
  const read = async name => JSON.parse(await readFile(resolve(project, 'data', name + '.json'), 'utf8'));
  const [parliament, profiles, budget, elections, previous] = await Promise.all([
    read('parliament'), read('member-profiles'),
    read('budget'), read('elections-2023'), readSearchFreshness(resolve(project, freshnessFile), { published })
  ]);
  const policy = await readPolicy();
  return recordPages(publicParliament(parliament, policy), publicProfiles(profiles, policy),
    { budget, elections, previous, now, policy });
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const pages = await loadRecordPages({ published: process.argv.includes('--published') });
  const directories = new Set([...pages.keys()].map(file => dirname(resolve(project, file))));
  await Promise.all([...directories].map(directory => mkdir(directory, { recursive: true })));
  await Promise.all([...pages].map(([file, body]) => writeFile(resolve(project, file), body)));
  console.log(`Generated ${[...pages.keys()].filter(file => file.endsWith('.html')).length} search pages and sitemap.xml`);
}
