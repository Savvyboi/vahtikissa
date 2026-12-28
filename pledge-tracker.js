import { escapeHTML as e, localized } from './app-utils.js';
import { correctionLink, partyBadge, partyCode, sourceChip } from './civic-ui.js';
import { decisionsFor, partyDecision, pledges } from './pledge-data.js';

export function pledgeRows(evidence, votes, ballots) {
  const voteMap = new Map(votes.map(v => [v.id, v]));
  return pledges.map(p => {
    const original = evidence.partyPromises.find(r => r.party === p.original);
    const decisions = decisionsFor(p).map(d => {
      const vote = voteMap.get(d.voteId);
      const split = partyDecision(p.party, d, vote, ballots.get(d.voteId));
      return { ...d, vote: vote?.document === d.document ? vote : null, split };
    });
    const results = decisions.map(d => d.split?.match);
    const alignment = results.includes(false) ? 'broken' : results.every(m => m === true) ? 'kept' : 'unclear';
    // A vote-only claim needs the corresponding majority in the snapshot being displayed.
    const delivery = p.status === 'broken' && alignment !== 'broken' ? 'unclear' : p.status;
    return { ...p, original, decisions, alignment, delivery };
  });
}

export function rate(rows, mode) {
  const eligible = rows.filter(r => r[mode] && r[mode] !== 'unclear');
  const met = eligible.filter(r => r[mode] === 'kept').length;
  return { met, total: eligible.length, value: eligible.length ? Math.round(100 * met / eligible.length) : null };
}

export function budgetChange(snapshot, [code, year]) {
  const type = code.startsWith('11') ? 'income' : 'expense';
  const path = code.match(/.{2}/g).map((_, i) => code.slice(0, 2 * (i + 1)));
  function line(y) {
    let item = { children: snapshot?.years.find(entry => entry.year === y)?.[type] };
    for (const id of path) item = item?.children?.find(child => child.code === id);
    return item;
  }
  const last = line(year - 1), item = line(year);
  if (!Number.isFinite(last?.original) || !Number.isFinite(item?.original)) return null;
  return { year, delta: item.original - last.original, name: item.name, href: '#/budget/' + [year, type, ...path].join('/') };
}

export function mountTracker(root, { rows, lang, L, strings, budget, evidence, draft }) {
  const text = obj => e(localized(obj, lang));
  const params = new URLSearchParams(location.hash.split('?')[1]);
  const parties = [...new Set(rows.map(r => r.party))];
  const topics = {
    economy: L('Talous','Ekonomi','Economy'), health: L('Sote','Vård','Health'),
    education: L('Koulutus','Utbildning','Education'), climate: L('Ilmasto','Klimat','Climate'),
    migration: L('Maahanmuutto','Invandring','Migration'), defence: L('Puolustus','Försvar','Defence')
  };
  const labels = {
    kept: L('Toteutunut','Uppfyllt','Kept'), partial: L('Osittain','Delvis','Partial'),
    progress: L('Etenee','Pågår','In progress'), stalled: L('Viivästynyt','Försenat','Delayed'),
    broken: L('Päätös eri suuntaan','Beslut i annan riktning','Decision in a different direction'), unclear: L('Ei varmennettavissa','Kan inte verifieras','Unverifiable')
  };
  const alignment = {
    kept: L('Linjassa','I linje','Aligned'), broken: L('Äänestys eri suuntaan','Röst i annan riktning','Vote in a different direction'),
    unclear: L('Ei vertailuääntä','Ingen jämförbar röst','No comparable vote')
  };
  const symbols = { kept:'✓', partial:'◐', progress:'↗', stalled:'Ⅱ', broken:'×', unclear:'?' };
  const party = parties.find(code => partyCode(code) === partyCode(params.get('party')));
  const vote = params.get('vote');
  const firstView = !draft.tracker;
  const state = draft.tracker ??= { mode: party || vote ? 'alignment' : 'delivery', party, vote };
  const status = (key, name) => `<span class="pledge-state p-${key}"><b aria-hidden="true">${symbols[key]}</b> ${name}</span>`;
  const score = metric => metric.value === null ? '—' : metric.value + '%';
  const change = new Intl.NumberFormat(lang, { style:'currency', currency:'EUR', signDisplay:'exceptZero', maximumFractionDigits:0 });
  const external = (url, name) => /^https:\/\//.test(url || '') ? `<a href="${e(url)}" target="_blank" rel="noopener noreferrer">${e(name)} ↗</a>` : '';
  const tab = (key, title) => {
    const metric = rate(rows, key);
    return `<button data-mode="${key}" aria-pressed="${state.mode === key}"><span>${title}</span>
      <strong>${score(metric)}</strong> <span>${metric.met} / ${metric.total}</span></button>`;
  };
  function card(row, names) {
    const item = row.original;
    const timeline = [];
    const event = (date, html) => timeline.push({ date, html });
    const campaign = item?.campaign.url || row.url;
    event('2023-04-02', external(campaign, L('Eduskuntavaalit · kampanjalähde','Riksdagsval · kampanjkälla','Parliamentary election · campaign source')));
    if (row.milestone) event(row.milestone.date, status(row.delivery, labels[row.delivery]) + ' · ' +
      external(row.milestone.url, row.milestone.name));
    if (item) event('2023-06-20', `<strong>${strings.programme}</strong> · ${text(item.programme.text)}
      ${external(evidence.governmentUrl, strings.original)}`);
    for (const d of row.decisions) {
      if (d.introduced) {
        const url = d.vote?.documentUrl || 'https://www.eduskunta.fi/asiat-ja-aanestykset/valtiopaivaasiat/' + encodeURIComponent(d.document);
        event(d.introduced, L('Esitys eduskunnassa','Proposition i riksdagen','Bill in Parliament') +
          sourceChip(lang, external(url, d.document) + ` · <a href="#/legislation/${encodeURIComponent(d.document)}">${L('Käsittely','Behandling','Proceedings')}</a>`));
      }
      if (d.vote) {
        const s = d.split;
        event(d.vote.date.slice(0,10), `<strong>${strings.vote}</strong> · ${partyBadge(row.party)}
          ${s ? ['yes','no','abstain','absent'].map(key => strings[key] + ' ' + s[key]).join(' · ') : strings.unavailableBallot}
          <div>${L('Lupauksen suunta','Löftets riktning','Expected vote')} · ${strings[d.expected]}
          ${s?.match == null ? '' : ' · ' + (s.match ? alignment.kept : alignment.broken)}</div>
          ${sourceChip(lang, `<a href="#/votes/${e(d.voteId)}">${e(d.document)} · ${e(d.voteId)}</a> · ${external(d.vote.resultUrl,'Eduskunta')}`)}`);
      }
      if (d.effective && item) event(d.effective, `${status(row.delivery, labels[row.delivery])} · ${strings.enacted} · ${external(item.delivery.url, strings.delivery)}`);
    }
    if (row.budget) {
      const b = budgetChange(budget, row.budget);
      if (b) event(b.year + '-01-01', `<strong>${L('Talousarvio','Budget','Budget')}</strong> · <a href="${b.href}">${text(b.name)}</a>
        <div>${change.format(b.delta)} (${b.year - 1} → ${b.year})</div>
        <small>${L('Alkuperäisten budjettien koko momentin tai luvun muutos. Siihen vaikuttavat muutkin päätökset.', 'Hela postens förändring i ursprungsbudgetarna. Även andra beslut påverkar den.', 'Change in the whole line in the original budgets. Other decisions also affect it.')}</small>`);
    }
    const selected = row[state.mode];
    return `<details class="pledge-card"${state.vote ? ' open' : ''}><summary>
      <span>${partyBadge(row.party)} · ${topics[row.topic]}</span>
      <strong>${text(item?.title || row.title)}</strong>${status(selected, names[selected])}</summary>
      <div class="pledge-body">
        <h3>${strings.campaign} · 2023</h3>
        <blockquote lang="fi">“${e(row.quote)}”</blockquote>
        ${external(campaign, strings.original)}
        <p>${text(item?.delivery.text || row.reason)}</p>
        <h3>${L('Mitä tapahtui?','Vad hände?','What happened?')}</h3>
        <ol>${timeline.sort((a,b) => a.date.localeCompare(b.date)).map(t => `<li><time datetime="${t.date}">${t.date}</time><div>${t.html}</div></li>`).join('')}</ol>
        <p><span class="pledge-verified">${L('Tekoälyavusteinen yhdistäminen','AI-stödd koppling','AI-assisted match')}</span> · ${correctionLink(lang, partyCode(row.party) + ' · ' + localized(item?.title || row.title, lang))}</p>
      </div></details>`;
  }
  function draw() {
    const mode = state.mode;
    const names = mode === 'delivery' ? labels : alignment;
    const visible = rows.filter(r => r[mode]);
    const groups = [...Map.groupBy(visible, r => r.party)];
    const list = visible.filter(r => (!state.party || state.party === r.party) && (!state.topic || state.topic === r.topic)
      && (!state.vote || r.decisions.some(d => d.voteId === state.vote)) && (!state.broken || r[mode] === 'broken'));
    root.innerHTML = `<div class="pledge-tabs">
      ${tab('delivery',L('Hallituksen toteutusaste','Regeringens genomförande','Government enactment'))}
      ${tab('alignment',L('Äänet ja vaalilupaukset','Röster och vallöften','Manifesto voting alignment'))}</div>
      <p>${mode === 'delivery' ? L('Hallituspuolueet · Vain kokonaan toteutuneet lupaukset kasvattavat osuutta.', 'Regeringspartier · Endast helt uppfyllda löften räknas i täljaren.', 'Governing parties · Only fully enacted pledges count towards the rate.') :
        L('Kaikki puolueet · Vertaamme eduskuntaryhmän enemmistöä vaalilupaukseen. Lain läpimeno ei vaikuta.', 'Alla partier · Vi jämför gruppens majoritet med löftet oavsett om lagen gick igenom.', 'All parties · The group majority is compared with the pledge regardless of whether the law passed.')}</p>
      <div class="pledge-legend">${Object.entries(names).map(([k,v]) => status(k,v)).join('')}</div>
      <div class="pledge-overview">
        <section><h2>${L('Puolueittain','Per parti','By party')}</h2>
          ${groups.map(([code, group]) => {
            const counts = Object.keys(names).map(k => [k, group.filter(r => r[mode] === k).length]).filter(([,n]) => n);
            return `<button data-party="${code}" aria-pressed="${state.party === code && !state.topic}">${partyBadge(code)}
              <span><span class="pledge-stack">${counts.map(([k,n]) => `<span class="p-${k}" style="flex:${n}"></span>`).join('')}</span>
                ${counts.map(([k,n]) => n + ' ' + names[k].toLocaleLowerCase(lang)).join(' · ')}</span></button>`;
          }).join('')}
        </section>
        <section><h2>${L('Puolueet ja aiheet','Partier och ämnen','Parties and topics')}</h2>
          <div class="pledge-scroll"><table><thead><tr><th scope="col">${L('Puolue','Parti','Party')}</th>
            ${Object.values(topics).map(name => `<th scope="col">${name}</th>`).join('')}</tr></thead><tbody>
            ${groups.map(([code, group]) => `<tr><th scope="row">${partyBadge(code)}</th>
              ${Object.entries(topics).map(([topic,name]) => {
                const topicRows = group.filter(r => r.topic === topic);
                if (!topicRows.length) return '<td>—</td>';
                const metric = rate(topicRows, mode);
                const label = partyCode(code) + ' · ' + name + ' · ' + metric.met + '/' + metric.total;
                return `<td><button data-party="${code}" data-topic="${topic}" aria-pressed="${state.party === code && state.topic === topic}"
                  aria-label="${label}" title="${label}" style="--intensity:${metric.value == null ? 0 : 7 + metric.value * .23}%">${metric.total ? score(metric) : '?'}</button></td>`;
              }).join('')}</tr>`).join('')}</tbody></table></div>
          <small>${L('Valitse solu nähdäksesi lähteet. Viiva tarkoittaa, ettei otoksessa ole lupausta. Kysymysmerkki tarkoittaa, ettei vertailu onnistu.', 'Välj en ruta för källor. Streck betyder att urvalet saknar löfte. Frågetecken betyder att jämförelse saknas.', 'Select a cell for evidence. A dash means no sampled pledge. A question mark means no comparable evidence.')}</small>
        </section>
      </div>
      <div class="pledge-tools"><h2>${L('Lupaukset','Löften','Pledges')} · ${list.length}</h2>
        <button data-broken aria-pressed="${!!state.broken}">${L('Päätökset eri suuntaan','Beslut i annan riktning','Decisions in a different direction')}</button>
        ${state.party || state.broken || state.vote ? `<button data-reset>${L('Näytä kaikki','Visa alla','Show all')}</button>` : ''}</div>
      <div class="promise-party-list">${list.map(r => card(r, names)).join('') || L('Ei osumia tässä otoksessa.','Inga träffar i urvalet.','No matches in this sample.')}</div>`;
  }
  root.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button) return;
    const { mode, party, topic } = button.dataset;
    const clear = party === state.party && topic === state.topic;
    const broken = button.hasAttribute('data-broken') && !state.broken;
    Object.assign(state, { mode: mode || state.mode, party: clear ? null : party, topic: clear ? null : topic, broken, vote: null });
    draw();
    const target = mode ? root.querySelector('[data-mode][aria-pressed=true]') : root.querySelector('.pledge-tools');
    target.tabIndex = mode ? 0 : -1;
    target.focus({preventScroll:true});
    if (!mode) target.scrollIntoView({block:'start'});
  });
  draw();
  if (firstView && state.vote) {
    const summary = root.querySelector('.pledge-card[open] > summary');
    summary?.focus({preventScroll:true});
    summary?.scrollIntoView({block:'start', behavior:'instant'});
  }
}
