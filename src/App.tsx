import { useState, useEffect, useRef, useCallback } from 'react';
import Toolbar from './components/Toolbar';
import MosaicCanvas from './components/MosaicCanvas';
import SidePanel from './components/SidePanel';
import TemperatureBar from './components/TemperatureBar';
import FireSpreadPanel from './components/FireSpreadPanel';
import { getStitcherAPI } from './utils/api';
import type {
  FrameMetadata,
  SessionStats,
  FirePolygon,
  ColormapName,
  TemperatureReading,
  FireSpreadResult,
  SpreadWarning,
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
  const [spreadResult, setSpreadResult] = useState<FireSpreadResult | null>(null);
  const [spreadWarnings, setSpreadWarnings] = useState<SpreadWarning[]>([]);
  const [showWarningModal, setShowWarningModal] = useState(false);
  const [dismissedWarnings, setDismissedWarnings] = useState<Set<string>>(new Set());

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

  useEffect(() => {
    const criticalWarnings = spreadWarnings.filter(
      w => w.severity === 'critical' && !dismissedWarnings.has(w.facilityId)
    );
    if (criticalWarnings.length > 0) {
      setShowWarningModal(true);
    }
  }, [spreadWarnings, dismissedWarnings]);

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
    setSpreadResult(null);
    setSpreadWarnings([]);
    setDismissedWarnings(new Set());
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

  const handleSpreadResult = useCallback((result: FireSpreadResult | null) => {
    setSpreadResult(result);
  }, []);

  const handleWarnings = useCallback((warnings: SpreadWarning[]) => {
    setSpreadWarnings(warnings);
  }, []);

  const handleDismissWarning = useCallback(() => {
    const criticalIds = spreadWarnings
      .filter(w => w.severity === 'critical')
      .map(w => w.facilityId);
    setDismissedWarnings(prev => {
      const next = new Set(prev);
      criticalIds.forEach(id => next.add(id));
      return next;
    });
    setShowWarningModal(false);
  }, [spreadWarnings]);

  const fireFrontPoints = polygons
    .filter(p => p.label.startsWith('火线'))
    .flatMap(p => p.points);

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
            spreadResult={spreadResult}
          />
          <TemperatureBar
            minTemp={tempRange[0]}
            maxTemp={tempRange[1]}
            colormap={colormap}
            onRangeChange={(min, max) => setTempRange([min, max])}
            cursorTemp={cursorTemp}
          />
          <FireSpreadPanel
            sessionId={sessionId}
            fireFrontPoints={fireFrontPoints}
            onSpreadResult={handleSpreadResult}
            onWarnings={handleWarnings}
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

      {showWarningModal && (
        <div className="warning-modal-overlay" onClick={handleDismissWarning}>
          <div className="warning-modal" onClick={e => e.stopPropagation()}>
            <div className="warning-modal-title">
              ⚠️ 火势蔓延预警
            </div>
            <div className="warning-modal-list">
              {spreadWarnings
                .filter(w => w.severity === 'critical' && !dismissedWarnings.has(w.facilityId))
                .map((w, i) => (
                  <div key={i} className={`warning-modal-item ${w.severity}`}>
                    <div>
                      <div className="warning-modal-facility">
                        {w.severity === 'critical' ? '🔴' : w.severity === 'high' ? '🟠' : '🟡'}
                        {' '}{w.facilityName}
                      </div>
                      <div className="warning-modal-detail">
                        类型: {w.facilityType} | 距火线: {w.distance.toFixed(0)}m | 预计 {w.etaMinutes.toFixed(0)} 分钟到达
                      </div>
                    </div>
                  </div>
                ))}
            </div>
            <button className="warning-modal-close" onClick={handleDismissWarning}>
              我已知晓
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
