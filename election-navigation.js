import { escapeHTML } from './app-utils.js';

const labels = {
  fi: { title: 'Vaalit 2027', polls: 'Seuraa puoluekannatusta', simulator: 'Kokeile paikkasimulaattoria' },
  sv: { title: 'Valet 2027', polls: 'Följ partiernas väljarstöd', simulator: 'Testa mandatsimulatorn' },
  en: { title: '2027 election', polls: 'Track party support', simulator: 'Try the seat simulator' }
};

const navigation = {
  fi: ['Eduskuntavaalit', 'Puoluekannatus', 'Vaalisimulaattori', 'Vuoden 2023 tulokset'],
  sv: ['Riksdagsval', 'Partistöd', 'Valsimulator', 'Valresultatet 2023'],
  en: ['Parliamentary elections', 'Opinion polls', 'Election simulator', '2023 election results']
};
const shortNavigation = {
  fi: ['Gallupit', 'Simulaattori', 'Tulokset 2023'],
  sv: ['Mätningar', 'Simulator', 'Valet 2023'],
  en: ['Polls', 'Simulator', '2023 results']
};

export function election2027Page(route) {
  return route.page === 'elections' && ['polls', 'simulator'].includes(route.id) ? route.id : null;
}

export function electionHref(page, params) {
  const path = page === '2023' ? '#/elections' : `#/elections/${page}`;
  const query = params?.toString();
  return query ? `${path}?${query}` : path;
}

export function election2027Nav(lang, page) {
  const [label, ...tabs] = navigation[lang] || navigation.fi;
  const shortTabs = shortNavigation[lang] || shortNavigation.fi;
  const links = ['polls', 'simulator', '2023'].map((tab, index) =>
    `<a href="${electionHref(tab)}"${tab === page ? ' aria-current="page"' : ''}><span class="e27-nav-full">${escapeHTML(tabs[index])}</span><span class="e27-nav-short" hidden>${escapeHTML(shortTabs[index])}</span></a>`
  );
  return `<nav class="e27-nav" aria-label="${escapeHTML(label)}">${links.join('')}</nav>`;
}

export function election2027Entry(lang) {
  const { title, polls, simulator } = labels[lang] || labels.fi;
  return `<aside class="programme-entry election-2027-entry" aria-labelledby="election-2027-entry-title"><h2 id="election-2027-entry-title">${escapeHTML(title)}</h2><p><a href="${electionHref('polls')}">${escapeHTML(polls)} →</a> <a href="${electionHref('simulator')}">${escapeHTML(simulator)} →</a></p></aside>`;
}
