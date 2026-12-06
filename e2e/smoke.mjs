import { mkdirSync } from 'node:fs';
import { fail, launch } from './browser.mjs';

/**
 * Drives the whole app in a phone-sized Chromium: adding supplements with
 * stock, ticking doses, editing past days from both Today and History, a
 * refill, and a backup round trip — in both colour schemes. Expects
 * `npm run dev` to be running.
 */
const BASE = process.env.APP_URL ?? 'http://localhost:5173/';
const OUT = process.argv[2] ?? 'e2e/screenshots';
mkdirSync(OUT, { recursive: true });

const browser = await launch();

async function run(scheme) {
  const context = await browser.newContext({
    viewport: { width: 400, height: 860 },
    deviceScaleFactor: 2,
    colorScheme: scheme,
    isMobile: true,
    hasTouch: true,
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  const shot = (name) => page.screenshot({ path: `${OUT}/${name}-${scheme}.png` });
  const names = () => page.locator('.dose__name').allTextContents();

  await page.goto(BASE, { waitUntil: 'networkidle' });
  await page.getByText('Nothing to track yet').waitFor();
  await shot('01-empty');

  // --- daily, counted supply, two per dose; tracking started a week ago ---
  await page.getByRole('button', { name: 'Add a supplement' }).click();
  await page.locator('#supp-name').fill('Magnesium glycinate');
  await page.locator('#supp-dose').fill('200 mg');
  await page.getByRole('button', { name: 'More units per dose' }).click();
  const weekAgo = await page.evaluate(() => {
    const d = new Date(); d.setDate(d.getDate() - 7);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  });
  await page.locator('input[type=date]').fill(weekAgo);
  await page.locator('.switch').check();
  await page.locator('#supp-count').fill('20');
  await shot('02-form');
  await page.getByRole('button', { name: 'Add supplement' }).click();

  // --- every second day ---
  await page.getByRole('link', { name: 'Supplements' }).click();
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await page.locator('#supp-name').fill('Iron');
  await page.getByRole('radio', { name: 'Every N days' }).click();
  await page.getByText('Every second day').waitFor();
  await page.getByRole('button', { name: 'Add supplement' }).click();

  // --- daily, low stock ---
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await page.locator('#supp-name').fill('Vitamin D3');
  await page.locator('#supp-dose').fill('5000 IU');
  await page.locator('.switch').check();
  await page.locator('#supp-count').fill('3');
  await page.getByRole('button', { name: 'Add supplement' }).click();
  await page.locator('.tab__badge').waitFor();
  await shot('03-supplements');

  // --- today ---
  await page.getByRole('link', { name: 'Today' }).click();
  await page.locator('.alert').first().waitFor();
  const today = await names();
  if (!today.includes('Magnesium glycinate') || !today.includes('Vitamin D3')) fail(`today list: ${today}`);
  await page.getByRole('checkbox', { name: /Magnesium/ }).click();
  await page.getByRole('checkbox', { name: /Magnesium/ }).and(page.locator('[aria-checked=true]')).waitFor();
  const stockText = await page.getByRole('checkbox', { name: /Magnesium/ }).locator('.dose__stock').textContent();
  if (!stockText?.includes('18 left')) fail(`stock after one dose of 2: "${stockText}"`);
  await page.waitForTimeout(500);
  await shot('04-today');

  // --- edit a past day from the week strip ---
  await page.getByRole('button', { name: 'Previous week' }).click();
  await page.getByText('Editing a past day').waitFor();
  await page.getByRole('checkbox', { name: /Magnesium/ }).click();
  await page.getByRole('checkbox', { name: /Magnesium/ }).and(page.locator('[aria-checked=true]')).waitFor();
  await shot('05-past-day');
  await page.getByRole('button', { name: 'Back to today' }).click();
  // A back-filled day from before the count must not draw on the supply.
  const after = await page.getByRole('checkbox', { name: /Magnesium/ }).locator('.dose__stock').textContent();
  if (!after?.includes('18 left')) fail(`back-fill before the count changed stock: "${after}"`);

  // --- mark all ---
  await page.getByRole('button', { name: /Mark all/ }).click();
  await page.getByText('All done for today').waitFor();
  await page.waitForTimeout(600);
  await shot('06-done');

  // --- history: open yesterday, untick and re-tick ---
  await page.getByRole('link', { name: 'History' }).click();
  await page.locator('.cal__grid').waitFor();
  await shot('07-history');
  const yesterday = await page.evaluate(() => {
    const d = new Date(); d.setDate(d.getDate() - 1);
    return d.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
  });
  await page.getByRole('button', { name: new RegExp(`^${yesterday}`) }).click();
  await page.locator('dialog.sheet').waitFor();
  await page.locator('dialog .dose').first().click();
  await page.locator('dialog .dose--taken').first().waitFor();
  await shot('08-history-day');
  await page.keyboard.press('Escape');
  await page.locator('dialog.sheet').waitFor({ state: 'detached' });

  // --- refill ---
  await page.getByRole('link', { name: 'Supplements' }).click();
  await page.getByRole('listitem').filter({ hasText: 'Vitamin D3' }).getByRole('button', { name: 'Refill' }).click();
  await page.getByRole('button', { name: '+60' }).click();
  await page.getByRole('listitem').filter({ hasText: 'Vitamin D3' }).getByText(/62 capsules/).waitFor();

  // --- edit: change name ---
  await page.getByRole('button', { name: 'Edit Iron' }).click();
  await page.locator('#supp-name').fill('Iron bisglycinate');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await page.getByText('Iron bisglycinate').waitFor();

  // --- backup round trip ---
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export' }).click();
  const file = await (await download).path();
  await page.getByRole('button', { name: 'Erase all data…' }).click();
  await page.getByRole('button', { name: 'Erase', exact: true }).click();
  await page.getByText('No supplements yet').waitFor();
  page.once('dialog', (d) => d.accept());
  await page.locator('input[type=file]').setInputFiles(file);
  await page.getByText('Iron bisglycinate').waitFor();
  await page.getByRole('link', { name: 'Today' }).click();
  await page.getByText('All done for today').waitFor();

  if (errors.length) fail(`console errors: ${errors.join(' | ')}`);
  console.log(`${scheme}: ok`);
  await context.close();
}

await run('light');
await run('dark');
await browser.close();
