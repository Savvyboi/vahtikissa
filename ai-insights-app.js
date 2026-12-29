import { escapeHTML as e, fetchJSONWithTimeout } from './app-utils.js';
let aiLabel;
import { emptyInsights, displayTagLabel, insightTags, currentInsight, matchesAITags, sameSource, validateRecordResult, voteSourcesPublishedByVote } from './ai-insights.js';

let index = emptyInsights(), pending, loadFailed = false, followingStore;
const detailRequests = new Map();
const L = (lang, fi, sv, en) => lang === 'sv' ? sv : lang === 'en' ? en : fi;
const text = (value, lang) => value?.[lang] || value?.fi || '';
const safeURL = value => { try { const url = new URL(value); return url.protocol === 'https:' ? url.href : ''; } catch { return ''; } };
const object = value => value && typeof value === 'object' && !Array.isArray(value);
function validIndex(value) {
  return value?.version === 1 && object(value.programmes) && ['votes','legislation'].every(kind => object(value.records?.[kind]) && Object.values(value.records[kind]).every(entry => object(entry) && typeof entry.fingerprint === 'string' && Array.isArray(entry.tags) && entry.tags.every(id => typeof id === 'string'))) &&
    Object.values(value.programmes).every(programme => object(programme) && typeof programme.id === 'string' && typeof programme.party === 'string' && Array.isArray(programme.tags) && programme.tags.every(tag => object(tag) && typeof tag.id === 'string' && object(tag.label) && ['fi','sv','en'].every(lang => typeof tag.label[lang] === 'string')));
}
export async function loadAIInsights({ refresh = false } = {}) {
  if (refresh) pending = null;
  if (!pending) pending = Promise.all([
    fetchJSONWithTimeout('./data/ai-insights.json', { cache: 'no-cache' }),
    import('./editorial.js').then(module => { aiLabel = module.aiLabel; }),
    import('./following-store.js').then(module => { followingStore = module.followingStore; })
  ]).then(([value]) => {
    if (!validIndex(value)) throw new Error('Invalid AI index');
    index = value; loadFailed = false;
  }).catch(() => { loadFailed = true; pending = null; });
  await pending;
  return index;
}
export function followedTags() {
  if (followingStore) return followingStore.selections().tags;
  // Keep the legacy synchronous filter cheap; mutations share Following's store.
  try {
    const value = JSON.parse(localStorage.getItem('vahtikissa-ai-tags') || '[]');
    return Array.isArray(value) ? value.filter(id => typeof id === 'string') : [];
  } catch { return []; }
}
export function aiInsightsState() { return { index, loadFailed }; }
export function selectedAITag() { return new URLSearchParams(location.hash.split('?')[1] || '').get('tag') || 'all'; }
export function filterAIItems(kind, items) {
  const selected = selectedAITag(), followed = followedTags();
  if (selected === 'all') return items;
  return items.filter(item => matchesAITags(currentInsight(index, kind, item), selected, followed));
}
const tagLink = (kind, id) => '#/' + kind + '?tag=' + encodeURIComponent(id);
export function aiTagBadges(kind, item, lang, { follow = false } = {}) {
  const entry = currentInsight(index, kind, item);
  if (!entry?.tags?.length) return '';
  const tags = new Map(insightTags(index).map(tag => [tag.id, tag]));
  return '<div class="ai-tags">' + entry.tags.filter(id => tags.has(id)).map(id => {
    const name = text(tags.get(id).label, lang);
    const link = '<a class="ai-tag" href="' + e(tagLink(kind, id)) + '">' + e(name) + '</a>';
    return follow ? '<span class="ai-topic-follow">' + link + followButton(id, lang, name) + '</span>' : link;
  }).join('') + '</div>';
}
export function programmeSearchText(party, programme) {
  const analysis = index.programmes[programme.id];
  return [programme.title, party.name.fi, party.name.sv, party.code, programme.year, programme.type,
    ...Object.values(analysis?.summary || {}),
    ...(analysis?.tags || []).flatMap(tag => [...Object.values(displayTagLabel(tag)), tag.quote])]
    .join(' ').toLocaleLowerCase('fi');
}

export function programmeAITags(id, lang) {
  const programme = index.programmes[id];
  if (!programme) return '';
  return '<details class="ai-programme-tags"><summary>' + aiLabel(lang, programme) + ' · ' + L(lang, 'Teemat ja lupaukset', 'Teman och löften', 'Themes and promises') + '</summary><p>' +
    L(lang, 'AI voi erehtyä. Teemayhteys ei osoita lupauksen toteutumista.', 'AI kan göra fel. Ett gemensamt tema visar inte att ett löfte har uppfyllts.', 'AI can make mistakes. A shared theme does not establish that a promise was kept.') +
    '</p>' + programme.tags.map(tag => '<div class="ai-programme-theme"><strong>' + e(text(displayTagLabel(tag), lang)) + '</strong><p>' +
      L(lang, tag.promise ? 'Ohjelman lupaus' : 'Ohjelman teema', tag.promise ? 'Löfte i programmet' : 'Tema i programmet', tag.promise ? 'Programme promise' : 'Programme theme') +
      '</p><blockquote>' + e(tag.quote) + '</blockquote><a href="' + e(tagLink('legislation', tag.id)) + '">' + L(lang, 'Ehdotukset', 'Förslag', 'Proposals') +
      '</a> · <a href="' + e(tagLink('votes', tag.id)) + '">' + L(lang, 'Äänestykset', 'Omröstningar', 'Votes') +
      '</a> ' + followButton(tag.id, lang) + '</div>').join('') + '</details>';
}
function followButton(id, lang, name) {
  const following = followedTags().includes(id);
  const label = followLabel(lang, following);
  return '<button type="button" class="ai-follow" data-ai-follow="' + e(id) + '" aria-pressed="' + following + '"' +
    (name ? ' data-ai-topic-name="' + e(name) + '" aria-label="' + e(label + ': ' + name) + '"' : '') + '>' + label + '</button>';
}
const followLabel = (lang, selected) => L(lang, selected ? 'Seurataan' : 'Seuraa teemaa',
  selected ? 'Följer' : 'Följ temat', selected ? 'Following' : 'Follow theme');
function notice(lang) {
  return L(lang, 'AI:n tuottama yhteenveto ja tunnisteet voivat sisältää virheitä. Tarkista tiedot alkuperäisestä lähteestä. Teemayhteys ei tarkoita puolueen tukea tai lupauksen toteutumista.',
    'AI-genererade sammanfattningar och taggar kan innehålla fel. Kontrollera originalkällan. Ett gemensamt tema innebär inte partiets stöd eller att ett löfte har uppfyllts.',
    'AI-generated briefs and tags can contain mistakes. Check the original source. A shared theme does not establish party support or fulfilment of a promise.');
}
function briefPanel(kind, item, lang) {
  return '<details class="ai-brief" data-ai-brief><summary><strong>' + aiLabel(lang) +
    '</strong><span>' + L(lang, 'AI voi erehtyä – tarkista lähde', 'AI kan göra fel – kontrollera källan', 'AI can make mistakes — check the source') +
    '</span></summary><div class="ai-brief-body"><div data-ai-brief-content role="status"></div><p class="ai-brief-scope" data-ai-scope hidden>' +
    L(lang, 'Vain metatiedot: ehdotuksen varsinaiset muutokset eivät sisälly tähän lyhennelmään.', 'Endast metadata: förslagets konkreta ändringar ingår inte i denna sammanfattning.', 'Metadata only: this brief does not describe the proposal’s substantive changes.') +
    '</p><details class="ai-brief-method"><summary>' + L(lang,'Lähteet ja rajaukset','Källor och avgränsningar','Sources and limits') +
    '</summary><p class="ai-notice">' + notice(lang) + '</p><div data-ai-evidence></div><p class="ai-provenance"></p><a href="' + e(safeURL(item.resultUrl || item.url || item.documentUrl)) + '" target="_blank" rel="noreferrer">' +
    L(lang, 'Alkuperäinen lähde', 'Originalkälla', 'Original source') + ' ↗</a></details></div></details>';
}

const briefAbbreviation = /(?:^|[^\p{L}.])(?:esim|mm|nk|ns|vrt|ks|nro|mom|jne|t\.ex|bl\.a|m\.m|m\.fl|nr|res|ca|etc|e\.g|i\.e|no|mr|mrs|ms|dr|prof|vs|vp|rd|\p{L})\.$/iu;

function briefParagraphs(text, language) {
  const paragraphs = text.split(/\r?\n\s*\r?\n/u).map(paragraph => paragraph.trim());
  if (paragraphs.length > 1 || text.length <= 280 || !Intl.Segmenter) return paragraphs;

  // Cached brief text often has no paragraph breaks. Keep the wording and
  // use sentence boundaries, avoiding short fragments and abbreviations.
  const sentences = [...new Intl.Segmenter(language, { granularity: 'sentence' }).segment(text)];
  const blocks = [];
  let start = 0;
  for (let i = 1; i < sentences.length; i++) {
    const { index, segment } = sentences[i];
    if (index - start < 195 || text.length - index < 85) continue;
    if (!/^[\s"'“‘«»„(]*\p{Lu}/u.test(segment) || briefAbbreviation.test(sentences[i - 1].segment.trimEnd())) continue;
    blocks.push(text.slice(start, index).trim());
    start = index;
  }
  blocks.push(text.slice(start).trim());
  return blocks;
}

function mountBrief(holder, kind, item, lang) {
  holder.innerHTML = briefPanel(kind, item, lang);
  const details = holder.querySelector('details'), content = holder.querySelector('[data-ai-brief-content]');
  let loaded = false;
  details.addEventListener('toggle', async () => {
    if (!details.open || loaded) return;
    loaded = true;
    const entry = currentInsight(index, kind, item);
    if (!entry || !/^[a-f0-9]{64}\.json$/.test(entry.file || '')) {
      content.textContent = L(lang, 'AI-lyhennelmää ei ole vielä saatavilla tälle tietueelle.', 'Ingen AI-sammanfattning finns ännu för denna post.', 'An AI brief is not yet available for this record.');
      return;
    }
    const load = async () => {
      content.textContent = L(lang, 'Ladataan lyhennelmää…', 'Sammanfattningen laddas…', 'Loading brief…');
      try {
        if (!detailRequests.has(entry.file)) detailRequests.set(entry.file, fetchJSONWithTimeout('./data/ai/' + entry.file).catch(error => { detailRequests.delete(entry.file); throw error; }));
        const result = await detailRequests.get(entry.file);
        if (result.kind !== kind || result.id !== item.id || !sameSource(kind, item, result.source)) throw new Error('Stale AI brief');
        if (kind === 'votes' && !voteSourcesPublishedByVote(result)) {
          content.textContent = L(lang, 'Äänestyksen AI-lyhennelmä odottaa lähteiden tarkistusta.', 'Omröstningens AI-sammanfattning väntar på källkontroll.', 'The vote brief is awaiting a source check.');
          return;
        }
        const validated = validateRecordResult(result, new Set(insightTags(index).map(tag => tag.id)));
        if (!holder.isConnected) return;
        details.querySelector('summary strong').innerHTML = aiLabel(lang, entry);
        holder.querySelector('[data-ai-scope]').hidden = false;
        const uid = 'ai-' + kind + '-' + String(item.id).replace(/[^a-z0-9-]/gi, '-');
        content.removeAttribute('role');
        content.innerHTML = '<div class="ai-language-tabs" role="tablist" aria-label="' + L(lang, 'Lyhennelmän kieli', 'Sammanfattningens språk', 'Brief language') + '">' +
          [['fi','Suomi'],['sv','Svenska'],['en','English']].map(([key, name]) => '<button type="button" role="tab" id="' + uid + '-tab-' + key + '" lang="' + key + '" data-ai-language="' + key + '" aria-controls="' + uid + '-panel" aria-selected="' + (key === lang) + '" tabindex="' + (key === lang ? '0' : '-1') + '">' + name + '</button>').join('') +
          '</div><div role="tabpanel" id="' + uid + '-panel" aria-labelledby="' + uid + '-tab-' + lang + '" lang="' + lang + '" tabindex="0" data-ai-brief-text></div>';
        const panel = content.querySelector('[role="tabpanel"]');
        const renderText = language => panel.replaceChildren(...briefParagraphs(validated.brief[language], language).map(text => {
          const paragraph = document.createElement('p');
          paragraph.textContent = text;
          return paragraph;
        }));
        renderText(lang);
        holder.querySelector('.ai-provenance').textContent = result.model + ' · ' + L(lang, 'Luotu', 'Skapad', 'Generated') + ' ' + new Date(result.generatedAt).toLocaleDateString(lang);
        const renderEvidence = language => {
          if (result.briefBasis !== 'document-excerpt' || !result.evidence?.length) return;
          const evidence = holder.querySelector('[data-ai-evidence]');
          evidence.replaceChildren();
          const passages = result.evidence.map(p => ({...p, language: p.language || result.documents?.find(d => d.url === p.url)?.language}));
          const matching = passages.filter(p => p.language === language);
          const scope = holder.querySelector('[data-ai-scope]');
          scope.textContent = language !== 'en' && !matching.length
            ? L(language, 'Suomenkielistä asiakirjaotetta ei ole saatavilla. Lähteet ovat muulla kielellä.', 'Svenskt dokumentutdrag saknas. Källorna är på ett annat språk.')
            : L(language,'Perustuu alkuperäisasiakirjan otteisiin. Ehdotuksen kuvaus ei yksin selitä kaikkia äänestysvaihtoehtoja.','Bygger på utdrag ur originaldokumentet. Beskrivningen av förslaget förklarar inte ensam alla omröstningsalternativ.','Based on original-document excerpts. The proposal description does not by itself explain every voting alternative.');
          scope.lang = language;
          for (const passage of matching.length ? matching : passages) {
            if (!safeURL(passage.url) || typeof passage.quote !== 'string') continue;
            const block = document.createElement('blockquote'), link = document.createElement('a');
            if (passage.language) block.lang = passage.language;
            block.textContent = passage.quote;
            link.href = safeURL(passage.url); link.target = '_blank'; link.rel = 'noreferrer';
            link.textContent = passage.document || L(lang,'Asiakirja','Dokument','Document');
            evidence.append(link,block);
          }
        };
        renderEvidence(lang);
        const buttons = [...content.querySelectorAll('[role="tab"]')];
        const select = button => {
          buttons.forEach(tab => { tab.setAttribute('aria-selected', String(tab === button)); tab.tabIndex = tab === button ? 0 : -1; });
          panel.lang = button.dataset.aiLanguage;
          panel.setAttribute('aria-labelledby', button.id);
          renderText(button.dataset.aiLanguage);
          renderEvidence(button.dataset.aiLanguage);
        };
        buttons.forEach((button, i) => {
          button.onclick = () => select(button);
          button.onkeydown = event => {
            const next = event.key === 'Home' ? 0 : event.key === 'End' ? 2 : event.key === 'ArrowRight' ? (i + 1) % 3 : event.key === 'ArrowLeft' ? (i + 2) % 3 : null;
            if (next === null) return;
            event.preventDefault(); select(buttons[next]); buttons[next].focus();
          };
        });
      } catch {
        if (!holder.isConnected) return;
        content.innerHTML = '<p>' + L(lang, 'Lyhennelmää ei voitu ladata.', 'Sammanfattningen kunde inte laddas.', 'The brief could not be loaded.') + '</p><button type="button" data-ai-retry>' + L(lang, 'Yritä uudelleen', 'Försök igen', 'Try again') + '</button>';
        content.querySelector('button').onclick = load;
      }
    };
    await load();
  });
}
export function decorateAI(root, { route, data, lang, rerender }) {
  const page = root.querySelector('.page,.easy-page');
  if (!page) return;
  if (['votes','legislation'].includes(route.page)) {
    const kind = route.page;
    if (route.id) {
      const item = data[kind]?.find(item => item.id === route.id);
      if (item) {
        const holder = document.createElement('section');
        holder.className = 'ai-insights';
        const anchor = kind === 'votes' ? page.querySelector('.result-block,.easy-vote-context + .easy-section') : page.querySelector('.matter-summary,.easy-callout,.legislation-process');
        if (anchor) anchor.after(holder); else page.append(holder);
        mountBrief(holder, kind, item, lang);
        const tags = document.createElement('div'); tags.innerHTML = aiTagBadges(kind, item, lang, { follow: true });
        holder.prepend(tags);
        if (tags.querySelector('[data-ai-follow]')) tags.insertAdjacentHTML('afterend', '<p data-ai-storage-status role="status"></p>');
      }
    } else {
      const section = document.createElement('details'); section.className = 'ai-monitor';
      const tags = insightTags(index), selected = selectedAITag(), followed = followedTags();
      section.innerHTML = '<summary>' + L(lang, 'Seuraa ohjelmateemoja', 'Följ programteman', 'Follow programme themes') + ' · <span data-ai-follow-count>' + followed.length + '</span></summary><div class="ai-monitor-body"><p>' + notice(lang) +
        '</p><p>' + L(lang, 'Seuratut teemat tallennetaan tähän selaimeen. Tarkastele päivityksiä valitsemalla seuratut teemat. Mukana ovat vain AI:n jo analysoimat tietueet.',
          'Följda teman sparas i denna webbläsare. Se uppdateringar genom att välja följda teman. Endast poster som AI redan analyserat ingår.',
          'Followed themes are saved in this browser. Select followed themes to review updates. Only records already analysed by AI are included.') +
        '</p><p><a href="#/following">' + L(lang, 'Seuratut: edustajat ja teemat', 'Följer: ledamöter och teman', 'Following: MPs and themes') + ' →</a></p><label>' + L(lang, 'Ohjelmateema', 'Programtema', 'Programme theme') + '<select data-ai-tag-filter>' +
        [['all', L(lang, 'Kaikki tietueet', 'Alla poster', 'All records')], ['followed', L(lang, 'Seuratut teemat', 'Följda teman', 'Followed themes')], ...tags.map(tag => [tag.id, text(tag.label, lang)])].map(([id, label]) => '<option value="' + e(id) + '" ' + (selected === id ? 'selected' : '') + '>' + e(label) + '</option>').join('') +
        '</select></label><p>' + (loadFailed ? L(lang, 'AI-tietoja ei voitu ladata.', 'AI-data kunde inte laddas.', 'AI data could not be loaded.') :
          Object.keys(index.records[kind]).length + ' ' + L(lang, 'analysoitua tietuetta', 'analyserade poster', 'analysed records')) +
        (loadFailed ? ' <button type="button" data-ai-index-retry>' + L(lang, 'Yritä uudelleen', 'Försök igen', 'Try again') + '</button>' : '') + '</p>' +
        (!tags.length ? '<p>' + L(lang, 'Ohjelmateemat tulevat näkyviin, kun AI-analyysi on valmis.', 'Programteman visas när AI-analysen är klar.', 'Programme themes will appear as AI analysis becomes available.') + '</p>' : '') +
        '<div class="ai-theme-list">' + tags.map(tag => '<details><summary>' + e(text(tag.label, lang)) + '</summary>' + followButton(tag.id, lang) +
          tag.references.map(ref => '<p><a href="' + e(safeURL(ref.url)) + '" target="_blank" rel="noreferrer">' + e(ref.party.toUpperCase() + ' · ' + ref.title + ' · ' + ref.year) +
            ' ↗</a> · ' + L(lang, ref.promise ? 'Lupaus' : 'Teema', ref.promise ? 'Löfte' : 'Tema', ref.promise ? 'Promise' : 'Theme') + '</p><blockquote>' + e(ref.quote) + '</blockquote>').join('') + '</details>').join('') + '</div><p data-ai-storage-status role="status"></p></div>';
      if (selected !== 'all') section.open = true;
      const anchor = page.querySelector('.page-head,.easy-hero');
      if (anchor) anchor.after(section); else page.prepend(section);
      section.querySelector('select').onchange = event => {
        const params = new URLSearchParams(location.hash.split('?')[1] || '');
        if (event.target.value === 'all') params.delete('tag'); else params.set('tag', event.target.value);
        location.hash = '#/' + kind + (params.size ? '?' + params : '');
      };
      section.querySelector('[data-ai-index-retry]')?.addEventListener('click', async () => { await loadAIInsights(); rerender(); });
    }
  }
  root.querySelectorAll('[data-ai-follow]').forEach(button => {
    button.onclick = () => {
      const result = followingStore?.toggleTag(button.dataset.aiFollow);
      let status = root.querySelector('[data-ai-storage-status]');
      if (!status) {
        status = document.createElement('p'); status.dataset.aiStorageStatus = ''; status.setAttribute('role', 'status');
        button.after(status);
      }
      if (!result?.ok) {
        const message = L(lang, 'Seurantaa ei voitu tallentaa: selaimen tallennustila ei ole käytettävissä.', 'Följningen kunde inte sparas: webbläsarlagring är inte tillgänglig.', 'Following could not be saved: browser storage is unavailable.');
        status.textContent = message;
        return;
      }
      status.textContent = L(lang, 'Valinta tallennettu tähän selaimeen.', 'Valet sparades i denna webbläsare.', 'Selection saved in this browser.');
      const set = new Set(followedTags());
      root.querySelectorAll('[data-ai-follow]').forEach(control => {
        const pressed = set.has(control.dataset.aiFollow); control.setAttribute('aria-pressed', String(pressed));
        const label = followLabel(lang, pressed);
        control.textContent = label;
        if (control.dataset.aiTopicName) control.setAttribute('aria-label', label + ': ' + control.dataset.aiTopicName);
      });
      root.querySelectorAll('[data-ai-follow-count]').forEach(count => { count.textContent = String(set.size); });
      if (!route.id && selectedAITag() === 'followed') rerender?.();
    };
  });
}
