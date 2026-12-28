import { mkdir, readFile, writeFile, rename } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { validBusinessId } from '../../scripts/campaign-finance-evidence.mjs';
import { helsinkiDate } from '../../campaign-finance-data.js';

const directory = fileURLToPath(new URL('../cache/grants/', import.meta.url));
const report = '1838cabd-b406-4393-938b-0f607828cb7d';
const group = '60aed8b2-ec4c-4202-86e1-9531ef389f47';
const host = 'https://wabi-north-europe-q-primary-redirect.analysis.windows.net';
const tokenUrl = 'https://www.tutkihallintoa.fi/wp-json/wp/v2/powerbi/ext/getReportToken?embed_type=report&group_id=' + group + '&id=' + report + '&dashboard_id=';
const sourceUrl = 'https://www.tutkihallintoa.fi/valtionavustukset/tutkiavustuksia/';

export function normalizeGrantId(value) {
  const id = validBusinessId(value);
  return id && id !== '0000000-0' ? id : null;
}

// Power BI uses dictionaries and a bit mask to repeat values from the previous row.
export function decodeGrantRows(dataset) {
  const dicts = dataset.ValueDicts || {};
  let schema, previous = [];
  return (dataset.PH?.[0]?.DM0 || []).map(row => {
    if (row.S) schema = row.S;
    if (!schema) throw new Error('Missing grants query schema');
    let index = 0;
    const values = schema.map((field, i) => {
      if ((row.R || 0) & (1 << i)) return previous[i];
      if ((row['Ø'] || 0) & (1 << i)) return null;
      const raw = row.C?.[index++];
      return field.DN && typeof raw === 'number' ? dicts[field.DN]?.[raw] : raw;
    });
    previous = values;
    return values;
  });
}

function makeQuery(start, end, meta) {
  const col = (p, source = 'a') => ({ Column: { Expression: { SourceRef: { Source: source } }, Property: p } });
  const cmp = (kind, date) => ({ Comparison: { ComparisonKind: kind, Left: col('AvustuspaatosDate'), Right: { Literal: { Value: "datetime'" + date + "T00:00:00'" } } } });
  const query = { Commands: [{ SemanticQueryDataShapeCommand: {
    Query: { Version: 2, From: [{ Name: 'a', Entity: 'va vw_Avustusasia', Type: 0 }, { Name: 'b', Entity: 'va vw_ValtionapuViranomainen', Type: 0 }],
      Select: [{ ...col('ytunnus'), Name: 'id' }, { ...col('NimiFi', 'b'), Name: 'agency' },
        { Measure: { Expression: { SourceRef: { Source: 'a' } }, Property: 'Myönnetty' }, Name: 'amount' }],
      Where: [{ Condition: { And: { Left: cmp(2, start), Right: cmp(3, end) } } }] },
    Binding: { Primary: { Groupings: [{ Projections: [0, 1, 2] }] }, DataReduction: { DataVolume: 3, Primary: { Top: { Count: 30000 } } }, Version: 1 },
    ExecutionMetricsKind: 1
  } }] };
  return { version: '1.0.0', queries: [{ Query: query, CacheKey: '', QueryId: '', ApplicationContext: { DatasetId: meta.models[0].dbName, Sources: [{ ReportId: meta.exploration.report.objectId }] } }], cancelQueries: [], modelId: meta.models[0].id };
}

async function json(url, options) {
  const response = await fetch(url, { ...options, signal: AbortSignal.timeout(60000) });
  if (!response.ok) throw new Error('Grants request failed: HTTP ' + response.status);
  return response.json();
}

// Power BI may serialize the measure as decimal text to preserve precision.
export function grantCents(value) {
  if (typeof value !== 'number' && !(typeof value === 'string' && /^-?\d+(?:\.\d+)?$/u.test(value))) throw new Error('Invalid grant amount');
  const cents = Math.round(Number(value) * 100);
  if (!Number.isSafeInteger(cents)) throw new Error('Invalid grant amount');
  return cents;
}

export async function annualGrants(year, load) {
  async function collect(start, end, totals) {
    const rows = decodeGrantRows(await load(start,end));
    if (rows.length >= 30000) {
      const first = Date.parse(start), last = Date.parse(end);
      if (last-first <= 86400000) throw new Error('Grants query exceeded daily limit');
      const middle = new Date(first + Math.floor((last-first)/86400000/2)*86400000).toISOString().slice(0,10);
      await collect(start,middle,totals);
      await collect(middle,end,totals);
      return;
    }
    for (const [rawId,agency,amount] of rows) {
      const id = normalizeGrantId(rawId);
      if (!id || !agency || amount == null) continue;
      const key = JSON.stringify([id,agency]);
      totals.set(key,(totals.get(key)||0)+grantCents(amount));
    }
  }
  const start = year+'-01-01', middle = year+'-07-01', end = (year+1)+'-01-01';
  const annual = new Map(), halves = new Map();
  await collect(start,end,annual);
  await collect(start,middle,halves);
  await collect(middle,end,halves);
  for (const key of new Set([...annual.keys(),...halves.keys()])) {
    if (Math.abs((annual.get(key)||0)-(halves.get(key)||0)) > 1)
      throw new Error('Inconsistent annual and half-year grant totals for '+year+' '+key);
  }
  return [...annual].map(([key,cents])=>{
    const [id,agency] = JSON.parse(key);
    return {id,year,agency,cents};
  });
}

export async function collectGrants({offline=false}={}) {
  const path = join(directory,'state.json');
  if (offline) return JSON.parse(await readFile(path,'utf8'));
  const token = await json(tokenUrl);
  const headers = { Authorization:'EmbedToken '+token.token, 'Content-Type':'application/json' };
  const meta = await json(host+'/explore/reports/'+report+'/modelsAndExploration?preferReadOnlySession=true',{headers});
  async function load(start,end) {
    const result = await json(host+'/explore/querydata?synchronous=true',{method:'POST',headers,body:JSON.stringify(makeQuery(start,end,meta))});
    const data = result.results?.[0]?.result?.data?.dsr?.DS?.[0];
    if (!Array.isArray(data?.PH)) throw new Error('Invalid grants report response');
    return data;
  }
  const asOf = helsinkiDate(), sources = [], rows = [];
  for (let year=2023;year<=Number(asOf.slice(0,4));year++) {
    const annual = await annualGrants(year,load);
    if (!annual.length && year < Number(asOf.slice(0,4))) throw new Error('Missing grants for '+year);
    if (annual.length) sources.push({url:sourceUrl,year,asOf});
    rows.push(...annual);
  }
  rows.sort((a,b)=>a.id.localeCompare(b.id) || a.year-b.year || a.agency.localeCompare(b.agency,'fi'));
  const result = {sources,rows};
  await mkdir(directory,{recursive:true});
  const pending = path+'.tmp';
  await writeFile(pending,JSON.stringify(result));
  await rename(pending,path);
  return result;
}
