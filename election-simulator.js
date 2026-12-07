export const MODEL_VERSION = 'fi-parliament-2';

export const MODEL_PARTIES = [
  { code: '03', name: { fi: 'Kokoomus', sv: 'Samlingspartiet', en: 'National Coalition Party' }, color: '#245b87' },
  { code: '02', name: { fi: 'Perussuomalaiset', sv: 'Sannfinländarna', en: 'Finns Party' }, color: '#bd880a' },
  { code: '01', name: { fi: 'SDP', sv: 'SDP', en: 'Social Democratic Party' }, color: '#9a3948' },
  { code: '04', name: { fi: 'Keskusta', sv: 'Centern', en: 'Centre Party' }, color: '#2f6b52' },
  { code: '05', name: { fi: 'Vihreät', sv: 'Gröna förbundet', en: 'Green League' }, color: '#6a8416' },
  { code: '06', name: { fi: 'Vasemmistoliitto', sv: 'Vänsterförbundet', en: 'Left Alliance' }, color: '#a44a79' },
  { code: '07', name: { fi: 'RKP', sv: 'SFP', en: 'Swedish People’s Party' }, color: '#a75d2e' },
  { code: '08', name: { fi: 'Kristillisdemokraatit', sv: 'Kristdemokraterna', en: 'Christian Democrats' }, color: '#654a9e' },
  { code: '09', name: { fi: 'Liike Nyt', sv: 'Rörelse Nu', en: 'Movement Now' }, color: '#356c70' },
  { code: 'other', name: { fi: 'Muut', sv: 'Övriga', en: 'Other' }, color: '#6f747b' }
];

const PARTY_CODES = MODEL_PARTIES.map(party => party.code);
const NAMED_CODES = PARTY_CODES.filter(code => code !== 'other');
export const modeledPartyCode = code => NAMED_CODES.includes(code) ? code : 'other';
const ALAND_CODE = '050000';
const ALAND_SEATS = 1;

// Government Decree 968/2026, https://www.finlex.fi/fi/lainsaadanto/saadoskokoelma/2026/968
const SEATS_2027 = {
  '010000': 23, '020000': 37, '030000': 18, '040000': 8, '060000': 13, '070000': 20,
  '080000': 15, '090000': 15, '100000': 16, '110000': 10, '120000': 18, '130000': 6
};
const SEATS_BY_YEAR = { 2023: { ...SEATS_2027, '030000': 17, '060000': 14 }, 2027: SEATS_2027 };

const DISTRICT_NAMES_EN = {
  '010000': 'Helsinki', '020000': 'Uusimaa', '030000': 'Varsinais-Suomi', '040000': 'Satakunta',
  '060000': 'Häme', '070000': 'Pirkanmaa', '080000': 'Southeast Finland', '090000': 'Savo-Karelia',
  '100000': 'Vaasa', '110000': 'Central Finland', '120000': 'Oulu', '130000': 'Lapland'
};

function emptyPartyValues() {
  return Object.fromEntries(PARTY_CODES.map(code => [code, 0]));
}

function readPercentages(shares) {
  if (!shares || typeof shares !== 'object' || Array.isArray(shares)) {
    throw new TypeError('Expected an object of party percentages.');
  }
  const values = emptyPartyValues();
  for (const [code, value] of Object.entries(shares)) {
    if (!Object.hasOwn(values, code)) throw new RangeError(`Unknown party: ${code}.`);
    if (!Number.isFinite(value) || value < 0 || value > 100) {
      throw new RangeError(`Support for ${code} must be a percentage from 0 to 100.`);
    }
    values[code] = value;
  }
  const total = Object.values(values).reduce((sum, value) => sum + value, 0);
  if (total === 0) {
    throw new RangeError('At least one group must have positive support.');
  }
  return Object.fromEntries(PARTY_CODES.map(code => [code, 100 * (values[code] / total)]));
}

export function rebalanceShares(shares, code, percentage) {
  const percentages = readPercentages(shares);
  if (!Object.hasOwn(percentages, code)) throw new RangeError(`Unknown party: ${code}.`);
  if (!Number.isFinite(percentage) || percentage < 0 || percentage > 100) {
    throw new RangeError('Support must be a percentage from 0 to 100.');
  }
  const remainingCodes = PARTY_CODES.filter(otherCode => otherCode !== code);
  const previousTotal = remainingCodes.reduce((sum, otherCode) => sum + percentages[otherCode], 0);
  const remaining = 100 - percentage;
  for (const otherCode of remainingCodes) {
    percentages[otherCode] = previousTotal > 0
      ? remaining * (percentages[otherCode] / previousTotal)
      : remaining / remainingCodes.length;
  }
  percentages[code] = percentage;
  return percentages;
}

function readDistricts(election) {
  if (!Array.isArray(election?.districts) || !Array.isArray(election?.districtResults)) {
    throw new TypeError('Expected the 2023 constituency results.');
  }
  const districts = new Map();
  for (const district of election.districts) {
    if (district.code === ALAND_CODE) continue;
    if (!Object.hasOwn(SEATS_2027, district.code) || districts.has(district.code)) {
      throw new RangeError(`Unexpected or duplicated constituency: ${district.code}.`);
    }
    districts.set(district.code, {
      code: district.code,
      name: { ...district.name, en: DISTRICT_NAMES_EN[district.code] },
      votes: emptyPartyValues(),
      otherLists: new Map(),
      totalVotes: 0
    });
  }
  if (districts.size !== Object.keys(SEATS_2027).length) {
    throw new RangeError('Expected all 12 mainland constituencies.');
  }
  for (const result of election.districtResults) {
    if (result.locationCode === ALAND_CODE) continue;
    const district = districts.get(result.locationCode);
    if (!district || !Number.isSafeInteger(result.votes) || result.votes < 0) {
      throw new RangeError(`Invalid vote count or constituency: ${result.locationCode}.`);
    }
    const code = modeledPartyCode(result.partyCode);
    district.votes[code] += result.votes;
    district.totalVotes += result.votes;
    if (code === 'other') {
      const listCode = String(result.partyCode);
      district.otherLists.set(listCode, (district.otherLists.get(listCode) ?? 0) + result.votes);
    }
  }
  for (const district of districts.values()) {
    if (!Number.isSafeInteger(district.totalVotes) || district.totalVotes < 1) {
      throw new RangeError(`Missing or unsafe vote total for constituency ${district.code}.`);
    }
  }
  return [...districts.values()];
}

function partyTotals(districts) {
  return Object.fromEntries(PARTY_CODES.map(code => [code, districts.reduce((sum, district) => sum + district.votes[code], 0)]));
}

function voteShares(votes, total) {
  return Object.fromEntries(PARTY_CODES.map(code => [code, 100 * (votes[code] / total)]));
}

function voteTotal(districts) {
  const total = districts.reduce((sum, district) => sum + district.totalVotes, 0);
  if (!Number.isSafeInteger(total)) throw new RangeError('The mainland vote total is unsafe.');
  return total;
}

export function electionBaseline(election) {
  const districts = readDistricts(election);
  return voteShares(partyTotals(districts), voteTotal(districts));
}

function fitDistrictVotes(districts, shares) {
  const total = voteTotal(districts);
  const baseline = partyTotals(districts);
  const targets = Object.fromEntries(PARTY_CODES.map(code => [code, total * (shares[code] / 100)]));
  const tolerance = total * 1e-12;
  if (PARTY_CODES.every(code => Math.abs(baseline[code] - targets[code]) <= tolerance)) return;

  // Fit district vote totals and national party totals alternately. The seed retains
  // the 2023 vote geography and gives a new or previously absent list a starting value.
  for (const district of districts) {
    for (const code of PARTY_CODES) {
      if (targets[code] === 0) district.votes[code] = 0;
      else if (district.votes[code] === 0) {
        district.votes[code] = district.totalVotes * (baseline[code] === 0 ? shares[code] / 100 : 1e-6);
      }
    }
  }

  const positiveCodes = PARTY_CODES.filter(code => targets[code] > 0);
  let projected = partyTotals(districts);
  for (let attempt = 0; attempt < 1000; attempt += 1) {
    for (const code of positiveCodes) {
      for (const district of districts) {
        district.votes[code] = targets[code] * (district.votes[code] / projected[code]);
      }
    }
    for (const district of districts) {
      const currentTotal = positiveCodes.reduce((sum, code) => sum + district.votes[code], 0);
      for (const code of positiveCodes) {
        district.votes[code] = district.totalVotes * (district.votes[code] / currentTotal);
      }
    }
    projected = partyTotals(districts);
    if (positiveCodes.every(code => Math.abs(projected[code] - targets[code]) <= tolerance)) return;
  }
  throw new RangeError('The scenario could not be fitted to the constituency totals.');
}

function compareQuotients(a, b) {
  return b.votes * a.divisor - a.votes * b.divisor;
}

function allocateDistrict(district, seatCount) {
  const parties = emptyPartyValues();
  const claims = [];
  const votesByList = new Map(NAMED_CODES.map(code => [code, district.votes[code]]));
  const previousOtherVotes = [...district.otherLists.values()].reduce((sum, votes) => sum + votes, 0);
  if (previousOtherVotes > 0) {
    const scale = district.votes.other / previousOtherVotes;
    for (const [code, votes] of district.otherLists) votesByList.set(code, votes * scale);
  } else {
    votesByList.set('other', district.votes.other);
  }
  for (const [code, votes] of votesByList) {
    if (votes <= 0) continue;
    for (let divisor = 1; divisor <= seatCount + 1; divisor += 1) {
      claims.push({ code, votes, divisor, quotient: votes / divisor });
    }
  }
  if (claims.length < seatCount) {
    throw new RangeError(`At least one list must have positive votes in constituency ${district.code}.`);
  }
  // The actual election draws lots on equal quotients. A stable code order makes
  // tied scenarios repeatable across clients and shared links.
  claims.sort((a, b) => compareQuotients(a, b) || Number(a.code) - Number(b.code) || a.code.localeCompare(b.code, 'en'));
  for (const claim of claims.slice(0, seatCount)) parties[modeledPartyCode(claim.code)] += 1;
  const last = claims[seatCount - 1] ?? null;
  const next = claims[seatCount] ?? null;
  return {
    code: district.code,
    name: district.name,
    seats: seatCount,
    parties,
    last: last && { ...last, code: modeledPartyCode(last.code) },
    next: next && { ...next, code: modeledPartyCode(next.code) },
    cutoffTie: Boolean(last && next && compareQuotients(last, next) === 0),
    votes: district.votes,
    shares: voteShares(district.votes, district.totalVotes)
  };
}

export function simulateElection(election, shares, { year = 2027, districtShares = {} } = {}) {
  const seatCounts = SEATS_BY_YEAR[year];
  if (!Object.hasOwn(SEATS_BY_YEAR, year)) throw new RangeError('Select the 2023 or 2027 seat distribution.');
  const percentages = readPercentages(shares);
  const districtVotes = readDistricts(election);
  fitDistrictVotes(districtVotes, percentages);
  for (const [code, override] of Object.entries(districtShares)) {
    const district = districtVotes.find(entry => entry.code === code);
    if (!district) throw new RangeError(`Cannot edit votes in constituency ${code}.`);
    const localShares = readPercentages(override);
    district.votes = Object.fromEntries(PARTY_CODES.map(party => [party, district.totalVotes * (localShares[party] / 100)]));
  }
  const seats = emptyPartyValues();
  const districts = districtVotes.map(district => allocateDistrict(district, seatCounts[district.code]));
  for (const district of districts) {
    for (const code of PARTY_CODES) seats[code] += district.parties[code];
  }
  const totalSeats = districts.reduce((sum, district) => sum + district.seats, ALAND_SEATS);
  return { totalSeats, seats, districts, shares: voteShares(partyTotals(districtVotes), voteTotal(districtVotes)), alandSeats: ALAND_SEATS };
}
