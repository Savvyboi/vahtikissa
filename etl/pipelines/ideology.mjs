import { helsinkiDay } from '../../app-utils.js';

const CABINET = {
  // The changeover day is omitted because roll calls can precede the appointment.
  from: '2023-06-21',
  government: ['kok', 'ps', 'r', 'kd'],
  opposition: ['sd', 'kesk', 'vihr', 'vas', 'liik', 'tv'],
  source: 'https://valtioneuvosto.fi/-/236553176/paaministeri-orpon-hallitus-nimitettiin-1'
};
const MINORITY_PCT = 5;
const RECENT_VOTES = 12;
const nonGroups = new Set(['', 'sit', 'erk']);
const binary = { yes: 1, no: -1 };
const choiceName = choice => choice === 1 ? 'Jaa' : 'Ei';
const compareText = (a, b) => a < b ? -1 : a > b ? 1 : 0;
const round = value => Math.round(value * 1e6) / 1e6 || 0;
const voteDate = event => event.day || '';

function blocFor(party, day) {
  if (!day || day < CABINET.from) return 'other';
  if (CABINET.government.includes(party)) return 'government';
  if (CABINET.opposition.includes(party)) return 'opposition';
  return 'other';
}

function collectEvents(votes, ballots, positions) {
  const events = new Map(votes.map(vote => [String(vote.id), { vote, day: helsinkiDay(vote.date), rows: new Map() }]));
  for (const ballot of ballots) {
    const [voteId, mpId, party, choice] = Array.isArray(ballot) ? ballot : [ballot.voteId, ballot.mpId, ballot.party, ballot.choice];
    const event = events.get(String(voteId));
    const index = positions.get(String(mpId));
    if (!event || index === undefined) continue;
    const group = String(party || '').trim().toLowerCase();
    const previous = event.rows.get(index);
    if (previous === null) continue;
    if (previous) {
      if (previous.group !== group || previous.choice !== choice) event.rows.set(index, null);
    } else {
      event.rows.set(index, { group, choice });
    }
  }
  return [...events.values()].sort((a, b) => Date.parse(b.vote.date) - Date.parse(a.vote.date) ||
    compareText(String(b.vote.id), String(a.vote.id)));
}

function evidence({ vote, day }) {
  return { vote_id: String(vote.id), matter_id: vote.document || '', date: day };
}

function partyLines(event, stats, unusual) {
  const groups = new Map();
  for (const row of event.rows.values()) {
    if (!row || nonGroups.has(row.group) || !['yes', 'no', 'abstain'].includes(row.choice)) continue;
    if (!groups.has(row.group)) groups.set(row.group, { yes: 0, no: 0, abstain: 0 });
    groups.get(row.group)[row.choice]++;
  }
  const lines = new Map();
  for (const [group, { yes, no, abstain }] of groups) {
    if (yes !== no && 2 * Math.max(yes, no) >= yes + no + abstain) lines.set(group, yes > no ? 1 : -1);
  }
  for (const [position, row] of event.rows) {
    if (!row || !Object.hasOwn(binary, row.choice) || !lines.has(row.group)) continue;
    const member = stats[position];
    const majority = lines.get(row.group);
    member.total_eligible_votes++;
    if (binary[row.choice] === majority) continue;
    member.rebel_vote_count++;
    if (member.recent_rebellions.length < RECENT_VOTES) {
      member.recent_rebellions.push({ ...evidence(event), party: row.group, mp_vote: choiceName(binary[row.choice]),
        party_majority: choiceName(majority) });
    }
  }

  const parties = { yes: { government: [], opposition: [] }, no: { government: [], opposition: [] } };
  for (const group of [...lines.keys()].sort(compareText)) {
    const bloc = blocFor(group, event.day);
    if (bloc !== 'other') parties[lines.get(group) === 1 ? 'yes' : 'no'][bloc].push(group);
  }
  const mixed = side => side.government.length && side.opposition.length;
  const present = side => side.government.length || side.opposition.length;
  if ((mixed(parties.yes) && present(parties.no)) || (mixed(parties.no) && present(parties.yes))) {
    unusual.push({ ...evidence(event), ...parties });
  }
}

// Diagonalize the symmetric Gram matrix with Jacobi rotations in a fixed order.
// The Gram matrix has one row per MP, avoiding a vote-by-vote covariance matrix.
function principalComponents(gram) {
  const n = gram.length;
  const vectors = gram.map((_, i) => Float64Array.from({ length: n }, (_, j) => Number(i === j)));
  const total = gram.reduce((sum, row, i) => sum + row[i], 0);
  const tolerance = total * 1e-12;
  let changed = true;
  while (changed) {
    changed = false;
    for (let p = 0; p < n; p++) {
      for (let q = p + 1; q < n; q++) {
        const cross = gram[p][q];
        if (Math.abs(cross) <= tolerance) continue;
        changed = true;
        const tau = (gram[q][q] - gram[p][p]) / (2 * cross);
        const t = (tau < 0 ? -1 : 1) / (Math.abs(tau) + Math.hypot(1, tau));
        const c = 1 / Math.hypot(1, t);
        const s = t * c;
        gram[p][p] -= t * cross;
        gram[q][q] += t * cross;
        gram[p][q] = gram[q][p] = 0;
        for (let k = 0; k < n; k++) {
          if (k !== p && k !== q) {
            const kp = gram[k][p], kq = gram[k][q];
            gram[k][p] = gram[p][k] = c * kp - s * kq;
            gram[k][q] = gram[q][k] = s * kp + c * kq;
          }
          const vp = vectors[k][p], vq = vectors[k][q];
          vectors[k][p] = c * vp - s * vq;
          vectors[k][q] = s * vp + c * vq;
        }
      }
    }
  }
  const order = Array.from({ length: n }, (_, i) => i).sort((a, b) => gram[b][b] - gram[a][a] || a - b);
  return [0, 1].map(component => {
    const column = order[component];
    const value = gram[column]?.[column] || 0;
    if (value <= tolerance) return { coordinates: Array(n).fill(0), variance: 0 };
    const weights = vectors.map(row => row[column]);
    const pivot = weights.reduce((best, weight) => Math.abs(weight) > Math.abs(best) ? weight : best, 0);
    const scale = Math.sign(pivot) * Math.sqrt(value);
    return { coordinates: weights.map(weight => round(weight * scale)), variance: round(100 * value / total) };
  });
}

function votingMap(stats, distinctVotes, minCommon) {
  const mapped = stats.filter(member => member.map_votes > 0);
  const n = mapped.length;
  const gram = mapped.map(() => new Float64Array(n));
  const agreement = mapped.map(() => []);
  for (let i = 0; i < n; i++) {
    for (let j = i; j < n; j++) {
      let sum = 0, same = 0, common = 0;
      const a = mapped[i].position, b = mapped[j].position;
      for (const { column, mean } of distinctVotes) {
        const x = column[a], y = column[b];
        sum += (x - mean) * (y - mean);
        if (x && y) {
          common++;
          same += Number(x === y);
        }
      }
      gram[i][j] = gram[j][i] = sum;
      if (i !== j && common >= minCommon) {
        const comparison = { agreement_pct: round(100 * same / common), shared_votes: common };
        agreement[i].push({ mp_id: mapped[j].mp_id, ...comparison });
        agreement[j].push({ mp_id: mapped[i].mp_id, ...comparison });
      }
    }
  }
  const [x, y] = principalComponents(gram);
  const tie = (a, b) => b.shared_votes - a.shared_votes || compareText(a.mp_id, b.mp_id);
  mapped.forEach((member, i) => {
    member.x = x.coordinates[i];
    member.y = y.coordinates[i];
    member.closest_mps = [...agreement[i]].sort((a, b) => b.agreement_pct - a.agreement_pct || tie(a, b)).slice(0, 5);
    member.farthest_mps = agreement[i].sort((a, b) => a.agreement_pct - b.agreement_pct || tie(a, b)).slice(0, 5);
  });
  return [x.variance, y.variance];
}

export function buildIdeology({ metadata = {}, members = [], votes = [], ballots = [] }, { minCommon = 30 } = {}) {
  const stats = [...members].sort((a, b) => compareText(String(a.id), String(b.id))).map((member, position) => ({
    mp_id: String(member.id), party: String(member.party || '').toLowerCase(), position,
    x: null, y: null, map_votes: 0, rebel_vote_count: 0, total_eligible_votes: 0,
    closest_mps: [], farthest_mps: [], recent_rebellions: []
  }));
  const positions = new Map(stats.map(member => [member.mp_id, member.position]));
  const events = collectEvents(votes, ballots, positions);
  const distinctVotes = [], unusual = [];
  for (const event of events) {
    partyLines(event, stats, unusual);
    let yes = 0, no = 0;
    const column = new Int8Array(stats.length);
    for (const [index, row] of event.rows) {
      if (row?.choice === 'yes') { column[index] = 1; yes++; }
      if (row?.choice === 'no') { column[index] = -1; no++; }
    }
    if (!yes || !no || 100 * Math.min(yes, no) < MINORITY_PCT * (yes + no)) continue;
    distinctVotes.push({ column, sum: yes - no, mean: 0 });
    column.forEach((choice, index) => { if (choice) stats[index].map_votes++; });
  }
  const mappedCount = stats.filter(member => member.map_votes > 0).length;
  for (const column of distinctVotes) column.mean = column.sum / mappedCount;
  const explained = votingMap(stats, distinctVotes, minCommon);
  const dates = events.map(voteDate).filter(Boolean).sort(compareText);
  const to = dates.at(-1) || '';
  return {
    version: 1, snapshot: metadata.generatedAt || null,
    coverage: { from: dates[0] || '', to, votes: events.length, mapVotes: distinctVotes.length, mappedMembers: mappedCount },
    method: { name: 'pca', minorityPct: MINORITY_PCT, minCommon, explainedVariancePct: explained, cabinet: CABINET },
    members: stats.map(({ position, ...member }) => ({
      ...member, bloc: blocFor(member.party, to),
      discipline_pct: member.total_eligible_votes ? round(100 * (1 - member.rebel_vote_count / member.total_eligible_votes)) : null
    })),
    unusual_votes: unusual
  };
}
