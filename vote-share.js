import { fetchJSONWithTimeout } from './app-utils.js';
import { SITE_URL } from './seo.js';

const labels = {
  fi: ['Pysyvä äänestyssivu', 'Kopioi linkki', 'Linkki kopioitu.', 'Kopioi valittu osoite.'],
  sv: ['Permanent omröstningssida (på finska)', 'Kopiera länk', 'Länken kopierades.', 'Kopiera den markerade adressen.'],
  en: ['Permanent vote page (in Finnish)', 'Copy link', 'Link copied.', 'Copy the selected address.']
};
let publishedVotes;

export async function mountVoteShare(root, { voteId, lang, current }) {
  if (!/^\d{4}-\d+-\d+$/u.test(voteId)) return;
  publishedVotes ||= fetchJSONWithTimeout('./data/search-votes.json')
    .then(ids => new Set(ids))
    .catch(() => { publishedVotes = null; });
  const ids = await publishedVotes;
  if (!current() || !ids?.has(voteId) || root.querySelector('.vote-share')) return;
  const heading = root.querySelector('h1');
  if (!heading) return;

  const [record, copy, copied, manual] = labels[lang] || labels.fi;
  const path = `/aanestykset/${voteId}.html`;
  const canonical = new URL(path, SITE_URL).href;
  const controls = document.createElement('div');
  controls.className = 'export-tools vote-share';
  controls.innerHTML = `<a href="${path}" hreflang="fi">${record}</a>
    <button type="button">${copy}</button><p role="status"></p><input type="url" aria-label="${record}" readonly hidden>`;
  const status = controls.querySelector('[role="status"]');
  const input = controls.querySelector('input');
  controls.querySelector('button').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(canonical);
      input.hidden = true;
      status.textContent = copied;
    } catch {
      input.hidden = false;
      input.value = canonical;
      input.focus();
      input.select();
      status.textContent = manual;
    }
  });
  heading.after(controls);
}
