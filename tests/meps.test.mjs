import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { debateSpeeches, legislationForTerm, rollCalls, validateMEPs } from '../scripts/sync-meps.mjs';
import { generateMEPBrief } from '../scripts/mep-briefs.mjs';
import { inOffice, matchesRecord, memberStats, mepDirectory, officialRecords, sourceText, voteStats } from '../meps.js';

const member = { id: '1', startDate: '2024-07-16', endDate: '2024-11-30' };
const successor = { id: '2', startDate: '2024-12-01' };
const members = [member, successor, { id: '3', startDate: '2024-07-16' }];
const date = '2024-11-29';

test('adopted texts require issued official PDFs and a legislative resolution', () => {
  const identifier = 'TA-10-2024-1234';
  const version = lang => ({
    id: 'eli/' + lang, title: { [lang]: 'Text' },
    title_alternative: { [lang]: 'European Parliament legislative resolution 2024/0012(COD)' },
    is_embodied_by: [{ issued: date, is_exemplified_by: 'distribution/doc/' + identifier + '_' + lang + '.pdf' }]
  });
  const row = { identifier, parliamentary_term: 'org/ep-10', document_date: date, adopts: ['doc/A-10-2024-1234'],
    is_realized_by: [version('en'), version('fi'), { ...version('sv'), is_embodied_by: [] }] };
  const [law] = legislationForTerm([row]);
  assert.deepEqual(Object.keys(law.versions), ['en', 'fi']);
  assert.deepEqual(law.references, ['A10-1234/2024']);
  assert.equal(law.procedure, '2024/0012(COD)');
  row.is_realized_by[0].title_alternative.en = 'European Parliament resolution';
  assert.deepEqual(legislationForTerm([row]), []);
});

test('EU overviews require multilingual text and evidence from the source PDF', async () => {
  const law = { id: 'TA-10-2024-1234', versions: { en: { issued: date } } };
  const result = { brief: { fi: 'Päätös', sv: 'Beslut', en: 'Decision' }, tags: [], evidenceIds: ['page-1'] };
  const router = { complete: async () => result };
  const generate = () => generateMEPBrief(law, router, 'test', async () => [{ id: 'page-1', text: 'Resolution' }]);
  assert.equal((await generate()).issued, date);
  result.evidenceIds = ['page-2'];
  await assert.rejects(generate, /evidence/);
  delete result.brief.sv;
  await assert.rejects(generate, /translation/);
});

test('roll calls use recorded positions, keep unrecorded distinct and respect seat changes', () => {
  const vote = {
    activity_date: date, notation_votingId: '23', activity_label: { en: 'Amendment' },
    decision_method: 'def/ep-decision-methods/VOTE_ELECTRONIC_ROLLCALL',
    had_voter_abstention: ['person/1'], had_voter_intended_favor: ['person/1', 'person/3'],
    had_voter_against: ['person/999'], inverse_consists_of: ['agenda/5']
  };
  const { votes, subjects } = rollCalls(members, [vote, { ...vote, decision_method: 'VOTE_HAND' },
    { decision_method: vote.decision_method, decision_outcome: 'LAPSED' }],
    [{ id: 'agenda/5', activity_id: '5', activity_label: { fi: 'Aihe' } }]);
  assert.equal(votes.length, 1);
  assert.equal(subjects[votes[0].subject].fi, 'Aihe');
  assert.deepEqual(votes[0].counts, [0, 1, 1]);
  assert.deepEqual(votes[0].ballots, { 1: 'abstention' });
  assert.deepEqual(voteStats(votes[0], members).counts, [0, 0, 1, 1]);
  assert.equal(memberStats(successor, { votes, speeches: [] }).votes.length, 0);
  assert.equal(inOffice(member, '2024-11-30'), true);
  assert.equal(inOffice(member, '2024-12-01'), false);
  assert.throws(() => rollCalls(members, [{ ...vote, had_voter_favor: ['person/1'] }], []), /Invalid ballot/);
  assert.throws(() => rollCalls(members, [{ ...vote, had_voter_favor: ['person/2'] }], []), /Invalid ballot/);
});

test('speech import excludes written statements, machine translations, wrong speakers and later roles', () => {
  const event = {
    activity_id: 's1', activity_date: date, activity_label: { sv: 'Tal' },
    had_activity_type: 'ep/PLENARY_DEBATE_SPEECH',
    had_participation: { had_participant_person: ['person/1'] },
    recorded_in_a_realization_of: [{ 'api:xmlFragment': {
      en: '<from xml:lang="fi-t-en-mtec"><person refersTo="epdata:person/1"/></from><p>Translated</p>',
      fi: '<from xml:lang="fi"><person refersTo="epdata:person/1"/></from><p>Yksi &amp; kaksi</p><p><b>Kolme</b></p>'
    } }]
  };
  const speeches = debateSpeeches(member, [event, { ...event, activity_date: '2024-12-01' },
    { ...event, had_activity_type: 'ep/PLENARY_DEBATE_WRITTEN_STATEMENT' }, { ...event, had_participation: {} }]);
  assert.equal(speeches.length, 1);
  assert.equal(speeches[0].language, 'fi');
  assert.equal(speeches[0].text, 'Yksi & kaksi\n\nKolme');
  event.recorded_in_a_realization_of[0]['api:xmlFragment'].mul =
    '<from><person refersTo="epdata:person/1"/></from><p>Yksi</p><p>Two</p>';
  assert.equal(debateSpeeches(member, [event])[0].text, 'Yksi\n\nTwo');
  assert.equal(sourceText(speeches[0].title, 'en'), '');
  assert.equal(matchesRecord(speeches[0], [speeches[0].text], { q: 'KAKSI', speaker: '1', year: '2024' }), true);
  assert.equal(matchesRecord(speeches[0], [], { speaker: '2' }), false);
});

test('published EP snapshot has consistent mandates, source links, votes, transcripts and directory counts', async () => {
  const data = JSON.parse(await readFile(new URL('../data/meps.json', import.meta.url), 'utf8'));
  validateMEPs(data);
  const directory = mepDirectory(data);
  assert.equal(directory.members.filter(m => inOffice(m, directory.updated)).length, 15);
  assert.equal(directory.members.reduce((n, m) => n + m.speechCount, 0), data.speeches.length);
  assert.equal(directory.members.reduce((n, m) => n + m.recordedVotes, 0),
    data.votes.reduce((n, v) => n + Object.keys(v.ballots).length, 0));
  assert.ok(data.votes.every(v => !v.subject || data.subjects[v.subject]));
  assert.ok(data.speeches.some(s => s.language === 'fi' && s.text));
  assert.ok(JSON.stringify(directory).length < 100000);
  assert.throws(() => validateMEPs({ ...data, votes: data.votes.slice(1) }, data), /missing/);
});

test('only official records in the chosen language reach lists, totals, linked votes and briefs', () => {
  const vote = { id: '32', subject: 'a', date, label: { fi: 'A10-1234/2024' }, ballots: {} };
  const speech = { member: '1', language: 'fi', title: { fi: 'Puhe' }, text: 'Hei' };
  const fi = { title: 'Ehdotus', description: 'Päätös', issued: 'today' };
  const law = { id: 'x', references: ['A10-1234/2024'], date, versions: { fi, en: { issued: 'today' } } };
  const data = { members, subjects: { a: { fi: 'Asia', en: 'Topic' } },
    votes: [vote, { ...vote, label: { en: 'Vote' } }, { ...vote, subject: 'missing' }],
    speeches: [speech, { ...speech, language: 'mul' }, { ...speech, text: '' }, { ...speech, title: { sv: 'Tal' } }],
    legislation: [law, { ...law, versions: { fi: { ...fi, issued: '' } } }] };
  const selected = officialRecords(data, 'fi', { x: { issued: 'today', brief: { fi: 'Selitys' } } });
  assert.equal(mepDirectory(selected).voteCount, 1);
  assert.deepEqual(selected.speeches, [speech]);
  assert.equal(selected.legislation.length, 1);
  assert.deepEqual(selected.legislation[0].voteIds, ['32']);
  assert.equal(selected.legislation[0].overview, 'Selitys');
  assert.equal(officialRecords(data, 'fi', { x: { issued: 'old', brief: { fi: 'Vanha' } } }).legislation[0].overview, undefined);
  assert.equal(officialRecords(data, 'sv').legislation.length, 0);
});
