import { mkdir, readFile, rename, writeFile, stat } from 'node:fs/promises';
import { createWriteStream } from 'node:fs';
import { pipeline } from 'node:stream/promises';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { helsinkiDate } from '../campaign-finance-data.js';
import { buildSources, selectOrganizations } from '../etl/pipelines/organizations.mjs';
import { collectGrants } from '../etl/pipelines/grants.mjs';

const root = new URL('../',import.meta.url);
const cache = new URL('etl/cache/',root);
const invoiceDir = new URL('procurement/',cache);
const offline = process.argv.includes('--offline');
const today = helsinkiDate();
const read = async file=>JSON.parse(await readFile(file,'utf8'));
const save = async (file,value)=>{
  const temp = new URL(file.href+'.'+process.pid+'.tmp');
  await writeFile(temp,JSON.stringify(value)+'\n');
  await rename(temp,file);
};
async function download(url,file) {
  const temp = new URL(file.href+'.tmp');
  const response = await fetch(url,{signal:AbortSignal.timeout(900000)});
  if (response.status!==200) throw new Error('HTTP '+response.status+' for '+url);
  await pipeline(response.body,createWriteStream(temp));
  await rename(temp,file);
}
function streamFiles(args,input='') {
  return new Promise((resolve,reject)=>{
    const task = spawn(process.platform==='win32'?'python':'python3',
      [fileURLToPath(new URL('etl/pipelines/organization-sources.py',root)),...args],
      {stdio:['pipe','inherit','inherit'],windowsHide:true});
    task.on('error',reject);
    task.on('close',code=>code===0?resolve():reject(new Error('Source import failed with '+code)));
    task.stdin.end(input);
  });
}

await mkdir(invoiceDir,{recursive:true});
const manifest = new URL('sources.json',invoiceDir);
if (!offline) {
  const catalogue = 'https://avoindata.suomi.fi/data/api/3/action/package_show?id=ba96a638-67bf-4747-b084-c78ccfe052e9';
  const response = await fetch(catalogue,{signal:AbortSignal.timeout(60000)});
  if (!response.ok) throw new Error('Procurement catalogue HTTP '+response.status);
  const {result} = await response.json();
  const sources = [];
  for (const resource of result.resources) {
    const {url,last_modified:modified} = resource;
    const match = /\/th_data_(\d{4})\.csv$/u.exec(url);
    if (!match || Number(match[1]) < 2023) continue;
    if (new URL(url).origin!=='https://avoindata.suomi.fi') throw new Error('Unexpected procurement host');
    sources.push({year:Number(match[1]),url,modified});
  }
  if (![2023,2024,2025,2026].every(year=>sources.some(x=>x.year===year)) || new Set(sources.map(s=>s.year)).size!==sources.length)
    throw new Error('Incomplete or duplicate procurement years');
  for (const {year,url} of sources) {
    await download(url,new URL('th_data_'+year+'.csv',invoiceDir));
    await streamFiles([String(year)]);
  }
  await save(manifest,sources);
}
const invoices = await Promise.all((await read(manifest)).map(async entry=>({
  ...entry,...await read(new URL('th_data_'+entry.year+'.json',invoiceDir))
})));
const local = name=>read(new URL('data/'+name+'.json',root));
const selected = selectOrganizations(await local('influence'), await local('campaign-finance'),
  await local('lawmaking/committee_experts'),invoices,today);
const archive = new URL('ytj.zip',cache);
const modified = await stat(archive).catch(error=>{if(error.code!=='ENOENT')throw error;});
if (!offline && (!modified || helsinkiDate(modified.mtime).slice(0,7)!==today.slice(0,7)))
  await download('https://avoindata.prh.fi/opendata-ytj-api/v3/all_companies',archive);
if (!offline || process.argv.includes('--reindex')) await streamFiles(['companies'],JSON.stringify([...selected.ids]));
const registry = await read(new URL('ytj.json',cache));
const grants = await collectGrants({offline});
const data = buildSources(selected,invoices,grants,registry);
const count = key=>Object.values(data.organizations).filter(row=>row[key]).length;
if (selected.vendors.length!==500 || !count('industry_code') || !count('grants')) throw new Error('Incomplete organization data');
await mkdir(new URL('data/finance/',root),{recursive:true});
await save(new URL('data/finance/organization-sources.json',root),data);
console.log(selected.ids.size,'organizations,',count('procurement'),'vendors,',count('grants'),'grant recipients,',count('industry_code'),'industries.');
