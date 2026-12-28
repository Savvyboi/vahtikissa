import { aiLabel } from './editorial.js';
import { escapeHTML as e, fetchJSONWithTimeout, formatDate } from './app-utils.js';
import { bindExportButtons, exportButtons } from './data-tools.js';
import { choices, documentURL, inOffice, matchesRecord, mepDirectory, memberStats, sourceText, voteStats } from './meps.js';

const requests = new Map();
function load(name) {
  if (!requests.has(name)) {
    requests.set(name, fetchJSONWithTimeout('./data/eu/' + name + '.json', { cache: 'no-cache', timeout: 30000 })
      .catch(error => { requests.delete(name); throw error; }));
  }
  return requests.get(name);
}
export const loadMEPDirectory = lang => load('index-' + lang);

export async function renderMEPs(root, { id, lang, view, params, current, retry }) {
  const t = (fi, sv, en) => ({ fi, sv, en })[lang];
  const parliament = t('Euroopan parlamentti', 'Europaparlamentet', 'European Parliament');
  const directory = t('Suomen mepit', 'Finlands EU-ledamöter', 'Finnish MEPs');
  const votes = t('Äänestykset', 'Omröstningar', 'Votes');
  const speeches = t('Puheet', 'Anföranden', 'Speeches');
  const empty = t('Ei tuloksia.', 'Inga resultat.', 'No results.');
  const all = t('Kaikki', 'Alla', 'All');
  const party = t('Puolue', 'Parti', 'Party');
  const group = t('EU-ryhmä', 'EU-grupp', 'EU group');
  const count = n => n.toLocaleString(lang);
  const date = value => formatDate(value, lang);
  const local = labels => sourceText(labels, lang);
  const choiceLabels = [
    t('Puolesta', 'För', 'For'), t('Vastaan', 'Emot', 'Against'),
    t('Tyhjää', 'Avstod', 'Abstained'), t('Ei merkintää', 'Ingen uppgift', 'No record')
  ];
  const roleLabels = {
    CHAIR: t('Puheenjohtaja', 'Ordförande', 'Chair'),
    CHAIR_VICE: t('Varapuheenjohtaja', 'Vice ordförande', 'Vice-chair'),
    MEMBER: t('Jäsen', 'Ledamot', 'Member'),
    MEMBER_SUBSTITUTE: t('Varajäsen', 'Suppleant', 'Substitute')
  };
  const page = body => '<div class="page meps">' + body + '</div>';
  root.innerHTML = page(`<p role="status">${t('Ladataan EU-tietoja…', 'Laddar EU-data…', 'Loading EU records…')}</p>`);
  let data;
  try {
    data = await (id ? load(lang) : loadMEPDirectory(lang));
  } catch {
    if (!current()) return;
    root.innerHTML = page(`<div class="load-error"><h1>${directory}</h1>
      <p role="alert">${t('Tietojen lataus epäonnistui.', 'Kunde inte ladda uppgifterna.', 'Could not load MEP records.')}</p>
      <button type="button">${t('Yritä uudelleen', 'Försök igen', 'Retry')}</button></div>`);
    root.querySelector('button').onclick = retry;
    return;
  }
  if (!current()) return;

  const members = new Map(data.members.map(m => [m.id, m]));
  const [section, detail, extra] = (id || '').split('/');
  const member = members.get(section);
  const vote = section === 'votes' && detail && data.votes.find(v => v.id === detail);
  const tab = member ? detail || 'votes' : section;
  const title = v => local(data.subjects[v.subject]) || local(v.label);
  const legislation = t('Lainsäädäntö', 'Lagstiftning', 'Legislation');
  const ai = t('Tekoälyllä luotu tiivistelmä', 'AI-genererad sammanfattning', 'AI-generated summary');
  const law = section === 'legislation' && detail && data.legislation.find(l => l.id === detail);
  const speech = section === 'speeches' && detail && data.speeches.find(s => s.id === detail);
  const sections = { legislation, votes, speeches };
  const coverage = t('Mukana ovat vain suomeksi julkaistut viralliset tekstit ja suomenkieliset alkuperäispuheet. Myös luvut rajautuvat näihin tietoihin.',
    'Här visas bara officiella texter på svenska och anföranden som hölls på svenska. Siffrorna gäller detta urval.',
    'Only official English texts and speeches delivered in English are included. Counts reflect this selection.');
  const outcome = v => v.outcome === 'ADOPTED' ? t('Hyväksytty', 'Antaget', 'Adopted')
    : v.outcome === 'REJECTED' ? t('Hylätty', 'Förkastat', 'Rejected') : '';
  const badges = (counts, compact = false) => `<div class="ep-tally${compact ? ' ep-compact' : ''}">
    <div class="ep-strip" aria-hidden="true">${counts.map((n, i) => `<span class="ep-${choices[i]}" style="flex:${n}"></span>`).join('')}</div>
    <div class="ep-legend">${counts.map((n, i) => `<span><i class="ep-${choices[i]}"></i>${choiceLabels[i]} <b>${count(n)}</b></span>`).join('')}</div></div>`;
  const choice = (v, m) => {
    const key = v.ballots[m.id] || 'unrecorded';
    return `<strong class="ep-choice"><i class="ep-${key}"></i>${choiceLabels[choices.indexOf(key)]}</strong>`;
  };
  const back = (path, label) => `<a class="ep-back" href="#/meps${path}">← ${label}</a>`;
  const head = (heading, lead = '', language = lang) => `<div class="page-head"><div>
    <div class="eyebrow">${parliament} · 2024–2029</div><h1 lang="${language}">${e(heading)}</h1>${lead ? `<p class="lead">${lead}</p>` : ''}</div>
    <div class="updated">${t('Päivitetty', 'Uppdaterad', 'Updated')} ${date(data.updated)}</div></div>`;
  const link = (href, label) => `<a href="${e(href)}" target="_blank" rel="noreferrer">${e(label)} ↗</a>`;
  const source = `<aside class="civic-note"><p>${t(
    'Puuttuva äänimerkintä ei osoita poissaoloa. Tekoälytiivistelmät ovat epävirallisia ja voivat sisältää virheitä.',
    'En saknad röst innebär inte automatiskt frånvaro. AI-sammanfattningarna är inofficiella och kan innehålla fel.',
    'A missing vote does not establish absence. AI overviews are unofficial and may contain errors.')}</p>
    <div class="source-links">${link('https://data.europarl.europa.eu/' + lang + '/developer-corner/opendata-api', '© ' + parliament)}
    ${link('https://creativecommons.org/licenses/by/4.0/', 'CC BY 4.0')}
    ${t('Koonti ja laskelmat', 'Sammanställning och beräkningar', 'Compiled and calculated by')} · Vahtikissa</div></aside>`;
  const tabs = entries => `<nav class="ep-tabs" aria-label="${directory}">${entries.map(([key, label, n]) =>
    `<a href="#/meps${member ? '/' + member.id : ''}${key ? '/' + key : ''}" ${key === tab ? 'aria-current="page"' : ''}>${label} <span>${count(n)}</span></a>`).join('')}</nav>`;

  if (extra !== undefined || (detail && !member && !vote && !speech && !law)
    || !(member ? ['votes', 'speeches'] : ['', 'search', ...Object.keys(sections)]).includes(tab)) {
    root.innerHTML = page(back('', directory) + head(t('Sivua ei ole saatavilla suomeksi', 'Sidan finns inte på svenska', 'Page unavailable in English'), coverage));
    return;
  }
  const lawRow = l => `<a class="ep-vote ep-law" href="#/meps/legislation/${l.id}"><div>
    <small>${date(l.date)} · ${e(l.procedure || l.id)} · ${votes} ${l.voteIds.length}</small><h2>${e(l.title)}</h2>
    ${l.overview ? `<p data-ai-generated="true">${aiLabel(lang, l)} · ${e(l.overview)}</p>` : ''}</div><b aria-hidden="true">→</b></a>`;
  if (law) {
    const related = data.votes.filter(v => law.voteIds.includes(v.id));
    root.innerHTML = page(back('/legislation', legislation) + head(law.title, date(law.date) + ' · ' + e(law.procedure || law.id))
      + (law.overview ? `<section class="ep-brief" data-ai-generated="true"><h2>${aiLabel(lang, law)}</h2><p>${e(law.overview)}</p>
        <small>${e(law.model)} · ${t('Tarkista tiedot lähteestä', 'Kontrollera uppgifterna i källan', 'Check details against the source')}</small></section>` : '')
      + `<p>${e(law.description)}</p>${link(documentURL(law.id, lang), law.id + ' (PDF)')}
      <h2 class="ep-former">${votes} · ${related.length}</h2><p class="ep-language">${coverage}</p>
      ${related.length ? related.map(voteRow).join('') : t('Ei yhdistettyjä äänestyksiä.', 'Inga kopplade omröstningar.', 'No linked roll calls.')}` + source);
    return;
  }
  if (speech) {
    root.innerHTML = page(back('/speeches', speeches) + head(members.get(speech.member).name, coverage) + speechRow(speech) + source);
    return;
  }
  if (vote) {
    const { eligible, counts } = voteStats(vote, data.members);
    const from = members.get(params.get('member'));
    root.innerHTML = page(back(from ? '/' + from.id : '/votes', from ? e(from.name) : votes)
      + head(title(vote), `${date(vote.date)} · ${e(local(vote.label))} · #${vote.id}`)
      + `<div class="ep-comparison"><section><h2>${parliament} · ${outcome(vote)}</h2>${badges(vote.counts)}</section>
      <section><h2>${directory}</h2>${badges(counts)}</section></div>
      <div class="ep-ballots">${eligible.map(m => `<a href="#/meps/${m.id}"><span>${e(m.name)} <small>${e(m.party)}</small></span>${choice(vote, m)}</a>`).join('')}</div>
      ${data.legislation.filter(l => l.voteIds.includes(vote.id)).map(lawRow).join('')}
      ${link('https://data.europarl.europa.eu/distribution/doc/PV-10-' + vote.date + '-RCV_fr.pdf', t('Nimenhuutoäänestykset', 'Omröstningar med namnupprop', 'Roll-call votes') + ' (PDF, FR)')}` + source);
    return;
  }

  const search = (label, placeholder) => `<label>${label}<input type="search" name="q" placeholder="${e(placeholder)}" value="${e(params.get('q'))}"></label>`;
  const select = (name, label, options) => `<label>${label}<select id="ep-${name}" name="${name}">${options.map(([key, text]) =>
    `<option value="${e(key)}"${params.get(name) === key ? ' selected' : ''}>${e(text)}</option>`).join('')}</select></label>`;
  const selectAll = (key, label, entries) => select(key, label, [['', all], ...entries]);
  const filter = t('Haku', 'Sök', 'Search');
  const stats = member && memberStats(member, data);
  const former = t('Aiemmin tällä kaudella', 'Tidigare under valperioden', 'Earlier this term');
  const top = member ? back('', directory) + head(member.name, `${e(member.partyName)} · ${e(local(member.groupName))}`)
    + `<div class="ep-info"><div>${date(member.startDate)} – ${member.endDate ? date(member.endDate) : t('nykyhetki', 'nu', 'present')} ·
    ${link('https://www.europarl.europa.eu/meps/' + lang + '/' + member.id, t('Virallinen profiili', 'Officiell profil', 'Official profile'))}</div>
    <details><summary>${t('Valiokunnat', 'Utskott', 'Committees')} · ${member.committees.map(c => e(c.code)).join(', ')}</summary>
    <ul>${member.committees.map(c => `<li><b>${e(c.code)}</b> · ${e(local(c.name))} · ${e(roleLabels[c.role] || c.role)}</li>`).join('')}</ul></details></div>
    ${badges(stats.counts)}
    ${tabs([['votes', votes, stats.votes.length], ['speeches', speeches, stats.speeches.length]])}`
    : head(directory, coverage)
    + tabs([['', t('Edustajat', 'Ledamöter', 'Members'), data.members.length], ['votes', votes, data.voteCount ?? data.votes.length],
      ['speeches', speeches, data.speechCount ?? data.speeches.length], ['legislation', legislation, data.legislationCount ?? data.legislation.length]]);
  const latest = !tab ? `<div class="ep-latest">${Object.entries(sections).map(([key, label]) => {
    const item = data.latest[key][0];
    return item ? `<a href="#/meps/${key}/${item.id}"><small>${label} · ${date(item.date)} ↗</small>
      <strong>${e(item.title)}</strong><span>${item.member ? e(members.get(item.member).name) : item.overview ? ai : ''}</span></a>` : '';
  }).join('')}</div>` : '';
  const termsFor = (key, r) => key === 'votes' ? [title(r), local(r.label), r.id]
    : key === 'legislation' ? [r.title, r.description, r.overview, r.procedure, r.id]
    : [members.get(r.member).name, local(r.title), r.text];
  const searchAll = t('Hae kaikista EU-tiedoista', 'Sök i alla EU-uppgifter', 'Search all EU records');
  const submit = event => {
    event.preventDefault();
    const q = event.currentTarget.elements.q.value.trim();
    if (q) location.hash = '#/meps/search?' + new URLSearchParams({ q });
  };
  if (tab === 'search') {
    const q = params.get('q')?.trim() || '';
    const directory = mepDirectory(data);
    const results = Object.entries({ '': t('Edustajat', 'Ledamöter', 'Members'), ...sections }).map(([key, label]) => {
      const rows = (key ? data[key] : directory.members).filter(r => matchesRecord(r, key ? termsFor(key, r) : memberTerms(r), { q }));
      const row = { '': memberRow, votes: voteRow, speeches: speechRow, legislation: lawRow }[key];
      const href = '#/meps' + (key ? '/' + key : '') + '?' + new URLSearchParams({ q });
      return `<h2 class="ep-former"><a href="${e(href)}">${label} · ${count(rows.length)} →</a></h2>`
        + rows.slice(0, 3).map(row).join('');
    });
    root.innerHTML = page(top + `<form class="ep-filters">${search(filter, searchAll)}<button>${searchAll}</button></form>` + results.join('') + source);
    root.querySelector('form').onsubmit = submit;
    return;
  }
  function memberTerms(m) { return [m.name, m.party, m.partyName, m.group, local(m.groupName)]; }
  const isLaw = tab === 'legislation';
  const isVote = tab === 'votes';
  const records = !tab ? data.members : (stats || data)[tab];
  const distinct = key => [...new Set(data.members.map(m => m[key]))].sort().map(v => [v, v]);
  const controls = !tab
    ? search(filter, t('Nimi, aihe tai tunnus', 'Namn, ämne eller nummer', 'Name, topic or reference')) + selectAll('party', party, distinct('party')) + selectAll('group', group, distinct('group'))
    : search(filter, isVote || isLaw ? t('Aihe tai asiakirjatunnus', 'Ämne eller dokumentnummer', 'Topic or document reference')
      : t('Aihe tai puheen teksti', 'Ämne eller taltext', 'Topic or transcript'))
      + selectAll('year', t('Vuosi', 'År', 'Year'), [...new Set(records.map(r => r.date.slice(0, 4)))].map(y => [y, y]))
      + (member && isVote ? selectAll('choice', t('Ääni', 'Röst', 'Vote'), choices.map((key, i) => [key, choiceLabels[i]])) : '')
      + (isLaw ? selectAll('ai', ai, [['1', t('Saatavilla', 'Tillgänglig', 'Available')]]) : !member && !isVote ? selectAll('speaker', t('Puhuja', 'Talare', 'Speaker'), data.members.map(m => [m.id, m.name])) : '');

  root.innerHTML = page(top + latest + `<form class="ep-filters">${controls}${!tab ? `<button type="submit">${searchAll}</button>` : ''}<button type="reset">${t('Tyhjennä', 'Rensa', 'Clear')}</button></form>
    <div class="ep-tools"><span role="status"></span>${view === 'simple' ? '' : exportButtons('meps', lang)}</div>
    ${member ? `<p class="ep-language">${coverage}</p>` : ''}
    <div class="ep-list"></div><button class="ep-more" type="button">${t('Näytä lisää', 'Visa fler', 'Show more')}</button>` + source);
  const form = root.querySelector('form');
  const list = root.querySelector('.ep-list');
  const more = root.querySelector('.ep-more');

  function memberRow(m) {
    const { recordedVotes: recorded, rollCalls, speechCount } = m;
    return `<a class="ep-person" href="#/meps/${m.id}">
      <div><h2>${e(m.name)}</h2><span>${e(m.party)} · ${e(m.group)}</span></div>
      <div class="ep-activity"><span>${t('Kirjatut äänet', 'Registrerade röster', 'Votes recorded')}</span>
        <b>${count(recorded)} / ${count(rollCalls)}</b>
        <div class="ep-strip" aria-hidden="true"><span style="width:${100 * recorded / (rollCalls || 1)}%"></span></div></div>
      <div><span>${speeches}</span><b>${count(speechCount)}</b></div><b aria-hidden="true">→</b></a>`;
  }

  function voteRow(v) {
    const path = '#/meps/votes/' + v.id + (member ? '?member=' + member.id : '');
    return `<a class="ep-vote" href="${path}">
      <div><small>${date(v.date)} · ${outcome(v)} · #${v.id}</small><h2 lang="${lang}">${e(title(v))}</h2>
      ${v.subject ? `<small>${e(local(v.label))}</small>` : ''}</div>
      ${member ? choice(v, member) : badges(voteStats(v, data.members).counts, true)}<b aria-hidden="true">→</b></a>`;
  }

  function speechRow(s) {
    const m = members.get(s.member);
    const language = s.language === 'mul' ? t('Monikielinen', 'Flerspråkigt', 'Multilingual') : s.language?.toUpperCase();
    return `<article class="ep-speech">
      <small><a href="#/meps/${m.id}/speeches">${e(m.name)}</a> · ${date(s.date)}${language ? ' · ' + e(language) : ''}</small>
      <h2>${e(local(s.title))}</h2>
      ${s.text ? `<details${speech ? ' open' : ''}><summary>${t('Lue puhe', 'Läs anförandet', 'Read speech')}</summary><blockquote lang="${e(s.language)}">${e(s.text)}</blockquote></details>` : ''}
      ${link('https://data.europarl.europa.eu/distribution/doc/CRE-10-' + s.date + '_mul.pdf', t('Pöytäkirja', 'Protokoll', 'Verbatim report') + ' (PDF) · ' + (s.number || ''))}</article>`;
  }

  let rows = [];
  let shown = 0;
  function showNext() {
    const chunk = rows.slice(shown, shown + 20);
    const renderRow = isLaw ? lawRow : isVote ? voteRow : speechRow;
    list.insertAdjacentHTML('beforeend', chunk.map(renderRow).join(''));
    shown += chunk.length;
    more.hidden = shown >= rows.length;
  }
  function draw(save) {
    const filters = Object.fromEntries(new FormData(form));
    if (save) {
      const query = new URLSearchParams(Object.entries(filters).filter(([, value]) => value)).toString();
      history.replaceState(history.state, '', location.hash.split('?')[0] + (query ? '?' + query : ''));
    }
    const query = filters.q.trim().toLocaleLowerCase('fi');
    rows = records.filter(r => {
      if (!tab) return (!filters.party || r.party === filters.party) && (!filters.group || r.group === filters.group)
        && memberTerms(r).some(x => x.toLocaleLowerCase('fi').includes(query));
      return (!filters.ai || r.overview) && matchesRecord(r, termsFor(tab, r), filters, member);
    });
    root.querySelector('.ep-tools [role="status"]').textContent = count(rows.length) + ' / ' + count(records.length);
    list.replaceChildren();
    more.hidden = true;
    if (!rows.length) list.innerHTML = `<p class="empty">${empty}</p>`;
    else if (!tab) {
      const past = rows.filter(m => !inOffice(m, data.updated));
      list.innerHTML = rows.filter(m => inOffice(m, data.updated)).map(memberRow).join('')
        + (past.length ? `<h2 class="ep-former">${former}</h2>` + past.map(memberRow).join('') : '');
    } else {
      shown = 0;
      showNext();
    }
  }
  form.onsubmit = !tab ? submit : event => event.preventDefault();
  form.oninput = () => draw(true);
  form.onreset = event => {
    event.preventDefault();
    for (const field of form.querySelectorAll('input,select')) field.value = '';
    draw(true);
  };
  more.onclick = showNext;
  bindExportButtons(root, 'meps', () => rows.map(row => {
    if (!tab || isLaw) return row;
    if (!isVote) return { ...row, name: members.get(row.member).name, title: local(row.title) };
    const ballots = Object.fromEntries(voteStats(row, data.members).eligible.map(m => [m.name, row.ballots[m.id] || 'unrecorded']));
    return { id: row.id, date: row.date, title: title(row), label: local(row.label), outcome: row.outcome, ...ballots };
  }), 'vahtikissa-meps-' + (id || 'members'));
  draw(false);
}
