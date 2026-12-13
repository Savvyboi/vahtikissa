import assert from 'node:assert/strict';
import { test } from 'node:test';
import { playableBudgetYear } from '../budget-challenge-app.js';
import { spendingScenario } from '../budget-game-app.js';

test('budget game keeps net borrowing and debt interest outside the available cuts', () => {
  const year = {
    income: [{ budget: 120, children: [{ code: '150301', budget: 30 }] }],
    expense: [{ code: '28', budget: 100 }, { code: '36', budget: 20 }]
  };
  const game = spendingScenario(year, new Map([['28', 50], ['36', 100]]));
  assert.deepEqual({ ...game, cuts: [...game.cuts] }, {
    cuts: [['28', 50]], savings: 50, baseline: -30, revenue: 90, spending: 70, balance: 20
  });
  assert.equal(spendingScenario(year, new Map([['28', 999]])).savings, 100);
});

test('budget challenge skips incomplete years when choosing the most recent playable budget', () => {
  const complete = {
    year: 2026,
    income: [{ code: '11', budget: 35_000_000_000 }],
    expense: ['27', '29', '30', '31', '32', '33', '35', '36'].map(code => ({ code, budget: 4_000_000_000 }))
  };
  const incomplete = [
    { ...complete, year: 2029, expense: {} },
    { ...complete, year: 2028, income: [] },
    { ...complete, year: 2027, income: [{ code: '11', budget: null }] }
  ];
  assert.equal(playableBudgetYear({ years: [complete, ...incomplete] }), complete);
  assert.equal(playableBudgetYear({ years: incomplete }), undefined);
});
