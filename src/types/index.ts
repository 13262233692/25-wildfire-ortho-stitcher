export interface FrameMetadata {
  frameIndex: number;
  timestamp: number;
  width: number;
  height: number;
  bitDepth: number;
  gps: {
    latitude: number;
    longitude: number;
    altitude: number;
  };
  attitude: {
    roll: number;
    pitch: number;
    yaw: number;
  };
  temperatureRange: {
    min: number;
    max: number;
  };
  homography?: number[];
}

export interface SessionStats {
  totalFrames: number;
  processedFrames: number;
  mosaicWidth: number;
  mosaicHeight: number;
  fps: number;
  featureMatches: number;
  inlierRatio: number;
}

export interface MosaicData {
  width: number;
  height: number;
  data: Uint8ClampedArray;
  minTemp: number;
  maxTemp: number;
}

export interface Point {
  x: number;
  y: number;
}

export interface FirePolygon {
  id: string;
  points: Point[];
  color: string;
  label: string;
  avgTemperature: number;
  maxTemperature: number;
}

export interface TemperatureReading {
  x: number;
  y: number;
  temperature: number;
  pixelValue: number;
}

export type ColormapName = 'iron' | 'hot' | 'inferno' | 'jet' | 'gray';

export interface ProcessNextFrameResult {
  success: boolean;
  frameIndex: number;
  featureMatches: number;
  inlierRatio: number;
  message: string;
  skipped: boolean;
  metadata?: FrameMetadata;
}

export interface MosaicImageResult {
  width: number;
  height: number;
  data: Uint8Array;
  minTemp: number;
  maxTemp: number;
}

export interface DirtyRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface StitcherSessionOptions {
  featureType?: 'orb' | 'sift';
  maxFeatures?: number;
  matchRatio?: number;
  ransacThreshold?: number;
  mosaicTileSize?: number;
}
