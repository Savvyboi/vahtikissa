// Installation is optional. Reading the site must also work with storage blocked.
if (window.isSecureContext && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(error => {
    console.warn('Vahtikissa offline page unavailable', error);
  });
}

const button = document.querySelector('.install-app');
const instructions = document.querySelector('.install-ios');
const standalone = window.matchMedia('(display-mode: standalone)');
const ios = /iPhone|iPad|iPod/.test(navigator.userAgent)
  || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
let installPrompt;
let installed = false;

function updateInstallControls() {
  const hidden = installed || standalone.matches || navigator.standalone || !window.isSecureContext;
  button.hidden = hidden || !installPrompt;
  instructions.hidden = hidden || !ios || Boolean(installPrompt);
}

window.addEventListener('beforeinstallprompt', event => {
  event.preventDefault();
  installPrompt = event;
  updateInstallControls();
});

button.addEventListener('click', async () => {
  if (!installPrompt) return;
  // Each browser prompt can only be used once, even after dismissal.
  const prompt = installPrompt;
  installPrompt = null;
  updateInstallControls();
  try {
    await prompt.prompt();
  } catch (error) {
    console.warn('Vahtikissa install prompt unavailable', error);
  }
});

window.addEventListener('appinstalled', () => {
  installed = true;
  installPrompt = null;
  updateInstallControls();
});
standalone.addEventListener('change', updateInstallControls);
updateInstallControls();
