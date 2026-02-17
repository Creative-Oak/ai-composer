declare module "@playwright/test" {
  export const test: ((name: string, fn: () => Promise<void>) => void) & {
    skip: (condition: boolean, description?: string) => void;
  };
  export const expect: (value: unknown) => {
    toContainText: (value: string) => Promise<void>;
    not: {
      toBe: (value: unknown) => void;
    };
  };
}

declare module "playwright" {
  export const _electron: {
    launch: (options: { args: string[] }) => Promise<{
      firstWindow: () => Promise<{
        getByTestId: (id: string) => {
          fill: (value: string) => Promise<void>;
          click: () => Promise<void>;
          toContainText: (value: string) => Promise<void>;
          textContent: () => Promise<string | null>;
          selectOption: (value: string) => Promise<void>;
        };
        getByRole: (role: string, options: { name: string }) => { click: () => Promise<void> };
        locator: (selector: string, options: { hasText: string }) => { click: () => Promise<void> };
      }>;
      close: () => Promise<void>;
    }>;
  };
}
