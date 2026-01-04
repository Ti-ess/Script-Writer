import '@testing-library/jest-dom';
import { vi } from 'vitest';

// Mock the Electron API exposed via contextBridge
window.electronAPI = {
  openDirectory: vi.fn(),
  openFile: vi.fn(),
  saveFile: vi.fn(),
  readFile: vi.fn(),
  writeFile: vi.fn(),
  copyFile: vi.fn(),
  unlink: vi.fn(),
  exists: vi.fn(),
  readdir: vi.fn(),
  mkdir: vi.fn(),
  stat: vi.fn(async () => ({ isDirectory: false, isFile: true })),
  pathJoin: vi.fn((...args) => Promise.resolve(args.join('/'))), // Simple mock for join
  pathDirname: vi.fn((path) => Promise.resolve(path.substring(0, path.lastIndexOf('/')))),
  initGit: vi.fn(),
  exportPdfFromHtml: vi.fn(),
};
