import { execFile } from 'node:child_process';
import { readFile, rename, writeFile } from 'node:fs/promises';
import { promisify } from 'node:util';

const curl = promisify(execFile);
const source = 'https://old-vaalikone.yle.fi/vaalikone/eduskuntavaalit2023/api/public/constituencies';
const file = name => new URL('../data/' + name + '.json', import.meta.url);
const read = async name => JSON.parse(await readFile(file(name), 'utf8'));
const normalize = value => String(value).normalize('NFC').trim().replace(/\s+/g, ' ').toLocaleLowerCase('fi');
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));

async function get(path) {
  const { stdout } = await curl('curl', ['--fail', '--silent', '--show-error', '--max-time', '20', '--retry', '2', source + path], { maxBuffer: 8 * 1024 * 1024 });
  return JSON.parse(stdout);
}

const [election, parliament, evidence] = await Promise.all(['elections-2023', 'parliament', 'promise-evidence'].map(read));
const selectedQuestions = evidence.comparisons.map(item => item.questionId);
const questions = (await get('/3/questions')).flatMap(category => category.questions)
  .filter(question => selectedQuestions.includes(question.id) && !question.hidden && question.type === 'ONE_TO_FIVE')
  .map(question => ({
    id: question.id,
    text: { fi: question.text_fi.split('\n')[0].trim(), sv: question.text_sv?.split('\n')[0].trim(), en: question.text_en?.split('\n')[0].trim() }
  }));
if (new Set(questions.map(question => question.id)).size !== selectedQuestions.length) {
  throw new Error('A reviewed Yle question is missing or has changed type.');
}

const membersByName = Map.groupBy(parliament.members, member => normalize(member.lastName + ' ' + member.firstName));
const candidatesByDistrict = Map.groupBy(election.candidates, candidate => Number(candidate.districtCode.slice(0, 2)));
const candidates = [];
for (const [districtId, elected] of candidatesByDistrict) {
  // Yle's national questionnaire has no Åland district.
  if (districtId === 5) continue;
  const roster = await get('/' + districtId + '/candidates');
  if (!Array.isArray(roster) || !roster.length) throw new Error('Yle did not return a district roster.');
  const rosterByNumber = Map.groupBy(roster, candidate => candidate.election_number);
  for (const candidate of elected) {
    const members = membersByName.get(normalize(candidate.name));
    const records = rosterByNumber.get(Number(candidate.id.slice(-3)));
    if (members?.length !== 1 || records?.length !== 1) continue;
    const record = records[0];
    if (record.constituency_id !== districtId || normalize(record.last_name + ' ' + record.first_name) !== normalize(candidate.name)) continue;
    candidates.push({ districtId, candidateId: record.id, number: record.election_number, mpId: members[0].id });
  }
}

const entries = [];
// Limit concurrent requests to small batches and allow the public archive time between them.
for (let index = 0; index < candidates.length; index += 3) {
  const batch = await Promise.all(candidates.slice(index, index + 3).map(async candidate => {
    const row = await get('/' + candidate.districtId + '/candidates/' + candidate.candidateId);
    if (row.id !== candidate.candidateId || row.election_number !== candidate.number || row.constituency_id !== candidate.districtId) {
      throw new Error('Yle candidate identity differs from its district roster.');
    }
    const answers = Object.fromEntries(selectedQuestions.flatMap(id => {
      const score = row.answers?.[id]?.answer;
      return [1, 2, 4, 5].includes(score) ? [[id, score]] : [];
    }));
    return { ...candidate, answers };
  }));
  entries.push(...batch);
  if (index + 3 < candidates.length) await pause(500);
}

const result = {
  schemaVersion: 1,
  source,
  attribution: 'Yle, eduskuntavaalit 2023',
  elected: election.candidates.length,
  questions,
  entries: entries.sort((a, b) => Number(a.mpId) - Number(b.mpId))
};
if (new Set(entries.map(entry => entry.mpId)).size !== entries.length) {
  throw new Error('More than one Yle candidate matched a Parliament member.');
}
const target = file('promise-answers');
const temporary = new URL(`promise-answers.json.${process.pid}.tmp`, target);
await writeFile(temporary, JSON.stringify(result, null, 2) + '\n');
await rename(temporary, target);
console.log('Linked ' + entries.length + ' elected candidates. ' + entries.filter(entry => Object.keys(entry.answers).length).length + ' have reviewed answers.');
