import { useState, useEffect, useRef, useCallback } from 'react';
import Toolbar from './components/Toolbar';
import MosaicCanvas from './components/MosaicCanvas';
import SidePanel from './components/SidePanel';
import TemperatureBar from './components/TemperatureBar';
import { getStitcherAPI } from './utils/api';
import type {
  FrameMetadata,
  SessionStats,
  FirePolygon,
  ColormapName,
  TemperatureReading,
} from './types';
import './styles/App.css';

export type ToolMode = 'pan' | 'measure' | 'polygon';

export default function App() {
  const [sessionId, setSessionId] = useState<number | null>(null);
  const [stats, setStats] = useState<SessionStats>({
    totalFrames: 0, processedFrames: 0, mosaicWidth: 0, mosaicHeight: 0,
    fps: 0, featureMatches: 0, inlierRatio: 0,
  });
  const [currentMeta, setCurrentMeta] = useState<FrameMetadata | null>(null);
  const [colormap, setColormap] = useState<ColormapName>('iron');
  const [tempRange, setTempRange] = useState<[number, number]>([-20, 600]);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [toolMode, setToolMode] = useState<ToolMode>('pan');
  const [polygons, setPolygons] = useState<FirePolygon[]>([]);
  const [drawingPolygon, setDrawingPolygon] = useState(false);
  const [cursorTemp, setCursorTemp] = useState<TemperatureReading | null>(null);
  const [hasNative, setHasNative] = useState(true);
  const [mosaicVersion, setMosaicVersion] = useState(0);

  const playRafRef = useRef<number | null>(null);
  const statsIntervalRef = useRef<number | null>(null);
  const lastFrameTimeRef = useRef(0);
  const minFrameIntervalRef = useRef(80);

  useEffect(() => {
    const api = getStitcherAPI();
    setHasNative(api.hasNativeModule());
    const id = api.createSession({
      featureType: 'orb',
      maxFeatures: 2000,
      matchRatio: 0.75,
      ransacThreshold: 3.0,
    });
    if (id !== undefined) {
      setSessionId(id);
    }
    return () => {
      if (id !== undefined) api.destroySession(id);
    };
  }, []);

  useEffect(() => {
    if (sessionId === null) return;
    statsIntervalRef.current = window.setInterval(() => {
      const api = getStitcherAPI();
      const s = api.getSessionStats(sessionId);
      if (s) setStats(s);
    }, 300);
    return () => {
      if (statsIntervalRef.current) clearInterval(statsIntervalRef.current);
    };
  }, [sessionId]);

  useEffect(() => {
    if (sessionId === null) return;
    const api = getStitcherAPI();
    api.setColormapRange(sessionId, tempRange[0], tempRange[1]);
  }, [sessionId, tempRange]);

  const openSeqFile = useCallback(async () => {
    if (sessionId === null) return;
    const api = getStitcherAPI();
    const path = await api.openSeqFile();
    if (!path) return;
    setIsLoading(true);
    setIsPlaying(false);
    api.resetMosaic(sessionId);
    const ok = api.openSeqStream(sessionId, path);
    setIsLoading(false);
    if (ok) {
      setMosaicVersion(v => v + 1);
    }
  }, [sessionId]);

  const processOneFrame = useCallback(() => {
    if (sessionId === null) return;
    const api = getStitcherAPI();
    const result = api.processNextFrame(sessionId);
    if (!result) return;
    if (result.metadata) setCurrentMeta(result.metadata);
    setMosaicVersion(v => v + 1);
    return result.success;
  }, [sessionId]);

  useEffect(() => {
    if (!isPlaying) {
      if (playRafRef.current !== null) {
        cancelAnimationFrame(playRafRef.current);
        playRafRef.current = null;
      }
      return;
    }

    const tick = () => {
      const now = performance.now();
      const elapsed = now - lastFrameTimeRef.current;

      if (elapsed >= minFrameIntervalRef.current) {
        const t0 = performance.now();
        const ok = processOneFrame();
        const processTime = performance.now() - t0;

        if (ok === false) {
          setIsPlaying(false);
          return;
        }

        if (processTime > 100) {
          minFrameIntervalRef.current = Math.min(500, minFrameIntervalRef.current + 20);
        } else if (processTime < 30) {
          minFrameIntervalRef.current = Math.max(40, minFrameIntervalRef.current - 5);
        }

        lastFrameTimeRef.current = now;
      }

      playRafRef.current = requestAnimationFrame(tick);
    };

    playRafRef.current = requestAnimationFrame(tick);

    return () => {
      if (playRafRef.current !== null) {
        cancelAnimationFrame(playRafRef.current);
        playRafRef.current = null;
      }
    };
  }, [isPlaying, processOneFrame]);

  const resetMosaic = useCallback(() => {
    if (sessionId === null) return;
    const api = getStitcherAPI();
    api.resetMosaic(sessionId);
    setCurrentMeta(null);
    setPolygons([]);
    setMosaicVersion(v => v + 1);
    setIsPlaying(false);
  }, [sessionId]);

  const exportImage = useCallback(async () => {
    if (sessionId === null) return;
    const api = getStitcherAPI();
    const path = await api.exportImage();
    if (!path) return;
    const ext = path.toLowerCase().endsWith('.tiff') || path.toLowerCase().endsWith('.tif') ? 'tiff' : 'png';
    api.exportMosaic(sessionId, path, ext);
  }, [sessionId]);

  const handlePolygonComplete = useCallback((poly: FirePolygon) => {
    setPolygons(prev => [...prev, poly]);
    setDrawingPolygon(false);
  }, []);

  const handleDeletePolygon = useCallback((id: string) => {
    setPolygons(prev => prev.filter(p => p.id !== id));
  }, []);

  return (
    <div className="app-root">
      <header className="app-header">
        <div className="app-title">
          <span className="logo">🔥</span>
          <span>森林防火航测影像正射拼接工作台</span>
          {!hasNative && (
            <span className="native-badge">模拟模式</span>
          )}
        </div>
        <Toolbar
          isPlaying={isPlaying}
          setIsPlaying={setIsPlaying}
          toolMode={toolMode}
          setToolMode={setToolMode}
          onOpenFile={openSeqFile}
          onStepFrame={processOneFrame}
          onReset={resetMosaic}
          onExport={exportImage}
          colormap={colormap}
          setColormap={setColormap}
          isLoading={isLoading}
          stats={stats}
          drawingPolygon={drawingPolygon}
          setDrawingPolygon={setDrawingPolygon}
        />
      </header>

      <main className="app-main">
        <section className="canvas-container">
          <MosaicCanvas
            sessionId={sessionId}
            colormap={colormap}
            toolMode={toolMode}
            polygons={polygons}
            drawingPolygon={drawingPolygon}
            onPolygonComplete={handlePolygonComplete}
            onCursorTemp={setCursorTemp}
            mosaicVersion={mosaicVersion}
            tempRange={tempRange}
          />
          <TemperatureBar
            minTemp={tempRange[0]}
            maxTemp={tempRange[1]}
            colormap={colormap}
            onRangeChange={(min, max) => setTempRange([min, max])}
            cursorTemp={cursorTemp}
          />
        </section>

        <SidePanel
          stats={stats}
          metadata={currentMeta}
          polygons={polygons}
          onDeletePolygon={handleDeletePolygon}
          toolMode={toolMode}
        />
      </main>
    </div>
  );
}
