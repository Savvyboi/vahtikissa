import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { findSpeechVideo } from '../speech-video.js';
import { extractArchiveSession, matchArchiveSpeeches, refreshArchiveSession } from '../scripts/sync-speech-videos.mjs';

const path = '/fi/taysistunnot/taysistunto-104-2026';
const publishedUrl = `https://verkkolahetys.eduskunta.fi${path}`;
const date = '2026-10-23';
const sessionId = '2026-104';
const speech = {
  id: 'PUH 104/2026/5/1/1', session: sessionId, date: `${date}T10:10:07+00:00`, firstName: 'Juha', lastName: 'Hänninen'
};
const videoJson = JSON.stringify({
  '@type': 'VideoObject', contentUrl: publishedUrl, uploadDate: '2026-10-23T10:00:00.000Z', publisher: { name: 'Eduskunta' }
});
const archivePage = rows => `<script type="application/ld+json">${videoJson}</script>${rows}`;
const row = (clock, name, url = `${path}?start=599&amp;end=908`) =>
  `<tr id="speaker-fake"><td>${clock}</td><td>0:09:59</td><td>2<!-- -->. <!-- -->${name} /kok</td><td><a href="${url}">Katso</a></td></tr>`;

test('joins a canonical archive link to an individual speech by name and start time', () => {
  const rows = extractArchiveSession(archivePage(row('13.10:07', 'ministeri Juha H&#228;nninen')), sessionId, date);
  const clips = matchArchiveSpeeches([speech], rows);
  assert.deepEqual(clips, { '5/1/1': [Date.parse(speech.date) / 1000, 599, 908] });
  assert.deepEqual(findSpeechVideo(speech, { [sessionId]: { date, clips } }), {
    kind: 'speech', url: `${publishedUrl}?start=599&end=908`
  });
});

test('requires a verified archive session and a unique speech match', () => {
  const good = row('10.10:07', 'Juha Hänninen');
  assert.equal(extractArchiveSession(archivePage(good), sessionId, '2026-10-24'), null);
  const untrusted = row('10.10:07', 'Juha Hänninen', 'https://other.invalid/?start=1&amp;end=2');
  assert.deepEqual(matchArchiveSpeeches([speech], extractArchiveSession(archivePage(untrusted), sessionId, date)), {});
  assert.deepEqual(matchArchiveSpeeches([speech], extractArchiveSession(archivePage(good + good), sessionId, date)), {});
  assert.deepEqual(matchArchiveSpeeches([speech, { ...speech, id: 'PUH 104/2026/5/1/2' }], extractArchiveSession(archivePage(good), sessionId, date)), {});
  const differentName = row('10.10:07', 'Heikki Autto');
  assert.deepEqual(matchArchiveSpeeches([speech], extractArchiveSession(archivePage(good + differentName), sessionId, date)), {
    '5/1/1': [Date.parse(speech.date) / 1000, 599, 908]
  });
});

test('the bundled snapshot supplies verified links and falls back when a transcript is updated', async () => {
  const { sessions } = JSON.parse(await readFile(new URL('../data/speech-videos.json', import.meta.url), 'utf8'));
  assert.deepEqual(findSpeechVideo(speech, sessions), { kind: 'speech', url: `${publishedUrl}?start=599&end=908` });
  assert.deepEqual(findSpeechVideo({ ...speech, date: `${date}T10:10:08+00:00` }, sessions), { kind: 'session', url: publishedUrl });
  assert.deepEqual(findSpeechVideo({ id: sessionId, date }, sessions), { kind: 'session', url: publishedUrl });
  assert.equal(findSpeechVideo({ id: sessionId, date: '2026-10-24' }, sessions), null);
  assert.equal(findSpeechVideo({ ...speech, session: '2026-99999' }, sessions), null);
  assert.equal(findSpeechVideo(speech, { [sessionId]: null }), null);
});

test('removes recordings confirmed gone and preserves prior links on a transient archive error', async () => {
  const session = { id: sessionId, date };
  const entries = new Map([[sessionId, { date, clips: {} }]]);
  const outcome = status => async () => new Response(null, { status });
  await assert.rejects(refreshArchiveSession(entries, session, [speech], outcome(503)), /HTTP 503/);
  assert.ok(entries.has(sessionId));
  assert.equal(await refreshArchiveSession(entries, session, [speech], outcome(404)), false);
  assert.equal(entries.has(sessionId), false);
});
