import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { previewRecords } from '../scripts/vaa/records.mjs';
import { agreement, compareVotes, groupPosition, policyShares, shuffled } from '../vaa/preview/model.js';
import { topics } from '../vaa/preview/policies.js';
import { authors, programmes } from '../vaa/preview/reveal.js';
import { chamber } from '../vaa/preview/results.js';
import { copy } from '../vaa/preview/copy.js';
import { questionOverview } from '../vote-match-overviews.js';
import { questionCards, quizVoteIds } from '../vote-match-questions.js';

test('preview records retain every official count and reject unrelated or duplicated ballots', async () => {
  const snapshot = JSON.parse(await readFile(new URL('../data/parliament.json', import.meta.url), 'utf8'));
  const records = previewRecords(snapshot);
  assert.deepEqual(records.map(r => r.id), quizVoteIds);
  for (const { id, entries, totals } of records) {
    const marks = chamber(totals,copy.fi);
    assert.equal((marks.match(/<g transform/g) ?? []).length,entries.length,id);
    for (const [choice, count] of Object.entries(totals)) {
      assert.equal(marks.split('class="mark-' + choice + '"').length - 2, count, id);
    }
  }
  const vote = snapshot.votes.find(v => v.id === records[0].id);
  vote.isAmendment = true;
  assert.throws(() => previewRecords(snapshot), /Unexpected vote type/);
  vote.isAmendment = false;
  const row = snapshot.ballots.find(b => b[0] === records[0].id);
  snapshot.ballots.push(row);
  assert.throws(() => previewRecords(snapshot), /Invalid ballot/);
  snapshot.votes.find(v => v.id === records[0].id).document = 'other';
  assert.throws(() => previewRecords(snapshot), /mismatch/);
});

test('neutral is scored, skipped is excluded and split groups retain abstentions', () => {
  assert.equal(agreement({ choice: 0 },0),1);
  assert.equal(agreement({ choice: 0 },1),.5);
  assert.equal(agreement({ choice:'skip' },1),null);
  assert.equal(agreement({ choice:1 },null),null);
  assert.equal(groupPosition({ yes:3, no:1, abstain:1, absent:3 }),.4);
  assert.equal(groupPosition({ yes:0, no:0, abstain:0, absent:3 }),null);
});

test('votes use historical groups and recalculate weighted scores and coverage', () => {
  const records = ['yes','no','abstain','absent'].map((choice,i) => ({ id:String(i), entries:[
    { id:'alice', name:'Alice', party:i === 3 ? 'b' : 'a', choice },
    { id:'otto', name:'Otto', party:'a', choice:'yes' }
  ] }));
  const answers = Object.fromEntries(records.map(({id}) => [id, { choice:1, weight:1 }]));
  answers[0].weight = 2;
  const { groups, members } = compareVotes(records, answers);
  const alice = members.find(m => m.id === 'alice');
  assert.equal(alice.pct,62.5);
  assert.equal(alice.compared,3);
  assert.equal(groups.find(g => g.id === 'a').pct,85);
  assert.equal(groups.find(g => g.id === 'b').pct,null);
  assert.equal(alice.votes['3'].party,'b');
  answers[0].choice = 'skip';
  assert.equal(compareVotes(records, answers).members.find(m => m.id === 'alice').pct,null);
});

test('each 2023 topic has distinct anonymous proposals with verifiable sources in the reveal', async () => {
  const snapshot = JSON.parse(await readFile(new URL('../data/programmes.json', import.meta.url),'utf8'));
  const ids = topics.flatMap(topic => topic.options.map(option => option.id));
  assert.equal(new Set(ids).size,ids.length);
  for (const topic of topics) {
    const order = shuffled(topic.options, () => 0);
    assert.notDeepEqual(order,topic.options);
    assert.deepEqual(new Set(order),new Set(topic.options));
    assert.equal(new Set(order.map(option => authors[option.id].party)).size,order.length);
    for (const option of order) {
      assert.deepEqual(Object.keys(option),['id','fi','sv']);
      const { party, passage } = authors[option.id];
      assert.ok(passage && option.fi && option.sv);
      assert.ok(snapshot.parties.find(p => p.code === party).programmes
        .some(p => p.year === 2023 && p.url === programmes[party].url));
    }
  }
});

test('policy weights exclude skipped and none, and never leak a deselected topic', () => {
  const answers = { school:{ choice:'b17', weight:2 }, energy:{ choice:'none_of_these', weight:2 }, tax:{ choice:'skip', weight:1 } };
  assert.deepEqual(policyShares(topics,answers,authors),{ weights:{vas:2},total:2,none:1,skipped:1 });
  assert.equal(policyShares(topics.slice(1),answers,authors).total,0);
  answers.tax = { choice:'f04', weight:1 };
  assert.equal(policyShares(topics,answers,authors).total,3);
  answers.tax.choice = 'b17';
  assert.throws(() => policyShares(topics,answers,authors), /Unrelated/);
});

test('every question has a short, localized, initially closed overview with direct news links', () => {
  const summaries = new Set();
  for (const lang of ['fi', 'sv', 'en']) {
    const { questions } = questionCards(lang);
    assert.deepEqual(questions.map(q => q.id), quizVoteIds);
    for (const question of questions) {
      const html = questionOverview(question, lang);
      assert.match(html, /^<details class="vm-overview">\s*<summary>/u);
      const body = html.match(/<p>([^<]+)<\/p>/u)?.[1];
      assert.ok(body && body.split(/\s+/u).length <= 60, question.id);
      assert.ok(!summaries.has(body), question.id);
      summaries.add(body);
      const links = [...html.matchAll(/<a href="([^"]+)" hreflang="(?:fi|sv|en)" target="_blank" rel="noopener noreferrer">/gu)];
      const urls = new Set(links.map(match => match[1]));
      assert.ok(urls.size >= 2, question.id);
      for (const url of urls) {
        assert.equal(new URL(url).protocol, 'https:');
        assert.notEqual(new URL(url).pathname, '/');
      }
      assert.ok([...urls].some(url => ['yle.fi', 'moottori.fi', 'www.maaseuduntulevaisuus.fi'].includes(new URL(url).hostname)));
    }
  }
  assert.equal(questionOverview({ id: 'unreviewed' }, 'fi'), '');
});
