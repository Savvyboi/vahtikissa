import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bauerAudioAdapter } from '../scripts/political-ads-bauer.mjs';
import { mtvAdapter } from '../scripts/political-ads-mtv.mjs';
import { pirmediatAdapter } from '../scripts/political-ads-pirmediat.mjs';
import { radioMediaAdapter } from '../scripts/political-ads-radio.mjs';

function textPdf(lines) {
  const escapePdf = line => line.replace(/[()\\]/gu, '\\$&').replace(/€/gu, '\\200');
  const stream = `BT /F1 9 Tf 11 TL 24 790 Td\n${lines.map(line => `(${escapePdf(line)}) Tj T*`).join('\n')}\nET`;
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
    `<< /Length ${Buffer.byteLength(stream, 'latin1')} >>\nstream\n${stream}\nendstream`
  ];
  let document = '%PDF-1.4\n';
  const offsets = [0];
  for (const [index, object] of objects.entries()) {
    offsets.push(Buffer.byteLength(document, 'latin1'));
    document += `${index + 1} 0 obj\n${object}\nendobj\n`;
  }
  const start = Buffer.byteLength(document, 'latin1');
  const xref = offsets.map((offset, index) => `${String(offset).padStart(10, '0')} ${index === 0 ? '65535 f' : '00000 n'} \n`).join('');
  return Buffer.from(`${document}xref\n0 ${offsets.length}\n${xref}trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${start}\n%%EOF`, 'latin1');
}

test('RadioMedia reads published PDF details and keeps two distinct spending scopes', async () => {
  const index = '<section class="disclosure-statement-list"><h2>Selaa avoimuusilmoituksia</h2><a class="disclosure-statement-list-item-pdf" href="/media/example.pdf">PDF</a></section>';
  const pdf = textPdf([
    'Rahoittajat (mainostajat)', 'Esimerkkijärjestö', 'Tyyppi Muu poliittinen toimija',
    'Maksajat (mikäli eri kuin rahoittaja)', 'Maksaja ry', 'Tyyppi Muu poliittinen toimija',
    'Mainoksen tiedot', 'Nimi / tunniste Esimerkki', 'Mainonta-aika 11.11.2026 - 24.11.2026',
    'Rahoitus', 'Mainontaan käytetty', 'kokonaissumma (€)', '10000', 'Mainoskampanjan kokonaissumma', '(€)', '20000',
    'Rahoituksen tyyppi Yksityinen rahoittaja', 'Rahoituksen lähde EU:n sisäpuolelta'
  ]);
  const [notice] = (await radioMediaAdapter.fetchNotices(async (_, options) => options?.format === 'pdf' ? pdf : index)).map(radioMediaAdapter.parseNotice);
  assert.equal(notice.sponsorName, 'Esimerkkijärjestö');
  assert.equal(notice.payerName, 'Maksaja ry');
  assert.equal(notice.publisherSpendCents, null);
  assert.equal(notice.adSpendCents, 1000000);
  assert.equal(notice.totalCampaignSpendCents, 2000000);
  assert.deepEqual(notice.channels, ['radio']);
});

test('Pirmediat reads multipurpose form fields without treating expenses as publisher-specific', async () => {
  const index = '<article><h1>Poliittisten mainosten avoimuusilmoitukset</h1><a href="/wp-content/uploads/2026/12/example-avoimuusilmoitus.pdf">Ilmoitus</a></article>';
  const pdf = textPdf([
    'Poliittisen mainonnan avoimuusilmoitus Pirmediat Oy:n julkaisemissa medioissa', 'MAINOKSEN RAHOITTAJA', 'Esimerkkijärjestö',
    'SÄHKÖPOSTIOSOITE (JOS JULKINEN)', 'public@example.invalid', 'Mainoksen tiedot', 'MAINOKSEN AIHE', 'Paikalliset palvelut',
    'MISSÄ MEDIOISSA MAINOS JULKAISTAAN? (VOIT VALITA MONTA VAIHTOEHTOA, JOS MAINOS JULKAISTAAN',
    'USEASSA ERI MEDIASSA)', 'Esimerkkilehti, Sydän-', 'Hämeen Lehti', 'MAINONTA ALKAA', '02.12.2026', 'MAINONTA PÄÄTTYY', '02.12.2026',
    'Mainoksen rahoitus', 'MAINOKSEEN KÄYTETTY RAHASUMMA (€), JOKA SISÄLTÄÄ ARVONLISÄVERON.', '464,35 euroa',
    'RAHASUMMAN LASKENNASSA KÄYTETTY MENETELMÄ', 'Mainos lehdessä', 'RAHOITUKSEN TYYPPI', 'Yksityinen rahoittaja',
    'RAHOITUKSEN LÄHDE', 'EU:n sisäpuolelta'
  ]);
  const rows = await pirmediatAdapter.fetchNotices(async (_, options) => options?.format === 'pdf' ? pdf : index);
  const [notice] = rows.map(pirmediatAdapter.parseNotice);
  assert.equal(notice.sponsorName, 'Esimerkkijärjestö');
  assert.equal(notice.adSpendCents, 46435);
  assert.equal(notice.publisherSpendCents, null);
  assert.equal(notice.totalCampaignSpendCents, null);
  assert.equal(notice.startDate, '2026-12-02');
  assert.deepEqual(notice.mediaBrands, ['Esimerkkilehti', 'Sydän-Hämeen Lehti']);
  assert.equal(JSON.stringify(rows).includes('public@example.invalid'), false);
});

test('MTV verifies the published Gatsby dataset and retains the distinct disclosure date', async () => {
  const page = nodes => ({ path: '/poliittinen-mainonta/avoimuusrekisteri/', result: { data: { notifications: { nodes } } } });
  assert.deepEqual(await mtvAdapter.fetchNotices(async (_, { format }) => {
    assert.equal(format, 'json');
    return page([]);
  }), []);
  const [notice] = (await mtvAdapter.fetchNotices(async () => page([{
    contentful_id: '14abc', publishDate: '2026-12-03T08:13:00Z', registerContent: { internal: { content: JSON.stringify({
      advertiserName: 'Ilmoittaja', payerName: 'Maksaja', campaignName: 'Kampanja'
    }) } }
  }]))).map(mtvAdapter.parseNotice);
  assert.equal(notice.noticeUrl, 'https://www.mtvspotti.fi/poliittinen-mainonta/ilmoitus/14abc');
  assert.equal(notice.publicationDate, '2026-12-03');
  assert.equal(notice.startDate, null);
});

test('Bauer Media excludes an image that has no reviewed transcription', async () => {
  const index = `<section class="block-single-article"><h3>Lue avoimuusilmoituksen klikkaamalla mainostajan nimeä</h3>
    <h2>2026</h2><h4><a href="https://purkki.bauermedia.fi/wl/?id=unreviewed">Mainostaja</a></h4><p>kampanja-aika 10.–23.12.</p></section>`;
  await assert.rejects(bauerAudioAdapter.fetchNotices(async (url, options) => {
    if (options?.format !== 'image') return index;
    assert.equal(url, 'https://purkki.bauermedia.fi/wl/?id=unreviewed&mode=list&download=1');
    return new Uint8Array([0]);
  }), /notice image needs review/u);
});

test('Bauer Media publishes the confirmed 2026 listing using registry fields', async () => {
  const url = 'https://purkki.bauermedia.fi/wl/?id=xzuZraujsGKELNdtq7wbuFQ8chceTJ0A';
  const name = 'Perussuomalaisten Keski-Uudenmaan aluevaltuustoryhmä';
  const index = `<section class="block-single-article"><h3>Lue avoimuusilmoituksen klikkaamalla mainostajan nimeä</h3>
    <h2>2026</h2><h4><a href="${url}">${name}</a></h4><p>kampanja-aika 10.–24.12.</p></section>`;
  const rows = await bauerAudioAdapter.fetchNotices(async requested => {
    assert.equal(requested, bauerAudioAdapter.source.url);
    return index;
  });
  assert.equal(rows.length, 1);
  const notice = bauerAudioAdapter.parseNotice(rows[0]);
  assert.equal(notice.noticeUrl, url);
  assert.equal(notice.advertiserName, name);
  assert.equal(notice.sponsorDisclosed, false);
  assert.deepEqual([notice.startDate, notice.endDate], ['2026-12-10', '2026-12-24']);
  assert.deepEqual([notice.payerName, notice.adSpendCents, notice.totalCampaignSpendCents, notice.fundingType, notice.fundingOrigin],
    [null, null, null, null, null]);
});
