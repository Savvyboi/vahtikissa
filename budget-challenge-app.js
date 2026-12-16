import { escapeHTML, fetchJSONWithTimeout } from './app-utils.js';
import { methodology, sourceChip } from './civic-ui.js';
import { budgetModel, sandboxLink } from './budget-model.js';
import { challengeResult, policies, priorities, shockCost, target } from './budget-policies.js';

export function playableBudgetYear(snapshot) {
  const valid = items => Array.isArray(items) && items.length && items.every(i => Number.isFinite(i?.budget));
  return (Array.isArray(snapshot?.years) ? snapshot.years : []).filter(year =>
    Number.isInteger(year?.year) && valid(year.income) && valid(year.expense) &&
    ['27','29','30','31','32','33','35','36'].every(code => year.expense.some(i => i.code === code && i.budget > 0))
  ).sort((a,b) => b.year - a.year).find(year => {
    if (!year.expense.some(i => i.children)) return true;
    const { base } = budgetModel(year);
    return base['3601'] && policies.every(p => base[p.id.slice(0,4)] >= Math.abs(p.impact) * 1e6);
  });
}

function start() {
  return { phase: 1, goals: new Set(), choices: new Set(), shock: false };
}

export async function mountGames(root, { lang = 'fi', current = () => true, draft = {}, retry, loader }) {
  const L = (fi, sv, en) => lang === 'sv' ? sv : lang === 'en' ? en : fi;
  const get = selector => root.querySelector(selector);
  const title = L('Budjettihaaste','Budgetutmaning','Budget challenge');
  const confidence = L('Eduskunnan luottamus','Riksdagens förtroende','Parliamentary confidence');
  const money = n => new Intl.NumberFormat(lang,{maximumFractionDigits:2}).format(n) + L(' milj. €',' mn €',' €M');
  const effect = n => (n > 0 ? '+' : '') + money(n);
  const simulation = L('Simulaatio','Simulering','Simulation');
  const source = L('Valtiovarainministeriö','Finansministeriet','Ministry of Finance');
  const context = `<a href="https://budjetti.vm.fi/sisalto.jsp?lang=fi&amp;maindoc=%2F2026%2Ftae%2FhallituksenEsitys%2FhallituksenEsitys.xml&amp;opennode=0%3A1%3A3%3A5%3A&amp;year=2026">${source} · 2026 ↗</a>`;
  let year, snapshot;
  try {
    snapshot = await fetchJSONWithTimeout('./data/budget.json');
    year = playableBudgetYear(snapshot);
    if (!year) throw new Error('No playable budget');
  } catch {
    if (!current()) return;
    root.innerHTML = `<div class="page budget-challenge"><section class="load-error">
      <h1>${title}</h1><p role="alert">${L('Budjettia ei voitu ladata.', 'Budgeten kunde inte läsas in.', 'Budget data could not be loaded.')}</p>
      <button>${L('Yritä uudelleen','Försök igen','Try again')}</button></section></div>`;
    get('button').onclick = retry || (() => mountGames(root,{lang,current,draft,loader}));
    return;
  }
  if (!current()) return;
  let game = draft.game ??= start();
  root.innerHTML = `<div class="page budget-challenge">
    <header class="page-head"><div><h1>${title}</h1>
      <p class="lead">${L('Saatko budjetin läpi ja säilytätkö eduskunnan luottamuksen?','Kan du få igenom budgeten och behålla riksdagens förtroende?','Can you pass a budget and survive a confidence vote?')}</p>
      <a href="#/tools/budget-game">${L('Avaa vapaa budjettikokeilu','Öppna budgetlaboratoriet','Open the budget sandbox')} →</a></div>
      ${methodology(lang, `<p>${L(
        'Pohjana on valtion talousarvio. Tasapaino = tulot ilman nettolainanottoa − menot. Muutos = korttien yhteisvaikutus − korkoyllätys. Luottamus = 100 − poliittinen kitka, vähintään 0. Palvelut ja talous = 70 + korttien vaikutukset. Luottamukseen vaaditaan 50 pistettä. Korttien summat, pisteet, vaikutusarviot ja uutinen ovat pelin oletuksia. Äänestykset koskevat samaa momenttia, eivät välttämättä samaa muutosta.',
        'Saldot är statsbudgetens inkomster utan nettoupplåning minus utgifter. Förändring = kortens summa − räntechocken. Förtroende = 100 − friktion, minst 0. Service och ekonomi = 70 + kortens poäng. Förtroende kräver 50 poäng. Belopp, poäng, konsekvenser och nyheten är spelantaganden. Omröstningar gäller samma moment, ibland ett annat förslag.',
        'Balance = state revenue excluding net borrowing − spending. Improvement = card impacts − interest shock. Confidence = 100 − friction, floored at 0. Services and economy = 70 + card points. Confidence requires 50 points. Card amounts, scores, trade-offs and news are game assumptions. Votes concern the same budget item and may concern a different proposal.')}</p>${context}`,snapshot.metadata?.generatedAt,true)}
    </header><div class="bc-play"></div>
  </div>`;
  const play = get('.bc-play');
  const badge = (label, ok) => `<span class="bc-result" data-ok="${ok}">${ok ? '✓' : '✕'} ${label}</span>`;
  const fiscal = L('Paranna tasapainoa','Förbättra saldot','Improve the balance') + ' ' + money(target);
  const reset = `<button data-reset>${L('Aloita alusta','Börja om','Start over')}</button>`;
  const ready = () => game.goals.size >= 2 && game.goals.size <= 3;
  const submit = () => game.shock && game.choices.size >= 3;
  function gauge(label,value,text) {
    return `<div>${label}<strong>${text}</strong><progress aria-label="${label}" max="100" value="${Math.max(0,Math.min(100,value))}"></progress></div>`;
  }
  function status(result) {
    return `<div class="bc-meters">
      ${gauge(L('Muutos','Förändring','Change') + ' / ' + money(target),100 * result.gain / target,effect(result.gain))}
      ${gauge(confidence,result.confidence,result.confidence + ' / 100')}
      ${gauge(L('Palvelut ja talous','Service och ekonomi','Services and economy'),result.service,result.service + ' / 100')}
      </div>
      <div class="bc-row"><b>${L('Tasapaino','Saldo','Balance')} ${money(result.balance / 1e6)}</b>
      ${game.shock ? `<span>${L('Korkoyllätys','Räntechock','Rate shock')} −${money(shockCost)}</span>` : ''}</div>
      <div class="bc-row">${badge(fiscal,result.gain >= target)}${badge(confidence + ' ≥ 50',result.confidence >= 50)}
      ${priorities.filter(([id]) => game.goals.has(id)).map(goal => badge(L(...goal[2]),result.passed.includes(goal))).join('')}</div>`;
  }

  function card(p) {
    const type = p.id.startsWith('1') ? 'income' : 'expense';
    const picked = game.choices.has(p.id);
    return `<article class="bc-card" data-active="${picked}">
      <div class="bc-row"><strong class="bc-impact" data-positive="${p.impact > 0}">${effect(p.impact)}${L('/v','/år','/yr')}</strong>
      <span>${L('Kitka','Friktion','Friction')} ${p.friction} <meter aria-label="${L('Kitka','Friktion','Friction')}" min="0" max="25" value="${p.friction}"></meter></span></div>
      <h3>${L(...p.label)}</h3>
      <p><b>+</b> ${L(...p.pro)}</p><p><b>−</b> ${L(...p.con)}</p>
      <small>${L('Palvelut ja talous','Service och ekonomi','Services and economy')} ${p.service > 0 ? '+' : ''}${p.service}</small>
      ${sourceChip(lang, `<a href="#/budget/${year.year}/${type}/${p.id.slice(0,2)}/${p.id.slice(0,4)}/${p.id}">Valtiokonttori · ${p.id} →</a> · ${context}`)}
      <button data-policy="${p.id}" aria-pressed="${picked}" aria-label="${L(...p.label)}">${picked ? L('✓ Valittu','✓ Vald','✓ Selected') : L('Valitse','Välj','Select')}</button></article>`;
  }
  function draw() {
    const result = challengeResult(year,game);
    const step = `<p class="eyebrow">${simulation} · ${year.year} · ${game.phase} / 3</p>`;
    if (game.phase === 1) {
      play.innerHTML = `${step}<h2 tabindex="-1">${L('Valitse 2–3 tavoitetta','Välj 2–3 mål','Choose 2–3 priorities')}</h2>
      <p>${L('Voita pitämällä lupauksesi, parantamalla tasapainoa ja säilyttämällä luottamus.','Vinn genom att hålla löftena, förbättra saldot och bevara förtroendet.','Keep your promises, improve the balance and retain confidence to win.')}</p>
      <div class="bc-grid">${priorities.map(([id,,label],i) =>
        `<button data-goal="${id}" aria-pressed="${game.goals.has(id)}" ${game.goals.size === 3 && !game.goals.has(id) ? 'disabled' : ''}>
        <span aria-hidden="true">${game.goals.has(id) ? '✓' : ['✚','%','❧','▤','⇄','◷'][i]}</span> ${L(...label)}</button>`).join('')}</div>
      <div class="bc-row"><button data-next class="bc-primary" ${ready() ? '' : 'disabled'}>${L('Muodosta budjetti','Bygg budgeten','Build your budget')} →</button><span role="status">${game.goals.size} / 3</span></div>`;
    } else if (game.phase === 2) {
      play.innerHTML = `${step}<h2 tabindex="-1">${L('Valitse vähintään kolme päätöstä','Välj minst tre beslut','Choose at least three policies')}</h2>
        <p>${L('Plus parantaa tasapainoa. Kitka vähentää luottamusta. Luvut ovat pelin oletuksia.','Plus förbättrar saldot. Friktion minskar förtroendet. Siffrorna är spelantaganden.','Positive amounts improve the balance. Friction costs confidence. Figures are game assumptions.')}</p>
        <div class="bc-dashboard" role="status">${status(result)}</div>
        <div class="bc-grid">${policies.map(card).join('')}</div>
        <div class="bc-row"><button data-next class="bc-primary" ${submit() ? '' : 'disabled'}>${L('Vie luottamusäänestykseen','Gå till förtroendeomröstning','Call a confidence vote')} →</button>${reset}</div>`;
    } else {
      play.innerHTML = `${step}<h2 tabindex="-1">${result.won ? L('Budjetti läpi ja tavoitteet saavutettu!','Budget och mål godkända!','Budget passed and goals met!') : L('Kaikki ehdot eivät täyttyneet','Alla villkor uppfylldes inte','You missed some targets')}</h2>
        <div class="bc-dashboard">${status(result)}</div>
        <div class="bc-row"><a class="bc-primary" href="${escapeHTML(sandboxLink(result.model))}">${L('Tutki tätä budjettia budjettikokeilussa','Granska budgeten i budgetlaboratoriet','Inspect this budget in Sandbox')} →</a>${reset}</div>
        <h2>${L('Valintasi ja eduskunnan äänestykset','Dina val och riksdagens omröstningar','Your choices and actual parliamentary votes')}</h2>
        <p>${L('Saman momentin äänestys voi koskea eri muutosta. Pelaajatietoja ei kerätä.','Omröstningen kan gälla en annan ändring av samma moment. Spelardata samlas inte in.','A vote on the same line may concern a different change. No player telemetry is collected.')}</p>
        <div data-votes role="status">…</div>`;
      compare(get('[data-votes]'));
    }
  }
  async function compare(node) {
    let votes;
    try {
      const core = await loader.loadCore();
      votes = core.votes.filter(v => v.title?.includes(String(year.year)) && v.question?.startsWith('Luottamuslause') && v.title.includes('talousarvioksi'));
      const main = votes[0];
      if (main) votes = core.votes.filter(v => v.document === main.document);
    } catch {
      if (!node.isConnected) return;
      node.innerHTML = '<p>' + L('Äänestyksiä ei voitu ladata.', 'Omröstningarna kunde inte laddas.', 'Could not load parliamentary votes.') +
        '</p><button data-retry-votes>' + L('Yritä uudelleen', 'Försök igen', 'Try again') + '</button>';
      node.querySelector('button').onclick = () => {
        node.textContent = '…';
        compare(node);
      };
      return;
    }
    if (!node.isConnected) return;
    const tally = vote => vote ? `<span>${L('Jaa','Ja','Yes')} ${vote.yes} · ${L('Ei','Nej','No')} ${vote.no}</span>
      ${sourceChip(lang,`<a href="#/votes/${escapeHTML(vote.id)}">${escapeHTML(vote.document)} · ${escapeHTML(vote.id)}</a> · <a href="${escapeHTML(vote.resultUrl)}">Eduskunta ↗</a>`)}` :
      L('Ei yhdistettyä äänestystä','Ingen kopplad omröstning','No linked vote');
    node.innerHTML = `<div><b>${confidence}</b>${tally(votes.find(v => v.question?.startsWith('Luottamuslause')))}</div>` +
      policies.filter(p => game.choices.has(p.id)).map(p => {
        const match = votes.find(v => v.question?.startsWith(p.id.match(/../g).join('.') + ':'));
        return `<div><b>${L(...p.label)} · ${effect(p.impact)}</b>${tally(match)}</div>`;
      }).join('');
  }
  play.onclick = event => {
    const button = event.target.closest('button');
    if (!button || button.closest('dialog')) return;
    const { goal, policy } = button.dataset;
    const toggle = (set,id) => set.has(id) ? set.delete(id) : set.add(id);
    if (goal) toggle(game.goals,goal);
    if (policy) toggle(game.choices,policy);
    if (button.matches('[data-next]')) game.phase++;
    if (button.matches('[data-reset]')) game = draft.game = start();
    const shock = game.phase === 2 && !game.shock && game.choices.size >= 2;
    if (shock) game.shock = true;
    if (policy) {
      // Keep other cards, open sources and the reader's scroll position intact.
      button.closest('.bc-card').outerHTML = card(policies.find(p => p.id === policy));
      get('.bc-dashboard').innerHTML = status(challengeResult(year,game));
      get('[data-next]').disabled = !submit();
    } else draw();
    const selector = goal ? `[data-goal="${goal}"]` : policy ? `[data-policy="${policy}"]` : 'h2';
    play.querySelector(selector).focus({preventScroll: Boolean(goal || policy)});
    if (shock) {
      play.insertAdjacentHTML('beforeend',`<dialog class="bc-shock" aria-labelledby="bc-news">
        <p class="eyebrow">${simulation} · ${L('Uutiset','Nyheter','Breaking news')}</p>
        <h2 id="bc-news">${L('Valtion lainakorot nousivat','Räntan på statslån steg','State borrowing costs rise')}</h2>
        <p>${L('Korkomenot kasvavat. Katatko lisäkulun veroilla vai säästöillä?','Ränteutgifterna stiger. Täcker du kostnaden med skatter eller besparingar?','Interest costs have risen. Will taxes or savings cover the expense?')}</p>
        <strong>−${money(shockCost)}</strong>
        <form method="dialog"><button class="bc-primary">${L('Mukauta budjettia','Anpassa budgeten','Adapt the budget')} →</button></form></dialog>`);
      get('.bc-shock').showModal();
    }
  };
  draw();
}
