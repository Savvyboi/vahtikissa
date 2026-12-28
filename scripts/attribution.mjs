const localized = (lang, fi, sv, en) => lang === 'sv' ? sv : lang === 'en' ? en : fi;

export const ccBy = 'https://creativecommons.org/licenses/by/4.0/';
export const credits = {
  parliament: { name: 'Eduskunta', source: 'https://api.eduskunta.fi/', terms: 'https://www.eduskunta.fi/fi/tietoa-sivustosta/kayttoehdot-ja-kayttosaannot' },
  register: { name: 'Valtiontalouden tarkastusvirasto · Avoimuusrekisteri', source: 'https://public.api.avoimuusrekisteri.fi/', license: ccBy },
  ministry: { name: 'Valtioneuvoston kanslia · Hankeikkuna', source: 'https://api.hankeikkuna.fi/', license: ccBy },
  treasury: { name: 'Valtiokonttori', source: 'https://avoindata.tutkihallintoa.fi/api-details#api=valtiontalous', license: ccBy },
  statistics: { name: 'Tilastokeskus', source: 'https://pxdata.stat.fi/', license: ccBy }
};

export function sourceCredits(lang, ids) {
  const modified = localized(lang, 'Vahtikissa on koonnut ja muokannut aineistoa.', 'Vaktkatt har sammanställt och bearbetat materialet.', 'Vahtikissa compiled and adapted the data.');
  const sources = ids.map(id => {
    const { name, source, terms, license } = credits[id];
    const rights = license ? `<a href="${license}" rel="license">CC BY 4.0</a>`
      : terms ? `<a href="${terms}">${localized(lang, 'Käyttöehdot', 'Villkor', 'Terms')}</a>` : '';
    return `<a href="${source}">${name}</a>${rights ? ' · ' + rights : ''}`;
  });
  return `<p class="source-credits">${sources.join(' · ')}. ${modified}</p>`;
}
