import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { businessId, campaignContributions, financeOrganisationId, helsinkiDate } from '../../campaign-finance-data.js';
import { filingKey } from '../../organization-data.js';

function increment(map, key, amount) {
  if (!Number.isSafeInteger(amount) || !Number.isSafeInteger((map.get(key)||0) + amount)) throw new Error('Invalid amount or count');
  map.set(key, (map.get(key)||0) + amount);
}
function top(map, limit=5) {
  return [...map].sort(([a,x],[b,y])=>y-x || a.localeCompare(b,'fi')).slice(0,limit);
}
function topMagnitude(map, limit=10) {
  return [...map].sort(([a,x],[b,y])=>Math.abs(y)-Math.abs(x) || a.localeCompare(b,'fi')).slice(0,limit);
}

export function donors(finance, day) {
  const result = new Map();
  for (const contribution of campaignContributions(finance,day) || []) {
    const id = financeOrganisationId(contribution);
    if (!id || contribution.donorType === 'individual') continue;
    if (!result.has(id)) result.set(id,{ name: contribution.name, cents: 0, transferredCents: 0 });
    const row = result.get(id);
    if (!Number.isSafeInteger(contribution.amount)) throw new Error('Invalid campaign contribution');
    const key = contribution.transferred ? 'transferredCents' : 'cents';
    if (!Number.isSafeInteger(row[key] + contribution.amount)) throw new Error('Invalid campaign contribution total');
    row[key] += contribution.amount;
  }
  return result;
}

export function selectOrganizations(influence, finance, experts, invoices, day, limit=500) {
  const ids = new Set(donors(finance,day).keys());
  for (const entry of influence.lobbying) {
    const id = businessId(filingKey(entry.companyId));
    if (id) ids.add(id);
  }
  for (const panel of Object.values(experts.byCommittee)) {
    for (const org of panel.organizations) if (businessId(org.id)) ids.add(org.id);
  }
  const totals = new Map();
  for (const {rows} of invoices) for (const [raw,,,cents] of rows) {
    const id = businessId(filingKey(raw));
    if (id) increment(totals,id,cents);
  }
  const vendors = top(totals,limit).map(([id])=>id);
  for (const id of vendors) ids.add(id);
  return { ids, vendors };
}

function aggregate(rows, valid) {
  const totals = new Map();
  for (const {id,year,agency,cents} of rows) {
    if (!valid.has(id)) continue;
    if (!agency || !Number.isInteger(year) || year < 2023) throw new Error('Invalid organization source row');
    if (!totals.has(id)) totals.set(id,{ byYear:new Map(), agencies:new Map() });
    const item = totals.get(id);
    increment(item.byYear,year,cents);
    increment(item.agencies,agency,cents);
  }
  return new Map([...totals].map(([id,item])=>[id,{
    cents:[...item.byYear.values()].reduce((sum,amount)=>{
      const total=sum+amount;
      if (!Number.isSafeInteger(total)) throw new Error('Invalid organization total');
      return total;
    },0),
    byYear:Object.fromEntries(item.byYear), agencies:topMagnitude(item.agencies,10)
  }]));
}

// Persist public source aggregates separately. Campaign amounts are attached
// only after applying the publication window, every time the site is staged.
export function buildSources({ids,vendors}, invoices, grants, registry) {
  const names = new Map();
  const purchases = invoices.flatMap(({year,rows})=>rows.map(([raw,name,agency,cents])=>{
    const id = businessId(filingKey(raw));
    if (name) names.set(id,name);
    return {id,year,agency,cents};
  }));
  const issued = aggregate(grants.rows,ids), billed = aggregate(purchases,ids);
  return { version:1, vendors, sources:{
    procurement:invoices.map(({year,start,end,url,lines})=>({year,start,end,url,lines})),
    grants:grants.sources, registry:registry.date
  }, organizations:Object.fromEntries([...ids].sort().map(id=>[id,{
    ...registry.matches[id], name:registry.matches[id]?.name || names.get(id),
    procurement:billed.get(id), grants:issued.get(id), covered:!!(billed.get(id) || issued.get(id))
  }])) };
}

function lobbyingIndex(data) {
  const orgs = new Map();
  const targets = new Map(data.targets.map(t=>{
    const row = t.fi || t.sv || {};
    return [t.id,row.name || row.department || row.unit || row.organization || 'Muu kohde'];
  }));
  for (const record of data.lobbying) {
    const id = filingKey(record.companyId);
    if (!id) continue;
    if (!orgs.has(id)) orgs.set(id,{ names:new Set(), industry:record.industry, contacts:0, targets:new Map(), topics:new Map() });
    const org = orgs.get(id);
    org.names.add(record.actor);
    for (const target of record.targetIds) {
      increment(org.targets,targets.get(target)||'Muu kohde',1);
      org.contacts++;
    }
    const topic = record.topic?.replace(/\s+/gu,' ').trim();
    if (topic) increment(org.topics,topic,1);
  }
  return orgs;
}

export function organizationPages(base, influence, finance, day=helsinkiDate()) {
  const lobbying = lobbyingIndex(influence), donations = donors(finance,day);
  const pages = new Map(), rows = [];
  const periods = influence.lobbying.flatMap(r=>[r.period.start,r.period.end]).filter(Boolean).sort();
  const sources = { ...base.sources, lobbying:[periods[0],periods.at(-1)],
    campaign:campaignContributions(finance,day)?.length ? 2023 : null };
  const keys = new Set([...lobbying.keys(), ...base.vendors, ...donations.keys()]);
  for (const id of [...keys].sort()) {
    const org = base.organizations[id], lobby = lobbying.get(id), donor = donations.get(id);
    // Invoice names are often truncated. Prefer a registered company name,
    // then the organization's full disclosure name before the invoice label.
    const name = (org?.register_status && org.name) || lobby?.names.values().next().value || donor?.name || org?.name || id;
    const aliases = [...new Set([...(lobby?.names||[]),donor?.name,org?.name].filter(s=>s && s!==name))];
    rows.push({id,name,...(aliases.length && {aliases})});
    const detail = { version:1,id,...org,name,sources,covered:!!(org?.procurement || org?.grants),
      industry_name:org?.industry_name || lobby?.industry,
      lobbying:lobby && {contacts:lobby.contacts, targets:top(lobby.targets), topics:top(lobby.topics).map(([s])=>s.length>350?s.slice(0,350)+'…':s)},
      donationCents:donor?.cents, donationTransferredCents:donor?.transferredCents };
    if (filingKey(id)!==id) throw new Error('Unsafe organization path');
    pages.set('data/finance/org/'+id+'.json',JSON.stringify(detail));
  }
  pages.set('data/finance/org_loop_index.json',JSON.stringify({version:1,rows}));
  return pages;
}

export async function buildOrganizationPages(root, finance, day, influence) {
  const read = async file=>JSON.parse(await readFile(resolve(root,'data',file+'.json'),'utf8'));
  return organizationPages(await read('finance/organization-sources'),influence ?? await read('influence'),finance,day);
}
