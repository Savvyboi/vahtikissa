import { foldControls, foldFilterToolbars } from './filter-panels.js';
import { escapeHTML as e } from './app-utils.js';

const copy = {
  en: { tools:'Filter and sort',search:'Search this list',sort:'Sort by',direction:'Order',asc:'Ascending (A–Z / lowest first)',desc:'Descending (Z–A / highest first)',include:'Include',exclude:'Exclude',help:'An empty inclusion shows everything. Choices within one group use OR; different groups use AND. Exclusions take priority.',from:'From',to:'To',min:'At least',max:'At most',clear:'Clear advanced filters',options:'Find an option',active:'active filters',results:'results' },
  fi: { tools: 'Rajaa ja järjestä', search: 'Hae tästä listasta', sort: 'Järjestä', direction: 'Suunta', asc: 'Nouseva (A–Ö / pienin ensin)', desc: 'Laskeva (Ö–A / suurin ensin)', include: 'Sisällytä', exclude: 'Sulje pois', help: 'Tyhjä sisällytys näyttää kaikki. Saman ryhmän valinnat yhdistetään TAI-ehdolla, eri ryhmät JA-ehdolla. Poissulkeminen on ensisijainen.', from: 'Alkaen', to: 'Asti', min: 'Vähintään', max: 'Enintään', clear: 'Tyhjennä lisärajaukset', options: 'Hae vaihtoehtoa', active: 'aktiivista rajausta', results: 'tulosta' },
  sv: { tools: 'Avgränsa och sortera', search: 'Sök i denna lista', sort: 'Sortera', direction: 'Riktning', asc: 'Stigande (A–Ö / minsta först)', desc: 'Fallande (Ö–A / största först)', include: 'Inkludera', exclude: 'Uteslut', help: 'Tom inkludering visar alla. Val inom en grupp kombineras med ELLER, olika grupper med OCH. Uteslutning har företräde.', from: 'Från', to: 'Till', min: 'Minst', max: 'Högst', clear: 'Rensa extra avgränsningar', options: 'Sök alternativ', active: 'aktiva avgränsningar', results: 'resultat' }
};

import { collectionState } from './collection-state.js';
export { collectionState };

function values(value) {
  return (Array.isArray(value) ? value : [value]).filter(value => value != null).map(String);
}

export function matchesSelection(value, selection = {}) {
  const keys = values(value);
  const include = values(selection.include || []), exclude = values(selection.exclude || []);
  return !exclude.some(key => keys.includes(key)) && (!include.length || include.some(key => keys.includes(key)));
}

export function applyCollection(items, state, config = {}, lang = 'fi') {
  const query = state.query.trim().toLocaleLowerCase(lang);
  const sort = config.sorts?.find(item => item.key === state.sort) || config.sorts?.[0];
  const filtered = items.filter(item => {
    if (query && !values(config.search?.(item)).some(value => value.toLocaleLowerCase(lang).includes(query))) return false;
    if ((config.facets || []).some(facet => !matchesSelection(facet.value(item), state.facets[facet.key]))) return false;
    const date = String(config.date?.(item) || '').slice(0, 10);
    if (config.date && ((state.from && date < state.from) || (state.to && (!date || date > state.to)))) return false;
    const amount = config.number?.value(item);
    if (config.number && ((state.min !== '' && (amount == null || !Number.isFinite(Number(amount)) || Number(amount) < Number(state.min))) || (state.max !== '' && (amount == null || !Number.isFinite(Number(amount)) || Number(amount) > Number(state.max))))) return false;
    return true;
  });
  if (!sort) return filtered;
  const collator = new Intl.Collator(lang, { numeric: true, sensitivity: 'base' });
  return filtered.sort((a, b) => {
    const av = sort.value(a), bv = sort.value(b);
    // Missing values remain last in either direction; sort is stable for equal values.
    if (av == null || av === '') return bv == null || bv === '' ? 0 : 1;
    if (bv == null || bv === '') return -1;
    const comparison = typeof av === 'number' && typeof bv === 'number' ? av - bv : collator.compare(String(av), String(bv));
    return comparison * (state.direction === 'desc' ? -1 : 1);
  });
}

export function facetOptions(items, value, label = value => value, lang = 'fi') {
  return [...new Set(items.flatMap(item => values(value(item))))].filter(Boolean)
    .map(key => ({ key, label: label(key) }))
    .sort((a, b) => String(a.label).localeCompare(String(b.label), lang, { numeric: true }));
}

export function numberBounds(items, value) {
  let max = 0;
  for (const item of items) {
    const number = Number(value(item));
    if (Number.isFinite(number)) max = Math.max(max, number);
  }
  return { min: 0, ...(max > 0 && { max }) };
}

export function activeFilterCount(state) {
  return Object.values(state.facets).reduce((count, facet) => count + (facet.include?.length || 0) + (facet.exclude?.length || 0), 0)
    + ['query', 'from', 'to', 'min', 'max'].filter(key => state[key] !== '').length;
}

// Keep controls mounted while result lists change, so keyboard focus is retained.
export function mountCollectionTools(parent, key, state, config, lang, onChange) {
  const c = copy[lang] || copy.fi;
  const panel = document.createElement('section');
  panel.className = 'collection-tools';
  panel.dataset.collection = key;
  panel.setAttribute('aria-label', `${config.label || ''}: ${c.tools}`);
  const control = (label, content) => `<label class="filter-control"><span>${e(label)}</span>${content}</label>`;
  const advanced = lang === 'en' ? 'Include, exclude and refine' : lang === 'sv' ? 'Inkludera, uteslut och avgränsa' : 'Sisällytä, sulje pois ja rajaa';
  // Embedded controls use the host's disclosure instead of repeating it.
  const disclosure = `<details class="collection-advanced" data-advanced ${state.open.__advanced ? 'open' : ''}><summary>${advanced}</summary>`;
  const number = config.number;
  const bounds = number ? `min="${number.min ?? 0}" ${number.max == null ? '' : `max="${number.max}"`} step="${number.step ?? 1}"` : '';
  const numericControl = key => control(`${number.label}: ${c[key]}`,
    `<input type="number" ${bounds} data-tool="${key}" value="${e(state[key])}">`);
  panel.innerHTML = `${!config.embedded && config.advancedOrder ? disclosure : ''}<div class="collection-order">
    ${config.search ? control(c.search, `<input type="search" data-tool="query" value="${e(state.query)}">`) : ''}
    ${control(c.sort, `<select data-tool="sort">${config.sorts.map(sort => `<option value="${e(sort.key)}" ${state.sort === sort.key ? 'selected' : ''}>${e(sort.label)}</option>`).join('')}</select>`)}
    ${control(c.direction, `<select data-tool="direction"><option value="asc" ${state.direction === 'asc' ? 'selected' : ''}>${c.asc}</option><option value="desc" ${state.direction === 'desc' ? 'selected' : ''}>${c.desc}</option></select>`)}
  </div>${config.embedded || config.advancedOrder ? '' : disclosure}<div class="collection-order">
    ${config.date ? control(`${config.dateLabel ? config.dateLabel + ': ' : ''}${c.from}`, `<input type="date" data-tool="from" value="${e(state.from)}">`) + control(`${config.dateLabel ? config.dateLabel + ': ' : ''}${c.to}`, `<input type="date" data-tool="to" value="${e(state.to)}">`) : ''}
    ${number ? (number.externalMin ? '' : numericControl('min')) + numericControl('max') : ''}
  </div>
  ${(config.facets || []).length ? `<p class="filter-help" id="${key}-help">${c.help}</p><div class="collection-facets">${config.facets.map(facet => {
    const selection = state.facets[facet.key] || {};
    return `<details data-facet="${e(facet.key)}" ${state.open[facet.key] ? 'open' : ''}><summary>${e(facet.label)} <span data-facet-count>${(selection.include?.length || 0) + (selection.exclude?.length || 0)}</span></summary>
      <label class="facet-search"><span>${c.options}: ${e(facet.label)}</span><input type="search" data-option-search></label>
      <div class="facet-list" role="group" aria-label="${e(facet.label)}" aria-describedby="${key}-help">${facet.options.map(option => `<div class="facet-option" data-option-label="${e(String(option.label).toLocaleLowerCase(lang))}"><strong>${e(option.label)}</strong>${['include', 'exclude'].map(mode => `<label><input type="checkbox" data-selection="${mode}" value="${e(option.key)}" ${(selection[mode] || []).includes(String(option.key)) ? 'checked' : ''}><span>${c[mode]}<span class="sr-only">: ${e(option.label)} (${e(facet.label)})</span></span></label>`).join('')}</div>`).join('')}</div></details>`;
  }).join('')}</div>` : ''}
  ${config.embedded ? '' : '</details>'}<div class="collection-actions"><p data-active-count role="status" aria-live="polite"></p><button type="button" data-tool-clear>${c.clear}</button></div>`;
  parent.append(panel);
  const externalPanel = panel.closest('[data-filter-panel]');
  const clear = panel.querySelector('[data-tool-clear]');
  const status = panel.querySelector('[data-active-count]');
  if (externalPanel || config.clearAll || !config.visible && !parent.closest('[data-budget-refine]')) {
    status.hidden = true;
    clear.textContent = lang === 'en' ? 'Clear filters' : lang === 'sv' ? 'Rensa filter' : 'Tyhjennä rajaukset';
  }
  if (config.clearAll) panel.querySelector('.collection-actions').hidden = true;
  const advancedDetails = panel.querySelector('[data-advanced]');
  advancedDetails?.addEventListener('toggle', () => { state.open.__advanced = advancedDetails.open; });
  const updateCount = () => {
    const count = activeFilterCount(state);
    status.textContent = `${count} ${lang === 'fi' && count === 1 ? 'aktiivinen rajaus' : c.active}`;
    panel.querySelectorAll('[data-facet]').forEach(details => {
      const facet = state.facets[details.dataset.facet] || {};
      details.querySelector('[data-facet-count]').textContent = (facet.include?.length || 0) + (facet.exclude?.length || 0);
    });
  };
  panel.querySelectorAll('[data-tool]').forEach(input => {
    const change = () => { state[input.dataset.tool] = input.value; updateCount(); onChange(); };
    input.name ||= `${key}-${input.dataset.tool}`;
    input.addEventListener(input.tagName === 'INPUT' && input.type === 'search' ? 'input' : 'change', change);
  });
  panel.querySelectorAll('[data-facet]').forEach(details => {
    const facet = details.dataset.facet;
    details.addEventListener('toggle', () => { state.open[facet] = details.open; });
    details.querySelector('[data-option-search]').name = `${key}-${facet}-search`;
    details.querySelector('[data-option-search]').oninput = event => {
      const query = event.target.value.trim().toLocaleLowerCase(lang);
      details.querySelectorAll('[data-option-label]').forEach(row => { row.hidden = !row.dataset.optionLabel.includes(query); });
    };
    details.querySelectorAll('[data-selection]').forEach(checkbox => {
      checkbox.name = `${key}-${facet}-${checkbox.dataset.selection}`;
      checkbox.onchange = () => {
        const selection = state.facets[facet] ||= { include: [], exclude: [] };
        const mode = checkbox.dataset.selection, other = mode === 'include' ? 'exclude' : 'include';
        selection[mode] = checkbox.checked
          ? [...new Set([...(selection[mode] || []), checkbox.value])]
          : (selection[mode] || []).filter(value => value !== checkbox.value);
        if (checkbox.checked) {
          selection[other] = (selection[other] || []).filter(value => value !== checkbox.value);
          checkbox.closest('.facet-option').querySelector(`[data-selection="${other}"]`).checked = false;
        }
        updateCount();
        onChange();
      };
    });
  });
  clear.onclick = () => {
    const sort = state.sort, direction = state.direction, open = state.open;
    Object.assign(state, collectionState(sort, direction), { open });
    panel.querySelectorAll('[data-selection]').forEach(checkbox => { checkbox.checked = false; });
    panel.querySelectorAll('[data-option-search]').forEach(input => { input.value = ''; input.dispatchEvent(new Event('input')); });
    panel.querySelectorAll('[data-tool]').forEach(input => { input.value = state[input.dataset.tool]; });
    config.reset?.();
    updateCount();
    onChange();
  };
  updateCount();
  if (!config.visible && !parent.closest('[data-budget-refine]')) foldControls(panel, lang, { key: `collection-${key}`, sort: true, state });
  if (externalPanel) externalPanel.dispatchEvent(new Event('change'));
  return panel;
}

export function collapseQuickFilters(root, lang) {
  foldFilterToolbars(root, lang);
}

// Civic views rebuild their markup. Preserve the focused control and its caret.
export function preserveFocus(root, render) {
  const active = document.activeElement;
  const controls = [...root.querySelectorAll('input, select, button, summary, a')];
  const index = controls.indexOf(active);
  const id = active?.id;
  const signature = active ? [...active.attributes].filter(attribute => attribute.name.startsWith('data-')).map(attribute => [attribute.name, attribute.value]) : [];
  const value = active?.value, position = active?.selectionStart;
  const collection = active?.closest('[data-collection]')?.dataset.collection;
  const panelOpen = new Map([...root.querySelectorAll('details[data-filter-panel],details[data-facet],details[data-advanced],details[data-influence-extra],details.category-exclusions')].map(panel => [
    panel.dataset.filterPanel || panel.dataset.facet || panel.className, panel.open
  ]));
  render();
  root.querySelectorAll('details[data-filter-panel],details[data-facet],details[data-advanced],details[data-influence-extra],details.category-exclusions').forEach(panel => {
    const key = panel.dataset.filterPanel || panel.dataset.facet || panel.className;
    if (key && panelOpen.has(key)) panel.open = panelOpen.get(key);
  });
  const scope = collection ? [...root.querySelectorAll('[data-collection]')].find(panel => panel.dataset.collection === collection) : root;
  const candidates = [...(scope?.querySelectorAll('input, select, button, summary, a') || [])];
  const target = (id && document.getElementById(id)) || (signature.length ? candidates.find(input => signature.every(([name, content]) => input.getAttribute(name) === content) && (input.type !== 'checkbox' || input.value === value)) : null) || (!collection ? candidates[index] : null);
  target?.focus({ preventScroll: true });
  if (position != null && target?.type === 'search') target.setSelectionRange(position, position);
}
