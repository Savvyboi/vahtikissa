import { readFile, rename, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';

const archive = 'https://verkkolahetys.eduskunta.fi';
const partition = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Helsinki', year: 'numeric', month: '2-digit', day: '2-digit' });
const helsinkiClock = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Helsinki', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });
const sources = new URL('../data/parliament.json', import.meta.url);
const target = new URL('../data/speech-videos.json', import.meta.url);

function archivePath(sessionId) {
  const parts = /^(\d{4})-([1-9]\d*)$/u.exec(sessionId);
  return parts && `/fi/taysistunnot/taysistunto-${parts[2]}-${parts[1]}`;
}

function timestamp(value) {
  return typeof value === 'string' && /(?:Z|[+-]\d\d:\d\d)$/iu.test(value) ? Date.parse(value) : NaN;
}

function decodeHtml(value) {
  const entities = { amp: '&', apos: "'", gt: '>', lt: '<', nbsp: ' ', quot: '"' };
  return value.replace(/<[^>]*>/gu, '').replace(/&(#x[\da-f]+|#\d+|amp|apos|gt|lt|nbsp|quot);/giu, (original, entity) => {
    if (!entity.startsWith('#')) return entities[entity.toLowerCase()];
    const code = entity[1].toLowerCase() === 'x' ? Number.parseInt(entity.slice(2), 16) : Number(entity.slice(1));
    return code <= 0x10ffff ? String.fromCodePoint(code) : original;
  }).replace(/\s+/gu, ' ').trim();
}

const nameKey = value => value.normalize('NFKC').toLocaleLowerCase('fi').replace(/\s+/gu, ' ').trim();

function publishedRange(value, path) {
  if (!value) return null;
  let url;
  try { url = new URL(decodeHtml(value), archive); } catch { return null; }
  if (url.origin !== archive || url.pathname !== path || url.hash) return null;
  const params = [...url.searchParams];
  const start = url.searchParams.get('start');
  const end = url.searchParams.get('end');
  if (params.length !== 2 || !/^\d{1,6}$/u.test(start || '') || !/^\d{1,6}$/u.test(end || '') || +end <= +start) return null;
  return [+start, +end];
}

export function extractArchiveSession(html, sessionId, date) {
  const path = archivePath(sessionId);
  if (!path) return null;
  const video = [...html.matchAll(/<script\b[^>]*\btype="application\/ld\+json"[^>]*>(.*?)<\/script>/gsu)]
    .map(match => {
      try { return JSON.parse(match[1]); } catch { return null; }
    }).find(item => item?.['@type'] === 'VideoObject' && item.contentUrl === archive + path && item.publisher?.name === 'Eduskunta');
  if (!video || !Number.isFinite(timestamp(video.uploadDate)) || partition.format(timestamp(video.uploadDate)) !== date) return null;

  const rows = [];
  for (const match of html.matchAll(/<tr\b[^>]*\bid="speaker-[^"<>]+"[^>]*>(.*?)<\/tr>/gsu)) {
    const cells = [...match[1].matchAll(/<td\b[^>]*>(.*?)<\/td>/gsu)].map(cell => cell[1]);
    if (cells.length < 4) continue;
    const clock = decodeHtml(cells[0]).replace('.', ':').padStart(8, '0');
    const speaker = nameKey(decodeHtml(cells[2]).replace(/^\d+\.\s*/u, '').split(' /')[0]);
    const range = publishedRange(cells[3].match(/<a\b[^>]*\bhref="([^"<>]+)"/u)?.[1], path);
    if (/^(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d$/u.test(clock) && speaker) rows.push({ clock, speaker, range });
  }
  return rows;
}

export function matchArchiveSpeeches(speeches, rows) {
  const byClock = Map.groupBy(rows, row => row.clock);
  const knownNames = [...new Set(speeches.map(speech => nameKey([speech.firstName, speech.lastName].filter(Boolean).join(' '))).filter(Boolean))]
    .sort((a, b) => b.length - a.length);
  const rowNames = new Map(rows.map(row => [row, knownNames.find(name => row.speaker === name || row.speaker.endsWith(' ' + name))]));
  const matches = new Map();
  for (const speech of speeches) {
    const time = timestamp(speech.date);
    const name = nameKey([speech.firstName, speech.lastName].filter(Boolean).join(' '));
    if (!name || !Number.isFinite(time)) continue;
    // Parliament's archive HTML has displayed UTC and Finnish-local times.
    // Accept either only when the name and the clock identify one archive row.
    const clocks = new Set([new Date(time).toISOString().slice(11, 19), helsinkiClock.format(time)]);
    const candidates = [...clocks].flatMap(clock => byClock.get(clock) || []).filter(row => rowNames.get(row) === name);
    if (candidates.length === 1 && candidates[0].range) matches.set(speech, candidates[0]);
  }
  const uses = Map.groupBy(matches, ([, row]) => row);
  return Object.fromEntries([...matches].filter(([, row]) => uses.get(row).length === 1)
    .map(([speech, row]) => [speech.id.replace(/^PUH \d+\/\d{4}\//u, ''), [timestamp(speech.date) / 1000, ...row.range]]));
}

export async function refreshArchiveSession(entries, { id, date }, speeches, fetchArchive = fetch) {
  const response = await fetchArchive(archive + archivePath(id), { redirect: 'error', signal: AbortSignal.timeout(20000) });
  if (response.status === 404 || response.status === 410) {
    entries.delete(id);
    return false;
  }
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const rows = extractArchiveSession(await response.text(), id, date);
  if (!rows) throw new Error('Session or recording metadata could not be verified');
  entries.set(id, { date, clips: matchArchiveSpeeches(speeches, rows) });
  return true;
}

async function sync(args) {
  const recent = args.includes('--recent');
  const selectedIds = args.filter(arg => arg !== '--recent');
  if (recent && selectedIds.length) throw new Error('Use --recent or supply session IDs');
  const { sessions, speeches } = JSON.parse(await readFile(sources, 'utf8'));
  const previous = JSON.parse(await readFile(target, 'utf8').catch(error => {
    if (error.code === 'ENOENT') return '{"sessions":{}}';
    throw error;
  }));
  const known = new Set(sessions.map(session => session.id));
  if (selectedIds.some(id => !known.has(id))) throw new Error('Unknown local Parliament session ID');
  const latest = new Set(sessions.slice(0, 5).map(session => session.id));
  const queue = sessions.filter(session => recent ? latest.has(session.id) || !Object.hasOwn(previous.sessions, session.id)
    : !selectedIds.length || selectedIds.includes(session.id));
  const speechesBySession = Map.groupBy(speeches, speech => speech.session);
  const entries = new Map(Object.entries(previous.sessions).filter(([id]) => known.has(id)));
  let nextStart = 0;
  let completed = 0;
  const failures = [];
  const unverified = [];
  async function worker() {
    for (let session; (session = queue.shift());) {
      const { id } = session;
      try {
        const start = Math.max(Date.now(), nextStart);
        nextStart = start + 350;
        if (start > Date.now()) await delay(start - Date.now());
        if (!await refreshArchiveSession(entries, session, speechesBySession.get(id) || [])) unverified.push(id);
      } catch (error) {
        failures.push(`${id}: ${error.cause?.message || error.message}`);
      } finally {
        if (++completed % 50 === 0) console.log(`Checked ${completed} archive pages.`);
      }
    }
  }
  await Promise.all(Array.from({ length: 4 }, worker));
  if (!entries.size && !unverified.length) throw new Error(`No recordings verified. ${failures.slice(0, 3).join(', ')}`);
  const body = JSON.stringify({ version: 1, sessions: Object.fromEntries([...entries].sort(([a], [b]) => a.localeCompare(b, 'en', { numeric: true }))) });
  const temp = new URL(`speech-videos.json.${process.pid}.tmp`, target);
  if (body !== JSON.stringify(previous)) {
    await writeFile(temp, body + '\n');
    await rename(temp, target);
  }
  const clips = [...entries.values()].reduce((sum, item) => sum + Object.keys(item.clips).length, 0);
  console.log(`Available in the snapshot: ${clips} speech links in ${entries.size} verified session recordings.`);
  if (unverified.length) console.log(`Recordings unavailable in the archive: ${unverified.join(', ')}`);
  if (failures.length) {
    console.error(`Archive requests failed; saved entries were retained. ${failures.join(', ')}`);
    process.exitCode = 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  sync(process.argv.slice(2)).catch(error => { console.error(error); process.exitCode = 1; });
}
