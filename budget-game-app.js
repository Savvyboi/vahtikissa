import { escapeHTML, fetchJSONWithTimeout } from './app-utils.js';
import { budgetTotals, expenseNames, budgetTreemap } from './budget-utils.js';
import { methodology, sourceChip } from './civic-ui.js';
import { adjust, balancedModel, benchmark, budgetModel, budgetResult, HOUSEHOLDS, POPULATION,
  previousTerm, restoreBudget, sandboxLink, totalOf } from './budget-model.js';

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

const labels = {
  ...expenseNames,
  11: ['Verot', 'Skatter', 'Taxes'], 12: ['Muut tulot', 'Övriga inkomster', 'Other income'],
  13: ['Korot ja osingot', 'Räntor och utdelningar', 'Interest and dividends'],
  15: ['Lainojen takaisinmaksut', 'Återbetalningar', 'Loan repayments'],
  28: ['Valtiovarainministeriö', 'Finansministeriet', 'Ministry of Finance'],
  36: ['Velanhoito', 'Skuldutgifter', 'Debt service'],
  2889: ['Hyvinvointialueet', 'Välfärdsområden', 'Wellbeing counties'],
  2850: ['Eläkkeet ja korvaukset', 'Pensioner och ersättningar', 'Pensions and compensation'],
  3340: ['Eläkkeet', 'Pensioner', 'Pensions'],
  2980: ['Taide ja kulttuuri', 'Konst och kultur', 'Arts and culture'],
  2430: ['Kehitysyhteistyö', 'Utvecklingssamarbete', 'Development aid']
};
const palette = ['#115d72','#364778','#185d4c','#7c3d53','#724c23','#354761','#59417f','#196387'];

export async function mountCivicTool(root, { lang = 'fi', current = () => true, draft = {}, retry }) {
  const L = (fi, sv, en) => lang === 'sv' ? sv : lang === 'en' ? en : fi;
  const e = escapeHTML;
  let snapshot;
  try {
    snapshot = await fetchJSONWithTimeout('./data/budget.json');
    if (!snapshot.years?.length) throw new Error('Empty budget snapshot');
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
  const old = years.find(y => y.year === 2023);
  const params = new URLSearchParams(location.hash.split('?')[1]);
  let year = years.find(y => y.year === (draft.model?.year || Number(params.get('year')))) || years[0];
  let model = draft.model ?? restoreBudget(year, params.get('d'));
  const invalid = !model || (params.has('year') && !draft.model && year.year !== Number(params.get('year')));
  if (invalid) model = budgetModel(year);
  draft.model = model;
  const get = selector => root.querySelector(selector);
  const all = selector => root.querySelectorAll(selector);
  const groups = [
    ['28', L('Hyvinvointialueet ja valtiontalous','Välfärdsområden och statsfinanser','Wellbeing counties and state finances')],
    ['33', L('Sosiaaliturva ja terveys','Socialskydd och hälsa','Social security and health')],
    ['29', L(...labels[29])], ['27 26', L('Puolustus ja turvallisuus','Försvar och säkerhet','Defence and security')],
    ['31 32 30 35', L('Infrastruktuuri, talous ja ympäristö','Infrastruktur, ekonomi och miljö','Infrastructure, economy and environment')],
    ['21 22 23 24 25', L('Demokratia, oikeus ja ulkosuhteet','Demokrati, rätt och utrikesfrågor','Democracy, justice and foreign affairs')],
    ['36', L('Velka ja korot','Skuld och räntor','Debt and interest')],
    ['11 12 13 15', L('Verotus ja muut tulot','Skatter och andra inkomster','Taxes and other revenue')]
  ];
  const units = [L('Mrd. €','Md €','€B'), L('€/asukas','€/invånare','€/resident'), L('€/talous/kk','€/hushåll/mån','€/household/mo'), L('Oma verokuitti','Mitt skattekvitto','My tax receipt')];
  const spending = L('Menot','Utgifter','Spending');
  const revenue = L('Tulot','Inkomster','Revenue');
  const balance = L('Tasapaino','Saldo','Balance');
  const delta = L('Saldon muutos','Förändring av saldo','Change in balance');
  const receipt = L('Budjettikuitti','Budgetkvitto','Budget receipt');
  const locale = L('fi-FI','sv-FI','en-GB');
  const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 });
  const precise = new Intl.NumberFormat(locale, { maximumSignificantDigits: 3 });
  draft.unit ??= 0;
  draft.focus ??= model.values['2889'] ? '2889' : '28';
  const unitBar = units.map((label, i) => `<button data-unit="${i}">${label}</button>`).join('');
  const method = L(
    'Tasapaino = tulot ilman nettolainanottoa − menot. Muutos vertaa tasapainoa valitun vuoden voimassa olevaan talousarvioon. Tasapainotus skaalaa muut menot paitsi velanhoidon. Nollasummassa vapaat luvut jaetaan suhteessa niiden kokoon, ensin täydet eurot ja loput suurimpien jakojäännösten mukaan (Hamilton). Lähin budjetti minimoi tulo- ja menoluokkien euromääräisten erojen itseisarvojen summan.',
    'Saldo = inkomster utan nettoupplåning − utgifter. Förändringen gäller saldot jämfört med årets gällande budget. Balansläget skalar utgifterna utom skuldkostnaderna. Nollsumman fördelar fria kapitel proportionellt i hela euro och sedan enligt största rest (Hamilton). Närmaste budget minimerar summan av absoluta skillnader i euro per huvudtitel och inkomstklass.',
    'Balance = revenue excluding net borrowing − spending. The change compares balances against the selected year’s official budget. Balancing scales all spending except debt service. Zero-sum mode distributes whole euros proportionally across unlocked chapters, then assigns spare euros by largest remainder (Hamilton). The closest budget minimises the sum of absolute euro differences across main spending and income titles.');
  root.innerHTML = `<div class="page civic-tools budget-game">
    <header class="page-head"><div><h1>${L('Budjettikokeilu','Budgetlaboratorium','Budget sandbox')}</h1>
      <p class="lead">${L('Mihin Suomen rahat menevät? Valitse kartasta kohde ja muuta sen rahoitusta.','Vart går Finlands pengar? Välj ett område på kartan och ändra finansieringen.','Where does Finland’s money go? Select a tile and change its funding.')}</p>
      <a href="#/games/budget-challenge">${L('Kokeile budjettihaastetta','Prova budgetutmaningen','Try the Budget Challenge')} →</a></div>
      ${methodology(lang, `<p>${method}</p><p>${L(
        'Samat vuoden 2025 jakajat kaikille vuosille. Edellisen kauden vertailu skaalaa vuoden 2023 alkuperäiset pääluokat vuoden 2025 hintatasoon (× 1,016 × 1,003) ja jakaa ne vastaaville luvuille. Vuosi 2026 on nimellishintainen. Malli ei ennusta käyttäytymistä. Aineistossa ei ole kattavia puolueiden vaihtoehtobudjetteja.',
        'Samma divisorer från 2025 för alla år. Föregående periods ursprungliga huvudtitlar för 2023 i 2025 års priser (× 1,016 × 1,003) fördelas på motsvarande kapitel. År 2026 är nominellt. Inga beteendeeffekter ingår. Fullständiga skuggbudgetar saknas.',
        'All years use 2025 denominators. The previous term preset maps original 2023 titles at 2025 prices (× 1.016 × 1.003) onto matching chapters. 2026 remains nominal. No behavioural effects are modelled. This dataset lacks full party shadow budgets.')}</p>
        <a href="https://stat.fi/fi/julkaisu/cmg6f46k91y0e07w0qtdt6yl7">5 652 881 ${L('asukasta','invånare','residents')}</a> ·
        <a href="https://stat.fi/fi/julkaisu/cmg588l0bq4h007w0ctk8hsdq">2 870 000 ${L('asuntokuntaa','hushåll','households')} × 12</a> ·
        <a href="https://stat.fi/fi/indikaattori/inflaatio">${L('Inflaatio','Inflation','CPI')}</a>`, snapshot.metadata?.generatedAt)}
    </header>
    ${invalid ? `<p role="alert">${L('Virheellinen kuitti. Näytetään virallinen budjetti.','Ogiltigt kvitto. Officiell budget visas.','Invalid receipt. Showing the official budget.')}</p>` : ''}
    <div class="sb-row sb-tools">
      <label>${L('Vuosi','År','Year')} <select data-game-year>${years.map(y => `<option ${y === year ? 'selected' : ''}>${y.year}</option>`).join('')}</select></label>
      <div class="sb-row" role="group" aria-label="${L('Yksikkö','Enhet','Unit')}">${unitBar}</div>
      <button data-jump>${receipt} ↓</button>
    </div>
    <div data-tax hidden>
      <div class="sb-row"><label>${L('Bruttotulot €/kk','Bruttoinkomst €/mån','Gross income €/mo')} <input type="number" min="0" max="1000000" data-gross value="${draft.gross ?? ''}" placeholder="3000"></label>
      <label>${L('Oletettu veroaste','Antagen skattesats','Assumed tax rate')} % <input type="number" min="0" max="100" data-rate value="${draft.rate ?? 20}"></label></div>
      <p>${L('Arvio vuodessa = brutto × 12 × veroaste × osuus menoista. Kokeile omalla veroasteella. Tulotietoja ei jaeta.','Årsestimat = brutto × 12 × skattesats × andel av utgifterna. Pröva din egen skattesats. Inkomst delas inte.','Annual illustration = gross × 12 × assumed rate × spending share. Try your own rate. Income stays private.')}</p>
    </div>
    <div class="sb-hud">${[spending, revenue, balance, delta].map((label, i) =>
      `<div><span>${label}</span><strong data-game-${['spending','revenue','balance','delta'][i]}></strong></div>`).join('')}</div>
    <div class="sb-row sb-presets">
      <button data-preset="official" data-game-reset>${L('Virallinen budjetti','Officiell budget','Official budget')}</button>
      ${old ? `<button data-preset="previous">${L('Edellinen kausi · 2023 vuoden 2025 hinnoin','Förra perioden · 2023 i 2025 års priser','Previous term · 2023 at 2025 prices')}</button>` : ''}
      <button data-preset="zero">${L('Nolla-alijäämä','Nollunderskott','Zero deficit')}</button>
      <label><input type="checkbox" data-strict> ${L('Pidä menot vakiona','Håll utgifterna fasta','Strict zero-sum')}</label>
    </div>
    <section class="sb-overview">
      <div><h2>${revenue} → ${spending}</h2><div class="sb-income"></div>
        <div class="sb-map" role="group" aria-label="${spending}"></div>
        <details class="sb-small"><summary>${L('Pienet kohteet kartalla','Små poster på kartan','Small items on the map')}</summary>
          <div class="sb-row" data-small-items></div></details></div>
      <div class="sb-editor"><label>${L('Muokkaa kohdetta','Ändra post','Edit item')} <select data-focus></select></label>
        <div data-inspector></div><p data-funding></p>
        <a data-game-budget>${L('Tutki lähdeaineistoa','Utforska källan','Explore source data')} →</a></div>
    </section>
    <p role="status" data-announcement class="sr-status"></p>
    <section class="sb-main"><h2>${L('Kaikki määrärahat ja tulot','Alla anslag och inkomster','All appropriations and revenue')}</h2>
      <p>${L('Avaa pääluokan luvut ja säädä niitä erikseen. Lukitut kohteet pysyvät ennallaan, kun säädät muita.','Öppna huvudtiteln för att justera kapitel. Låsta poster förblir oförändrade.','Expand a title to adjust individual chapters. Locked items stay fixed as you adjust others.')}</p>
      <div data-domains></div></section>
    <section class="sb-receipt" tabindex="-1"><h2>${receipt}</h2><div data-receipt></div>
      <div class="sb-row"><button data-download>${L('Lataa kuva','Ladda ner bild','Download image')} ↓</button>
      <button data-copy-budget-link>${L('Kopioi jakolinkki','Kopiera delningslänk','Copy share link')}</button>
      <span role="status" data-copy></span><input data-link hidden readonly aria-label="URL"></div></section>
  </div>`;


  // The unfeatured portion of a title is its own editable tile.
  const parts = code => model.rows.filter(row => code.endsWith('*')
    ? row.title === code.slice(0,2) && !labels[row.code] : row.code.startsWith(code));
  const amount = code => totalOf(model.values, parts(code));
  const name = code => code.endsWith('*') ? L(...labels[code.slice(0,2)]) + L(' · muut',' · övrigt',' · other')
    : labels[code] ? L(...labels[code]) : parts(code)[0]?.name?.[lang] || parts(code)[0]?.name?.fi || L('Muut','Övrigt','Other');
  const control = code => `<div class="sb-slider" data-code="${code}">
    <label>${e(name(code))}<input data-adjust="${code}" type="range" min="0" step="1"></label>
    <div><output></output><label><input type="checkbox" data-lock="${code}" aria-label="${e(name(code))} · ${L('Lukitse','Lås','Lock')}"> ${L('Lukitse','Lås','Lock')}</label></div>
    </div>`;
  let titles, tiles, lines;
  const map = get('.sb-map');
  let chartWidth = map.clientWidth, chartHeight = map.clientHeight;
  function inspect(code) {
    draft.focus = code;
    get('[data-focus]').value = code;
    get('[data-inspector]').innerHTML = control(code);
    const type = parts(code)[0].revenue ? 'income' : 'expense';
    get('[data-game-budget]').href = `#/budget/${year.year}/${type}/${code.slice(0,2)}${code.length === 4 ? '/' + code : ''}`;
  }
  function draw() {
    draft.model = model;
    get('[data-strict]').checked = model.strict;
    titles = [...new Set(model.rows.map(row => row.title))];
    get('[data-focus]').innerHTML = titles.map(code => `<optgroup label="${e(name(code))}">${[code,...(parts(code).some(r => labels[r.code]) ? [code+'*'] : []),...parts(code).map(r => r.code)].map(id =>
      `<option value="${id}">${e(name(id))}</option>`).join('')}</optgroup>`).join('');
    inspect(parts(draft.focus).length ? draft.focus : '28');
    get('[data-domains]').innerHTML = groups.map(([codes, label], index) =>
      `<details class="sb-domain"><summary><i style="background:${palette[index]}"></i>${label}<b data-group="${codes}"></b></summary>${
        codes.split(' ').map(code => `<div class="sb-title">${control(code)}
          <details><summary>${L('Luvut ja momentit','Kapitel och moment','Chapters and items')} · ${parts(code).length}</summary>
          ${parts(code).map(row => `<div class="sb-chapter">${control(row.code)}
            ${sourceChip(lang, `<a href="#/budget/${year.year}/${row.revenue ? 'income' : 'expense'}/${code}/${row.code}">Valtiokonttori · ${row.code} ↗</a>
              ${(row.children || []).map(item => `<p lang="fi">${e(item.name?.fi)} <b data-official="${item.budget}"></b></p>`).join('')}`)}</div>`).join('')}</details></div>`).join('')
      }</details>`).join('');
    // Subdivide the largest titles to expose SOTE, pensions, culture and development aid.
    tiles = titles.filter(code => !parts(code)[0].revenue).flatMap(code => {
      const featured = parts(code).filter(r => labels[r.code]);
      const remainder = parts(code).filter(r => !labels[r.code]);
      const color = palette[groups.findIndex(([ids]) => ids.split(' ').includes(code))];
      return [...featured.map(r => ({ code: r.code, rows: [r], color })),
        { code: featured.length ? code + '*' : code, rows: remainder, color }];
    });
    update();
  }
  function update() {
    const result = budgetResult(model);
    const gross = Math.max(0,Math.min(1e6,Number(get('[data-gross]').value || 3000)));
    const rate = Math.max(0,Math.min(100,Number(get('[data-rate]').value)));
    const factor = [1e-9,1/POPULATION,1/HOUSEHOLDS/12,result.spending ? gross * 12 * rate / 100 / result.spending : 0][draft.unit];
    const money = (value, signed = false) => {
      const v = value * factor;
      return (signed && v > 0 ? '+' : '') + (Math.abs(v) < 1 ? precise : number).format(v) + ' ' + (draft.unit ? '€' : units[0]);
    };
    get('[data-tax]').hidden = draft.unit !== 3;
    all('[data-unit]').forEach(button => button.setAttribute('aria-pressed', Number(button.dataset.unit) === draft.unit));
    for (const [key, value] of Object.entries(result)) get(`[data-game-${key}]`).textContent = money(value, key === 'delta');
    get('[data-game-balance]').dataset.tone = result.balance >= 0 ? 'up' : result.balance >= -result.spending * .05 ? 'mid' : 'low';
    get('[data-funding]').textContent = result.spending ?
      `${number.format(result.revenue / result.spending * 100)} % ${L('menoista katetaan tuloilla ilman lainanottoa.','av utgifterna täcks av inkomster utan lån.','of spending covered by revenue excluding borrowing.')}` : '—';
    const funding = Math.max(result.spending,result.revenue,1);
    const smallItems = [];
    // Keep proportional areas exact. Give tiny targets a full-size control in the key.
    const tile = (code, hint, style, width, height, contents) => {
      const small = width < 90 || height < 72;
      if (small) {
        const number = smallItems.length + 1;
        smallItems.push(`<button data-select-tile="${code}"><strong>${number}</strong> ${hint}</button>`);
        contents = `<b class="sb-number" aria-hidden="true">${number}</b>`;
      }
      if (width < 25 || height < 25) return `<i class="sb-tiny" aria-hidden="true" title="${hint}" style="${style}"></i>`;
      return `<button data-tile="${code}" title="${hint}" style="${style}" aria-label="${hint}">${contents}</button>`;
    };
    get('.sb-income').innerHTML = titles.filter(code => parts(code)[0].revenue).map((code,i) => {
      const fraction = amount(code) / funding;
      return tile(code, e(name(code)) + ' · ' + money(amount(code)), `width:${100*fraction}%;background:${palette[7-i]}`,
        chartWidth*fraction, 80, `<b>${e(name(code))}</b>`);
    }).join('') +
      (result.balance < 0 ? `<span title="${money(result.balance)}"><b>${L('Alijäämä','Underskott','Deficit')}</b></span>` : '');
    map.innerHTML = budgetTreemap(tiles, t => totalOf(model.values,t.rows),100,60).map(({ item, x,y,width,height,value }) => {
      const label = name(item.code);
      const hint = e(`${label} · ${money(value)} · ${number.format(100 * value / result.spending)} %`);
      return tile(item.rows.length === 1 ? item.rows[0].code : item.code, hint,
        `left:${x}%;top:${y/0.6}%;width:${width}%;height:${height/0.6}%;background:${item.color}`,
        width*chartWidth/100, height*chartHeight/60, `<span>${e(label)}</span><strong>${money(value)}</strong>`);
    }).join('');
    get('[data-small-items]').innerHTML = smallItems.join('');
    get('.sb-small').hidden = !smallItems.length;
    if (!draft.smallItemsInitialized && matchMedia('(max-width: 600px)').matches) get('.sb-small').open = true;
    draft.smallItemsInitialized = true;
    all('[data-code]').forEach(box => {
      const code = box.dataset.code, rows = parts(code);
      const value = amount(code), base = totalOf(model.base,rows);
      const input = box.querySelector('[data-adjust]'), lock = box.querySelector('[data-lock]');
      lock.checked = rows.every(r => model.locked.has(r.code));
      lock.indeterminate = !lock.checked && rows.some(r => model.locked.has(r.code));
      input.disabled = lock.checked;
      const max = Math.max(base * 2,value);
      input.max = max;
      input.step = Math.max(1, Math.round(base/1000));
      input.value = value;
      input.setAttribute('aria-valuetext',money(value));
      box.querySelector('output').textContent = money(value) + (value !== base ? ' (' + money(value - base,true) + ')' : '');
    });
    all('[data-group]').forEach(b => {
      b.textContent = money(b.dataset.group.split(' ').reduce((n,c) => n + amount(c), 0));
    });
    all('[data-official]').forEach(b => { b.textContent = money(Number(b.dataset.official)); });
    const changes = model.rows.map(r => ({ label: name(r.code), diff: model.values[r.code] - r.budget })).sort((a,b) => b.diff - a.diff);
    const nearest = benchmark(model, years);
    const biggest = rows => rows.map(row => [row.label, money(row.diff,true)]);
    lines = [[balance, money(result.balance)], [L('Suurimmat lisäykset','Största ökningar','Top increases'),''],
      ...biggest(changes.filter(r => r.diff > 0).slice(0,3)), [L('Suurimmat vähennykset','Största minskningar','Top cuts'),''],
      ...biggest(changes.filter(r => r.diff < 0).reverse().slice(0,3)),
      [L('Lähin eduskunnan budjetti','Närmaste riksdagsbudget','Nearest parliamentary budget'),String(nearest.year)]];
    get('[data-receipt]').innerHTML = `<p>${year.year} · ${units[draft.unit]}</p>` + lines.map(([label, value]) => value ?
      `<div>${e(label)} <b>${e(value)}</b></div>` : `<h3>${e(label)}</h3>`).join('');
    get('[data-copy]').textContent = '';
    get('[data-link]').hidden = true;
  }
  const page = get('.budget-game');
  page.oninput = ({ target }) => {
    if (target.dataset.adjust) adjust(model,target.dataset.adjust, Number(target.value),parts(target.dataset.adjust));
    else if (target.matches('[data-gross]')) draft.gross = target.value;
    else if (target.matches('[data-rate]')) draft.rate = target.value;
    else return;
    update();
  };
  page.onchange = ({ target }) => {
    if (target.matches('[data-game-year]')) {
      year = years.find(y => y.year === Number(target.value));
      model = budgetModel(year);
      draw();
      return;
    }
    if (target.dataset.lock) parts(target.dataset.lock).forEach(({code}) => target.checked ? model.locked.add(code) : model.locked.delete(code));
    if (target.matches('[data-strict]')) model.strict = target.checked;
    if (target.matches('[data-focus]')) inspect(target.value);
    update();
    get('[data-announcement]').textContent = balance + ' ' + get('[data-game-balance]').textContent;
  };
  page.onclick = async event => {
    const button = event.target.closest('button');
    if (!button) return;
    const { tile = button.dataset.selectTile, unit, preset } = button.dataset;
    if (preset) {
      model = preset === 'zero' ? balancedModel(year) : preset === 'previous' ? previousTerm(year,old) : budgetModel(year);
      draw();
    }
    if (unit !== undefined) {
      draft.unit = Number(unit);
      update();
    }
    if (tile) {
      inspect(tile);
      update();
      get('[data-inspector] input:not(:disabled)')?.focus();
    }
    if (button.matches('[data-jump]')) get('.sb-receipt').focus();
    if (button.matches('[data-copy-budget-link]')) {
      const url = new URL(sandboxLink(model),location.href).href;
      try {
        await navigator.clipboard.writeText(url);
        get('[data-copy]').textContent = L('Kopioitu','Kopierad','Copied');
      } catch {
        const input = get('[data-link]');
        input.hidden = false;
        input.value = url;
        input.select();
      }
    }
    if (button.matches('[data-download]')) {
      const canvas = document.createElement('canvas');
      canvas.width = 1240;
      canvas.height = 195 + lines.length * 74;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#f7f5ee'; ctx.fillRect(0,0,1240,canvas.height);
      ctx.fillStyle = '#143b53'; ctx.fillRect(0,0,1240,132);
      ctx.fillStyle = '#fff'; ctx.font = 'bold 43px sans-serif';
      ctx.fillText(`${receipt} · ${year.year} · ${units[draft.unit]}`,50,62);
      ctx.font = '25px sans-serif';
      ctx.fillText('Vahtikissa.fi  /  ' + L('Simulaatio','Simulering','Simulation') + '  /  Valtiokonttori',50,104);
      lines.forEach(([label,value],i) => {
        ctx.fillStyle = value ? '#16354a' : '#12624e';
        ctx.font = value ? '31px sans-serif' : 'bold 33px sans-serif';
        ctx.textAlign = 'left'; ctx.fillText(label,50,200 + i*74,795);
        ctx.textAlign = 'right'; ctx.fillText(value,1190,200 + i*74,320);
      });
      const link = document.createElement('a');
      link.download = 'vahtikissa-' + year.year + '.png';
      link.href = canvas.toDataURL();
      link.click();
    }
  };
  draw();
  const resize = new ResizeObserver(() => {
    if (!map.isConnected) return resize.disconnect();
    if (map.clientWidth === chartWidth && map.clientHeight === chartHeight) return;
    chartWidth = map.clientWidth;
    chartHeight = map.clientHeight;
    update();
  });
  resize.observe(map);
}
