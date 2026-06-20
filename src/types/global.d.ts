import type {
  FrameMetadata,
  SessionStats,
  StitcherSessionOptions,
  ColormapName,
  ProcessNextFrameResult,
  MosaicImageResult,
  DirtyRect,
  FuelModelEntry,
  FireSpreadParams,
  FireSpreadResult,
} from './index';

export interface StitcherAPI {
  openSeqFile: () => Promise<string | null>;
  exportImage: (defaultName?: string) => Promise<string | null>;
  hasNativeModule: () => boolean;

  createSession: (options?: StitcherSessionOptions) => number | undefined;
  destroySession: (sessionId: number) => void | undefined;
  openSeqStream: (sessionId: number, filePath: string) => boolean | undefined;
  processNextFrame: (sessionId: number) => ProcessNextFrameResult | undefined;
  getFrameMetadata: (sessionId: number, frameIndex: number) => FrameMetadata | null | undefined;
  getMosaicData: (sessionId: number) => MosaicImageResult | undefined;
  getMosaicImage: (sessionId: number, colormap?: ColormapName) => MosaicImageResult | undefined;
  getMosaicDirtyRect: (sessionId: number) => DirtyRect | undefined;
  getSessionStats: (sessionId: number) => SessionStats | undefined;
  resetMosaic: (sessionId: number) => void | undefined;
  pixelToTemperature: (sessionId: number, pixelValue: number) => number | undefined;
  setColormapRange: (sessionId: number, minTemp: number, maxTemp: number) => void | undefined;
  exportMosaic: (sessionId: number, filePath: string, format?: string) => boolean | undefined;

  getFuelModels: () => FuelModelEntry[];
  runFireSpread: (params: FireSpreadParams) => FireSpreadResult;
}

declare global {
  interface Window {
    stitcherAPI: StitcherAPI;
  }
}

export {};
