import { helsinkiDay } from './helsinki-day.js';

export const calendarTimeZone = 'Europe/Helsinki';
export const calendarDay = (date = new Date()) => helsinkiDay(date);
export const utcDay = day => new Date(day + 'T00:00:00Z');
const isoDay = date => date.toISOString().slice(0, 10);

export function offsetDay(day, offset) {
  const date = utcDay(day);
  date.setUTCDate(date.getUTCDate() + offset);
  return isoDay(date);
}

export function offsetMonth(day, offset) {
  const date = utcDay(day.slice(0, 7) + '-01');
  date.setUTCMonth(date.getUTCMonth() + offset);
  const end = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate();
  date.setUTCDate(Math.min(Number(day.slice(8)), end));
  return isoDay(date);
}

export function calendarWindow(day) {
  const first = day.slice(0, 7) + '-01';
  return { from: offsetMonth(first, -1), until: offsetMonth(first, 7) };
}

export const mondayIndex = day => (utcDay(day).getUTCDay() + 6) % 7;

const parliamentSite = 'https://www.eduskunta.fi';
export const officialCalendar = {
  fi: parliamentSite + '/fi/taysistunnot-ja-tapahtumat',
  sv: parliamentSite + '/sv/plenum-och-evenemang',
  en: parliamentSite + '/en/plenary-sessions-and-events'
};

export function calendarWeekUrl(lang, day) {
  const thursday = offsetDay(day, 3 - mondayIndex(day));
  const year = thursday.slice(0, 4);
  const week = Math.floor((utcDay(thursday) - utcDay(year + '-01-01')) / (7 * 86400000)) + 1;
  return officialCalendar[lang] + '?week=' + year + '-' + String(week).padStart(2, '0');
}

export function calendarLink(value) {
  if (typeof value !== 'string' || !value.trim()) return null;
  try {
    const url = new URL(value, parliamentSite);
    if (url.protocol === 'https:' && !url.username && !url.password) return url.href;
  } catch {
    return null;
  }
  return null;
}

export function calendarEventsOn(events, day) {
  return events.filter(event => {
    // A plenary notice can span a recess. Only its start is a calendar entry.
    if (event.kind === 'plenary') return event.date === day;
    return event.date <= day && day <= (event.through || event.date);
  });
}

export const electionCalendar = {
  fi: 'https://www.hel.fi/fi/paatoksenteko-ja-hallinto/osallistu-ja-vaikuta/osallistu-paatoksentekoon/vaalit-ja-aanestaminen/eduskuntavaalit-2027',
  sv: 'https://www.hel.fi/sv/beslutsfattande-och-forvaltning/delta-och-paverka/delta-i-beslutsfattandet/val-och-rostning/riksdagsvalet-2027',
  en: 'https://www.hel.fi/en/decision-making/get-involved/elections-and-voting/parliamentary-elections-2027'
};

export const electionEvents = [
  {
    date: '2027-04-07', through: '2027-04-10', kind: 'election',
    title: { fi: 'Ennakkoäänestys ulkomailla', sv: 'Förhandsröstning utomlands', en: 'Advance voting abroad' }
  },
  {
    date: '2027-04-07', through: '2027-04-13', kind: 'election',
    title: { fi: 'Ennakkoäänestys Suomessa', sv: 'Förhandsröstning i Finland', en: 'Advance voting in Finland' }
  },
  {
    date: '2027-04-18', kind: 'election',
    title: { fi: 'Eduskuntavaalien vaalipäivä', sv: 'Valdagen i riksdagsvalet', en: 'Parliamentary election day' }
  }
];
