import { escapeHTML, fetchJSONWithTimeout } from './app-utils.js';

const archive = 'https://verkkolahetys.eduskunta.fi/fi/taysistunnot/';
const copy = {
  fi: ['Katso puheenvuoro', 'Katso täysistunto', 'avautuu Eduskunnan sivulla uuteen välilehteen'],
  sv: ['Se anförandet', 'Se plenum', 'öppnas på riksdagens webbplats i en ny flik'],
  en: ['Watch the speech', 'Watch the plenary session', 'opens on Parliament’s website in a new tab']
};
let sessions = null;
let request;

export function loadSpeechVideos() {
  if (sessions) return Promise.resolve();
  request ||= fetchJSONWithTimeout('./data/speech-videos.json', { timeout: 3500 })
    .then(data => {
      if (data?.version === 1 && data.sessions && typeof data.sessions === 'object') sessions = data.sessions;
    }).catch(() => {}).finally(() => { request = undefined; });
  return request;
}

export function findSpeechVideo(speech, index) {
  const sessionId = speech?.session || speech?.id;
  const parts = /^(\d{4})-([1-9]\d*)$/u.exec(sessionId);
  if (!parts || !index || !Object.hasOwn(index, sessionId)) return null;
  const source = index[sessionId];
  if (!/^\d{4}-\d{2}-\d{2}$/u.test(source?.date || '')) return null;
  const sessionUrl = `${archive}taysistunto-${parts[2]}-${parts[1]}`;
  if (!speech.session && speech.date !== source.date) return null;

  const prefix = `PUH ${parts[2]}/${parts[1]}/`;
  const key = speech.id?.startsWith(prefix) ? speech.id.slice(prefix.length) : '';
  const clip = source?.clips && Object.hasOwn(source.clips, key) ? source.clips[key] : null;
  if (Array.isArray(clip) && clip.length === 3 && clip[0] === Date.parse(speech.date) / 1000 &&
      Number.isInteger(clip[1]) && Number.isInteger(clip[2]) && clip[1] >= 0 && clip[2] > clip[1] && clip[2] < 1000000) {
    return { kind: 'speech', url: `${sessionUrl}?start=${clip[1]}&end=${clip[2]}` };
  }
  return { kind: 'session', url: sessionUrl };
}

export function speechVideoLink(record, lang, { exactOnly = false } = {}) {
  const source = findSpeechVideo(record, sessions);
  if (!source || (exactOnly && source.kind !== 'speech')) return '';
  const [speech, session, opens] = copy[lang] || copy.fi;
  const label = source.kind === 'speech' ? speech : session;
  return `<a class="speech-video-link" href="${escapeHTML(source.url)}" target="_blank" rel="noopener noreferrer" aria-label="${escapeHTML(`${label} (${opens})`)}">${escapeHTML(label)} <span aria-hidden="true">↗</span></a>`;
}
