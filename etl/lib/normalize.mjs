import { readFileSync } from 'node:fs';
import { financePartyCode } from '../../campaign-finance-data.js';

export function normalizeMpId(value) {
  if (typeof value !== 'string' && !Number.isSafeInteger(value)) return null;
  const digits = String(value).trim();
  return /^\d*[1-9]\d*$/u.test(digits) ? digits.replace(/^0+/u, '') : null;
}

export function normalizeBusinessId(value) {
  const digits = typeof value === 'string' ? value.replace(/\s/gu, '').replace(/^FI/iu, '') : '';
  const match = /^(\d{7})-?(\d)$/u.exec(digits);
  return match ? `${match[1]}-${match[2]}` : null;
}

export function normalizeMatterId(value) {
  if (typeof value !== 'string') return null;
  const match = /^([a-z]{1,5})\s*0*(\d+)\s*\/\s*(\d{4})(?:\s*vp)?$/iu.exec(value.trim());
  if (!match || !Number.isSafeInteger(Number(match[2])) || !Number(match[2])) return null;
  const [, rawType, number, year] = match;
  const upper = rawType.toUpperCase();
  const type = upper.replace(/^([A-Z])([A-Z])(VL|VM)$/u, (_, first, second, suffix) => first + second.toLowerCase() + suffix);
  return `${type} ${number}/${year} vp`;
}

export function slugify(value) {
  return (typeof value === 'string' ? value : '')
    .normalize('NFKD').toLowerCase().replace(/\p{Mark}/gu, '')
    .replace(/[^\p{Letter}\p{Number}]+/gu, '-').replace(/^-|-$/gu, '');
}

export function normalizeOrgId(name, businessId) {
  return normalizeBusinessId(businessId) || slugify(name) || null;
}

function nameKey(value) {
  return (typeof value === 'string' ? value : '').normalize('NFC').toLowerCase()
    .replace(/[^\p{Letter}\p{Mark}]+/gu, ' ').trim();
}

const partyAliases = new Map([
  ['kansallinen kokoomus', 'kok'], ['kokoomus', 'kok'], ['perussuomalaiset', 'ps'],
  ['suomen sosialidemokraattinen puolue', 'sdp'], ['sosialidemokraatit', 'sdp'],
  ['suomen keskusta', 'kesk'], ['keskusta', 'kesk'], ['vihreä liitto', 'vihr'], ['vihreät', 'vihr'],
  ['vasemmistoliitto', 'vas'], ['ruotsalainen kansanpuolue', 'rkp'],
  ['suomen ruotsalainen kansanpuolue', 'rkp'], ['svenska folkpartiet', 'rkp'], ['sfp', 'rkp'],
  ['kristillisdemokraatit', 'kd'], ['suomen kristillisdemokraatit', 'kd'], ['liike nyt', 'liike']
]);

function partyKey(value) {
  const key = nameKey(value).replace(/ (?:rp|rf)$/u, '');
  const code = financePartyCode(key);
  return partyAliases.get(key) || (typeof code === 'string' ? code : key);
}

function districtKeys(value) {
  const labels = typeof value === 'string' ? [value] : [value?.fi, value?.sv];
  return labels.filter(label => typeof label === 'string')
    .map(label => nameKey(label.replace(/^\s*VP\s*\d+\s*/iu, ''))
    .replace(/ (?:vaalipiiri|valkrets)$/u, '')).filter(Boolean);
}

// Permit one missing, extra, or substituted letter in a sufficiently long name.
function oneTypo(left, right) {
  if (Math.min(left.length, right.length) < 5 || Math.abs(left.length - right.length) > 1) return false;
  if (left.length > right.length) return oneTypo(right, left);
  let index = 0;
  while (index < left.length && left[index] === right[index]) index++;
  return left.slice(index + Number(left.length === right.length)) === right.slice(index + 1);
}

const withoutAccents = value => value.normalize('NFD').replace(/\p{Mark}/gu, '');

function nameScore(name, member, allowTypo) {
  const { first, last } = member;
  const direct = first + ' ' + last;
  const reversed = last + ' ' + first;
  if (name === direct || name === reversed) return 3;
  if (!allowTypo) return 0;
  for (const [prefix, suffix] of [[first, last], [last, first]]) {
    // The full reference name can occur next to additional given names in a filing.
    if (name.startsWith(prefix + ' ') && name.endsWith(' ' + suffix)
      && name.length >= prefix.length + suffix.length + 1) return 2;
  }
  if (name.startsWith(reversed + ' ')) return 2;
  const folded = withoutAccents(name);
  if (folded === withoutAccents(direct) || folded === withoutAccents(reversed)) return 1;
  for (const [prefix, suffix] of [[first, last], [last, first]]) {
    if (name.startsWith(prefix + ' ') && oneTypo(name.slice(prefix.length + 1), suffix)) return 1;
    if (name.endsWith(' ' + suffix) && oneTypo(name.slice(0, -suffix.length - 1), prefix)) return 1;
  }
  return 0;
}

export function createMpResolver(members, { profiles = {}, overrides = [] } = {}) {
  const directory = members.map(member => {
    const id = normalizeMpId(member.id ?? member.henkiloNumero);
    return {
      id,
      first: nameKey(member.firstName),
      last: nameKey(member.lastName),
      party: partyKey(member.party),
      districts: districtKeys(member.constituency ?? member.district ?? profiles[id]?.district)
    };
  }).filter(member => member.id && member.first && member.last);
  const knownIds = new Set(directory.map(member => member.id));
  const manual = overrides.map(entry => {
    const id = normalizeMpId(entry.mp_id);
    const name = nameKey(entry.name);
    if (!knownIds.has(id) || !name) throw new Error('MP override requires a name and a known Eduskunta ID');
    return { id, name, party: partyKey(entry.party), districts: districtKeys(entry.constituency) };
  });

  return (name, party, constituency) => {
    const key = nameKey(name);
    if (!key.includes(' ')) return null;
    const partyHint = partyKey(party);
    const districts = districtKeys(constituency);
    const districtMatches = member => member.districts.some(district => districts.includes(district));

    const overrideIds = new Set(manual.filter(entry => entry.name === key
      && (!entry.party || entry.party === partyHint)
      && (!entry.districts.length || districtMatches(entry))).map(entry => entry.id));
    if (overrideIds.size) return overrideIds.size === 1 ? [...overrideIds][0] : null;

    let bestScore = 0;
    const bestIds = new Set();
    for (const member of directory) {
      if (partyHint && member.party && member.party !== partyHint) continue;
      if (districts.length && member.districts.length && !districtMatches(member)) continue;
      // Typo matches require corroboration from both independent fields.
      const corroborated = partyHint && member.party === partyHint && districtMatches(member);
      const score = nameScore(key, member, corroborated);
      if (!score || score < bestScore) continue;
      if (score > bestScore) bestIds.clear();
      bestScore = score;
      bestIds.add(member.id);
    }
    return bestIds.size === 1 ? [...bestIds][0] : null;
  };
}

let defaultResolver;

export function resolveMpId(name, party, constituency) {
  if (!defaultResolver) {
    const readJson = path => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
    const { members } = readJson('../../data/parliament.json');
    const { members: profiles } = readJson('../../data/member-profiles.json');
    defaultResolver = createMpResolver(members, { profiles, overrides: readJson('../config/mp_overrides.json') });
  }
  return defaultResolver(name, party, constituency);
}
