import { expect, test } from '@playwright/test';

async function signIn(page, email = 'admin@example.test') {
  await page.goto('/login');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill('test-password');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('heading', { name: 'Dashboard', exact: true })).toBeVisible();
}

async function navigate(page, section) {
  const menu = page.getByRole('button', { name: 'Menu', exact: true });
  if (await menu.isVisible()) await menu.click();
  await page.getByRole('navigation').getByRole('button', { name: section, exact: true }).click();
  await expect(page.getByRole('heading', { name: section, exact: true, level: 1 })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(await page.evaluate(() => innerWidth));
}

test('administrator manages a complete payroll cycle', async ({ page }, testInfo) => {
  const mobile = testInfo.project.name === 'mobile';
  const worker = mobile ? 'Mobile Carpenter' : 'Desktop Carpenter';
  const site = mobile ? 'Mobile Renovation' : 'Desktop Renovation';
  await signIn(page);
  await navigate(page, 'Employees');
  await page.getByLabel('Name', { exact: true }).fill(worker);
  await page.getByLabel('Login email').fill(testInfo.project.name + '@example.test');
  await page.getByLabel('Initial password').fill('individual-password');
  await page.getByRole('combobox', { name: 'Classification', exact: true }).selectOption('1');
  await page.getByLabel('Hourly rate override (CAD)').fill('31.25');
  await page.getByLabel('Daily rate (CAD)').fill('220.00');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(page.getByRole('row', { name: new RegExp(worker) })).toBeVisible();

  await navigate(page, 'Job Sites');
  await page.getByLabel('Job site name').fill(site);
  await page.getByLabel('Street address').fill('100 Bloor Street');
  await page.getByLabel('Latitude').fill('43.67');
  await page.getByLabel('Longitude').fill('-79.4');
  await page.getByRole('button', { name: 'Save job site' }).click();
  await expect(page.getByRole('heading', { name: site })).toBeVisible();

  await navigate(page, 'Payroll');
  await page.getByRole('combobox', { name: 'Employee', exact: true }).selectOption({ label: worker });
  await page.getByRole('combobox', { name: 'Job site', exact: true }).selectOption({ label: site });
  await page.getByLabel('Work date').fill(mobile ? '2026-11-11' : '2026-11-03');
  await page.getByLabel('Hours worked').fill('8');
  await expect(page.locator('output')).toContainText('250.00');
  await page.getByRole('button', { name: 'Register entry' }).click();
  await expect(page.getByText('Entry registered.')).toContainText('250.00');

  await page.getByRole('combobox', { name: 'Payment type', exact: true }).selectOption('daily');
  await page.getByLabel('Days worked').fill('1.5');
  await expect(page.locator('output')).toContainText('330.00');
  await page.getByRole('button', { name: 'Register entry' }).click();
  await expect(page.getByText('Entry registered.')).toContainText('330.00');

  await navigate(page, 'Employees');
  let row = page.getByRole('row', { name: new RegExp(worker) });
  await row.getByRole('button', { name: 'Edit' }).click();
  await page.getByLabel('Hourly rate override (CAD)').fill('99');
  await page.getByLabel('Daily rate (CAD)').fill('600');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(row).toContainText('99.00');
  page.once('dialog', dialog => dialog.accept());
  await row.getByRole('button', { name: 'Block', exact: true }).click();
  await expect(row).toHaveCount(0);
  await navigate(page, 'Payroll');
  await expect(page.getByRole('combobox', { name: 'Employee', exact: true })).toBeVisible();
  await expect(page.getByRole('combobox', { name: 'Employee', exact: true }).locator('option', { hasText: worker })).toHaveCount(0);

  await navigate(page, 'Payroll by Employee');
  const summary = page.locator('summary', { hasText: worker });
  await expect(summary).toContainText('580.00');
  await summary.click();
  await expect(page.getByRole('row').filter({ hasText: worker }).filter({ hasText: '31.25' })).toBeVisible();
  await expect(page.getByRole('row').filter({ hasText: worker }).filter({ hasText: '220.00' })).toBeVisible();
  await page.getByLabel('From', { exact: true }).fill('2026-11-12');
  await expect(summary).toHaveCount(0);
  await page.getByRole('button', { name: 'Clear dates' }).click();
  await expect(summary).toContainText('580.00');

  await navigate(page, 'Payroll by Job Site');
  await expect(page.locator('summary', { hasText: site })).toContainText('580.00');
  await page.locator('summary', { hasText: site }).click();
  await expect(page.locator('details[open]').filter({ hasText: site }).getByText('Employee costs')).toBeVisible();

  await navigate(page, 'Job Sites');
  const siteCard = page.getByRole('article').filter({ has: page.getByRole('heading', { name: site }) });
  await expect(siteCard).toContainText('580.00');
  page.once('dialog', dialog => dialog.accept());
  await siteCard.getByRole('button', { name: 'Archive', exact: true }).click();
  await expect(siteCard).toContainText('Archived');
  await siteCard.getByRole('button', { name: 'History' }).click();
  await expect(page.locator('summary', { hasText: site })).toContainText('580.00');
  await navigate(page, 'Payroll');
  await expect(page.getByRole('combobox', { name: 'Job site', exact: true })).toBeVisible();
  await expect(page.getByRole('combobox', { name: 'Job site', exact: true }).locator('option', { hasText: site })).toHaveCount(0);

  await navigate(page, 'Employees');
  await page.getByRole('button', { name: /Blocked Employees/ }).click();
  row = page.getByRole('row', { name: new RegExp(worker) });
  page.once('dialog', dialog => dialog.accept());
  await row.getByRole('button', { name: 'Reactivate' }).click();
  await expect(row).toHaveCount(0);
  await page.getByRole('button', { name: /Active Employees/ }).click();
  await expect(row).toBeVisible();

  await navigate(page, 'Dashboard');
  await page.getByRole('combobox', { name: 'Chart grouping', exact: true }).selectOption('monthly');
  await page.getByRole('heading', { name: 'Payroll Overview' }).locator('../..').getByRole('button').last().click();
  await page.getByRole('combobox', { name: 'Language', exact: true }).selectOption('pt');
  await expect(page.getByRole('heading', { name: 'Painel', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Folha ao longo do tempo' })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'pt-BR');
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Painel', exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(await page.evaluate(() => innerWidth));
});

test('employee can access the time clock and cannot access administration APIs', async ({ page }) => {
  await signIn(page, 'worker@example.test');
  await expect(page.getByRole('heading', { name: 'My job site attendance' })).toBeVisible();
  const status = await page.evaluate(async () => {
    const key = Object.keys(localStorage).find(key => key.includes('auth-token'));
    const token = JSON.parse(localStorage.getItem(key)).access_token;
    return (await fetch('/api/payroll', { headers: { Authorization: 'Bearer ' + token } })).status;
  });
  expect(status).toBe(403);
});

test('redesigned dashboard supports period presets, theme and report export', async ({ page }, testInfo) => {
  await signIn(page);
  await expect(page.getByText('Total Payroll', { exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Payroll Overview' })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('paycheckrb-light.png'), fullPage: true, animations: 'disabled' });
  const collapse = page.getByRole('button', { name: 'Collapse sidebar' });
  if (await collapse.isVisible()) {
    await collapse.click();
    await expect(collapse).toHaveAttribute('aria-pressed', 'true');
    await collapse.click();
  }
  const preset = page.getByRole('combobox', { name: 'Payroll period' });
  await preset.selectOption('biweekly');
  await expect(page.getByLabel('From', { exact: true })).not.toHaveValue('');
  await page.getByRole('button', { name: 'Clear dates' }).click();
  await expect(preset).toHaveValue('all');
  await page.getByRole('button', { name: 'Dark mode' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Payroll Overview' })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.screenshot({ path: testInfo.outputPath('paycheckrb-dark.png'), fullPage: true, animations: 'disabled' });
  await navigate(page, 'Reports');
  await expect(page.getByRole('heading', { name: 'Payroll by Date Range' })).toBeVisible();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export CSV' }).click();
  expect((await download).suggestedFilename()).toBe('paycheckrb-payroll.csv');
});

test('administrator saves and reopens a drywall receivable', async ({ page }, testInfo) => {
  await signIn(page);
  await navigate(page, 'Job Sites');
  const site = testInfo.project.name === 'mobile' ? 'Lakeshore' : 'Downtown';
  await page.getByRole('article').filter({ has: page.getByRole('heading', { name: site, exact: true }) })
    .getByRole('button', { name: 'Drywall' }).click();
  const panel = page.getByRole('heading', { name: 'Drywall · ' + site }).locator('../../..');
  await expect(panel).toBeVisible();
  await page.getByText('Board catalog', { exact: true }).click();
  await page.getByLabel('Length (ft)').fill('10');
  await page.getByLabel('Thickness (in)').fill('5/8');
  await page.getByLabel('Rate (CAD/ft²)').fill('0.75');
  await page.getByRole('button', { name: 'Save board type' }).click();
  await expect(page.getByText('Board type saved.')).toBeVisible();
  for (const name of ['Loja', 'Sala']) {
    await page.getByRole('button', { name: '+ Location', exact: true }).click();
    await page.getByLabel('Location name').fill(name);
    await page.getByRole('button', { name: 'Add', exact: true }).click();
  }
  const quantity = page.getByRole('spinbutton', { name: /10′ · Quantity/ });
  await quantity.fill('200');
  await page.getByRole('button', { name: '2nd floor' }).click();
  await expect(quantity).toHaveValue('');
  await quantity.fill('3');
  await page.getByRole('button', { name: 'Main floor' }).click();
  await expect(quantity).toHaveValue('');
  await page.getByRole('combobox', { name: 'Location', exact: true }).selectOption('Sala');
  await expect(quantity).toHaveValue('200');
  await expect(page.getByText(/Total boards/)).toContainText('203');
  await expect(page.getByText(/Total area/)).toContainText('8,120');
  await expect(page.getByText(/Total receivable from contractor/)).toContainText('6,090.00');
  await page.getByRole('button', { name: 'Save drywall worksheet' }).click();
  await expect(page.getByText('Drywall worksheet saved.')).toBeVisible();
  await page.getByRole('button', { name: 'Close', exact: true }).click();
  await page.getByRole('article').filter({ has: page.getByRole('heading', { name: site, exact: true }) })
    .getByRole('button', { name: 'Drywall' }).click();
  const location = page.getByRole('combobox', { name: 'Location', exact: true });
  await location.selectOption('Loja');
  await expect(quantity).toHaveValue('');
  await location.selectOption('Sala');
  await expect(quantity).toHaveValue('200');
  await page.getByRole('button', { name: '2nd floor' }).click();
  await expect(quantity).toHaveValue('3');
  await panel.screenshot({ path: testInfo.outputPath('drywall.png'), animations: 'disabled' });
});
