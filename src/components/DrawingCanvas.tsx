import { useEffect, useRef, useState } from 'react';
import type { PointerEvent } from 'react';
import type { TibetanLetter } from '../data/alphabet';
import { getDrawingReference } from '../data/drawingReferences';
import type { InkRaster } from '../utils/evaluateDrawing';
import './TibetanGlyph.css';
import './DrawingCanvas.css';

interface Point {
  x: number;
  y: number;
}

interface Props {
  disabled: boolean;
  onReveal: (ink: InkRaster) => void;
  guide?: TibetanLetter;
}

const BRUSH_WIDTH = 8;

function GhostGuide({ letter, width, height, pixelRatio, onBrushWidthChange }: {
  letter: TibetanLetter;
  width: number;
  height: number;
  pixelRatio: number;
  onBrushWidthChange: (width: number) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    const reference = getDrawingReference(letter.id);
    if (!canvas || !width || !height) return;
    let cancelled = false;
    const renderGuide = async () => {
      try {
        if (!reference) throw new Error(`Missing reference for ${letter.id}`);
        let fontSize = Math.min(240, Math.max(128, window.innerWidth * 0.38));
        const font = `${reference.fontWeight} ${fontSize}px "${reference.fontFamily}"`;
        const loaded = await document.fonts.load(font, reference.glyph);
        if (cancelled) return;
        if (loaded.length === 0) throw new Error('Reference font unavailable');
        const context = canvas.getContext('2d');
        if (!context) throw new Error('Guide canvas unavailable');
        canvas.width = Math.round(width * pixelRatio);
        canvas.height = Math.round(height * pixelRatio);
        context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
        context.font = font;
        let metrics = context.measureText(reference.glyph);
        const inkWidth = metrics.actualBoundingBoxLeft + metrics.actualBoundingBoxRight;
        const inkHeight = metrics.actualBoundingBoxAscent + metrics.actualBoundingBoxDescent;
        if (inkWidth <= 0 || inkHeight <= 0) throw new Error('Reference glyph unavailable');
        const scale = Math.min(1, width * 0.8 / inkWidth, height * 0.8 / inkHeight);
        if (scale < 1) {
          fontSize *= scale;
          context.font = `${reference.fontWeight} ${fontSize}px "${reference.fontFamily}"`;
          metrics = context.measureText(reference.glyph);
        }
        const x = (width + metrics.actualBoundingBoxLeft - metrics.actualBoundingBoxRight) / 2;
        const y = (height + metrics.actualBoundingBoxAscent - metrics.actualBoundingBoxDescent) / 2;
        context.lineWidth = 1.5;
        context.strokeStyle = 'rgba(23, 32, 51, 0.22)';
        context.fillStyle = 'rgba(23, 32, 51, 0.08)';
        context.strokeText(reference.glyph, x, y);
        context.fillText(reference.glyph, x, y);
        // The font has variable-width strokes; this approximates its main stems.
        onBrushWidthChange(fontSize / 15);
        setError(false);
      } catch (reason) {
        if (!cancelled) {
          console.error('Unable to render drawing guide', reason);
          setError(true);
        }
      }
    };
    void renderGuide();
    return () => { cancelled = true; };
  }, [letter.id, width, height, pixelRatio, onBrushWidthChange]);

  return (
    <>
      <canvas ref={canvasRef} className="drawing-ghost-guide" aria-hidden="true" />
      {error && <p className="drawing-guide-error" role="status">Unable to load the guide.</p>}
    </>
  );
}

export function DrawingCanvas({ disabled, onReveal, guide }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const activePointer = useRef<number | null>(null);
  const [strokes, setStrokes] = useState<Point[][]>([]);
  const [size, setSize] = useState({ width: 0, height: 0, pixelRatio: 1 });
  const [guideBrushWidth, setGuideBrushWidth] = useState<number | null>(null);
  const hasInk = strokes.some((stroke) => stroke.length > 0);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const observer = new ResizeObserver(() => {
      const { width, height } = canvas.getBoundingClientRect();
      setSize({ width, height, pixelRatio: window.devicePixelRatio || 1 });
    });
    observer.observe(canvas);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext('2d');
    if (!canvas || !context || size.width === 0 || size.height === 0) return;

    canvas.width = Math.round(size.width * size.pixelRatio);
    canvas.height = Math.round(size.height * size.pixelRatio);
    context.setTransform(size.pixelRatio, 0, 0, size.pixelRatio, 0, 0);
    context.clearRect(0, 0, size.width, size.height);
    context.strokeStyle = '#172033';
    context.lineWidth = guide ? (guideBrushWidth ?? BRUSH_WIDTH) : BRUSH_WIDTH;
    context.lineCap = 'round';
    context.lineJoin = 'round';

    for (const stroke of strokes) {
      if (stroke.length === 0) continue;
      context.beginPath();
      context.moveTo(stroke[0].x * size.width, stroke[0].y * size.height);
      for (const point of stroke.slice(1)) {
        context.lineTo(point.x * size.width, point.y * size.height);
      }
      if (stroke.length === 1) {
        context.lineTo(stroke[0].x * size.width + 0.1, stroke[0].y * size.height);
      }
      context.stroke();
    }
  }, [size, strokes, guide, guideBrushWidth]);

  const getPoint = (event: PointerEvent<HTMLCanvasElement>): Point => {
    const bounds = event.currentTarget.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(1, (event.clientX - bounds.left) / bounds.width)),
      y: Math.max(0, Math.min(1, (event.clientY - bounds.top) / bounds.height)),
    };
  };

  const startStroke = (event: PointerEvent<HTMLCanvasElement>) => {
    if (disabled || activePointer.current !== null) return;
    const point = getPoint(event);
    event.currentTarget.setPointerCapture(event.pointerId);
    activePointer.current = event.pointerId;
    setStrokes((current) => [...current, [point]]);
  };

  const continueStroke = (event: PointerEvent<HTMLCanvasElement>) => {
    if (activePointer.current !== event.pointerId || disabled) return;
    const point = getPoint(event);
    setStrokes((current) => {
      const updated = current.slice();
      updated[updated.length - 1] = [...updated[updated.length - 1], point];
      return updated;
    });
  };

  const endStroke = (event: PointerEvent<HTMLCanvasElement>) => {
    if (activePointer.current !== event.pointerId) return;
    activePointer.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  };

  const revealExample = () => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext('2d');
    if (!canvas || !context || !hasInk) return;

    const exportCanvas = document.createElement('canvas');
    exportCanvas.width = Math.max(1, Math.round(size.width));
    exportCanvas.height = Math.max(1, Math.round(size.height));
    const exportContext = exportCanvas.getContext('2d');
    if (!exportContext) return;
    exportContext.fillStyle = '#fff';
    exportContext.fillRect(0, 0, exportCanvas.width, exportCanvas.height);
    exportContext.drawImage(canvas, 0, 0, exportCanvas.width, exportCanvas.height);

    const image = exportContext.getImageData(0, 0, exportCanvas.width, exportCanvas.height);
    const data = new Uint8Array(exportCanvas.width * exportCanvas.height);
    for (let pixel = 0; pixel < data.length; pixel++) {
      const offset = pixel * 4;
      data[pixel] = Math.round(
        image.data[offset] * 0.299 +
          image.data[offset + 1] * 0.587 +
          image.data[offset + 2] * 0.114,
      );
    }
    onReveal({ width: exportCanvas.width, height: exportCanvas.height, data });
  };

  return (
    <div className="drawing-canvas-wrap">
      <p id="drawing-instructions" className="drawing-instructions">
        {guide
          ? 'A faint outline shows the letter shape. Draw with a mouse, touch, or stylus.'
          : 'Draw with a mouse, touch, or stylus.'}{' '}
        This practice canvas does not grade handwriting.
      </p>
      <div className="drawing-canvas-stage">
        {guide && (
          <GhostGuide
            letter={guide}
            width={size.width}
            height={size.height}
            pixelRatio={size.pixelRatio}
            onBrushWidthChange={setGuideBrushWidth}
          />
        )}
        <canvas
          ref={canvasRef}
          className="drawing-canvas"
          aria-label="Drawing area"
          aria-describedby="drawing-instructions"
          onPointerDown={startStroke}
          onPointerMove={continueStroke}
          onPointerUp={endStroke}
          onPointerCancel={endStroke}
        />
      </div>
      <div className="drawing-tools">
        <button
          className="drawing-tool-btn"
          onClick={() => setStrokes((current) => current.slice(0, -1))}
          disabled={disabled || strokes.length === 0}
        >
          Undo
        </button>
        <button
          className="drawing-tool-btn"
          onClick={() => setStrokes([])}
          disabled={disabled || !hasInk}
        >
          Clear
        </button>
        <button
          className="drawing-reveal-btn"
          onClick={revealExample}
          disabled={disabled || !hasInk}
        >
          Show example
        </button>
      </div>
    </div>
  );
}
