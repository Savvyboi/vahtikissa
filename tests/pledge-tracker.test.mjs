import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { routeFromHash, hydrateBallots } from '../app-utils.js';
import { PARTY_COLORS, partyBadge, partyColor } from '../civic-ui.js';
import { decisionsFor, partyDecision, pledgeConflict, pledges } from '../pledge-data.js';
import { budgetChange, pledgeRows, rate } from '../pledge-tracker.js';

test('promise index aliases resolve to one route without rewriting unrelated tools', () => {
  for (const id of ['promise-indice','promise-indices','promise-index']) {
    assert.deepEqual(routeFromHash('#/tools/' + id + '?mp=947'), { page:'tools', id:'promise-index' });
  }
  assert.equal(routeFromHash('#/members/promise-indices').id, 'promise-indices');
});

test('parliamentary codes share visual tokens and labels are escaped', () => {
  assert.equal(Object.keys(PARTY_COLORS).length, 9);
  assert.equal(partyColor('r'), partyColor('RKP'));
  assert.equal(partyColor('sd'), partyColor('SDP'));
  assert.match(partyBadge('r'), />RKP</);
  assert.doesNotMatch(partyBadge('<img>'), /<img/i);
});

test('ties, duplicated ballots and unrelated documents do not generate a contradiction', () => {
  const vote = { id:'2024-133-28', document:'HE 134/2024 vp' };
  const b = (mpId, choice) => ({ voteId:vote.id, mpId, party:'r', choice });
  const ballots = [b(1,'yes'), b(2,'no'), b(3,'yes'), b(3,'yes'), b(4,'absent'), b(5,'abstain')];
  const d = pledges.find(r => r.party === 'r' && r.voteId === vote.id);
  assert.equal(partyDecision('r', d, vote, ballots).match, null);
  assert.equal(pledgeConflict('RKP', vote, ballots), false);
  ballots.push(b(6,'yes'));
  assert.equal(pledgeConflict('RKP', vote, ballots), true);
  assert.equal(pledgeConflict('r', { ...vote, document:'changed' }, ballots), false);
  assert.equal(pledgeConflict('sd', vote, ballots), false);
});

test('all sampled commitments have evidence and voting never counts as government delivery for the opposition', async () => {
  const read = async name => JSON.parse(await readFile(new URL('../data/' + name + '.json', import.meta.url), 'utf8'));
  const [p, evidence, budget] = await Promise.all(['parliament','promise-evidence','budget'].map(read));
  const ids = new Set(pledges.flatMap(decisionsFor).map(d => d.voteId).filter(Boolean));
  const ballots = Map.groupBy(hydrateBallots(p.ballots.filter(b => ids.has(b[0])), p.members), b => b.voteId);
  const rows = pledgeRows(evidence, p.votes, ballots);
  assert.equal(new Set(rows.map(r => r.party)).size, 9);
  assert.equal(new Set(rows.map(r => r.delivery).filter(Boolean)).size, 6);
  for (const row of rows) {
    assert.ok(row.quote && (row.url || row.original?.campaign.url));
    assert.equal(Boolean(row.delivery), ['kok','ps','r','kd'].includes(row.party));
    if (row.budget) assert.ok(budgetChange(budget, row.budget));
    for (const d of row.decisions) {
      if (d.document) assert.equal(p.legislation.find(l => l.document === d.document)?.firstDate, d.introduced);
      if (d.voteId) {
        assert.equal(d.vote.document, d.document);
        assert.equal(typeof d.split.match, 'boolean');
        assert.equal(pledgeConflict(row.party,d.vote,ballots.get(d.voteId)), !d.split.match);
      }
    }
  }
  assert.equal(rate(rows.filter(r => !r.delivery),'delivery').value, null);
  assert.equal(rate(rows,'delivery').met, 3);
  assert.equal(rate(rows,'alignment').total, 8);
  assert.equal(pledgeRows(evidence, [], new Map()).some(r => r.delivery === 'broken'), false);
  assert.equal(budgetChange(null, ['2710', 2025]), null);
});
