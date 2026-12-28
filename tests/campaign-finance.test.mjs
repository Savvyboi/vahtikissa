import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rmdir, unlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { businessId, campaignRows, campaignStats, memberCampaign, trackerRows } from '../campaign-finance-data.js';
import { linkMembers, parseCandidates, parseCandidateDonations, parsePartyLoans, parsePartyReceipts, readVtvCsv, syncCampaignFinance, vtvLinks } from '../scripts/sync-campaign-finance.mjs';
import { addLobbyingEvidence, electionParties } from '../scripts/campaign-finance-evidence.mjs';

test('VTV CSV parsing handles UTF-8, apostrophe-quoted fields and embedded delimiters', () => {
  assert.deepEqual(readVtvCsv("\uFEFF'Ehdokas';'Lisätietoja'\r\n'Mäkelä';'Rivi 1; rivi 2\nO''Brien'\r\n"), [
    ['Ehdokas', 'Lisätietoja'], ['Mäkelä', "Rivi 1; rivi 2 O'Brien"]
  ]);
  assert.deepEqual(readVtvCsv('Nimi;Summa\n"Yhdistys; ry";"1 000,50"'), [['Nimi', 'Summa'], ['Yhdistys; ry', '1 000,50']]);
});

test('VTV index links stay on the register origin and preserve the download version', () => {
  const base = 'https://www.vaalirahoitusvalvonta.fi/';
  assert.deepEqual(vtvLinks('<a href="/x.csv?dl=1&amp;type=report">X</a><a href="//other.example/y.csv">Y</a>', base),
    [base + 'x.csv?dl=1&type=report']);
});

test('parliamentary campaign results join on district and number with a name check', () => {
  const header = 'Ehdokasnumero;Etunimet;Sukunimi;Ammatti;Vaalipiiri/Kunta;Puolue;Saapumispäivä;Muokkauspäivä;Tukiryhmä;Vaalikampanjan kulut yhteensä;Vaalikampanjan rahoitus yhteensä;2.1 Rahoitus sisältää omia varoja yhteensä';
  const csv = header + '\n0068;Anna Maija;Mallikas;;Uudenmaan vaalipiiri;KOK;5.6.2023;; ;1 100,50;1 101;0';
  const elections = {
    districts: [{ code: '020000', name: { fi: 'VP02 Uudenmaan vaalipiiri' } }],
    candidates: [{ id: '02030068', name: 'Mallikas Anna', votes: 3412 }]
  };
  const [record] = parseCandidates(csv, elections, 2023, 'final');
  assert.equal(record.key, '020068');
  assert.equal(record.votes, 3412);
  assert.equal(record.expenses, 110050);
  const [precise] = parseCandidates(csv.replace('1 100,50;1 101;0', '54408,424;54408,424;6725,425'), elections, 2023, 'final');
  assert.equal(precise.expenses, 5440842);
  assert.equal(precise.funding, 5440842);
  assert.equal(precise.fundingSources.own, 672543);
  assert.equal(record.fundingSources.own, 0);
  assert.equal(record.fundingSources.loans, null);
  assert.equal(record.filed, '2023-06-05');
  const member = { id: '123', firstName: 'Anna', lastName: 'Mallikas', party: 'kok' };
  const profiles = { 123: { district: { fi: record.district } } };
  const linked = linkMembers([record], [member], profiles);
  assert.equal(memberCampaign(linked, member)?.key, record.key);
  assert.equal(memberCampaign(linkMembers([record], [{ ...member, party: 'sd' }], profiles), member), null);
  const parties = electionParties({
    votes: [{ id: 'later', date: '2023-10-12' }, { id: 'first', date: '2023-05-04' }, { id: 'new', date: '2024-09-10' }],
    ballots: [['later', '123', 'sd'], ['new', '123', 'sd'], ['first', '123', 'kok']]
  });
  const replacement = { ...record, resultId: null };
  assert.equal(linkMembers([replacement], [{ ...member, party: 'sd' }], profiles, { parties })[0].mpId, '123');
  assert.equal(linkMembers([replacement], [{ ...member, party: 'sd' }], { 123: { district: { fi: 'Muu vaalipiiri' } } }, { parties })[0].mpId, undefined);
  assert.equal(memberCampaign(linkMembers([record, record], [member], profiles), member), null);
  assert.equal(memberCampaign([record], member), null);
  assert.throws(() => parseCandidates(csv.replace('Mallikas', 'Toinen'), elections, 2023, 'final'), /identity mismatch/);
});

test('named contributions include people and organisations while cross-register IDs require a valid organisation ID', () => {
  const csv = [
    'Tukija;Tukijan y-tunnus/yhdistysrekisterinumero jos on;Etunimet;Sukunimi;Kotikunta;Koodi;Laina;Laina-aika;Tuen maara;Ehdokas;Sukunimi;Vaalipiiri;Puolue;',
    'Esimerkki ry;0771677-3;;;;2.7;;;2200,50;Anna;Mallikas;Uudenmaan vaalipiiri;KOK',
    ';0771677-3;Esa;Esimerkki;Helsinki;2.3;;;1200;Anna;Mallikas;Uudenmaan vaalipiiri;KOK',
    'Esimerkki ry;0771677-3;;;;2.2;;;10000;Anna;Mallikas;Uudenmaan vaalipiiri;KOK',
    'Toinen ry;0771677-4;;;;2.8;;;10000;Anna;Mallikas;Uudenmaan vaalipiiri;KOK',
    'Eri tukija ry;0771677-3;;;;2.4;;;10000;Antti;Mallikas;Uudenmaan vaalipiiri;KOK'
  ].join('\n');
  assert.equal(businessId('0771677-4'), '');
  const candidate = { first: 'Anna', last: 'Mallikas', district: 'Uudenmaan vaalipiiri', party: 'KOK', key: '020068' };
  assert.deepEqual(parseCandidateDonations(csv, [candidate]), [
    { id: '0771677-3', name: 'Esimerkki ry', candidateKey: '020068', amount: 220050, transferred: false, donorType: 'association' },
    { name: 'Esa Esimerkki', candidateKey: '020068', amount: 120000, transferred: false, donorType: 'individual' },
    { name: 'Toinen ry', candidateKey: '020068', amount: 1000000, transferred: true, donorType: 'association' }
  ]);
});

test('party contribution totals count mirrored amounts once and recover a split organisation name', () => {
  const csv = [
    'Date;Amended;Recipient;Ilmoittajan rekisteritunnus;Month;Year;Organisation;ID;Tuen määrä;In kind;First;Last;Town;Amount;In kind;Transfer;Notes',
    '2026-10-07;;Esimerkkipuolue;0771677-3;06;2026;Esimerkki ry;Exempel rf;2219607-5;2 820,00;;;;;;;;',
    ['2026-10-07', '', 'Esimerkkipuolue', '0771677-3', '06', '2026', '', '', '2 000,00', '', 'Yksityinen', 'Henkilö', '', '2 000,00', '', '', ''].join(';')
  ].join('\n');
  assert.deepEqual(parsePartyReceipts(csv, '2026', 'source'), [
    { id: '0771677-3', recipient: 'Esimerkkipuolue', year: 2026, amount: 482000, count: 2, source: 'source',
      byDonorType: { organization: { amount: 282000, count: 1 }, individual: { amount: 200000, count: 1 } } }
  ]);
});

const loanHeader = 'Ilmoituksen saapumispäivä;Muutos;Ilmoittaja;Ilmoittajan rekisteritunnus;Kuukausi;Tukivuosi;Lainanantaja;Y-tunnus;Takaisinmaksu;Lainan määrä;Lisätietoja';

test('party loan money stays separate and aggregate without lender names', () => {
  const csv = [
    loanHeader,
    '2026-08-15;;Esimerkkipuolue;0771677-3;07;2026;Henkilö;010101-123Z;2028;2 004,73;',
    '2026-10-15;;Esimerkkipuolue;0771677-3;09;2026;Pankki;0771677-3;2027;100 000;pitkä;seloste'
  ].join('\n');
  assert.deepEqual(parsePartyLoans(csv, '2026', 'vtv-export'), [
    { id: '0771677-3', recipient: 'Esimerkkipuolue', year: 2026, amount: 10200473, count: 2, source: 'vtv-export' }
  ]);
  assert.deepEqual(parsePartyLoans(loanHeader, '2025', 'vtv-export'), []);
  assert.throws(() => parsePartyLoans(csv.replace('100 000', 'not-an-amount'), '2026', 'vtv-export'), /party loan row/);
});

test('lobbying evidence links organization IDs to direct MP or group disclosures only', () => {
  const candidate = { key: 'id', mpId: '123', party: 'KOK' };
  const member = { id: '123', firstName: 'Anna', lastName: 'Mallikas' };
  const donors = [
    { candidateKey: 'id', name: 'Example ry', id: '0771677-3', donorType: 'association' },
    { candidateKey: 'id', name: 'Example ry', donorType: 'association' },
    { candidateKey: 'id', name: 'Example ry', id: '0771677-3', donorType: 'individual' },
    { candidateKey: 'id', name: 'Example ry', id: '0213498-5', donorType: 'association' }
  ];
  const targets = [
    { id: 401, kind: 'mp', mpId: '123', fi: { organization: 'Eduskunta', name: 'Anna Mallikas' } },
    { id: 402, kind: 'assistant', fi: { organization: 'Eduskunta', department: 'Kokoomuksen eduskuntaryhmä' } },
    { id: 403, kind: 'mp', fi: { organization: 'Valtiovarainministeriö', name: 'Anna Mallikas' } },
    { id: 404, kind: 'mp', fi: { organization: 'Eduskunta', name: 'Toinen Nimi', department: 'Kokoomuksen eduskuntaryhmä' } }
  ];
  const rows = [
    { id: '21-1', diaryNumber: 'VTV-21', targetIds: [401], activityType: 'direct' },
    { id: '26-2', diaryNumber: 'VTV-26', targetIds: [402], activityType: 'direct' },
    { id: '27-1', targetIds: [401], activityType: 'contact_for_customer' },
    { id: '28-1', targetIds: [403, 404], activityType: 'direct' }
  ].map(row => ({ ...row, actor: 'Example ry', companyId: '0771677-3' }));
  const enriched = addLobbyingEvidence(donors, [candidate], [member], { targets, lobbying: rows });
  for (const index of [0]) {
    assert.deepEqual(enriched[index].lobbying, {
      orgId: '0771677-3', actor: 'Example ry', registered: true, contactCount: 2, contacts: [
        { id: '21-1', diaryNumber: 'VTV-21', target: 'mp' },
        { id: '26-2', diaryNumber: 'VTV-26', target: 'party' }
      ]
    });
  }
  assert.deepEqual(enriched.slice(1), donors.slice(1));
  const duplicate = { ...rows[0], companyId: '0213498-5' };
  assert.equal(addLobbyingEvidence([donors[1]], [candidate], [member], { targets, lobbying: [...rows, duplicate] })[0].lobbying, undefined);
});

test('2027 keeps eligible advance-only filings from post-cutoff exports and rejects stale advance records', () => {
  const advance = { key: '020068', name: 'Anna Mallikas', expenses: 110050 };
  const unmatched = { key: '020069', name: 'Antti Mallikas', expenses: 32000 };
  const final = { ...advance, expenses: 120000 };
  assert.deepEqual(trackerRows([advance], [final], '2027-03-17'), []);
  const beforeCutoff = trackerRows([advance, unmatched], [final], '2027-05-20');
  assert.equal(beforeCutoff.length, 2);
  assert.equal(beforeCutoff[0].advance.expenses, 110050);
  assert.equal(beforeCutoff[0].final.expenses, 120000);
  assert.deepEqual(trackerRows([advance, unmatched], [final], '2027-05-21').map(row => row.key), [advance.key]);
  assert.deepEqual(trackerRows([unmatched], [], '2027-05-21', '2027-05-21').map(row => row.key), [unmatched.key]);
  assert.deepEqual(trackerRows([unmatched], [], '2027-05-21', '2027-05-20'), []);
  assert.equal(trackerRows([{ ...advance, name: 'Another candidate' }], [final], '2027-05-21')[0].advance, null);
  assert.deepEqual(trackerRows([advance], [final], '2032-04-21'), []);
  assert.deepEqual(campaignRows({ candidates: [final] }, '2028-04-05'), []);
});

test('a finance outage retains complete sources and still removes expired records from the output', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'vahtikissa-finance-'));
  const file = join(directory, 'campaign-finance.json');
  const original = { generatedAt: '2026-11-15T00:00:00Z', candidates: [{ key: '123' }],
    contributions: [{ candidateKey: '123', amount: 120000, lobbying: { contactCount: 2 } }],
    years: [2025, 2024], receipts: [{ year: 2025 }], loanYears: [2025, 2026], partyLoans: [{ year: 2026 }],
    statements: [{ party: 'kok' }] };
  await writeFile(file, JSON.stringify(original));
  t.after(async () => { await unlink(file); await rmdir(directory); });
  const get = async () => { throw new Error('Fixture: VTV unavailable'); };
  const outputFile = pathToFileURL(file);
  const retained = await syncCampaignFinance({ now: new Date('2026-11-16'), outputFile, get });
  assert.deepEqual(retained.candidates, original.candidates);
  assert.deepEqual(retained.years, original.years);
  assert.deepEqual(retained.statements, original.statements);
  assert.deepEqual(retained.partyLoans, original.partyLoans);
  assert.equal(retained.sources.loans.state, 'retained');
  assert.equal(retained.sources.candidates.state, 'retained');
  await syncCampaignFinance({ now: new Date('2028-04-05'), outputFile, retentionOnly: true, get });
  const pruned = JSON.parse(await readFile(file, 'utf8'));
  assert.deepEqual(pruned.candidates, []);
  assert.deepEqual(pruned.contributions, []);
  assert.equal(pruned.candidateCoverage, undefined);
  assert.equal(pruned.lobbyingCoverage, undefined);
  assert.deepEqual(pruned.years, original.years);
});

test('current breakdowns refresh when older party data is unavailable', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'vahtikissa-finance-'));
  const file = join(directory, 'campaign-finance.json');
  const old = { id: '0771677-3', year: 2010, amount: 100000 };
  await writeFile(file, JSON.stringify({ generatedAt: '2026-11-15T00:00:00Z', years: [2010], receipts: [old] }));
  t.after(async () => { await unlink(file); await rmdir(directory); });
  const header = 'Date;Amended;Recipient;Ilmoittajan rekisteritunnus;Month;Year;Organisation;ID;Tuen määrä;In kind;First;Last;Town;Amount;In kind;Transfer;Notes';
  const row = ['2026-10-07', '', 'Esimerkkipuolue', '0771677-3', '06', '2026', 'Esimerkki ry', '', '2 000,00', '', '', '', '', '', '', '', ''].join(';');
  const get = async (url, name) => {
    if (name === 'parties') return [2010, 2026].map(year => `<a href="/${year}_ajantasaiset_ilmoitukset.csv">data</a>`).join('');
    if (name === 'party2026') return header + '\n' + row;
    throw new Error('Fixture: export unavailable');
  };
  const snapshot = await syncCampaignFinance({ now: new Date('2026-11-16'), outputFile: pathToFileURL(file), get });
  assert.deepEqual(snapshot.years, [2026, 2010]);
  assert.deepEqual(snapshot.receipts[0].byDonorType, { organization: { amount: 200000, count: 1 } });
  assert.deepEqual(snapshot.receipts[1], old);
  assert.equal(snapshot.sources.annual.state, 'retained');
  assert.equal(snapshot.sources.recentAnnual.state, 'current');
});

test('campaign summary reports the median and weights the own-funds share by funding', () => {
  const row = (expenses, funding, own) => ({ expenses, funding, fundingSources: { own } });
  assert.deepEqual(campaignStats([row(100, 100, 20), row(300, 300, 180), row(null, 500, null)]),
    { count: 3, medianExpenses: 200, ownShare: 0.5 });
});
