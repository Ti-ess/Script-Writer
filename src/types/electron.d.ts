export interface ElectronAPI {
  openDirectory: () => Promise<string | null>;
  openFile: (filters?: { name: string; extensions: string[] }[]) => Promise<string | null>;
  saveFile: (options?: { title?: string; defaultPath?: string; filters?: { name: string; extensions: string[] }[] }) => Promise<string | null>;
  readFile: (path: string) => Promise<string>;
  writeFile: (path: string, content: string) => Promise<void>;
  copyFile: (source: string, dest: string) => Promise<void>;
  unlink: (path: string) => Promise<void>;
  exists: (path: string) => Promise<boolean>;
  readdir: (path: string) => Promise<string[]>;
  mkdir: (path: string) => Promise<void>;
  stat: (path: string) => Promise<{ isDirectory: boolean; isFile: boolean }>;
  pathJoin: (...paths: string[]) => Promise<string>;
  pathDirname: (path: string) => Promise<string>;
  initGit: (path: string) => Promise<void>;
  exportPdfFromHtml: (payload: { html: string; outputPath: string }) => Promise<boolean>;
}

declare global {
  interface Window {
    electronAPI: ElectronAPI;
  }
}
