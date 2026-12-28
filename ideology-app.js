import { escapeHTML as escape, formatDate, memberMatchesQuery } from './app-utils.js';
import { partyCode, partyColor } from './civic-ui.js';

const number = new Intl.NumberFormat('fi-FI');
const decimal = new Intl.NumberFormat('fi-FI', { maximumFractionDigits: 1 });
const byName = new Intl.Collator('fi', { sensitivity: 'base' });
const label = { government: 'Hallitus', opposition: 'Oppositio', other: 'Muut ryhmät' };
const partyNames = {
  kok: { fi: 'Kokoomus' }, ps: { fi: 'Perussuomalaiset' }, sd: { fi: 'Sosialidemokraatit SDP' },
  vihr: { fi: 'Vihreät' }, kesk: { fi: 'Keskusta' }, vas: { fi: 'Vasemmistoliitto' },
  r: { fi: 'Ruotsalainen kansanpuolue RKP' }, kd: { fi: 'Kristillisdemokraatit' },
  liik: { fi: 'Liike Nyt' }, tv: { fi: 'Eduskuntaryhmä Timo Vornanen' },
  erk: { fi: 'Eduskuntaryhmään kuulumaton' }, sit: { fi: 'Sitoutumaton' }
};
const nameOf = (member, fallback) => [member?.firstName, member?.lastName].filter(Boolean).join(' ') || `Edustaja ${fallback}`;
const href = (kind, id) => `#/${kind}/${escape(encodeURIComponent(id))}`;
const percent = value => value == null ? '—' : `${decimal.format(value)} %`;
const status = (party, bloc) => [partyCode(party), label[bloc]].filter(Boolean).join(' · ');
const shortDate = date => escape(formatDate(date));
const memberLink = (id, name) => `<a data-ideology-member-link href="${href('members', id)}" data-id="${escape(id)}">${escape(name)}</a>`;
const voteLink = (id, title) => `<a data-ideology-vote-link href="${href('votes', id)}" data-id="${escape(id)}">${escape(title)}</a>`;

function lookup(parliament) {
  const members = new Map((parliament?.members || []).map(member => [String(member.id), member]));
  const votes = new Map((parliament?.votes || []).map(vote => [String(vote.id), vote]));
  return {
    name: id => nameOf(members.get(id), id),
    member: id => members.get(id),
    voteTitle: record => votes.get(record.vote_id)?.title || record.matter_id || record.vote_id
  };
}

function discipline(member) {
  return `<dl class="ideology-member-metrics">
    <div><dt>Ryhmäkuri</dt><dd>${percent(member.discipline_pct)}</dd></div>
    <div><dt>Ryhmälinjasta poikenneet</dt><dd>${number.format(member.rebel_vote_count)} <small>/ ${number.format(member.total_eligible_votes)}</small></dd></div>
  </dl>`;
}

function comparison(title, rows, info) {
  return `<section class="ideology-comparison"><h3>${title}</h3>
    ${rows.length ? `<ol>${rows.map(row => `<li><div>${memberLink(row.mp_id, info.name(row.mp_id))}
      <small>${number.format(row.shared_votes)} yhteistä ääntä</small></div>
      <strong>${percent(row.agreement_pct)}</strong></li>`).join('')}</ol>`
    : '<p class="ideology-muted">Yhteisiä ääniä on liian vähän vertailuun.</p>'}
  </section>`;
}

function deviations(member, info) {
  const rows = member.recent_rebellions;
  return `<section class="ideology-deviations"><h3>Viimeisimmät poikkeamat ryhmälinjasta</h3>
    ${rows.length ? `<ul>${rows.map(row => `<li><div>${voteLink(row.vote_id, info.voteTitle(row))}
      <small>${shortDate(row.date)}${row.matter_id ? ` · ${escape(row.matter_id)}` : ''}</small></div>
      <small>Edustaja ${escape(row.mp_vote)} · ${escape(partyCode(row.party))} ${escape(row.party_majority)}</small></li>`).join('')}</ul>`
    : `<p class="ideology-muted">${member.total_eligible_votes ? 'Aineistossa ei ole poikkeamia ryhmälinjasta.' : 'Aineistossa ei ole vertailukelpoisia ääniä.'}</p>`}
  </section>`;
}

function memberDetails(member, info) {
  return `${discipline(member)}
    <div class="ideology-comparisons">
      ${comparison('Useimmin samaa mieltä', member.closest_mps, info)}
      ${comparison('Harvimmin samaa mieltä', member.farthest_mps, info)}
    </div>
    ${deviations(member, info)}`;
}

export function ideologyProfile(memberId, data, parliament) {
  const member = data?.members?.find(item => item.mp_id === String(memberId));
  if (!member) return '';
  return `<section class="ideology-card ideology-profile" lang="fi">
    <h2>Ryhmäkuri ja äänestysvertailu</h2>
    <p class="ideology-muted">Tässä ryhmäkuri lasketaan Jaa- ja Ei-äänistä, kun äänestyshetken ryhmällä on enemmistökanta.</p>
    ${memberDetails(member, lookup(parliament))}
    <p class="ideology-profile-link"><a href="#/analyysi/ideologia">Tutki edustajia äänestyskartalla →</a></p>
  </section>`;
}

const chartWidth = 740, chartHeight = 406, inset = 25;

function chartLabel(member, info) {
  return `${info.name(member.mp_id)} · ${status(member.party, member.bloc)}`;
}

function graph(members) {
  const xs = members.map(member => member.x), ys = members.map(member => member.y);
  const left = Math.min(0, ...xs), right = Math.max(0, ...xs);
  const low = Math.min(0, ...ys), high = Math.max(0, ...ys);
  const scale = Math.min((chartWidth - 2 * inset) / Math.max(1, right - left),
    (chartHeight - 2 * inset) / Math.max(1, high - low));
  const axisX = chartWidth / 2 - (left + right) * scale / 2;
  const axisY = chartHeight / 2 + (low + high) * scale / 2;
  const guides = [.125, .25, .375, .5, .625, .75, .875].map(f => {
    const x = f * chartWidth, y = f * chartHeight;
    return `<path class="ideology-grid-line" d="M${x} 0v${chartHeight} M0 ${y}h${chartWidth}"/>`;
  }).join('');
  const groups = [...new Set(members.map(member => member.party))].sort((a, b) => byName.compare(partyCode(a), partyCode(b)));
  return `<figure class="ideology-figure">
    <div class="ideology-plot">
      <svg class="ideology-svg" aria-hidden="true" viewBox="0 0 ${chartWidth} ${chartHeight}">
        ${guides}
        <path class="ideology-axis" d="M${axisX} 0v${chartHeight} M0 ${axisY}h${chartWidth}"/>
        ${members.map(member => {
          const x = axisX + member.x * scale, y = axisY - member.y * scale;
          return `<circle class="ideology-point" data-ideology-point="${escape(member.mp_id)}" cx="${x}" cy="${y}" r="6" fill="${escape(partyColor(member.party))}"></circle>`;
        }).join('')}
      </svg>
      <p class="ideology-tooltip" data-ideology-tooltip hidden></p>
    </div>
    <figcaption class="ideology-legend">
      <span class="ideology-muted">Pisteen väri kertoo eduskuntaryhmän</span>
      <ul>${groups.map(group => `<li><span style="--ideology-dot:${escape(partyColor(group))}"></span>${escape(partyCode(group))}</li>`).join('')}</ul>
    </figcaption>
  </figure>`;
}

const PAGE_SIZE = 8;
const pageItems = (list, offset, render) => list.slice(offset, offset + PAGE_SIZE).map(item => `<li>${render(item)}</li>`).join('');

function pagedList(list, render, kind, word) {
  if (!list.length) return '<p class="ideology-muted">Aineistossa ei ole tuloksia.</p>';
  return `<ol class="ideology-ranked">${pageItems(list, 0, render)}</ol>${list.length > PAGE_SIZE
    ? `<button class="ideology-more" type="button" data-ideology-more="${kind}">Näytä lisää ${word}</button>`
    : ''}`;
}

function crossBlocRow(row, info) {
  const groupLine = (caption, side) => {
    const groups = [...side.government, ...side.opposition].map(partyCode);
    return `<span><b>${caption}</b> ${escape(groups.join(', '))}</span>`;
  };
  return `<div>${voteLink(row.vote_id, info.voteTitle(row))}<small>${shortDate(row.date)}${row.matter_id ? ` · ${escape(row.matter_id)}` : ''}</small></div>
    <small class="ideology-cross-groups">${groupLine('Jaa', row.yes)}${groupLine('Ei', row.no)}</small>`;
}

function methodSection(data) {
  const { method, coverage } = data;
  const explained = method.explainedVariancePct.map(percent);
  return `<details class="ideology-card ideology-method">
    <summary>Menetelmä ja lähteet</summary>
    <p>Aineisto kattaa ${number.format(coverage.votes)} Eduskunnan avointa täysistuntoäänestystä ajalta ${shortDate(coverage.from)} – ${shortDate(coverage.to)}. Karttaan valittiin äänestykset, joissa vähemmistö sai vähintään ${method.minorityPct} % annetuista Jaa- ja Ei-äänistä.</p>
    <p>Pääkomponenttianalyysissä Jaa saa arvon +1 ja Ei arvon −1. Tyhjä ääni, poissaolo ja puuttuva merkintä saavat arvon 0. Vaaka-akseli selittää ${explained[0]} ja pystyakseli ${explained[1]} vaihtelusta. Akselit kuvaavat aineiston äänestyseroja. Vertailulistoilla saman äänen osuus lasketaan vähintään ${number.format(method.minCommon)} yhteisestä Jaa- tai Ei-äänestä karttaan valituissa äänestyksissä.</p>
    <p>Ryhmäkuri kertoo, kuinka usein edustajan Jaa- tai Ei-ääni vastasi hänen äänestyshetken ryhmänsä enemmistöä. Ryhmälinja edellyttää, että vähintään puolet ryhmässä äänestäneistä valitsi saman Jaa- tai Ei-vaihtoehdon. Jaa- ja Ei-äänten tasatulokset, tyhjät äänet, poissaolot ja ryhmättömät edustajat jäävät pois ryhmäkurin laskennasta. Yhden hengen ryhmän ääni muodostaa sen ryhmälinjan.</p>
    <p>Kartan värit perustuvat kunkin edustajan viimeisimpään ryhmään aineistossa. Hallitus–oppositio-vertailu alkaa Orpon hallituksen nimityksen jälkeisestä päivästä. Vaihtopäivä jää vertailun ulkopuolelle.</p>
    <p><a href="https://api.eduskunta.fi/api/v1/taysistunnot/aanestykset">Eduskunnan äänestystiedot</a> · <a href="${escape(method.cabinet.source)}">Valtioneuvoston tiedote hallituksen nimityksestä</a></p>
  </details>`;
}

export function renderIdeology(root, data, parliament, actions = {}) {
  if (!data?.members?.length || !data.coverage?.votes) {
    root.innerHTML = '<section class="page ideology-page" lang="fi"><h1>Äänestyskartta ja ryhmäkuri</h1><p class="lead">Äänestysanalyysiin ei ole saatavilla aineistoa.</p></section>';
    return;
  }
  const info = lookup(parliament);
  const members = [...data.members].sort((a, b) => byName.compare(info.name(a.mp_id), info.name(b.mp_id)));
  const plotted = members.filter(member => member.x !== null && member.y !== null);
  const ranked = members.filter(member => member.rebel_vote_count > 0).sort((a, b) =>
    b.rebel_vote_count - a.rebel_vote_count || a.discipline_pct - b.discipline_pct);
  const byId = new Map(members.map(member => [member.mp_id, member]));
  const rows = {
    members: {
      list: ranked,
      render: member => `<div><button type="button" class="ideology-text-button" data-ideology-pick="${escape(member.mp_id)}">${escape(info.name(member.mp_id))}</button>
        <small>${escape(partyCode(member.party))} · ryhmäkuri ${percent(member.discipline_pct)}</small></div>
        <strong>${number.format(member.rebel_vote_count)}</strong>`
    },
    votes: { list: data.unusual_votes, render: row => crossBlocRow(row, info) }
  };
  root.innerHTML = `<article class="page ideology-page" lang="fi">
    <header class="page-head ideology-head"><div>
      <h1>Äänestyskartta ja ryhmäkuri</h1>
      <p class="lead">Katso, ketkä äänestävät eduskunnassa samankaltaisesti ja milloin edustajat poikkeavat ryhmänsä enemmistöstä.</p>
    </div></header>
    <section class="ideology-card ideology-atlas">
      <div class="ideology-atlas-head"><div><h2>Äänestyskartta</h2>
        <p class="ideology-muted">Lähekkäin olevilla edustajilla on samankaltaisia äänestyshistorioita.</p></div>
        <p class="ideology-coverage"><strong>${number.format(data.coverage.mapVotes)} äänestystä</strong>
          <span>${shortDate(data.coverage.from)} – ${shortDate(data.coverage.to)}</span></p>
      </div>
      <div class="ideology-controls">
        <label>Hae edustajaa<input type="search" data-ideology-search placeholder="Nimi tai ryhmä"></label>
        <label>Eduskuntaryhmän asema<select data-ideology-bloc>
          <option value="all">Kaikki ryhmät</option><option value="government">Hallitus</option>
          <option value="opposition">Oppositio</option><option value="other">Muut ryhmät</option>
        </select></label>
        <label>Valitse edustaja<select data-ideology-select></select></label>
      </div>
      <p class="ideology-count" data-ideology-count role="status"></p>
      ${plotted.length ? graph(plotted) : '<p class="ideology-muted">Kartalle ei löytynyt sopivia äänestyksiä.</p>'}
      <section data-ideology-detail hidden></section>
    </section>
    <div class="ideology-column-grid">
      <section class="ideology-card"><h2>Eniten poikkeamia ryhmälinjasta</h2>
        <p class="ideology-muted">Järjestetty poikkeamien määrän mukaan.</p>
        ${pagedList(rows.members.list, rows.members.render, 'members', 'edustajia')}
      </section>
      <section class="ideology-card"><h2>Yli hallitus–oppositiorajan</h2>
        <p class="ideology-muted">${number.format(rows.votes.list.length)} äänestystä, joissa vähintään yksi hallitusryhmä ja yksi oppositioryhmä olivat samalla kannalla ja jokin muu ryhmä eri mieltä.</p>
        ${pagedList(rows.votes.list, rows.votes.render, 'votes', 'äänestyksiä')}
      </section>
    </div>
    ${methodSection(data)}
  </article>`;
  const container = root.querySelector('.ideology-page');
  const search = root.querySelector('[data-ideology-search]');
  const bloc = root.querySelector('[data-ideology-bloc]');
  const select = root.querySelector('[data-ideology-select]');
  const count = root.querySelector('[data-ideology-count]');
  const detail = root.querySelector('[data-ideology-detail]');
  const tooltip = root.querySelector('[data-ideology-tooltip]');
  const points = new Map([...root.querySelectorAll('[data-ideology-point]')].map(point => [point.dataset.ideologyPoint, point]));
  let selected = '';

  function showMember(id) {
    if (selected) points.get(selected)?.classList.remove('ideology-point-selected');
    selected = id;
    const member = byId.get(id);
    if (member) {
      const point = points.get(id);
      if (point) {
        point.classList.add('ideology-point-selected');
        point.parentElement.append(point);
      }
      detail.hidden = false;
      detail.innerHTML = `<header class="ideology-detail-head">
        <h2 tabindex="-1">${escape(info.name(id))}</h2><p>${escape(status(member.party, member.bloc))} · ${memberLink(id, 'Avaa edustajan profiili →')}</p>
      </header>${memberDetails(member, info)}`;
    } else {
      detail.hidden = true;
      detail.replaceChildren();
    }
    select.value = id;
  }

  function filter() {
    const matches = members.filter(member => (bloc.value === 'all' || member.bloc === bloc.value)
      && memberMatchesQuery({ ...info.member(member.mp_id), party: member.party }, search.value, partyNames));
    const ids = new Set(matches.map(member => member.mp_id));
    const filteringByName = Boolean(search.value.trim());
    let visible = 0, highlighted = 0;
    for (const [id, point] of points) {
      const inBloc = bloc.value === 'all' || bloc.value === byId.get(id).bloc;
      point.classList.toggle('ideology-point-hidden', !inBloc);
      point.classList.toggle('ideology-point-dim', inBloc && filteringByName && !ids.has(id));
      point.classList.toggle('ideology-point-match', inBloc && filteringByName && ids.has(id));
      if (inBloc && filteringByName && ids.has(id)) point.parentElement.append(point);
      visible += Number(inBloc);
      highlighted += Number(inBloc && ids.has(id));
    }
    count.textContent = filteringByName
      ? `${number.format(matches.length)} hakutulosta · ${number.format(highlighted)} kartalla`
      : `${number.format(visible)} edustajaa kartalla`;
    select.innerHTML = `<option value="">${matches.length ? 'Valitse nimi' : 'Ei hakutuloksia'}</option>${matches.map(member =>
      `<option value="${escape(member.mp_id)}">${escape(info.name(member.mp_id))} · ${escape(partyCode(member.party))}</option>`).join('')}`;
    if (selected && !ids.has(selected)) showMember('');
    select.value = selected;
    select.disabled = !matches.length;
  }
  search.addEventListener('input', filter);
  bloc.addEventListener('change', filter);
  select.addEventListener('change', () => showMember(select.value));
  if (tooltip) {
    const plot = tooltip.parentElement;
    plot.addEventListener('pointerover', event => {
      const id = event.target.closest('[data-ideology-point]')?.dataset.ideologyPoint;
      if (!id) { tooltip.hidden = true; return; }
      const dot = event.target.getBoundingClientRect();
      const area = plot.getBoundingClientRect();
      tooltip.textContent = chartLabel(byId.get(id), info);
      tooltip.hidden = false;
      tooltip.style.left = `${Math.max(4, Math.min(dot.left - area.left + 12, area.width - tooltip.offsetWidth - 4))}px`;
      tooltip.style.top = `${Math.max(4, Math.min(dot.top - area.top - tooltip.offsetHeight - 4, area.height - tooltip.offsetHeight - 4))}px`;
    });
    plot.addEventListener('pointerleave', () => { tooltip.hidden = true; });
  }
  container.addEventListener('click', event => {
    const point = event.target.closest('[data-ideology-point]');
    const pick = event.target.closest('[data-ideology-pick]');
    const more = event.target.closest('[data-ideology-more]');
    const link = event.target.closest('[data-ideology-member-link], [data-ideology-vote-link]');
    if (point) {
      showMember(point.dataset.ideologyPoint);
    } else if (pick) {
      bloc.value = 'all';
      search.value = '';
      filter();
      showMember(pick.dataset.ideologyPick);
      detail.querySelector('h2').focus();
    } else if (more) {
      const { list, render } = rows[more.dataset.ideologyMore];
      const items = more.previousElementSibling;
      const offset = items.childElementCount;
      items.insertAdjacentHTML('beforeend', pageItems(list, offset, render));
      if (items.childElementCount >= list.length) more.hidden = true;
      items.children[offset]?.querySelector('a,button')?.focus();
    } else if (link && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) {
      const action = link.hasAttribute('data-ideology-member-link') ? actions.openMember : actions.openVote;
      if (action) {
        event.preventDefault();
        action(link.dataset.id);
      }
    }
  });
  filter();
}
