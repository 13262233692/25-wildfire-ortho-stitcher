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

export interface FuelModelEntry {
  id: number;
  name: string;
  depth: number;
}

export interface FireSpreadParams {
  fuelModelId: number;
  windSpeed: number;
  windDirection: number;
  slope: number;
  slopeAspect: number;
  m1: number;
  m10: number;
  m100: number;
  mlh: number;
  mlw: number;
  forecastMinutes: number;
  timeStep: number;
  fireFrontPoints: Array<{ x: number; y: number }>;
  facilities: Array<{
    id: string;
    name: string;
    x: number;
    y: number;
    type: string;
    warningRadius: number;
  }>;
}

export interface RothermelResult {
  ros: number;
  rosMax: number;
  rosBack: number;
  flameLength: number;
  firelineIntensity: number;
  spreadDirection: number;
  reactionIntensity: number;
}

export interface SpreadSnapshot {
  elapsedMinutes: number;
  maxRos: number;
  avgRos: number;
  areaHectares: number;
  vertices: Array<{ x: number; y: number }>;
  warnings: SpreadWarning[];
}

export interface SpreadWarning {
  facilityId: string;
  facilityName: string;
  facilityType: string;
  distance: number;
  etaMinutes: number;
  severity: 'critical' | 'high' | 'moderate';
}

export interface FireSpreadResult {
  rothermel: RothermelResult;
  snapshots: SpreadSnapshot[];
  warnings: SpreadWarning[];
}

export interface CriticalFacilityInput {
  id: string;
  name: string;
  x: number;
  y: number;
  type: string;
  warningRadius: number;
}
