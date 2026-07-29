export {};

declare global {
  interface Window {
    zozinDesktop?: {
      sessionToken: string;
      selectProjectDirectory(): Promise<string | null>;
      revealPath(path: string): Promise<void>;
    };
  }
}
