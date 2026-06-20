import type {
  FrameMetadata,
  SessionStats,
  StitcherSessionOptions,
  ColormapName,
  ProcessNextFrameResult,
  MosaicImageResult,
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
};
