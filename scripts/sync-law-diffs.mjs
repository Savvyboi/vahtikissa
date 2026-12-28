import { mkdir, writeFile, rename } from 'node:fs/promises';
import { readSource } from '../etl/pipelines/lawmaking-source.mjs';
import { comparisons, finlexXml, makeComparisons } from '../etl/pipelines/law-diffs.mjs';

const dir = new URL('../data/lawmaking/diffs/', import.meta.url);
const bills = await readSource('bills');
const requests = new Map();
async function getXml(url) {
  if (!requests.has(url)) requests.set(url, (async () => {
    const response = await fetch(url, {headers:{accept:'application/xml'}, signal:AbortSignal.timeout(60000)});
    if (!response.ok) throw new Error('Finlex ' + response.status + ' ' + url);
    const xml = await response.text();
    if (!xml.includes('<akomaNtoso')) throw new Error('Expected Akoma Ntoso ' + url);
    return xml;
  })());
  return requests.get(url);
}
const slug = id => id.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/-$/,'');
const records = new Map();
for (const config of comparisons) {
  const bill = bills.find(b=>b.vireilletuloEduskuntatunnus === config.matter);
  if (!bill?.fullText) throw new Error('Missing parliamentary bill ' + config.matter);
  const [old, act] = await Promise.all([
    getXml(finlexXml('statute-consolidated',config.statute,config.version)),
    getXml(finlexXml('statute',config.act))
  ]);
  const sections = makeComparisons(config,old,act);
  if (!records.has(config.matter)) records.set(config.matter, {matter:config.matter, title:bill.nimeketeksti, sections:[]});
  records.get(config.matter).sections.push(...sections);
}
await mkdir(dir,{recursive:true});
async function save(name, value) {
  const temp = new URL(name + '.' + process.pid + '.tmp',dir);
  await writeFile(temp, JSON.stringify(value,null,2) + '\n');
  await rename(temp,new URL(name,dir));
}
const index = {};
for (const [id, record] of records) {
  const name = slug(id) + '.json';
  await save(name,record);
  index[id] = name;
}
await save('index.json',index);
console.log('Saved', records.size, 'matters and', [...records.values()].reduce((n,r)=>n+r.sections.length,0), 'section comparisons');
