import { escapeHTML } from './app-utils.js';

const labels = {
  fi: { title: 'Vaalit 2027', polls: 'Seuraa puoluekannatusta', simulator: 'Kokeile paikkasimulaattoria' },
  sv: { title: 'Valet 2027', polls: 'Följ partiernas väljarstöd', simulator: 'Testa mandatsimulatorn' },
  en: { title: '2027 election', polls: 'Track party support', simulator: 'Try the seat simulator' }
};

const navigation = {
  fi: ['Eduskuntavaalit', 'Kartta', 'Gallupit', 'Vaalipiiri', 'Mainonta', 'Tulokset 2023'],
  sv: ['Riksdagsval', 'Karta', 'Mätningar', 'Valkrets', 'Reklam', 'Valet 2023'],
  en: ['Parliamentary elections', 'Map', 'Polls', 'Constituency', 'Ads', '2023 results']
};
const views = ['simulator', 'polls', 'district', 'ads', '2023'];
let lastScenario;

export function rememberElectionScenario(map, district) {
  lastScenario = { simulator: map, district };
}

export function election2027Page(route) {
  return route.page === 'elections' && ['polls', 'simulator', 'ads'].includes(route.id) ? route.id : null;
}

export function electionHref(page, params) {
  const path = page === '2023' ? '#/elections' : `#/elections/${page === 'district' ? 'simulator' : page}`;
  const query = page === 'district' && !params ? 'view=district' : params?.toString();
  return query ? `${path}?${query}` : path;
}

export function election2027Nav(lang, page) {
  const [label, ...tabs] = navigation[lang] || navigation.fi;
  const links = views.map((tab, index) =>
    `<a data-e27-nav="${tab}" href="${escapeHTML(lastScenario?.[tab] || electionHref(tab))}"${tab === page ? ' aria-current="page"' : ''}>${escapeHTML(tabs[index])}</a>`
  );
  return `<nav class="e27-nav" aria-label="${escapeHTML(label)}">${links.join('')}</nav>`;
}

export function election2027Entry(lang) {
  const { title, polls, simulator } = labels[lang] || labels.fi;
  return `<aside class="programme-entry election-2027-entry" aria-labelledby="election-2027-entry-title"><h2 id="election-2027-entry-title">${escapeHTML(title)}</h2><p><a href="${electionHref('polls')}">${escapeHTML(polls)} →</a> <a href="${electionHref('simulator')}">${escapeHTML(simulator)} →</a></p></aside>`;
}
