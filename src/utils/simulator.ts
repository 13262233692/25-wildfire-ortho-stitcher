import type {
  FrameMetadata,
  SessionStats,
  StitcherSessionOptions,
  ColormapName,
  ProcessNextFrameResult,
  MosaicImageResult,
  FuelModelEntry,
  FireSpreadParams,
  FireSpreadResult,
  RothermelResult,
  SpreadSnapshot,
} from '../types';

interface SimSession {
  options: StitcherSessionOptions;
  frames: FrameMetadata[];
  processed: number;
  total: number;
  mosaicW: number;
  mosaicH: number;
  offsetX: number;
  offsetY: number;
  minTemp: number;
  maxTemp: number;
  startTs: number;
  colormap: ColormapName;
}

const sessions: Map<number, SimSession> = new Map();
let nextId = 1;

function generateSyntheticFrame(
  idx: number,
  w: number,
  h: number,
): { meta: FrameMetadata; pixels: Uint16Array } {
  const cx = w / 2 + (Math.random() - 0.5) * w * 0.3;
  const cy = h / 2 + (Math.random() - 0.5) * h * 0.3;
  const hotspotR = Math.min(w, h) * (0.1 + Math.random() * 0.15);
  const pixels = new Uint16Array(w * h);
  let minV = 16383;
  let maxV = 0;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = x - cx;
      const dy = y - cy;
      const dist = Math.sqrt(dx * dx + dy * dy);
      const hotspot = Math.exp(-(dist * dist) / (hotspotR * hotspotR * 0.5));
      const noise = (Math.random() - 0.5) * 400;
      const bg = 2000 + Math.sin(x * 0.02) * 300 + Math.cos(y * 0.02) * 300;
      const v = Math.floor(bg + hotspot * 14000 + noise);
      const clamped = Math.max(0, Math.min(16383, v));
      pixels[y * w + x] = clamped;
      if (clamped < minV) minV = clamped;
      if (clamped > maxV) maxV = clamped;
    }
  }

  const tMin = minV / 16383 * 600 - 20;
  const tMax = maxV / 16383 * 600 - 20;

  const meta: FrameMetadata = {
    frameIndex: idx,
    timestamp: Date.now() / 1000,
    width: w,
    height: h,
    bitDepth: 14,
    gps: {
      latitude: 30.543 + (Math.random() - 0.5) * 0.01,
      longitude: 114.305 + (Math.random() - 0.5) * 0.01,
      altitude: 200 + Math.random() * 50,
    },
    attitude: {
      roll: (Math.random() - 0.5) * 10,
      pitch: (Math.random() - 0.5) * 10,
      yaw: idx * 5 + (Math.random() - 0.5) * 3,
    },
    temperatureRange: { min: tMin, max: tMax },
  };
  return { meta, pixels };
}

function applyColormap(
  pixels: Uint16Array,
  w: number,
  h: number,
  name: ColormapName,
  minT: number,
  maxT: number,
): Uint8ClampedArray {
  const rgba = new Uint8ClampedArray(w * h * 4);
  const denom = Math.max(1e-6, maxT - minT);
  for (let i = 0; i < pixels.length; i++) {
    const t = (pixels[i] / 16383 * 600 - 20 - minT) / denom;
    const clamped = Math.max(0, Math.min(1, t));
    const [r, g, b] = colormapLookup(clamped, name);
    rgba[i * 4] = r;
    rgba[i * 4 + 1] = g;
    rgba[i * 4 + 2] = b;
    rgba[i * 4 + 3] = 255;
  }
  return rgba;
}

function colormapLookup(t: number, name: ColormapName): [number, number, number] {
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
  const arr = stops[name] || stops.iron;
  for (let i = 0; i < arr.length - 1; i++) {
    const [t0, c0] = arr[i];
    const [t1, c1] = arr[i + 1];
    if (t >= t0 && t <= t1) {
      const span = Math.max(1e-9, t1 - t0);
      const tt = (t - t0) / span;
      return [
        Math.round(c0[0] + (c1[0] - c0[0]) * tt),
        Math.round(c0[1] + (c1[1] - c0[1]) * tt),
        Math.round(c0[2] + (c1[2] - c0[2]) * tt),
      ];
    }
  }
  return arr[arr.length - 1][1];
}

export const simStitcherAPI = {
  hasNativeModule: () => true,

  createSession: (options: StitcherSessionOptions = {}): number => {
    const id = nextId++;
    sessions.set(id, {
      options,
      frames: [],
      processed: 0,
      total: 60,
      mosaicW: 640,
      mosaicH: 512,
      offsetX: 0,
      offsetY: 0,
      minTemp: -20,
      maxTemp: 600,
      startTs: Date.now(),
      colormap: 'iron',
    });
    return id;
  },

  destroySession: (id: number) => {
    sessions.delete(id);
  },

  openSeqStream: (id: number, _path: string): boolean => {
    const s = sessions.get(id);
    if (!s) return false;
    s.startTs = Date.now();
    s.processed = 0;
    s.frames = [];
    return true;
  },

  processNextFrame: (id: number): ProcessNextFrameResult => {
    const s = sessions.get(id);
    if (!s) return { success: false, frameIndex: -1, featureMatches: 0, inlierRatio: 0, message: 'No session', skipped: false };
    if (s.processed >= s.total) {
      return { success: false, frameIndex: s.processed, featureMatches: 0, inlierRatio: 0, message: 'No more frames', skipped: false };
    }
    const idx = s.processed;
    const { meta } = generateSyntheticFrame(idx, 320, 256);
    s.frames.push(meta);
    s.processed++;
    s.mosaicW = 640 + Math.floor(idx * 1.5);
    s.mosaicH = 512 + Math.floor(idx * 1.2);
    const skipped = Math.random() < 0.15;
    return {
      success: true,
      frameIndex: idx,
      featureMatches: skipped ? 0 : 80 + Math.floor(Math.random() * 120),
      inlierRatio: skipped ? 0 : 0.6 + Math.random() * 0.35,
      message: skipped ? 'Skipped (low texture)' : 'OK',
      skipped,
      metadata: meta,
    };
  },

  getFrameMetadata: (id: number, idx: number): FrameMetadata | null => {
    return sessions.get(id)?.frames[idx] || null;
  },

  getMosaicImage: (id: number, colormap: ColormapName = 'iron'): MosaicImageResult => {
    const s = sessions.get(id);
    if (!s) return { width: 0, height: 0, data: new Uint8Array(), minTemp: 0, maxTemp: 0 };
    s.colormap = colormap;
    const w = s.mosaicW;
    const h = s.mosaicH;
    const pixels = new Uint16Array(w * h);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const n = s.processed;
        const cx = w / 2 + Math.sin(x * 0.01 + n * 0.1) * w * 0.2;
        const cy = h / 2 + Math.cos(y * 0.01 + n * 0.1) * h * 0.2;
        const dx = x - cx;
        const dy = y - cy;
        const dist = Math.sqrt(dx * dx + dy * dy);
        const hotspot = Math.exp(-(dist * dist) / ((w * 0.15) ** 2));
        const v = 2000 + hotspot * 14000 + (Math.random() - 0.5) * 300;
        pixels[y * w + x] = Math.max(0, Math.min(16383, Math.floor(v)));
      }
    }
    const rgba = applyColormap(pixels, w, h, colormap, s.minTemp, s.maxTemp);
    return {
      width: w,
      height: h,
      data: new Uint8Array(rgba.buffer),
      minTemp: s.minTemp,
      maxTemp: s.maxTemp,
    };
  },

  getMosaicDirtyRect: (id: number) => {
    const s = sessions.get(id);
    if (!s) return { x: 0, y: 0, width: 0, height: 0 };
    return {
      x: Math.max(0, s.mosaicW - 200),
      y: Math.max(0, s.mosaicH - 150),
      width: 200,
      height: 150,
    };
  },

  getSessionStats: (id: number): SessionStats => {
    const s = sessions.get(id);
    if (!s) {
      return { totalFrames: 0, processedFrames: 0, mosaicWidth: 0, mosaicHeight: 0, fps: 0, featureMatches: 0, inlierRatio: 0 };
    }
    const elapsed = (Date.now() - s.startTs) / 1000;
    const fps = elapsed > 0 ? s.processed / elapsed : 0;
    return {
      totalFrames: s.total,
      processedFrames: s.processed,
      mosaicWidth: s.mosaicW,
      mosaicHeight: s.mosaicH,
      fps,
      featureMatches: s.processed > 0 ? 80 + Math.floor(Math.random() * 120) : 0,
      inlierRatio: s.processed > 0 ? 0.6 + Math.random() * 0.35 : 0,
    };
  },

  resetMosaic: (id: number) => {
    const s = sessions.get(id);
    if (s) {
      s.processed = 0;
      s.frames = [];
      s.mosaicW = 640;
      s.mosaicH = 512;
      s.startTs = Date.now();
    }
  },

  pixelToTemperature: (_id: number, pixel: number): number => {
    return pixel / 16383 * 600 - 20;
  },

  setColormapRange: (id: number, minT: number, maxT: number) => {
    const s = sessions.get(id);
    if (s) {
      s.minTemp = minT;
      s.maxTemp = maxT;
    }
  },

  exportMosaic: (_id: number, _path: string, _format?: string): boolean => {
    return true;
  },

  getFuelModels: (): FuelModelEntry[] => {
    return [
      { id: 1, name: '短草草原', depth: 0.305 },
      { id: 2, name: '稀疏灌木', depth: 0.305 },
      { id: 3, name: '茂密高草', depth: 0.762 },
      { id: 4, name: '灌木丛', depth: 1.829 },
      { id: 5, name: '灌木/针叶混合', depth: 0.610 },
      { id: 6, name: '针叶落叶层', depth: 0.076 },
      { id: 7, name: '针叶枯枝层', depth: 0.076 },
      { id: 8, name: '密实落叶层', depth: 0.076 },
      { id: 9, name: '硬木落叶层', depth: 0.076 },
      { id: 10, name: '针叶/灌木混交林', depth: 0.305 },
      { id: 11, name: '采伐迹地轻', depth: 0.305 },
      { id: 12, name: '采伐迹地中', depth: 0.711 },
      { id: 13, name: '采伐迹地重', depth: 0.711 },
    ];
  },

  runFireSpread: (params: FireSpreadParams): FireSpreadResult => {
    const baseRos = 0.5 + params.windSpeed * 0.15;
    const windRad = params.windDirection * Math.PI / 180;
    const slopeRad = params.slopeAspect * Math.PI / 180;

    const rothermel: RothermelResult = {
      ros: baseRos,
      rosMax: baseRos * 1.3,
      rosBack: baseRos * 0.15,
      flameLength: 0.5 + baseRos * 0.8,
      firelineIntensity: baseRos * 250,
      spreadDirection: params.windDirection,
      reactionIntensity: baseRos * 100,
    };

    const snapshots: SpreadSnapshot[] = [];
    const nVerts = 36;
    const dt = params.timeStep;
    const steps = Math.ceil(params.forecastMinutes / dt);
    const firePoints = params.fireFrontPoints.length > 0 ? params.fireFrontPoints : [{ x: 320, y: 256 }];

    for (let s = 0; s <= steps; s++) {
      const t = s * dt;
      if (t > params.forecastMinutes) break;
      if (s % 5 !== 0 && t < params.forecastMinutes) continue;

      const cx = firePoints.reduce((a, p) => a + p.x, 0) / firePoints.length;
      const cy = firePoints.reduce((a, p) => a + p.y, 0) / firePoints.length;
      const headDist = baseRos * t * 60;

      const vertices: Array<{ x: number; y: number }> = [];
      for (let i = 0; i < nVerts; i++) {
        const angle = 2 * Math.PI * i / nVerts;
        const cosDiff = Math.cos(angle - windRad);
        const windFactor = cosDiff > 0
          ? 1 + (rothermel.rosMax / rothermel.rosBack - 1) * cosDiff
          : 1 - (1 - rothermel.rosBack / rothermel.ros) * Math.abs(cosDiff);
        const cosSlope = Math.cos(angle - slopeRad);
        const slopeFactor = cosSlope > 0 && params.slope > 0
          ? 1 + 2 * Math.tan(params.slope * Math.PI / 180) * cosSlope
          : 1;
        const r = headDist * windFactor * slopeFactor;
        vertices.push({
          x: cx + r * Math.cos(angle),
          y: cy + r * Math.sin(angle),
        });
      }

      const area = Math.abs(vertices.reduce((sum, v, i) => {
        const next = vertices[(i + 1) % vertices.length];
        return sum + v.x * next.y - next.x * v.y;
      }, 0)) / 2 / 10000;

      const warnings = params.facilities
        .filter(f => {
          const dx = f.x - cx;
          const dy = f.y - cy;
          const dist = Math.sqrt(dx * dx + dy * dy);
          return dist < f.warningRadius + headDist;
        })
        .map(f => {
          const dx = f.x - cx;
          const dy = f.y - cy;
          const dist = Math.sqrt(dx * dx + dy * dy) - headDist;
          const eta = dist > 0 ? dist / (baseRos * 60) : 0;
          const severity: 'critical' | 'high' | 'moderate' = dist < f.warningRadius * 0.3 ? 'critical' : dist < f.warningRadius * 0.6 ? 'high' : 'moderate';
          return {
            facilityId: f.id,
            facilityName: f.name,
            facilityType: f.type,
            distance: Math.max(0, dist),
            etaMinutes: eta,
            severity,
          };
        });

      snapshots.push({
        elapsedMinutes: t,
        maxRos: baseRos * 1.3 * windFactor_max(windRad, nVerts),
        avgRos: baseRos,
        areaHectares: area,
        vertices,
        warnings,
      });
    }

    const allWarnings = snapshots.flatMap(s => s.warnings);
    const uniqueWarnings = Array.from(
      new Map(allWarnings.map(w => [w.facilityId + ':' + w.severity, w])).values()
    ).sort((a, b) => a.distance - b.distance);

    return { rothermel, snapshots, warnings: uniqueWarnings };
  },
};

function windFactor_max(windRad: number, nVerts: number): number {
  let maxF = 0;
  for (let i = 0; i < nVerts; i++) {
    const angle = 2 * Math.PI * i / nVerts;
    const cosDiff = Math.cos(angle - windRad);
    const f = cosDiff > 0 ? 1 + 1.5 * cosDiff : 1;
    if (f > maxF) maxF = f;
  }
  return maxF;
}
