export const HANKES = 'https://api.hankeikkuna.fi/api/v2';
export const LAUSUNNOT = 'https://uusi.lausuntopalvelu.fi';

export function helsinkiDay(now = new Date()) {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Helsinki', year:'numeric', month:'2-digit', day:'2-digit' }).format(now);
}
export function daysUntil(deadline, today) {
  if (!/^\d{4}-\d{2}-\d{2}$/u.test(deadline || '') || !/^\d{4}-\d{2}-\d{2}$/u.test(today || '')) return null;
  const n = (Date.parse(deadline) - Date.parse(today)) / 86400000;
  return Number.isInteger(n) ? n : null;
}

// Extract plain JSON objects from the server-rendered React flight stream.
export function proposalsFromHTML(html) {
  const stream = [...html.matchAll(/self\.__next_f\.push\((\[.*?\])\)<\/script>/gs)].map(m => {
    try { return JSON.parse(m[1])[1] || ''; } catch { return ''; }
  }).join('');
  const result = [];
  const marker = '"proposal":{';
  let at = 0;
  while ((at = stream.indexOf(marker, at)) !== -1) {
    const start = at + marker.length - 1;
    let depth = 0, quoted = false, escaped = false, end = start;
    for (; end < stream.length; end++) {
      const c = stream[end];
      if (quoted) { if (escaped) escaped = false; else if (c === '\\') escaped = true; else if (c === '"') quoted = false; }
      else if (c === '"') quoted = true;
      else if (c === '{') depth++;
      else if (c === '}' && --depth === 0) break;
    }
    try { result.push(JSON.parse(stream.slice(start, end + 1))); } catch { /* Skip non-JSON React references */ }
    at = end + 1;
  }
  return result;
}
const codePattern = /\b[A-ZÅÄÖ]{2,5}\d{1,4}:\d{2}\/\d{4}\b/iu;
export function projectCode(text) {
  let value = String(text || '');
  try { value = decodeURIComponent(value); } catch { /* Keep malformed source text unchanged */ }
  return value.match(codePattern)?.[0].toUpperCase() || '';
}
function consultationPeriod(c, today) {
  const date = value => {
    if (!value || !Number.isFinite(Date.parse(value))) return null;
    return helsinkiDay(new Date(value));
  };
  const deadline = date(c.scheduleValidityPeriod_closingDate || c.scheduleValidityPeriod_endingDate);
  const published = date(c.publishedAt);
  if (!c.id || !deadline || c.terminatedAt || deadline < today || (c.publishedAt && (!published || published > today))) return null;
  return { deadline, days_remaining: daysUntil(deadline,today), ...(published && { published }) };
}
export function buildProjects(hankeRows, ministries, consultations, today) {
  const names = new Map(ministries.map(m => [m.uuid, m]));
  const byCode = new Map(), byCase = new Map();
  for (const c of consultations) {
    const period = consultationPeriod(c, today);
    if (!period) continue;
    const code = projectCode(c.link_to_project) || projectCode(c.identifier);
    const caseNumber = String(c.identifier_vahva || c.identifier || '').trim().toUpperCase();
    const record = { lausuntopalvelu_url: LAUSUNNOT + '/fi/proposals/' + encodeURIComponent(c.id), ...period };
    // A stated project code takes precedence over a potentially shared case number.
    for (const [map, key] of code ? [[byCode,code]] : [[byCase,caseNumber]]) {
      if (!key) continue;
      const group = map.get(key) || []; group.push(record); map.set(key,group);
    }
  }
  const projects = new Map();
  for (const row of hankeRows) {
    const k = row.kohde;
    if (!k || k.tyyppi !== 'LAINSAADANTO' || k.tila !== 'KAYNNISSA' || !k.tunnus || !k.nimi?.fi) continue;
    const ministry = names.get(k.asettajaUuid);
    const code = k.tunnus.toUpperCase();
    const matches = [...(byCode.get(code) || []), ...(k.asianumerot || []).flatMap(n => byCase.get(String(n).trim().toUpperCase()) || [])];
    const requests = [...new Map(matches.map(r => [r.lausuntopalvelu_url,r])).values()]
      .sort((a,b) => a.deadline.localeCompare(b.deadline) || a.lausuntopalvelu_url.localeCompare(b.lausuntopalvelu_url));
    const [consultation] = requests;
    const he = row.lainsaadanto?.heTiedot?.heNumerot?.find(x => /(?:HE\s*)?\d+\/\d{4}/iu.test(typeof x === 'string' ? x : JSON.stringify(x)));
    const heMatch = he && /(?:HE\s*)?(\d+\/\d{4})/iu.exec(typeof he === 'string' ? he : JSON.stringify(he));
    const linked = heMatch ? 'HE ' + heMatch[1] + ' vp' : '';
    projects.set(code, {
      project_id: code, title: k.nimi.fi, ministry: ministry?.nimi?.fi || 'Tuntematon asettaja',
      status: linked ? 'SUBMITTED_TO_PARLIAMENT' : consultation ? 'OPEN_FOR_COMMENT' : 'PREPARATION',
      start_date: k.aloitusPaiva || '', ...(k.valmistumisPaiva ? {target_date:k.valmistumisPaiva} : {}),
      summary: k.tiivistelma?.fi || k.kuvaus?.fi || k.tavoitteet?.fi || '',
      last_fetched_at: k.last_fetched_at,
      hankeikkuna_url: 'https://valtioneuvosto.fi/hanke?tunnus=' + encodeURIComponent(code),
      ...(consultation && { consultation }), ...(requests.length > 1 && { consultations:requests }),
      ...(linked && { linked_he_id: linked })
    });
  }
  return [...projects.values()].sort((a,b) => b.start_date.localeCompare(a.start_date) || a.project_id.localeCompare(b.project_id));
}

export async function collectPreParliament({ fetcher = fetch, now = new Date() } = {}) {
  const today = helsinkiDay(now);
  async function get(url, options = {}) {
    const response = await fetcher(url, { ...options, signal: AbortSignal.timeout(60000) });
    if (!response.ok) throw new Error('HTTP ' + response.status + ' ' + url);
    return response;
  }
  const ministries = await (await get(HANKES + '/asettajat')).json();
  if (!Array.isArray(ministries.result)) throw new Error('Invalid Hankeikkuna ministry list');
  const rows = [], cursors = new Set();
  let cursor;
  do {
    const page = await (await get(HANKES + '/kohteet/haku', {method:'POST', headers:{'content-type':'application/json'},
      body:JSON.stringify({tyyppi:['LAINSAADANTO'], tila:['KAYNNISSA'], size:500, ...(cursor ? {searchAfter:cursor} : {})})})).json();
    if (!Array.isArray(page.result) || !page.result.length && !rows.length) throw new Error('Invalid Hankeikkuna results');
    const last_fetched_at = new Date().toISOString();
    rows.push(...page.result.map(row => ({ ...row, last_fetched_at })));
    cursor = page.nextSearchAfter;
    if (cursor && cursors.has(cursor)) throw new Error('Repeated Hankeikkuna cursor');
    if (cursor) cursors.add(cursor);
    if (rows.length >= page.totalHits) break;
    if (!cursor) throw new Error('Incomplete Hankeikkuna results');
  } while (cursor);
  const listings = new Map();
  for (let page = 1; page <= 100; page++) {
    const html = await (await get(LAUSUNNOT + '/fi/proposals?page=' + page)).text();
    const proposals = proposalsFromHTML(html).filter(p => p.id);
    if (!proposals.length) {
      if (page === 1) throw new Error('No consultation listings parsed');
      break;
    }
    let added = 0;
    for (const c of proposals) if (c.id && !listings.has(c.id)) { listings.set(c.id,c); added++; }
    if (!added) throw new Error('Repeated consultation page');
    if (proposals.length < 20) break;
    if (page === 100) throw new Error('Consultation pagination exceeded');
  }
  const active = [...listings.values()].filter(c => consultationPeriod(c,today));
  const details = [];
  for (let i=0; i<active.length; i+=5) {
    const batch = await Promise.all(active.slice(i,i+5).map(async c => {
      if (!/^[\da-f-]{36}$/iu.test(c.id)) throw new Error('Invalid consultation ID');
      const html = await (await get(LAUSUNNOT + '/fi/proposals/' + c.id)).text();
      const detail = proposalsFromHTML(html).find(p => p.id === c.id);
      if (!detail) throw new Error('Missing consultation detail ' + c.id);
      return {...c, ...detail};
    }));
    details.push(...batch);
  }
  const projects = buildProjects(rows, ministries.result, details, today);
  if (!projects.length) throw new Error('No legislative projects parsed');
  return {version:1, date:today, sources:{hankeikkuna:HANKES, lausuntopalvelu:LAUSUNNOT}, projects};
}
