// Pictures for the Views docs (src/content/docs/workflows/views.mdx).
//
// Before you run this, in the Fileglancer instance:
// - Create a View named "Docs demo", or set FG_VIEW to a View you own.
// - Take at least one snapshot of that View.
// - Serve Neuroglancer from the same origin as Fileglancer. The viewer
//   toolbar test needs it, because Fileglancer can only edit a viewer it can
//   read.
//
// Variables:
// - FG_VIEW: name of the View to feature. Default "Docs demo".
// - FG_SETTLE_MS: how long Neuroglancer gets to draw before a viewer picture,
//   in milliseconds. Default 8000.
import { expect, test, type Page } from '@playwright/test';

import { annotate, band, openApp, shoot } from './helpers';

// The View to feature. It must exist in the instance and belong to you.
const VIEW_NAME = process.env.FG_VIEW ?? 'Docs demo';
// How long Neuroglancer gets to draw its data before the picture is taken.
const SETTLE_MS = Number(process.env.FG_SETTLE_MS ?? 8000);

type View = { name: string; read_key: string };

async function featuredView(page: Page): Promise<View> {
  const response = await page.request.get('/api/neuroglancer/views');
  const { views } = (await response.json()) as { views: View[] };
  const view = views.find(v => v.name === VIEW_NAME);
  if (!view) {
    throw new Error(
      `No View named "${VIEW_NAME}". Create one, or set FG_VIEW to the name of a View you own.`
    );
  }
  return view;
}

test('Views page', async ({ page }) => {
  await openApp(page);
  const view = await featuredView(page);
  // Show only the featured View, whatever else the instance holds.
  await page.route('**/api/neuroglancer/views', route =>
    route.request().method() === 'GET'
      ? route.fulfill({ json: { views: [view] } })
      : route.fallback()
  );
  await page.goto('/ngviews', { waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('link', { name: VIEW_NAME })).toBeVisible();

  const content = await page.locator('[data-tour="views-page"]').boundingBox();
  await shoot(page, 'base-images/views-page-{theme}.png', {
    height: Math.ceil(content!.y + content!.height + 40)
  });
});

test('viewer toolbar', async ({ page }) => {
  await page.setViewportSize({ width: 1150, height: 900 });
  await openApp(page);
  const view = await featuredView(page);
  await page.goto(`/view/${view.read_key}`, { waitUntil: 'domcontentloaded' });

  const button = (name: string) =>
    page.getByRole('button', { name, exact: true });
  // Add data shows only once Fileglancer can read the embedded viewer.
  await expect(
    button('Add data'),
    "The viewer isn't editable here. These pictures need a Neuroglancer served from the same origin as FG_URL."
  ).toBeVisible({ timeout: 60_000 });
  await button('Add data').click();
  await expect(
    page.getByRole('complementary', { name: 'View data sidebar' })
  ).toBeVisible();
  // Drop the hover tooltip and focus ring that the click leaves behind.
  await page.mouse.move(300, 500);
  await page.evaluate(() => (document.activeElement as HTMLElement)?.blur());
  // Labels go on a blank band above the toolbar, fanned out from left to right.
  await band(page, 300);
  await page.waitForTimeout(SETTLE_MS);

  // The toolbar icons touch, so the arrows stop just short of each glyph.
  const tip = 14;
  await annotate(page, [
    {
      target: button('Take snapshot'),
      label: 'Take a snapshot',
      from: { x: -240, y: -47 },
      tip
    },
    {
      target: button('Snapshots'),
      label: 'Restore and share\nsnapshots',
      from: { x: -238, y: -97 },
      tip
    },
    {
      target: button('Add data'),
      label: 'Add data',
      from: { x: -197, y: -167 },
      tip
    },
    {
      target: button('View and edit data sources'),
      label: 'View and edit\ndata sources',
      from: { x: -145, y: -212 },
      tip
    },
    {
      target: button('Copy link to share'),
      label: 'Share View link',
      from: { x: -73, y: -267 },
      tip
    },
    {
      target: button('Download JSON'),
      label: 'Download JSON',
      from: { x: -11, y: -207 },
      tip
    },
    {
      target: button('Open in Neuroglancer'),
      label: 'Open in the\nNeuroglancer\nset in\nPreferences',
      from: { x: 40, y: -87 },
      tip
    }
  ]);
  await shoot(page, 'task-images/open-view-{theme}.png');
});
