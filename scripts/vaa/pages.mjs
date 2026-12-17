import { readFile } from 'node:fs/promises';
import { SITE_URL } from '../../seo.js';
import { escapeHTML } from '../../app-utils.js';

const routes = [
  ['vaalikone/', 'Vaalikone', 'Vertaa vastauksiasi eduskunnan äänestyksiin vuosilta 2023–2026 tai kokeile kolmen puolueen vuoden 2023 vaaliohjelmiin perustuvaa vertailua.'],
  ['vaalikone/teot/', 'Tekojen vaalikone', 'Miten olisit äänestänyt? Vastaa 14 kysymykseen ja vertaa vastauksiasi kansanedustajien ja eduskuntaryhmien ääniin vuosilta 2023–2026.'],
  ['vaalikone/ohjelmat/', 'Sokea ohjelmakone', 'Valitse ehdotuksia kolmen puolueen vuoden 2023 vaaliohjelmista ennen kuin näet puolueiden nimet.'],
  ['vaalikone/menetelmat/', 'Vaalikoneen menetelmät ja lähteet', 'Tutustu äänestysvertailun pisteytykseen, vaaliohjelmien lähteisiin ja esikatselun rajauksiin.']
];

export async function vaaPages() {
  const template = await readFile(new URL('../../vaa/preview/index.html', import.meta.url), 'utf8');
  return new Map(routes.map(([path, label, description]) => {
    const url = SITE_URL + path;
    const title = label + ' (esikatselu) · Vahtikissa';
    const crumbs = [['Vahtikissa', SITE_URL], ['Vaalikone', SITE_URL + 'vaalikone/']];
    if (path !== 'vaalikone/') crumbs.push([label, url]);
    const schema = { '@context':'https://schema.org', '@graph':[
      { '@type':'WebPage', url, name:title, description, inLanguage:['fi','sv'] },
      { '@type':'BreadcrumbList', itemListElement:crumbs.map(([name,item],i) =>
        ({ '@type':'ListItem', position:i+1, name, item })) }
    ] };
    const html = template.replace('<meta name="robots" content="noindex, nofollow">', `<link rel="canonical" href="${url}">
  <meta name="description" content="${escapeHTML(description)}">
  <script type="application/ld+json">${JSON.stringify(schema)}</script>`)
      .replace('<title>Vaalikone · Vahtikissa</title>', '<title>' + escapeHTML(title) + '</title>');
    return [path,html];
  }));
}
