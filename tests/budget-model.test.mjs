import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { budgetTotals } from '../budget-utils.js';
import { adjust, balancedModel, benchmark, budgetModel, budgetResult, hamilton,
  previousTerm, restoreBudget, sandboxLink } from '../budget-model.js';
import { challengeResult, policies, priorities } from '../budget-policies.js';
import { playableBudgetYear } from '../budget-challenge-app.js';

const snapshot = JSON.parse(readFileSync(new URL('../data/budget.json',import.meta.url)));
const year = playableBudgetYear(snapshot);

test('every selectable State Treasury year reconciles and balances to the euro', () => {
  for (const budget of snapshot.years) {
    const { expense, revenue, balance } = budgetTotals(budget);
    const model = budgetModel(budget);
    assert.deepEqual(budgetResult(model),{ spending: expense, revenue, balance, delta: 0 });
    assert.equal(benchmark(model,snapshot.years).difference,0);
    const zero = balancedModel(budget);
    assert.equal(budgetResult(zero).balance,0);
    assert.equal(zero.values['3601'],model.base['3601']);
  }
});

test('previous term preset uses original titles inflated to 2025 prices', () => {
  const prior = snapshot.years.find(y => y.year === 2023);
  const model = previousTerm(year,prior);
  const original = budgetTotals(prior,'original');
  assert.ok(Math.abs(budgetResult(model).spending - original.expense * 1.016 * 1.003) < 10);
  assert.ok(Math.abs(budgetResult(model).revenue - original.revenue * 1.016 * 1.003) < 10);
});

test('Hamilton rounding, partial locks and repeated reallocations preserve every euro', () => {
  assert.deepEqual(hamilton(7,[1,1,1]),[3,2,2]);
  assert.deepEqual(hamilton(7,[2,3,5]),[1,2,4]);
  const m = budgetModel(year);
  const baseline = budgetResult(m);
  m.strict = true;
  m.locked.add('2889');
  for (const code of ['28','33','3340','29','27','36','2889']) {
    adjust(m,code,1786543123);
    assert.equal(budgetResult(m).spending,baseline.spending);
    assert.equal(m.values['2889'],m.base['2889']);
    assert.ok(Object.values(m.values).every(v => v >= 0 && Number.isSafeInteger(v)));
  }
  m.locked = new Set(m.rows.filter(r => r.title !== '29').map(r => r.code));
  adjust(m,'29',1);
  assert.equal(budgetResult(m).spending,baseline.spending);
});

test('link restores tax, spending and shock deltas without accepting forged values', () => {
  const state = { goals: new Set(['288931','110101']), choices: new Set(['110401','311077','322040']), shock:true };
  const result = challengeResult(year,state);
  assert.equal(result.gain,680);
  assert.equal(result.won,true);
  assert.equal(challengeResult(year,{...state,shock:false}).won,false);
  const link = sandboxLink(result.model);
  const restored = restoreBudget(year,new URLSearchParams(link.split('?')[1]).get('d'));
  assert.deepEqual(restored.values,result.model.values);
  for (const input of ['123456:1','1101:1,1101:2','1101:-999999999999','__proto__:1','2889:NaN'])
    assert.equal(restoreBudget(year,input),null);
});

test('every legal set of priorities can win after the shock', () => {
  const subset = (list,mask) => list.filter((_,i) => mask & (1 << i));
  for (let i=1;i<2**priorities.length;i++) {
    const goals = new Set(subset(priorities,i).map(p => p[0]));
    if (![2,3].includes(goals.size)) continue;
    let possible = false;
    for (let j=1;j<2**policies.length;j++) {
      const choices = new Set(subset(policies,j).map(p => p.id));
      if (challengeResult(year,{ goals, choices, shock:true }).won) { possible = true; break; }
    }
    assert.ok(possible,Array.from(goals).join(' '));
  }
});
