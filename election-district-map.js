import { escapeHTML as e, localized } from './app-utils.js';
import { MODEL_PARTIES } from './election-simulator.js';

const ALAND = '050000';
const parties = MODEL_PARTIES.filter(party => party.code !== 'other');
const words = {
  title: ["Vaalipiirit kartalla","Valkretsar på kartan","Constituency map"],
  help: ["Valitse vaalipiiri kartalta tai luettelosta.","Välj en valkrets på kartan eller i listan.","Choose a constituency on the map or from the list."],
  districtLabel: ['Vaalipiiri', 'Valkrets', 'Constituency'],
  dotLegend: ['Yksi piste vastaa yhtä paikkaa.', 'En punkt motsvarar ett mandat.', 'Each dot represents one seat.'],
  winnerMode: ["Suurin puolue","Största parti","Largest party"],
  changeMode: ["Paikkamuutokset","Mandatförändringar","Seat changes"],
  unchanged: ["Paikkajako sama","Oförändrad mandatfördelning","Unchanged seat allocation"],
  shareLabel: ["Mallinnettu kannatus","Modellerat väljarstöd","Modeled vote share"],
  seatLabel: ["Paikat","Mandat","Seats"],
  deltaLabel: ["Ero vertailuun","Skillnad mot jämförelsen","Change vs comparison"],
  alandName: ["Ahvenanmaa","Åland","Åland"],
  alandNote: ["Ahvenanmaa valitsee yhden edustajan omassa vaalissaan.","Åland väljer en egen ledamot.","Åland elects one representative in its own constituency."],
  sourceLabel: ["Vaalipiirien rajat","Valkretsgränser","Constituency boundaries"],
  rulesLabel: ["Vuoden 2027 paikkajako","Mandatfördelningen 2027","2027 seat distribution"],
  presetLabel: ["Lähtötiedot","Utgångspunkt","Starting point"],
  historicalPreset: ["Vuoden 2023 äänet","Rösterna 2023","2023 vote shares"],
  latestPreset: ["Uusin kysely","Senaste mätningen","Latest poll"]
};

function fromGeometry(geometry) {
  if (!/^0 0 [1-9]\d*(?:\.\d+)? [1-9]\d*(?:\.\d+)?$/.test(geometry?.viewBox)
    || !Array.isArray(geometry.districts) || geometry.districts.length !== 13) return null;
  const valid = geometry.districts.every(district => district && /^(?:0[1-9]|1[0-3])0000$/.test(district.code)
    && typeof district.path === 'string' && /^[MLZmlz ,\d.eE+-]+$/.test(district.path)
    && Array.isArray(district.label) && district.label.length === 2 && district.label.every(Number.isFinite));
  return valid && new Set(geometry.districts.map(district => district.code)).size === 13 ? geometry : null;
}

function safeSource(value) {
  try { const url = new URL(value); return url.protocol === 'https:' ? url.href : ''; }
  catch { return ''; }
}

function seatsChanged(result, reference) {
  let gained = 0;
  let lost = 0;
  for (const { code } of parties) {
    const change = result.parties[code] - (reference?.parties[code] || 0);
    gained += Math.max(change, 0);
    lost += Math.max(-change, 0);
  }
  return Math.max(gained, lost);
}

function districtContent(district, reference, { fmt, lang, name, shareLabel, seatLabel, deltaLabel }) {
  const total = Object.values(district.votes).reduce((sum, value) => sum + value, 0);
  const rows = [...parties].sort((a, b) => district.votes[b.code] - district.votes[a.code]);
  return `<h3>${e(name)}</h3><div class="e-map-seat-summary"><strong>${fmt.number(district.seats)}</strong><span>${e(seatLabel)}</span></div>
    <table class="e27-table e-map-table" aria-label="${e(name)}"><thead><tr><th scope="col">${e(shareLabel)}</th><th scope="col">${e(seatLabel)}</th><th scope="col">${e(deltaLabel)}</th></tr></thead>
    <tbody>${rows.map(party => `<tr><th scope="row"><span style="--e-map-party:${e(party.color)}" class="e-map-swatch"></span>${e(localized(party.name, lang))}<small>${fmt.percent(total > 0 ? district.votes[party.code] / total * 100 : 0)}</small></th>
      <td>${fmt.number(district.parties[party.code])}</td><td>${fmt.signed(district.parties[party.code] - (reference?.parties[party.code] || 0))}</td></tr>`).join('')}</tbody></table>`;
}

function seatDots(district, scale) {
  const votes = district?.parties;
  const colors = votes ? parties.flatMap(party => Array(votes[party.code]).fill(party.color)) : ['#517285'];
  const columns = Math.min(7, Math.ceil(Math.sqrt(colors.length)));
  const rows = Math.ceil(colors.length / columns);
  const step = 4.5 * scale;
  return colors.map((color, i) => {
    const x = (i % columns - (columns - 1) / 2) * step;
    const y = (Math.floor(i / columns) - (rows - 1) / 2) * step;
    return `<circle cx="${x}" cy="${y}" r="${1.55 * scale}" fill="${e(color)}"/>`;
  }).join('');
}

export function mountElectionDistrictMap(host, snapshot, { lang, fmt, districtName, onSelect, onPreset, latestPoll }) {
  const geometry = fromGeometry(snapshot);
  if (!geometry) return null;
  const languageIndex = lang === 'sv' ? 1 : lang === 'en' ? 2 : 0;
  const text = Object.fromEntries(Object.entries(words).map(([key, values]) => [key, values[languageIndex]]));
  const { title, help, districtLabel, dotLegend, winnerMode, changeMode, unchanged, shareLabel, seatLabel, deltaLabel, alandName, alandNote, sourceLabel, rulesLabel, presetLabel, historicalPreset, latestPreset } = text;
  const scale = Number(geometry.viewBox.split(' ')[3]) / 680;
  const source = safeSource(geometry.source?.datasetUrl || geometry.source?.url);
  const license = safeSource(geometry.source?.licenseUrl);
  host.hidden = false;
  host.innerHTML = `<section class="e-map" aria-labelledby="e-map-heading">
    <header class="e-map-header"><div><h2 id="e-map-heading">${e(title)}</h2><p>${e(help)}</p></div>
      <div class="e-map-controls"><div class="e-map-modes" role="group" aria-label="${e(presetLabel)}"><button type="button" data-e-map-preset="2023" aria-pressed="false">${e(historicalPreset)}</button>${latestPoll ? `<button type="button" data-e-map-preset="${e(latestPoll)}" aria-pressed="false">${e(latestPreset)}</button>` : ''}</div>
      <div class="e-map-modes" role="group" aria-label="${e(title)}"><button type="button" data-e-map-mode="winner" aria-pressed="true">${e(winnerMode)}</button><button type="button" data-e-map-mode="change" aria-pressed="false">${e(changeMode)}</button></div></div></header>
    <div class="e-map-layout"><div class="e-map-figure">
      <svg viewBox="${e(geometry.viewBox)}" role="group" aria-label="${e(title)}"><g>
      ${geometry.districts.map(({ code, path, label }) => `<g class="e-map-region" data-e-map-district="${code}" role="button" tabindex="0" aria-pressed="false"><title></title><path d="${e(path)}" fill-rule="evenodd" vector-effect="non-scaling-stroke"/><circle cx="${label[0]}" cy="${label[1]}" r="8" fill="transparent"/></g>`).join('')}
      </g><g aria-hidden="true" class="e-map-seat-dots">${geometry.districts.map(({ code, label }) => `<g transform="translate(${label.join(' ')})" data-e-map-dots="${code}"></g>`).join('')}</g></svg>
      <div class="e-map-key" data-e-map-key></div><p class="e-map-dot-note">${e(dotLegend)}</p></div>
      <div class="e-map-info"><label class="e27-select"><span>${e(districtLabel)}</span><select data-e-map-select></select></label><div data-e-map-info aria-live="polite"></div></div>
    </div><p class="e-map-sources">${source ? `<a href="${e(source)}">${e(sourceLabel)} · ${e(geometry.source.publisher)}</a>` : e(sourceLabel)} ${license ? `· <a href="${e(license)}">${e(geometry.source.license)}</a>` : ''} · <a href="https://www.finlex.fi/en/legislation/collection/2026/968">${e(rulesLabel)}</a></p>
  </section>`;
  const regions = [...host.querySelectorAll('[data-e-map-district]')];
  const dots = [...host.querySelectorAll('[data-e-map-dots]')];
  const modeButtons = [...host.querySelectorAll('[data-e-map-mode]')];
  const presetButtons = [...host.querySelectorAll('[data-e-map-preset]')];
  const select = host.querySelector('[data-e-map-select]');
  const legend = host.querySelector('[data-e-map-key]');
  const details = host.querySelector('[data-e-map-info]');
  let mode = 'winner';
  let current;

  function update(state) {
    current = state;
    const { result, comparison, selected, base } = state;
    presetButtons.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.eMapPreset === base)));
    const districts = new Map(result.districts.map(district => [district.code, district]));
    const references = new Map(comparison.districts.map(district => [district.code, district]));
    const names = new Map(result.districts.map(district => [district.code, districtName(district, lang)]));
    names.set(ALAND, alandName);
    if (!select.options.length) {
      select.innerHTML = [...names].map(([code, name]) => `<option value="${code}">${e(name)}</option>`).join('');
    }
    select.value = selected;

    const leaders = new Set();
    for (const region of regions) {
      const code = region.dataset.eMapDistrict;
      const district = districts.get(code);
      const winner = district && [...parties].sort((a, b) => district.votes[b.code] - district.votes[a.code])[0];
      const changed = district ? seatsChanged(district, references.get(code)) : 0;
      if (winner) leaders.add(winner.code);
      const fill = mode === 'winner' ? winner?.color : changed ? '#9a3948' : undefined;
      const tooltip = mode === 'winner' ? winner && localized(winner.name, lang) : changed ? `${changeMode} ${fmt.number(changed)}` : unchanged;
      const label = `${names.get(code)}${tooltip ? ` · ${tooltip}` : ''}`;
      region.style.setProperty('--e-map-fill', fill || '#788c94');
      region.setAttribute('aria-label', label);
      region.setAttribute('aria-pressed', String(code === selected));
      region.querySelector('title').textContent = label;
    }
    dots.forEach(group => { group.innerHTML = seatDots(districts.get(group.dataset.eMapDots), scale); });
    legend.innerHTML = mode === 'winner'
      ? parties.filter(party => leaders.has(party.code)).map(party => `<span><i class="e-map-swatch" style="--e-map-party:${e(party.color)}"></i>${e(localized(party.name, lang))}</span>`).join('')
      : `<span><i class="e-map-swatch" style="--e-map-party:#9a3948"></i>${e(changeMode)}</span><span><i class="e-map-swatch" style="--e-map-party:#788c94"></i>${e(unchanged)}</span>`;
    details.innerHTML = selected === ALAND ? `<h3>${e(alandName)}</h3><div class="e-map-seat-summary"><strong>1</strong><span>${e(seatLabel)}</span></div><p>${e(alandNote)}</p>`
      : districtContent(districts.get(selected), references.get(selected), { fmt, lang, name: names.get(selected), shareLabel, seatLabel, deltaLabel });
  }

  modeButtons.forEach(button => button.addEventListener('click', () => {
    mode = button.dataset.eMapMode;
    modeButtons.forEach(item => item.setAttribute('aria-pressed', String(item === button)));
    if (current) update(current);
  }));
  presetButtons.forEach(button => button.addEventListener('click', () => onPreset(button.dataset.eMapPreset)));
  regions.forEach(region => {
    const selectRegion = () => onSelect(region.dataset.eMapDistrict);
    region.addEventListener('click', selectRegion);
    region.addEventListener('keydown', event => {
      if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); selectRegion(); }
    });
  });
  select.addEventListener('change', () => onSelect(select.value));
  return { update };
}
