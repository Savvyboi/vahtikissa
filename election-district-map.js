import { escapeHTML as e, localized } from './app-utils.js';
import { MODEL_PARTIES } from './election-simulator.js';

const ALAND = '050000';
const parties = MODEL_PARTIES.filter(party => party.code !== 'other');
// Give the coastal callouts room outside their boundaries, especially Helsinki and Uusimaa.
const markers = {
  '010000': [245, 622, true], '020000': [145, 684, true], '030000': [66, 576, true],
  '040000': [53, 508, true], '050000': [2, 624, true], '060000': [204, 550],
  '070000': [131, 530], '080000': [306, 535, true], '090000': [301, 438],
  '100000': [119, 439], '110000': [201, 467]
};
const words = {
  title: ["Vaalipiirit kartalla","Valkretsar på kartan","Constituency map"],
  dotLegend: ['Piste merkitsee paikkaa. Numero kertoo vaalipiirin paikkamäärän.', 'En punkt motsvarar ett mandat. Siffran anger valkretsens mandat.', 'Each dot is a seat. The number gives the district total.'],
  winnerMode: ["Suurin puolue","Största parti","Largest party"],
  changeMode: ["Paikkamuutokset","Mandatförändringar","Seat changes"],
  unchanged: ["Paikkajako sama","Oförändrad mandatfördelning","Unchanged seat allocation"],
  seatCount: ['paikkaa', 'mandat', 'seats'],
  alandName: ["Ahvenanmaa","Åland","Åland"],
  sourceLabel: ["Vaalipiirien rajat","Valkretsgränser","Constituency boundaries"],
  rulesLabel: ["Vuoden 2027 paikkajako","Mandatfördelningen 2027","2027 seat distribution"]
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
  const step = 10 * scale;
  const cardHeight = (rows * 10 + 25) * scale;
  const top = -cardHeight / 2;
  const dots = colors.map((color, i) => {
    const x = (i % columns - (columns - 1) / 2) * step;
    const y = top + 25 * scale + (Math.floor(i / columns) + .5) * step;
    return `<circle cx="${x}" cy="${y}" r="${4.15 * scale}" fill="${e(color)}"/>`;
  }).join('');
  const labelY = top + 13.5 * scale;
  const width = Math.max(43, columns * 10 + 8) * scale;
  return `<rect class="e-map-marker-back" x="${-width / 2}" y="${top}" width="${width}" height="${cardHeight}" rx="${7 * scale}"/>
    <text class="e-map-marker-total" text-anchor="middle" dominant-baseline="central" y="${labelY}" font-size="${21 * scale}">${colors.length}</text>${dots}`;
}

export function mountElectionDistrictMap(host, snapshot, { lang, fmt, districtName, onSelect, controlsHost }) {
  const geometry = fromGeometry(snapshot);
  if (!geometry) return null;
  const languageIndex = lang === 'sv' ? 1 : lang === 'en' ? 2 : 0;
  const text = Object.fromEntries(Object.entries(words).map(([key, values]) => [key, values[languageIndex]]));
  const { title, dotLegend, winnerMode, changeMode, unchanged, seatCount, alandName, sourceLabel, rulesLabel } = text;
  const [, , width, height] = geometry.viewBox.split(' ').map(Number);
  const scale = height / 657;
  const cardPositions = geometry.districts.map(({ code, label: [x, y] }) => {
    const [cardX, cardY, callout] = markers[code] || [x / scale, y / scale, false];
    return { code, x, y, cardX: cardX * scale, cardY: cardY * scale, callout };
  });
  const viewBox = [-24 * scale, 0, width + 26 * scale, height + 75 * scale].join(' ');
  const source = safeSource(geometry.source?.datasetUrl || geometry.source?.url);
  const license = safeSource(geometry.source?.licenseUrl);
  controlsHost.innerHTML = `<div class="e-map-header">
    <div class="e-map-modes" role="group" aria-label="${e(title)}"><button type="button" data-e-map-mode="winner" aria-pressed="true">${e(winnerMode)}</button><button type="button" data-e-map-mode="change" aria-pressed="false">${e(changeMode)}</button></div>
  </div>`;
  host.innerHTML = `<section class="e-map" aria-labelledby="e-map-heading">
    <h2 id="e-map-heading" class="sr-only">${e(title)}</h2>
    <div class="e-map-figure">
      <svg viewBox="${e(viewBox)}" role="group" aria-label="${e(title)}"><g>
      ${geometry.districts.map(({ code, path }) => `<g class="e-map-region" data-e-map-district="${code}" role="button" tabindex="0" aria-pressed="false"><title></title><path d="${e(path)}" fill-rule="evenodd" vector-effect="non-scaling-stroke"/></g>`).join('')}
      </g><g aria-hidden="true" class="e-map-callouts">${cardPositions.filter(marker => marker.callout).map(({ x, y, cardX, cardY }) =>
    `<path class="e-map-marker-leader" d="M${x} ${y}L${cardX} ${cardY}" vector-effect="non-scaling-stroke"/><circle cx="${x}" cy="${y}" r="${3 * scale}"/>`
  ).join('')}</g><g aria-hidden="true" class="e-map-seat-dots">${cardPositions.map(({ code, cardX, cardY }) =>
    `<g transform="translate(${cardX} ${cardY})" data-e-map-dots="${code}"></g>`
  ).join('')}</g></svg>
      <div class="e-map-key" data-e-map-key></div><p class="e-map-dot-note">${e(dotLegend)}</p></div>
    <p class="e-map-sources">${source ? `<a href="${e(source)}">${e(sourceLabel)} · ${e(geometry.source.publisher)}</a>` : e(sourceLabel)} ${license ? `· <a href="${e(license)}">${e(geometry.source.license)}</a>` : ''} · <a href="https://www.finlex.fi/en/legislation/collection/2026/968">${e(rulesLabel)}</a></p>
  </section>`;
  const regions = [...host.querySelectorAll('[data-e-map-district]')];
  const dots = [...host.querySelectorAll('[data-e-map-dots]')];
  const modeButtons = [...controlsHost.querySelectorAll('[data-e-map-mode]')];
  const legend = host.querySelector('[data-e-map-key]');
  let mode = 'winner';
  let current;

  function update(state) {
    current = state;
    const { result, comparison, selected } = state;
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
