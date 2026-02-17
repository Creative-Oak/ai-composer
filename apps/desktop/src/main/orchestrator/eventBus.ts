import { EventEmitter } from "node:events";
import type { OrchestratorEvent } from "../../shared/contracts";

export class OrchestratorEventBus {
  private readonly emitter = new EventEmitter();

  publish(event: OrchestratorEvent): void {
    this.emitter.emit("event", event);
  }

  subscribe(listener: (event: OrchestratorEvent) => void): () => void {
    this.emitter.on("event", listener);
    return () => this.emitter.off("event", listener);
  }
}
