import assert from 'node:assert/strict';
import test from 'node:test';
import { calendarDay, calendarEventsOn, calendarWeekUrl, electionEvents, offsetMonth } from '../home-calendar-data.js';
import { fetchCalendarSnapshot, normalizeCalendarEvent } from '../scripts/sync-home-calendar.mjs';

const now = new Date('2026-12-11T13:00:00Z');
const eventRow = (id, fields = {}) => ({
  id, ajankohta: '2026-12-14T10:00:00Z',
  otsikko: { fi: 'Täysistunto', sv: 'Plenum', en: 'Plenary session' },
  kategoria: { fi: 'taysistunnot' }, ...fields
});
const searchResponse = (rows, totalResultCount = rows.length) => Response.json({
  searchMetadata: { totalResultCount },
  results: rows.map(tapahtuma => ({ id: tapahtuma.id, type: 'Tapahtuma', tapahtuma }))
});

test('calendar dates and week links follow Finnish dates through month and year boundaries', () => {
  assert.equal(calendarDay(new Date('2027-03-31T21:15:00Z')), '2027-04-01');
  assert.equal(offsetMonth('2027-01-31', 1), '2027-02-28');
  assert.match(calendarWeekUrl('fi', '2027-01-01'), /week=2026-53$/u);
  assert.match(calendarWeekUrl('en', '2027-01-04'), /week=2027-01$/u);
});

test('calendar event normalization retains real ranges, reservations, translations and safe links', () => {
  const example = normalizeCalendarEvent(eventRow('event', {
    ajankohta: '2026-12-14T21:00:00Z', loppuajankohta: '2026-12-15T00:00:00Z',
    kuvaus: { fi: '<p>Istuntovaraus</p><p>P&auml;iv&auml;j&auml;rjestys &sect;</p>' },
    linkit: { fi: [
      { nimi: 'Istuntosuunnitelma', kohde: '/fi/taysistunnot-ja-tapahtumat/' },
      { nimi: 'Invalid', kohde: 'javascript:alert(1)' }
    ] }
  }));
  assert.equal(example.date, '2026-12-14');
  assert.equal(example.through, '2026-12-15');
  assert.equal(example.reserved, true);
  assert.equal(example.description.fi, 'Istuntovaraus Päiväjärjestys §');
  assert.equal(example.title.sv, 'Plenum');
  assert.deepEqual(example.links.fi, [
    { label: 'Istuntosuunnitelma', url: 'https://www.eduskunta.fi/fi/taysistunnot-ja-tapahtumat/' }
  ]);
  assert.equal(normalizeCalendarEvent(eventRow('event', { loppuajankohta: '2026-12-14T22:00:00Z' })).through, undefined);
  assert.equal(calendarEventsOn(electionEvents, '2027-04-10').length, 2);
  assert.equal(calendarEventsOn(electionEvents, '2027-04-13').length, 1);
  assert.equal(calendarEventsOn(electionEvents, '2027-04-14').length, 0);
});

test('calendar refresh requests the event feed, deduplicates copies and keeps different sittings', async () => {
  const rows = [
    eventRow('duplicate-2'), eventRow('duplicate-1'), eventRow('second', { ajankohta: '2026-12-14T14:00:00Z' }),
    eventRow('before-window', { ajankohta: '2026-10-31T20:00:00Z' })
  ];
  const snapshot = await fetchCalendarSnapshot({ now, fetchImpl: async (url, request) => {
    assert.equal(url, 'https://api.eduskunta.fi/api/v1/search');
    const body = JSON.parse(request.body);
    assert.equal(body.category, 'tapahtuma');
    assert.deepEqual(body.expression, { property: 'ajankohta', fromDate: '2026-10-31', toDate: '2027-07-02' });
    return searchResponse(rows);
  } });
  assert.equal(snapshot.from, '2026-11-01');
  assert.equal(snapshot.until, '2027-07-01');
  assert.deepEqual(snapshot.events.map(event => event.id), ['duplicate-1', 'second']);
});

test('calendar refresh rejects a truncated page and accepts a verified empty schedule', async () => {
  await assert.rejects(fetchCalendarSnapshot({ now, fetchImpl: async () => searchResponse([], 2) }), /incomplete calendar response/u);
  const empty = await fetchCalendarSnapshot({ now, fetchImpl: async () => searchResponse([]) });
  assert.deepEqual(empty.events, []);
});
