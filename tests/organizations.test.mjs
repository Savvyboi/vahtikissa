import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { selectOrganizations, buildSources, organizationPages } from '../etl/pipelines/organizations.mjs';
import { chart } from '../organization-app.js';
import { filingKey, findOrganizations, organizationLink } from '../organization-data.js';
import { expires2023 } from '../campaign-finance-data.js';

const id='0112038-9', donor='1749439-3', vendor='1503388-4';
const influence={
  targets:[{id:1,fi:{name:'Example'}},{id:2,fi:{department:'Group'}}],
  lobbying:[{companyId:'FI01120389',actor:'Example Oy',topic:'A',targetIds:[1,2],period:{start:'2025-01-01',end:'2025-06-30'}},
    {companyId:id,actor:'Alias Oy',topic:'A',targetIds:[1],period:{start:'2025-07-01',end:'2025-12-31'}}]
};
const finance={contributions:[{id,amount:12345,name:'Example Oy'},{id,amount:12345,name:'Example Oy',transferred:true},{id:donor,amount:300,name:'Other ry'},
  {id,amount:78000,donorType:'individual'}]};
const invoices=[{year:2024,rows:[[id,'Example','Agency A',1000],['FI01120389','Example','Agency A',-100],
  [vendor,'Other','Agency B',3000],['bad','Other','Agency B',8000]]},
  {year:2025,rows:[[id,'Example','Agency B',350]]}];
const grants={sources:[],rows:[{id,year:2024,agency:'Agency B',cents:10000},{id,year:2024,agency:'Agency B',cents:20000}]};
const registry={date:'2026-12-01',matches:{[id]:{name:'Registry name',register_status:'1'}}};
const day='2026-12-01';
const selected=selectOrganizations(influence,finance,{byCommittee:{}},invoices,day,1);
const base=buildSources(selected,invoices,grants,registry);
const key = 'data/finance/org/';

test('top vendors are ranked after normalization and signed invoice amounts reconcile to cents',()=>{
  assert.deepEqual(selected.vendors,[vendor]);
  assert.deepEqual([...selected.ids].sort(),[id,donor,vendor].sort());
  assert.deepEqual(base.organizations[id].procurement,{cents:1250,byYear:{2024:900,2025:350},agencies:[['Agency A',900],['Agency B',350]]});
  assert.equal(base.organizations[id].grants.cents,30000);
  assert.equal(base.organizations[id].covered,true);
  assert.equal(base.organizations[donor].covered,false);
  assert.throws(()=>buildSources(selected,[{year:2024,rows:[[id,'Test','A',12.23]]}],grants,registry),/Invalid amount/);
});

test('organization profiles use target counts, aliases, and only publish eligible campaign totals',()=>{
  const pages=organizationPages(base,influence,finance,day);
  const individual=JSON.parse(pages.get(key+id+'.json'));
  assert.equal(individual.name,'Registry name');
  assert.equal(individual.lobbying.contacts,3);
  assert.equal(individual.lobbying.targets[0][1],2);
  assert.equal(individual.donationCents,12345);
  assert.equal(individual.donationTransferredCents,12345);
  assert.equal(individual.covered,true);
  const {rows}=JSON.parse(pages.get('data/finance/org_loop_index.json'));
  for(const query of ['Alias','FI01120389',id,'Registry']) assert.equal(findOrganizations(rows,query)[0].id,id);
  const expired=organizationPages(base,influence,finance,expires2023);
  assert.ok(!expired.has(key+donor+'.json'));
  assert.equal(JSON.parse(expired.get(key+id+'.json')).donationCents,undefined);
});

test('agency meters share one signed comparison scale and expose negative invoice values',()=>{
  const buyer=chart({agencies:[['Agency A',-20000]]},{agencies:[['Agency A',40000]]},
    {procurement:[{year:2025}],grants:[{year:2026}]});
  assert.equal(buyer.match(/<li>/g).length,1);
  assert.match(buyer,/Ostolaskut 2025 · Avustukset 2026/);
  assert.match(buyer,/max="40000" value="20000"/);
  assert.match(buyer,/data-sign="negative"/);
  assert.match(buyer,/aria-valuetext="[^\"]*200,00/);
  assert.match(buyer,/max="40000" value="40000"/);
});

test('foreign filings are linked without mapping them to Finnish business numbers',()=>{
  assert.equal(filingKey('SE556051-4142'),'SE556051-4142');
  assert.equal(filingKey('../private'),'');
  assert.match(organizationLink({companyId:'SE556051-4142',actor:'Example'},String),/#\/organisaatio\/SE556051-4142/);
});

test('all register actors resolve to local files and purchases and grants sum across years',()=>{
  const read=file=>JSON.parse(readFileSync(new URL('../data/'+file+'.json',import.meta.url)));
  const input=read('finance/organization-sources'), disclosure=read('influence');
  assert.equal(input.vendors.length,500);
  assert.ok(input.sources.procurement.length>=4 && input.sources.grants.length);
  const pages=organizationPages(input,disclosure,{},day);
  let count=0;
  for(const r of disclosure.lobbying) {
    assert.ok(pages.has(key+filingKey(r.companyId)+'.json'));
    count+=r.targetIds.length;
  }
  let sum=0;
  for(const [path,body] of pages) {
    if(!path.startsWith(key)) continue;
    const record=JSON.parse(body);
    sum+=record.lobbying?.contacts || 0;
    for(const flow of [record.procurement,record.grants].filter(Boolean)) {
      assert.equal(flow.cents,Object.values(flow.byYear).reduce((a,b)=>a+b,0));
    }
  }
  assert.equal(sum,count);
});
