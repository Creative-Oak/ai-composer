import { describe, expect, it } from "vitest";
import { dependencyInstallMap } from "../../src/main/bootstrap/dependencies";

describe("preflight dependency map", () => {
  it("contains installer commands for supported dependencies", () => {
    expect(dependencyInstallMap.tmux).toContain("brew install tmux");
    expect(dependencyInstallMap.codex).toContain("brew install codex");
    expect(dependencyInstallMap.claude).toContain("brew install claude");
    expect(dependencyInstallMap.opencode).toContain("brew install opencode");
  });
});
