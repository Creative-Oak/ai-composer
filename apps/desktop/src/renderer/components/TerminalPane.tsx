import { FitAddon } from "@xterm/addon-fit";
import { Terminal } from "@xterm/xterm";
import "@xterm/xterm/css/xterm.css";
import { useEffect, useRef } from "react";

interface TerminalPaneProps {
  paneTarget: string;
}

const RETRY_DELAY_MS = 1500;
const PASTE_CHUNK_SIZE = 512;

function toRawSequence(key: string): string | undefined {
  if (key === "ArrowUp") {
    return "\u001b[A";
  }
  if (key === "ArrowDown") {
    return "\u001b[B";
  }
  if (key === "ArrowRight") {
    return "\u001b[C";
  }
  if (key === "ArrowLeft") {
    return "\u001b[D";
  }
  if (key === "Backspace") {
    return "\u007f";
  }
  if (key === "Tab") {
    return "\t";
  }
  if (key === "Enter") {
    return "\r";
  }
  if (key === "Delete") {
    return "\u001b[3~";
  }
  return undefined;
}

function isRawData(data: string): boolean {
  if (data.includes("\u001b") || data === "\u007f") {
    return true;
  }
  if (data.length === 1) {
    const code = data.charCodeAt(0);
    return code < 32 && data !== "\r" && data !== "\n" && data !== "\t";
  }
  return false;
}

function splitChunks(input: string, size: number): string[] {
  if (input.length <= size) {
    return [input];
  }
  const chunks: string[] = [];
  for (let i = 0; i < input.length; i += size) {
    chunks.push(input.slice(i, i + size));
  }
  return chunks;
}

export function TerminalPane({ paneTarget }: TerminalPaneProps): JSX.Element {
  const mountRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) {
      return;
    }

    const term = new Terminal({
      cursorBlink: true,
      fontSize: 13,
      scrollback: 5000
    });
    const fitAddon = new FitAddon();
    term.loadAddon(fitAddon);
    term.open(mount);
    fitAddon.fit();

    let sessionId = "";
    let retryTimer: ReturnType<typeof setTimeout> | undefined;
    let onDataDispose: (() => void) | undefined;
    let onExitDispose: (() => void) | undefined;
    let removeResize: (() => void) | undefined;
    let terminalInputDispose: { dispose: () => void } | undefined;
    let terminalKeyDispose: { dispose: () => void } | undefined;
    let closed = false;
    let suppressDataOnce = false;

    const clearBindings = () => {
      terminalInputDispose?.dispose();
      terminalKeyDispose?.dispose();
      removeResize?.();
      onDataDispose?.();
      onExitDispose?.();
      terminalInputDispose = undefined;
      terminalKeyDispose = undefined;
      removeResize = undefined;
      onDataDispose = undefined;
      onExitDispose = undefined;
    };

    const scheduleRetry = () => {
      if (closed || retryTimer) {
        return;
      }
      term.writeln("\r\n[terminal detached, retrying...]");
      retryTimer = setTimeout(() => {
        retryTimer = undefined;
        void attach();
      }, RETRY_DELAY_MS);
    };

    const attach = async () => {
      if (closed) {
        return;
      }

      clearBindings();
      if (sessionId) {
        await window.beam.closeTerminal(sessionId);
        sessionId = "";
      }

      const session = await window.beam.createTerminal(paneTarget);
      sessionId = session.sessionId;
      if (!sessionId) {
        term.writeln("\r\n[failed to attach terminal; retrying]");
        scheduleRetry();
        return;
      }

      terminalKeyDispose = term.onKey(({ key, domEvent }) => {
        if (domEvent.ctrlKey && key.length === 1) {
          const code = key.toUpperCase().charCodeAt(0) - 64;
          if (code > 0 && code <= 26) {
            suppressDataOnce = true;
            void window.beam.writeTerminal(sessionId, String.fromCharCode(code), "raw");
          }
          return;
        }

        const raw = toRawSequence(domEvent.key);
        if (raw) {
          suppressDataOnce = true;
          void window.beam.writeTerminal(sessionId, raw, "raw");
        }
      });

      terminalInputDispose = term.onData((data) => {
        if (suppressDataOnce) {
          suppressDataOnce = false;
          return;
        }

        if (isRawData(data)) {
          void window.beam.writeTerminal(sessionId, data, "raw");
          return;
        }

        if (data.length > PASTE_CHUNK_SIZE) {
          for (const chunk of splitChunks(data, PASTE_CHUNK_SIZE)) {
            void window.beam.writeTerminal(sessionId, chunk, "line");
          }
          return;
        }

        void window.beam.writeTerminal(sessionId, data, "line");
      });

      const resize = () => {
        fitAddon.fit();
        void window.beam.resizeTerminal(sessionId, term.cols, term.rows);
      };
      window.addEventListener("resize", resize);
      removeResize = () => window.removeEventListener("resize", resize);

      onDataDispose = window.beam.onTerminalData((incomingSessionId, data) => {
        if (incomingSessionId === sessionId) {
          term.write(data);
        }
      });

      onExitDispose = window.beam.onTerminalExit((incomingSessionId, code) => {
        if (incomingSessionId === sessionId) {
          term.writeln(`\r\n[terminal exited: ${code}]`);
          scheduleRetry();
        }
      });
    };

    void attach();

    return () => {
      closed = true;
      if (retryTimer) {
        clearTimeout(retryTimer);
      }
      clearBindings();
      if (sessionId) {
        void window.beam.closeTerminal(sessionId);
      }
      term.dispose();
    };
  }, [paneTarget]);

  return <div className="terminal-pane" ref={mountRef} data-testid="terminal-pane" />;
}
