import { readFile, rename, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { europarl } from './europarl-api.mjs';
import { helsinkiDay } from '../helsinki-day.js';
import { inOffice as onDate } from '../meps.js';

const start = '2024-07-16';
const output = new URL('../data/meps.json', import.meta.url);
const suffix = uri => uri?.split('/').pop();
const newest = (a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id);

function labels(value) {
  return Object.fromEntries(['fi', 'sv', 'en'].filter(lang => typeof value?.[lang] === 'string' && value[lang].trim())
    .map(lang => [lang, value[lang].trim()]));
}

async function mapLimited(items, fn) {
  const results = [];
  let index = 0;
  async function next() {
    while (index < items.length) {
      const i = index++;
      results[i] = await fn(items[i]);
    }
  }
  await Promise.all([next(), next(), next()]);
  return results;
}

async function membersForTerm(get, today) {
  const people = await get('meps?parliamentary-term=10&country-of-representation=FI');
  const bodies = new Map();
  function body(membership) {
    const id = suffix(membership.organization);
    if (!bodies.has(id)) bodies.set(id, get('corporate-bodies/' + id).then(([row]) => row));
    return bodies.get(id);
  }
  const members = await mapLimited(people, async person => {
    const id = person.identifier;
    const [profile] = await get('meps/' + id);
    const memberships = profile.hasMembership;
    const mandate = memberships.find(m => m.organization === 'org/ep-10'
      && m.role.endsWith('/MEMBER_PARLIAMENT') && m.represents?.some(country => country.endsWith('/FIN')));
    if (!mandate) throw new Error('Missing Finnish mandate for ' + id);
    const { startDate, endDate } = mandate.memberDuring;
    const active = memberships.filter(m => onDate(m.memberDuring, endDate || today));
    const party = await body(active.find(m => suffix(m.membershipClassification) === 'NATIONAL_POLITICAL_GROUP'));
    const group = await body(active.find(m => suffix(m.membershipClassification) === 'EU_POLITICAL_GROUP'));
    const committees = [];
    for (const m of active.filter(m => m.membershipClassification?.includes('/COMMITTEE_PARLIAMENTARY'))) {
      const org = await body(m);
      committees.push({ code: org.label, name: labels(org.altLabel || org.prefLabel), role: suffix(m.role) });
    }
    return {
      id, name: person.givenName + ' ' + person.familyName, surname: person.familyName, startDate, endDate,
      party: party.label, partyName: party.prefLabel.fi || party.prefLabel.en,
      group: group.label, groupName: labels(group.prefLabel),
      committees: committees.sort((a, b) => a.code.localeCompare(b.code))
    };
  });
  return members.sort((a, b) => a.surname.localeCompare(b.surname, 'fi'));
}

function plainText(xml) {
  const entities = { amp: '&', lt: '<', gt: '>', apos: "'", quot: '"' };
  return Array.from(xml.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gu), ([, paragraph]) =>
    paragraph.replace(/<[^>]+>/gu, '').replace(/&(amp|lt|gt|apos|quot);/gu, (_, name) => entities[name])
      .replace(/&#(x[\da-f]+|\d+);/giu, (_, n) => String.fromCodePoint(n.startsWith('x') ? parseInt(n.slice(1), 16) : Number(n)))
      .replace(/\s+/gu, ' ').trim()).filter(Boolean).join('\n\n');
}

export function debateSpeeches(member, events) {
  return events.filter(event => event.had_activity_type?.endsWith('/PLENARY_DEBATE_SPEECH')
    && onDate(member, event.activity_date)
    && event.had_participation?.had_participant_person?.includes('person/' + member.id))
    .map(event => {
      const record = event.recorded_in_a_realization_of?.[0];
      // The API also returns machine translations. Only use the version marked as original.
      const fragments = record?.['api:xmlFragment'] || {};
      // The "mul" version preserves language switches within a single intervention.
      const original = (fragments.mul ? [['mul', fragments.mul]] : Object.entries(fragments))
        .find(([lang, xml]) => (lang === 'mul' || xml.includes('xml:lang="' + lang + '"'))
          && !xml.includes('-mtec"') && xml.includes('person/' + member.id + '"'));
      return {
        id: event.activity_id, member: member.id, date: event.activity_date,
        title: labels(event.activity_label), number: record?.number,
        language: original?.[0], text: original && plainText(original[1])
      };
    });
}

const positions = ['favor', 'against', 'abstention'];

// Require the legislative resolution itself, including a published document for each language.
export function legislationForTerm(rows) {
  const laws = [];
  for (const row of rows) {
    if (!/^TA-10-\d{4}-\d{4}$/u.test(row.identifier) || row.parliamentary_term !== 'org/ep-10') continue;
    const versions = {};
    for (const expression of row.is_realized_by || []) {
      const lang = suffix(expression.id);
      if (!['fi','sv','en'].includes(lang)) continue;
      const title = expression.title?.[lang]?.trim();
      const description = expression.title_alternative?.[lang]?.trim();
      const path = 'distribution/doc/' + row.identifier + '_' + lang + '.pdf';
      const pdf = expression.is_embodied_by?.find(item => item.is_exemplified_by === path);
      if (title && description && pdf?.issued) versions[lang] = { title, description, issued: pdf.issued };
    }
    const description = versions.en?.description || '';
    if (!/^European Parliament legislative resolution\b/iu.test(description)) continue;
    const procedure = description.match(/\d{4}\/\d{4}\([A-Z]+\)/u)?.[0];
    const references = (row.adopts || []).map(suffix).filter(Boolean)
      .map(ref => ref.replace(/^([ABC])-10-(\d{4})-(\d{4})$/u, (_, series, year, n) => series + '10-' + n + '/' + year));
    laws.push({ id: row.identifier, date: row.document_date, procedure, references, versions });
  }
  return laws.sort(newest);
}

export function rollCalls(members, decisions, items) {
  const subjects = {};
  const agenda = new Map(items.map(item => [item.id, item]));
  const votes = [];
  for (const row of decisions) {
    if (![row.decision_method].flat().some(method => method?.endsWith('_ROLLCALL'))
      || !positions.some(key => row['had_voter_' + key]?.length)) continue;
    const date = row.activity_date;
    const ballots = {};
    // Intended votes and corrections are separate fields and do not change the recorded result.
    const counts = positions.map(key => {
      const people = new Set(row['had_voter_' + key] || []);
      for (const member of members) {
        if (!people.has('person/' + member.id)) continue;
        if (ballots[member.id] || !onDate(member, date)) throw new Error('Invalid ballot in ' + row.id);
        ballots[member.id] = key;
      }
      const total = row['number_of_votes_' + key] ?? people.size;
      if (total !== people.size) throw new Error('Voter count mismatch in ' + row.id);
      return total;
    });
    const item = row.inverse_consists_of?.map(id => agenda.get(id)).find(Boolean);
    const subject = item?.activity_id;
    if (subject) subjects[subject] = labels(item.activity_label);
    votes.push({
      id: String(row.notation_votingId), date, subject, label: labels(row.activity_label),
      outcome: suffix(row.decision_outcome), counts, ballots
    });
  }
  return { votes, subjects };
}

export function validateMEPs(data, previous) {
  const { members, votes, speeches, updated } = data;
  if (members.filter(m => onDate(m, updated)).length !== 15 || !votes.length || !speeches.length)
    throw new Error('Incomplete Finnish delegation or empty activity feed');
  if (!data.legislation?.length || data.legislation.some(law => !/^TA-10-\d{4}-\d{4}$/u.test(law.id) || !law.versions.en?.issued))
    throw new Error('Invalid legislative resolutions');
  for (const rows of [members, votes, speeches, data.legislation]) {
    if (new Set(rows.map(r => r.id)).size !== rows.length) throw new Error('Duplicate EP record');
  }
  const byId = new Map(members.map(m => [m.id, m]));
  for (const member of members) {
    if (!/^\d+$/u.test(member.id) || !member.name || !member.party || !member.group || !member.startDate)
      throw new Error('Incomplete MEP profile ' + member.id);
  }
  for (const vote of votes) {
    if (!/^\d+$/u.test(vote.id) || !vote.label
      || (vote.subject && !data.subjects[vote.subject]) || vote.counts.length !== positions.length
      || !vote.counts.every(n => Number.isInteger(n) && n >= 0)
      || Object.entries(vote.ballots).some(([id, choice]) => !positions.includes(choice) || !onDate(byId.get(id), vote.date)))
      throw new Error('Invalid roll call ' + vote.id);
  }
  for (const speech of speeches) {
    if (!/^[\w.-]+$/u.test(speech.id) || !onDate(byId.get(speech.member), speech.date)) throw new Error('Invalid speech ' + speech.id);
  }
  const transcripts = new Set(speeches.filter(s => s.text).map(s => s.id));
  if (!transcripts.size || previous?.speeches.some(s => s.text && !transcripts.has(s.id)))
    throw new Error('Missing published speech text');
  for (const key of ['votes', 'speeches']) {
    const ids = new Set(data[key].map(row => row.id));
    if (previous?.[key].some(row => !ids.has(row.id))) throw new Error('Previously published ' + key + ' missing from API');
  }
}

export async function buildMEPs(get, today, previous) {
  const members = await membersForTerm(get, today);
  const speeches = (await mapLimited(members, async member => debateSpeeches(member,
    await get('speeches?parliamentary-term=10&person-id=' + member.id + '&include-output=xml_fragment')))).flat().sort(newest);
  // Revisit recent sittings for delayed publication, translations and corrections.
  const since = previous ? new Date(Date.parse(previous.updated) - 45 * 86400000).toISOString().slice(0, 10) : start;
  const years = [];
  for (let year = Number(since.slice(0, 4)); year <= Number(today.slice(0, 4)); year++) years.push(year);
  const meetings = (await mapLimited(years, year => get('meetings?year=' + year))).flat()
    .map(m => m.activity_id).filter(id => id >= 'MTG-PL-' + since && id <= 'MTG-PL-' + today);
  const days = await mapLimited(meetings, async id => {
    const path = 'meetings/' + id;
    const decisions = await get(path + '/decisions');
    const items = decisions.some(d => positions.some(key => d['had_voter_' + key]?.length))
      ? await get(path + '/vote-results') : [];
    return rollCalls(members, decisions, items);
  });
  const votes = [...(previous?.votes || []).filter(v => v.date < since), ...days.flatMap(day => day.votes)].sort(newest);
  const subjects = Object.assign({}, previous?.subjects, ...days.map(day => day.subjects));
  const legislation = [];
  for (let year = 2024; year <= Number(today.slice(0, 4)); year++) {
    legislation.push(...legislationForTerm(await get('adopted-texts?year=' + year)));
  }
  const result = { updated: today, members, subjects, votes, speeches, legislation: legislation.sort(newest) };
  if (!legislation.length || previous?.legislation?.some(old => !legislation.some(law => law.id === old.id)))
    throw new Error('Incomplete EP legislative resolutions');
  validateMEPs(result, previous);
  return result;
}

export async function syncMEPs(get = europarl) {
  let previous;
  if (!process.argv.includes('--full')) {
    try { previous = JSON.parse(await readFile(output, 'utf8')); }
    catch (error) { if (error.code !== 'ENOENT') throw error; }
  }
  const data = await buildMEPs(get, helsinkiDay(new Date()), previous);
  const temp = new URL('meps.json.tmp', output);
  await writeFile(temp, JSON.stringify(data));
  await rename(temp, output);
  console.log(data.members.length, 'MEPs,', data.votes.length, 'roll calls,', data.speeches.length, 'speeches');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await syncMEPs();
