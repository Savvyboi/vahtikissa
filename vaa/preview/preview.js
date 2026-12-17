import { readingMode, readingModeURL } from '../../reading-mode.js';
import { escapeHTML as e } from '../../app-utils.js';
import { questionCards } from '../../vote-match-questions.js';
import { compareVotes, hasVote } from './model.js';
import { newSession, newPolicySession, button, topicPicker, questionPage, reviewPage, policyResult } from './questionnaire.js';
import { division, evidence, voteResult } from './results.js';
import { copy } from './copy.js';

const routes = {
  hub: '/vaalikone/',
  votes: '/vaalikone/teot/',
  policies: '/vaalikone/ohjelmat/',
  methods: '/vaalikone/menetelmat/',
};
const parliamentUrl = 'https://www.eduskunta.fi/fi/avoin-data/mita-on-avoin-data';
const archiveUrl = 'https://www.fsd.tuni.fi/pohtiva/';
const root = document.documentElement;
const main = document.querySelector('#vaa-content');
const languageInput = document.querySelector('#vaa-language');
const themeInput = document.querySelector('#vaa-theme');
const simpleInput = document.querySelector('#vaa-simple');
const settings = document.querySelector('.settings');
const sessions = { votes: newSession(), policies: newPolicySession() };
let records, reveal;

function currentPage() {
  const path = location.pathname.replace(/\/(?:index\.html)?$/u, '') + '/';
  return Object.keys(routes).find(key => routes[key] === path) ?? 'hub';
}

function savedPreference(name) {
  try { return localStorage.getItem(`vahtikissa-${name}`); } catch { return null; }
}

function readPreference(name, allowed, fallback) {
  const requested = new URLSearchParams(location.search).get(name);
  if (allowed.includes(requested)) return requested;
  const remembered = savedPreference(name);
  return allowed.includes(remembered) ? remembered : fallback;
}

function savePreference(name, value) {
  try { localStorage.setItem(`vahtikissa-${name}`, value); } catch {}
}

let language = readPreference('lang', ['fi', 'sv'], 'fi');
const prefersDark = matchMedia('(prefers-color-scheme: dark)');
let theme = readPreference('theme', ['forest', ...Array.from(themeInput.options, option => option.value)], 'system');
if (theme === 'forest') theme = 'art';
let view = readingMode(location.search, savedPreference('view'));

function applyTheme() {
  root.dataset.theme = theme === 'system' ? (prefersDark.matches ? 'art-dark' : 'art') : theme;
  themeInput.value = theme;
  document.querySelector('.brand-mark img').src = '/assets/cat-logo.svg' + (theme === 'contrast' ? '#contrast' : '');
}

applyTheme();
prefersDark.addEventListener('change', applyTheme);

function methodsPage(text, easy) {
  return `<h1>${text.methods}</h1><p>${easy ? text.easyMethodsIntroduction : text.methodsIntroduction}</p>
    <section class="vaa-method-section">
      <h2>${text.votes.title}</h2>
      <p>${easy ? text.easyVotesMethod : text.votesMethod}</p>
      <p>${text.methodLimit}</p>
      <p>${easy ? text.easyVoteLimits : text.voteLimits}</p>
    </section>
    <section class="vaa-method-section">
      <h2>${text.policies.title}</h2>
      <p>${easy ? text.easyPoliciesMethod : text.policiesMethod}</p>
      <p>${easy ? text.easyPolicyLimits : text.policyLimits}</p>
    </section>
    <section class="vaa-method-section">
      <h2>${text.sources}</h2>
      <p>${text.sample}</p>
      <ul>
        <li><a class="vaa-text-link" href="${parliamentUrl}">${text.parliament}</a></li>
        <li><a class="vaa-text-link" href="${archiveUrl}">${text.archive}</a></li>
      </ul>
    </section>
    <section class="vaa-method-section">
      <h2>${text.privacy}</h2>
      <p>${text.local}</p>
    </section>`;
}

function setUrlPreferences(url) {
  const next = readingModeURL(url, view);
  next.searchParams.set('lang', language);
  next.searchParams.set('theme', theme);
  return next;
}

function context() {
  const page = currentPage();
  const blind = page === 'policies';
  const state = sessions[page];
  const { questions, topics } = questionCards(language);
  const items = blind ? state.topics.filter(topic => state.selected.has(topic.id)) : questions;
  return { page, state, t: copy[language], lang: language, blind, items, labels: topics, records, reveal };
}

function content(ctx, easy) {
  const { page, state, t, blind } = ctx;
  if (page === 'methods') return methodsPage(t,easy);
  if (page === 'hub') return `<h1>${t.hub}</h1>${['votes','policies'].map(key =>
      `<a class="path" data-route="${key}" href="${routes[key]}">
        <h2>${t[key].title} →</h2>
        <p>${easy ? t[key].easyDescription : key === 'votes' ? t.voteIntro : t.policyIntro}</p>
      </a>`).join('')}<p class="subtle">${t.local}</p>`;
  if (state.mode === 'topics') return topicPicker(ctx);
  if (state.mode === 'review') {
    if (state.loading) return `<p role="status">${t.loading}</p>`;
    if (state.failed) return `<p role="alert">${t.failed}</p>${button('finish',t.retry,true)}${button('back',t.previous)}`;
    return reviewPage(ctx);
  }
  if (state.mode === 'result') return blind ? policyResult(ctx) : voteResult(ctx);
  return questionPage(ctx);
}

function render(focus = true) {
  const ctx = context();
  const { t, page, state } = ctx;
  const easy = view === 'simple';
  root.lang = language;
  document.querySelector('.parliament img').alt = t.photoAlt;
  root.dataset.view = view;
  languageInput.value = language;
  simpleInput.checked = easy;
  document.querySelector('.vaa-nav').setAttribute('aria-label', t.hub);
  document.querySelectorAll('[data-copy]').forEach(node => { node.textContent = t[node.dataset.copy]; });
  const title = t[page].title ?? t[page];
  document.title = title + ' (' + t.demo.toLowerCase() + ') · ' + t.brand;
  const canonical = document.querySelector('link[rel=canonical]');
  if (canonical) canonical.href = new URL(routes[page], canonical.href).href;
  document.querySelector('#engine-title').textContent = state ? title : t.election;
  document.querySelector('.meta .eyebrow').hidden = !state;
  document.querySelector('#engine-intro').textContent = !state ? (easy ? t.easyIntroduction : t.introduction)
    : easy ? t[page].easyDescription : ctx.blind ? t.policyIntro : state.mode === 'result' ? t.voteResultIntro : t.voteIntro;
  main.innerHTML = content(ctx,easy);
  updateLinks(page);
  if (focus) {
    main.focus({ preventScroll: true });
    window.scrollTo({ top: 0, behavior: 'instant' });
  }
}

function updateLinks(page) {
  document.querySelectorAll('[data-route]').forEach(link => {
    const key = link.dataset.route;
    link.href = setUrlPreferences(new URL(routes[key], location.origin)).href;
    if (key === page) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });
}

document.addEventListener('click', event => {
  if (!settings.contains(event.target)) settings.open = false;
  const link = event.target.closest('a[data-route]');
  if (!link || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.button) return;
  event.preventDefault();
  settings.open = false;
  if (link.dataset.route !== currentPage()) history.pushState(null, '', link.href);
  render();
});
window.addEventListener('popstate', () => {
  history.replaceState(null, '', setUrlPreferences(location.href));
  settings.open = false;
  render();
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && settings.open) {
    settings.open = false;
    settings.querySelector('summary').focus();
  }
});

// All answer state stays in memory. Load the same complete dataset regardless of choices.
async function finish(ctx) {
  const { state, blind } = ctx;
  if (state.loading) return;
  state.loading = true;
  state.failed = false;
  render();
  try {
    if (blind) reveal ??= await import('./reveal.js');
    else if (!records) {
      const response = await fetch('/vaa/preview/records.json');
      if (!response.ok) throw new Error('Missing vote data');
      const data = await response.json();
      if (data.length !== ctx.items.length || !ctx.items.every((q,i) =>
        q.id === data[i].id && q.document === data[i].document)) throw new Error('Division mismatch');
      records = data;
    }
    if (!blind && !hasVote(state.answers[ctx.items[state.index].id])) {
      state.index = Math.max(0, ctx.items.findIndex(item => hasVote(state.answers[item.id])));
    }
    state.mode = 'result';
  } catch {
    state.failed = true;
  } finally {
    state.loading = false;
    if (currentPage() === ctx.page) render();
  }
}

// Build per-member explanations on demand instead of thousands of hidden rows.
main.addEventListener('toggle', event => {
  const detail = event.target;
  if (!detail.open || !detail.classList.contains('rank') || !detail.isConnected) return;
  const host = detail.querySelector('[data-evidence]');
  if (!host.hasChildNodes()) host.innerHTML = evidence(context(), host.dataset.kind, host.dataset.evidence);
}, true);

main.addEventListener('change', event => {
  const input = event.target;
  const ctx = context();
  const { state, items, blind } = ctx;
  if (!state) return;
  const item = items[state.index];
  if (input.name === 'topic') {
    if (input.checked) state.selected.add(input.value);
    else state.selected.delete(input.value);
    main.querySelector('[data-action="start"]').disabled = !state.selected.size;
  } else if (input.name === 'answer' || input.name === 'double') {
    const chosen = main.querySelector('[name="answer"]:checked');
    state.answers[item.id] = {
      choice: chosen ? (blind ? chosen.value : Number(chosen.value)) : null,
      weight: main.querySelector('[name="double"]').checked ? 2 : 1
    };
    main.querySelector('[data-action="next"]').disabled = !chosen;
  } else if (input.name === 'division') {
    state.index = Number(input.value);
    updateDivision(ctx);
  } else if (input.name === 'group1' || input.name === 'group2') {
    const other = main.querySelector(input.name === 'group1' ? '[name="group2"]' : '[name="group1"]');
    if (other.value === input.value) {
      other.value = [...other.options].find(o => o.value !== input.value).value;
    }
    state[input.name] = input.value;
    state[other.name] = other.value;
    render(false);
    main.querySelector('#pair').open = true;
    main.querySelector('[name="' + input.name + '"]').focus({ preventScroll:true });
  }
});

function updateDivision(ctx) {
  main.querySelector('#division').innerHTML = division(ctx, compareVotes(records, ctx.state.answers).groups);
  main.querySelector('[name="division"]').focus({ preventScroll:true });
}

main.addEventListener('click', event => {
  const target = event.target.closest('button');
  if (!target) return;
  const ctx = context();
  const { page, state, items, blind } = ctx;
  const { action, edit, inspect } = target.dataset;
  if (inspect != null) {
    state.index = Number(inspect);
    updateDivision(ctx);
    main.querySelector('#division').scrollIntoView({ behavior:'instant' });
    return;
  }
  if (edit != null) {
    state.index = Number(edit);
    state.editing = { mode: state.mode, answer: state.answers[items[state.index].id] };
    state.mode = 'question';
  } else if (action === 'finish') {
    finish(ctx);
    return;
  } else if (action === 'review') {
    state.failed = false;
    state.mode = 'review';
  } else if (action === 'back') {
    state.failed = false;
    state.mode = 'question';
  } else if (action === 'reset') {
    sessions[page] = blind ? newPolicySession() : newSession();
  } else if (action === 'cancel') {
    const reset = target.closest('details');
    reset.open = false;
    reset.querySelector('summary').focus();
    return;
  } else if (action === 'topics') {
    state.mode = 'topics';
  } else if (action === 'start') {
    state.index = 0;
    state.mode = 'question';
  } else if (action === 'prev') {
    if (state.index === 0) state.mode = 'topics';
    else state.index--;
  } else if (['next', 'skip', 'cancelEdit'].includes(action)) {
    const id = items[state.index].id;
    if (action === 'skip') state.answers[id] = { choice: 'skip', weight: 1 };
    if (state.editing) {
      if (action === 'cancelEdit') state.answers[id] = state.editing.answer;
      state.mode = state.editing.mode;
      state.editing = null;
      if (!blind && state.mode === 'result' && !hasVote(state.answers[id])) {
        state.index = items.findIndex(q => hasVote(state.answers[q.id]));
        if (state.index === -1) {
          state.index = 0;
          state.mode = 'review';
        }
      }
    } else if (state.index < items.length - 1) state.index++;
    else state.mode = 'review';
  }
  render();
});

languageInput.addEventListener('change', () => {
  language = languageInput.value;
  savePreference('lang', language);
  history.replaceState(null, '', setUrlPreferences(location.href));
  render(false);
});

themeInput.addEventListener('change', () => {
  theme = themeInput.value;
  savePreference('theme', theme);
  history.replaceState(null, '', setUrlPreferences(location.href));
  applyTheme();
  updateLinks(currentPage());
});

simpleInput.addEventListener('change', () => {
  view = simpleInput.checked ? 'simple' : 'full';
  savePreference('view', view);
  history.replaceState(null, '', setUrlPreferences(location.href));
  render(false);
});

render(false);
