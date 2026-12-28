import { escapeHTML as e } from '../../app-utils.js';
import { questionOverview } from '../../vote-match-overviews.js';
import { hasVote, minimum, policyShares, shuffled } from './model.js';
import { topics } from './policies.js';

export function newSession() {
  return { index: 0, mode: 'question', answers: {}, editing: null };
}

export function newPolicySession() {
  return { ...newSession(), mode: 'topics', topics: topics.map(topic => ({
    ...topic, options: shuffled(topic.options)
  })), selected: new Set(topics.map(topic => topic.id)) };
}

export function button(action, label, primary = false, disabled = false) {
  return `<button type="button" data-action="${action}" ${primary ? 'class="primary"' : ''} ${disabled ? 'disabled' : ''}>${label}</button>`;
}

export function answerName(t, answer) {
  if (answer?.choice === 'skip') return t.skipped;
  if (!hasVote(answer)) return t.unanswered;
  return [t.no, t.neutral, t.yes][answer.choice + 1] + (answer.weight === 2 ? ' · 2×' : '');
}

export function startOver(t) {
  return `<details class="reset"><summary>${t.again}</summary>
    <p>${t.confirm}</p>${button('reset', t.again)}${button('cancel', t.cancel)}</details>`;
}

export function topicPicker({ state, t, lang }) {
  return `<p class="eyebrow">${t.historical}</p><h1 id="prompt">${t.choose}</h1>
    <p>${t.topicHelp}</p><fieldset aria-labelledby="prompt">
    ${state.topics.map(topic => `<label class="option"><input type="checkbox" name="topic" value="${topic.id}"
        ${state.selected.has(topic.id) ? 'checked' : ''}>${topic[lang]}</label>`).join('')}</fieldset>
    <div class="actions">${button('start', t.start + ' →', true, !state.selected.size)}</div>`;
}

export function questionPage({ state, t, lang, items, blind, labels }) {
  const { index, answers, editing } = state;
  const item = items[index], answer = answers[item.id];
  const option = (value, label, note) => `<label class="option">
    <input type="radio" name="answer" value="${value}" ${answer?.choice === value ? 'checked' : ''}>
    <span>${e(label)}${note ? `<small>${note}</small>` : ''}</span></label>`;
  const options = blind
    ? item.options.map(o => option(o.id, o[lang])).join('') + option('none_of_these', t.none)
    : option(1, item.yesMeaning, t.yes) + option(-1, item.noMeaning, t.no) + option(0, t.neutral, t.midpoint);
  const title = blind ? item.prompt[lang] : item.headline;
  const more = index < items.length - 1;
  const next = editing ? t.save : more ? t.next : t.review;
  const canAdvance = blind ? answer?.choice && answer.choice !== 'skip' : hasVote(answer);
  return `<div class="row"><span class="eyebrow">${e(blind ? item[lang] : labels[item.topic])} · ${index + 1} / ${items.length}</span>
      <span class="steps" aria-hidden="true">${items.map((q, i) => `<i class="${i === index ? 'current' : answers[q.id]?.choice === 'skip' ? 'skipped' : answers[q.id]?.choice != null ? 'done' : ''}"></i>`).join('')}</span></div>
    <h1 id="prompt">${e(title)}</h1>
    ${blind ? `<p class="subtle">${t.hidden}</p>` : questionOverview(item, lang)}
    <fieldset aria-labelledby="prompt">${options}</fieldset>
    <div class="row"><label class="weight"><input name="double" type="checkbox" ${answer?.weight === 2 ? 'checked' : ''}>${t.important}</label>
      ${button('skip', t.skipItem)}</div>
    <div class="actions">${editing ? button('cancelEdit', t.cancel)
      : index || blind ? button('prev', '← ' + (index ? t.previous : t.choose)) : `<small>${e(item.document)}</small>`}
      ${button('next', next + ' →', true, !canAdvance)}</div>
    ${!editing && more && !blind ? button('review', t.review) : ''}`;
}

export function reviewPage({ state, t, lang, items, blind }) {
  let count = 0;
  const rows = items.map((item, i) => {
    const answer = state.answers[item.id];
    let choice = answerName(t, answer);
    if (blind && answer?.choice && answer.choice !== 'skip') {
      choice = item.options.find(o => o.id === answer.choice)?.[lang] ?? t.none;
      if (answer.weight === 2) choice += ' · 2×';
    }
    if (answer?.choice != null && answer.choice !== 'skip') count++;
    return `<button type="button" data-edit="${i}"><span>${i+1}. ${e(blind ? item[lang] : item.headline)}
      <small>${e(choice)}</small></span><span aria-hidden="true">✎</span></button>`;
  }).join('');
  const actions = `<div class="row">${button('back', '← ' + t.previous)}
    ${button('finish', blind ? t.reveal : t.compare, true, !count)}</div>`;
  return `<p class="eyebrow">${t.completed} · ${count} / ${items.length}</p>
    <h1>${t.review}</h1><p class="subtle">${blind ? t.hidden : t.minimum}</p>
    ${actions}<div class="review">${rows}</div>${items.length > minimum ? actions : ''}${startOver(t)}`;
}

export function policyResult({ items, state, t, lang, reveal }) {
  const { programmes, authors } = reveal;
  const { weights, total, none, skipped } = policyShares(items, state.answers, authors);
  const totals = Object.entries(programmes).map(([id, party]) => ({
    name: party[lang], value: weights[id] ?? 0
  })).sort((a,b) => b.value - a.value || a.name.localeCompare(b.name, lang));
  const rows = items.map((item, index) => {
    const answer = state.answers[item.id];
    const options = item.options.map(option => {
      const { party, passage } = authors[option.id];
      const selected = answer?.choice === option.id;
      const link = programmes[party].url + '#:~:text=' + encodeURIComponent(passage);
      return `<li class="${selected ? 'picked' : ''}">
        ${selected ? `<strong>✓ ${t.yourChoice}${answer.weight === 2 ? ' · 2×' : ''}</strong>` : ''}
        <p>${e(option[lang])}</p>
        <a href="${e(link)}" target="_blank" rel="noopener noreferrer" hreflang="fi">${e(programmes[party][lang])} · ${t.programme} (FI) ↗</a>
      </li>`;
    }).join('');
    return `<section class="reveal"><div class="row"><h2>${item[lang]}</h2><button type="button" data-edit="${index}">${t.edit}</button></div>
      ${!authors[answer?.choice] ? `<p>${answer?.choice === 'none_of_these' ? t.none : t.skipped}</p>` : ''}
      <ul>${options}</ul></section>`;
  }).join('');
  return `<p class="eyebrow">${t.historical}</p><h1>${t.policyResult}</h1>
    <p class="subtle">${total ? t.policyShare : t.noPolicy}</p>
    <details class="fold"><summary>${t.scoreMethod}</summary>
      <p>${t.policyFormula}</p><p>${t.policiesMethod}</p><p>${t.local}</p>
    </details>
    ${total ? totals.map(row => `<div class="share"><span>${e(row.name)}</span><meter aria-label="${e(row.name)}" value="${row.value}" max="${total}"></meter>
      <b>${Math.round(100 * row.value / total)} %</b></div>`).join('') : ''}
    <p class="subtle">${t.none} · ${none} &nbsp; ${t.skipped} · ${skipped}</p>
    ${rows}${button('topics', t.choose)}${startOver(t)}`;
}
