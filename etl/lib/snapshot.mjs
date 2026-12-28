import { randomUUID } from 'node:crypto';
import { mkdir, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { helsinkiDate } from '../../campaign-finance-data.js';

const defaultDirectory = fileURLToPath(new URL('../cache/snapshots/', import.meta.url));

function isDay(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/u.test(value)) return false;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function snapshotName(source) {
  if (typeof source !== 'string' || !/^[a-z][a-z0-9_-]*$/u.test(source)) throw new TypeError('Invalid snapshot source');
  return `${source}.json`;
}

export async function saveSnapshot(source, data, { directory = defaultDirectory, date = helsinkiDate() } = {}) {
  const file = snapshotName(source);
  if (!isDay(date)) throw new TypeError('Expected a snapshot date in YYYY-MM-DD format');
  const json = JSON.stringify(data);
  if (json === undefined) throw new TypeError('A snapshot requires JSON data');
  const folder = join(directory, date);
  const path = join(folder, file);
  const pending = `${path}.${randomUUID()}.tmp`;
  await mkdir(folder, { recursive: true });
  try {
    await writeFile(pending, json + '\n');
    await rename(pending, path);
  } finally {
    await rm(pending, { force: true });
  }
  return path;
}

export async function loadSnapshot(source, { directory = defaultDirectory, date } = {}) {
  const file = snapshotName(source);
  if (date !== undefined && !isDay(date)) throw new TypeError('Expected a snapshot date in YYYY-MM-DD format');
  let days;
  try {
    days = date === undefined
      ? (await readdir(directory, { withFileTypes: true }))
        .filter(entry => entry.isDirectory() && isDay(entry.name)).map(entry => entry.name).sort().reverse()
      : [date];
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    return null;
  }
  // Use the newest available dated snapshot. A backfill cannot replace it.
  for (const day of days) {
    try {
      return JSON.parse(await readFile(join(directory, day, file), 'utf8'));
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
  }
  return null;
}

const cleanText = value => value.normalize('NFC').trim().replace(/\s+/gu, ' ');
const isObject = value => value !== null && typeof value === 'object';
const pointer = key => key.replaceAll('~', '~0').replaceAll('/', '~1');
const absent = Symbol('absent');

export function diffJson(before, after) {
  const changes = [];
  function compare(left, right, field) {
    if (left === right) return;
    if (typeof left === 'string' && typeof right === 'string' && cleanText(left) === cleanText(right)) return;
    if (isObject(left) && isObject(right) && Array.isArray(left) === Array.isArray(right)) {
      const keys = Array.isArray(left)
        ? Array.from({ length: Math.max(left.length, right.length) }, (_, index) => String(index))
        : [...new Set([...Object.keys(left), ...Object.keys(right)])].sort();
      for (const key of keys) {
        compare(Object.hasOwn(left, key) ? left[key] : absent, Object.hasOwn(right, key) ? right[key] : absent,
          `${field}/${pointer(key)}`);
      }
      return;
    }
    changes.push({
      field,
      operation: left === absent ? 'add' : right === absent ? 'remove' : 'replace',
      before: left === absent ? null : left,
      after: right === absent ? null : right
    });
  }
  compare(before, after, '');
  return changes;
}

function indexRecords(records, getId) {
  const byId = new Map();
  for (const record of records) {
    const rawId = getId(record);
    if (!(typeof rawId === 'string' && rawId.trim()) && !Number.isSafeInteger(rawId)) {
      throw new TypeError('Every snapshot record must have a stable ID');
    }
    const id = String(rawId);
    if (byId.has(id)) throw new Error(`Duplicate snapshot record ID: ${id}`);
    byId.set(id, record);
  }
  return byId;
}

// Record order is irrelevant. Nested arrays retain their order.
export function diffRecords(before, after, { getId = record => record?.id } = {}) {
  const previous = indexRecords(before, getId);
  const next = indexRecords(after, getId);
  const events = [];
  for (const id of [...new Set([...previous.keys(), ...next.keys()])].sort()) {
    if (!previous.has(id)) {
      events.push({ id, event_type: 'ADDED', before: null, after: next.get(id), changes: [] });
    } else if (!next.has(id)) {
      events.push({ id, event_type: 'REMOVED', before: previous.get(id), after: null, changes: [] });
    } else {
      const left = previous.get(id);
      const right = next.get(id);
      const changes = diffJson(left, right);
      if (changes.length) events.push({ id, event_type: 'MODIFIED', before: left, after: right, changes });
    }
  }
  return events;
}
