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
    await expect(page.getByRole('link', { name: /\/llms\.txt/i })).toBeVisible();
    await expect(page.getByRole('banner').getByRole('button', { name: /Admin Login/i })).toBeInViewport();
    const hasHorizontalOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(hasHorizontalOverflow).toBe(false);
    await expect(page.getByRole('button', { name: /Semantic AI Search/i })).toBeVisible();

    // Phase 7 Unfiltered Catalog Showcase (VuFind Browse Channels, ColdRAG, Subject Guides)
    await expect(page.getByText(/VuFind Browse Channels/i)).toBeVisible();
    await expect(page.getByText(/ColdRAG Zero-History Gems/i)).toBeVisible();
    await expect(page.getByRole('heading', { name: /Subject Research Guides/i })).toBeVisible();

    // Toggle Semantic AI Search + Serendipity Mix + IFLA AI Governance Card + Ask a Librarian
    await page.getByRole('button', { name: /Semantic AI Search/i }).click();
    await expect(page.getByText(/Try natural language/i)).toBeVisible();
    await page.getByRole('button', { name: /Serendipity Mix/i }).click();
    await page.getByRole('button', { name: /IFLA AI Card/i }).click();
    await expect(page.getByText(/IFLA AI Transparency & Ethics Governance Card/i)).toBeVisible();
    await page.getByRole('button', { name: /IFLA AI Card/i }).click();
    await page.getByRole('button', { name: /Ask a Librarian/i }).click();
    await expect(page.getByText(/Virtual Reference Desk \(Auto-Triaged\)/i)).toBeVisible();
    await page.getByRole('button', { name: /^Close$/i }).click();

    // Toggle AI Book Advisor multi-turn modal cleanly
    await page.getByRole('button', { name: /AI Book Advisor/i }).click();
    await expect(page.getByRole('dialog', { name: /Conversational Multi-Turn Book Advisor/i })).toBeVisible();
    await page.getByRole('button', { name: /Close Book Advisor/i }).click();

    // Open Filter drawer and check multi-branch, Series, TK/BC + Accessibility facets
    await page.getByRole('button', { name: /^Filters/i }).click();
    await expect(page.locator('#facet-branch')).toBeVisible();
    await expect(page.locator('#facet-series')).toBeVisible();
    await expect(page.locator('#facet-tk')).toBeVisible();
    await expect(page.getByText(/WCAG Hazard-Free Only/i)).toBeVisible();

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

    // Navigate to Community Spaces & Clubs + Phase 8 1-on-1 Appointments & Holiday Calendar
    await page.getByRole('button', { name: /Spaces & Clubs/i }).first().click();
    await expect(page.getByRole('heading', { name: /Reading Rooms & Study Pods/i })).toBeVisible();
    await page.getByRole('button', { name: /1-on-1 Appointments/i }).click();
    await expect(page.getByText(/Service-Point Holiday & Closure Calendar/i)).toBeVisible();

    // Navigate to Self-Kiosk & verify Seed Library + Makerspace Queue + ISO 28560-2 RFID Encoder
    await page.getByRole('button', { name: /Self-Kiosk/i }).first().click();
    await expect(page.getByRole('heading', { name: /Self-Checkout Touch Kiosk/i })).toBeVisible();
    await expect(page.getByText(/Community Heirloom Seed Library/i)).toBeVisible();
    await expect(page.getByRole('heading', { name: /Makerspace Queue & Filament Estimator/i })).toBeVisible();
    await expect(page.getByText(/ISO 28560-2 HF RFID Tag & AFI Security Encoder/i)).toBeVisible();

    // Navigate to Academic Commons & verify RO-Crate, Signposting, OHMS, Archival EAD3, OpenCitations & Phase 9 Retraction/Policy
    await page.getByRole('button', { name: /Academic Commons/i }).first().click();
    await expect(page.getByRole('heading', { name: /Academic Commons, Course Reserves & Theses/i })).toBeVisible();
    await page.getByRole('button', { name: /Theses & Exam Bank/i }).click();
    await expect(page.getByRole('button', { name: /RO-Crate 1\.3/i }).first()).toBeVisible();
    await expect(page.getByRole('button', { name: /FAIR Linkset JSON/i }).first()).toBeVisible();
    await expect(page.getByRole('button', { name: /DataCite 4\.5 XML/i }).first()).toBeVisible();
    await expect(page.getByRole('button', { name: /METS XML/i }).first()).toBeVisible();
    await expect(page.getByRole('button', { name: /F-UJI FAIR:/i }).first()).toBeVisible();
    await expect(page.getByRole('button', { name: /Retraction Watch/i }).first()).toBeVisible();
    await expect(page.getByText(/Jisc Open Policy Finder/i)).toBeVisible();
    await page.getByRole('button', { name: /Oral History OHMS/i }).click();
    await expect(page.getByText(/OHMS Bidirectional Index Chapters/i)).toBeVisible();
    await page.getByRole('button', { name: /Archival EAD3/i }).click();
    await expect(page.getByRole('heading', { name: /Archival EAD3 Hierarchical Finding Aids/i })).toBeVisible();
    await page.getByRole('button', { name: /OpenCitations/i }).click();
    await expect(page.getByRole('heading', { name: /OpenCitations \(COCI\) & Crossref Scholarly Citation Graph/i })).toBeVisible();

    // Navigate to Auth & Password Reset entry point
    await page.getByRole('button', { name: /User Login/i }).first().click();
    await expect(page.getByRole('button', { name: /Forgot Password/i })).toBeVisible();

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });
});
