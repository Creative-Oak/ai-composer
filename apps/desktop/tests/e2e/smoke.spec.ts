import { test, expect } from "@playwright/test";
import { _electron as electron } from "playwright";
import path from "node:path";
import fs from "node:fs";
import { spawnSync } from "node:child_process";

function hasBinary(binary: string): boolean {
  return spawnSync("which", [binary], { stdio: "ignore" }).status === 0;
}

function resolveMainEntry(): string | undefined {
  const candidates = [
    "dist/main/main.js",
    "dist/main/main.mjs",
    "dist/main/index.js",
    "dist/main/index.mjs"
  ];

  for (const candidate of candidates) {
    const fullPath = path.resolve(process.cwd(), candidate);
    if (fs.existsSync(fullPath)) {
      return fullPath;
    }
  }

  return undefined;
}

test("smoke: open/create/start/switch/restart/restore", async () => {
  const required = ["tmux", "codex", "claude"];
  const missing = required.filter((name) => !hasBinary(name));
  test.skip(missing.length > 0, `missing dependencies for smoke test: ${missing.join(", ")}`);

  const entry = resolveMainEntry();
  test.skip(!entry, "desktop build artifact missing; run npm run build -w apps/desktop first");

  const workspacePath = process.env.E2E_WORKSPACE ?? path.resolve(process.cwd(), "../..");

  const launch = async () => {
    const electronApp = await electron.launch({ args: [entry as string] });
    const window = await electronApp.firstWindow();
    return { electronApp, window };
  };

  let { electronApp, window } = await launch();

  await window.getByTestId("workspace-path-input").fill(workspacePath);
  await window.getByTestId("open-workspace-btn").click();
  await expect(window.getByTestId("workspace-name")).toContainText("Workspace:");

  await window.getByTestId("create-agent-provider").selectOption("codex");
  await window.getByTestId("create-agent-name").fill("codex-e2e");
  await window.getByTestId("create-agent-submit").click();

  await window.getByTestId("create-agent-provider").selectOption("claude");
  await window.getByTestId("create-agent-name").fill("claude-e2e");
  await window.getByTestId("create-agent-submit").click();

  const codexRow = window.locator("tr", { hasText: "codex-e2e" });
  await codexRow.click();
  await window.getByRole("button", { name: "Start" }).click();
  await expect(window.getByTestId("terminal-target")).toContainText("beam-");
  const targetA = await window.getByTestId("terminal-target").textContent();

  const claudeRow = window.locator("tr", { hasText: "claude-e2e" });
  await claudeRow.click();
  await window.getByRole("button", { name: "Start" }).click();
  await expect(window.getByTestId("terminal-target")).toContainText("beam-");
  const targetB = await window.getByTestId("terminal-target").textContent();

  expect(targetA).not.toBe(targetB);

  await electronApp.close();

  ({ electronApp, window } = await launch());

  await expect(window.getByTestId("workspace-name")).toContainText("Workspace:");
  await expect(window.getByTestId("terminal-target")).toContainText("beam-");

  await electronApp.close();
});
