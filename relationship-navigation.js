const labels = {
  fi: ['Verkostonäkymät', 'Verkostot', 'Laaja verkostokartta', 'Äänestykset & puheet'],
  sv: ['Nätverksvyer', 'Nätverk', 'Utökad nätverkskarta', 'Omröstningar & anföranden'],
  en: ['Network views', 'Dashboard', 'Advanced network map', 'Voting & speeches']
};

export function relationshipNavigation(lang = 'fi', active = 'dashboard') {
  const [label, overview, map, analysis] = labels[lang] || labels.fi;
  const link = (id, name, suffix = '') =>
    `<a href="#/relationships${suffix}"${active === id ? ' aria-current="page"' : ''}>${name}</a>`;
  return `<nav class="relationship-subnav" aria-label="${label}">
    ${link('dashboard', overview)}
    ${link('map', map, '?feature=transparency')}
    ${link('analysis', analysis, '?feature=vote-neighbours')}
  </nav>`;
}
