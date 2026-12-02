import { escapeHTML as e, localized } from './app-utils.js';
import { MODEL_PARTIES } from './election-simulator.js';

const ALAND = '050000';
const parties = MODEL_PARTIES.filter(party => party.code !== 'other');
const markerOffsets = { '010000': [28, 12], '020000': [-3, 11], '030000': [-5, 0], '060000': [5, 0] };
const words = {
  title: ["Vaalipiirit kartalla","Valkretsar på kartan","Constituency map"],
  dotLegend: ['Piste merkitsee paikkaa. Numero kertoo vaalipiirin paikkamäärän.', 'En punkt motsvarar ett mandat. Siffran anger valkretsens mandat.', 'Each dot is a seat. The number gives the district total.'],
  winnerMode: ["Suurin puolue","Största parti","Largest party"],
  changeMode: ["Paikkamuutokset","Mandatförändringar","Seat changes"],
  unchanged: ["Paikkajako sama","Oförändrad mandatfördelning","Unchanged seat allocation"],
  seatCount: ['paikkaa', 'mandat', 'seats'],
  alandName: ["Ahvenanmaa","Åland","Åland"],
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

function seatMarker(district, scale) {
  const votes = district?.parties;
  const colors = votes ? parties.flatMap(party => Array(votes[party.code]).fill(party.color)) : ['#517285'];
  const columns = Math.min(7, Math.ceil(Math.sqrt(colors.length)));
  const rows = Math.ceil(colors.length / columns);
  const step = 7.4 * scale;
  const height = (rows - 1) * step / 2;
  const dots = colors.map((color, i) => {
    const x = (i % columns - (columns - 1) / 2) * step;
    const y = Math.floor(i / columns) * step - height;
    return `<circle cx="${x}" cy="${y}" r="${3.05 * scale}" fill="${e(color)}"/>`;
  }).join('');
  const labelY = -height - 16 * scale;
  const width = Math.max(34 * scale, columns * step + 3 * scale);
  return `<rect class="e-map-marker-back" x="${-width / 2}" y="${labelY - 12 * scale}" width="${width}" height="${height - labelY + 18 * scale}" rx="${6 * scale}"/>
    <text class="e-map-marker-total" text-anchor="middle" dominant-baseline="central" y="${labelY}" font-size="${16 * scale}">${colors.length}</text>${dots}`;
}

export function mountElectionDistrictMap(host, snapshot, { lang, fmt, districtName, onSelect, onPreset, latestPoll, controlsHost }) {
  const geometry = fromGeometry(snapshot);
  if (!geometry) return null;
  const languageIndex = lang === 'sv' ? 1 : lang === 'en' ? 2 : 0;
  const text = Object.fromEntries(Object.entries(words).map(([key, values]) => [key, values[languageIndex]]));
  const { title, dotLegend, winnerMode, changeMode, unchanged, seatCount, alandName, sourceLabel, rulesLabel, presetLabel, historicalPreset, latestPreset } = text;
  const scale = Number(geometry.viewBox.split(' ')[3]) / 680;
  const source = safeSource(geometry.source?.datasetUrl || geometry.source?.url);
  const license = safeSource(geometry.source?.licenseUrl);
  host.hidden = false;
  controlsHost.innerHTML = `<div class="e-map-header">
    <div class="e-map-modes e-map-presets" role="group" aria-label="${e(presetLabel)}"><button type="button" data-e-map-preset="2023" aria-pressed="false">${e(historicalPreset)}</button>${latestPoll ? `<button type="button" data-e-map-preset="${e(latestPoll)}" aria-pressed="false">${e(latestPreset)}</button>` : ''}</div>
    <div class="e-map-modes" role="group" aria-label="${e(title)}"><button type="button" data-e-map-mode="winner" aria-pressed="true">${e(winnerMode)}</button><button type="button" data-e-map-mode="change" aria-pressed="false">${e(changeMode)}</button></div>
  </div>`;
  host.innerHTML = `<section class="e-map" aria-labelledby="e-map-heading">
    <h2 id="e-map-heading" class="sr-only">${e(title)}</h2>
    <div class="e-map-figure">
      <svg viewBox="${e(geometry.viewBox)}" role="group" aria-label="${e(title)}"><g>
      ${geometry.districts.map(({ code, path }) => `<g class="e-map-region" data-e-map-district="${code}" role="button" tabindex="0" aria-pressed="false"><title></title><path d="${e(path)}" fill-rule="evenodd" vector-effect="non-scaling-stroke"/></g>`).join('')}
      </g><g aria-hidden="true" class="e-map-seat-dots">${geometry.districts.map(({ code, label: [x, y] }) => {
    const [dx, dy] = markerOffsets[code] || [0, 0];
    return `${dx ? `<path class="e-map-marker-leader" d="M${x} ${y}l${dx} ${dy}"/>` : ''}<g transform="translate(${x + dx} ${y + dy})" data-e-map-dots="${code}"></g>`;
  }).join('')}</g></svg>
      <div class="e-map-key" data-e-map-key></div><p class="e-map-dot-note">${e(dotLegend)}</p></div>
    <p class="e-map-sources">${source ? `<a href="${e(source)}">${e(sourceLabel)} · ${e(geometry.source.publisher)}</a>` : e(sourceLabel)} ${license ? `· <a href="${e(license)}">${e(geometry.source.license)}</a>` : ''} · <a href="https://www.finlex.fi/en/legislation/collection/2026/968">${e(rulesLabel)}</a></p>
  </section>`;
  const regions = [...host.querySelectorAll('[data-e-map-district]')];
  const dots = [...host.querySelectorAll('[data-e-map-dots]')];
  const modeButtons = [...controlsHost.querySelectorAll('[data-e-map-mode]')];
  const presetButtons = [...controlsHost.querySelectorAll('[data-e-map-preset]')];
  const legend = host.querySelector('[data-e-map-key]');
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
    const leaders = new Set();
    for (const region of regions) {
      const code = region.dataset.eMapDistrict;
      const district = districts.get(code);
      const winner = district && [...parties].sort((a, b) => district.votes[b.code] - district.votes[a.code])[0];
      const changed = district ? seatsChanged(district, references.get(code)) : 0;
      if (winner) leaders.add(winner.code);
      const fill = mode === 'winner' ? winner?.color : changed ? '#9a3948' : undefined;
      const tooltip = mode === 'winner' ? winner && localized(winner.name, lang) : changed ? `${changeMode} ${fmt.number(changed)}` : unchanged;
      const label = `${names.get(code)} · ${fmt.number(district?.seats ?? 1)} ${seatCount}${tooltip ? ` · ${tooltip}` : ''}`;
      region.style.setProperty('--e-map-fill', fill || '#788c94');
      region.setAttribute('aria-label', label);
      region.setAttribute('aria-pressed', String(code === selected));
      region.querySelector('title').textContent = label;
    }
    dots.forEach(group => {
      const code = group.dataset.eMapDots;
      const district = districts.get(code);
      const label = `${names.get(code)} · ${fmt.number(district?.seats ?? 1)} ${seatCount}`;
      group.innerHTML = `<title>${e(label)}</title>${seatMarker(district, scale)}`;
      group.classList.toggle('e-map-marker-selected', code === selected);
    });
    legend.innerHTML = mode === 'winner'
      ? parties.filter(party => leaders.has(party.code)).map(party => `<span><i class="e-map-swatch" style="--e-map-party:${e(party.color)}"></i>${e(localized(party.name, lang))}</span>`).join('')
      : `<span><i class="e-map-swatch" style="--e-map-party:#9a3948"></i>${e(changeMode)}</span><span><i class="e-map-swatch" style="--e-map-party:#788c94"></i>${e(unchanged)}</span>`;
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
  dots.forEach(group => group.addEventListener('click', () => onSelect(group.dataset.eMapDots)));
  return { update };
}
