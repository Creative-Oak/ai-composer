import type { BeamApi } from "./index";

declare global {
  interface Window {
    beam: BeamApi;
  }
}

export {};
