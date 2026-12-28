import { choiceLabel, escapeHTML as e, formatDate } from './app-utils.js';
import { partyCode } from './civic-ui.js';

const number = new Intl.NumberFormat('fi-FI');
const percentage = new Intl.NumberFormat('fi-FI', { style: 'percent', maximumFractionDigits: 1 });
const monthFormat = new Intl.DateTimeFormat('fi-FI', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const preElectionMonths = new Set(['2027-01', '2027-02', '2027-03']);
const electionSource = 'https://www.eduskunta.fi/fi/tiedotteet/eduskunta-kokoontuu-seuraavan-kerran-taysistuntoon-tammikuussa';
const count = value => number.format(value ?? 0);
const share = value => percentage.format(value / 100);
const monthLabel = month => monthFormat.format(new Date(`${month}-01T00:00:00Z`));
const range = (first, last) => first && last ? `${formatDate(first)} – ${formatDate(last)}` : '';

function monthSeries(activity, start, end) {
  const recorded = activity.months || [];
  const from = (start || recorded[0]?.month || '').slice(0, 7);
  const to = (end || recorded.at(-1)?.month || '').slice(0, 7);
  if (!/^\d{4}-(0[1-9]|1[0-2])$/u.test(from) || !/^\d{4}-(0[1-9]|1[0-2])$/u.test(to)) return recorded;
  const byMonth = new Map(recorded.map(row => [row.month, row]));
  const rows = [];
  const date = new Date(`${from}-01T00:00:00Z`);
  while (date.toISOString().slice(0, 7) <= to) {
    const month = date.toISOString().slice(0, 7);
    rows.push(byMonth.get(month) || { month, kk: 0, taa: 0 });
    date.setUTCMonth(date.getUTCMonth() + 1);
  }
  return rows;
}

function initiativeChart(activity, coverage, label) {
  const rows = monthSeries(activity, coverage.firstInitiative, coverage.lastInitiative);
  if (!rows.length) return '<p>Kuukausitietoja ei ole saatavilla.</p>';
  const max = Math.max(1, ...rows.map(row => Math.max(row.kk, row.taa)));
  const peak = rows.reduce((largest, row) => row.kk + row.taa > largest.kk + largest.taa ? row : largest);
  const hasElectionPeriod = rows.some(row => preElectionMonths.has(row.month));
  const bars = rows.map(({ month, kk, taa }, index) => {
    const yearLabel = !index || month.endsWith('-01') ? month.slice(0, 4) : '';
    return `<div class="rhetoric-month${preElectionMonths.has(month) ? ' rhetoric-pre-election' : ''}" title="${e(monthLabel(month))} · KK ${count(kk)} · TAA ${count(taa)}">
      <span class="rhetoric-kk" style="--rhetoric-value:${100 * kk / max}%"></span>
      <span class="rhetoric-taa" style="--rhetoric-value:${100 * taa / max}%"></span>
      ${yearLabel ? `<span class="rhetoric-year">${e(yearLabel)}</span>` : ''}
    </div>`;
  }).join('');
  return `<figure class="rhetoric-chart">
    <figcaption>${e(label)}${peak.kk + peak.taa ? ` · Eniten merkintöjä ${e(monthLabel(peak.month))} (${count(peak.kk + peak.taa)})` : ''}</figcaption>
    <div class="rhetoric-chart-plot" aria-hidden="true">
      <span class="rhetoric-chart-scale"><span>${count(max)}</span><span>0</span></span>
      <div class="rhetoric-months">${bars}</div>
    </div>
    <ul class="rhetoric-chart-legend">
      <li><span class="rhetoric-kk" aria-hidden="true"></span> Kirjalliset kysymykset (KK)</li>
      <li><span class="rhetoric-taa" aria-hidden="true"></span> Talousarvioaloitteet (TAA)</li>
      ${hasElectionPeriod ? '<li><span class="rhetoric-pre-election" aria-hidden="true"></span> Kuukaudet ennen eduskuntavaaleja</li>' : ''}
    </ul>
    <details class="rhetoric-month-table">
      <summary>Kuukausiluvut taulukkona</summary>
      <table>
        <caption>${e(label)}</caption>
        <thead><tr><th scope="col">Kuukausi</th><th scope="col">KK</th><th scope="col">TAA</th></tr></thead>
        <tbody>${rows.map(({ month, kk, taa }) => `<tr><th scope="row">${e(monthLabel(month))}${preElectionMonths.has(month) ? ' <small>Ennen vaaleja</small>' : ''}</th><td>${count(kk)}</td><td>${count(taa)}</td></tr>`).join('')}</tbody>
      </table>
    </details>
  </figure>`;
}

function initiativeStats(activity) {
  const decided = activity.taa_approved_count + activity.taa_rejected_count;
  const rate = activity.taa_approval_pct == null
    ? 'Ei hyväksymis- tai hylkäyspäätöksiä'
    : `${share(activity.taa_approval_pct)} (${count(activity.taa_approved_count)} / ${count(decided)})`;
  return `<dl class="rhetoric-metrics">
    <div><dt>Kirjallisia kysymyksiä</dt><dd>${count(activity.kk_count)}</dd></div>
    <div><dt>Talousarvioaloitteita</dt><dd>${count(activity.taa_count)}</dd></div>
    <div><dt>Hyväksyttyjä päätetyistä aloitteista</dt><dd>${rate}</dd></div>
  </dl>`;
}

function topicRow(topic, votes) {
  const label = topic.speech_share_pct == null ? 'Ei puhetekstejä'
    : `${share(topic.speech_share_pct)} puheista (${count(topic.speech_count)})`;
  return `<li class="rhetoric-topic">
    <div>
      <h4>${e(topic.topic_label)}</h4>
      <p>${label} · ${count(topic.kk_count)} kirjallista kysymystä</p>
      ${topic.speech_share_pct != null ? `<div class="rhetoric-share" aria-hidden="true"><span style="--rhetoric-value:${Math.min(100, Math.max(0, Number(topic.speech_share_pct) || 0))}%"></span></div>` : ''}
    </div>
    <div class="rhetoric-topic-votes">
      <h5>Äänet saman aiheen lakiehdotuksista</h5>
      ${topic.key_votes.length ? `<ul>${topic.key_votes.map(record => {
        const vote = votes.get(record.vote_id);
        const title = vote?.title || record.title || record.matter_id;
        const question = vote?.question;
        return `<li>
          <div class="rhetoric-vote-meta"><strong>${e(choiceLabel(record.vote).toLocaleUpperCase('fi'))}</strong><time datetime="${e(record.date)}">${e(formatDate(record.date))}</time></div>
          <a href="#/votes/${e(encodeURIComponent(record.vote_id))}">${e(title)}</a>
          <small>${e(record.matter_id)}${question ? ` · ${e(question)}` : ''}</small>
        </li>`;
      }).join('')}</ul>` : '<p>Aiheesta ei löytynyt näihin ehtoihin sopivaa äänestystietoa.</p>'}
    </div>
  </li>`;
}

export function rhetoricProfile(memberId, data, parliament) {
  const profile = data?.members?.find(record => record.mp_id === String(memberId));
  if (!profile) return '<p lang="fi">Puheiden ja äänten vertailua ei ole saatavilla tästä edustajasta.</p>';
  const coverage = data.coverage || {};
  const votes = new Map((parliament?.votes || []).map(vote => [String(vote.id), vote]));
  const party = parliament?.members?.find(member => String(member.id) === String(memberId))?.party;
  const group = data.parties?.find(item => item.party === party);
  const full = data.initiatives;
  const speechRange = range(coverage.firstSpeech, coverage.lastSpeech);
  const initiativeRange = range(coverage.firstInitiative, coverage.lastInitiative);
  const attributed = coverage.attributed || {};
  const authorCoverage = full && attributed.kk === full.kk_count && attributed.taa === full.taa_count;
  const noAuthors = !(attributed.kk || attributed.taa);
  const groupLabel = group ? `Eduskuntaryhmä ${partyCode(group.party)}` : '';
  return `<div class="rhetoric-profile" lang="fi">
    <h2>Puheet ja äänet</h2>
    <div class="rhetoric-overview">
      <p>${count(profile.total_speeches)} puheenvuoroa · ${count(profile.total_words)} sanaa ${count(profile.speeches_with_text)} puhetekstissä${speechRange ? ` · ${e(speechRange)}` : ''}</p>
    </div>
    <section class="rhetoric-section">
      <h3>Puheiden ja kirjallisten kysymysten aiheet</h3>
      ${profile.top_topics.length ? `<ul class="rhetoric-topics">${profile.top_topics.map(topic => topicRow(topic, votes)).join('')}</ul>`
        : '<p>Puheista ja kirjallisista kysymyksistä ei löytynyt luokiteltuja aiheita.</p>'}
      <p class="rhetoric-note">Äänet kuvaavat edustajan valintaa kyseisessä äänestyksessä. Aiheiden perusteella ei päätellä puheessa ilmaistua kantaa.</p>
    </section>
    <section class="rhetoric-section">
      <h3>Kysymykset ja aloitteet kuukausittain</h3>
      ${initiativeRange ? `<p class="rhetoric-note">${e(initiativeRange)}</p>` : ''}
      ${coverage.lastInitiative && coverage.lastInitiative < '2027-01-01' ? '<p class="rhetoric-note">Aineisto päättyy ennen vuoden 2027 vaaleja edeltävää tammi–maaliskuuta.</p>' : ''}
      ${noAuthors ? '<p>Ensimmäisiä allekirjoittajia ei ole kirjattu tähän aineistoon.</p>' :
        `${initiativeStats(profile)}${initiativeChart(profile, coverage, 'Edustaja ensimmäisenä allekirjoittajana')}`}
      ${full ? `<details class="rhetoric-comparison">
        <summary>Vertaa ${group ? 'eduskuntaryhmään ja koko eduskuntaan' : 'koko eduskuntaan'}</summary>
        <p class="rhetoric-note">Kaavioilla on omat asteikot.</p>
        ${group ? `<section><h4>${e(groupLabel)}</h4>${initiativeStats(group)}${initiativeChart(group, coverage, groupLabel)}</section>` : ''}
        <section><h4>Koko eduskunta</h4>${initiativeStats(full)}${initiativeChart(full, coverage, 'Koko eduskunta')}</section>
      </details>` : ''}
    </section>
    <details class="rhetoric-method">
      <summary>Aineisto ja menetelmä</summary>
      <p>Jokaiselle puhetekstille ja kirjallisen kysymyksen otsikolle valitaan yksi aihe, jos tekstistä löytyy aihelistan sanavartaloita. Harvinaisemmat sanavartalot saavat suuremman painon (TF-IDF). Aiheet järjestetään puheiden määrän mukaan ja tasatilanteessa kysymysten määrän mukaan. Osuus lasketaan saatavilla olevista puheteksteistä.</p>
      <p>Äänistä näytetään kunkin aiheen enintään kolme viimeisintä hallituksen esitystä, joiden hyväksymisestä tai hylkäämisestä on nimetty äänestys.</p>
      <p>Kysymykset ja aloitteet lasketaan jättökuukauden ja ensimmäisten allekirjoittajien mukaan. Ryhmä perustuu allekirjoittajan ryhmään lähdeaineistossa. Hyväksymisosuuden nimittäjä sisältää hyväksytyt ja hylätyt aloitteet.</p>
      <p>Vaalivertailu kattaa kolme täyttä kalenterikuukautta ennen <a href="${electionSource}">18.4.2027 pidettäviä eduskuntavaaleja</a>.</p>
      ${full && !authorCoverage ? `<p>Ensimmäiset allekirjoittajat tunnetaan ${count(attributed.kk)} / ${count(full.kk_count)} kysymyksestä ja ${count(attributed.taa)} / ${count(full.taa_count)} aloitteesta.</p>` : ''}
      <p>Lähde: <a href="https://www.eduskunta.fi/fi/avoin-data">Eduskunnan avoin data</a>${coverage.snapshotAt ? ` · aineisto ${e(formatDate(coverage.snapshotAt))}` : ''}${coverage.signatoriesRetrievedAt ? ` · allekirjoittajat täydennetty ${e(formatDate(coverage.signatoriesRetrievedAt))}` : ''}</p>
    </details>
  </div>`;
}
