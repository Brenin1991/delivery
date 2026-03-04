const { app, BrowserWindow, ipcMain, Menu } = require('electron');
const path = require('path');

let mainWindow;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    title: 'Gestão — Admin',
    frame: false,
    webPreferences: {
      nodeIntegration: true,
      contextIsolation: true,
      preload: path.join(__dirname, 'preload.cjs'),
    },
  });

  Menu.setApplicationMenu(null);

  // Sempre usar a mesma versão que está online (Fly). Só carrega local em dev (localhost) ou com ELECTRON_LOAD_DIST=1 (testar build).
  const ADMIN_URL = 'https://delivery-admin-green-brook-3631.fly.dev';
  const loadDist = process.env.ELECTRON_LOAD_DIST === '1';
  const isDev = !loadDist && (process.env.NODE_ENV === 'development' || !app.isPackaged);

  if (loadDist) {
    const indexPath = path.join(__dirname, '..', 'dist', 'index.html');
    mainWindow.loadFile(indexPath);
  } else if (isDev) {
    mainWindow.loadURL('http://localhost:5174');
  } else {
    // Limpa cache para sempre carregar a versão atual do site (evita versão antiga em cache)
    mainWindow.webContents.session.clearCache().then(() => {
      mainWindow.loadURL(ADMIN_URL);
    });
  }

  if (!app.isPackaged) mainWindow.webContents.openDevTools();

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

app.whenReady().then(createWindow);

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

app.on('activate', () => {
  if (mainWindow === null) createWindow();
});

ipcMain.handle('window-minimize', () => {
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.minimize();
});
ipcMain.handle('window-maximize', () => {
  if (mainWindow && !mainWindow.isDestroyed()) {
    if (mainWindow.isMaximized()) mainWindow.unmaximize();
    else mainWindow.maximize();
  }
});
ipcMain.handle('window-close', () => {
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.close();
});
ipcMain.handle('window-is-maximized', () => {
  return mainWindow && !mainWindow.isDestroyed() && mainWindow.isMaximized();
});

ipcMain.handle('print-comanda', async (_, html) => {
  if (!mainWindow) return;
  const printWindow = new BrowserWindow({
    show: false,
    webPreferences: { nodeIntegration: false },
  });
  printWindow.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);
  return new Promise((resolve) => {
    printWindow.webContents.on('did-finish-load', () => {
      printWindow.webContents.print({ silent: true, printBackground: true }, (success) => {
        printWindow.close();
        resolve(success);
      });
    });
  });
});
