import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { publicParliament, readPolicy } from '../../etl/lib/editorial.mjs';
import { previewRecords } from './records.mjs';

// GitHub Pages serves directory indexes. All four entry points share one client.
const root = new URL('../../', import.meta.url);
const snapshot = JSON.parse(await readFile(new URL('data/parliament.json', root), 'utf8'));
const records = previewRecords(publicParliament(snapshot, await readPolicy()));
await writeFile(new URL('vaa/preview/records.json', root), JSON.stringify(records));
for (const path of ['vaalikone/', 'vaalikone/teot/', 'vaalikone/ohjelmat/', 'vaalikone/menetelmat/']) {
  const directory = new URL(path, root);
  await mkdir(directory, { recursive:true });
  await copyFile(new URL('vaa/preview/index.html', root), new URL('index.html', directory));
}
console.log('Built four VAA preview routes and verified', records.length, 'divisions.');
