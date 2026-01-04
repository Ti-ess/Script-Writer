# Script Writer

A specialized text editor application designed for writing video game scripts and non-linear scenarios. It combines the familiarity of an IDE with tools specific to narrative design, such as branching dialogue graphs and world-building management.

## Project Overview

Script Writer aims to bridge the gap between linear screenwriting tools (like Final Draft) and game logic. It treats a script project as a directory of JSON files, allowing for version control, structured data management, and easy integration with game engines.

## Current Build Status

**Status: Alpha / Prototype**

We have established the core application architecture and essential file management workflows. The application can currently create and open projects, manage a file tree, and initialize Git repositories.

### Implemented
- **Electron Shell**: Robust main/renderer process communication via `contextBridge`.
- **File System**: Custom `FileSystemService` to handle project scaffolding (Scenes, Characters, Lore).
- **Project Management**: "New Project" creates a folder structure with `project.json` and initializes a Git repo.
- **UI Framework**: VS Code-like layout with Sidebar, Activity Bar, and Main Editor area.
- **File Explorer**: Recursive file tree view with expand/collapse functionality and CRUD operations (Create/Delete) for Episodes, Characters, and Lore.
- **Rich Text Editor**: WYSIWYG editing for Character and Lore documents, backed by Markdown files for portability.
- **Internal Linking**: Support for linking between project documents (e.g., referencing a Character in a Lore entry).
- **Episode Export**: Export episodes to formatted Markdown or PDF (via HTML print).
- **Testing**: Unit tests for FileSystem logic and UI components using Vitest.

### In Progress / Planned
- **Graph View**: Visualizing scene connections and branching logic (Initial implementation present).
- **Search**: Global search across project files. (Initial implementation present)
- **AI Integration**: Connecting the UI to the configured Ollama backend for generation. (Initial implementation present)
- **Advanced Formatting**: Expanding the screenplay formatting capabilities. (Initial implementation present)
- **Version Control**: Git integration to allow writing teams to collaborate asynchronously.
- **May Move To React Eventually**: Vite is hard...

## Getting Started

### Prerequisites
- Node.js (v18+ recommended)
- npm

### Installation

1. Clone the repository.
2. Install dependencies:
   ```bash
   npm install
   ```

### Development

Run the application in development mode with hot-reloading:

```bash
npm run dev
```

### Build

Build the application for production:

```bash
npm run build
```

## Code Structure

The codebase follows a standard Electron + Vite + React structure:

```
/
├── electron/           # Main process code
│   ├── main.ts         # App entry, window creation, IPC handlers (Git, FS, PDF Export)
│   └── preload.ts      # Context bridge, exposing safe APIs to renderer
├── src/                # Renderer process (React App)
│   ├── components/     # UI Components
│   │   ├── Layout.tsx      # Main app shell
│   │   ├── FileExplorer.tsx # Sidebar file tree
│   │   ├── Editor.tsx      # Main editing area (switches views)
│   │   ├── MarkdownRichTextEditor.tsx # WYSIWYG Markdown editor
│   │   └── ...
│   ├── services/       # Business logic
│   │   └── fileSystem.ts   # Core service for file I/O and project logic
│   ├── types/          # TypeScript definitions
│   │   ├── script.ts       # Data models (Episode, Scene, Beat)
│   │   └── electron.d.ts   # Window API types
│   └── App.tsx         # Root React component
└── references/         # Project documentation and reference material
```
