import { readFile } from 'node:fs/promises';
import { helsinkiDay } from '../../app-utils.js';

const DATA = new URL('../../data/', import.meta.url);
const topics = JSON.parse(await readFile(new URL('../config/topics.json', import.meta.url), 'utf8'));
const topicByStem = new Map(topics.flatMap(({ id, stems }) => stems.map(stem => [stem, id])));
const escapedStems = [...topicByStem.keys()].sort((a, b) => b.length - a.length)
  .map(stem => stem.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
const stemPattern = new RegExp(`(?<![\\p{L}\\p{M}\\p{N}])(${escapedStems.join('|')})[\\p{L}\\p{M}\\p{N}]*`, 'gu');
const keyVotesPerTopic = 3;
const voteChoices = new Set(['yes', 'no', 'abstain', 'absent']);

const readJSON = async (url) => JSON.parse(await readFile(url, 'utf8'));
const loadSpeechChunk = chunk => readJSON(new URL(`speech-texts-${chunk}.json`, DATA));
async function loadSignatories() {
  try {
    return await readJSON(new URL('rhetoric-signatories.json', DATA));
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    return {};
  }
}

function stemCounts(text) {
  const counts = new Map();
  for (const [, stem] of text.normalize('NFC').toLocaleLowerCase('fi').matchAll(stemPattern)) {
    counts.set(stem, (counts.get(stem) || 0) + 1);
  }
  return counts;
}

function weightByDocumentFrequency(documents) {
  const idf = new Map([...topicByStem.keys()].map(stem => [stem, 0]));
  for (const { stems } of documents) {
    for (const stem of stems.keys()) idf.set(stem, idf.get(stem) + 1);
  }
  for (const [stem, frequency] of idf) idf.set(stem, Math.log((documents.length + 1) / (frequency + 1)) + 1);
  return idf;
}

function topicScores(stems, idf) {
  const scores = new Map();
  for (const [stem, count] of stems) {
    const topic = topicByStem.get(stem);
    scores.set(topic, (scores.get(topic) || 0) + Math.log1p(count) * idf.get(stem));
  }
  return [...scores].sort(([idA, a], [idB, b]) => b - a || idA.localeCompare(idB)).map(([id]) => id);
}

function emptyActivity() {
  return { kk: 0, taa: 0, taa_approved: 0, taa_rejected: 0, months: new Map() };
}

function trackActivity(activity, type, outcome, month) {
  activity[type]++;
  if (outcome) activity[outcome]++;
  if (month) {
    if (!activity.months.has(month)) activity.months.set(month, { month, kk: 0, taa: 0 });
    activity.months.get(month)[type]++;
  }
}

function finishActivity({ kk, taa, taa_approved, taa_rejected, months }) {
  const decided = taa_approved + taa_rejected;
  return {
    kk_count: kk, taa_count: taa, taa_approved_count: taa_approved, taa_rejected_count: taa_rejected,
    taa_approval_pct: decided ? 100 * taa_approved / decided : null,
    months: [...months.values()].sort((a, b) => a.month.localeCompare(b.month))
  };
}

function isPassageVote(vote) {
  return /^HE \d+\/\d{4} vp$/u.test(vote.document)
    && /\btoinen\b.{0,30}käsittely/iu.test(vote.stage || '')
    && /^(?:(?:\d+\.(?:\s+ja\s+\d+\.)?\s+)?lakiehdotu\p{L}*(?:\s+\d+)?[,.:]?\s+)?hyväksyminen(?:\s+jaa)?\s*[/,]\s*(?:\d+\.\s+lakiehdotuksen\s+)?hylkääminen(?:\s+ei)?$/iu.test(vote.question?.trim() || '');
}

function attachVotes(parliament, profiles, idf) {
  const candidateVotes = new Map();
  for (const vote of parliament.votes || []) {
    if (!isPassageVote(vote)) continue;
    const topicIds = topicScores(stemCounts([vote.title, vote.titleSv].filter(Boolean).join(' ')), idf).slice(0, 3);
    if (topicIds.length) candidateVotes.set(String(vote.id), { vote, topicIds });
  }
  const votesByMember = new Map();
  for (const ballot of parliament.ballots || []) {
    const [voteId, mpId, , choice] = Array.isArray(ballot) ? ballot : [ballot.voteId, ballot.mpId, ballot.party, ballot.choice];
    const subject = candidateVotes.get(String(voteId));
    const id = String(mpId);
    if (!subject || !voteChoices.has(choice) || !profiles.has(id)) continue;
    if (!votesByMember.has(id)) votesByMember.set(id, []);
    votesByMember.get(id).push({ ...subject, choice });
  }
  for (const profile of profiles.values()) {
    const votes = (votesByMember.get(profile.mp_id) || []).sort((a, b) =>
      Date.parse(b.vote.date) - Date.parse(a.vote.date) || String(b.vote.id).localeCompare(String(a.vote.id), 'fi', { numeric: true })
    );
    for (const topic of profile.top_topics) {
      const selectedMatters = new Set();
      for (const { vote, topicIds, choice } of votes) {
        if (!topicIds.includes(topic.topic_id) || selectedMatters.has(vote.document)) continue;
        selectedMatters.add(vote.document);
        topic.key_votes.push({ vote_id: String(vote.id), matter_id: vote.document, title: vote.title || vote.titleSv, date: vote.date, vote: choice });
        if (topic.key_votes.length === keyVotesPerTopic) break;
      }
    }
  }
}

export async function buildRhetoric(parliament, options = {}) {
  const loadChunk = options.loadChunk ?? loadSpeechChunk;
  const signatories = options.signatories ?? await loadSignatories();
  const membersById = new Map((parliament.members || []).map(member => [String(member.id), member]));
  const profiles = new Map([...membersById.keys()].map(id => [id, {
    mp_id: id, total_speeches: 0, speeches_with_text: 0, total_words: 0,
    activity: emptyActivity(), topics: new Map()
  }]));
  const documents = [];
  const speechesByChunk = new Map();
  let firstSpeech = '';
  let lastSpeech = '';
  for (const speech of parliament.speeches || []) {
    const profile = profiles.get(String(speech.mpId));
    if (!profile) continue;
    profile.total_speeches++;
    const day = helsinkiDay(speech.date);
    if (day && (!firstSpeech || day < firstSpeech)) firstSpeech = day;
    if (day > lastSpeech) lastSpeech = day;
    const chunk = speech.text ? null : speech.textChunk;
    if (!speechesByChunk.has(chunk)) speechesByChunk.set(chunk, []);
    speechesByChunk.get(chunk).push(speech);
  }
  for (const [chunk, speeches] of speechesByChunk) {
    const texts = Number.isInteger(chunk) ? await loadChunk(chunk) : {};
    for (const speech of speeches) {
      const text = speech.text || texts[speech.id];
      if (!text?.trim()) continue;
      const profile = profiles.get(String(speech.mpId));
      profile.speeches_with_text++;
      profile.total_words += (text.match(/[\p{L}\p{N}]+/gu) || []).length;
      documents.push({ memberIds: [profile.mp_id], type: 'speeches', stems: stemCounts(text) });
    }
  }

  const initiatives = emptyActivity();
  const attributed = { kk: 0, taa: 0, kk_by_party: 0, taa_by_party: 0 };
  const partyActivity = new Map();
  let firstInitiative = '';
  let lastInitiative = '';
  for (const matter of parliament.legislation || []) {
    const type = /^(KK|TAA) \d+\/\d{4} vp$/u.exec(matter.id)?.[1]?.toLowerCase();
    if (!type) continue;
    const day = helsinkiDay(matter.firstDate);
    const month = day.slice(0, 7);
    if (day && (!firstInitiative || day < firstInitiative)) firstInitiative = day;
    if (day > lastInitiative) lastInitiative = day;
    const outcome = type === 'taa' && /^Hyväksytty(?:\s|$)/u.test(matter.decision) ? 'taa_approved'
      : type === 'taa' && matter.decision === 'Hylätty' ? 'taa_rejected' : null;
    trackActivity(initiatives, type, outcome, month);
    const people = matter.firstSignatories?.length ? matter.firstSignatories : signatories.matters?.[matter.id] || [];
    const memberIds = [...new Set(people.map(person => String(person.mpId ?? '')).filter(id => /^\d+$/u.test(id)))];
    const parties = [...new Set(people.map(person => person.party).filter(Boolean))];
    if (memberIds.length) attributed[type]++;
    if (parties.length) attributed[`${type}_by_party`]++;
    for (const id of memberIds) {
      const profile = profiles.get(id);
      if (profile) trackActivity(profile.activity, type, outcome, month);
    }
    for (const party of parties) {
      if (!partyActivity.has(party)) partyActivity.set(party, emptyActivity());
      trackActivity(partyActivity.get(party), type, outcome, month);
    }
    const title = [matter.title, matter.titleSv].filter(Boolean).join(' ');
    if (type === 'kk' && title) documents.push({ memberIds, type: 'questions', stems: stemCounts(title) });
  }

  const idf = weightByDocumentFrequency(documents);
  for (const { memberIds, type, stems } of documents) {
    const [topicId] = topicScores(stems, idf);
    if (!topicId) continue;
    for (const id of memberIds) {
      const profile = profiles.get(id);
      if (!profile) continue;
      if (!profile.topics.has(topicId)) profile.topics.set(topicId, { speeches: 0, questions: 0 });
      profile.topics.get(topicId)[type]++;
    }
  }
  const topicsById = new Map(topics.map(topic => [topic.id, topic.label]));
  for (const profile of profiles.values()) {
    profile.top_topics = [...profile.topics].sort(([idA, a], [idB, b]) =>
      b.speeches - a.speeches || b.questions - a.questions || idA.localeCompare(idB))
      .slice(0, 3).map(([id, counts]) => ({
        topic_id: id, topic_label: topicsById.get(id),
        speech_count: counts.speeches, kk_count: counts.questions,
        speech_share_pct: profile.speeches_with_text ? 100 * counts.speeches / profile.speeches_with_text : null,
        key_votes: []
      }));
  }
  attachVotes(parliament, profiles, idf);

  return {
    version: 1,
    coverage: {
      firstSpeech, lastSpeech, firstInitiative, lastInitiative, attributed,
      snapshotAt: parliament.metadata?.generatedAt || '',
      signatoriesRetrievedAt: signatories.retrievedAt || ''
    },
    initiatives: finishActivity(initiatives),
    parties: [...partyActivity].sort(([a], [b]) => a.localeCompare(b)).map(([party, activity]) => ({ party, ...finishActivity(activity) })),
    members: [...profiles.values()].map(({ activity, topics: _topics, ...profile }) => ({ ...profile, ...finishActivity(activity) })),
    topics: topics.map(topic => ({
      topic_id: topic.id, topic_label: topic.label,
      top_speakers: [...profiles.values()].map(profile => ({
        mp_id: profile.mp_id, speech_count: profile.topics.get(topic.id)?.speeches || 0
      })).filter(row => row.speech_count).sort((a, b) => b.speech_count - a.speech_count || a.mp_id.localeCompare(b.mp_id)).slice(0, 10)
    }))
  };
}
