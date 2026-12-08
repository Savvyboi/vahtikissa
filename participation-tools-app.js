import { choiceLabel, escapeHTML as e, formatDate, voteAlternatives } from './app-utils.js';
import { bindExportButtons, downloadRows, exportButtons } from './data-tools.js';
import { createParliamentLoader } from './parliament-data.js';
import { defineColumn, toolCopy } from './participation-tools-copy.js';
import {
  catalogueColumns, catalogueJoins, catalogueRows, helsinkiDay, parliamentResource,
  quizVoteIds, reportSpeeches, reportVotes, scoreVoteMatch
} from './participation-tools-data.js';

const pageCopy = {
  'vote-match': ['quiz', 'quizLead'],
  reports: ['reports', 'reportLead'],
  downloads: ['downloads', 'downloadLead']
};
const datasets = {
  votes: ['votes', 'voteRows'],
  ballots: ['ballots', 'ballotRows'],
  'party-votes': ['partyVotes', 'groupCounts'],
  members: ['members', 'memberRows'],
  sessions: ['sessions', 'sessionRows'],
  speeches: ['speeches', 'speechRows'],
  legislation: ['legislation', 'matterRows']
};
const sourceHref = 'https://www.eduskunta.fi/fi/avoin-data';
const validSource = /^https:\/\/(?:[a-z0-9-]+\.)*eduskunta\.fi\//iu;
const pageHref = (page, id) => `#/${page}/${encodeURIComponent(id)}`;
const displayName = member => member ? [member.firstName, member.lastName].filter(Boolean).join(' ') : '';
const localField = (record, key, lang) => (lang === 'sv' ? record[key + 'Sv'] : '') || record[key] || '';
const upperChoice = (choice, lang) => choiceLabel(choice, lang).toLocaleUpperCase(lang);
function externalLink(url, label) {
  return validSource.test(typeof url === 'string' ? url : '')
    ? `<a href="${e(url)}" target="_blank" rel="noopener noreferrer">${e(label)} ↗</a>` : '';
}

function snapshotNote(data, t, lang) {
  return `<p class="sub">${externalLink(sourceHref, t('source'))} · ${e(t('snapshot'))} ${e(formatDate(data.metadata.generatedAt, lang))}</p>`;
}

function yesNoPill(choice, lang, t) {
  if ([undefined, null, ''].includes(choice)) return e(t('missing'));
  if (choice === 'tie') return e(t('tie'));
  return `<span class="pill choice-${e(choice)}">${e(upperChoice(choice, lang))}</span>`;
}

function matchRow(row, kind, context, selectedQuestions, answers) {
  const { members, lang, t } = context;
  const name = kind === 'members' ? displayName(members.get(row.id)) || row.id : row.id.toUpperCase();
  const percentage = new Intl.NumberFormat(lang, { style: 'percent' }).format(row.matches / row.compared);
  return `<li class="participation-result"><div class="participation-result-head">
    <a href="${pageHref(kind, row.id)}">${e(name)}</a>
    <strong>${e(percentage)}</strong>
    <span>${row.matches}/${row.compared} ${e(t('matched'))}</span>
  </div><details><summary>${e(t('details'))}</summary>
    <ul class="participation-evidence">${selectedQuestions.map(vote => `<li>
      <a href="${pageHref('votes', vote.id)}">${e(localField(vote, 'title', lang) || vote.id)}</a>
      <dl><div><dt>${e(t('yourChoice'))}</dt><dd>${yesNoPill(answers[vote.id], lang, t)}</dd></div>
      <div><dt>${e(t('recordedChoice'))}</dt><dd>${yesNoPill(row.positions[vote.id], lang, t)}</dd></div></dl>
    </li>`).join('')}</ul></details></li>`;
}

function renderMatches(root, scores, context, questions, answers, focus = true) {
  const { t } = context;
  root.innerHTML = `<h2 tabindex="-1">${e(t('matchResults'))}</h2>
    <p>${scores.answered} ${e(t('answers'))} · ${e(t('minimum'))} ${scores.minimum}</p>
    <div class="participation-match-grid">
      <section><h3>${e(t('members'))}</h3><div data-match-members></div></section>
      <section><h3>${e(t('party'))}</h3><div data-match-parties></div></section>
    </div>`;
  const selectedQuestions = questions.filter(vote => ['yes', 'no'].includes(answers[vote.id]));
  for (const [kind, rows, out] of [
    ['members', scores.members, root.querySelector('[data-match-members]')],
    ['parties', scores.parties, root.querySelector('[data-match-parties]')]
  ]) {
    if (!rows.length) {
      out.textContent = t('noMatches');
      continue;
    }
    const makeRows = items => `<ul class="participation-results">${items.map(row => matchRow(row, kind, context, selectedQuestions, answers)).join('')}</ul>`;
    const limit = 10;
    out.innerHTML = makeRows(rows.slice(0, limit));
    if (rows.length > limit) {
      const details = document.createElement('details');
      details.innerHTML = `<summary>${e(t('allResults'))} (${rows.length - limit})</summary>`;
      details.addEventListener('toggle', () => details.insertAdjacentHTML('beforeend', makeRows(rows.slice(limit))), { once: true });
      out.append(details);
    }
  }
  if (focus) root.querySelector('h2').focus();
}

function mountQuiz(root, context) {
  const { t, lang, data, loader, current, draft } = context;
  const byId = new Map(data.votes.map(vote => [vote.id, vote]));
  const questions = quizVoteIds.flatMap(id => byId.has(id) ? [byId.get(id)] : []);
  if (questions.length < 3) {
    root.textContent = t('quizUnavailable');
    return;
  }
  root.innerHTML = `<p class="sub">${e(t('quizPrivacy'))}</p>
    <div data-quiz-question></div>
    <div class="participation-actions">
      <button type="button" class="participation-primary" data-quiz-score>${e(t('compare'))}</button>
      <button type="button" data-quiz-reset>${e(t('reset'))}</button>
    </div>
    <p data-quiz-status role="status"></p><section data-quiz-results></section>
    <details class="participation-method"><summary>${e(t('procedure'))}</summary>
      <p>${e(t('quizRule'))}</p><p>${e(t('quizScoring'))}</p>${snapshotNote(data, t, lang)}
    </details>`;
  const panel = root.querySelector('[data-quiz-question]');
  const score = root.querySelector('[data-quiz-score]');
  const status = root.querySelector('[data-quiz-status]');
  const results = root.querySelector('[data-quiz-results]');
  let step = Math.min(draft.step || 0, questions.length - 1), attempt = 0;
  let answers = draft.answers ??= {};
  const isAnswered = choice => choice === 'yes' || choice === 'no';
  const render = (focus = false) => {
    const vote = questions[step], selected = answers[vote.id];
    const sourceLang = lang === 'sv' && vote.questionSv ? 'sv' : 'fi';
    const question = localField(vote, 'question', lang);
    const textAlternatives = voteAlternatives(question, sourceLang);
    score.disabled = Object.values(answers).filter(isAnswered).length < 3;
    panel.innerHTML = `<article class="participation-question">
      <p class="sub"><span data-quiz-progress>${step + 1} / ${questions.length}</span> · ${e(formatDate(vote.date, lang))}</p>
      <h2 tabindex="-1">${e(localField(vote, 'title', lang) || vote.id)}</h2>
      <dl class="participation-vote-wording"><dt>${e(t('officialQuestion'))}</dt><dd lang="${sourceLang}">${e(question)}</dd></dl>
      <fieldset><legend>${e(t('yourChoice'))}</legend>
        <div class="participation-choices">${['yes', 'no', 'skip'].map(choice => `<label class="participation-choice">
          <input type="radio" name="vote-match-answer" value="${choice}" ${selected === choice ? 'checked' : ''}>
          <span><strong>${e(choice === 'skip' ? t('skip') : upperChoice(choice, lang))}</strong>
          ${textAlternatives[choice] ? `<small lang="${sourceLang}">${e(textAlternatives[choice])}</small>` : ''}</span>
        </label>`).join('')}</div>
      </fieldset>
      <div class="participation-question-footer">
        <div class="participation-actions">
          <button type="button" data-quiz-prev ${step === 0 ? 'disabled' : ''}>${e(t('previous'))}</button>
          <button type="button" data-quiz-next ${step >= questions.length - 1 ? 'disabled' : ''}>${e(t('next'))}</button>
        </div>
        ${externalLink(vote.documentUrl || vote.resultUrl, vote.document || t('sourceRecord'))}
      </div>
    </article>`;
    panel.querySelector('[data-quiz-prev]').onclick = () => { draft.step = --step; render(true); };
    panel.querySelector('[data-quiz-next]').onclick = () => { draft.step = ++step; render(true); };
    panel.querySelectorAll('input').forEach(input => input.onchange = () => {
      answers[vote.id] = input.value;
      draft.scores = null;
      attempt++;
      results.replaceChildren();
      const answered = Object.values(answers).filter(isAnswered).length;
      status.textContent = `${answered} / ${questions.length} ${t('answers')}`;
      score.disabled = answered < 3;
    });
    if (focus) panel.querySelector('h2').focus();
  };
  root.querySelector('[data-quiz-reset]').onclick = () => {
    draft.step = step = 0;
    draft.answers = answers = {};
    draft.scores = null;
    attempt++;
    status.textContent = '';
    results.replaceChildren();
    render(true);
  };
  score.onclick = async () => {
    const run = ++attempt, chosen = { ...answers };
    const answered = questions.filter(vote => isAnswered(chosen[vote.id]));
    if (answered.length < 3) return;
    results.replaceChildren();
    score.disabled = true;
    status.textContent = t('loading');
    try {
      const entries = await Promise.all(answered.map(async vote => {
        const { ballots } = await loader.loadRoute({ page: 'votes', id: vote.id }, 'full');
        if (ballots.some(ballot => ballot.voteId !== vote.id)) throw new Error('Unrelated ballot record');
        return [vote.id, ballots];
      }));
      if (!current() || run !== attempt) return;
      const scores = scoreVoteMatch(chosen, Object.fromEntries(entries), data.members);
      draft.scores = scores;
      status.textContent = '';
      renderMatches(results, scores, context, questions, chosen);
    } catch (error) {
      console.error(error);
      if (current() && run === attempt) status.textContent = t('error');
    } finally {
      if (current() && run === attempt) score.disabled = false;
    }
  };
  render();
  if (draft.scores) renderMatches(results, draft.scores, context, questions, answers, false);
}

function reportDetail(row, t, lang) {
  return `<div class="participation-record-detail">
    ${row.recordType === 'speech' ? e(row.person) : row.choice ? yesNoPill(row.choice, lang, t) : `
      <span>${e(upperChoice('yes', lang))} ${row.yes} · ${e(upperChoice('no', lang))} ${row.no}</span>
      <span>${e(choiceLabel('abstain', lang))} ${row.abstain} · ${e(choiceLabel('absent', lang))} ${row.absent}
        ${row.other ? ` · ${e(choiceLabel('other', lang))} ${row.other}` : ''}</span>`}
    ${row.party ? `<span class="pill">${e(row.party.toUpperCase())}</span>` : ''}
  </div>`;
}

function renderReport(out, rows, params, context) {
  const { t, data, lang, members } = context;
  const title = params.title || t('reports');
  const scope = [t(params.type), [params.from, params.to].filter(Boolean).map(date => formatDate(date, lang)).join(' – '),
    params.query, displayName(members.get(params.mpId)), params.party.toUpperCase()].filter(Boolean).join(' · ');
  out.innerHTML = `<article class="participation-report">
    <div class="participation-report-head"><h2 tabindex="-1">${e(title)}</h2>
      <p>${e(scope)}</p>
      <div class="participation-actions">${rows.length ? `
        ${exportButtons('monitoring-report', lang)}
        <button type="button" data-report-print>${e(t('print'))}</button>` : ''}</div>
    </div>
    <p class="sub">${rows.length.toLocaleString(lang)} ${e(t('manyRows'))}</p>
    ${rows.length ? `
      <p class="sub participation-print-scope">${e(t('printScope'))}</p>
      <div class="participation-table-wrap" tabindex="0" role="region" aria-label="${e(title)}"><table class="participation-table">
        <thead><tr><th scope="col">${e(t('date'))}</th><th scope="col">${e(t('subject'))}</th>
        <th scope="col">${e(t('record'))}</th><th scope="col">${e(t('sourceRecord'))}</th></tr></thead>
        <tbody data-report-rows></tbody>
      </table></div>
      <button type="button" data-report-more>${e(t('more'))}</button>` : `<p>${e(t('none'))}</p>`}
    ${snapshotNote(data, t, lang)}
  </article>`;
  if (rows.length) {
    let displayed = 0;
    const more = out.querySelector('[data-report-more]'), body = out.querySelector('[data-report-rows]');
    const show = () => {
      const page = rows.slice(displayed, displayed + 50);
      body.insertAdjacentHTML('beforeend', page.map(row => `<tr>
        <td><time datetime="${e(row.date)}">${e(formatDate(row.date, lang))}</time></td>
        <td><a href="${pageHref(row.recordType === 'vote' ? 'votes' : 'speeches', row.id)}">${e(row.title || row.id)}</a>
          <small>${e([row.document, row.stage, row.question].filter(Boolean).join(' · '))}</small></td>
        <td>${reportDetail(row, t, lang)}</td>
        <td>${externalLink(row.sourceUrl, t('sourceRecord')) || '—'}</td>
      </tr>`).join(''));
      displayed += page.length;
      more.hidden = displayed >= rows.length;
    };
    more.onclick = show;
    show();
    out.querySelector('[data-report-print]').onclick = () => window.print();
    bindExportButtons(out, 'monitoring-report', () => rows, 'vahtikissa-' + title);
  }
}

function mountReports(root, context) {
  const { t, lang, data, loader, current, members, draft } = context;
  const partyOptions = data.parties.map(({ code }) => code).sort();
  const memberOptions = [...members.values()].sort((a, b) => a.lastName.localeCompare(b.lastName, lang) || a.firstName.localeCompare(b.firstName, lang));
  root.innerHTML = `<form class="participation-report-form">
    <div class="participation-form-grid">
      <label>${e(t('reportType'))}<select name="type">
        <option value="votes">${e(t('votes'))}</option><option value="speeches">${e(t('speeches'))}</option>
      </select></label>
      <label>${e(t('reportTitle'))}<input name="title" type="text" maxlength="120"></label>
      <label>${e(t('keyword'))}<input name="query" type="search" maxlength="120"></label>
      <label>${e(t('from'))}<input name="from" type="date"></label>
      <label>${e(t('to'))}<input name="to" type="date"></label>
      <label>${e(t('mp'))}<select name="mpId"><option value="">${e(t('all'))}</option>
        ${memberOptions.map(member => `<option value="${e(member.id)}">${e(displayName(member))}</option>`).join('')}
      </select></label>
      <label>${e(t('party'))}<select name="party"><option value="">${e(t('all'))}</option>
        ${partyOptions.map(party => `<option value="${e(party)}">${e(party.toUpperCase())}</option>`).join('')}
      </select></label>
    </div>
    <p class="sub">${e(t('reportMethod'))}</p>
    <button class="participation-primary" type="submit">${e(t('generate'))}</button>
  </form>
  <p data-report-status role="status"></p><div data-report-output></div>`;
  const form = root.querySelector('form'), out = root.querySelector('[data-report-output]');
  const status = root.querySelector('[data-report-status]');
  let request = 0;
  for (const [name, value] of Object.entries(draft.form || {})) {
    const field = form.elements.namedItem(name);
    if (field) field.value = value;
  }
  form.addEventListener('input', () => {
    request++;
    draft.form = Object.fromEntries(new FormData(form));
    draft.generated = false;
    if (out.childElementCount || status.textContent === t('loading')) status.textContent = t('exportDraft');
    out.replaceChildren();
  });
  async function generate(focus) {
    const token = ++request;
    draft.form = Object.fromEntries(new FormData(form));
    const params = { ...draft.form, lang };
    params.title = params.title.trim();
    params.query = params.query.trim();
    out.replaceChildren();
    if (params.from && params.to && params.from > params.to) {
      status.textContent = t('badRange');
      return;
    }
    status.textContent = t('loading');
    try {
      let rows;
      if (params.type === 'speeches') {
        const speeches = params.mpId
          ? (await loader.loadRoute({ page: 'members', id: params.mpId }, 'full')).speeches
          : await loader.loadSpeeches();
        rows = reportSpeeches(speeches, params);
      } else {
        const records = params.mpId
          ? await loader.loadRoute({ page: 'members', id: params.mpId }, 'full')
          : params.party ? await parliamentResource(data, 'party-votes') : {};
        rows = reportVotes(data, params, records);
      }
      if (!current() || token !== request) return;
      renderReport(out, rows, params, context);
      draft.generated = true;
      status.textContent = '';
      if (focus) out.querySelector('h2').focus();
    } catch (error) {
      console.error(error);
      if (current() && token === request) status.textContent = t('error');
    }
  }
  form.addEventListener('submit', event => { event.preventDefault(); void generate(true); });
  if (draft.generated) void generate(false);
}

function mountDownloads(root, context) {
  const { data, lang, loader, t, current } = context;
  const years = [...new Set(data.votes.map(vote => helsinkiDay(vote.date).slice(0, 4)).filter(Boolean))].sort().reverse();
  root.innerHTML = `<div class="participation-catalogue">${Object.entries(datasets).map(([key, [title, lead]]) => `
    <section class="participation-dataset" data-dataset="${key}">
      <h2>${e(t(title))}</h2><p>${e(t(lead))}</p>
      <div class="participation-actions">
        ${key === 'ballots' ? `<label>${e(t('downloadYear'))}
          <select data-ballot-year>${years.map(year => `<option value="${e(year)}">${e(year)}</option>`).join('')}</select>
        </label>` : ''}
        ${exportButtons('catalogue-' + key, lang)}
      </div>
      <details>
        <summary>${e(t('fields'))}</summary>
        <h3>${e(t('joins'))}</h3>
        <ul>${catalogueJoins[key].map(join => `<li><code>${e(join)}</code></li>`).join('')}</ul>
        <div class="participation-table-wrap"><table class="participation-table">
          <thead><tr><th scope="col">${e(t('column'))}</th><th scope="col">${e(t('meaning'))}</th></tr></thead>
          <tbody>${catalogueColumns[key].map(column => `<tr><th scope="row"><code>${e(column)}</code></th>
            <td>${e(defineColumn(column, lang))}</td></tr>`).join('')}</tbody>
        </table></div>
      </details>
    </section>`).join('')}</div>
    <p>${e(t('downloadMethod'))}</p>${snapshotNote(data, t, lang)}`;
  for (const key of Object.keys(datasets)) {
    const section = root.querySelector(`[data-dataset="${key}"]`);
    const select = section.querySelector('[data-ballot-year]');
    const buttons = [...section.querySelectorAll('[data-export-format]')];
    const status = document.createElement('p');
    status.setAttribute('role', 'status');
    section.querySelector('.participation-actions').after(status);
    for (const button of buttons) button.onclick = async () => {
      const year = select?.value;
      const controls = select ? [select, ...buttons] : buttons;
      controls.forEach(control => { control.disabled = true; });
      status.textContent = t('loading');
      try {
        const rows = await catalogueRows(key, data, loader, year);
        if (!current()) return;
        downloadRows(rows, `vahtikissa-${key}${year ? '-' + year : ''}`, button.dataset.exportFormat);
        status.textContent = '';
      } catch (error) {
        console.error(error);
        status.textContent = t('error');
      } finally {
        controls.forEach(control => { control.disabled = false; });
      }
    };
  }
}

export async function mountParticipationTools(root, { page, lang, data, current = () => true, loader = createParliamentLoader(), draft = {} }) {
  if (!Object.hasOwn(pageCopy, page)) throw new Error('Unknown participation tool');
  const t = toolCopy(lang), [title, lead] = pageCopy[page];
  if (!current()) return;
  root.innerHTML = `<div class="page participation-page participation-page--${page}">
    <header class="participation-header"><h1>${e(t(title))}</h1><p class="lead">${e(t(lead))}</p></header>
    <div data-participation-tool></div>
  </div>`;
  const panel = root.querySelector('[data-participation-tool]');
  const context = { t, lang, data, current, loader, draft, members: new Map(data.members.map(member => [String(member.id), member])) };
  if (page === 'vote-match') mountQuiz(panel, context);
  else if (page === 'reports') mountReports(panel, context);
  else mountDownloads(panel, context);
}
