import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { previewRecords } from './records.mjs';
import { vaaPages } from './pages.mjs';

// GitHub Pages serves directory indexes. All four entry points share one client.
const root = new URL('../../', import.meta.url);
const snapshot = JSON.parse(await readFile(new URL('data/parliament.json', root), 'utf8'));
const records = previewRecords(snapshot);
await writeFile(new URL('vaa/preview/records.json', root), JSON.stringify(records));
for (const [path, html] of await vaaPages()) {
  const directory = new URL(path, root);
  await mkdir(directory, { recursive:true });
  await writeFile(new URL('index.html', directory), html);
}
console.log('Built four VAA preview routes and verified', records.length, 'divisions.');
