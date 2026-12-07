import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { electionBaseline, MODEL_PARTIES, rebalanceShares, simulateElection } from '../election-simulator.js';

const election = JSON.parse(readFileSync(new URL('../data/elections-2023.json', import.meta.url), 'utf8'));
const baseline = electionBaseline(election);
const total = values => Object.values(values).reduce((sum, value) => sum + value, 0);

function close(actual, expected, tolerance = 1e-8) {
  assert.ok(Math.abs(actual - expected) <= tolerance, `Expected ${actual} to be near ${expected}`);
}

test('baseline uses unrounded mainland vote counts and groups all remaining lists', () => {
  const mainlandRows = election.districtResults.filter(row => row.locationCode !== '050000');
  const mainlandVotes = mainlandRows.reduce((sum, row) => sum + row.votes, 0);
  const named = MODEL_PARTIES.filter(party => party.code !== 'other');
  const namedCodes = named.map(party => party.code);
  const otherVotes = mainlandRows.filter(row => !namedCodes.includes(row.partyCode)).reduce((sum, row) => sum + row.votes, 0);

  assert.deepEqual(Object.keys(baseline), MODEL_PARTIES.map(party => party.code));
  close(total(baseline), 100);
  close(baseline['03'], 100 * 644555 / mainlandVotes);
  close(baseline.other, 100 * otherVotes / mainlandVotes);
});

test('the 2023 fixture reproduces the observed mainland party seat counts district by district', () => {
  const output = simulateElection(election, baseline, { year: 2023 });
  assert.equal(output.totalSeats, 200);
  assert.equal(output.alandSeats, 1);
  assert.equal(total(output.seats), 199);
  assert.equal(output.districts.length, 12);
  assert.ok(!output.districts.some(district => district.code === '050000'));

  for (const district of output.districts) {
    const candidates = election.candidates.filter(candidate => candidate.districtCode === district.code);
    assert.equal(district.seats, candidates.length, district.code);
    assert.equal(total(district.parties), district.seats, district.code);
    for (const [party, count] of Object.entries(district.parties)) {
      assert.equal(count, candidates.filter(candidate => candidate.partyCode === party).length, `${district.code} ${party}`);
    }
  }
});

test('the 2027 scenario uses the enacted seat counts for the same votes', () => {
  const output = simulateElection(election, baseline);
  assert.deepEqual(Object.fromEntries(output.districts.map(district => [district.code, district.seats])), {
    '010000': 23, '020000': 37, '030000': 18, '040000': 8, '060000': 13, '070000': 20,
    '080000': 15, '090000': 15, '100000': 16, '110000': 10, '120000': 18, '130000': 6
  });
  assert.equal(output.seats['01'], 44);
  assert.equal(output.seats['08'], 4);
  assert.equal(total(output.seats), 199);
});

test('standalone 2023 list quotients can differ from actual electoral-alliance quotients', () => {
  const output = simulateElection(election, baseline, { year: 2023 });
  const lapland = output.districts.find(district => district.code === '130000');
  const actualCutoff = Math.min(...election.candidates.filter(candidate => candidate.districtCode === '130000').map(candidate => candidate.comparison));
  assert.deepEqual(lapland.last, { code: '03', votes: 11978, divisor: 1, quotient: 11978 });
  assert.equal(actualCutoff, 12160.5);
  assert.equal(lapland.next.quotient, lapland.next.votes / lapland.next.divisor);
  assert.ok(lapland.last.quotient > lapland.next.quotient);
  assert.equal(lapland.cutoffTie, false);
});

test('rounded poll shares are normalized and fitted while preserving each district vote total', () => {
  const shares = { ...baseline, '01': 30.3, '03': 15.6, '02': 14.5, '09': 0, other: 12.4 };
  const output = simulateElection(election, shares);
  const votes = output.districts.reduce((sum, district) => sum + total(district.votes), 0);
  for (const { code } of MODEL_PARTIES) {
    const projectedVotes = output.districts.reduce((sum, district) => sum + district.votes[code], 0);
    close(projectedVotes / votes, shares[code] / total(shares));
  }
  for (const district of output.districts) {
    const baselineTurnout = election.districtResults.filter(row => row.locationCode === district.code).reduce((sum, row) => sum + row.votes, 0);
    close(total(district.votes), baselineTurnout);
  }
  assert.equal(output.seats['09'], 0);
  assert.ok(output.seats.other > 0);
  assert.equal(total(output.seats), 199);
});

test('equal unrounded cutoff quotients use stable party code ordering with the tie marked', () => {
  const districtResults = election.districts.flatMap(district => [
    { locationCode: district.code, partyCode: '01', votes: 500 },
    { locationCode: district.code, partyCode: '02', votes: 500 }
  ]);
  const fixture = { ...election, districtResults };
  const output = simulateElection(fixture, electionBaseline(fixture));
  const helsinki = output.districts.find(district => district.code === '010000');
  assert.equal(helsinki.parties['01'], 12);
  assert.equal(helsinki.parties['02'], 11);
  assert.equal(helsinki.parties.other, 0);
  assert.equal(helsinki.cutoffTie, true);
  assert.deepEqual(helsinki.last, { code: '01', votes: 500, divisor: 12, quotient: 500 / 12 });
  assert.deepEqual(helsinki.next, { code: '02', votes: 500, divisor: 12, quotient: 500 / 12 });
});

test('Other reports the seats won by individual smaller lists', () => {
  const districtResults = election.districts.flatMap(district => [
    { locationCode: district.code, partyCode: '01', votes: 8600 },
    { locationCode: district.code, partyCode: '10', votes: 700 },
    { locationCode: district.code, partyCode: '11', votes: 700 }
  ]);
  const fixture = { ...election, districtResults };
  const output = simulateElection(fixture, electionBaseline(fixture));
  const helsinki = output.districts.find(district => district.code === '010000');
  assert.equal(helsinki.parties.other, 2);
  assert.equal(helsinki.parties['01'], 21);
  assert.equal(helsinki.next.code, '01');
  assert.equal(helsinki.next.quotient, 8600 / 22);
  assert.equal(output.seats.other, output.districts.reduce((sum, district) => sum + district.parties.other, 0));
});

test('Other can take all mainland seats even when the baseline has only named parties', () => {
  const fixture = { ...election, districtResults: election.districtResults.filter(row => row.partyCode === '01') };
  const shares = rebalanceShares(electionBaseline(fixture), 'other', 100);
  const output = simulateElection(fixture, shares);
  assert.equal(shares.other, 100);
  assert.equal(output.seats.other, 199);
  assert.equal(output.alandSeats, 1);
  assert.ok(output.districts.every(district => district.parties.other === district.seats));
  assert.ok(output.districts.every(district => district.last.code === 'other'));
});

test('a modeled party with no previous votes can be included in a scenario', () => {
  const fixture = { ...election, districtResults: election.districtResults.filter(row => row.partyCode !== '09') };
  const output = simulateElection(fixture, { '09': 100 });
  assert.equal(output.seats['09'], 199);
  assert.ok(output.districts.every(district => district.votes['09'] > 0));
});

test('constituency edits change only the selected districts and feed into national shares and seats', () => {
  const original = simulateElection(election, baseline);
  const output = simulateElection(election, baseline, { districtShares: { '130000': { other: 100 }, '010000': { '03': 100 } } });
  assert.equal(output.totalSeats, 200);
  assert.equal(total(output.seats), 199);
  for (const [index, district] of output.districts.entries()) {
    const previous = original.districts[index];
    close(total(district.votes), total(previous.votes));
    if (district.code === '130000') assert.equal(district.parties.other, 6);
    else if (district.code === '010000') assert.equal(district.parties['03'], 23);
    else assert.deepEqual(district, previous);
  }
  const mainlandVotes = output.districts.reduce((sum, district) => sum + total(district.votes), 0);
  for (const { code } of MODEL_PARTIES) {
    assert.equal(output.seats[code], output.districts.reduce((sum, district) => sum + district.parties[code], 0));
    close(output.shares[code], 100 * output.districts.reduce((sum, district) => sum + district.votes[code], 0) / mainlandVotes);
  }
  assert.notDeepEqual(output.seats, original.seats);
  for (const districtShares of [{ '050000': { '01': 100 } }, { '130000': { other: 0 } }]) {
    assert.throws(() => simulateElection(election, baseline, { districtShares }), RangeError);
  }
});

test('rebalancing holds the edited percentage and preserves the ratios of the remaining shares', () => {
  const shares = { '01': 20, '02': 30, other: 50 };
  const result = rebalanceShares(shares, '01', 60);
  assert.equal(result['01'], 60);
  assert.equal(result['02'], 15);
  assert.equal(result.other, 25);
  close(total(result), 100);
  close(total(rebalanceShares({ '01': 100 }, '01', 60)), 100);
  assert.deepEqual(shares, { '01': 20, '02': 30, other: 50 });
});

test('invalid support or district data cannot produce a complete result', () => {
  for (const shares of [{ other: 0 }, { '01': NaN }, { '01': -1 }, { '01': 101 }, { '14': 100 }, { '01': '50' }]) {
    assert.throws(() => simulateElection(election, shares), RangeError);
  }
  assert.throws(() => simulateElection(election, baseline, { year: 2019 }), RangeError);
  assert.throws(() => simulateElection({ districts: [], districtResults: [] }, baseline), RangeError);
  assert.throws(() => rebalanceShares(baseline, '01', Infinity), RangeError);
});
