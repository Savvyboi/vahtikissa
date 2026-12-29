import { selectSetting } from './browser-settings.mjs';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { chromium } from 'playwright';

const port = process.env.PWA_TEST_PORT || '4218';
const url = new URL(process.env.BROWSER_TEST_URL || `http://localhost:${port}/`);
const server = process.env.BROWSER_TEST_URL ? null : spawn(process.execPath, ['server.mjs'], {
  cwd: new URL('..', import.meta.url), env: { ...process.env, PORT: port },
  stdio: ['ignore', 'pipe', 'inherit'], windowsHide: true
});
let context;
try {
  if (server) await once(server.stdout, 'data');
  // Use an ephemeral regular profile because incognito mode disables installation.
  context = await chromium.launchPersistentContext('', {
    channel: process.env.BROWSER_CHANNEL || 'chromium', headless: true,
    viewport: { width: 390, height: 844 }, reducedMotion: 'reduce'
  });
  const page = context.pages()[0];
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const cdp = await context.newCDPSession(page);
  await page.goto(url.href);
  await page.waitForFunction(() => navigator.serviceWorker.controller);
  const { errors: manifestErrors, data, url: manifestURL } = await cdp.send('Page.getAppManifest');
  assert.deepEqual(manifestErrors, []);
  const manifest = JSON.parse(data);
  assert.equal(manifest.display, 'standalone');
  for (const key of ['id', 'start_url', 'scope']) assert.equal(new URL(manifest[key], manifestURL).href, url.href);
  for (const [size, purpose] of [[192, 'any'], [512, 'any'], [512, 'maskable']]) {
    const icon = manifest.icons.find(icon => icon.sizes === `${size}x${size}` && (icon.purpose || 'any') === purpose);
    assert.ok(icon, `Missing ${size}px ${purpose} icon`);
    const dimensions = await page.evaluate(async src => {
      const image = new Image();
      image.src = src;
      await image.decode();
      return [image.naturalWidth, image.naturalHeight];
    }, new URL(icon.src, manifestURL).href);
    assert.deepEqual(dimensions, [size, size]);
  }
  assert.deepEqual((await cdp.send('Page.getInstallabilityErrors')).installabilityErrors, []);
  const button = page.locator('.install-app');
  await button.waitFor();
  await selectSetting(page,'.language-select','en');
  assert.equal(await button.innerText(), 'Install Vahtikissa');
  // Exercise the one-use click path without installing anything on the test machine.
  await page.evaluate(() => {
    window.prompts = 0;
    const event = new Event('beforeinstallprompt', { cancelable: true });
    event.prompt = async () => { window.prompts++; };
    window.dispatchEvent(event);
  });
  await button.click();
  assert.equal(await page.evaluate(() => window.prompts), 1);
  assert.equal(await button.isVisible(), false);
  await page.evaluate(() => window.dispatchEvent(new Event('appinstalled')));
  assert.equal(await button.isVisible(), false);

  const cached = await page.evaluate(async () => {
    const names = (await caches.keys()).filter(name => name.startsWith('vahtikissa-offline-'));
    const cache = await caches.open(names[0]);
    return (await cache.keys()).map(request => request.url);
  });
  assert.deepEqual(cached, [new URL('offline.html', url).href]);
  const deepLink = new URL('?view=full#/votes', url).href;
  await context.setOffline(true);
  await page.goto(deepLink);
  assert.equal(await page.locator('h1').innerText(), 'Unable to connect');
  await context.setOffline(false);
  await page.getByRole('button', { name: 'Try again' }).click();
  await page.locator('main[data-route="#/votes"][aria-busy="false"] h1').waitFor();
  assert.equal(page.url(), deepLink);
  assert.equal(await page.locator('.load-error').count(), 0);

  // Simulate the iOS browser and home-screen states without a native prompt.
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'userAgent', { value: 'iPhone' });
    Object.defineProperty(navigator, 'standalone', { value: location.search === '?installed' });
    window.addEventListener('beforeinstallprompt', event => event.stopImmediatePropagation());
  });
  await page.goto(url.href);
  const ios = page.locator('.install-ios');
  await ios.locator('summary').click();
  assert.match(await ios.innerText(), /Add to Home Screen/);
  await selectSetting(page,'.language-select','sv');
  assert.match(await ios.innerText(), /Lägg till på hemskärmen/);
  await page.goto(new URL('?installed', url).href);
  assert.equal(await ios.isVisible(), false);
  assert.equal(await button.isVisible(), false);
  assert.deepEqual(errors, []);
  console.log('Manifest, launcher icons, install prompt and offline recovery passed.');
} finally {
  await context?.close();
  server?.kill();
}
