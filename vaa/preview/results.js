import { escapeHTML as e, formatDate } from '../../app-utils.js';
import { snapshotTime } from '../../editorial.js';
import { agreement, compareVotes, hasVote } from './model.js';
import { answerName, button, startOver } from './questionnaire.js';

const choices = ['yes', 'no', 'abstain', 'absent'];

function percentage(value, lang) {
  if (value === null) return '—';
  const formatted = value.toLocaleString(lang, { maximumFractionDigits: 1 });
  if (value < 100 && formatted === '100') return '&lt;100 %';
  if (value > 0 && formatted === '0') return '&gt;0 %';
  return formatted + ' %';
}

function counts(t, tally) {
  return choices.map(key => `${t[key]} ${tally[key]}`).join(' · ');
}

// Distribute records along concentric arcs and sort by angle so each choice
// forms one sector. These are grouped ballots, not physical seat assignments.
export function chamber(totals, t) {
  const count = choices.reduce((sum,key) => sum + totals[key], 0);
  const points = [];
  const rings = [16,20,24,28,32,37,42];
  let remaining = count;
  rings.forEach((capacity, ring) => {
    const size = Math.round(remaining * capacity / rings.slice(ring).reduce((a,b) => a+b));
    remaining -= size;
    for (let i=0; i<size; i++) {
      const angle = Math.PI * (i + .5) / size;
      const radius = 64 + ring * 16;
      const x = (173 - radius * Math.cos(angle)).toFixed(2);
      const y = (169 - radius * Math.sin(angle)).toFixed(2);
      points.push({ angle, x, y });
    }
  });
  const marks = {
    yes: '<circle r="4.85"/>',
    no: '<rect x="-4.4" y="-4.4" width="8.8" height="8.8" rx="1"/>',
    abstain: '<path d="M0 -5 5 0 0 5 -5 0Z"/>',
    absent: '<path d="M-4 -4 4 4 M-4 4 4 -4"/>'
  };
  const order = choices.flatMap(key => Array(totals[key]).fill(key));
  const svg = points.sort((a,b) => a.angle - b.angle).map(({x,y},i) =>
    `<g transform="translate(${x} ${y})" class="mark-${order[i]}">${marks[order[i]]}</g>`).join('');
  return `<figure class="chamber"><svg viewBox="0 0 346 175" aria-hidden="true">${svg}</svg>
    <figcaption>${choices.map((key,i) => `<span><b class="mark-${key}" aria-hidden="true">${['●','■','◆','×'][i]}</b> ${t[key]} <strong>${totals[key]}</strong></span>`).join('')}</figcaption>
    <p class="subtle">${t.legend}</p></figure>`;
}

function breakdown(t, row, id) {
  const vote = row.votes[id];
  if (!vote) return t.noRecord;
  return vote.choice ? e(vote.party.toUpperCase()) + ' · ' + t[vote.choice] : counts(t, vote);
}

function alignment(t, lang, answer, vote) {
  const value = agreement(answer, vote?.position);
  if (value === null) return t.excluded;
  if (value === 1 && vote.yes > 0 && vote.yes === vote.no) return t.split;
  if (value === 1) return '✓ ' + t.same;
  if (value === 0) return '× ' + t.different;
  return t.partial + ' · ' + percentage(100 * value, lang);
}

function comparison({ t, items, state, lang }, groups) {
  const options = (key, selected) => `<label>${t.parties} ${key}
    <select name="group${key}">${groups.map(g => `<option value="${e(g.id)}" ${selected.id === g.id ? 'selected' : ''}>${e(g.name)} · ${percentage(g.pct,lang)}</option>`).join('')}</select></label>`;
  const first = groups.find(g => g.id === state.group1) ?? groups[0];
  const second = groups.find(g => g.id === state.group2 && g !== first) ?? groups.find(g => g !== first);
  if (!second) return '';
  const rows = items.map(({id, headline}, i) => {
    const answer = state.answers[id];
    if (!hasVote(answer)) return '';
    return `<section class="pair"><h3>${e(headline)}</h3>
      <p>${t.yourVote} · ${answerName(t, answer)}</p>
      <div class="columns">${[first,second].map(group => `<div><b>${e(group.name)}</b>
        <p>${alignment(t,lang,answer,group.votes[id])}</p>
        <small>${breakdown(t,group,id)}</small></div>`).join('')}</div>
      <button type="button" data-edit="${i}">${t.edit}</button></section>`;
  }).join('');
  return `<details class="fold" id="pair"><summary>${t.comparison}</summary>
    <div class="columns">${options(1,first)}${options(2,second)}</div>${rows}</details>`;
}

function ranking({ t, lang }, rows, kind, answered) {
  return `<details class="fold" id="${kind}" ${kind === 'groups' ? 'open' : ''}>
    <summary>${kind === 'groups' ? t.parties : t.members} · ${rows.length}</summary>
    <p class="subtle">${t.similarity} · ${t.coverage} / ${answered}</p>
    ${rows.map((row, i) => `<details class="rank" id="${kind}-${i}">
      <summary><span>${e(row.name)}</span><b>${percentage(row.pct,lang)}</b>
        <small>${row.compared}/${answered}</small></summary>
      ${row.pct === null ? `<p class="subtle">${t.noScore}</p>` : ''}
      <div data-evidence="${e(row.id)}" data-kind="${kind}"></div></details>`).join('')}</details>`;
}

export function evidence({ items, state, t, lang, records }, kind, rowId) {
  const row = compareVotes(records,state.answers)[kind].find(entry => entry.id === rowId);
  return items.map(({id,headline}, index) => {
    const answer = state.answers[id];
    if (!hasVote(answer)) return '';
    return `<section class="evidence">
      <button type="button" data-inspect="${index}">${e(headline)} ↗</button>
      <p>${t.yourVote} · ${answerName(t,answer)} &nbsp; <b>${alignment(t,lang,answer,row.votes[id])}</b></p>
      <small>${breakdown(t,row,id)}</small>
    </section>`;
  }).join('');
}

export function division({ state, t, lang, items, records }, groups) {
  const item = items[state.index];
  const record = records.find(r => r.id === item.id);
  const link = (url, label) => /^https:\/\/(?:[a-z0-9-]+\.)*eduskunta\.fi\//i.test(url)
    ? `<a href="${e(url)}" target="_blank" rel="noopener noreferrer">${e(label)} ↗</a>` : '';
  return `<label>${t.pickVote}<select name="division">${items.map((q,i) =>
    hasVote(state.answers[q.id]) || q === item ? `<option value="${i}" ${q === item ? 'selected' : ''}>${i+1}. ${e(q.headline)}</option>` : '').join('')}</select></label>
    <h2>${e(item.headline)}</h2>
    <p class="subtle">${e(formatDate(record.date,lang))} · ${e(item.document)}</p>
    <div class="row"><b>${t.yourVote} · ${answerName(t,state.answers[item.id])}</b>
      <button type="button" data-edit="${state.index}">${t.edit}</button></div>
    ${chamber(record.totals,t)}
    <div class="row sources">${link(record.documentUrl,t.bill)}${link(record.resultUrl,t.votingData)} ${snapshotTime(lang, record)}</div>
    <details class="fold"><summary>${t.byGroup}</summary>
      ${groups.filter(g => g.votes[item.id]).map(g =>
        `<div class="row tally"><b>${e(g.name)}</b><small>${breakdown(t,g,item.id)}</small></div>`).join('')}</details>
    <details class="fold"><summary>${t.byMember}</summary>
      ${record.entries.slice().sort((a,b) => a.name.localeCompare(b.name,lang)).map(m =>
        `<div class="row tally"><span>${e(m.name)} · ${e(m.party.toUpperCase())}</span><b>${t[m.choice]}</b></div>`).join('')}</details>`;
}

export function voteResult(ctx) {
  const { t, state, records, items } = ctx;
  const { groups, members } = compareVotes(records,state.answers);
  const answered = items.filter(q => hasVote(state.answers[q.id])).length;
  const top = groups.filter(row => row.pct != null && row.pct === groups[0].pct);
  return `<div class="row"><p class="eyebrow">${t.completed} · ${answered} / ${items.length}</p>
      ${button('review', t.yourAnswers)}</div>
    <h1>${t.results}</h1>
    ${top.length ? `<div class="highlight"><b>${t.closest} · ${percentage(top[0].pct,ctx.lang)}</b>
      <p>${top.map(row => e(row.name) + ' (' + row.compared + '/' + answered + ')').join(' · ')}</p>
      <small>${t.similarity} · ${t.coverage} / ${answered}</small></div>` : ''}
    <section id="division">${division(ctx,groups)}</section>
    <h2>${t.similarity}</h2><p class="subtle">${t.minimum}</p>
    <details class="fold"><summary>${t.scoreMethod}</summary>
      <p>${t.voteFormula}</p><p>${t.votesMethod}</p><p>${t.methodLimit}</p><p>${t.local}</p>
    </details>
    ${answered ? comparison(ctx,groups) + ranking(ctx,groups,'groups',answered) + ranking(ctx,members,'members',answered) : ''}
    ${startOver(t)}`;
}
