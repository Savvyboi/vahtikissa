const localized = (lang, fi, sv, en) => lang === 'sv' ? sv : lang === 'en' ? en : fi;

export const ccBy = 'https://creativecommons.org/licenses/by/4.0/';
export const credits = {
  parliament: { name: 'Eduskunta', source: 'https://api.eduskunta.fi/', terms: 'https://www.eduskunta.fi/fi/tietoa-sivustosta/kayttoehdot-ja-kayttosaannot' },
  register: { name: 'Valtiontalouden tarkastusvirasto · Avoimuusrekisteri', source: 'https://public.api.avoimuusrekisteri.fi/', license: ccBy },
  ministry: { name: 'Valtioneuvoston kanslia · Hankeikkuna', source: 'https://api.hankeikkuna.fi/', license: ccBy },
  treasury: { name: 'Valtiokonttori', source: 'https://avoindata.tutkihallintoa.fi/api-details#api=valtiontalous', license: ccBy },
  statistics: { name: 'Tilastokeskus', source: 'https://pxdata.stat.fi/', license: ccBy },
  finance: { name: 'Valtiontalouden tarkastusvirasto', source: 'https://www.vaalirahoitusvalvonta.fi/' },
  european: { name: 'European Parliament', source: 'https://data.europarl.europa.eu/', terms: 'https://www.europarl.europa.eu/legal-notice/en/' },
  advertising: { name: 'European Commission', source: 'https://political-advertising.ec.europa.eu/' },
  programmes: { name: 'Yhteiskuntatieteellinen tietoarkisto · Pohtiva', source: 'https://www.fsd.tuni.fi/pohtiva/' },
  questionnaire: { name: 'Yle · Eduskuntavaalit 2023', source: 'https://old-vaalikone.yle.fi/vaalikone/eduskuntavaalit2023' }
};

// Keep the existing array shapes and content-addressed payloads. The catalogue
// also covers downloads where adding fields would invalidate the source hash.
export function sourceIds(path) {
  if (path.startsWith('data/eu/')) return ['european'];
  if (path === 'data/political-ads.json') return ['advertising'];
  if (path === 'data/programmes.json') return ['programmes'];
  if (path === 'data/promise-answers.json') return ['questionnaire', 'statistics', 'parliament'];
  if (path === 'data/promise-evidence.json') return ['parliament', 'programmes', 'treasury'];
  if (path === 'data/budget.json') return ['treasury'];
  if (path.startsWith('data/election')) return ['statistics'];
  if (path === 'data/lawmaking/pre_parliament.json') return ['ministry'];
  if (path.startsWith('data/lawmaking/')) return ['parliament', 'register', 'ministry'];
  if (path.startsWith('data/finance/') || path === 'data/campaign-finance.json') return ['finance', 'parliament', 'register'];
  if (/^data\/(networks|diffs)\//u.test(path) || path === 'data/influence.json') return ['parliament', 'register'];
  if (path === 'data/ai-insights.json') return ['parliament', 'programmes'];
  return ['parliament'];
}

export function attribution(path) {
  return { modified_by: 'Vahtikissa', sources: sourceIds(path).map(id => credits[id]) };
}

export const photos = {
  'assets/home-parliament-1980.jpg': {
    credit: 'Volker von Bonin / Helsingin kaupunginmuseo', license: ccBy,
    source: 'https://www.finna.fi/Record/hkm.00DADD32-029D-409A-A008-0841FFAB1466'
  },
  'assets/home-rental-housing.webp': {
    credit: 'Tuula Sipilä / Helsingin kaupunginmuseo', license: ccBy,
    source: 'https://finna.fi/Record/hkm.67f38be5-bb3c-45d4-8b6b-6aafa743cfc6'
  }
};

export function catalogue(files) {
  const datasets = {};
  const images = {};
  for (const path of files) {
    if (path.endsWith('.json') && path !== 'data/attribution.json') datasets[path] = sourceIds(path);
    if (/\.(png|svg|ico|webp|jpg)$/u.test(path)) {
      images[path] = photos[path] || { credit: 'Vahtikissa', source: 'https://github.com/Savvyboi/vahtikissa', terms: '/LICENSE' };
    }
  }
  return { modified_by: 'Vahtikissa', sources: credits, datasets, images };
}

export function sourceCredits(lang, ids) {
  const modified = localized(lang, 'Vahtikissa on koonnut ja muokannut aineistoa.', 'Vaktkatt har sammanställt och bearbetat materialet.', 'Vahtikissa compiled and adapted the data.');
  const sources = ids.map(id => {
    const { name, source, terms, license } = credits[id];
    const rights = license ? `<a href="${license}" rel="license">CC BY 4.0</a>`
      : terms ? `<a href="${terms}">${localized(lang, 'Käyttöehdot', 'Villkor', 'Terms')}</a>` : '';
    return `<a href="${source}">${name}</a>${rights ? ' · ' + rights : ''}`;
  });
  return `<p class="source-credits">${sources.join(' · ')}. ${modified}</p>`;
}
