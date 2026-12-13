import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';

test.beforeEach(async ({ page }) => {
  page.on('pageerror', (error) => {
    throw error;
  });
  await page.goto('/');
  await expect(page.locator('#mainApp')).toBeVisible();
});
const submit = (page) => page.locator('#modal [type=submit]').click();

test('mobile cards, literal text in cards and forms, persisted offline', async ({ page, context }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator('.stat-card[data-arg0=medicine]').click();
  await expect(page.locator('#overlay')).not.toHaveClass(/active/);
  await page.locator('#medicineModule .module-header [data-click=showAddMedicine]').click();
  const label = `<b>tea & "water"</b>`;
  await page.fill('#medName', label);
  await page.fill('#medDosage', 'One');
  await expect(page.locator('#medStartDate')).toHaveAttribute('required', '');
  await page.fill('#medStartDate', '2026-01-01');
  await submit(page);
  await expect(page.locator('#medicineList .item-title')).toHaveText(label);
  await expect(page.locator('#medicineList b')).toHaveCount(0);
  await page.click('[data-click=editMedicine]');
  await expect(page.locator('#medName')).toHaveValue(label);
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator('#medicineCount')).toHaveText('1');
  expect(await page.evaluate(() => [typeof XLSX, typeof Papa])).toEqual(['object', 'object']);
});

test('expense entry, member addition, tab and historical shares', async ({ page }) => {
  await page.click('.stat-card[data-arg0=expense]');
  await page.locator('#expenseModule [data-click=showAddExpenseGroup]').first().click();
  await page.fill('#groupName', 'Trip');
  await page.fill('#groupStartDate', '2026-01-01');
  await page.fill('#groupEndDate', '2026-12-31');
  await page.fill('.participant-name', 'A & B');
  await page.click('[data-click=addGroupParticipant]');
  await page.locator('.participant-name').last().fill('C');
  await submit(page);
  await page.click('#expenseList [data-click=addExpenseToGroup]');
  await page.fill('#expAmount', '100');
  await page.fill('#expDescription', 'Meal');
  await page.fill('#expDate', '2026-01-04');
  await submit(page);
  await expect(page.locator('.day-settlement')).toContainText('50.00');
  await page.click('#modal .close-btn');
  await page.click('[data-click=editExpenseGroup]');
  await page.click('[data-click=addGroupParticipant]');
  await page.locator('.participant-name').last().fill('D');
  await submit(page);
  await page.click('#expenseList [data-click=viewGroupDetails]');
  await page.click('[data-click=switchExpenseTab][data-arg1=summary]');
  await expect(page.locator('.settlement-instruction')).toHaveText(/C pays .*50.00 to A & B/);
  await page.click('[data-click=switchExpenseTab][data-arg1=expenses]');
  await page.click('[data-click=viewExpenseInGroup]');
  await expect(page.locator('.split-details-table tbody tr')).toHaveCount(2);
});

test('custom categories retain IDs through backup download and restore', async ({ page }) => {
  await page.click('.stat-card[data-arg0=custom]');
  await page.locator('#customModule [data-click=showAddCustomCategory]').first().click();
  await page.fill('#catName', 'Books');
  await page.fill('.field-name', 'Author');
  await submit(page);
  await page.click('[data-click=showAddCustomItem]');
  await page.fill('#itemTitle', 'Book');
  await page.fill('#field_0', 'Writer');
  await submit(page);
  await expect(page.locator('#customItemList')).toContainText('Writer');
  await page.click('.menu-btn');
  await page.click('.nav-item[data-arg0=dashboard]');
  const download = page.waitForEvent('download');
  await page.click('.btn-success[data-click=exportAllDataFormat]');
  const buffer = await readFile(await (await download).path());
  await page.evaluate(async () => {
    const { db } = await import('/js/db.js');
    await db.clearAll();
  });
  await page.click('[data-arg0=dashboardImport]');
  const chooser = page.waitForEvent('filechooser');
  await page.click('#dashboardImport a');
  page.on('dialog', (d) => (d.message().includes('Replace these records') ? d.accept() : d.dismiss()));
  const reload = page.waitForEvent('load');
  await (await chooser).setFiles({ name: 'backup.json', mimeType: 'application/json', buffer });
  await reload;
  await page.click('.stat-card[data-arg0=custom]');
  await expect(page.locator('#customItemList')).toContainText('Writer');
});

test('legacy screen lock migrates on successful unlock', async ({ page }) => {
  await page.evaluate(() => {
    localStorage.setItem('appPin', '"0123"');
    localStorage.setItem('pinEnabled', 'true');
  });
  await page.reload();
  await page.fill('#pinInput', '0123');
  await page.press('#pinInput', 'Enter');
  await expect(page.locator('#mainApp')).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('appPin'))).toBeNull();
  await page.reload();
  await expect(page.locator('#mainApp')).toBeHidden();
  await page.fill('#pinInput', '0123');
  await page.click('[data-click=verifyPin]');
  await expect(page.locator('#mainApp')).toBeVisible();
});

for (const format of ['csv', 'xlsx']) {
  test(`${format} module round trip keeps notes, payment history and typed values`, async ({ page }) => {
    const bill = {
      name: 'Water',
      frequency: 'Monthly',
      currency: 'USD',
      category: 'Utilities',
      amount: 12.34,
      autoDebit: false,
      active: true,
      nextDueDate: '2026-02-01',
      paymentHistory: [{ status: 'paid', date: '2026-01-01', amount: 20 }],
      notes: 'Quoted "text", here\nand a second line',
    };
    await page.evaluate(async (b) => {
      const { db } = await import('/js/db.js');
      await db.add('bills', b);
    }, bill);
    await page.click('.stat-card[data-arg0=bill]');
    await page.click('[data-arg0=billExport]');
    const download = page.waitForEvent('download');
    await page.click(`#billExport [data-arg2=${format}]`);
    const buffer = await readFile(await (await download).path());
    await page.evaluate(async () => {
      const { db } = await import('/js/db.js');
      await db.clearAll();
    });
    await page.click('[data-arg0=billImport]');
    const chooser = page.waitForEvent('filechooser');
    await page.click(`#billImport [data-arg1=${format}]`);
    page.on('dialog', async (d) => {
      if (d.type() === 'alert') throw new Error(d.message());
      if (d.message().includes('Replace these records')) await d.accept();
      else await d.dismiss();
    });
    const reload = page.waitForEvent('load');
    await (
      await chooser
    ).setFiles({ name: 'bills.' + format, mimeType: 'application/octet-stream', buffer });
    await reload;
    expect(
      await page.evaluate(async () => {
        const { db } = await import('/js/db.js');
        return await db.get('bills', 1);
      }),
    ).toMatchObject(bill);
  });
}
test('remaining modules create and edit through their original forms', async ({ page }) => {
  for (const [name, fields] of Object.entries({
    subscription: { subName: 'Music', subCost: '1.50', subNextBilling: '2027-02-01' },
    insurance: {
      insPolicyName: 'Cover',
      insProvider: 'Firm',
      insPolicyNumber: '123',
      insPremium: '50',
      insCoverage: '200',
      insRenewalDate: '2027-02-01',
    },
    travel: { travelDest: 'Pokhara', travelStart: '2027-03-01', travelEnd: '2027-03-02' },
    vehicle: { vehYear: '2020', vehMake: 'Car', vehModel: 'A', vehLicense: '1234' },
    pet: { petName: 'Cat' },
    bill: { billName: 'Phone', billAmount: '123', billDueDate: '2027-04-01' },
  })) {
    await page.click('.menu-btn');
    await page.click(`.nav-item[data-arg0=${name}]`);
    await page.locator(`#${name}Module [data-click^=showAdd]`).first().click();
    for (const [id, value] of Object.entries(fields)) await page.fill('#' + id, value);
    if (name === 'insurance') await page.selectOption('#insType', 'Life');
    await submit(page);
    await expect(page.locator('#modal')).toBeHidden();
    await page.click(`#${name}Module [data-click^=edit]`);
    await submit(page);
    await expect(page.locator('#modal')).toBeHidden();
  }
});

test('a malformed full backup fails before confirmation without clearing records', async ({ page }) => {
  const original = await page.evaluate(async () => {
    const { db } = await import('/js/db.js');
    await db.add('medicines', {
      name: 'Existing',
      dosage: 'One',
      frequency: 'Daily',
      startDate: '2026-01-01',
      active: true,
    });
    return db.exportData();
  });
  await page.click('[data-arg0=dashboardImport]');
  const chooser = page.waitForEvent('filechooser');
  await page.click('#dashboardImport a');
  const dialog = page.waitForEvent('dialog');
  await (
    await chooser
  ).setFiles({
    name: 'broken.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ ...original, medicines: [], pets: [null] })),
  });
  const error = await dialog;
  await error.dismiss();
  expect(error.type()).toBe('alert');
  expect(error.message()).toContain('pets, row 1');
  expect(
    await page.evaluate(async () => {
      const { db } = await import('/js/db.js');
      return db.exportData();
    }),
  ).toEqual(original);
});
