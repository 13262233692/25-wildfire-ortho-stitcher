import { useEffect, useRef, useState, useCallback } from 'react';
import { getStitcherAPI } from '../utils/api';
import type {
  FirePolygon,
  ColormapName,
  TemperatureReading,
  Point,
} from '../types';
import type { ToolMode } from '../App';
import '../styles/MosaicCanvas.css';

interface Props {
  sessionId: number | null;
  colormap: ColormapName;
  toolMode: ToolMode;
  polygons: FirePolygon[];
  drawingPolygon: boolean;
  onPolygonComplete: (poly: FirePolygon) => void;
  onCursorTemp: (t: TemperatureReading | null) => void;
  mosaicVersion: number;
  tempRange: [number, number];
}

export default function MosaicCanvas(props: Props) {
  const {
    sessionId, colormap, toolMode, polygons, drawingPolygon,
    onPolygonComplete, onCursorTemp, mosaicVersion, tempRange,
  } = props;

  const containerRef = useRef<HTMLDivElement>(null);
  const mosaicCanvasRef = useRef<HTMLCanvasElement>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement>(null);
  const [mosaicSize, setMosaicSize] = useState({ w: 0, h: 0 });
  const [viewport, setViewport] = useState({ scale: 1, offsetX: 0, offsetY: 0 });
  const [isPanning, setIsPanning] = useState(false);
  const panStartRef = useRef({ x: 0, y: 0, ox: 0, oy: 0 });
  const [polyPoints, setPolyPoints] = useState<Point[]>([]);
  const [cursorPixel, setCursorPixel] = useState<{ x: number; y: number; rgba: [number, number, number, number] } | null>(null);

  useEffect(() => {
    if (sessionId === null) return;
    const canvas = mosaicCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const api = getStitcherAPI();
    const img = api.getMosaicImage(sessionId, colormap);
    if (!img || img.width === 0 || img.height === 0) {
      setMosaicSize({ w: 0, h: 0 });
      return;
    }

    setMosaicSize({ w: img.width, h: img.height });
    canvas.width = img.width;
    canvas.height = img.height;

    const clamped = new Uint8ClampedArray(img.data.buffer, img.data.byteOffset, img.data.byteLength);
    const imageData = new ImageData(clamped, img.width, img.height);
    ctx.putImageData(imageData, 0, 0);
  }, [sessionId, mosaicVersion, colormap]);

  useEffect(() => {
    if (mosaicSize.w === 0 || mosaicSize.h === 0) return;
    const container = containerRef.current;
    if (!container) return;
    const cw = container.clientWidth;
    const ch = container.clientHeight;
    const fit = Math.min(cw / mosaicSize.w, ch / mosaicSize.h) * 0.95;
    setViewport({
      scale: fit,
      offsetX: (cw - mosaicSize.w * fit) / 2,
      offsetY: (ch - mosaicSize.h * fit) / 2,
    });
  }, [mosaicSize.w, mosaicSize.h]);

  useEffect(() => {
    const overlay = overlayCanvasRef.current;
    const container = containerRef.current;
    if (!overlay || !container) return;
    const rect = container.getBoundingClientRect();
    overlay.width = rect.width;
    overlay.height = rect.height;
  }, []);

  const drawOverlay = useCallback(() => {
    const overlay = overlayCanvasRef.current;
    if (!overlay) return;
    const ctx = overlay.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, overlay.width, overlay.height);

    polygons.forEach(poly => {
      if (poly.points.length < 2) return;
      ctx.save();
      ctx.translate(viewport.offsetX, viewport.offsetY);
      ctx.scale(viewport.scale, viewport.scale);
      ctx.beginPath();
      ctx.moveTo(poly.points[0].x, poly.points[0].y);
      for (let i = 1; i < poly.points.length; i++) {
        ctx.lineTo(poly.points[i].x, poly.points[i].y);
      }
      ctx.closePath();
      ctx.fillStyle = poly.color + '40';
      ctx.fill();
      ctx.strokeStyle = poly.color;
      ctx.lineWidth = 2 / viewport.scale;
      ctx.stroke();

      if (poly.points.length > 0) {
        const cx = poly.points.reduce((a, p) => a + p.x, 0) / poly.points.length;
        const cy = poly.points.reduce((a, p) => a + p.y, 0) / poly.points.length;
        ctx.fillStyle = poly.color;
        ctx.font = `${14 / viewport.scale}px sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(
          `${poly.label} ${poly.maxTemperature.toFixed(1)}°C`,
          cx, cy - 20 / viewport.scale,
        );
      }
      ctx.restore();
    });

    if (drawingPolygon && polyPoints.length > 0) {
      ctx.save();
      ctx.translate(viewport.offsetX, viewport.offsetY);
      ctx.scale(viewport.scale, viewport.scale);
      ctx.beginPath();
      ctx.moveTo(polyPoints[0].x, polyPoints[0].y);
      for (let i = 1; i < polyPoints.length; i++) {
        ctx.lineTo(polyPoints[i].x, polyPoints[i].y);
      }
      ctx.strokeStyle = '#ff4d4f';
      ctx.lineWidth = 2 / viewport.scale;
      ctx.setLineDash([5 / viewport.scale, 5 / viewport.scale]);
      ctx.stroke();
      ctx.setLineDash([]);

      polyPoints.forEach(p => {
        ctx.beginPath();
        ctx.arc(p.x, p.y, 4 / viewport.scale, 0, Math.PI * 2);
        ctx.fillStyle = '#ff4d4f';
        ctx.fill();
      });
      ctx.restore();
    }

    if (cursorPixel && (toolMode === 'measure' || toolMode === 'polygon')) {
      ctx.save();
      ctx.translate(viewport.offsetX, viewport.offsetY);
      ctx.scale(viewport.scale, viewport.scale);
      ctx.beginPath();
      ctx.arc(cursorPixel.x, cursorPixel.y, 6 / viewport.scale, 0, Math.PI * 2);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2 / viewport.scale;
      ctx.stroke();
      ctx.restore();
    }
  }, [viewport, polygons, polyPoints, drawingPolygon, toolMode, cursorPixel]);

  useEffect(() => {
    drawOverlay();
  }, [drawOverlay]);

  const screenToMosaic = (sx: number, sy: number): Point | null => {
    const container = containerRef.current;
    if (!container) return null;
    const rect = container.getBoundingClientRect();
    const x = (sx - rect.left - viewport.offsetX) / viewport.scale;
    const y = (sy - rect.top - viewport.offsetY) / viewport.scale;
    if (x < 0 || x >= mosaicSize.w || y < 0 || y >= mosaicSize.h) return null;
    return { x, y };
  };

  const readPixelAt = (mx: number, my: number): [number, number, number, number] => {
    const canvas = mosaicCanvasRef.current;
    if (!canvas) return [0, 0, 0, 0];
    const ctx = canvas.getContext('2d');
    if (!ctx) return [0, 0, 0, 0];
    const ix = Math.floor(mx);
    const iy = Math.floor(my);
    if (ix < 0 || ix >= canvas.width || iy < 0 || iy >= canvas.height) return [0, 0, 0, 0];
    const d = ctx.getImageData(ix, iy, 1, 1).data;
    return [d[0], d[1], d[2], d[3]];
  };

  const rgbaToPixelValue = (r: number, g: number, b: number): number => {
    const denom = Math.max(1e-6, tempRange[1] - tempRange[0]);
    const t = estimateTemperatureFromColor(r, g, b, colormap);
    const normalized = (t - tempRange[0]) / denom;
    return Math.floor(normalized * 16383);
  };

  const estimateTemperatureFromColor = (r: number, g: number, b: number, cm: ColormapName): number => {
    const stops: Record<ColormapName, Array<[number, [number, number, number]]>> = {
      iron: [
        [0.00, [0, 0, 0]],
        [0.15, [40, 0, 40]],
        [0.30, [120, 0, 80]],
        [0.50, [200, 60, 0]],
        [0.75, [255, 180, 0]],
        [1.00, [255, 255, 220]],
      ],
      hot: [
        [0.00, [0, 0, 0]],
        [0.30, [180, 0, 0]],
        [0.55, [255, 120, 0]],
        [0.80, [255, 255, 0]],
        [1.00, [255, 255, 255]],
      ],
      inferno: [
        [0.00, [0, 0, 4]],
        [0.15, [31, 12, 72]],
        [0.30, [85, 15, 109]],
        [0.45, [136, 34, 106]],
        [0.60, [186, 54, 85]],
        [0.80, [227, 89, 51]],
        [1.00, [252, 255, 164]],
      ],
      jet: [
        [0.00, [0, 0, 128]],
        [0.125, [0, 0, 255]],
        [0.25, [0, 128, 255]],
        [0.375, [0, 255, 255]],
        [0.50, [0, 255, 128]],
        [0.625, [0, 255, 0]],
        [0.75, [128, 255, 0]],
        [0.875, [255, 255, 0]],
        [1.00, [255, 0, 0]],
      ],
      gray: [
        [0.0, [0, 0, 0]],
        [1.0, [255, 255, 255]],
      ],
    };
    const arr = stops[cm] || stops.iron;
    let bestT = 0.5;
    let bestDist = Infinity;
    for (let i = 0; i < arr.length; i++) {
      const [t, [cr, cg, cb]] = arr[i];
      const dist = (r - cr) ** 2 + (g - cg) ** 2 + (b - cb) ** 2;
      if (dist < bestDist) {
        bestDist = dist;
        bestT = t;
      }
    }
    return tempRange[0] + bestT * (tempRange[1] - tempRange[0]);
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    if (mosaicSize.w === 0) return;
    if (toolMode === 'pan') {
      setIsPanning(true);
      panStartRef.current = {
        x: e.clientX, y: e.clientY,
        ox: viewport.offsetX, oy: viewport.offsetY,
      };
    } else if (toolMode === 'polygon' && drawingPolygon) {
      const mp = screenToMosaic(e.clientX, e.clientY);
      if (!mp) return;
      setPolyPoints(prev => [...prev, mp]);
    }
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (mosaicSize.w === 0) return;
    if (isPanning && toolMode === 'pan') {
      setViewport(v => ({
        ...v,
        offsetX: panStartRef.current.ox + (e.clientX - panStartRef.current.x),
        offsetY: panStartRef.current.oy + (e.clientY - panStartRef.current.y),
      }));
      return;
    }
    const mp = screenToMosaic(e.clientX, e.clientY);
    if (!mp) {
      setCursorPixel(null);
      onCursorTemp(null);
      return;
    }
    const rgba = readPixelAt(mp.x, mp.y);
    if (rgba[3] === 0) {
      setCursorPixel(null);
      onCursorTemp(null);
      return;
    }
    setCursorPixel({ x: mp.x, y: mp.y, rgba });
    if (toolMode === 'measure' || toolMode === 'polygon') {
      const pixelVal = rgbaToPixelValue(rgba[0], rgba[1], rgba[2]);
      const temp = estimateTemperatureFromColor(rgba[0], rgba[1], rgba[2], colormap);
      onCursorTemp({ x: mp.x, y: mp.y, temperature: temp, pixelValue: pixelVal });
    }
  };

  const handleMouseUp = () => {
    setIsPanning(false);
  };

  const handleDoubleClick = () => {
    if (toolMode === 'polygon' && drawingPolygon && polyPoints.length >= 3) {
      let maxT = -Infinity;
      let sumT = 0;
      polyPoints.forEach(p => {
        const rgba = readPixelAt(p.x, p.y);
        const t = estimateTemperatureFromColor(rgba[0], rgba[1], rgba[2], colormap);
        sumT += t;
        maxT = Math.max(maxT, t);
      });
      const avgT = sumT / polyPoints.length;
      const colors = ['#ff4d4f', '#ff7a45', '#ffa940', '#ffc53d', '#ff7cb7'];
      const idx = polygons.length % colors.length;
      const poly: FirePolygon = {
        id: `poly_${Date.now()}`,
        points: polyPoints,
        color: colors[idx],
        label: `火线 ${polygons.length + 1}`,
        avgTemperature: avgT,
        maxTemperature: maxT,
      };
      onPolygonComplete(poly);
      setPolyPoints([]);
    }
  };

  const handleWheel = (e: React.WheelEvent) => {
    if (mosaicSize.w === 0) return;
    e.preventDefault();
    const container = containerRef.current;
    if (!container) return;
    const rect = container.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    const zoomFactor = e.deltaY < 0 ? 1.15 : 1 / 1.15;
    const newScale = Math.max(0.1, Math.min(10, viewport.scale * zoomFactor));
    const ratio = newScale / viewport.scale;
    setViewport(v => ({
      scale: newScale,
      offsetX: mx - (mx - v.offsetX) * ratio,
      offsetY: my - (my - v.offsetY) * ratio,
    }));
  };

  return (
    <div
      ref={containerRef}
      className="mosaic-canvas-wrapper"
      onMouseDown={handleMouseDown}
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
      onMouseLeave={handleMouseUp}
      onDoubleClick={handleDoubleClick}
      onWheel={handleWheel}
      style={{ cursor: toolMode === 'pan' ? (isPanning ? 'grabbing' : 'grab') : (toolMode === 'polygon' ? 'crosshair' : 'cell') }}
    >
      {mosaicSize.w === 0 && (
        <div className="canvas-placeholder">
          <div className="placeholder-icon">🛰️</div>
          <div className="placeholder-title">等待加载红外视频流</div>
          <div className="placeholder-desc">
            点击「打开 SEQ」按钮加载无人机回传的测温红外视频流<br />
            系统将自动执行特征提取、单应性估计与正射拼接
          </div>
        </div>
      )}

      <canvas
        ref={mosaicCanvasRef}
        className="mosaic-canvas"
        style={{
          transform: `translate(${viewport.offsetX}px, ${viewport.offsetY}px) scale(${viewport.scale})`,
          transformOrigin: '0 0',
          imageRendering: 'pixelated',
          display: mosaicSize.w === 0 ? 'none' : 'block',
        }}
      />

      <canvas
        ref={overlayCanvasRef}
        className="overlay-canvas"
      />
    </div>
  );
}
