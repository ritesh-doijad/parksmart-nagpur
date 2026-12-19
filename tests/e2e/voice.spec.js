import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    window.localStorage.setItem('parksmart.lang', 'en');
  });
});

test('voice assistant opens, switches languages, uses text fallback, and closes cleanly', async ({ page }) => {
  await page.goto('/');
  const trigger = page.getByRole('button', { name: 'Open ParkSmart AI Voice Assistant' });
  await expect(trigger).toBeVisible();
  await trigger.click();

  const dialog = page.getByRole('dialog', { name: 'ParkSmart AI' });
  await expect(dialog).toBeVisible();

  // Text fallback retrieves real demo lanes in Sitabuldi
  await dialog.getByLabel('Type a message to ParkSmart AI').fill('Parking in Sitabuldi');
  await dialog.getByRole('button', { name: 'Send message' }).click();
  await expect(dialog.getByText(/Modi No\. 3 Side Lane/)).toBeVisible();

  // Switch to Hindi
  await dialog.getByRole('radio', { name: 'हिन्दी (भारत)' }).click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'hi');
  await expect(dialog.getByText('हिन्दी (भारत)', { exact: true })).toBeVisible();

  // Switch to Marathi
  await dialog.getByRole('radio', { name: 'मराठी (भारत)' }).click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'mr');
  await expect(dialog.getByText('मराठी (भारत)', { exact: true })).toBeVisible();

  // Close assistant
  await dialog.getByRole('button', { name: 'असिस्टंट बंद करा' }).click();
  await expect(dialog).toBeHidden();
});

test('voice assistant mocks SpeechRecognition listening, transcript, and SpeechSynthesis stop button', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'mediaDevices', {
      value: {
        getUserMedia: async () => ({ getTracks: () => [{ stop: () => {} }] }),
      },
      configurable: true,
    });

    window.SpeechRecognition = class {
      constructor() {
        window.__mockSR = this;
      }
      start() {
        this.onstart?.();
        setTimeout(() => {
          this.onresult?.({
            resultIndex: 0,
            results: [Object.assign([{ transcript: 'Parking in Dharampeth' }], { isFinal: false })],
          });
        }, 50);
        setTimeout(() => {
          this.onresult?.({
            resultIndex: 0,
            results: [Object.assign([{ transcript: 'Parking in Dharampeth' }], { isFinal: true })],
          });
          this.onend?.();
        }, 250);
      }
      stop() {
        this.onend?.();
      }
      abort() {
        this.onend?.();
      }
    };

    Object.defineProperty(window, 'speechSynthesis', {
      value: {
        getVoices: () => [{ name: 'Mock EN-IN', lang: 'en-IN', localService: true }],
        cancel() {
          window.__mockUtterance?.onend?.();
        },
        speak(u) {
          window.__mockUtterance = u;
          u.onstart?.();
        },
        paused: false,
        addEventListener() {},
        removeEventListener() {},
      },
      configurable: true,
    });
    window.SpeechSynthesisUtterance = class {
      constructor(text) {
        this.text = text;
      }
    };
  });

  await page.goto('/');
  await page.getByRole('button', { name: 'Open ParkSmart AI Voice Assistant' }).click();
  const dialog = page.getByRole('dialog', { name: 'ParkSmart AI' });

  await dialog.getByRole('button', { name: 'Speak' }).click();
  await expect(dialog.getByText('Listening…')).toBeVisible();
  await expect(dialog.getByText(/Trikoni Park Inner Lane|Shankar Nagar Night Lane|Law College Square Lane/).first()).toBeVisible({ timeout: 5000 });

  // Stop speech button visible while speaking
  const stopBtn = dialog.getByRole('button', { name: 'Stop', exact: true });
  await expect(stopBtn).toBeVisible();
  await stopBtn.click();
  await expect(dialog.getByText('Speaking…')).toBeHidden();
});

test('voice assistant shows unsupported fallback cleanly when SpeechRecognition is absent', async ({ page }) => {
  await page.addInitScript(() => {
    delete window.SpeechRecognition;
    delete window.webkitSpeechRecognition;
  });

  await page.goto('/');
  await page.getByRole('button', { name: 'Open ParkSmart AI Voice Assistant' }).click();
  const dialog = page.getByRole('dialog', { name: 'ParkSmart AI' });
  await expect(dialog.getByText(/Speech recognition is not supported/)).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Speak' })).toBeDisabled();
  await expect(dialog.getByLabel('Type a message to ParkSmart AI')).toBeEnabled();
});

test('open voice assistant has no horizontal overflow on mobile and desktop', async ({ page }) => {
  for (const width of [320, 375, 768, 1440]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto('/');
    await page.getByRole('button', { name: 'Open ParkSmart AI Voice Assistant' }).click();
    await expect(page.getByRole('dialog', { name: 'ParkSmart AI' })).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, `voice panel overflows at ${width}px`).toBeLessThanOrEqual(0);
    await page.getByRole('button', { name: 'Close assistant' }).click();
  }
});

test('voice diagnostics panel shows live pipeline state and updates locales', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Open ParkSmart AI Voice Assistant' }).click();
  const dialog = page.getByRole('dialog', { name: 'ParkSmart AI' });
  await dialog.getByRole('button', { name: 'Toggle voice diagnostics' }).click();
  await expect(dialog.getByText('Voice diagnostics')).toBeVisible();
  await expect(dialog.getByText('en-IN').first()).toBeVisible();

  await dialog.getByRole('radio', { name: 'हिन्दी (भारत)' }).click();
  await expect(dialog.getByText('hi-IN').first()).toBeVisible();

  await dialog.getByRole('radio', { name: 'मराठी (भारत)' }).click();
  await expect(dialog.getByText('mr-IN').first()).toBeVisible();
});
