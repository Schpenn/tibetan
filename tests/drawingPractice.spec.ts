import { expect, test, type Page } from '@playwright/test';

async function startFiveLetterPractice(page: Page) {
  await page.getByRole('button', { name: /Drawing practice/ }).click();
  await page.getByRole('button', { name: 'Decrease card count' }).click();
  await page.getByRole('button', { name: 'Start' }).click();
}

async function drawMark(page: Page) {
  const canvas = page.getByLabel('Drawing area');
  const bounds = await canvas.boundingBox();
  if (!bounds) throw new Error('Drawing canvas is not visible');

  await page.mouse.move(bounds.x + bounds.width * 0.3, bounds.y + bounds.height * 0.3);
  await page.mouse.down();
  await page.mouse.move(bounds.x + bounds.width * 0.7, bounds.y + bounds.height * 0.7, {
    steps: 5,
  });
  await page.mouse.up();
}

test.beforeEach(async ({ page }) => {
  await page.goto('/tibetan/');
});

test('drawing practice is consonant-only and lets learners compare each drawing', async ({
  page,
}) => {
  await page.getByRole('button', { name: /Drawing practice/ }).click();
  await expect(page.getByRole('heading', { name: 'Drawing practice' })).toBeVisible();
  await expect(page.getByText('Direction', { exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Vowels/ })).toHaveCount(0);
  await page.getByRole('button', { name: 'Decrease card count' }).click();
  await page.getByRole('button', { name: 'Start' }).click();

  await expect(page.getByRole('heading', { name: /Draw the Tibetan letter for/ })).toBeVisible();
  const showExample = page.getByRole('button', { name: 'Show example' });
  await expect(showExample).toBeDisabled();

  await drawMark(page);
  await expect(showExample).toBeEnabled();
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(showExample).toBeDisabled();

  await drawMark(page);
  await page.getByRole('button', { name: 'Show example' }).click();
  await expect(page.getByRole('heading', { name: 'Reference example' })).toBeVisible();
  await expect(page.getByText(/your drawing was not graded/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Clear' })).toBeDisabled();
  await page.getByRole('button', { name: 'Next letter' }).click();
  await expect(page.locator('.progress-label')).toHaveText('2 / 5');
  await expect(page.getByRole('button', { name: 'Show example' })).toBeDisabled();
});

test('finishing drawing practice records no score and supports replay', async ({ page }) => {
  await startFiveLetterPractice(page);

  for (let index = 0; index < 5; index++) {
    await drawMark(page);
    await page.getByRole('button', { name: 'Show example' }).click();
    await page.getByRole('button', {
      name: index === 4 ? 'Finish practice' : 'Next letter',
    }).click();
  }

  await expect(page.getByRole('heading', { name: 'Practice complete' })).toBeVisible();
  await expect(page.getByText('You reviewed 5 consonants. No score was recorded.')).toBeVisible();
  await page.getByRole('button', { name: 'Practice again' }).click();
  await expect(page.getByRole('heading', { name: /Draw the Tibetan letter for/ })).toBeVisible();
  await expect(page.locator('.progress-label')).toHaveText('1 / 5');
});

test('ghost guide stays outside captured ink and persists through replay', async ({ page }) => {
  await page.getByRole('button', { name: /Drawing practice/ }).click();
  await page.getByRole('radio', { name: /Ghost guide/ }).check();
  await page.getByRole('button', { name: 'Decrease card count' }).click();
  await page.getByRole('button', { name: 'Start' }).click();

  const guide = page.locator('.drawing-ghost-guide');
  await expect(guide).toBeVisible();
  const canvas = page.getByLabel('Drawing area');
  const inkPixelsBeforeDrawing = await canvas.evaluate((element) => {
    const drawingCanvas = element as HTMLCanvasElement;
    const context = drawingCanvas.getContext('2d');
    if (!context) throw new Error('Canvas context is unavailable');
    const pixels = context.getImageData(0, 0, drawingCanvas.width, drawingCanvas.height).data;
    let opaquePixels = 0;
    for (let index = 3; index < pixels.length; index += 4) {
      if (pixels[index] !== 0) opaquePixels++;
    }
    return opaquePixels;
  });
  expect(inkPixelsBeforeDrawing).toBe(0);

  await drawMark(page);
  await page.getByRole('button', { name: 'Show example' }).click();
  await expect(page.getByRole('heading', { name: 'Reference example' })).toBeVisible();
  await page.getByRole('button', { name: 'Next letter' }).click();
  await expect(page.locator('.drawing-ghost-guide')).toBeVisible();

  for (let index = 1; index < 5; index++) {
    await drawMark(page);
    await page.getByRole('button', { name: 'Show example' }).click();
    await page.getByRole('button', {
      name: index === 4 ? 'Finish practice' : 'Next letter',
    }).click();
  }
  await page.getByRole('button', { name: 'Practice again' }).click();
  await expect(page.locator('.drawing-ghost-guide')).toBeVisible();
});

for (const viewport of [{ width: 1200, height: 900 }, { width: 375, height: 800 }]) {
  test(`guided brush approximates the letter strokes at ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.getByRole('button', { name: /Drawing practice/ }).click();
    await page.getByRole('radio', { name: /Ghost guide/ }).check();
    await page.getByRole('button', { name: 'Start' }).click();

    const guide = page.locator('.drawing-ghost-guide');
    const guideStrokeWidth = async () => guide.evaluate((element) => {
      const canvas = element as HTMLCanvasElement;
      const context = canvas.getContext('2d');
      if (!context) throw new Error('Guide canvas context is unavailable');
      const { width, height } = canvas;
      const pixels = context.getImageData(0, 0, width, height).data;
      const runs: number[] = [];
      for (let y = 0; y < height; y++) {
        let run = 0;
        for (let x = 0; x <= width; x++) {
          if (x < width && pixels[(y * width + x) * 4 + 3] >= 16) {
            run++;
          } else if (run > 0) {
            if (run >= 3 * window.devicePixelRatio && run <= height * 0.2) runs.push(run);
            run = 0;
          }
        }
      }
      runs.sort((a, b) => a - b);
      return runs.length ? runs[Math.floor(runs.length / 2)] : 0;
    });
    await expect.poll(guideStrokeWidth).toBeGreaterThan(0);

    const drawing = page.getByLabel('Drawing area');
    const bounds = await drawing.boundingBox();
    if (!bounds) throw new Error('Drawing canvas is not visible');
    await page.mouse.move(bounds.x + bounds.width * 0.25, bounds.y + bounds.height * 0.1);
    await page.mouse.down();
    await page.mouse.move(bounds.x + bounds.width * 0.75, bounds.y + bounds.height * 0.1);
    await page.mouse.up();

    const brushWidth = await drawing.evaluate((element) => {
      const canvas = element as HTMLCanvasElement;
      const context = canvas.getContext('2d');
      if (!context) throw new Error('Drawing canvas context is unavailable');
      const x = Math.floor(canvas.width / 2);
      const pixels = context.getImageData(x, 0, 1, canvas.height).data;
      let inkHeight = 0;
      for (let y = 0; y < canvas.height; y++) {
        if (pixels[y * 4 + 3] >= 127) inkHeight++;
      }
      return inkHeight;
    });
    const ratio = brushWidth / await guideStrokeWidth();
    expect(ratio).toBeGreaterThan(0.6);
    expect(ratio).toBeLessThan(1.6);
  });

  test(`revealing the example preserves the drawing and guide at ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.getByRole('button', { name: /Drawing practice/ }).click();
    await page.getByRole('radio', { name: /Ghost guide/ }).check();
    await page.getByRole('button', { name: 'Start' }).click();

    const guide = page.locator('.drawing-ghost-guide');
    await expect.poll(() => guide.evaluate((element) => {
      const canvas = element as HTMLCanvasElement;
      const context = canvas.getContext('2d');
      if (!context) throw new Error('Guide canvas context is unavailable');
      return context.getImageData(0, 0, canvas.width, canvas.height).data.some(
        (value, index) => index % 4 === 3 && value > 0,
      );
    })).toBe(true);

    await drawMark(page);
    const canvasState = () => page.locator('.drawing-canvas-stage').evaluate((stage) => {
      const ink = stage.querySelector<HTMLCanvasElement>('.drawing-canvas');
      const ghost = stage.querySelector<HTMLCanvasElement>('.drawing-ghost-guide');
      if (!ink || !ghost) throw new Error('Drawing or guide canvas is missing');
      const bounds = ink.getBoundingClientRect();
      return {
        width: bounds.width,
        height: bounds.height,
        ink: ink.toDataURL(),
        ghost: ghost.toDataURL(),
      };
    });
    const before = await canvasState();
    await page.getByRole('button', { name: 'Show example' }).click();
    await expect(page.getByRole('heading', { name: 'Reference example' })).toBeVisible();
    await expect.poll(canvasState).toEqual(before);
  });
}

test('all ghost letters stay centered before and after resizing', async ({ page }) => {
  await page.setViewportSize({ width: 900, height: 900 });
  await page.getByRole('button', { name: /Drawing practice/ }).click();
  await page.getByRole('radio', { name: /Ghost guide/ }).check();
  for (let count = 10; count < 30; count += 5) {
    await page.getByRole('button', { name: 'Increase card count' }).click();
  }
  await page.getByRole('button', { name: 'Start' }).click();

  const guide = page.locator('.drawing-ghost-guide');
  const checkCenter = async () => {
    await expect.poll(async () => guide.evaluate((element) => {
      const canvas = element as HTMLCanvasElement;
      const context = canvas.getContext('2d');
      if (!context) throw new Error('Guide canvas context is unavailable');
      const { width, height } = canvas;
      const bounds = canvas.getBoundingClientRect();
      if (
        width !== Math.round(bounds.width * window.devicePixelRatio) ||
        height !== Math.round(bounds.height * window.devicePixelRatio)
      ) return false;
      const pixels = context.getImageData(0, 0, width, height).data;
      let left = width, right = -1, top = height, bottom = -1;
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          if (pixels[(y * width + x) * 4 + 3] < 5) continue;
          left = Math.min(left, x);
          right = Math.max(right, x);
          top = Math.min(top, y);
          bottom = Math.max(bottom, y);
        }
      }
      return right >= 0 &&
        Math.abs((left + right + 1 - width) / 2) <= 2 * window.devicePixelRatio &&
        Math.abs((top + bottom + 1 - height) / 2) <= 2 * window.devicePixelRatio;
    })).toBe(true);
  };
  for (let index = 0; index < 30; index++) {
    if (index === 15) await page.setViewportSize({ width: 375, height: 800 });
    await checkCenter();
    await drawMark(page);
    await page.getByRole('button', { name: 'Show example' }).click();
    await checkCenter();
    if (index < 29) await page.getByRole('button', { name: 'Next letter' }).click();
  }
});
