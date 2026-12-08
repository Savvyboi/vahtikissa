import assert from 'node:assert/strict';
import { test } from 'node:test';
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
