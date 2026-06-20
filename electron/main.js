const { app, BrowserWindow, ipcMain, dialog } = require('electron');
const path = require('path');

let mainWindow = null;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1600,
    height: 1000,
    minWidth: 1200,
    minHeight: 800,
    title: '森林防火航测影像正射拼接工作台',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false,
    },
  });

  if (process.env.NODE_ENV === 'development') {
    mainWindow.loadURL('http://localhost:5173');
    mainWindow.webContents.openDevTools();
  } else {
    mainWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

app.whenReady().then(() => {
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

ipcMain.handle('open-seq-file', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: '选择红外视频流文件',
    filters: [{ name: 'SEQ 红外视频', extensions: ['seq'] }],
    properties: ['openFile'],
  });
  if (result.canceled || result.filePaths.length === 0) return null;
  return result.filePaths[0];
});

ipcMain.handle('export-image', async (event, defaultName) => {
  const result = await dialog.showSaveDialog(mainWindow, {
    title: '导出正射热力图',
    defaultPath: defaultName || 'orthomosaic.png',
    filters: [
      { name: 'PNG 图像', extensions: ['png'] },
      { name: 'TIFF 图像', extensions: ['tiff', 'tif'] },
    ],
  });
  if (result.canceled) return null;
  return result.filePath;
});
