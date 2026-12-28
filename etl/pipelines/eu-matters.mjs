import { conclusion, pdf } from './pevl.mjs';

export function eurLex(reference) {
  if (/^3\d{4}[LR]\d{4}$/u.test(reference)) return 'https://eur-lex.europa.eu/legal-content/FI/TXT/?uri=CELEX:' + reference;
  const match = /^(?:[DA]\s*\/\s*)?(Direktiivi(?:n|ä|llä)?|Asetu(?:s|ksen|sta|ksella))\s+(?:\((?:EU|EY|ETY)\)\s*)?(?:N:o\s*)?(\d{1,4})\/(\d{1,4})(?:\/(?:EU|EY|ETY))?$/iu.exec(reference.trim());
  if (!match) return null;
  let [, type, year, number] = match;
  const directive = /^d/iu.test(type);
  if (directive && /^(?:[6-9]\d)$/u.test(year) && /\/(?:EY|ETY)$/iu.test(reference)) year = '19' + year;
  // Modern regulation numbers may themselves resemble years (2018/1999).
  const modern = Number(year) >= 2015 && Number(year) <= new Date().getFullYear() && !/N:o/iu.test(reference);
  if (!directive && !modern && Number(number) >= 1958 && Number(number) < 2015) [year, number] = [number, year];
  if (!/^(?:19[5-9]\d|20\d\d)$/u.test(year) || !Number(number)) return null;
  return 'https://eur-lex.europa.eu/legal-content/FI/TXT/?uri=CELEX:3' + year + (directive ? 'L' : 'R') + number.padStart(4,'0');
}

const refs = item => (item.euViittaukset?.fi || []).map(x => x.eduskuntatunnus?.trim()).filter(Boolean);

function implementation(sentence) {
  if (!/direktiiv|(?:unionin|EU:n|EU-)\s*asetu(?:s|k|st)|\basetu(?:s|sta|ksen)\s*\((?:EU|EY)\)|Euroopan parlamentin ja neuvoston .{1,260}asetuksia täydennettäisiin/iu.test(sentence)) return false;
  if (/ei edellytä|ei ole tarpeen|ei (?:panna|pantaisi)|jo aiemmin|on (?:jo )?pantu täytäntöön|seuraamusten täytäntöönpanoa varten/iu.test(sentence)) return false;
  return /(?:panna(?:an)?|pantaisiin|pantava(?:ksi|n)?|panemalla) (?:[\p{L}-]+ ){0,3}täytäntöön|täytäntöön ?pan(?!ovalmiu|opäätö|osäädö)|toimeenpan|täydennet(?:täisiin|ään)|soveltamisen edellyttäm|täydentävät kansalliset säännökset|kansallisella voimaansaattamisella|implementoimi|edellyttämät muutokset kansalliseen/iu.test(sentence);
}

// Some exports begin with the reasoning, or reserve the explicit goal for
// a later chapter. Require a present-tense statement about this proposal.
function statedGoal(text) {
  for (const paragraph of text.split('\n')) {
    // Some bills implement a specific article without mentioning the
    // directive in the general summary. Require an explicit provision.
    if (/direktiiv/iu.test(paragraph) && /täytäntöön|toimeenpannaan/iu.test(paragraph)) {
      for (const sentence of paragraph.trim().split(/(?<=[.!?])\s+(?=\p{Lu})/u)) {
        if (/^(?:Säännöks(?:ellä|illä)|Momentilla|Pykälän \d+(?: ja \d+)? momentilla|Säännös|Säännökset vastaisivat .{1,75} ja niillä) (?:pantaisiin (?:osaltaan |kansallisesti )?täytäntöön|panisi täytäntöön|toimeenpannaan|pannaan täytäntöön) .{0,180}direktiiv/iu.test(sentence)) return sentence;
      }
    }
    if (!/esityksellä|esityksen (?:tarkoituksena|tavoitteena)|on tarkoitus toimeenpanna/iu.test(paragraph)) continue;
    for (const sentence of paragraph.trim().split(/(?<=[.!?])\s+(?=\p{Lu})/u)) {
      if (/^(?:lisäksi )?(?:tällä |hallituksen |tämän )?(?:on tarkoitus toimeenpanna |esityksen (?:tarkoituksena|tavoitteena) on |esityksellä (?:panna|pantaisiin|täydennetään|ehdotetaan|täytäntöönpan|on tarkoitus|parannetaan))/iu.test(sentence)
          && /direktiiv|asetuk/iu.test(sentence)
          && /täytäntöön|toimeenpanna (?:osittain )?(?:Euroopan|direktiivi|asetus)/iu.test(sentence)
          && implementation(sentence)) return sentence.replace(/\s+/gu,' ');
    }
  }
}

export function classifyEu(bill, text = '') {
  const title = bill.nimeke.fi;
  const terms = (bill.asiasanat?.fi || []).map(x => x.aiheteksti);
  const excerpt = (text.split(/ESITYKSEN PÄÄASIALLINEN SISÄLTÖ/iu)[1] || text).split(/\n\s*(?:PERUSTELUT|SISÄLLYS)/iu)[0].slice(0,9000);
  const noSummary = /^PERUSTELUT/iu.test(excerpt) || /vuoden \d{4} (?:\p{L}+ )?(?:lisä)?talousarvio/iu.test(title);
  const summary = (title + '. ' + (noSummary ? '' : excerpt)).replace(/\s+/gu, ' ');
  const evidence = /direktiivin täytäntöönpano ei edellytä lainsäädäntömuutoksia/iu.test(summary) ? undefined :
    summary.split(/(?<=[.!?])\s+(?=\p{Lu})/u).find(implementation) || statedGoal(text);
  const references = new Set(refs(bill).filter(s => /direktiivi|asetus|^3\d{4}[LR]\d+/iu.test(s)));
  const cited = title + ' ' + excerpt + ' ' + (evidence || '');
  const numbered = /(?:direktiivi(?:n|ä|llä)?|asetu(?:s|ksen|sta|ksella))\s+(?:\((?:EU|EY)\)\s*(?:N:o\s*)?\d{1,4}\/\d{1,4}\b|\d{1,4}\/\d{1,4}\/(?:EU|EY|ETY)\b)|\b3\d{4}[LR]\d{4}\b/giu;
  for (const match of cited.matchAll(numbered)) references.add(match[0]);
  if (!evidence && !references.size && !terms.some(t => ['EU-direktiivit','EU-asetukset'].includes(t))
      && !/direktiiv|\((?:EU|EY)\)\s*\d{4}\/\d+|\basetus(?:ta|n)?\s*\((?:EU|EY)\)|EU-asetu(?:s|k|st)/iu.test(summary)) return null;
  let reference_note;
  if (bill.eduskuntatunnus.fi === 'HE 52/2025 vp' && references.delete('D / Direktiivi 2023/2131')) {
    // https://eur-lex.europa.eu/eli/dir/2023/2123/oj/eng
    references.add('D / Direktiivi 2023/2123');
    reference_note = 'Eduskunnan direktiiviviite 2023/2131 on korjattu EUR-Lexin mukaan. Asetuksen numero on 2023/2131.';
  }
  if (evidence && ![...references].some(eurLex)) {
    // A reference in the reasoning can be contextual. Never let it
    // determine the implementation flag or imply it is the target act.
    for (const match of text.matchAll(numbered)) if (eurLex(match[0])) references.add(match[0]);
    if (references.size) reference_note = 'Viitteet on poimittu esityksen tekstistä. Mukana voi olla myös taustasäädöksiä.';
  }
  const uniqueReferences = [...new Map([...references].map(ref=>[eurLex(ref) || ref,ref])).values()];
  return { he_id: bill.eduskuntatunnus.fi, he_title: title, ministry: bill.antaja?.fi, date: bill.laadintapvm.fi,
    eu_origin: !!evidence, evidence: evidence?.slice(0, 620), eu_references: uniqueReferences, reference_note,
    keywords: terms.filter(t => ['EU-direktiivit','EU-asetukset'].includes(t)) };
}

export function buildEurope(matters, positions, bills, texts, xml = new Map()) {
  const documents = new Map(texts.map(d => [d.eduskuntatunnus,d.fullText]));
  const statements = Map.groupBy(positions, d => d.vireilletuloEduskuntatunnus);
  const tags = bills.map(b => classifyEu(b, documents.get(b.eduskuntatunnus.fi) || '')).filter(Boolean);
  const cases = matters.map(item => {
    const id = item.eduskuntatunnus.fi;
    const hearings = item.kasittelyt.fi.filter(row => row.valiokunta?.tunnus === 'SUV01');
    const linked = new Set(item.keskeisetAsiakirjat.fi.map(r => r.edktunnus));
    const direct = new Set((statements.get(id) || []).map(d => d.edktunnus));
    const decisions = positions.filter(d => linked.has(d.edktunnus) || direct.has(d.edktunnus)).map(d => ({
      id: d.eduskuntatunnus, url: pdf(d.edktunnus), date: d.laadintapvm,
      text: conclusion(d.fullText || '', xml.get(d.edktunnus)).slice(0, 900)
    }));
    return { matter_id: id, type: id.split(' ')[0], title: item.nimeke.fi, ministry: item.antaja?.fi || '',
      date: item.laadintapvm.fi, eu_references: refs(item), grand_committee: !!(hearings.length || decisions.length), decisions };
  });
  const links = Object.fromEntries([...cases, ...tags].flatMap(row => row.eu_references)
    .map(ref => [ref, eurLex(ref)]).filter(([, url]) => url));
  return { cases, tags, links };
}
