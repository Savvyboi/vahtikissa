import { fetchJSONWithTimeout, localized } from './app-utils.js';
import { spendingScenario } from './budget-game-app.js';

const AREAS = {
  27: { fi: 'Puolustus', sv: 'Försvar', en: 'Defence' },
  29: { fi: 'Opetus ja kulttuuri', sv: 'Undervisning och kultur', en: 'Education and culture' },
  30: { fi: 'Maa- ja metsätalous', sv: 'Jord- och skogsbruk', en: 'Agriculture and forestry' },
  31: { fi: 'Liikenne ja viestintä', sv: 'Trafik och kommunikation', en: 'Transport and communications' },
  32: { fi: 'Työ- ja elinkeinoasiat', sv: 'Arbete och näringsliv', en: 'Employment and economic affairs' },
  33: { fi: 'Sosiaali- ja terveysasiat', sv: 'Social- och hälsovård', en: 'Social affairs and health' },
  35: { fi: 'Ympäristö', sv: 'Miljö', en: 'Environment' },
  36: { fi: 'Valtionvelan korot', sv: 'Räntor på statsskulden', en: 'Interest on government debt' }
};

const CHALLENGES = [
  {
    id: 'services',
    title: { fi: 'Suojaa palvelut', sv: 'Skydda servicen', en: 'Protect services' },
    target: 500_000_000,
    maxCut: 5,
    protected: ['29', '33', '36']
  },
  {
    id: 'infrastructure',
    title: { fi: 'Suojaa liikenne ja ympäristö', sv: 'Skydda trafiken och miljön', en: 'Protect transport and the environment' },
    target: 1_000_000_000,
    maxCut: 5,
    protected: ['31', '35', '36']
  }
];

function hasBudgetAmounts(items) {
  return Array.isArray(items) && items.length > 0 && items.every(item => Number.isFinite(item?.budget));
}

export function playableBudgetYear(snapshot) {
  const years = Array.isArray(snapshot?.years) ? snapshot.years : [];
  return years.filter(year =>
    Number.isInteger(year?.year) && hasBudgetAmounts(year.income) && hasBudgetAmounts(year.expense)
  ).sort((a, b) => b.year - a.year).find(year =>
    Object.keys(AREAS).every(code => year.expense.some(item => item.code === code && item.budget > 0)) &&
    CHALLENGES.every(challenge => spendingScenario(year, new Map(
      Object.keys(AREAS).filter(code => !challenge.protected.includes(code)).map(code => [code, challenge.maxCut])
    )).savings >= challenge.target)
  );
}

export async function mountGames(root, { lang = 'fi', current = () => true, draft = {}, retry }) {
  const L = (fi, sv, en) => lang === 'sv' ? sv : lang === 'en' ? en : fi;
  const euros = new Intl.NumberFormat(L('fi-FI', 'sv-FI', 'en-GB'), {
    style: 'currency', currency: 'EUR', maximumFractionDigits: 0
  });
  const money = amount => euros.format(amount);
  const get = selector => root.querySelector(selector);
  const title = L('Budjettitehtävä', 'Budgetutmaning', 'Budget challenge');
  let year;
  let expenses;
  try {
    year = playableBudgetYear(await fetchJSONWithTimeout('./data/budget.json'));
    if (!year) throw new Error('No playable budget year');
    expenses = new Map(year.expense.map(item => [item.code, item.budget]));
  } catch {
    if (!current()) return;
    root.innerHTML = `<div class="page budget-challenge"><section class="load-error">
      <h1>${title}</h1>
      <p role="alert">${L('Budjettia ei voitu ladata.', 'Budgeten kunde inte läsas in.', 'Budget data could not be loaded.')}</p>
      <button type="button">${L('Yritä uudelleen', 'Försök igen', 'Try again')}</button>
    </section></div>`;
    get('button').onclick = retry || (() => mountGames(root, { lang, current, draft }));
    return;
  }
  if (!current()) return;

  const challengeDrafts = draft.byChallenge ??= new Map();
  let challenge = CHALLENGES.find(item => item.id === draft.challenge) || CHALLENGES[0];
  root.innerHTML = `<div class="page budget-challenge">
    <header class="page-head"><div>
      <h1>${title}</h1>
      <p class="lead">${L(
        `Valitse, mistä säästät Suomen vuoden ${year.year} valtion budjetissa. Kullakin tehtävällä on säästötavoite ja suojatut määrärahat.`,
        `Välj var du sparar i Finlands statsbudget för ${year.year}. Varje uppdrag har ett sparmål och skyddade anslag.`,
        `Choose where to make savings in Finland’s ${year.year} state budget. Each mission has a savings target and protected appropriations.`
      )}</p>
    </div></header>
    <div class="budget-challenge-controls">
      <label for="budget-challenge-mission">${L('Tehtävä', 'Uppdrag', 'Mission')}</label>
      <select id="budget-challenge-mission">${CHALLENGES.map(item =>
        `<option value="${item.id}" ${item === challenge ? 'selected' : ''}>${localized(item.title, lang)}</option>`
      ).join('')}</select>
      <button data-challenge-reset type="button">${L('Nollaa leikkaukset', 'Nollställ nedskärningarna', 'Reset cuts')}</button>
    </div>
    <section class="budget-challenge-summary" aria-labelledby="budget-challenge-goal">
      <div class="budget-challenge-goal">
        <h2 id="budget-challenge-goal">${L('Säästötavoite', 'Sparmål', 'Savings target')}</h2>
        <strong data-challenge-target></strong>
      </div>
      <progress aria-labelledby="budget-challenge-goal" value="0" max="1"></progress>
      <p data-challenge-feedback></p>
      <p data-challenge-announcement class="sr-status" role="status"></p>
      <dl>
        <div><dt>${L('Säästöt', 'Besparingar', 'Savings so far')}</dt><dd data-challenge-savings></dd></div>
        <div><dt>${L('Budjettitasapaino leikkausten jälkeen', 'Budgetbalans efter nedskärningarna', 'Budget balance after cuts')}</dt><dd data-challenge-balance></dd></div>
      </dl>
    </section>
    <div class="budget-challenge-layout">
      <section class="budget-challenge-protected" aria-labelledby="budget-challenge-protected-heading">
        <h2 id="budget-challenge-protected-heading">${L('Suojatut määrärahat', 'Skyddade anslag', 'Protected appropriations')}</h2>
        <ul data-challenge-protected></ul>
      </section>
      <section class="budget-challenge-cuts" aria-labelledby="budget-challenge-cuts-heading">
        <h2 id="budget-challenge-cuts-heading">${L('Valitse leikkaukset', 'Välj nedskärningar', 'Choose spending cuts')}</h2>
        <p data-challenge-limit></p>
        <div data-challenge-cuts></div>
      </section>
    </div>
    <p class="budget-challenge-source">${L(
      'Peli laskee leikkausten välittömän vaikutuksen. Nettolainanottoa ei lasketa tuloihin.',
      'Spelet räknar ut den direkta effekten av nedskärningarna. Nettoupplåning räknas inte som inkomst.',
      'The game calculates the immediate effect of the cuts. Net borrowing is excluded from revenue.'
    )} <a href="#/budget/${year.year}/expense">${L('Tutki budjettia', 'Utforska budgeten', 'Explore the source budget')}</a></p>
  </div>`;

  const controls = get('[data-challenge-cuts]');
  const summary = get('.budget-challenge-summary');
  const inputs = () => controls.querySelectorAll('input');
  const progress = get('progress');
  const percent = new Intl.NumberFormat(L('fi-FI', 'sv-FI', 'en-GB'), { style: 'percent' });
  let reductions;

  function showResult(announce = false) {
    const result = spendingScenario(year, reductions);
    const remaining = challenge.target - result.savings;
    summary.classList.toggle('is-complete', remaining <= 0);
    progress.value = Math.min(result.savings, challenge.target);
    get('[data-challenge-savings]').textContent = money(result.savings);
    get('[data-challenge-balance]').textContent = money(result.balance);
    const feedback = remaining > 0
      ? L(`Tavoitteesta puuttuu ${money(remaining)}.`, `${money(remaining)} återstår till målet.`, `${money(remaining)} to go.`)
      : L('Tehtävä suoritettu! Saavutit tavoitteen ja säilytit suojatut määrärahat.',
        'Uppdrag slutfört! Du nådde målet och bevarade de skyddade anslagen.',
        'Mission complete! You reached the target and kept the protected appropriations intact.');
    get('[data-challenge-feedback]').textContent = feedback;
    if (announce) get('[data-challenge-announcement]').textContent =
      `${feedback} ${L('Säästöt', 'Besparingar', 'Savings')} ${money(result.savings)}.`;
    for (const input of inputs()) {
      const rate = percent.format(Number(input.value) / 100);
      const saved = money(result.cuts.get(input.dataset.challengeCut));
      input.setAttribute('aria-valuetext', `${rate}, ${saved}`);
      input.closest('.budget-challenge-row').querySelector('[data-challenge-cut-value]').textContent = `${rate} · ${saved}`;
    }
  }

  function drawChallenge(announce = false) {
    if (!challengeDrafts.has(challenge.id)) challengeDrafts.set(challenge.id, new Map());
    reductions = challengeDrafts.get(challenge.id);
    get('[data-challenge-target]').textContent = money(challenge.target);
    progress.max = challenge.target;
    const limit = percent.format(challenge.maxCut / 100);
    get('[data-challenge-limit]').textContent = L(
      `Voit leikata kunkin hallinnonalan määrärahoista enintään ${limit}.`,
      `Du kan minska anslagen inom varje förvaltningsområde med högst ${limit}.`,
      `You can cut appropriations in each spending area by up to ${limit}.`
    );
    get('[data-challenge-protected]').innerHTML = challenge.protected.map(code =>
      `<li><strong>${localized(AREAS[code], lang)}</strong><span>${money(expenses.get(code))}</span></li>`
    ).join('');
    controls.innerHTML = Object.keys(AREAS).filter(code => !challenge.protected.includes(code)).map(code =>
      `<div class="budget-challenge-row">
        <div class="budget-challenge-row-head">
          <label for="budget-challenge-cut-${code}">${localized(AREAS[code], lang)}</label>
          <span>${money(expenses.get(code))}</span>
        </div>
        <input type="range" min="0" max="${challenge.maxCut}" step="1" value="${reductions.get(code) || 0}"
          id="budget-challenge-cut-${code}" data-challenge-cut="${code}">
        <span data-challenge-cut-value></span>
      </div>`
    ).join('');
    showResult(announce);
  }

  controls.addEventListener('input', ({ target }) => {
    if (!target.matches('[data-challenge-cut]')) return;
    reductions.set(target.dataset.challengeCut, Number(target.value));
    showResult();
  });
  controls.addEventListener('change', () => showResult(true));
  get('#budget-challenge-mission').addEventListener('change', ({ target }) => {
    challenge = CHALLENGES.find(item => item.id === target.value) || CHALLENGES[0];
    draft.challenge = challenge.id;
    drawChallenge(true);
  });
  get('[data-challenge-reset]').onclick = () => {
    reductions.clear();
    for (const input of inputs()) input.value = '0';
    showResult(true);
  };
  drawChallenge();
}
