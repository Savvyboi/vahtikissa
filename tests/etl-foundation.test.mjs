import assert from 'node:assert/strict';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { createCachedFetcher } from '../etl/lib/fetchWithCache.mjs';
import {
  createMpResolver, normalizeBusinessId, normalizeMatterId, normalizeMpId, normalizeOrgId, resolveMpId
} from '../etl/lib/normalize.mjs';
import { diffJson, diffRecords, loadSnapshot, saveSnapshot } from '../etl/lib/snapshot.mjs';

async function tempDirectory(t) {
  const directory = await mkdtemp(join(tmpdir(), 'vahtikissa-etl-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  return directory;
}

test('canonical identifiers preserve official Finnish spelling and leading business ID zeroes', () => {
  assert.equal(normalizeMpId(1504), '1504');
  assert.equal(normalizeMpId(' 001504 '), '1504');
  assert.equal(normalizeMpId('mp-1504'), null);
  assert.equal(normalizeMpId(2 ** 53), null);
  assert.equal(normalizeMpId('0000'), null);
  assert.equal(normalizeBusinessId(' fi 02134985 '), '0213498-5');
  assert.equal(normalizeBusinessId('0213498 - 5'), '0213498-5');
  assert.equal(normalizeBusinessId('021-3498-5'), null);
  assert.equal(normalizeBusinessId('02134985 ry'), null);
  assert.equal(normalizeOrgId('Kansallinen Kokoomus r.p.', '0213498-5'), '0213498-5');
  assert.equal(normalizeOrgId('  Suomen Yrittäjät ry '), 'suomen-yrittajat-ry');
  assert.equal(normalizeOrgId('---'), null);

  assert.equal(normalizeMatterId(' he142 / 2025 VP '), 'HE 142/2025 vp');
  assert.equal(normalizeMatterId('PEVL 018/2025 vp'), 'PeVL 18/2025 vp');
  assert.equal(normalizeMatterId('kaa 3/2024'), 'KAA 3/2024 vp');
  assert.equal(normalizeMatterId('SuVM 1/2024 VP'), 'SuVM 1/2024 vp');
  assert.equal(normalizeMatterId('TS 40/2026 vp'), 'TS 40/2026 vp');
  assert.equal(normalizeMatterId('HE 0/2025 vp'), null);
  assert.equal(normalizeMatterId('HE 142/2025 vp – käsittely'), null);
});

test('MP joins use the committed Eduskunta data shapes and corroborate fuzzy names', () => {
  assert.equal(resolveMpId('Aalto-Setälä, Pauli', 'Kansallinen Kokoomus rp', 'VP03 Varsinais-Suomen vaalipiiri'), '1504');
  assert.equal(resolveMpId('Pauli Aalto-Setala', 'KOK', 'Varsinais-Suomen vaalipiiri'), '1504');
  assert.equal(resolveMpId('Pauli Aalto-Setlää', 'KOK', 'Varsinais-Suomen vaalipiiri'), null);
  assert.equal(resolveMpId('Aalto-Setlä Pauli', 'KOK', 'Varsinais-Suomen vaalipiiri'), '1504');
  assert.equal(resolveMpId('Pauli Aalto-Setala', 'KOK'), null);
  assert.equal(resolveMpId('Pauli Aalto-Setälä', 'PS', 'Pirkanmaan vaalipiiri'), null);
  assert.equal(resolveMpId('Pauli Aalto-Setälä', 'KOK', 'Lapin vaalipiiri'), null);
});

test('ambiguous MP joins require independent context or a scoped override', () => {
  const members = [
    { id: '471', firstName: 'Anni', lastName: 'Virtanen', party: 'sd' },
    { id: '472', firstName: 'Anni', lastName: 'Virtanen', party: 'sd' }
  ];
  const profiles = {
    471: { district: { fi: 'Uudenmaan vaalipiiri', sv: 'Nylands valkrets' } },
    472: { district: { fi: 'Helsingin vaalipiiri', sv: 'Helsingfors valkrets' } }
  };
  const resolveMp = createMpResolver(members, {
    profiles,
    overrides: [{ name: 'Anni Entinen', party: 'SDP', constituency: 'Helsingin vaalipiiri', mp_id: '472' }]
  });
  assert.equal(resolveMp('Anni Virtanen', 'SDP'), null);
  assert.equal(resolveMp('Anni Maria Virtanen', 'SDP'), null);
  assert.equal(resolveMp('Anni Maria Virtanen', 'SDP', 'Nylands valkrets'), '471');
  assert.equal(resolveMp('Anni Entinen', 'SDP'), null);
  assert.equal(resolveMp('Anni Entinen', 'SD', 'Helsingin vaalipiiri'), '472');
  assert.throws(() => createMpResolver(members, { overrides: [{ name: 'Unknown', mp_id: 999 }] }), /known Eduskunta ID/);
});

test('HTTP cache sends both validators and restores bytes after revalidation across instances', async t => {
  const directory = await tempDirectory(t);
  const url = 'https://www.vaalirahoitusvalvonta.fi/export.csv';
  const bytes = Buffer.from('\uFEFFNimi;Lahjoitus\r\nSuomen Yrittäjät ry;100,00\r\n');
  const lastModified = 'Thu, 01 Oct 2026 10:00:00 GMT';
  const firstFetch = createCachedFetcher({
    directory,
    fetchImpl: async (target, { headers }) => {
      assert.equal(target.href, url);
      assert.equal(headers.get('if-none-match'), null);
      return new Response(bytes, { headers: {
        'content-type': 'text/csv; charset=utf-8', etag: '"filings-a"', 'last-modified': lastModified
      } });
    }
  });
  assert.deepEqual(Buffer.from(await (await firstFetch(url)).arrayBuffer()), bytes);

  let version = '"filings-a"';
  const revalidate = createCachedFetcher({
    directory, minIntervalMs: 0,
    fetchImpl: async (_target, { headers }) => {
      assert.equal(headers.get('if-none-match'), version);
      assert.equal(headers.get('if-modified-since'), lastModified);
      version = '"filings-b"';
      return new Response(null, { status: 304, headers: { etag: version } });
    }
  });
  const response = await revalidate(url);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('etag'), version);
  assert.equal(response.headers.get('content-type'), 'text/csv; charset=utf-8');
  assert.deepEqual(Buffer.from(await response.arrayBuffer()), bytes);
  await (await revalidate(url)).text();
});

test('HTTP cache separates header variants and bypasses authenticated and private responses', async t => {
  const directory = await tempDirectory(t);
  const url = 'https://api.eduskunta.fi/api/v1/kansanedustajat';
  const get = createCachedFetcher({
    directory, minIntervalMs: 0,
    fetchImpl: async (_target, { headers }) => {
      const variant = headers.get('accept') || 'private';
      assert.equal(headers.get('if-none-match'), null);
      return new Response(variant, { headers: { etag: '"reference"', 'cache-control': variant === 'private' ? 'private' : 'public' } });
    }
  });
  await get(url, { headers: { accept: 'application/json' } });
  await get(url, { headers: { accept: 'text/csv' } });
  await get(url);
  await get(url, { headers: { accept: 'application/json', authorization: 'Bearer fixture' } });
  assert.equal((await readdir(directory)).length, 2);
});

test('HTTP requests share a per-origin queue and recover after errors', async t => {
  const directory = await tempDirectory(t);
  const starts = [];
  const get = createCachedFetcher({
    directory, minIntervalMs: 35,
    fetchImpl: async url => {
      starts.push(Date.now());
      if (url.pathname === '/fail') throw new Error('fixture network error');
      return new Response(url.pathname);
    }
  });
  const [failed, success] = await Promise.allSettled([
    get('https://api.eduskunta.fi/fail'),
    get('https://api.eduskunta.fi/reference')
  ]);
  assert.equal(failed.reason.message, 'fixture network error');
  assert.equal(await success.value.text(), '/reference');
  assert.ok(starts[1] - starts[0] >= 30);
});

test('snapshots are date-addressable and backfills do not replace the newest source snapshot', async t => {
  const directory = await tempDirectory(t);
  const source = 'sidonnaisuudet';
  const first = [{ id: '1504', organization: 'Kansallinen Kokoomus' }];
  const last = [{ id: '1504', organization: 'Kansallinen Kokoomus', role: 'Jäsen' }];
  assert.equal(await loadSnapshot(source, { directory }), null);
  await saveSnapshot(source, last, { directory, date: '2026-10-23' });
  await saveSnapshot(source, first, { directory, date: '2026-10-22' });
  await saveSnapshot('puoluerahoitus', [], { directory, date: '2026-10-24' });
  assert.deepEqual(await loadSnapshot(source, { directory }), last);
  assert.deepEqual(await loadSnapshot(source, { directory, date: '2026-10-22' }), first);
  assert.equal(await loadSnapshot(source, { directory, date: '2026-10-24' }), null);
  await assert.rejects(saveSnapshot(source, first, { directory, date: '2026-02-29' }), /snapshot date/);
  await assert.rejects(saveSnapshot('../elsewhere', first, { directory }), /snapshot source/);
});

test('watchdog diffs skip whitespace, property and record reordering but report changed values', () => {
  const before = [
    { id: 'VTV-482', donor: 'Säätiö ry', amount: { eur: 300 } },
    { id: 'VTV-479', donor: 'Kansallinen  Kokoomus rp', amount: { eur: 500 } },
    { id: 'VTV-480', donor: 'Suomen Yrittäjät ry', amount: { eur: 100 } }
  ];
  const after = [
    { amount: { eur: 500 }, donor: ' Kansallinen\nKokoomus rp ', id: 'VTV-479' },
    { id: 'VTV-480', donor: 'Suomen Yrittäjät ry', amount: { eur: 250 } },
    { id: 'VTV-484', donor: 'Suomen Keskusta', amount: { eur: 200 } }
  ];
  assert.deepEqual(diffRecords(after, [...after].reverse()), []);
  const changes = diffRecords(before, after);
  assert.deepEqual(changes.map(row => [row.id, row.event_type]), [
    ['VTV-480', 'MODIFIED'], ['VTV-482', 'REMOVED'], ['VTV-484', 'ADDED']
  ]);
  assert.deepEqual(changes[0].changes, [{ field: '/amount/eur', operation: 'replace', before: 100, after: 250 }]);
  assert.deepEqual(diffJson({ 'declaration/notes': ['one'] }, { 'declaration/notes': ['two', null] }), [
    { field: '/declaration~1notes/0', operation: 'replace', before: 'one', after: 'two' },
    { field: '/declaration~1notes/1', operation: 'add', before: null, after: null }
  ]);
  assert.throws(() => diffRecords([], [after[1], after[1]]), /Duplicate snapshot record ID/);
});
