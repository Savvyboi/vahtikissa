import { escapeHTML, fetchJSONWithTimeout } from './app-utils.js';
import { budgetTotals } from './budget-utils.js';

function eligibleExpenses(year) {
  return year.expense.filter(item => item.code !== '36' && Number.isFinite(item.budget) && item.budget > 0);
}

export function spendingScenario(year, reductions) {
  const totals = budgetTotals(year);
  const cuts = new Map(eligibleExpenses(year).map(item => {
    const percent = Number(reductions.get(item.code));
    const rate = Number.isFinite(percent) ? Math.min(100, Math.max(0, percent)) / 100 : 0;
    return [item.code, Math.round(item.budget * rate)];
  }));
  const savings = [...cuts.values()].reduce((sum, amount) => sum + amount, 0);
  return { cuts, savings, baseline: totals.balance, revenue: totals.revenue, spending: totals.expense - savings, balance: totals.balance + savings };
}

export async function mountCivicTool(root, { lang, current, draft = {}, retry }) {
  const L = (fi, sv, en) => lang === 'sv' ? sv : lang === 'en' ? en : fi;
  const e = escapeHTML;
  let snapshot;
  try {
    snapshot = await fetchJSONWithTimeout('./data/budget.json');
    if (!Array.isArray(snapshot.years) || !snapshot.years.length) throw new Error('Empty budget snapshot');
  } catch {
    if (!current()) return;
    root.innerHTML = `<div class="page"><section class="load-error" role="alert">
      <h1>${L('Budjettia ei voitu ladata', 'Budgeten kunde inte läsas in', 'Budget data could not be loaded')}</h1>
      <button type="button">${L('Yritä uudelleen', 'Försök igen', 'Try again')}</button>
    </section></div>`;
    root.querySelector('button').onclick = retry || (() => mountCivicTool(root, { lang, current, draft }));
    return;
  }
  if (!current()) return;
  const years = [...snapshot.years].sort((a, b) => b.year - a.year);
  const euro = new Intl.NumberFormat(lang === 'en' ? 'en-GB' : `${lang}-FI`, { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });
  const money = amount => euro.format(amount);
  const reductions = draft.reductions ??= new Map();
  let year = years.find(item => item.year === draft.year) || years[0];
  root.innerHTML = `<div class="page civic-tools budget-game"><div class="page-head"><div>
      <h1>${L('Budjettipeli', 'Budgetspelet', 'Budget game')}</h1>
      <p class="lead">${L('Leikkaa valitsemasi hallinnonalan määrärahoja ja seuraa, miten budjetin tasapaino muuttuu.', 'Minska anslagen inom valda förvaltningsområden och se hur budgetbalansen ändras.', 'Choose spending cuts and see how they change the state budget balance.')}</p>
    </div></div>
    <div class="civic-tool-controls">
      <label>${L('Vuosi', 'År', 'Year')} <select data-game-year>${years.map(y => `<option value="${y.year}" ${y === year ? 'selected' : ''}>${y.year}</option>`).join('')}</select></label>
      <button type="button" data-game-reset>${L('Nollaa leikkaukset', 'Nollställ minskningarna', 'Reset cuts')}</button>
      <a data-game-budget href="#/budget">${L('Tutki alkuperäistä budjettia', 'Utforska budgeten', 'Explore the source budget')}</a>
    </div>
    <div class="budget-game-running-result">
      <span>${L('Uusi tasapaino', 'Ny budgetbalans', 'New balance')}</span><strong data-game-balance></strong>
    </div>
    <div class="budget-game-layout">
      <section class="budget-game-summary" aria-labelledby="game-balance-heading">
        <h2 id="game-balance-heading">${L('Budjetin tasapaino', 'Budgetbalans', 'Budget balance')}</h2>
        <dl>
          <div><dt>${L('Tasapaino ennen leikkauksia', 'Balans före minskningarna', 'Balance before cuts')}</dt><dd data-game-baseline></dd></div>
          <div><dt>${L('Säästö', 'Besparing', 'Savings')}</dt><dd data-game-savings></dd></div>
          <div><dt>${L('Menot leikkausten jälkeen', 'Utgifter efter minskningarna', 'Spending after cuts')}</dt><dd data-game-spending></dd></div>
        </dl>
        <label class="budget-game-meter">${L('Katettu osuus lähtötilanteen alijäämästä', 'Andel av det ursprungliga underskottet som täcks', 'Share of the starting deficit covered')} <meter min="0" max="1" value="0"></meter></label>
        <p data-game-announcement role="status" class="sr-status"></p>
      </section>
      <section class="budget-game-cuts" aria-labelledby="game-cuts-heading">
        <h2 id="game-cuts-heading">${L('Menoleikkaukset', 'Utgiftsminskningar', 'Spending cuts')}</h2>
        <div data-game-cuts></div>
      </section>
    </div>
    <section class="section"><h2>${L('Miten tasapaino lasketaan?', 'Hur beräknas balansen?', 'How is the balance calculated?')}</h2>
      <p>${L('Pelissä käytetään valitun vuoden julkaistuja määrärahoja. Vähennämme tuloista nettolainanoton ja laskemme tulot miinus menot. Tulot ja valtionvelan korot pysyvät samoina. Peli kuvaa välitöntä laskennallista vaikutusta.', 'Spelet använder årets publicerade anslag. Nettoupplåningen dras av från inkomsterna. Balansen är inkomster minus utgifter. Inkomster och statsskuldsräntor hålls fasta. Spelet visar den direkta, beräknade effekten.', 'The game uses published appropriations for the selected year. The balance is revenue excluding net borrowing minus spending. Revenue and debt interest are fixed. The game shows the immediate arithmetic effect.')}</p>
      <a href="https://avoindata.tutkihallintoa.fi/">${L('Valtiokonttori · lähde', 'Statskontoret · källa', 'State Treasury · source')} ↗</a>
    </section></div>`;
  const get = selector => root.querySelector(selector);
  const controls = get('[data-game-cuts]');
  function showResults(announce = false) {
    const result = spendingScenario(year, reductions);
    for (const field of ['baseline', 'savings', 'spending', 'balance']) {
      get(`[data-game-${field}]`).textContent = money(result[field]);
    }
    const meter = get('meter');
    meter.parentElement.hidden = result.baseline >= 0;
    meter.value = result.baseline < 0 ? Math.min(1, result.savings / -result.baseline) : 0;
    for (const input of controls.querySelectorAll('input')) {
      const saved = result.cuts.get(input.dataset.cut);
      input.parentElement.querySelector('output').textContent = `${input.value}% · ${money(saved)}`;
    }
    if (announce) get('[data-game-announcement]').textContent = `${L('Uusi tasapaino', 'Ny budgetbalans', 'New balance')} ${money(result.balance)}`;
  }
  function drawCuts() {
    get('[data-game-budget]').href = `#/budget/${year.year}/expense`;
    controls.innerHTML = eligibleExpenses(year).map(item => {
      const name = item.name?.[lang] || item.name?.fi || item.code;
      return `<div class="budget-game-item"><div>
          <label for="game-cut-${e(item.code)}"><span lang="${item.name?.[lang] ? lang : 'fi'}">${e(name)}</span></label>
          <span class="sub">${money(item.budget)}</span></div>
          <input type="range" min="0" max="100" step="1" value="${reductions.get(item.code) || 0}" id="game-cut-${e(item.code)}" data-cut="${e(item.code)}">
          <output for="game-cut-${e(item.code)}"></output></div>`;
    }).join('');
    showResults(true);
  }
  controls.addEventListener('input', ({ target }) => {
    if (target.matches('[data-cut]')) {
      reductions.set(target.dataset.cut, Number(target.value));
      showResults();
    }
  });
  controls.addEventListener('change', () => showResults(true));
  get('[data-game-year]').addEventListener('change', ({ target }) => {
    year = years.find(item => String(item.year) === target.value) || years[0];
    draft.year = year.year;
    reductions.clear();
    drawCuts();
  });
  get('[data-game-reset]').onclick = () => {
    reductions.clear();
    for (const input of controls.querySelectorAll('input')) input.value = '0';
    showResults(true);
  };
  drawCuts();
}
