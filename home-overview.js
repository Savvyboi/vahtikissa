import { choiceLabel, escapeHTML as e, formatDate, voteSourceUrl } from './app-utils.js';
import { electionHref } from './election-navigation.js';

export function shortParliamentTitle(value, lang) {
  const title = String(value || '').replace(/^Hallituksen esitys eduskunnalle\s+/iu, '')
    .replace(/^Regeringens proposition till riksdagen med förslag till\s+/iu, '');
  return title ? title[0].toLocaleUpperCase(lang) + title.slice(1) : '';
}

const languageIndex = { fi: 0, sv: 1, en: 2 };
const local = (lang, fi, sv, en) => [fi, sv, en][languageIndex[lang] ?? 0];
const arrow = '<span aria-hidden="true">→</span>';
const outward = '<span aria-hidden="true">↗</span>';
const text = {
  findMP: ['Etsi edustajasi', 'Hitta din ledamot', 'Find your MP'],
  browseVotes: ['Selaa äänestyksiä', 'Bläddra bland omröstningar', 'Browse votes'],
  following: ['Seuratut', 'Följer', 'Following'],
  followThemes: ['Valitse ohjelmateemoja', 'Välj programteman', 'Choose programme themes'],
  latest: ['Uusimmat äänestykset', 'Senaste omröstningarna', 'Latest votes'],
  allVotes: ['Kaikki äänestykset', 'Alla omröstningar', 'All votes'],
  noVotes: ['Ei äänestyksiä.', 'Inga omröstningar.', 'No votes.']
};
const translated = (lang, key) => local(lang, ...text[key]);
const voteHref = id => '#/votes/' + encodeURIComponent(id);

function documentSession(vote) {
  const document = vote.document?.trim();
  // Only docket identifiers for bills and legislative initiatives are grouped.
  if (!/^(?:HE|RP|LA|LM)\s+\d+\/\d{4}\b/iu.test(document || '')) return null;
  const session = vote.year && vote.sessionNumber
    ? `${vote.year}-${vote.sessionNumber}`
    : /^(\d{4}-\d+)-\d+$/u.exec(vote.id)?.[1];
  return session ? `${session}/${document.toUpperCase()}` : null;
}

export function groupHomeVotes(votes) {
  const groups = [];
  let previousKey;
  for (const vote of votes) {
    const key = documentSession(vote);
    if (key && key === previousKey) groups.at(-1).push(vote);
    else groups.push([vote]);
    previousKey = key;
  }
  return groups;
}

const finalQuestion = vote => /^(?:lakiehdotu(?:ksen|sten) hyväksyminen\s+jaa?\s*\/\s*hylkääminen\s+ei|lagförslage(?:t|n) godkänns\s+ja\s*\/\s*förkastas\s+nej)[.!]?$/iu
  .test((vote.question || vote.questionSv || '').trim());

const countLabels = {
  sessions: [['istunto','plenum','session'], ['istuntoa','plenum','sessions']],
  parties: [['puolue','parti','party'], ['puoluetta','partier','parties']],
  votes: [['äänestys','omröstning','vote'], ['äänestystä','omröstningar','votes']],
  members: [['kansanedustaja','ledamot','MP'], ['kansanedustajaa','ledamöter','MPs']],
  speeches: [['puheenvuoro','anförande','speech'], ['puheenvuoroa','anföranden','speeches']],
  legislation: [['lakiasia','riksdagsärende','legislative matter'], ['lakiasiaa','riksdagsärenden','legislative matters']],
  amendments: [['muutosehdotus','ändringsförslag','amendment'], ['muutosehdotusta','ändringsförslag','amendments']]
};

export function countLabel(key, count, lang) {
  return local(lang, ...countLabels[key][count === 1 ? 0 : 1]);
}

export function homeStats(counts, lang) {
  const stats = Object.keys(countLabels).filter(key => key !== "sessions" && key !== "parties").map(key =>
    `<div class="stat"><strong>${counts[key].toLocaleString(lang)}</strong> <span>${countLabel(key, counts[key], lang)}</span></div>`);
  return `<div class="stat-strip">${stats.join(' ')}
  </div><p class="sub">${local(lang,
    'Mukana ovat myös entiset edustajat tältä vaalikaudelta. Puhemies ei äänestä, joten merkintöjä on 199 poissaolot mukaan lukien.',
    'Tidigare ledamöter under valperioden ingår. Talmannen röstar inte, så det blir 199 poster inklusive frånvaro.',
    'MPs who left during the term are included. The Speaker does not vote, so each roll call has 199 entries including absences.')}</p>`;
}

export function homeActions(lang) {
  return `<div class="home-actions">
    <a class="home-action home-action-primary" href="#/members">${translated(lang, 'findMP')} ${arrow}</a>
    <a class="home-action" href="#/votes">${translated(lang, 'browseVotes')} ${arrow}</a>
    <a class="home-action home-action-following" href="#/following">${translated(lang, 'following')} ${arrow}</a>
  </div>`;
}

export function homeHeroArt(lang) {
  const alt = local(lang, 'Eduskuntatalon pylväikön viivapiirros',
    'Linjeteckning av riksdagshusets pelargång', 'Line drawing of the Parliament House colonnade');
  return `<svg class="home-hero-art" viewBox="0 88 760 372" width="760" height="372" role="img" aria-label="${alt}">
    <use href="assets/home-parliament-night.svg?v=colonnade-lines#colonnade"></use>
  </svg>`;
}

export function photoCredit(lang, { source, credit, license }) {
  return `<a href="${e(source)}">${e(credit)}</a> · <a href="${e(license)}" rel="license">CC BY 4.0</a> · ${local(lang, 'rajattu', 'beskuren', 'cropped')}`;
}

export function homeParliamentPhoto(lang) {
  const alt = local(lang, 'Mustavalkoinen valokuva Eduskuntatalosta ja autoista Mannerheimintiellä',
    'Svartvitt foto av riksdagshuset och bilar på Mannerheimvägen',
    'Black-and-white photo of Parliament House and cars on Mannerheimintie');
  const museum = local(lang, 'Helsingin kaupunginmuseo', 'Helsingfors stadsmuseum', 'Helsinki City Museum');
  return `<figure class="home-parliament-photo">
    <img src="assets/home-parliament-1980.jpg" width="1200" height="1165" loading="lazy" decoding="async" alt="${alt}">
    <figcaption>
      <strong>${local(lang, 'Eduskuntatalo vuonna 1980', 'Riksdagshuset 1980', 'Parliament House in 1980')}</strong>
      <span>${photoCredit(lang, {
        source: 'https://www.finna.fi/Record/hkm.00DADD32-029D-409A-A008-0841FFAB1466',
        credit: 'Volker von Bonin / ' + museum, license: 'https://creativecommons.org/licenses/by/4.0/'
      })}</span>
    </figcaption>
  </figure>`;
}

export function homeFollowing(lang) {
  return `<section class="home-following" aria-labelledby="home-following-title">
    <h2 id="home-following-title">${translated(lang, 'following')}</h2>
    <p>${local(lang, 'Seuraa edustajia ja ohjelmateemoja samassa näkymässä. Valinnat tallentuvat tähän selaimeen.',
      'Följ ledamöter och programteman i samma vy. Dina val sparas i den här webbläsaren.',
      'Follow MPs and programme themes in one place. Your choices are saved in this browser.')}</p>
    <div class="home-link-row">
      <a href="#/following">${local(lang, 'Avaa seuratut', 'Öppna följda', 'Open Following')} ${arrow}</a>
      <a href="#/votes?tag=followed">${translated(lang, 'followThemes')} ${arrow}</a>
    </div>
  </section>`;
}

function electionCard(lang) {
  return `<section class="home-election" aria-labelledby="home-election-title">
    <h2 id="home-election-title">${local(lang, 'Vaalit 2027', 'Valet 2027', '2027 election')}</h2>
    <p>${local(lang, 'Seuraa puolueiden kannatusta ja kokeile, miten se voisi näkyä eduskuntapaikoissa.',
      'Följ partiernas väljarstöd och se hur det kan påverka mandaten.',
      'Track party support and explore how it could translate into seats.')}</p>
    <div class="home-link-row">
      <a href="${electionHref('polls')}">${local(lang, 'Gallupit', 'Opinionsmätningar', 'Polls')} ${arrow}</a>
      <a href="${electionHref('simulator')}">${local(lang, 'Paikkasimulaattori', 'Mandatsimulator', 'Seat simulator')} ${arrow}</a>
    </div>
  </section>`;
}

function voteResult(vote, lang) {
  const keys = ['yes', 'no', 'abstain', 'absent'];
  const total = vote.total || keys.reduce((sum, key) => sum + (vote[key] || 0), 0);
  return `<div class="home-vote-bar" aria-hidden="true">
    ${keys.map(key => `<span data-vote-choice="${key}" style="width:${total ? (vote[key] || 0) / total * 100 : 0}%"></span>`).join('')}
  </div><dl class="home-vote-totals">${keys.map(key => `<div>
    <dt>${e(choiceLabel(key, lang))}</dt><dd>${e(vote[key] ?? '—')}</dd>
  </div>`).join('')}</dl>`;
}

export function homeVoteCards(votes, lang, visible = 3, groupRelated = true) {
  const groups = groupRelated ? groupHomeVotes(votes) : votes.map(vote => [vote]);
  if (!groups.length) return `<p class="empty">${translated(lang, 'noVotes')}</p>`;
  const locale = local(lang, 'fi-FI', 'sv-FI', 'en-GB');
  const value = (vote, key) => (lang === 'sv' ? vote[key + 'Sv'] : '') || vote[key] || '';
  const recordLanguage = (vote, key) => lang === 'sv' && vote[key + 'Sv'] ? 'sv' : 'fi';
  const cards = groups.map(group => {
    const vote = group.find(finalQuestion) || group[0];
    const others = group.filter(item => item !== vote);
    const title = shortParliamentTitle(value(vote, 'title'), lang) || value(vote, 'question');
    const question = value(vote, 'question');
    return `<article class="home-vote" data-home-vote="${e(vote.id)}">
      <p class="home-vote-meta"><time datetime="${e(vote.date)}">${e(formatDate(vote.date, locale))}</time>
        <span lang="${recordLanguage(vote, 'document')}">${e(value(vote, 'document') || vote.id)}</span></p>
      <h3><a href="${voteHref(vote.id)}"${title ? ` title="${e(title)}"` : ''}>
        <span lang="${recordLanguage(vote, value(vote, 'title') ? 'title' : 'question')}">${e(title || local(lang, 'Äänestys', 'Omröstning', 'Vote'))}</span>
        ${arrow}</a></h3>
      ${question ? `<p class="home-vote-question" lang="${recordLanguage(vote, 'question')}">${e(question)}</p>` : ''}
      ${voteResult(vote, lang)}
      ${vote.resultUrl ? `<p class="home-vote-source"><a href="${e(voteSourceUrl(vote))}" target="_blank" rel="noreferrer">Eduskunta ${outward}</a> · <a href="${e(vote.resultUrl)}" target="_blank" rel="noreferrer">JSON ${outward}</a></p>` : ''}
      ${others.length ? `<details class="home-related-votes">
        <summary>${local(lang, 'Muut tämän asian äänestykset katsauksessa', 'Övriga omröstningar om ärendet i översikten', 'Other votes on this bill in the preview')} (${others.length})</summary>
        <ul>${others.map(item => `<li><a href="${voteHref(item.id)}" lang="${recordLanguage(item, 'question')}">${e(value(item, 'question') || item.id)}</a></li>`).join('')}</ul>
      </details>` : ''}
    </article>`;
  });
  return `<div class="home-vote-grid">${cards.slice(0, visible).join('')}</div>
    ${cards.length > visible ? `<details class="home-more-votes">
      <summary>${local(lang, 'Lisää viimeaikaisia äänestyksiä', 'Fler aktuella omröstningar', 'More recent votes')}</summary>
      <div class="home-vote-grid">${cards.slice(visible).join('')}</div>
    </details>` : ''}`;
}

export function renderOverview({ lang, title, lead, story, votes, programme, sourceSummary }) {
  const latest = `<section class="home-votes" aria-labelledby="home-votes-title">
    <div class="home-section-head"><h2 id="home-votes-title">${translated(lang, 'latest')}</h2>
      <a href="#/votes">${translated(lang, 'allVotes')} ${arrow}</a></div>
    ${votes}
    <div data-home-vote-tools></div>
  </section>`;
  return `<div class="page home-page">
    <header class="hero home-hero"><div><h1>${e(title)}</h1><p class="lead">${e(lead)}</p>
      ${homeActions(lang)}</div>${homeHeroArt(lang)}</header>
    <div class="home-editorial-grid">${story}${latest}</div>
    <div class="home-tools">${homeFollowing(lang)}${electionCard(lang)}</div>
    <div data-home-stories></div>
    <div class="home-programmes">${programme}</div>
    ${homeParliamentPhoto(lang)}
    <section class="home-data" data-home-data aria-labelledby="home-data-title">
      <h2 id="home-data-title">${local(lang, 'Aineisto ja kattavuus', 'Material och täckning', 'Data and coverage')}</h2>
      ${sourceSummary}
    </section>
  </div>`;
}
