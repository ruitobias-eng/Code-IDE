import { expect, test } from '@playwright/test';

test.describe('CODE IDE E2E', () => {
  test('renders full IDE layout, opens files, moves docked panels, and persists across reload', async ({
    page,
  }) => {
    await page.goto('/');

    // Main shell regions present
    await expect(page.getByText('CODE IDE', { exact: true }).first()).toBeVisible();
    await expect(page.getByText('EXPLORER', { exact: false }).first()).toBeVisible();
    await expect(page.getByText('AI ASSISTANT', { exact: false }).first()).toBeVisible();

    // Open package.json from Explorer
    await page.getByText('package.json').first().click();
    await expect(page.locator('text=package.json').first()).toBeVisible();

    // Move Terminal from Bottom Panel to Secondary Side Bar via right-click Move To
    const terminalTab = page.getByRole('button', { name: 'Terminal' }).first();
    await terminalTab.click({ button: 'right' });
    await page.getByRole('button', { name: 'Move To' }).hover();
    await page.getByRole('button', { name: 'Secondary Side Bar' }).click();

    // Verify persistence after reload
    await page.reload();
    await expect(page.getByText('TERMINAL', { exact: false }).first()).toBeVisible();
  });
});
