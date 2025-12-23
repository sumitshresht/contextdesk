
const { 
  app, 
  BrowserWindow, 
  ipcMain, 
  Tray, 
  Menu,
  Notification,
  nativeImage
} = require("electron");

const path = require("path");
const { exec, execSync } = require("child_process");

let win;
let tray;

let backendProcess;

function startBackend() {
  const jarPath = app.isPackaged
    ? path.join(process.resourcesPath, "backend", "contextdesk-backend.jar")
    : path.join(__dirname, "backend", "contextdesk-backend.jar");

  backendProcess = exec(`java -jar "${jarPath}"`, (err) => {
    if (err) console.log("Backend exited:", err);
  });

  console.log("Backend started:", jarPath);
}


// ---------------- WINDOW -----------------
function createWindow() {
  win = new BrowserWindow({
    width: 1200,
    height: 800,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      nodeIntegration: false,
      contextIsolation: true
    }
  });

const isDev = !app.isPackaged;

if (isDev) {
  win.loadURL("http://localhost:3000");
} else {
  const indexPath = path.join(
    process.resourcesPath,
    "ui",
    "build",
    "index.html"
  );
  win.loadFile(indexPath);
}


win.setTitle("ContextDesk");


  // 🔥 Hide instead of quitting
  win.on("close", (event) => {
    if (!app.isQuiting) {
      event.preventDefault();
      win.hide();
    }
  });
}

// ---------------- TRAY -----------------
function createTray() {
  const iconPath = path.join(__dirname, "assets/tray.png");

  let icon = nativeImage.createFromPath(iconPath);
  icon = icon.resize({ width: 24, height: 24 });

  tray = new Tray(icon);

  const contextMenu = Menu.buildFromTemplate([
    {
      label: "Open ContextDesk",
      click: () => win.show()
    },
    {
      label: "Quit",
      click: () => {
        app.isQuiting = true;
        app.quit();
      }
    }
  ]);

  tray.setToolTip("ContextDesk — Productivity Assistant");
  tray.setContextMenu(contextMenu);

  tray.on("click", () => win.show());
}

// ---------------- TERMINAL OPEN -----------------
ipcMain.handle("open-terminal", () => {
  const terminals = [
    "kgx",
    "gnome-terminal",
    "ptyxis",
    "tilix",
    "konsole",
    "xfce4-terminal",
    "kitty",
    "alacritty",
    "xterm"
  ];

  function tryNext(i) {
    if (i >= terminals.length) {
      console.log("No terminal found");
      return;
    }

    exec(terminals[i], (err) => {
      if (err) tryNext(i + 1);
    });
  }

  tryNext(0);
});

// ---------------- UTILS -----------------
function isRunning(name) {
  try {
    execSync(`pgrep -f ${name}`);
    return true;
  } catch {
    return false;
  }
}

function notify(title, body) {
  new Notification({
    title,
    body
  }).show();
}

// ---------------- SMART CONTEXT & NOTIFICATION LOGIC -----------------

let codingTime = 0;
let chillTime = 0;
let studyTime = 0;

let settings = {
  autoContext: true,
  notifications: true,
  notifyCoding: true,
  notifyStudy: true,
  notifyChill: true,
  codingSeconds: 7200,
  studySeconds: 3600,
  chillSeconds: 2700
};

function loadSettings() {
  exec(
    "curl -s http://localhost:8085/settings",
    (err, stdout) => {
      if (!err && stdout) {
        try {
          settings = JSON.parse(stdout);
          console.log("Settings synced");
        } catch {}
      }
    }
  );
}

loadSettings();
setInterval(loadSettings, 30000);


setInterval(() => {

  let mode = null;

  if (isRunning("code") || isRunning("jetbrains")) mode = "coding";
  else if (isRunning("evince") || isRunning("libreoffice")) mode = "study";
  else if (isRunning("firefox") || isRunning("chrome") || isRunning("vlc")) mode = "chill";

  // ---- AUTO CONTEXT ----
  if (settings.autoContext && mode) {
    exec(`curl -X POST http://localhost:8085/context/set/${mode}`, () => {});
  }

  // ---- COUNTERS ----
  if (mode === "coding") codingTime += 5;
  if (mode === "study") studyTime += 5;
  if (mode === "chill") chillTime += 5;

  // ---- NOTIFICATIONS ----
  if (!settings.notifications) return;

  if (settings.notifyCoding && codingTime === settings.codingSeconds) {
    notify("Great Work!", "You've been coding long. Take a short break?");
  }

  if (settings.notifyStudy && studyTime === settings.studySeconds) {
    notify("Focus Champion!", "1 hour of study completed 🔥");
  }

  if (settings.notifyChill && chillTime === settings.chillSeconds) {
    notify("Refocus Time?", "You've chilled enough. Let's get productive 😊");
  }

}, 5000);


// ---------------- APP START -----------------
app.whenReady().then(() => {
  startBackend();
  createWindow();
  createTray();

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
    else win.show();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});

app.on("before-quit", () => {
  app.isQuiting = true;
  if (backendProcess) backendProcess.kill();
});

