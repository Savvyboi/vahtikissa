// On narrow screens the language and theme settings live in the navigation drawer.
export async function selectSetting(page, selector, value) {
  const field = page.locator(selector);
  const drawer = page.locator('.menu-button');
  const open = !await field.isVisible();
  if (open) await drawer.click();
  await field.selectOption(value);
  if (open && await drawer.getAttribute('aria-expanded') === 'true') await drawer.click();
}
