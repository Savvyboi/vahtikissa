import { choiceLabel, escapeHTML as e, fetchJSONWithTimeout, formatDate } from './app-utils.js';
import { snapshotTime } from './editorial.js';
import { methodology, partyBadge, partyCode, sourceChip } from './civic-ui.js';
import { pledgeConflict } from './pledge-data.js';
import { scoreVoteMatch, voteValue } from './participation-tools-data.js';
import { quizContent } from './vote-match-questions.js';
import { mapChart, radarChart, support } from './vote-match-charts.js';

function label(choice, { lang, t }) {
  if (!choice) return t('missing');
  return ['neutral', 'skip', 'tie'].includes(choice) ? t(choice) : choiceLabel(choice, lang).toLocaleUpperCase(lang);
}

function source(vote, { lang, t }) {
  const link = (url, text) => /^https:\/\/(?:[a-z0-9-]+\.)*eduskunta\.fi\//iu.test(url)
    ? `<a href="${e(url)}" target="_blank" rel="noopener noreferrer">${e(text)} ↗</a>` : '';
  const sv = lang === 'sv' && vote.questionSv;
  return sourceChip(lang, `<p lang="${sv ? 'sv' : 'fi'}">${e(sv ? vote.titleSv : vote.title)} · ${e(sv ? vote.questionSv : vote.question)}</p>
    <div class="participation-actions">${link(vote.documentUrl, t('officialBill') + ' · ' + vote.document)}
      ${link(vote.resultUrl, t('votes') + ' · ' + vote.id)} ${snapshotTime(lang, vote)}</div>`);
}

function agreement(answer, actual, options) {
  const value = voteValue(actual, options.neutralAbsences);
  if (value === null || ['absent', 'abstain'].includes(actual)) return ['missing', '–'];
  const distance = Math.abs(voteValue(answer) - value);
  return distance === 0 ? ['agree', '✓'] : distance === 1 ? ['differ', '×'] : ['partial', '½'];
}

const percent = row => Math.round(100 * row.earned / row.weight) + '%';
const tally = (counts, context) => ['yes', 'no'].map(choice => label(choice, context) + ' ' + counts[choice]).join(' · ');

function ranking(row, { selected, answers, options, t }) {
  const barcode = selected.map(({ id }) => {
    const [state, symbol] = agreement(answers[id], row.positions[id], options);
    return `<i class="vm-${state}">${symbol}</i>`;
  }).join('');
  return `<li><button class="vm-ranking" data-compare="${e(row.key)}" aria-label="${e(row.name)} · ${percent(row)} · ${e(t('details'))}">
    ${row.badge}${row.party ? e(row.name) : ''}<span class="vm-compare-score"><b>${percent(row)}</b>
    <span class="vm-barcode" aria-hidden="true">${barcode}</span></span></button></li>`;
}

function breakdown(row, context) {
  const { selected, answers, options, t, scores, lang } = context;
  return `<ul class="participation-evidence">${selected.map(vote => {
    const { id, headline } = vote;
    const position = row.positions[id], group = row.party ? row.groups[id] : row.id;
    const counts = scores.splits[id][group];
    const [state, symbol] = agreement(answers[id], position, options);
    const line = counts && counts.yes !== counts.no && ['yes', 'no'].includes(position)
      ? (counts.yes > counts.no) === (position === 'yes') ? 'aligned' : 'rebel' : '';
    return `<li><div><i class="vm-${state}">${symbol}</i>
      <a href="#/votes/${encodeURIComponent(id)}">${options.stars[id] ? '★ ' : ''}${e(headline)}</a></div>
      <small>${e(formatDate(vote.date, lang))} · ${e(t('yourChoice'))} <b>${e(label(answers[id], context))}</b> ·
        ${e(t('recordedChoice'))} <b>${e(label(position, context))}</b></small>
      ${counts ? `<div class="vm-counts">${partyBadge(group)} ${e(tally(counts, context))}
      ${row.party && line ? `<strong class="vm-${line}">${e(t(line))}</strong>` : ''}</div>` : ''}
      ${source(vote, context)}</li>`;
  }).join('')}</ul>`;
}

export function strongestSplit(selected, scores, group) {
  return selected.flatMap(vote => {
    const counts = scores.splits[vote.id][group];
    if (!counts?.yes || !counts.no) return [];
    return [{ vote, counts, share: Math.min(counts.yes, counts.no) / (counts.yes + counts.no) }];
  }).sort((a, b) => b.share - a.share)[0];
}

export function topGroups(parties) {
  const [first] = parties;
  return parties.filter(row => row.earned * first.weight === first.earned * row.weight && row.compared === first.compared);
}

function highlights(context) {
  const { scores, selected, t, options, ballots } = context;
  const leaders = topGroups(scores.parties);
  const outside = leaders.length && scores.members.find(row => !leaders.some(group => group.id === row.party));
  const split = leaders.map(group => ({ group, ...strongestSplit(selected, scores, group.id) }))
    .filter(item => item.vote).sort((a, b) => b.share - a.share)[0];
  const alerts = leaders.flatMap(group => selected.filter(vote => options.stars[vote.id] &&
    pledgeConflict(group.id, vote, ballots[vote.id])).map(vote => ({ group, vote })));
  return `${leaders.length ? `<div class="vm-legend">${e(t('top'))} · ${percent(leaders[0])}
    ${leaders.map(group => `<button data-compare="${e(group.key)}">${group.badge}</button>`).join('')}</div>` : ''}
    <div class="participation-match-grid vm-highlights">
    <article><h3>${e(t('outsider'))}</h3>${outside ?
      `<button data-compare="${e(outside.key)}">${outside.badge} ${e(outside.name)} · ${percent(outside)}</button>` : e(t('noMatches'))}</article>
    <article><h3>${e(t('split'))}</h3>${split?.group.badge || ''}
    ${split ? `<a href="#/votes/${encodeURIComponent(split.vote.id)}">${e(split.vote.headline)}</a>
      <div>${e(tally(split.counts, context))}</div>` : e(t(leaders.length ? 'unified' : 'noMatches'))}</article></div>
    ${alerts.map(({ group, vote: { id, headline } }) => `<a class="vm-alert" href="#/tools/promise-index?party=${encodeURIComponent(group.id)}&amp;vote=${encodeURIComponent(id)}">
      ★ ${group.badge} ${e(t('conflict'))} · ${e(headline)} · ${e(t('promiseIndex'))} →</a>`).join('')}`;
}

function renderMatches(root, context, focus) {
  const { t, members, topics, scores, selected, answers, options, draft } = context;
  const self = { name: t('self'), ...support(answers, selected, options) };
  const rows = new Map();
  for (const [kind, records] of [['parties', scores.allParties], ['members', scores.allMembers]]) {
    for (const row of records) {
      const member = kind === 'members' && members.get(row.id);
      Object.assign(row, support(row.positions, selected, options), {
        name: member ? [member.firstName, member.lastName].join(' ') : partyCode(row.id),
        key: kind + '/' + row.id, badge: partyBadge(row.party || row.id)
      });
      rows.set(row.key, row);
    }
  }
  const list = (kind, records) => `<section><h3>${e(t(kind))} · ${records.length}</h3>
    ${records.length ? `<ol class="participation-results">${records.map(row => ranking(row, context)).join('')}</ol>` : e(t('noMatches'))}</section>`;
  root.innerHTML = `<h2 tabindex="-1">${e(t('matchResults'))}</h2>
    <p>${scores.answered} ${e(t('answers'))} · ${e(t('minimum'))} ${scores.minimum}</p>
    <details class="vm-method"><summary>${e(t('scoreMethod'))}</summary>
      <p>${e(t('quizScoring'))}</p><p>${e(t('quizRule'))}</p><p>${e(t('quizPrivacy'))}</p>
    </details>
    ${highlights(context)}
    <label class="vm-select">${e(t('compareWith'))}
      <select data-compare-select>${[...rows.values()].map(row => `<option value="${e(row.key)}">${e(row.name)}${row.party ? ' · ' + e(partyCode(row.party)) : ''}</option>`).join('')}</select>
    </label>
    <div class="participation-match-grid vm-charts">
      ${mapChart(self, scores.allMembers, scores.allParties, t)}
      <section class="vm-chart"><h3 tabindex="-1" data-radar-title>${e(t('spider'))}</h3><div data-radar></div></section>
    </div>
    <p class="vm-explain">${e(t('axes'))}</p>
    <details class="vm-breakdown"><summary>${e(t('breakdown'))} · <span data-vote-name></span></summary><div data-vote-details></div></details>
    <p>${e(t('barcode'))} · ${e(t('details'))} ↓</p>
    <div class="participation-match-grid vm-lists">${list('members', scores.members)}${list('party', scores.parties)}</div>`;
  const select = root.querySelector('[data-compare-select]');
  const details = root.querySelector('.vm-breakdown');
  function compare(row, expand = true, scroll = false) {
    if (!row) return;
    draft.comparison = select.value = row.key;
    root.querySelectorAll('[data-compare]').forEach(button => button.setAttribute('aria-pressed', button.dataset.compare === row.key));
    root.querySelector('[data-radar]').innerHTML = radarChart(self, row, topics, t);
    root.querySelector('[data-vote-name]').textContent = row.name + ' · ' + (row.compared >= scores.minimum ? percent(row) : t('noMatches'));
    root.querySelector('[data-vote-details]').innerHTML = `${row.badge} <a href="#/${e(row.key)}">${e(row.name)} ↗</a>
      · ${row.compared} / ${scores.answered}
      ${row.weight ? ` · ${row.earned} / ${row.weight} × 100 = ${percent(row)}` : ''}${breakdown(row, context)}`;
    details.open = expand;
    if (scroll) root.querySelector('[data-radar-title]').focus();
  }
  root.onclick = event => {
    const target = event.target.closest('[data-compare]');
    if (target) compare(rows.get(target.dataset.compare), true, true);
  };
  select.onchange = () => compare(rows.get(select.value));
  compare(rows.get(draft.comparison) || scores.members[0] || scores.parties[0] || scores.allMembers[0], false);
  if (focus) root.querySelector('h2').focus();
}

export async function mountQuiz(root, context) {
  const { t, lang, data, loader, current, draft } = context;
  const { questions, topics } = quizContent(data.votes, lang);
  const total = questions.length;
  if (total < 3) {
    root.textContent = t('quizUnavailable');
    return;
  }
  root.closest('.participation-page').querySelector('.participation-header').insertAdjacentHTML('beforeend',
    methodology(lang, ['quizRule', 'quizScoring', 'axes', 'quizPrivacy'].map(key => `<p>${e(t(key))}</p>`).join(''), data.metadata.generatedAt, true));
  root.textContent = t('loading');
  const profiles = draft.profiles ??= (await fetchJSONWithTimeout('./data/member-profiles.json')).members;
  if (!current()) return;
  const active = data.members.filter(member => profiles[member.id]?.status === 'Nykyinen');
  const districts = new Map(active.map(({ id }) => {
    const district = profiles[id].district;
    return [district.fi, lang === 'sv' ? district.sv : district.fi];
  }));
  const options = draft.options ??= { stars: {}, neutralAbsences: false, district: '' };
  let step = Math.min(draft.step || 0, total - 1), attempt = 0;
  let answers = draft.answers ??= {};
  const selected = () => questions.filter(vote => voteValue(answers[vote.id]) !== null);
  root.innerHTML = `<div class="participation-match-grid vm-setup">
    <label class="vm-select">${e(t('district'))}
      <select data-quiz-district><option value="">${e(t('nationwide'))}</option>
        ${[...districts].sort((a,b) => a[1].localeCompare(b[1], lang)).map(([key, title]) =>
          `<option value="${e(key)}">${e(title)}</option>`).join('')}</select>
    </label>
    <label class="vm-select">${e(t('absences'))}
      <select data-quiz-absences><option value="exclude">${e(t('exclude'))}</option><option value="neutral">${e(t('include'))}</option></select>
    </label></div>
    <div data-quiz-question></div>
    <div class="participation-actions">
      <button class="participation-primary" data-quiz-score>${e(t('compare'))}</button>
      <button data-quiz-reset>${e(t('reset'))}</button>
      <span data-quiz-status role="status"></span>
    </div>
    <p class="sub">${e(t('quizPrivacy'))}</p>
    <section data-quiz-results></section>`;
  const panel = root.querySelector('[data-quiz-question]');
  const score = root.querySelector('[data-quiz-score]');
  const status = root.querySelector('[data-quiz-status]');
  const results = root.querySelector('[data-quiz-results]');
  const district = root.querySelector('[data-quiz-district]');
  const absences = root.querySelector('[data-quiz-absences]');
  district.value = options.district;
  absences.value = options.neutralAbsences ? 'neutral' : 'exclude';

  const progress = () => {
    const count = selected().length;
    status.textContent = `${count} / ${total} ${t('answers')}`;
    score.disabled = count < 3;
  };
  function update(focus = false) {
    const answered = selected();
    const members = active.filter(({ id }) => !options.district || profiles[id].district.fi === options.district);
    const scores = scoreVoteMatch(answers, draft.ballots, members, options);
    renderMatches(results, { ...context, scores, answers, topics, options, ballots: draft.ballots, selected: answered }, focus);
  }
  function invalidate() {
    attempt++;
    draft.comparison = null;
    progress();
    if (draft.showResults && !score.disabled && selected().every(({ id }) => draft.ballots[id])) update();
    else {
      draft.showResults = false;
      results.replaceChildren();
    }
  }
  district.onchange = () => { options.district = district.value; invalidate(); };
  absences.onchange = () => { options.neutralAbsences = absences.value === 'neutral'; invalidate(); };

  function render(focus = false) {
    const vote = questions[step], selectedChoice = answers[vote.id];
    panel.innerHTML = `<article class="participation-question">
      <div class="vm-progress"><span data-quiz-progress>${step + 1} / ${total}</span>
        <progress value="${step + 1}" max="${total}" aria-label="${e(t('quiz'))}"></progress>
        <span>${e(topics[vote.topic])} · ${e(formatDate(vote.date, lang))}</span></div>
      <h2 tabindex="-1">${e(vote.headline)}</h2>
      <div class="vm-meanings">${['yes', 'no'].map(choice => `<div>
        <b>${e(label(choice, context))}</b>${e(vote[choice + 'Meaning'])}</div>`).join('')}</div>
      <fieldset><legend>${e(t('yourChoice'))}</legend>
        <div class="participation-choices">${['yes', 'neutral', 'no'].map(choice => `<label class="participation-choice">
          <input type="radio" name="vote-match-answer" value="${choice}" ${selectedChoice === choice ? 'checked' : ''}>
          <strong>${e(label(choice, context))}</strong></label>`).join('')}
          <button data-quiz-skip aria-pressed="${selectedChoice === 'skip'}">${e(t('skip'))}</button>
          <button data-quiz-star aria-pressed="${Boolean(options.stars[vote.id])}">★ ${e(t('double'))}</button>
        </div>
      </fieldset>
      <div class="participation-question-footer">
        <div class="participation-actions">
          <button data-quiz-prev ${step === 0 ? 'disabled' : ''}>← ${e(t('previous'))}</button>
          <button data-quiz-next ${step >= total - 1 ? 'disabled' : ''}>${e(t('next'))} →</button>
        </div>
        ${source(vote, context)}
      </div>
    </article>`;
    panel.querySelector('[data-quiz-prev]').onclick = () => { draft.step = --step; render(true); };
    panel.querySelector('[data-quiz-next]').onclick = () => { draft.step = ++step; render(true); };
    panel.querySelector('[data-quiz-star]').onclick = event => {
      options.stars[vote.id] = !options.stars[vote.id];
      event.currentTarget.setAttribute('aria-pressed', options.stars[vote.id]);
      invalidate();
    };
    const skip = panel.querySelector('[data-quiz-skip]');
    skip.onclick = () => {
      answers[vote.id] = 'skip';
      delete options.stars[vote.id];
      invalidate();
      if (step < total - 1) draft.step = ++step;
      render(true);
    };
    panel.querySelectorAll('input').forEach(input => input.onchange = () => {
      answers[vote.id] = input.value;
      skip.setAttribute('aria-pressed', 'false');
      invalidate();
    });
    if (focus) panel.querySelector('h2').focus();
  }
  root.querySelector('[data-quiz-reset]').onclick = () => {
    draft.step = step = 0;
    draft.answers = answers = {};
    options.stars = {};
    options.district = district.value = '';
    options.neutralAbsences = false;
    absences.value = 'exclude';
    invalidate();
    render(true);
  };
  score.onclick = async () => {
    const run = ++attempt, answered = selected();
    if (answered.length < 3) return;
    score.disabled = true;
    status.textContent = t('loading');
    try {
      const entries = await Promise.all(answered.map(async vote => {
        const { ballots } = await loader.loadRoute({ page: 'votes', id: vote.id }, 'full');
        if (ballots.some(ballot => ballot.voteId !== vote.id)) throw new Error('Unrelated ballot record');
        return [vote.id, ballots];
      }));
      if (!current() || run !== attempt) return;
      draft.ballots = Object.fromEntries(entries);
      update(true);
      draft.showResults = true;
      progress();
    } catch (error) {
      console.error(error);
      if (current() && run === attempt) status.textContent = t('error');
    } finally {
      if (current() && run === attempt) score.disabled = false;
    }
  };
  render();
  progress();
  if (draft.showResults) update();
}
