import { escapeHTML as e, localized } from './app-utils.js';
import { MODEL_PARTIES } from './election-simulator.js?v=2';

const ALAND = '050000';
const namedParties = MODEL_PARTIES.filter(party => party.code !== 'other');
// Spread the larger cards into the sea and eastern margin where the boundaries are narrow.
const markers = {
  '010000': [343, 647, true], '020000': [196, 700, true], '030000': [90, 629, true],
  '040000': [34, 502, true], '050000': [10, 666, true], '060000': [205, 547],
  '070000': [117, 528], '080000': [352, 533, true], '090000': [342, 425, true],
  '100000': [108, 427], '110000': [201, 448], '120000': [258, 326]
};
const words = {
  title: ["Vaalipiirit kartalla","Valkretsar på kartan","Constituency map"],
  dotLegend: ['Piste merkitsee paikkaa. Numero kertoo vaalipiirin paikkamäärän.', 'En punkt motsvarar ett mandat. Siffran anger valkretsens mandat.', 'Each dot is a seat. The number gives the district total.'],
  winnerMode: ["Suurin nimetty puolue","Största namngivna parti","Largest named party"],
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

function seatMarker(district, scale) {
  const votes = district?.parties;
  const colors = votes ? MODEL_PARTIES.flatMap(party => Array(votes[party.code]).fill(party.color)) : ['#517285'];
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

export function mountElectionDistrictMap(host, snapshot, { lang, fmt, districtName, onSelect }) {
  const geometry = fromGeometry(snapshot);
  if (!geometry) return null;
  const languageIndex = lang === 'sv' ? 1 : lang === 'en' ? 2 : 0;
  const text = Object.fromEntries(Object.entries(words).map(([key, values]) => [key, values[languageIndex]]));
  const { title, dotLegend, winnerMode, seatCount, alandName, sourceLabel, rulesLabel } = text;
  const [, , width, height] = geometry.viewBox.split(' ').map(Number);
  const scale = height / 657;
  const cardPositions = geometry.districts.map(({ code, label: [x, y] }) => {
    const [cardX, cardY, callout] = markers[code] || [x / scale, y / scale, false];
    return { code, x, y, cardX: cardX * scale, cardY: cardY * scale, callout };
  });
  const viewBox = [-24 * scale, 0, width + 36 * scale, height + 116 * scale].join(' ');
  const source = safeSource(geometry.source?.datasetUrl || geometry.source?.url);
  const license = safeSource(geometry.source?.licenseUrl);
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
  const legend = host.querySelector('[data-e-map-key]');

  function update({ result, selected }) {
    const districts = new Map(result.districts.map(district => [district.code, district]));
    const names = new Map(result.districts.map(district => [district.code, districtName(district, lang)]));
    names.set(ALAND, alandName);
    const leaders = new Set();
    for (const region of regions) {
      const code = region.dataset.eMapDistrict;
      const district = districts.get(code);
      const winner = district && namedParties.filter(party => district.votes[party.code] > 0)
        .sort((a, b) => district.votes[b.code] - district.votes[a.code])[0];
      if (winner) leaders.add(winner.code);
      const tooltip = winner && localized(winner.name, lang);
      const label = `${names.get(code)} · ${fmt.number(district?.seats ?? 1)} ${seatCount}${tooltip ? ` · ${tooltip}` : ''}`;
      region.style.setProperty('--e-map-fill', winner?.color || '#788c94');
      region.setAttribute('aria-label', label);
      region.setAttribute('aria-pressed', String(code === selected));
      region.querySelector('title').textContent = label;
    }
    dots.forEach(group => {
      const code = group.dataset.eMapDots;
      const district = districts.get(code);
      const label = `${names.get(code)} · ${fmt.number(district?.seats ?? 1)} ${seatCount}`;
      group.innerHTML = `<title>${e(label)}</title>${seatMarker(district, 1.5 * scale)}`;
      group.classList.toggle('e-map-marker-selected', code === selected);
    });
    legend.innerHTML = `<strong>${e(winnerMode)}</strong>` + namedParties.filter(party => leaders.has(party.code)).map(party =>
      `<span><i class="e-map-swatch" style="--e-map-party:${e(party.color)}"></i>${e(localized(party.name, lang))}</span>`
    ).join('');
  }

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
