import { escapeHTML } from './app-utils.js';

const tools = [
  ['vote-match', ['Äänestysvertailu', 'Omröstningsjämförelse', 'Vote matching'],
    ['Äänestä samoista kysymyksistä kuin edustajat ja vertaile vastauksia.', 'Rösta om samma frågor som ledamöterna och jämför svaren.', 'Answer real parliamentary votes and compare your choices.']],
  ['reports', ['Seurantaraportit', 'Bevakningsrapporter', 'Monitoring reports'],
    ['Koosta raportti valitsemastasi aiheesta tai ajanjaksosta.', 'Skapa en rapport för ett ämne eller en period.', 'Build a report for your topic or date range.']],
  ['downloads', ['Aineistoluettelo', 'Datakatalog', 'Data catalogue'],
    ['Lataa aineistoja ja tarkista sarakkeet ja yhdistämisavaimet.', 'Ladda ned data och se kolumnbeskrivningar och kopplingsnycklar.', 'Download datasets with column definitions and join keys.']],
  ['promise-indices', ['Lupaukset ja äänestykset', 'Löften och omröstningar', 'Promises and votes'],
    ['Tutki vaalikonevastausten, äänestysten ja hallitusohjelman yhteyksiä.', 'Undersök sambanden mellan svar i valkompassen, omröstningar och regeringsprogrammet.', 'Explore election questionnaire answers, voting records and the government programme.']],
  ['budget-game', ['Budjettipeli', 'Budgetspelet', 'Budget game'],
    ['Kokeile menoleikkauksia ja katso, miten valtion budjetin tasapaino muuttuu.', 'Prova utgiftsminskningar och se hur budgetbalansen ändras.', 'Try spending cuts and see how they change the state budget balance.']]
];

export function mountCivicTool(root, { page, lang }) {
  const index = lang === 'sv' ? 1 : lang === 'en' ? 2 : 0;
  const title = page ? ['Työkalua ei löydy', 'Verktyget hittades inte', 'Tool not found'][index]
    : ['Työkalut', 'Verktyg', 'Tools'][index];
  root.innerHTML = `<div class="page civic-tools"><div class="page-head"><h1>${title}</h1></div>
    <div class="cards civic-tools-grid">${tools.map(([key, name, description]) => `<a class="card" href="#/tools/${key}">
      <h2>${escapeHTML(name[index])}</h2><p>${escapeHTML(description[index])}</p></a>`).join('')}</div></div>`;
}
