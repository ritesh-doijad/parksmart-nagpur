import { test, expect } from '@playwright/test';

const LANE_URL = '/lane/a0000000-0000-4000-8000-000000000003';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    window.localStorage.setItem('parksmart.lang', 'en');
  });
});

test('serves PWA manifest, icons, offline fallback page, and registers active service worker', async ({ page, request }) => {
  const manifestRes = await request.get('/manifest.webmanifest');
  expect(manifestRes.status()).toBe(200);
  const manifest = await manifestRes.json();
  expect(manifest.name).toBe('ParkSmart Nagpur');
  expect(manifest.display).toBe('standalone');
  expect(manifest.icons.length).toBeGreaterThanOrEqual(2);

  const offlineRes = await request.get('/offline.html');
  expect(offlineRes.status()).toBe(200);
  expect(await offlineRes.text()).toContain('ParkSmart Nagpur');

  const iconRes = await request.get('/icons/pwa-192x192.png');
  expect(iconRes.status()).toBe(200);

  await page.goto('/map');
  await expect(page.getByRole('heading', { name: 'Best near you' })).toBeVisible({ timeout: 15000 });
  const listToggle = page.getByRole('radio', { name: 'List' });
  if (await listToggle.isVisible()) await listToggle.click();
  await expect(page.getByText('Variety Square Service Lane').first()).toBeVisible({ timeout: 15000 });

  const swReady = await page.evaluate(async () => {
    if (!('serviceWorker' in navigator)) return false;
    const reg = await navigator.serviceWorker.ready;
    return Boolean(reg && reg.active);
  });
  expect(swReady).toBe(true);
});

test('works offline after first visit: reloads routes without network error, searches cached lanes, shows legal status and lane detail', async ({
  page,
  context,
}) => {
  await page.goto('/map');
  await expect(page.getByRole('heading', { name: 'Best near you' })).toBeVisible({ timeout: 15000 });
  const listToggleOnline = page.getByRole('radio', { name: 'List' });
  if (await listToggleOnline.isVisible()) await listToggleOnline.click();
  await expect(page.getByText('Variety Square Service Lane').first()).toBeVisible({ timeout: 15000 });

  // Wait for service worker to finish precaching & controlling page
  await page.evaluate(async () => {
    if (!('serviceWorker' in navigator)) return;
    await navigator.serviceWorker.ready;
  });

  // Reload once while online so SW controls the navigation client cleanly
  await page.reload({ waitUntil: 'networkidle' });
  await expect(page.getByRole('heading', { name: 'Best near you' })).toBeVisible({ timeout: 15000 });
  if (await listToggleOnline.isVisible()) await listToggleOnline.click();
  await expect(page.getByText('Variety Square Service Lane').first()).toBeVisible({ timeout: 15000 });

  // Visit a lane detail page once online so zone/QR assets are cached
  await page.goto(LANE_URL);
  await expect(page.getByRole('heading').first()).toBeVisible({ timeout: 15000 });

  // Go offline in browser context
  await context.setOffline(true);

  // Navigate to /map while offline — must open cleanly from SW + IndexedDB without browser network error
  await page.goto('/map');
  await expect(page.getByText(/You are offline|offline mode/i).first()).toBeVisible({ timeout: 15000 });
  await expect(page.getByRole('heading', { name: 'Best near you' })).toBeVisible({ timeout: 15000 });

  const listToggle = page.getByRole('radio', { name: 'List' });
  if (await listToggle.isVisible()) {
    await listToggle.click();
  }

  await expect(page.getByText('Variety Square Service Lane').first()).toBeVisible();
  await expect(page.getByText(/Legal now|Not legal now|Temporarily closed/).first()).toBeVisible();

  // Offline search works on locally cached lanes
  const searchInput = page.getByPlaceholder(/Search lane/i);
  await searchInput.fill('NoSuchParkingLaneXYZ');
  await expect(page.getByText('No lanes match your filters')).toBeVisible();
  await searchInput.fill('Variety');
  await expect(page.getByText('Variety Square Service Lane').first()).toBeVisible();

  // Open cached lane detail while offline
  await page.goto(LANE_URL);
  await expect(page.getByText(/Showing cached parking details/i)).toBeVisible({ timeout: 15000 });

  // Restore online connectivity
  await context.setOffline(false);
  await expect(page.getByText(/You are offline/i)).toHaveCount(0, { timeout: 10000 });
});
