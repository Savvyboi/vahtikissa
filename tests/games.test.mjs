import assert from 'node:assert/strict';
import test from 'node:test';
import { politicalQuiz, politicalQuizStages } from '../political-quiz-content.js';
import { questionsPerEvent, stages, triathlonQuestions } from '../triathlon-content.js';

function assertQuestionBank(questions, stageCounts) {
  const actual = questions.map(question => question.stage);
  const expected = Object.entries(stageCounts).flatMap(([stage, count]) => Array(count).fill(stage));
  assert.deepEqual(actual, expected);
  assert.equal(new Set(questions.map(question => question.id)).size, questions.length);
  for (const question of questions) {
    const optionIds = question.options.map(option => option.id);
    assert.equal(new Set(optionIds).size, optionIds.length, question.id);
    assert(optionIds.includes(question.correct), question.id);
    for (const copy of [question.prompt, question.explanation, ...question.options.map(option => option.label)]) {
      assert.equal(copy.length, 3, question.id);
      assert(copy.every(value => typeof value === 'string' && value.trim()), question.id);
    }
    const sources = question.sources ?? [question.source];
    assert(sources.length && sources.every(source => /^(#\/|https:\/\/)/u.test(source?.href)), question.id);
  }
}

test('the perusvisa has 24 sourced questions, eight in each of the three sections', () => {
  assertQuestionBank(politicalQuiz, Object.fromEntries(politicalQuizStages.map(stage => [stage.id, 8])));
});

test('the triathlon has 12 questions and keeps their order and choices across languages', () => {
  assert.equal(questionsPerEvent, 4);
  const draft = {};
  const fi = triathlonQuestions(draft, 'fi');
  assertQuestionBank(fi, Object.fromEntries(stages.map(stage => [stage.id, 4])));
  assert(fi.some(question => question.id === 'mp-count' && question.correct === '200'));
  assert(fi.some(question => question.id === 'election-cycle' && question.correct === '4'));
  const snapshot = questions => questions.map(question => ({
    id: question.id, correct: question.correct, options: question.options.map(option => option.id),
  }));
  for (const lang of ['sv', 'en']) assert.deepEqual(snapshot(triathlonQuestions(draft, lang)), snapshot(fi));
});

test('a saved three-question-per-event deck is replaced with the expanded triathlon', () => {
  const draft = {};
  triathlonQuestions(draft, 'fi');
  for (const key of ['partyRecords', 'civics', 'speeches']) draft[key] = draft[key].slice(0, 3);
  assertQuestionBank(triathlonQuestions(draft, 'fi'), { party: 4, civics: 4, speech: 4 });
});
