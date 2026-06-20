const { contextBridge, ipcRenderer } = require('electron');

let nativeModule = null;
try {
  const path = require('path');
  const fs = require('fs');
  const possiblePaths = [
    path.join(process.resourcesPath || '', 'native', 'wildfire_stitcher.node'),
    path.join(__dirname, '..', 'native', 'target', 'release', 'wildfire_stitcher.node'),
    path.join(__dirname, '..', 'native', 'target', 'debug', 'wildfire_stitcher.node'),
  ];
  for (const p of possiblePaths) {
    if (fs.existsSync(p)) {
      nativeModule = require(p);
      break;
    }
  }
} catch (e) {
  console.warn('Native module not loaded, using fallback:', e.message);
}

contextBridge.exposeInMainWorld('stitcherAPI', {
  openSeqFile: () => ipcRenderer.invoke('open-seq-file'),
  exportImage: (defaultName) => ipcRenderer.invoke('export-image', defaultName),
  hasNativeModule: () => nativeModule !== null,

  createSession: (options) => nativeModule?.createSession(options || {}),
  destroySession: (sessionId) => nativeModule?.destroySession(sessionId),
  openSeqStream: (sessionId, filePath) => nativeModule?.openSeqStream(sessionId, filePath),
  processNextFrame: (sessionId) => nativeModule?.processNextFrame(sessionId),
  getFrameMetadata: (sessionId, frameIndex) => nativeModule?.getFrameMetadata(sessionId, frameIndex),
  getMosaicData: (sessionId) => nativeModule?.getMosaicData(sessionId),
  getMosaicImage: (sessionId, colormap) => nativeModule?.getMosaicImage(sessionId, colormap || 'iron'),
  getMosaicDirtyRect: (sessionId) => nativeModule?.getMosaicDirtyRect(sessionId),
  getSessionStats: (sessionId) => nativeModule?.getSessionStats(sessionId),
  resetMosaic: (sessionId) => nativeModule?.resetMosaic(sessionId),
  pixelToTemperature: (sessionId, pixelValue) => nativeModule?.pixelToTemperature(sessionId, pixelValue),
  setColormapRange: (sessionId, minTemp, maxTemp) =>
    nativeModule?.setColormapRange(sessionId, minTemp, maxTemp),
  exportMosaic: (sessionId, filePath, format) =>
    nativeModule?.exportMosaic(sessionId, filePath, format || 'png'),

  getFuelModels: () => nativeModule?.getFuelModels() || [],
  runFireSpread: (params) => nativeModule?.runFireSpread(params),
});
