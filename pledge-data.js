import { partyCode } from './civic-ui.js';

const tr = (fi, sv, en) => ({ fi, sv, en });
const archive = path => 'https://www.fsd.tuni.fi/pohtiva/ohjelmalistat/' + path;
const access = {
  topic: 'health', document: 'HE 134/2024 vp', introduced: '2024-09-23',
  voteId: '2024-133-28', expected: 'no',
  title: tr('Kiireettömään hoitoon seitsemässä päivässä', 'Icke-brådskande vård inom sju dagar', 'Non-urgent primary care within seven days'),
  reason: tr('Jaa pidensi 23 vuotta täyttäneiden kiireettömän perushoidon enimmäisodotuksen kolmeen kuukauteen.',
    'Ja förlängde den maximala väntetiden i icke-brådskande primärvård till tre månader för personer som fyllt 23 år.',
    'Yes extended the maximum wait for non-urgent primary care to three months for people aged 23 and over.')
};

// This is a small curated crosswalk, deliberately independent of the Yle candidate answers.
// "introduced" is the first parliamentary date in the local legislative record.
export const pledges = [
  { party: 'kok', topic: 'economy', original: 'kok', quote: 'Lisäämme sopimisen vapautta kaikilla työpaikoilla.',
    document: 'HE 85/2024 vp', introduced: '2024-09-05', voteId: '2024-135-13', expected: 'yes', effective: '2025-01-01', status: 'kept' },
  { party: 'ps', topic: 'economy', original: 'ps', quote: 'polttoaineveron laskua porrasteisesti kohti EU:n minimitasoa.',
    document: 'HE 36/2023 vp', introduced: '2023-10-09', voteId: '2023-71-30', expected: 'yes', effective: '2024-01-01', status: 'partial',
    followUp: { document: 'HE 132/2025 vp', introduced: '2025-10-02', voteId: '2025-112-10', expected: 'yes', effective: '2026-01-01' },
    budget: ['110807', 2024] },
  { party: 'r', topic: 'health', original: 'rkp', quote: 'Kokonaisuuteen tulee sisältyä muun muassa terapiatakuu',
    document: 'HE 131/2024 vp', introduced: '2024-09-23', effective: '2025-05-01', status: 'kept' },
  { party: 'kd', topic: 'economy', original: 'kd', quote: 'Verotuksessa tulee ottaa käyttöön lapsivähennys.',
    document: 'HE 108/2024 vp', introduced: '2024-09-23', effective: '2025-01-01', status: 'kept' },
  { ...access, party: 'r', url: archive('SFP/1481'), quote: 'että perusterveydenhuollon seitsemän päivän hoitotakuu ja erikoissairaanhoidon kuuden kuukauden hoitotakuu toimii käytännössä',
    status: 'broken' },
  { party: 'kd', topic: 'economy', url: archive('KD/1471'), quote: 'Kristillisdemokraatit ehdottavat lapsilisän sitomista indeksiin',
    title: tr('Lapsilisän sitominen indeksiin', 'Indexbind barnbidraget', 'Link child benefit to an index'),
    reason: tr('Kelan mukaan lapsilisää ei ollut sidottu indeksiin kesäkuussa 2026. Vaalikausi oli vielä kesken.',
      'Enligt FPA var barnbidraget inte indexbundet i juni 2026. Valperioden pågick fortfarande.',
      'Kela reported in June 2026 that child benefit was still unindexed. The parliamentary term was still underway.'),
    status: 'stalled', milestone: { date: '2026-06-09', name: 'Kela',
      url: 'https://www.kela.fi/ajankohtaista/lapsilisat-ovat-jaaneet-jalkeen-hintojen-noususta-ostovoimasta-kadonnut-noin-kolmannes' } },
  { party: 'kok', topic: 'economy', url: archive('KOK/1473'), quote: 'Uudistamme muun muassa alkoholipolitiikan, raideliikenteen kilpailun, rahapelijärjestelmän ja julkiset hankinnat',
    title: tr('Rahapelijärjestelmän uudistus', 'Reform av penningspelssystemet', 'Reform the gambling system'),
    reason: tr('Eduskunta hyväksyi uudistuksen. Lupahaku alkoi maaliskuussa 2026, ja luvat tulevat voimaan aikaisintaan heinäkuussa 2027.',
      'Riksdagen antog reformen. Ansökan om tillstånd öppnade i mars 2026. Tillstånden träder i kraft tidigast i juli 2027.',
      'Parliament approved the reform. Licence applications opened in March 2026. Licences take effect in July 2027 at the earliest.'),
    document: 'HE 16/2025 vp', introduced: '2025-03-20', voteId: '2025-130-9', expected: 'yes',
    status: 'progress', milestone: { date: '2026-03-01', name: 'Poliisihallitus', url: 'https://poliisi.fi/fi/rahapelitoiminta' } },
  { ...access, party: 'sd', url: archive('SDP/1474'), quote: 'Seitsemän päivän hoitotakuulla turvataan kansalaisille nykyistä nopeampi hoitoon pääsy perusterveydenhuollon kiireettömissä tilanteissa.' },
  { party: 'vas', topic: 'education', url: archive('VAS/1472'), quote: 'Opiskelijat säilytetään yleisen asumistuen piirissä',
    title: tr('Opiskelijat yleisen asumistuen piirissä', 'Behåll allmänt bostadsbidrag för studerande', 'Keep students in the general housing allowance scheme'),
    reason: tr('Jaa siirsi useimmat opiskelijat opintotuen asumislisään.', 'Ja flyttade de flesta studerande till studiestödets bostadstillägg.', 'Yes switched most students to the student housing supplement.'),
    document: 'HE 160/2024 vp', introduced: '2024-10-10', voteId: '2024-133-40', expected: 'no', budget: ['297055', 2025] },
  { party: 'vihr', topic: 'migration', url: archive('VIHR/1485'), quote: 'helpotetaan perheenyhdistämistä',
    title: tr('Helpompi perheenyhdistäminen', 'Underlätta familjeåterförening', 'Make family reunification easier'),
    reason: tr('Jaa tiukensi perheenyhdistämisen ehtoja muun muassa asumisaikavaatimuksella.', 'Ja skärpte villkoren för familjeåterförening med bland annat ett krav på bosättningstid.', 'Yes tightened family reunification rules, including a residence period requirement.'),
    document: 'HE 11/2025 vp', introduced: '2025-03-06', voteId: '2025-50-2', expected: 'no' },
  { party: 'liik', topic: 'health', url: archive('LIIK/1512'), quote: 'Hoitajamitoituksen nosto pitää peruuttaa',
    title: tr('Hoitajamitoituksen korotuksen peruminen', 'Slopa höjningen av personaldimensioneringen', 'Cancel the planned rise in minimum care staffing'),
    reason: tr('Jaa kannatti ympärivuorokautisen vanhushoidon vähimmäismitoitusta 0,6 työntekijää asiakasta kohti.', 'Ja stödde minst 0,6 anställda per klient inom heldygnsomsorgen för äldre.', 'Yes backed a minimum ratio of 0.6 staff per client in round-the-clock care for older people.'),
    document: 'HE 127/2024 vp', introduced: '2024-09-23', voteId: '2024-121-9', expected: 'yes' },
  { party: 'kesk', topic: 'economy', url: archive('KESK/1470'), quote: 'Työkanava Oy:n toimintaa on vakiinnutettava ja vahvistettava osatyökykyisten työllisyyden parantamiseksi.',
    title: tr('Työkanavan toiminnan vahvistaminen', 'Stärk Työkanavas verksamhet', 'Strengthen the employment company Työkanava'),
    reason: tr('Lakkauttamista koskevat kaksi nimenhuutoäänestystä käsittelivät lausumia. Niistä ei päätellä kantaa yhtiön jatkoon.', 'De två omröstningarna gällde uttalanden. De visar inte direkt om bolaget borde fortsätta.', 'The two roll calls were on statements. Neither directly determined whether the company should continue.'),
    document: 'HE 118/2024 vp', introduced: '2024-09-23', budget: ['323041', 2024] },
  { party: 'kok', topic: 'defence', url: archive('KOK/1473'), quote: 'Turvaamme Suomen maanpuolustukselle riittävät resurssit.',
    title: tr('Riittävät resurssit maanpuolustukseen', 'Tillräckliga resurser för försvaret', 'Adequate resources for defence'),
    reason: tr('Yksi menoluokka ei osoita resurssien riittävyyttä. Ohjelman erillinen BKT-tavoite vaatisi vertailukelpoisen kokonaismenoaineiston.', 'En utgiftsklass visar inte om resurserna räcker. Det separata BNP-målet kräver jämförbara totalutgifter.', 'One spending line cannot establish adequacy. The separate GDP target needs comparable total expenditure data.'),
    status: 'unclear', budget: ['2710', 2026] },
  { party: 'kesk', topic: 'climate', url: archive('KESK/1470'), quote: 'Keskusta on sitoutunut tavoitteeseen hiilineutraalista Suomesta 2035.',
    title: tr('Hiilineutraali Suomi vuonna 2035', 'Ett klimatneutralt Finland 2035', 'Carbon-neutral Finland by 2035'),
    reason: tr('Kuntien ilmastosuunnitelmia koskeva päätös ei suoraan ratkaissut valtakunnallista tavoitetta.', 'Beslutet om kommunala klimatplaner avgjorde inte det nationella målet.', 'The decision on municipal climate plans did not decide the national target.'),
    document: 'HE 151/2024 vp', introduced: '2024-10-03' }
];

export function decisionsFor(pledge) {
  return [pledge, pledge.followUp].filter(Boolean);
}

export function partyDecision(party, decision, vote, ballots = []) {
  if (!decision.voteId || vote?.id !== decision.voteId || vote.document !== decision.document ||
      !['yes', 'no'].includes(decision.expected)) return null;
  const counts = { yes: 0, no: 0, abstain: 0, absent: 0 };
  const groups = Map.groupBy(ballots.filter(b => b.voteId === vote.id && b.mpId != null), b => String(b.mpId));
  for (const group of groups.values()) {
    const [row] = group;
    if (group.length === 1 && partyCode(row.party) === partyCode(party) && Object.hasOwn(counts, row.choice)) counts[row.choice]++;
  }
  if (!Object.values(counts).some(Boolean)) return null;
  const majority = counts.yes === counts.no ? null : counts.yes > counts.no ? 'yes' : 'no';
  return { ...counts, majority, match: majority ? majority === decision.expected : null };
}

export function pledgeConflict(party, vote, ballots) {
  return pledges.some(p => partyCode(p.party) === partyCode(party) &&
    decisionsFor(p).some(d => partyDecision(party, d, vote, ballots)?.match === false));
}
