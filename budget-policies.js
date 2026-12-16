import { budgetModel, budgetResult } from './budget-model.js';

// Game assumptions, not official costings. Positive impact improves the annual balance.
export const policies = [
  ['110401', 500, 15, -5,
    ['Laajenna arvonlisäveron pohjaa','Bredda momsbasen','Broaden the VAT base'],
    ['Verotulot voivat kasvaa.','Skatteintäkterna kan öka.','This could raise tax revenue.'],
    ['Osa ostoksista voi kallistua.','Vissa inköp kan bli dyrare.','Some purchases could cost more.']],
  ['311077', 180, 8, -6,
    ['Siirrä väylähankkeita','Skjut upp trafikprojekt','Defer transport projects'],
    ['Lainaa tarvitaan tänä vuonna vähemmän.','Årets lånebehov minskar.','Borrowing needs fall this year.'],
    ['Hankkeiden hyödyt siirtyvät myöhemmäksi.','Nyttan av projekten fördröjs.','Benefits would arrive later.']],
  ['351052', -50, 3, 5,
    ['Lisää luonnonhoitoa','Utöka naturvården','Expand nature management'],
    ['Elinympäristöjä voidaan ennallistaa.','Livsmiljöer kan återställas.','Habitats could be restored.'],
    ['Hoitotyö sitoo rahaa myös tulevina vuosina.','Skötseln binder pengar även kommande år.','Ongoing upkeep needs future funding.']],
  ['110101', 400, 16, -4,
    ['Kiristä ansiotuloverotusta','Höj skatten på arbetsinkomster','Raise earned income tax'],
    ['Lisätuloilla voidaan turvata palveluita.','Mer inkomster kan trygga servicen.','The revenue could sustain services.'],
    ['Palkasta jää vähemmän käteen.','Nettolönen minskar.','Workers take home less pay.']],
  ['288931', 350, 21, -17,
    ['Vähennä hyvinvointialueiden rahoitusta','Minska finansieringen till välfärdsområdena','Cut wellbeing county funding'],
    ['Valtion menot pienenevät heti.','Statens utgifter minskar direkt.','State spending falls immediately.'],
    ['Hoitoon pääsy voi hidastua.','Vårdköerna kan bli längre.','Care waiting times could grow.']],
  ['294020', -60, 4, 7,
    ['Panosta korkeakoulujen yhteistyöhön','Satsa på högskolesamarbete','Invest in shared higher education projects'],
    ['Yhteiset palvelut voivat parantua.','Gemensamma tjänster kan förbättras.','Shared services could improve.'],
    ['Kustannukset syntyvät ennen hyötyjä.','Kostnaderna uppstår före nyttan.','Costs come before benefits.']],
  ['322040', 200, 9, -8,
    ['Vähennä innovaatioavustuksia','Minska innovationsstöden','Reduce innovation grants'],
    ['Vähemmän julkista rahaa sitoutuu yrityshankkeisiin.','Mindre offentliga medel binds i företagsprojekt.','Less public money is committed to company projects.'],
    ['Osa kokeiluista voi jäädä tekemättä.','Vissa försök kan utebli.','Some trials might never start.']],
  ['334060', 250, 18, -12,
    ['Rajoita kansaneläkkeen indeksikorotusta','Begränsa folkpensionens indexhöjning','Cap national pension indexation'],
    ['Eläkemenojen kasvu hidastuu.','Pensionsutgifterna växer långsammare.','Pension spending grows more slowly.'],
    ['Eläkeläisten ostovoima voi heikentyä.','Pensionärernas köpkraft kan minska.','Pensioners could lose purchasing power.']]
].map(([id, impact, friction, service, label, pro, con]) => ({id, impact, friction, service, label, pro, con}));

export const priorities = [
  ['288931', false, ['Suojaa sote-rahoitus','Skydda vårdfinansieringen','Protect care funding']],
  ['110101', false, ['Älä kiristä ansiotuloveroa','Höj inte inkomstskatten','No income tax rise']],
  ['351052', true, ['Lisää luonnonhoitoa','Utöka naturvården','Expand nature management']],
  ['294020', true, ['Tue korkeakouluja','Stöd högskolorna','Invest in higher education']],
  ['311077', false, ['Pidä väylähankkeet aikataulussa','Håll trafikprojekt i tid','Keep transport projects on schedule']],
  ['334060', false, ['Suojaa kansaneläke','Skydda folkpensionen','Protect national pensions']]
];

export const target = 500;
export const shockCost = 200;

export function challengeResult(year, { goals, choices, shock }) {
  const model = budgetModel(year);
  let friction = 0, service = 70;
  for (const policy of policies.filter(p => choices.has(p.id))) {
    const code = policy.id.slice(0,4);
    model.values[code] += policy.impact * 1e6 * (code.startsWith('1') ? 1 : -1);
    friction += policy.friction;
    service += policy.service;
  }
  if (shock) model.values['3601'] += shockCost * 1e6;
  const { balance, delta } = budgetResult(model);
  const confidence = Math.max(0, 100 - friction);
  const passed = priorities.filter(([id, required]) => goals.has(id) && choices.has(id) === required);
  const won = shock && choices.size >= 3 && delta >= target*1e6 && confidence >= 50 && passed.length === goals.size;
  return { model, balance, gain: delta/1e6, confidence, service, passed, won };
}
