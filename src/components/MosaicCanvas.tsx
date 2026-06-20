import { useEffect, useRef, useState, useCallback, useMemo } from 'react';
import { getStitcherAPI } from '../utils/api';
import type {
  FirePolygon,
  ColormapName,
  TemperatureReading,
  Point,
  FireSpreadResult,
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
  spreadResult: FireSpreadResult | null;
}

export default function MosaicCanvas(props: Props) {
  const {
    sessionId, colormap, toolMode, polygons, drawingPolygon,
    onPolygonComplete, onCursorTemp, mosaicVersion, tempRange, spreadResult,
  } = props;

  const containerRef = useRef<HTMLDivElement>(null);
  const mosaicCanvasRef = useRef<HTMLCanvasElement>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement>(null);
  const imageDataRef = useRef<ImageData | null>(null);
  const pixelBufferRef = useRef<ArrayBuffer | null>(null);
  const [mosaicSize, setMosaicSize] = useState({ w: 0, h: 0 });
  const [viewport, setViewport] = useState({ scale: 1, offsetX: 0, offsetY: 0 });
  const [isPanning, setIsPanning] = useState(false);
  const panStartRef = useRef({ x: 0, y: 0, ox: 0, oy: 0 });
  const [polyPoints, setPolyPoints] = useState<Point[]>([]);
  const [cursorPixel, setCursorPixel] = useState<{ x: number; y: number; rgba: [number, number, number, number] } | null>(null);

  const rafIdRef = useRef<number | null>(null);
  const pendingRenderRef = useRef(false);
  const lastRenderTimeRef = useRef(0);
  const minFrameIntervalRef = useRef(60);

  const colormapStops = useMemo(() => {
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
    return stops[colormap] || stops.iron;
  }, [colormap]);

  const estimateTemperatureFromColor = useCallback((r: number, g: number, b: number): number => {
    const arr = colormapStops;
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
  }, [colormapStops, tempRange]);

  const scheduleRender = useCallback(() => {
    if (pendingRenderRef.current) return;
    pendingRenderRef.current = true;

    const doRender = () => {
      pendingRenderRef.current = false;

      const now = performance.now();
      const elapsed = now - lastRenderTimeRef.current;
      if (elapsed < minFrameIntervalRef.current) {
        rafIdRef.current = requestAnimationFrame(doRender);
        return;
      }
      lastRenderTimeRef.current = now;
      renderMosaic();
    };

    rafIdRef.current = requestAnimationFrame(doRender);
  }, []);

  const renderMosaic = useCallback(() => {
    if (sessionId === null) return;
    const canvas = mosaicCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return;

    const api = getStitcherAPI();
    const img = api.getMosaicImage(sessionId, colormap);
    if (!img || img.width === 0 || img.height === 0) {
      setMosaicSize({ w: 0, h: 0 });
      return;
    }

    const sizeChanged = canvas.width !== img.width || canvas.height !== img.height;
    if (sizeChanged) {
      canvas.width = img.width;
      canvas.height = img.height;
      setMosaicSize({ w: img.width, h: img.height });
    }

    const totalPixels = img.width * img.height;
    const neededBytes = totalPixels * 4;

    if (!imageDataRef.current || sizeChanged) {
      if (pixelBufferRef.current && pixelBufferRef.current.byteLength >= neededBytes) {
        const clamped = new Uint8ClampedArray(pixelBufferRef.current, 0, neededBytes);
        imageDataRef.current = new ImageData(clamped, img.width, img.height);
      } else {
        pixelBufferRef.current = new ArrayBuffer(neededBytes);
        const clamped = new Uint8ClampedArray(pixelBufferRef.current);
        imageDataRef.current = new ImageData(clamped, img.width, img.height);
      }
    }

    const dst = imageDataRef.current.data;
    const src = img.data;
    const len = Math.min(dst.length, src.length);
    for (let i = 0; i < len; i++) {
      dst[i] = src[i];
    }

    ctx.putImageData(imageDataRef.current, 0, 0);

    const megaPixels = (img.width * img.height) / 1000000;
    if (megaPixels > 16) {
      minFrameIntervalRef.current = 200;
    } else if (megaPixels > 8) {
      minFrameIntervalRef.current = 120;
    } else if (megaPixels > 4) {
      minFrameIntervalRef.current = 80;
    } else {
      minFrameIntervalRef.current = 40;
    }
  }, [sessionId, colormap]);

  useEffect(() => {
    if (sessionId === null) return;
    scheduleRender();
  }, [sessionId, mosaicVersion, colormap, scheduleRender]);

  useEffect(() => {
    return () => {
      if (rafIdRef.current !== null) {
        cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
    };
  }, []);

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
    const resize = () => {
      const rect = container.getBoundingClientRect();
      overlay.width = rect.width;
      overlay.height = rect.height;
      drawOverlay();
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(container);
    return () => ro.disconnect();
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

    if (spreadResult && spreadResult.snapshots.length > 0) {
      ctx.save();
      ctx.translate(viewport.offsetX, viewport.offsetY);
      ctx.scale(viewport.scale, viewport.scale);

      const blinkPhase = (Date.now() / 500) % 2 < 1;
      const lastSnap = spreadResult.snapshots[spreadResult.snapshots.length - 1];

      for (let si = 0; si < spreadResult.snapshots.length; si++) {
        const snap = spreadResult.snapshots[si];
        if (snap.vertices.length < 3) continue;
        const isLast = si === spreadResult.snapshots.length - 1;
        const t = snap.elapsedMinutes / (spreadResult.snapshots[spreadResult.snapshots.length - 1]?.elapsedMinutes || 1);
        const alpha = 0.15 + t * 0.25;

        ctx.beginPath();
        ctx.moveTo(snap.vertices[0].x, snap.vertices[0].y);
        for (let vi = 1; vi < snap.vertices.length; vi++) {
          ctx.lineTo(snap.vertices[vi].x, snap.vertices[vi].y);
        }
        ctx.closePath();

        if (!isLast) {
          ctx.strokeStyle = `rgba(255, 140, 0, ${alpha})`;
          ctx.lineWidth = 1.5 / viewport.scale;
          ctx.setLineDash([4 / viewport.scale, 4 / viewport.scale]);
          ctx.stroke();
          ctx.setLineDash([]);

          ctx.fillStyle = `rgba(255, 80, 0, ${alpha * 0.15})`;
          ctx.fill();
        }
      }

      if (lastSnap.vertices.length >= 3) {
        ctx.beginPath();
        ctx.moveTo(lastSnap.vertices[0].x, lastSnap.vertices[0].y);
        for (let vi = 1; vi < lastSnap.vertices.length; vi++) {
          ctx.lineTo(lastSnap.vertices[vi].x, lastSnap.vertices[vi].y);
        }
        ctx.closePath();

        const glowColor = blinkPhase ? 'rgba(255, 100, 0, 0.12)' : 'rgba(255, 140, 0, 0.08)';
        ctx.fillStyle = glowColor;
        ctx.fill();

        ctx.strokeStyle = blinkPhase ? '#ff6400' : '#ff8c00';
        ctx.lineWidth = 3 / viewport.scale;
        ctx.setLineDash([8 / viewport.scale, 6 / viewport.scale]);
        ctx.lineDashOffset = (Date.now() / 80) % 14;
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.strokeStyle = blinkPhase ? 'rgba(255, 200, 100, 0.6)' : 'rgba(255, 180, 80, 0.4)';
        ctx.lineWidth = 1 / viewport.scale;
        ctx.stroke();
      }

      ctx.restore();
    }
  }, [viewport, polygons, polyPoints, drawingPolygon, toolMode, cursorPixel, spreadResult]);

  useEffect(() => {
    if (!spreadResult || spreadResult.snapshots.length === 0) {
      requestAnimationFrame(drawOverlay);
      return;
    }
    let rafId: number;
    const animate = () => {
      drawOverlay();
      rafId = requestAnimationFrame(animate);
    };
    rafId = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(rafId);
  }, [drawOverlay, spreadResult]);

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
    const t = estimateTemperatureFromColor(r, g, b);
    const normalized = (t - tempRange[0]) / denom;
    return Math.floor(normalized * 16383);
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
      const temp = estimateTemperatureFromColor(rgba[0], rgba[1], rgba[2]);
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
        const t = estimateTemperatureFromColor(rgba[0], rgba[1], rgba[2]);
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
