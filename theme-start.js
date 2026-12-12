// Apply the saved palette before either the app or a standalone page paints.
(() => {
  let savedTheme;
  try { savedTheme = localStorage.getItem('vahtikissa-theme'); } catch {}
  const theme = savedTheme === 'forest' ? 'art' : savedTheme;
  const explicit = ['art', 'art-dark', 'brutalist', 'brutalist-dark', 'light', 'dark', 'dusk', 'contrast'].includes(theme);
  const prefersDark = matchMedia('(prefers-color-scheme: dark)');
  const apply = () => {
    document.documentElement.dataset.theme = explicit ? theme : prefersDark.matches ? 'art-dark' : 'art';
  };
  apply();
  // The interactive app manages subsequent theme changes itself.
  if (!explicit && document.currentScript.hasAttribute('data-follow-system')) {
    prefersDark.addEventListener('change', apply);
  }
})();
