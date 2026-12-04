import { extractText, getDocumentProxy } from 'unpdf';

export async function readNoticePdf(readPage, url) {
  const data = await readPage(url, { format: 'pdf' });
  if (!(data instanceof Uint8Array)) throw new Error('Expected PDF bytes');
  const document = await getDocumentProxy(new Uint8Array(data), { isEvalSupported: false, stopAtErrors: true });
  try {
    if (document.numPages > 30) throw new Error('Disclosure PDF exceeds 30 pages');
    const { text } = await extractText(document, { mergePages: true });
    if (!text.trim()) throw new Error('Disclosure PDF does not contain extractable text');
    return text.normalize('NFC');
  } finally {
    await document.loadingTask.destroy();
  }
}
