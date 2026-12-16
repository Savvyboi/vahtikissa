import test from 'node:test';
import assert from 'node:assert/strict';
import { relationshipNavigation } from '../relationship-navigation.js';

test('network navigation distinguishes the dashboard, advanced map and analyses in every language', () => {
  for (const lang of ['fi', 'sv', 'en']) {
    for (const active of ['dashboard', 'map', 'analysis']) {
      const html = relationshipNavigation(lang, active);
      assert.equal((html.match(/<a /gu) || []).length, 3);
      assert.equal((html.match(/aria-current="page"/gu) || []).length, 1);
      const destination = {dashboard:'#/relationships',map:'#/relationships?feature=transparency',analysis:'#/relationships?feature=vote-neighbours'}[active];
      assert.ok(html.includes(`href="${destination}" aria-current="page"`));
      assert.ok(!html.includes('↗'), 'Same-app navigation does not suggest an external destination');
    }
  }
});
