import { describe, expect, it } from "vitest";
import { chunkString, mapRawToken } from "../../src/main/adapters/tmux/tmuxAdapter";

describe("tmux input helpers", () => {
  it("maps raw escape and control keys", () => {
    expect(mapRawToken("\u001b[A")).toBe("Up");
    expect(mapRawToken("\u001b[B")).toBe("Down");
    expect(mapRawToken("\u007f")).toBe("BSpace");
    expect(mapRawToken("\u0003")).toBe("C-c");
  });

  it("chunks large input payloads in order", () => {
    const source = "a".repeat(1300);
    const chunks = chunkString(source, 512);
    expect(chunks).toHaveLength(3);
    expect(chunks.join("")).toBe(source);
  });
});
