import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { collectPreParliament } from '../etl/pipelines/pre-parliament.mjs';
const dir = new URL('../data/lawmaking/', import.meta.url);
const file = new URL('pre_parliament.json', dir);
const result = await collectPreParliament();
const previous = await readFile(file, 'utf8').then(JSON.parse).catch(error => {
  if (error.code !== 'ENOENT') throw error;
  return null;
});
if (previous && result.projects.length < previous.projects.length * .8) throw new Error('Unexpected project count drop');
await mkdir(dir, {recursive:true});
const temp = new URL('pre_parliament.' + process.pid + '.tmp', dir);
await writeFile(temp, JSON.stringify(result) + '\n');
await rename(temp, file);
console.log(result.projects.length, 'projects,', result.projects.filter(p => p.consultation).length, 'linked open consultations');
