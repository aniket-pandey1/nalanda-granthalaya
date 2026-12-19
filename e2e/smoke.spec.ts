import { expect, test } from '@playwright/test';

test.describe('Nalanda Library — Critical Path Smoke Tests', () => {
  test('renders catalog, filters, semantic search, command palette, i18n, and community with zero errors', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];

    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        consoleErrors.push(msg.text());
      }
    });
    page.on('pageerror', (err) => {
      pageErrors.push(err.message);
    });

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');

    // Catalog hero, unclipped navbar at 1280px, and search toolbar
    await expect(page.getByRole('heading', { name: /Discover the Collection/i })).toBeVisible();
    await expect(page.getByRole('banner').getByRole('button', { name: /Admin Login/i })).toBeInViewport();
    const hasHorizontalOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(hasHorizontalOverflow).toBe(false);
    await expect(page.getByRole('button', { name: /Semantic AI Search/i })).toBeVisible();

    // Toggle Semantic AI Search
    await page.getByRole('button', { name: /Semantic AI Search/i }).click();
    await expect(page.getByText(/Try natural language/i)).toBeVisible();

    // Open Filter drawer and check multi-branch facet
    await page.getByRole('button', { name: /^Filters/i }).click();
    await expect(page.locator('#facet-branch')).toBeVisible();

    // Switch language to Hindi and verify localized header
    await page.getByRole('button', { name: /हिन्दी में देखें/i }).click();
    await expect(page.getByRole('heading', { name: /पुस्तकालय संग्रह खोजें/i })).toBeVisible();

    // Switch back to English cleanly
    await page.getByRole('button', { name: /English में देखें|Switch to English/i }).click();
    await expect(page.getByRole('heading', { name: /Discover the Collection/i })).toBeVisible();

    // Open Ctrl+K Command Palette & close with Escape
    await page.keyboard.press('Control+K');
    await expect(page.getByRole('dialog', { name: /Quick Command Palette/i })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog', { name: /Quick Command Palette/i })).toBeHidden();

    // Navigate to Community Spaces & Clubs
    await page.getByRole('button', { name: /Spaces & Clubs/i }).first().click();
    await expect(page.getByRole('heading', { name: /Reading Rooms & Study Pods/i })).toBeVisible();

    // Navigate to Self-Kiosk & Academic Commons
    await page.getByRole('button', { name: /Self-Kiosk/i }).first().click();
    await expect(page.getByRole('heading', { name: /Self-Checkout Touch Kiosk/i })).toBeVisible();
    await page.getByRole('button', { name: /Academic Commons/i }).first().click();
    await expect(page.getByRole('heading', { name: /Academic Commons, Course Reserves & Theses/i })).toBeVisible();

    // Navigate to Auth & Password Reset entry point
    await page.getByRole('button', { name: /User Login/i }).first().click();
    await expect(page.getByRole('button', { name: /Forgot Password/i })).toBeVisible();

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });
});
