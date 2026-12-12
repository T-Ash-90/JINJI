const { app, BrowserWindow, dialog } = require('electron');
const { spawn, execSync } = require('child_process');
const path = require('path');
const http = require('http');

let backendProcess;
let backendStopping = false;
let mainWindow;

// -------------------------
// Start backend using .venv
// -------------------------
function startBackend() {
  let python;

  if (process.platform === 'win32') {
    python = path.join(__dirname, '../.venv', 'Scripts', 'python.exe');
  } else {
    python = path.join(__dirname, '../.venv', 'bin', 'python');
  }

  const script = path.join(__dirname, '../backend/run.py');

  backendProcess = spawn(python, [script], {
    stdio: 'inherit',
    detached: true,
  });

  // Crash detection: if the backend dies on its own, surface it.
  backendProcess.on('exit', (code) => {
    console.log(`Backend exited with code ${code}`);
    if (code !== 0 && code !== null && !backendStopping) {
      dialog.showErrorBox(
        'JINJI backend crashed',
        `The backend exited unexpectedly (code ${code}).\n` +
        'A previous JINJI instance may still be holding port 8000.\n' +
        'Try: lsof -i:8000 and kill the stale process.'
      );
    }
  });
}

// -------------------------
// Stop backend (kill full process tree, once)
// -------------------------
function stopBackend() {
  if (!backendProcess || backendStopping) return;
  backendStopping = true;

  console.log('Stopping backend...');
  try {
    if (process.platform === 'win32') {
      execSync(`taskkill /PID ${backendProcess.pid} /T /F`);
    } else {
      process.kill(-backendProcess.pid, 'SIGTERM');
    }
  } catch (err) {
    console.error('Error stopping backend:', err);
  }
}

// -------------------------
// Poll backend readiness — only trust OUR backend,
// verified via /status, so a stale orphan on port 8000
// is not mistaken for a successful start.
// -------------------------
function waitForBackend(url, timeout = 30000, interval = 500) {
  const startTime = Date.now();

  const getStatus = () => new Promise((resolve) => {
    http.get(`${url}/status`, (res) => {
      let body = '';
      res.on('data', (chunk) => (body += chunk));
      res.on('end', () => {
        try {
          const parsed = JSON.parse(body);
          resolve(parsed.app === 'JINJI' ? parsed : null);
        } catch {
          resolve(null);
        }
      });
    }).on('error', () => resolve(null));
  });

  return new Promise((resolve, reject) => {
    const check = async () => {
      const status = await getStatus();
      if (status && backendProcess && status.pid === backendProcess.pid) {
        resolve(status);
      } else if (Date.now() - startTime > timeout) {
        reject(new Error(
          status
            ? 'Another JINJI backend is already running on port 8000'
            : 'Backend did not start in time'
        ));
      } else {
        setTimeout(check, interval);
      }
    };
    check();
  });
}

// -------------------------
// Create main window (shows loading state)
// -------------------------
function createMainWindow() {
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      webSecurity: true,
    },
    icon: path.join(__dirname, '../frontend/assets/images/jinji.png'),
  });

  // Load local loading page first, swap to backend once ready
  mainWindow.loadFile(path.join(__dirname, 'loading.html'));
  mainWindow.on('closed', () => stopBackend());
}

// -------------------------
// App lifecycle
// -------------------------
app.whenReady().then(async () => {
  startBackend();
  createMainWindow();

  try {
    console.log('Waiting for backend to be ready...');
    await waitForBackend('http://127.0.0.1:8000');
    console.log('Backend ready.');
    mainWindow.loadURL('http://127.0.0.1:8000');
  } catch (err) {
    console.error(err);
    dialog.showErrorBox('JINJI failed to start', String(err));
    stopBackend();
    app.quit();
  }
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

app.on('will-quit', () => stopBackend());

process.on('SIGINT', () => {
  stopBackend();
  app.quit();
});
process.on('SIGTERM', () => {
  stopBackend();
  app.quit();
});
