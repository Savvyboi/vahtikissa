import { escapeHTML as e } from './app-utils.js';
import { partyColor } from './civic-ui.js';
import { voteValue } from './participation-tools-data.js';

const pct = n => n == null ? '—' : Math.round(n * 100) + '%';
const vertical = new Set([2, 3, 5, 6]);

export function support(positions, selected, { stars, neutralAbsences }) {
  const sums = Array(10).fill(0), weights = Array(10).fill(0);
  for (const { id, topic } of selected) {
    const value = voteValue(positions[id], neutralAbsences);
    if (value === null) continue;
    const weight = stars[id] ? 2 : 1;
    for (const axis of [topic, vertical.has(topic) ? 9 : 8]) {
      sums[axis] += value * weight;
      weights[axis] += weight;
    }
  }
  const values = weights.map((weight, i) => weight ? sums[i] / weight : null);
  return { radar: values.slice(0, 8), x: values[8], y: values[9] };
}

function average(rows, axis) {
  const values = rows.map(row => row[axis]).filter(n => n !== null);
  return values.length ? values.reduce((a, b) => a + b) / values.length : null;
}

// A discrete lattice separates identical records. Place the star and centroids first,
// then move only colliding MPs to the nearest free cell, retaining exact values in labels.
export function separatePoints(points) {
  const used = new Set();
  return points.map(({ x, y }, index) => {
    const col = Math.round(32 * (x ?? .5)), row = Math.round(26 * (1 - (y ?? .5)));
    for (let radius = 0; radius <= 40; radius++) {
      for (let a = -radius; a <= radius; a++) {
        const b = radius - Math.abs(a);
        for (const dy of [b, -b]) {
          const i = col + a, j = row + dy;
          if (i < -5 || i > 37 || j < -5 || j > 31) continue;
          const key = i + ',' + j;
          if (used.has(key)) continue;
          used.add(key);
          if (index === 0) {
            for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
              used.add((i + dx) + ',' + (j + dy));
            }
          }
          return [i * 12 + 72, j * 12 + 72];
        }
      }
    }
    throw new RangeError('Too many points for the comparison map');
  });
}

export function mapChart(self, people, groups, t) {
  const centroids = groups.flatMap(group => {
    const rows = people.filter(row => row.party === group.id);
    return rows.length ? [{ ...group, x: average(rows, 'x'), y: average(rows, 'y') }] : [];
  });
  const points = [self, ...centroids, ...people];
  const cells = separatePoints(points);
  return `<section class="vm-chart"><h3>${e(t('map'))}</h3>
    <p>${e(t('mapHelp'))}</p>
    <svg viewBox="-55 -30 590 520" class="vm-map" role="group" aria-label="${e(t('map'))}">
      <rect x="72" y="72" width="384" height="312" rx="3" fill="var(--paper)" stroke="var(--line)"/>
      <path d="M264 72V384M72 228H456" stroke="var(--muted)" stroke-dasharray="4 5"/>
      <g fill="currentColor" text-anchor="middle" font-size="16">
        <text x="264" y="479">${e(t('xAxis'))} →</text><text x="264" y="-8">↑ ${e(t('yAxis'))}</text>
        <text x="72" y="479">0%</text><text x="456" y="479">100%</text>
        <text x="-28" y="77">100%</text><text x="-28" y="389">0%</text>
      </g>
      ${points.map((point, index) => {
        const [x, y] = cells[index];
        const description = e(`${point.name} · ${t('xAxis')} ${pct(point.x)} · ${t('yAxis')} ${pct(point.y)}`);
        return index === 0
          ? `<text class="vm-star" x="${x}" y="${y + 10}" text-anchor="middle" font-size="32" fill="#ffca45" stroke="#291c06" stroke-width="1.5"><title>${description}</title>★</text>`
          : `<g transform="translate(${x} ${y})" aria-label="${description}" role="button" tabindex="-1"
              data-compare="${e(point.key)}" fill="${e(partyColor(point.party || point.id))}" stroke="#162335" stroke-width="1">
              <title>${description}</title>${point.party ? '<circle r="5.1"/>' : '<path d="M0 -9L9 0L0 9L-9 0Z" stroke-width="2.5"/>'}
            </g>`;
      }).reverse().join('')}
    </svg>
    <div class="vm-legend">${centroids.map(group => `<button data-compare="${e(group.key)}">${group.badge}</button>`).join('')}</div>
  </section>`;
}

function polar(i, radius) {
  const theta = i * Math.PI / 4;
  return [Math.round(250 + Math.sin(theta) * radius), Math.round(207 - Math.cos(theta) * radius)];
}
const ring = radius => Array.from({ length: 8 }, (_, i) => polar(i, radius)).join(' ');

export function radarChart(self, row, topics, t) {
  const trace = (values, color, dashed) => {
    const points = values.map((value, i) => value === null ? null : polar(i, 120 * value));
    // Draw only the wedges with observations at both endpoints. Never imply support on a skipped axis.
    const wedges = points.map((a, i) => {
      const b = points[(i + 1) % points.length];
      return a && b ? `<path d="M250 207L${a}L${b}Z" fill-opacity=".17"/>
        <path d="M${a}L${b}" stroke="${color}" stroke-width="3" ${dashed ? 'stroke-dasharray="6 4"' : ''}/>` : '';
    });
    return `<g fill="${color}">${wedges.join('')}${points.flatMap((p, i) => p ?
      [`<circle cx="${p[0]}" cy="${p[1]}" r="${dashed ? 4 : 7}" stroke="white"><title>${e(topics[i])} ${pct(values[i])}</title></circle>`] : []).join('')}</g>`;
  };
  return `<p class="vm-radar-key"><b>${e(t('self'))}</b> <b>${e(row.name)}</b></p>
    <svg class="vm-radar" viewBox="0 0 500 414" role="img" aria-label="${e(t('spider'))}">
      <g stroke="var(--line)" fill="none">${[30, 60, 90, 120].map(r => `<polygon points="${ring(r)}"/>`).join('')}
        ${topics.map((_, i) => `<path d="M250 207L${polar(i, 120)}"/>`).join('')}</g>
      ${trace(self.radar, 'var(--vm-self)', false)}${trace(row.radar, 'var(--vm-peer)', true)}
      ${topics.map((topic, i) => {
        const [x, y] = polar(i, i === 6 || i === 2 ? 186 : 176);
        const lines = i === 6 && topic.length > 12 ? [topic.slice(0, topic.lastIndexOf(' ')), topic.slice(topic.lastIndexOf(' ') + 1)] : [topic];
        return `<g text-anchor="middle" fill="currentColor" font-size="16">
          ${lines.map((line, j) => `<text x="${x}" y="${y - 4 - 18 * (lines.length - 1 - j)}" font-weight="700">${e(line)}</text>`).join('')}
          <text x="${x}" y="${y + 16}">${pct(self.radar[i])} / ${pct(row.radar[i])}</text></g>`;
      }).join('')}
    </svg>
    <p>${e(t('radarHelp'))}</p>
    <span class="sr-status">${topics.map((topic, i) => e(topic) + ' ' + pct(self.radar[i]) + ' / ' + pct(row.radar[i])).join(', ')}</span>`;
}
