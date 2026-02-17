import { app, BrowserWindow } from "electron";
import path from "node:path";
import { createDatabase } from "./state/db";
import {
  AgentRepository,
  LayoutRepository,
  ProviderProfileRepository,
  WorkspaceRepository
} from "./state/repositories";
import { TmuxAdapter } from "./adapters/tmux/tmuxAdapter";
import { OrchestratorEventBus } from "./orchestrator/eventBus";
import { OrchestratorService } from "./orchestrator/service";
import { TerminalManager } from "./orchestrator/terminalManager";
import { registerIpcHandlers } from "./ipc";

const rendererDevUrl = process.env.ELECTRON_RENDERER_URL;
const isDev = Boolean(rendererDevUrl);

async function createWindow(): Promise<void> {
  const mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 1100,
    minHeight: 700,
    webPreferences: {
      preload: path.join(__dirname, "../preload/index.mjs"),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  const db = createDatabase();
  const workspaceRepo = new WorkspaceRepository(db.conn);
  const agentRepo = new AgentRepository(db.conn);
  const layoutRepo = new LayoutRepository(db.conn);
  const providerProfileRepo = new ProviderProfileRepository(db.conn);
  const eventBus = new OrchestratorEventBus();
  const tmuxAdapter = new TmuxAdapter();
  const orchestrator = new OrchestratorService(
    workspaceRepo,
    agentRepo,
    layoutRepo,
    providerProfileRepo,
    tmuxAdapter,
    eventBus
  );
  const terminalManager = new TerminalManager(tmuxAdapter);

  registerIpcHandlers(mainWindow, orchestrator, terminalManager);
  eventBus.subscribe((event) => {
    mainWindow.webContents.send("beam:event", event);
  });

  if (isDev) {
    await mainWindow.loadURL(rendererDevUrl as string);
    mainWindow.webContents.openDevTools({ mode: "detach" });
  } else {
    await mainWindow.loadFile(path.join(__dirname, "../renderer/index.html"));
  }
}

app.whenReady().then(() => {
  createWindow().catch((error: unknown) => {
    const message = error instanceof Error ? error.message : "Unknown startup error";
    console.error(message);
    app.exit(1);
  });

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow().catch((error: unknown) => {
        const message = error instanceof Error ? error.message : "Unknown activation error";
        console.error(message);
      });
    }
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});
