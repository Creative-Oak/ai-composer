import { describe, expect, it, vi } from "vitest";

const exposed: Record<string, unknown> = {};

vi.mock("electron", () => {
  return {
    contextBridge: {
      exposeInMainWorld: (key: string, value: unknown) => {
        exposed[key] = value;
      }
    },
    ipcRenderer: {
      invoke: vi.fn(),
      on: vi.fn(),
      removeListener: vi.fn()
    }
  };
});

describe("preload api", () => {
  it("exposes beam api surface", async () => {
    await import("../../src/preload/index");
    const api = exposed.beam as Record<string, unknown>;

    expect(api).toBeDefined();
    expect(typeof api.preflight).toBe("function");
    expect(typeof api.dispatchIntent).toBe("function");
    expect(typeof api.subscribeEvents).toBe("function");
    expect(typeof api.openWorkspace).toBe("function");
    expect(typeof api.listWorkspaces).toBe("function");
    expect(typeof api.listAgents).toBe("function");
    expect(typeof api.reconcileWorkspace).toBe("function");
    expect(typeof api.getUiSessionState).toBe("function");
    expect(typeof api.setUiSessionState).toBe("function");
  });
});
