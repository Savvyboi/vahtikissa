import assert from 'node:assert/strict';
import test from 'node:test';
import { buildInterests } from '../etl/pipelines/interests.mjs';

const board = 'Hallinto- ja luottamustehtävät yksityisissä yrityksissä, yhteisöissä sekä julkisyhteisöissä';
const health = {
  id: 'STV01',
  name: { fi: 'Sosiaali- ja terveysvaliokunta', sv: 'Social- och hälsovårdsutskottet' },
  role: { fi: 'Varajäsen', sv: 'ersättare' },
  from: '2023-06-01', to: ''
};
const finance = {
  id: 'TAV01', name: { fi: 'Talousvaliokunta' }, role: { fi: 'Jäsen' }, from: '2023-06-01', to: ''
};
const row = (id, description, fields = {}) => ({
  id, mpId: '000612', year: 2026, type: 'interest', category: board, description, declared: true, ...fields
});
const profiles = (committees, status = 'Nykyinen') => ({
  metadata: { generatedAt: '2026-11-02T03:00:00Z' },
  members: { 612: { status, committees } }
});

test('links a declared board role to a current committee using identifiable words in the declaration', () => {
  const declaration = row('one', 'Hallituksen jäsen, Lääkäripalvelut Oy, Y-tunnus 0123456-2');
  const result = buildInterests({ interests: [declaration] }, profiles([health]));
  const profile = result.members['612'];
  assert.equal(profile.sourceUrl, 'https://www.eduskunta.fi/fi/kansanedustajat-ja-toimielimet/kansanedustajat/612/sidonnaisuudet');
  assert.equal(profile.interestYear, 2026);
  assert.equal(profile.entries[0].role, 'Hallituksen jäsen');
  assert.equal(profile.entries[0].organization, 'Lääkäripalvelut Oy');
  assert.equal(profile.entries[0].businessId, '0123456-2');
  assert.equal(profile.entries[0].description.fi, declaration.description);
  assert.deepEqual(profile.entries[0].overlaps, [{
    committeeId: 'STV01', domain: 'health', evidence: 'Lääkäripalvelut', evidenceSource: 'declaration'
  }]);
  assert.deepEqual(result.committees[0].members[0], {
    id: '612', role: health.role, from: health.from, overlapCount: 1
  });
});

test('keeps filing years separate and treats empty entries, old seats and unrelated declarations conservatively', () => {
  const interests = [
    row('current', 'Sairaalapalvelut Oy, hallituksen jäsen'),
    row('previous', 'Yli-Sairaalapalvelut Oy, hallituksen jäsen', { year: 2025 }),
    row('placeholder', 'Ei ilmoitettavia sidonnaisuuksia', { declared: false }),
    row('past-role', 'Entinen hallituksen jäsen, Sairaalapalvelut Oy'),
    row('foundation', 'Säästöpankkisäätiö, hallituksen jäsen'),
    row('multi', 'Järjestö ry, hallituksen jäsen; Sairaalapalvelut Oy, omistaja'),
    row('holding', 'Sairaalapalvelut Oy, omistus 35 %', { category: 'Liike- tai sijoitustoimintaa varten hankitut merkittävät välittömät ja välilliset omistukset' }),
    row('income', 'Sivutyön tulo 11 945,00 euroa', { type: 'income', year: 2025, category: 'Elinkeinotoiminnasta saadut tulot' }),
    row('old-income', 'Sivutyön tulo 700 euroa', { type: 'income', year: 2024, category: 'Elinkeinotoiminnasta saadut tulot' })
  ];
  const result = buildInterests({ interests }, profiles([{ ...health, to: '2025-01-01' }, finance]));
  const profile = result.members['612'];
  assert.deepEqual(profile.entries.map(({ id }) => id), ['current', 'past-role', 'foundation', 'multi', 'holding', 'income']);
  assert.equal(profile.incomeYear, 2025);
  assert.equal(profile.entries.at(-1).incomeReported, 11945);
  assert.equal(profile.entries.find(entry => entry.id === 'holding').category, 'holdings');
  assert.ok(profile.entries.every(entry => !entry.overlaps));
  assert.deepEqual(result.committees.map(committee => committee.id), ['TAV01']);
  const former = buildInterests({ interests }, profiles([health], 'Entinen'));
  assert.deepEqual(former.committees, []);
  assert.ok(former.members['612'].entries.every(entry => !entry.overlaps));
});

test('recognizes abbreviated roles while keeping holdings and unqualified roles out of committee links', () => {
  const interests = [
    row('board', 'Sairaalapalvelut ry, hallituksen pj'),
    row('association', 'Sairaalapalvelut r.y., puheenjohtaja'),
    row('flat', 'Sijoitusasunto Helsingissä, omistusosuus 1/2', { category: 'merkittävät omistukset' }),
    row('company', 'Sairaalapalvelut Oy, 40 % omistus', { category: 'merkittävät omistukset' })
  ];
  const [chair, association, flat, company] = buildInterests({ interests }, profiles([health])).members['612'].entries;
  assert.equal(chair.overlaps[0].domain, 'health');
  assert.equal(association.category, 'ngo');
  assert.equal(flat.organization, undefined);
  assert.equal(company.organization, 'Sairaalapalvelut Oy');
  assert.ok([association, flat, company].every(entry => !entry.overlaps));
});

test('finance domain includes the Finance Committee and requires an eligible role', () => {
  const seats = [{ ...finance,id:'VAV01',name:{fi:'Valtiovarainvaliokunta'} }];
  const interests = [row('board','Vakuutusyhtiö Oy, hallituksen jäsen'),row('asset','Vakuutusyhtiö Oy, osakas')];
  const [board,asset] = buildInterests({interests},profiles(seats)).members['612'].entries;
  assert.equal(board.overlaps[0].committeeId,'VAV01');
  assert.equal(asset.overlaps,undefined);
});

test('a register industry requires the business ID in the declaration', () => {
  const interest = row('registered', 'Esimerkki Oy, hallituksen jäsen');
  const match = { actor: 'ESIMERKKI OY', companyId: '1234567-1', industry: 'Sairaanhoito' };
  const registry = (lobbying, entry = { ...interest, companyId: match.companyId }) =>
    buildInterests({ interests: [entry], lobbying }, profiles([health])).members['612'].entries[0];
  assert.equal(registry([match], interest).businessId, undefined);
  assert.equal(registry([match], interest).overlaps, undefined);
  assert.equal(registry([match]).businessId, '1234567-1');
  assert.equal(registry([{...match,companyId:'1234567-8'}]).overlaps,undefined);
  assert.deepEqual(registry([match]).overlaps, [{
    committeeId: 'STV01', domain: 'health', evidence: 'Sairaanhoito', evidenceSource: 'registerIndustry'
  }]);
  const ambiguous = registry([match, { ...match, industry: 'Muu toimiala' }]);
  assert.equal(ambiguous.overlaps, undefined);
  assert.equal(registry([{ ...match, actor: 'Esimerkki Holding Oy' }]).businessId, match.companyId);
});
