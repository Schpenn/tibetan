import { expect, test, type Page } from '@playwright/test';
import { SYNTHETIC_DRAWING_FIXTURES } from '../src/data/drawingFixtures.ts';
import type {
  DrawingEvaluation,
  DrawingReferences,
  InkRaster,
} from '../src/utils/evaluateDrawing.ts';

type SerializableRaster = { width: number; height: number; data: number[] };
type SerializableReferences = Record<string, SerializableRaster[]>;

function raster(
  width: number,
  height: number,
  lines: readonly (readonly [number, number, number, number])[],
  thickness = 3,
): InkRaster {
  const data = new Uint8Array(width * height).fill(255);
  for (const [x1, y1, x2, y2] of lines) {
    const steps = Math.max(Math.abs(x2 - x1), Math.abs(y2 - y1));
    for (let step = 0; step <= steps; step++) {
      const x = Math.round(x1 + ((x2 - x1) * step) / steps);
      const y = Math.round(y1 + ((y2 - y1) * step) / steps);
      for (let dy = -Math.floor(thickness / 2); dy <= Math.floor(thickness / 2); dy++) {
        for (let dx = -Math.floor(thickness / 2); dx <= Math.floor(thickness / 2); dx++) {
          if (x + dx >= 0 && x + dx < width && y + dy >= 0 && y + dy < height) {
            data[(y + dy) * width + x + dx] = 0;
          }
        }
      }
    }
  }
  return { width, height, data };
}

function serializeRaster(ink: InkRaster): SerializableRaster {
  return { width: ink.width, height: ink.height, data: Array.from(ink.data) };
}

const ka = raster(64, 64, [[20, 12, 20, 50], [20, 12, 43, 12], [20, 30, 40, 30]]);
const kha = raster(
  64,
  64,
  [[18, 12, 42, 12], [18, 12, 18, 50], [18, 50, 42, 50], [42, 12, 42, 50]],
);
const references = { ka: [ka], kha: [kha] };

function syntheticFixture(id: string): InkRaster {
  const fixture = SYNTHETIC_DRAWING_FIXTURES.find((candidate) => candidate.id === id);
  if (!fixture) throw new Error(`Missing synthetic fixture: ${id}`);
  const lines =
    fixture.ink.strokes?.flatMap((stroke) =>
      stroke.slice(1).map((point, index) => [
        stroke[index][0],
        stroke[index][1],
        point[0],
        point[1],
      ] as const),
    ) ?? [];
  return raster(256, 256, lines, 8);
}

async function evaluateInBrowser(
  page: Page,
  drawing: InkRaster,
  targetLetterId: string,
  sourceReferences: Record<string, readonly InkRaster[]>,
  throwOnReferenceAccess = false,
): Promise<DrawingEvaluation> {
  const serializedReferences: SerializableReferences = Object.fromEntries(
    Object.entries(sourceReferences).map(([letterId, variants]) => [
      letterId,
      variants.map(serializeRaster),
    ]),
  );
  return page.evaluate(
    async ({ serializedDrawing, target, refs, shouldThrow }) => {
      const { evaluateDrawing } = await import(
        new URL('src/utils/evaluateDrawing.ts', location.href).href
      );
      const restoreRaster = (input: SerializableRaster): InkRaster => ({
        ...input,
        data: new Uint8Array(input.data),
      });
      const restoredReferences: DrawingReferences = Object.fromEntries(
        Object.entries(refs).map(([letterId, variants]) => [
          letterId,
          variants.map(restoreRaster),
        ]),
      );
      if (shouldThrow) {
        const throwingReferences = new Proxy(restoredReferences, {
          get() {
            throw new Error('Forced reference access failure');
          },
        });
        return evaluateDrawing(restoreRaster(serializedDrawing), target, throwingReferences);
      }
      return evaluateDrawing(restoreRaster(serializedDrawing), target, restoredReferences);
    },
    {
      serializedDrawing: serializeRaster(drawing),
      target: targetLetterId,
      refs: serializedReferences,
      shouldThrow: throwOnReferenceAccess,
    },
  );
}

test.beforeEach(async ({ page }) => {
  await page.goto('/tibetan/');
});

test('accepts a target shape independent of canvas position and stroke thickness', async ({
  page,
}) => {
  const shiftedAndThicker = raster(
    96,
    72,
    [[33, 17, 33, 55], [33, 17, 56, 17], [33, 35, 53, 35]],
    7,
  );
  expect(await evaluateInBrowser(page, shiftedAndThicker, 'ka', references)).toEqual({
    status: 'accepted',
  });
});

test('rejects a shape that matches a competing consonant instead of the target', async ({
  page,
}) => {
  expect(await evaluateInBrowser(page, kha, 'ka', references)).toEqual({
    status: 'rejected',
    reason: 'no-match',
  });
});

test('reports close target and competitor matches as ambiguous', async ({ page }) => {
  expect(await evaluateInBrowser(page, ka, 'ka', { ka: [ka], kha: [ka] })).toEqual({
    status: 'ambiguous',
    reason: 'competing-letters',
    letterIds: ['ka', 'kha'],
  });
});

test('uses the closest of multiple target references', async ({ page }) => {
  expect(await evaluateInBrowser(page, ka, 'ka', { ka: [kha, ka], kha: [kha] })).toEqual({
    status: 'accepted',
  });
});

test('distinguishes blank, tiny, and excessive-ink inputs', async ({ page }) => {
  const blank = raster(64, 64, []);
  const tiny = raster(64, 64, [[30, 30, 31, 31]], 1);
  const excessive = { width: 10, height: 10, data: new Uint8Array(100) };

  expect(await evaluateInBrowser(page, blank, 'ka', references)).toEqual({
    status: 'invalid-input',
    reason: 'blank',
  });
  expect(await evaluateInBrowser(page, tiny, 'ka', references)).toEqual({
    status: 'invalid-input',
    reason: 'tiny-mark',
  });
  expect(await evaluateInBrowser(page, excessive, 'ka', references)).toEqual({
    status: 'rejected',
    reason: 'excess-ink',
  });
});

test('handles available labeled synthetic edge-case fixtures', async ({ page }) => {
  expect(await evaluateInBrowser(page, syntheticFixture('cal-scribble'), 'ka', references)).toEqual({
    status: 'rejected',
    reason: 'scribble',
  });
  expect(await evaluateInBrowser(page, syntheticFixture('cal-tiny'), 'ka', references)).toEqual({
    status: 'invalid-input',
    reason: 'tiny-mark',
  });
  expect(await evaluateInBrowser(page, syntheticFixture('cal-blank'), 'ka', references)).toEqual({
    status: 'invalid-input',
    reason: 'blank',
  });
});

test('reports missing and malformed references as evaluation failures', async ({ page }) => {
  expect(await evaluateInBrowser(page, ka, 'unknown', references)).toEqual({
    status: 'evaluation-failure',
    reason: 'missing-target-reference',
  });
  expect(await evaluateInBrowser(page, ka, 'ka', { ka: [ka] })).toEqual({
    status: 'evaluation-failure',
    reason: 'missing-competing-references',
  });
  expect(
    await evaluateInBrowser(page, ka, 'ka', {
      ka: [ka],
      kha: [{ width: 2, height: 2, data: new Uint8Array(1) }],
    }),
  ).toEqual({ status: 'evaluation-failure', reason: 'invalid-reference' });
  expect(await evaluateInBrowser(page, ka, 'ka', references, true)).toEqual({
    status: 'evaluation-failure',
    reason: 'processing-failure',
  });
});

test('validates references before returning safeguard rejections', async ({ page }) => {
  const excessive = { width: 10, height: 10, data: new Uint8Array(100) };
  const malformed = { width: 2, height: 2, data: new Uint8Array(3) };

  expect(await evaluateInBrowser(page, excessive, 'unknown', {})).toEqual({
    status: 'evaluation-failure',
    reason: 'missing-target-reference',
  });
  expect(await evaluateInBrowser(page, excessive, 'ka', { ka: [malformed], kha: [kha] })).toEqual({
    status: 'evaluation-failure',
    reason: 'invalid-reference',
  });
  expect(await evaluateInBrowser(page, excessive, 'ka', { ka: [ka], kha: [malformed] })).toEqual({
    status: 'evaluation-failure',
    reason: 'invalid-reference',
  });
});

test('reports malformed and oversized drawing rasters as invalid input', async ({ page }) => {
  expect(
    await evaluateInBrowser(
      page,
      { width: 4, height: 4, data: new Uint8Array(15) },
      'ka',
      references,
    ),
  ).toEqual({ status: 'invalid-input', reason: 'malformed-raster' });
  expect(
    await evaluateInBrowser(
      page,
      { width: 2049, height: 1, data: new Uint8Array(2049).fill(255) },
      'ka',
      references,
    ),
  ).toEqual({ status: 'invalid-input', reason: 'raster-too-large' });
});
