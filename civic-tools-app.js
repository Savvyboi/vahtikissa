import { escapeHTML } from './app-utils.js';

const tools = [
  ['vote-match', ['Äänestysvertailu', 'Omröstningsjämförelse', 'Vote matching'],
    ['Äänestä samoista kysymyksistä kuin edustajat ja vertaile vastauksia.', 'Rösta om samma frågor som ledamöterna och jämför svaren.', 'Answer real parliamentary votes and compare your choices.']],
  ['reports', ['Seurantaraportit', 'Bevakningsrapporter', 'Monitoring reports'],
    ['Koosta raportti valitsemastasi aiheesta tai ajanjaksosta.', 'Skapa en rapport för ett ämne eller en period.', 'Build a report for your topic or date range.']],
  ['downloads', ['Aineistoluettelo', 'Datakatalog', 'Data catalogue'],
    ['Lataa aineistoja ja tarkista sarakkeet ja yhdistämisavaimet.', 'Ladda ned data och se kolumnbeskrivningar och kopplingsnycklar.', 'Download datasets with column definitions and join keys.']],
  ['promise-index', ['Lupausindeksi', 'Löftesindex', 'Promise index'],
    ['Tutki vaalikonevastausten, äänestysten ja hallitusohjelman yhteyksiä.', 'Undersök sambanden mellan svar i valkompassen, omröstningar och regeringsprogrammet.', 'Explore election questionnaire answers, voting records and the government programme.']],
  ['/budget/joulurahat', ['Eduskunnan joulurahat', 'Riksdagens julklappspengar', 'Parliament’s Christmas allocations'],
    ['Tutki eduskunnan talousarvioon lisäämiä määrärahoja.', 'Utforska anslag som riksdagen lagt till i budgeten.', 'Explore appropriations Parliament added to the budget.']],
  ['/elections/simulator', ['Paikkalaskuri', 'Mandatkalkylator', 'Seat calculator'],
    ['Muuta puolueiden kannatusta ja katso, miten paikat jakautuvat.', 'Ändra partistödet och se hur mandaten fördelas.', 'Adjust party support to see how seats are allocated.']],
  ['/relationships?feature=transparency', ['Laaja verkostokartta', 'Utvidgad nätverkskarta', 'Extended network map'],
    ['Tarkastele organisaatioiden ja eduskunnan välisiä yhteyksiä.', 'Utforska kontakterna mellan organisationer och riksdagen.', 'Explore links between organizations and Parliament.']],
  ['budget-game', ['Budjettikokeilu', 'Budgetlaboratorium', 'Budget sandbox'],
    ['Muuta valtion tuloja ja menoja vapaasti ja tutki, miten budjetti muuttuu.', 'Ändra statens inkomster och utgifter fritt och se hur budgeten påverkas.', 'Explore Finland’s state budget by changing revenue and spending.']]
];

export function mountCivicTool(root, { page, lang }) {
  const index = lang === 'sv' ? 1 : lang === 'en' ? 2 : 0;
  const title = page ? ['Työkalua ei löydy', 'Verktyget hittades inte', 'Tool not found'][index]
    : ['Työkalut', 'Verktyg', 'Tools'][index];
  root.innerHTML = `<div class="page civic-tools"><div class="page-head"><h1>${title}</h1></div>
    <div class="cards civic-tools-grid">${tools.map(([key, name, description]) => `<a class="card" href="#${key.startsWith('/') ? key : '/tools/' + key}">
      <h2>${escapeHTML(name[index])}</h2><p>${escapeHTML(description[index])}</p></a>`).join('')}</div></div>`;
}
