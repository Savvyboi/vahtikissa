import { escapeHTML } from './app-utils.js';

const same = value => [value, value, value];
const option = (id, label = same(id)) => ({ id, label });
const pick = (labels, index) => labels[index] ?? labels[0];
function face(memberId, lang) {
  const credit = ['Kuva: Eduskunta', 'Foto: Riksdagen', 'Photo: Parliament of Finland'][lang];
  return `<figure class="triathlon-person">
    <img class="triathlon-portrait" src="assets/members/${memberId}.webp" width="160" height="235" alt="" draggable="false" data-quiz-tile>
    <figcaption class="triathlon-credit">${credit}</figcaption>
  </figure>`;
}

export const stages = [
  { id: 'party', label: ['Puolueet', 'Partierna', 'Match the party'] },
  { id: 'civics', label: ['Eduskuntatieto', 'Riksdagskunskap', 'Civics'] },
  { id: 'speech', label: ['Kuka puhui?', 'Vem talade?', 'Guess the speaker'] },
];
export const questionsPerEvent = 4;

const parties = {
  KOK: ['Kansallinen Kokoomus', 'Samlingspartiet', 'National Coalition Party'],
  PS: ['Perussuomalaiset', 'Sannfinländarna', 'Finns Party'],
  SDP: ['Suomen Sosialidemokraattinen Puolue', 'Finlands Socialdemokratiska Parti', 'Social Democratic Party'],
  KESK: ['Suomen Keskusta', 'Centern i Finland', 'Centre Party'],
  VIHR: ['Vihreä liitto', 'Gröna förbundet', 'Green League'],
  VAS: ['Vasemmistoliitto', 'Vänsterförbundet', 'Left Alliance'],
  RKP: ['Suomen ruotsalainen kansanpuolue', 'Svenska folkpartiet i Finland', 'Swedish People’s Party of Finland'],
  KD: ['Suomen Kristillisdemokraatit', 'Kristdemokraterna i Finland', 'Christian Democrats'],
};

// 2023 candidate party and constituency, checked against data/elections-2023.json.
const partyRecords = [
  { id: '947', name: 'Petteri Orpo', party: 'KOK', district: '13t8' },
  { id: '1392', name: 'Riikka Purra', party: 'PS', district: '13t7' },
  { id: '1147', name: 'Antti Lindtman', party: 'SDP', district: '13t7' },
  { id: '1157', name: 'Annika Saarikko', party: 'KESK', district: '13t8' },
  { id: '1411', name: 'Sofia Virta', party: 'VIHR', district: '13t8' },
  { id: '1310', name: 'Li Andersson', party: 'VAS', district: '13t8' },
  { id: '1306', name: 'Anders Adlercreutz', party: 'RKP', district: '13t7' },
  { id: '778', name: 'Sari Essayah', party: 'KD', district: '13td' },
];

const englishConstitution = 'https://www.finlex.fi/api/media/statute-foreign-language-translation/688686/mainPdf/main.pdf?timestamp=1999-06-10T21%3A00%3A00.000Z';
const constitutionPages = { 3: 1, 24: 5, 61: 12 };
const constitution = (section, chapter, lang) => ({
  href: lang === 2 ? `${englishConstitution}#page=${constitutionPages[section]}`
    : `https://www.finlex.fi/${['fi/lainsaadanto', 'sv/lagstiftning'][lang]}/1999/731?language=${['fin', 'swe'][lang]}#chp_${chapter}__sec_${section}`,
  label: [`Suomen perustuslaki · ${section} §`, `Finlands grundlag · ${section} §`, `Constitution of Finland · Section ${section}`],
});

const civics = [
  {
    id: 'mp-count', section: 24, chapter: 3, correct: '200', options: ['150', '175', '200', '250'].map(value => option(value)),
    prompt: ['Kuinka monta kansanedustajaa Suomen eduskunnassa on?', 'Hur många ledamöter har Finlands riksdag?', 'How many MPs are in Finland’s Parliament?'],
    explanation: ['Perustuslain mukaan eduskunta on yksikamarinen, ja siinä on 200 kansanedustajaa.', 'Enligt grundlagen har riksdagen en kammare med 200 ledamöter.', 'The Constitution provides for one chamber with 200 MPs.'],
  },
  {
    id: 'election-cycle', section: 24, chapter: 3, correct: '4',
    options: ['2', '3', '4', '5'].map(years => option(years, [`${years} vuotta`, `${years} år`, `${years} years`])),
    prompt: ['Kuinka usein varsinaiset eduskuntavaalit pidetään?', 'Hur ofta hålls ordinarie riksdagsval?', 'How often are regular parliamentary elections held?'],
    explanation: ['Kansanedustajat valitaan neljäksi vuodeksi kerrallaan.', 'Riksdagsledamöterna väljs för fyra år åt gången.', 'MPs are elected for a term of four years.'],
  },
  {
    id: 'legislative-power', section: 3, chapter: 1, correct: 'parliament',
    options: [
      option('government', ['Valtioneuvosto', 'Statsrådet', 'The Government']),
      option('president', ['Tasavallan presidentti', 'Republikens president', 'The President']),
      option('parliament', ['Eduskunta', 'Riksdagen', 'Parliament']),
      option('court', ['Korkein oikeus', 'Högsta domstolen', 'The Supreme Court']),
    ],
    prompt: ['Kuka käyttää lainsäädäntövaltaa Suomessa?', 'Vem utövar den lagstiftande makten i Finland?', 'Who exercises legislative power in Finland?'],
    explanation: ['Eduskunta käyttää lainsäädäntövaltaa ja päättää myös valtion talousarviosta.', 'Riksdagen utövar den lagstiftande makten och beslutar också om statsbudgeten.', 'Parliament exercises legislative power and also decides on the state budget.'],
  },
  {
    id: 'prime-minister', section: 61, chapter: 5, correct: 'parliament',
    options: [
      option('parliament', ['Eduskunta', 'Riksdagen', 'Parliament']),
      option('president', ['Tasavallan presidentti', 'Republikens president', 'The President']),
      option('cabinet', ['Muut ministerit', 'De övriga ministrarna', 'The other ministers']),
      option('voters', ['Äänestäjät suoralla vaalilla', 'Väljarna genom direkt val', 'Voters in a direct election']),
    ],
    prompt: ['Kuka valitsee Suomen pääministerin?', 'Vem väljer Finlands statsminister?', 'Who elects Finland’s prime minister?'],
    explanation: ['Eduskunta valitsee pääministerin, jonka tasavallan presidentti nimittää tehtävään.', 'Riksdagen väljer statsministern, som republikens president sedan utnämner.', 'Parliament elects the prime minister, whom the president then appoints.'],
  },
];

// Verbatim contiguous excerpts from the Parliament transcript snapshot. Each set of names
// comes from the same discussion in data/parliament.json.
const speechRecords = [
  {
    id: 'PUH 104/2026/5/1/3', date: '2026-10-23', speaker: 'Heikki Autto', lang: 'fi',
    options: ['Atte Kaleva', 'Ville Kaunisto', 'Ben Zyskowicz', 'Heikki Autto'],
    topic: ['Etyjin työ', 'OSSE:s arbete', 'The work of the OSCE'],
    excerpt: 'On hyvä, että eduskunta vuosittain käsittelee myös Etyjin toimintaa tässä kertomusmuodossa.',
  },
  {
    id: 'PUH 103/2026/5/1/18', date: '2026-10-22', speaker: 'Henrik Wickström', lang: 'fi',
    options: ['Henrik Wickström', 'Aki Lindén', 'Lauri Lyly', 'Johanna Ojala-Niemelä'],
    topic: ['Terveydenhuollon toimivuus', 'Hälso- och sjukvårdens funktion', 'How health care works'],
    excerpt: 'On tärkeätä miettiä myöskin sitä, mitä erikoissairaanhoidon palveluita voitaisiin ehkä tuoda lähemmäksi perusterveydenhuoltoa ja sitä kautta vahvistaa perusterveydenhuoltoa.',
  },
  {
    id: 'PUH 103/2026/3/1/7', date: '2026-10-22', speaker: 'Jaana Strandman', lang: 'fi',
    options: ['Ari Koponen', 'Mikko Lundén', 'Jaana Strandman', 'Jorma Piisinen'],
    topic: ['Pääsykiellot kauppoihin', 'Tillträdesförbud i butiker', 'Banning people from entering shops'],
    excerpt: 'Kauppojen työntekijöillä ja asiakkailla on oikeus turvalliseen arkeen. Kenenkään ei pidä joutua pelkäämään työvuoroon tullessaan, eikä asiakkaan tarvitse sietää uhkailua, häirintää tai väkivaltaa ostosreissullaan.',
  },
  {
    id: 'PUH 102/2026/5/1/46', date: '2026-10-21', speaker: 'Marko Asell', lang: 'fi',
    options: ['Marko Asell', 'Merja Rasinkangas', 'Vesa Kallio', 'Juha Hänninen'],
    topic: ['Nuorten tulevaisuususko', 'Ungas framtidstro', 'Young people’s outlook on the future'],
    excerpt: 'Nuorten tulevaisuususko on heikentynyt huolestuttavasti. Vuonna 2021 vielä 80 prosenttia nuorista suhtautui optimistisesti omaan tulevaisuuteensa, vuonna 2025 enää 61 prosenttia.',
  },
  {
    id: 'PUH 103/2026/4/1/8', date: '2026-10-22', speaker: 'Mikko Lundén', lang: 'fi',
    options: ['Lauri Lyly', 'Mikko Lundén', 'Matias Marttinen', 'Timo Suhonen'],
    topic: ['Henkilöstön osallistuminen yrityksissä', 'Personalens inflytande i företag', 'Employee participation in companies'],
    excerpt: 'Erityisesti silloin, kun yrityksessä tehdään suurempia linjauksia, on tärkeää, että myös henkilöstön ääni kuuluu päätöksenteossa.',
  },
  {
    id: 'PUH 101/2026/10/1/4', date: '2026-10-20', speaker: 'Juha Hänninen', lang: 'fi',
    options: ['Aleksi Jäntti', 'Johannes Koskinen', 'Pia Viitanen', 'Juha Hänninen'],
    topic: ['Avoimuusrekisterin valvonta', 'Tillsynen över öppenhetsregistret', 'Oversight of the Transparency Register'],
    excerpt: 'Tämä on myös tärkeä osa demokratiaa, että meitä voi käydä tapaamassa ja kertomassa, mikä meille ja meidän alueelle on tärkeää.',
  },
];

function shuffled(values) {
  const result = [...values];
  for (let index = result.length - 1; index > 0; index--) {
    const swap = Math.floor(Math.random() * (index + 1));
    [result[index], result[swap]] = [result[swap], result[index]];
  }
  return result;
}

function partyQuestion({ id, name, party, district }, choices, lang) {
  const [fi, sv, en] = parties[party];
  return {
    id, stage: 'party', correct: party, placement: true, context: face(id, lang),
    prompt: [
      `Minkä puolueen listalta ${name} valittiin eduskuntaan vuonna 2023?`,
      `För vilket parti valdes ${name} in i riksdagen 2023?`,
      `Which party did ${name} represent when elected to Parliament in 2023?`,
    ],
    options: choices.map(code => option(code, parties[code])),
    explanation: [
      `${name} valittiin vuoden 2023 eduskuntavaaleissa. Puolue oli ${fi}.`,
      `${name} valdes in i riksdagen 2023 för ${sv}.`,
      `${name} was elected to Parliament in 2023 for the ${en}.`,
    ],
    sources: [
      {
        href: `https://pxdata.stat.fi/PxWeb/pxweb/${['fi', 'sv', 'en'][lang]}/StatFin/StatFin__evaa/${district}.px/`,
        label: ['Tilastokeskus · Vaalipiirin ehdokkaat ja valintatieto', 'Statistikcentralen · Valkretsens kandidater och valresultat', 'Statistics Finland · Constituency candidates and election status'],
      },
      {
        href: `#/members/${id}`,
        label: ['Kansanedustajan sivu', 'Ledamotens sida', 'MP profile'],
      },
    ],
  };
}

function speechQuestion(record, choices, lang) {
  const { id, speaker, excerpt, topic } = record;
  const date = new Intl.DateTimeFormat(['fi-FI', 'sv-FI', 'en-GB'][lang], { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(record.date));
  const [session, year, item] = id.slice(4).split('/');
  const minutes = `PTK ${session}/${year}/${item} vp`;
  return {
    id, stage: 'speech', correct: speaker,
    prompt: ['Kuka piti tämän puheenvuoron?', 'Vem höll det här anförandet?', 'Which MP gave this speech?'],
    options: choices.map(name => option(name)),
    context: `<div class="triathlon-excerpt"><p>${escapeHTML(pick(topic, lang))}</p><blockquote lang="${record.lang}"><p>${escapeHTML(excerpt)}</p></blockquote></div>`,
    explanation: [
      `${speaker} piti puheenvuoron eduskunnan täysistunnossa ${date}. Muutkin vaihtoehdoissa nimetyt edustajat puhuivat samassa keskustelussa.`,
      `${speaker} höll anförandet i riksdagens plenum ${date}. De andra ledamöterna bland alternativen talade också i samma debatt.`,
      `${speaker} gave this speech in Parliament’s plenary session on ${date}. The other MPs in the options also spoke in the same debate.`,
    ],
    sources: [
      {
        href: `#/speeches/${encodeURIComponent(id)}`,
        label: ['Lue koko puheenvuoro', 'Läs hela anförandet', 'Read the full speech'],
      },
      {
        href: `https://www.eduskunta.fi/taysistunnot-ja-tapahtumat/poytakirja-asiakohdat/${encodeURIComponent(minutes)}`,
        label: [`Eduskunnan pöytäkirja · ${minutes}`, `Riksdagens protokoll · ${minutes}`, `Parliamentary minutes · ${minutes}`],
      },
    ],
  };
}

export function triathlonQuestions(draft, lang) {
  const index = { fi: 0, sv: 1, en: 2 }[lang] ?? 0;
  if (draft.partyRecords?.length !== questionsPerEvent) {
    draft.partyRecords = shuffled(partyRecords).slice(0, questionsPerEvent).map(record => ({
      record,
      choices: shuffled([record.party, ...shuffled(Object.keys(parties).filter(code => code !== record.party)).slice(0, 3)]),
    }));
  }
  if (draft.civics?.length !== questionsPerEvent) {
    draft.civics = civics.map(question => ({ ...question, stage: 'civics', options: shuffled(question.options) }));
  }
  if (draft.speeches?.length !== questionsPerEvent) {
    draft.speeches = shuffled(speechRecords).slice(0, questionsPerEvent).map(record => ({
      record, choices: shuffled(record.options),
    }));
  }
  return [
    ...draft.partyRecords.map(({ record, choices }) => partyQuestion(record, choices, index)),
    ...draft.civics.map(question => ({ ...question, source: constitution(question.section, question.chapter, index) })),
    ...draft.speeches.map(({ record, choices }) => speechQuestion(record, choices, index)),
  ];
}
