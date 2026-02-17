import { describe, expect, it } from "vitest";
import { applyEventToAgents } from "../../src/renderer/state";
import type { Agent } from "../../src/shared/contracts";

function agent(): Agent {
  return {
    id: "a1",
    workspaceId: "w1",
    providerId: "codex",
    name: "agent-1",
    status: "created",
    cwd: "/tmp/repo",
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };
}

describe("renderer agent state reducer", () => {
  it("updates pane on attach and clears on detach", () => {
    const initial = [agent()];

    const attached = applyEventToAgents(initial, {
      type: "PaneAttached",
      agentId: "a1",
      pane: { session: "s", window: "0", pane: "1" }
    });
    const [attachedFirst] = attached;
    expect(attachedFirst?.paneRef?.session).toBe("s");

    const detached = applyEventToAgents(attached, {
      type: "PaneDetached",
      agentId: "a1"
    });
    const [detachedFirst] = detached;
    expect(detachedFirst?.paneRef).toBeUndefined();
  });

  it("updates status without losing existing pane", () => {
    const initial: Agent[] = [
      {
        ...agent(),
        paneRef: { session: "s", window: "0", pane: "2" }
      }
    ];

    const updated = applyEventToAgents(initial, {
      type: "AgentStateChanged",
      agentId: "a1",
      status: "running"
    });

    const [updatedFirst] = updated;
    expect(updatedFirst?.status).toBe("running");
    expect(updatedFirst?.paneRef?.pane).toBe("2");
  });

  it("ignores reconcile events in agent reducer", () => {
    const initial = [agent()];
    const updated = applyEventToAgents(initial, {
      type: "ReconcileCompleted",
      workspaceId: "w1",
      repairedAgents: [],
      orphanPanes: []
    });

    expect(updated).toEqual(initial);
  });
});
