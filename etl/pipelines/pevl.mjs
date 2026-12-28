import { normalizeMatterId } from '../lib/normalize.mjs';

export const pdf = id => {
  if (!/^EDK-\d{4}-AK-\d+$/u.test(id)) throw new Error('Invalid Eduskunta document ID ' + id);
  return 'https://api.eduskunta.fi/api/v1/asiakirjat/edktunnus/' + id + '/pdf';
};

const compact = value => String(value || '').replace(/\s+/gu, ' ').trim();

export function conclusion(text, xml = '') {
  // A dissent can repeat the heading. Only read the committee's first proposal.
  const proposal = text?.split(/^VALIOKUNNAN (?:PÄÄTÖSESITYS|LAUSUNTO)\s*$/mu)[1];
  if (proposal) return proposal.split(/Helsingissä|Asian ratkaisevaan käsittelyyn|ERIÄVÄ MIELIPIDE|VASTALAUSE/iu)[0].trim();
  const decision = xml.match(/<(?:\w+:)?PaatosToimenpide\b[^>]*>([\s\S]*?)<\/(?:\w+:)?PaatosToimenpide>/u);
  return compact(decision?.[1].replace(/<[^>]+>/gu, ' ').replaceAll('&amp;', '&').replace(/\s+([.,])/gu, '$1'));
}

export function citedSections(text) {
  const cited = new Set();
  for (const match of text.matchAll(/\bperustuslain\s+((?:\d{1,3}\s*(?:,|ja|sekä|tai)\s*)*\d{1,3})\s*§/giu)) {
    for (const number of match[1].match(/\d+/gu)) if (Number(number) > 0 && Number(number) <= 131) cited.add(Number(number));
  }
  return [...cited].sort((a,b) => a - b).map(n => n + ' §');
}

export function classifyStatement(text, xml) {
  const ponsi_excerpt = conclusion(text, xml);
  const operative = compact(ponsi_excerpt);
  const reasons = compact(text.split(/^VALIOKUNNAN (?:PÄÄTÖSESITYS|LAUSUNTO)\s*$/mu)[0].split(/VALIOKUNNAN PERUSTELUT/iu).at(-1));
  const evidence = { ponsi_excerpt, cited_sections: citedSections(reasons + ' ' + operative) };
  // References to earlier opinions in the reasoning cannot impose a condition.
  if (/\b(?:jos|mikäli|edellyttäen)\b|ei (?:.{0,60} )?voida käsitellä|voidaan käsitellä (?:.{0,80} )?perustuslain\s*(?:73|87)\s*§(?:ssä)? säädetyssä järjestyksessä|perustuslain\s*(?:73|87)\s*§.{0,80}(?:säädetyssä järjestyksessä|poikkeuslakina)|^perustuslain\s*(?:73|87)\s*§$|koske(?:e|vat) perustuslakia|kahde[n]? kolmasosan|kaksi kolmasosaa/iu.test(operative)) {
    return { ...evidence, severity: 'CONSTITUTIONAL_CONFLICT' };
  }
  if (!/voidaan käsitellä (?:.{0,80} )?tavallis(?:en|essa) lain säätämisjärjestyksessä/iu.test(operative)) {
    return { ...evidence, severity: 'UNCLASSIFIED' };
  }
  const recommendation = /(?:syytä|tulisi|tulee|olisi perusteltua|on tarpeen) (?:[\p{L}-]+ ){0,3}(?:muuttaa|täsmentää|poistaa|täydentää|korjata|tarkistaa|selkeyttää|rajata|lisätä|tarkentaa|säätää laissa|sitoa|selkiyttämiseen)(?!\p{L})/iu.exec(reasons);
  if (!recommendation || /(?:ei ole|ei ollut) $/iu.test(reasons.slice(0, recommendation.index))) return { ...evidence, severity: 'NO_REMARKS' };
  const previous = reasons.lastIndexOf('. ', recommendation.index);
  const start = Math.max(previous < 0 ? 0 : previous + 2, recommendation.index - 110);
  const end = reasons.indexOf('. ', recommendation.index);
  return { ...evidence, severity: 'RECOMMENDED_CHANGES',
    recommendation: reasons.slice(start, Math.min(end < 0 ? reasons.length : end + 1, recommendation.index + 180)) };
}

export function buildPevl(documents, bills, decisions) {
  const byId = new Map(bills.map(bill => [bill.eduskuntatunnus.fi, bill]));
  const rows = [];
  for (const doc of documents) {
    const he_id = normalizeMatterId(doc.vireilletuloEduskuntatunnus);
    if (!he_id?.startsWith('HE ')) continue;
    const bill = byId.get(he_id);
    rows.push({
      pevl_id: normalizeMatterId(doc.eduskuntatunnus), he_id, he_title: bill?.nimeke.fi || doc.nimeketeksti,
      ministry: bill?.antaja?.fi || '', date: doc.laadintapvm, document_url: pdf(doc.edktunnus),
      ...classifyStatement(doc.fullText || '', decisions.get(doc.edktunnus))
    });
  }
  return rows.sort((a,b) => b.date.localeCompare(a.date) || b.pevl_id.localeCompare(a.pevl_id, 'fi', { numeric: true }));
}
