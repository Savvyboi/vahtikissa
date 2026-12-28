import { readFile } from 'node:fs/promises';
import { validateRollCalls } from './lib.mjs';
import { STOPWORD_VERSION, STOPWORDS, PARLIAMENT_GENERIC_WORDS } from '../speech-research.js';

const path = new URL('../data/parliament.json', import.meta.url);
let data;
let speechTextChunks;
let speechSearchIndex;
let speechAnalytics;
let committeeIndex;
try {
  data = JSON.parse(await readFile(path, 'utf8'));
  const chunkCount = Math.max(...data.speeches.map(speech => speech.textChunk)) + 1;
  speechTextChunks = await Promise.all(Array.from({ length: chunkCount }, (_, index) => readFile(new URL(`../data/speech-texts-${index}.json`, import.meta.url), 'utf8').then(JSON.parse)));
  speechSearchIndex = JSON.parse(await readFile(new URL('../data/speech-search.json', import.meta.url), 'utf8'));
  speechAnalytics = JSON.parse(await readFile(new URL('../data/speech-analytics.json', import.meta.url), 'utf8'));
  committeeIndex = JSON.parse(await readFile(new URL('../data/committee-index.json', import.meta.url), 'utf8'));
} catch (error) {
  console.error(`Invalid or missing generated data: ${error.message}`);
  process.exit(1);
}
for (const key of ['votes', 'ballots', 'speeches', 'members', 'sessions', 'legislation', 'parties']) {
  if (!Array.isArray(data[key])) throw new Error(`data.${key} must be an array`);
}
if (data.metadata?.startDate !== '2023-04-02') throw new Error('Unexpected data start date');
validateRollCalls(data);
if (data.votes.some(vote => String(vote.date).slice(0, 10) < data.metadata.startDate)) throw new Error('Vote before configured start date');
if (data.metadata.counts.votes !== data.votes.length || data.metadata.counts.ballots !== data.ballots.length) throw new Error('Metadata counts do not match collections');
for (const key of ['speeches','members','sessions','legislation','parties']) if (data.metadata.counts[key] !== data[key].length) throw new Error('Metadata count mismatch: ' + key);
const sessions = new Map(data.sessions.map(session => [session.id, session]));
const speechCounts = new Map();
for (const speech of data.speeches) {
  if (!sessions.has(speech.session)) throw new Error('Missing session for speech: ' + speech.id);
  speechCounts.set(speech.session, (speechCounts.get(speech.session) || 0) + 1);
}
for (const session of data.sessions) if (session.speechCount !== (speechCounts.get(session.id) || 0)) throw new Error('Session speech count mismatch: ' + session.id);
for (const vote of data.votes) if (!sessions.get(vote.year + '-' + vote.sessionNumber)?.voteIds.includes(vote.id)) throw new Error('Missing session for vote: ' + vote.id);
if (data.metadata.latest?.vote !== data.votes[0]?.date || data.metadata.latest?.speech !== data.speeches[0]?.date) throw new Error('Latest record dates do not match the snapshot');
const speechTexts = Object.assign({}, ...speechTextChunks);
if (Object.keys(speechTexts).length !== data.speeches.length || data.speeches.some(speech => !(speech.id in speechTexts))) throw new Error('Full speech text collection does not match speech metadata');
if (!Object.values(speechTexts).some(text => text.length > 1200)) throw new Error('Full speech texts are missing');
if (!Array.isArray(speechSearchIndex) || speechSearchIndex.length !== 2 || !Array.isArray(speechSearchIndex[0]) || !Array.isArray(speechSearchIndex[1]) || speechSearchIndex[1].length !== data.speeches.length) throw new Error('Speech search index does not match speech metadata');
if (!speechAnalytics.topics?.all?.members?.length || !speechAnalytics.topics?.all?.parties?.length || !Object.keys(speechAnalytics.topics).includes('economy')) throw new Error('Speech analytics are missing or incomplete');
if (!committeeIndex.matters || !Object.values(committeeIndex.matters).some(committees => Array.isArray(committees) && committees.some(item => item.id && item.name))) throw new Error('Committee index is missing or incomplete');
if (!data.speeches.some(speech => speech.agendaSv)) throw new Error('Swedish speech metadata is missing');
if (!data.legislation.some(matter => matter.titleSv && matter.stagesSv?.length)) throw new Error('Swedish parliamentary matter metadata is missing');
const [budget, election, influence] = await Promise.all([
  readFile(new URL('../data/budget.json', import.meta.url), 'utf8').then(JSON.parse),
  readFile(new URL('../data/elections-2023.json', import.meta.url), 'utf8').then(JSON.parse),
  readFile(new URL('../data/influence.json', import.meta.url), 'utf8').then(JSON.parse)
]);
const memberIds = new Set(data.members.map(member => member.id));
const targetIds = new Set(influence.targets.map(target => target.id));
for (const key of ['gifts', 'interests', 'targets', 'lobbying']) {
  if (new Set(influence[key].map(row => row.id)).size !== influence[key].length ||
      influence[key].some(row => !row.id)) throw new Error('Missing or duplicate disclosure ID: ' + key);
}
for (const row of [...influence.gifts, ...influence.interests]) {
  if (!memberIds.has(row.mpId) || !row.id.startsWith(row.mpId + '-')) throw new Error('Invalid disclosure owner: ' + row.id);
}
for (const row of influence.lobbying) {
  if (!row.diaryNumber || !row.targetIds.length || row.targetIds.some(id => !targetIds.has(id))) {
    throw new Error('Unresolved register record: ' + row.id);
  }
}
for (const target of influence.targets) {
  if (target.mpId && !memberIds.has(String(target.mpId))) throw new Error('Unknown parliamentary ID for target ' + target.id);
}
if (!Array.isArray(budget.years) || !budget.years.some(item => item.year === 2020) || budget.years.some(item => !item.income?.length || !item.expense?.length)) throw new Error('Budget data must contain complete annual income and expense views from 2020');
if (!budget.years.some(item => item.expense.some(group => group.name?.sv))) throw new Error('Swedish budget headings are missing');
if (election.metadata?.year !== 2023 || election.summary?.seats !== 200 || election.candidates?.length !== 200) throw new Error('The 2023 election data must contain all 200 elected candidates');
if (!election.parties?.some(item => item.name?.fi && item.name?.sv) || !election.districts?.some(item => item.name?.fi && item.name?.sv)) throw new Error('Bilingual election labels are missing');
if (!Array.isArray(influence.gifts) || !influence.gifts.some(item => item.donor && item.mpName) || !Array.isArray(influence.interests) || !influence.interests.some(item => item.mpName && item.category && item.description) || !Array.isArray(influence.targets) || !influence.targets.some(item => item.fi && item.sv) || !Array.isArray(influence.lobbying) || !influence.lobbying.some(item => item.targetIds?.length)) throw new Error('Interest, gift or lobbying data is missing');
console.log(`Validated ${data.votes.length} votes, ${data.ballots.length} ballots, ${data.speeches.length} complete speeches, ${Object.keys(committeeIndex.matters).length} committee assignments, ${budget.years.length} budgets, ${election.candidates.length} elected candidates, ${influence.interests.length} interest/income declarations, ${influence.gifts.length} gifts and ${influence.counts.lobbying} lobbying contacts in ${influence.lobbying.length} topics.`);

const programmes = JSON.parse(await readFile(new URL('../data/programmes.json', import.meta.url), 'utf8'));
if (!programmes.metadata?.generatedAt || !programmes.parties?.length || programmes.parties.some(party => !party.seats || !party.programmes?.length || party.programmes.some(p => !/^https:\/\/www\.fsd\.tuni\.fi\/pohtiva\/ohjelmalistat\/[A-Z]+\/\d+$/.test(p.url) || !p.title || !p.year || !['FI','SV','EN'].includes(p.language)))) throw new Error('Invalid parliamentary party programmes');
console.log('Validated '+programmes.parties.length+' parliamentary programme listings.');

const wordclouds = JSON.parse(await readFile(new URL('../data/speech-wordclouds.json',import.meta.url),'utf8'));
const profiles = JSON.parse(await readFile(new URL('../data/member-profiles.json',import.meta.url),'utf8'));
if(wordclouds.generatedAt!==data.metadata.generatedAt || wordclouds.method?.stopwords!==STOPWORD_VERSION || wordclouds.method?.ranking!=='sqrt-count-log2-relative-frequency-speaker-specificity')throw new Error('Word clouds do not match the speech snapshot or stopword version');
for(const member of data.members){
  const cloud=wordclouds.members?.[member.id],profile=profiles.members?.[member.id];
  if(!cloud || cloud.speeches!==data.speeches.filter(speech=>speech.mpId===member.id).length || !Array.isArray(cloud.terms) || cloud.terms.some(term=>!term.word || !Number.isInteger(term.count) || term.count<1 || term.speeches<1 || term.speeches>cloud.speeches || term.count<term.speeches || !Number.isInteger(term.days) || term.days<1 || term.days>term.speeches || STOPWORDS.has(term.word) || PARLIAMENT_GENERIC_WORDS.has(term.word) || !Number.isFinite(term.score) || term.score<=0 || !Number.isFinite(term.relativeFrequency) || term.corpusCount<term.count || (cloud.speeches>=5 && (term.count<3 || term.speeches<2)) || (cloud.speeches>=20 && (term.count<5 || term.speeches<3 || term.days<3))))throw new Error('Invalid MP word cloud: '+member.id);
  if(!profile || profile.id!==member.id || profile.sourceUrl!=='https://api.eduskunta.fi/api/v1/kansanedustajat/'+encodeURIComponent(member.id) || !Array.isArray(profile.education) || !Array.isArray(profile.committees))throw new Error('Missing or invalid official MP profile: '+member.id);
}
if(!profiles.metadata?.generatedAt || !Object.values(profiles.members).some(p=>p.education.length && p.committees.length))throw new Error('Official MP profile source metadata or content is missing');
console.log('Validated '+data.members.length+' official MP profiles and synchronized word clouds.');

const contacts=JSON.parse(await readFile(new URL('../data/member-contacts.json',import.meta.url),'utf8'));
if(!contacts.metadata?.generatedAt || !Object.keys(contacts.members||{}).length)throw new Error('Official directory contact metadata is missing');
for(const [id,contact] of Object.entries(contacts.members)){
  if(contact.pageUrl!=='https://www.eduskunta.fi/fi/kansanedustajat-ja-toimielimet/kansanedustajat/'+encodeURIComponent(id) || !Array.isArray(contact.assistants) || contact.assistants.some(a=>!a.name || typeof a.email!=='string' || typeof a.phone!=='string' || typeof a.mobile!=='string'))throw new Error('Invalid directory contacts: '+id);
}
console.log('Validated official directory contacts for '+Object.keys(contacts.members).length+' MPs.');
