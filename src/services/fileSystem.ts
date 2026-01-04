import type { Episode, Scene, Beat, Line, LineType } from '../types/script';
import type { Character, Lore } from '../types/world';

export interface ProjectSettings {
  ollama: {
    baseUrl: string;
    model: string;
    systemPrompt: string;
  }
}

export class FileSystemService {
  private rootPath: string | null = null;

  private ensureRootPath(): void {
    if (!this.rootPath) {
      throw new Error('No project open');
    }
  }

  private generateId(prefix: string): string {
    const rand = Math.floor(Math.random() * 1_000_000).toString(36);
    return `${prefix}_${Date.now().toString(36)}_${rand}`;
  }

  private labelCache = new Map<string, string>();

  private async buildPath(...segments: string[]): Promise<string> {
    this.ensureRootPath();
    const root = this.rootPath as string;
    return window.electronAPI.pathJoin(root, ...segments);
  }

  async openProject(): Promise<string | null> {
    const path = await window.electronAPI.openDirectory();
    if (path) {
      this.rootPath = path;
    }
    return path;
  }

  async createProject(): Promise<string | null> {
    const path = await window.electronAPI.openDirectory();
    if (path) {
      await this.createProjectStructure(path);
      return path;
    }
    return null;
  }

  closeProject() {
    this.rootPath = null;
  }

  getRootPath(): string | null {
    return this.rootPath;
  }

  setRootPath(path: string | null) {
    this.rootPath = path;
  }

  async listFiles(relativePath: string = ''): Promise<string[]> {
    if (!this.rootPath) return [];
    const fullPath = await window.electronAPI.pathJoin(this.rootPath, relativePath);
    try {
        return await window.electronAPI.readdir(fullPath);
    } catch (e) {
        console.error("Error listing files", e);
        return [];
    }
  }

  async listEntries(relativePath: string = ''): Promise<{ name: string; isDirectory: boolean; fullPath: string; relPath: string; }[]> {
    this.ensureRootPath();
    const names = await this.listFiles(relativePath);
    const results: { name: string; isDirectory: boolean; fullPath: string; relPath: string; }[] = [];
    for (const name of names) {
      const rel = relativePath ? `${relativePath.replace(/\/$/, '')}/${name}` : name;
      const full = await window.electronAPI.pathJoin(this.rootPath as string, rel);
      try {
        const stat = await window.electronAPI.stat(full);
        results.push({ name, isDirectory: stat.isDirectory, fullPath: full, relPath: rel });
      } catch (e) {
        console.error('stat failed for', full, e);
      }
    }
    return results;
  }

  async getDisplayLabel(path: string): Promise<string> {
    if (this.labelCache.has(path)) return this.labelCache.get(path) as string;
    const label = await this.computeLabel(path);
    this.labelCache.set(path, label);
    return label;
  }

  private async computeLabel(path: string): Promise<string> {
    try {
      if (path.startsWith('characters/')) {
        const data = await this.loadCharacter(path);
        return data.name || path;
      }
      if (path.startsWith('lore/')) {
        const data = await this.loadLore(path);
        return data.title || path;
      }
      if (path.startsWith('scenes/')) {
        const data = await this.loadScene(path);
        return data.title || path;
      }
      if (path.startsWith('beats/')) {
        const data = await this.loadBeat(path);
        return data.title || path;
      }
      if (path.startsWith('lines/')) {
        const data = await this.loadLine(path);
        return (data as any).label || (data as any).content || (data as any).type || path;
      }
      if (path.endsWith('.json')) {
        // episode catch-all
        const data = await this.loadEpisode(path);
        return data.title || path;
      }
    } catch (e) {
      console.warn('getDisplayLabel failed', path, e);
    }
    return path;
  }

  async fileExists(relativePath: string): Promise<boolean> {
    if (!this.rootPath) return false;
    const fullPath = await this.buildPath(relativePath);
    return window.electronAPI.exists(fullPath);
  }

  async deleteFile(relativePath: string): Promise<void> {
    this.ensureRootPath();
    const fullPath = await this.buildPath(relativePath);
    await window.electronAPI.unlink(fullPath);
  }

  async loadEpisode(filename: string): Promise<Episode> {
    this.ensureRootPath();
    const fullPath = await this.buildPath(filename);
    const content = await window.electronAPI.readFile(fullPath);
    return JSON.parse(content);
  }

  async loadScene(filename: string): Promise<Scene> {
    this.ensureRootPath();
    const fullPath = await this.buildPath(filename);
    const content = await window.electronAPI.readFile(fullPath);
    return JSON.parse(content);
  }

  async loadBeat(filename: string): Promise<Beat> {
    this.ensureRootPath();
    const fullPath = await this.buildPath(filename);
    const content = await window.electronAPI.readFile(fullPath);
    return JSON.parse(content);
  }

  async loadLine(filename: string): Promise<Line> {
    this.ensureRootPath();
    const fullPath = await this.buildPath(filename);
    const content = await window.electronAPI.readFile(fullPath);
    return JSON.parse(content);
  }

  async loadCharacter(filename: string): Promise<Character> {
    this.ensureRootPath();
    const fullPath = await this.buildPath(filename);
    const content = await window.electronAPI.readFile(fullPath);
    return JSON.parse(content);
  }

  async loadLore(filename: string): Promise<Lore> {
    this.ensureRootPath();
    const fullPath = await this.buildPath(filename);
    const content = await window.electronAPI.readFile(fullPath);
    return JSON.parse(content);
  }

  async readTextFile(relativePath: string): Promise<string> {
    this.ensureRootPath();
    const fullPath = await this.buildPath(relativePath);
    return window.electronAPI.readFile(fullPath);
  }

  async saveTextFile(relativePath: string, content: string): Promise<void> {
    this.ensureRootPath();
    const fullPath = await this.buildPath(relativePath);
    await window.electronAPI.writeFile(fullPath, content);
  }

  async ensureDirectory(relativePath: string): Promise<void> {
    this.ensureRootPath();
    const fullPath = await this.buildPath(relativePath);
    const exists = await window.electronAPI.exists(fullPath);
    if (!exists) {
      await window.electronAPI.mkdir(fullPath);
    }
  }

  async pickFile(filters?: { name: string; extensions: string[] }[]): Promise<string | null> {
    return window.electronAPI.openFile(filters);
  }

  async copyFileIntoProject(sourcePath: string, targetDir: string): Promise<string> {
    this.ensureRootPath();
    const fileName = sourcePath.split(/[/\\]/).pop() || 'upload';
    const safeName = `${Date.now()}-${fileName}`;
    const relPath = `${targetDir.replace(/\/$/, '')}/${safeName}`;
    await this.ensureDirectory(targetDir);
    const dest = await this.buildPath(relPath);
    await window.electronAPI.copyFile(sourcePath, dest);
    return relPath;
  }

  async saveFile(filename: string, data: any): Promise<void> {
    this.ensureRootPath();
    const fullPath = await this.buildPath(filename);
    await window.electronAPI.writeFile(fullPath, JSON.stringify(data, null, 2));
  }

  async createProjectStructure(rootPath: string) {
    this.rootPath = rootPath;
    
    // Initialize Git
    if (window.electronAPI.initGit) {
      try {
        await window.electronAPI.initGit(rootPath);
      } catch (e) {
        console.warn("Failed to initialize git repository", e);
      }
    } else {
      console.warn("Git initialization skipped: API not available");
    }

    // Create directories
    await window.electronAPI.mkdir(await window.electronAPI.pathJoin(rootPath, 'scenes'));
    await window.electronAPI.mkdir(await window.electronAPI.pathJoin(rootPath, 'beats'));
    await window.electronAPI.mkdir(await window.electronAPI.pathJoin(rootPath, 'lines'));
    await window.electronAPI.mkdir(await window.electronAPI.pathJoin(rootPath, 'characters'));
    await window.electronAPI.mkdir(await window.electronAPI.pathJoin(rootPath, 'lore'));
    await window.electronAPI.mkdir(await window.electronAPI.pathJoin(rootPath, 'markdown'));
    await window.electronAPI.mkdir(await window.electronAPI.pathJoin(rootPath, 'markdown', 'characters'));
    await window.electronAPI.mkdir(await window.electronAPI.pathJoin(rootPath, 'markdown', 'lore'));
    
    const projectMetadata = {
      name: 'New Project',
      version: '1.0.0',
      created: new Date().toISOString()
    };
    await this.saveFile('project.json', projectMetadata);

    const initialEpisode = await this.createEpisode('episode.json', 'New Episode', 'Start here...');

    await this.createCharacter('characters/protagonist.json', 'Protagonist');
    await this.createLore('lore/world.json', 'World Setting');

    return initialEpisode;
  }

  async createEpisode(filename: string, title: string, synopsis: string): Promise<Episode> {
    const episode: Episode = {
      id: this.generateId('ep'),
      title,
      synopsis,
      scenes: []
    };
    await this.saveFile(filename, episode);
    return episode;
  }

  async createScene(filename: string, title: string, description = ''): Promise<Scene> {
    const scene: Scene = {
      id: this.generateId('scene'),
      title,
      description,
      beats: [],
      rootBeatId: ''
    };
    await this.saveFile(filename, scene);
    return scene;
  }

  async createBeat(filename: string, title: string, description = ''): Promise<Beat> {
    const beat: Beat = {
      id: this.generateId('beat'),
      title,
      description,
      lines: [],
      next: undefined
    };
    await this.saveFile(filename, beat);
    return beat;
  }

  private defaultLine(type: LineType): Line {
    const id = this.generateId('line');

    switch (type) {
      case 'dialogue':
        return { id, type, content: 'New line', speaker: '???', voice: '' };
      case 'narration':
      case 'action':
      case 'note':
      case 'control':
      case 'custom':
        return { id, type, content: '...' } as Line;
      case 'choice':
        return {
          id,
          type,
          choices: [{ text: 'Choice A', next: '' }, { text: 'Choice B', next: '' }]
        };
      case 'fade':
        return { id, type, direction: 'in', time: 30, next: '' };
      case 'changeBGM':
        return { id, type, resource: '', next: '' };
      case 'checkFlag':
        return { id, type, flag: 'flagName', nextTrue: '', nextFalse: '' };
      case 'changeParty':
        return { id, type, changeType: 'add', actor: '', next: '' };
      case 'goToMap':
        return { id, type, mapName: '', position: [0, 0, 0], next: '' };
      case 'page':
        return { id, type, resource: '', next: '' };
      default:
        return { id, type: 'custom', content: '' };
    }
  }

  async createLine(
    filename: string,
    contentOrOptions: string | Partial<Line> = 'New line',
    type: LineType = 'dialogue'
  ): Promise<Line> {
    const options = typeof contentOrOptions === 'string' ? { content: contentOrOptions, type } : contentOrOptions;
    const lineType = (options.type ?? type) as LineType;
    const line = { ...this.defaultLine(lineType), ...options, type: lineType } as Line;
    await this.saveFile(filename, line);
    return line;
  }

  reorderList<T>(items: T[], from: number, to: number): T[] {
    const clone = [...items];
    const [moved] = clone.splice(from, 1);
    clone.splice(to, 0, moved);
    return clone;
  }

  async addSceneToEpisode(episodeFile: string, sceneFile: string): Promise<Episode> {
    const episode = await this.loadEpisode(episodeFile);
    const scenes = episode.scenes.includes(sceneFile)
      ? episode.scenes
      : [...episode.scenes, sceneFile];
    const updated = { ...episode, scenes };
    await this.saveFile(episodeFile, updated);
    return updated;
  }

  async reorderScenes(episodeFile: string, from: number, to: number): Promise<Episode> {
    const episode = await this.loadEpisode(episodeFile);
    const scenes = this.reorderList(episode.scenes, from, to);
    const updated = { ...episode, scenes };
    await this.saveFile(episodeFile, updated);
    return updated;
  }

  async addBeatToScene(sceneFile: string, beatFile: string): Promise<Scene> {
    const scene = await this.loadScene(sceneFile);
    const beats = scene.beats.includes(beatFile) ? scene.beats : [...scene.beats, beatFile];
    const updated: Scene = {
      ...scene,
      beats,
      rootBeatId: scene.rootBeatId || beatFile,
      entryBeats: scene.entryBeats || [scene.rootBeatId || beatFile]
    };
    await this.saveFile(sceneFile, updated);
    return updated;
  }

  async reorderBeats(sceneFile: string, from: number, to: number): Promise<Scene> {
    const scene = await this.loadScene(sceneFile);
    const beats = this.reorderList(scene.beats, from, to);
    const updated = { ...scene, beats };
    await this.saveFile(sceneFile, updated);
    return updated;
  }

  async addLineToBeat(beatFile: string, lineFile: string): Promise<Beat> {
    const beat = await this.loadBeat(beatFile);
    const lines = beat.lines.includes(lineFile) ? beat.lines : [...beat.lines, lineFile];
    const updated = { ...beat, lines };
    await this.saveFile(beatFile, updated);
    return updated;
  }

  async reorderLinesInBeat(beatFile: string, from: number, to: number): Promise<Beat> {
    const beat = await this.loadBeat(beatFile);
    const lines = this.reorderList(beat.lines, from, to);
    const updated = { ...beat, lines };
    await this.saveFile(beatFile, updated);
    return updated;
  }

  async createCharacter(filename: string, name: string): Promise<Character> {
    const base = filename.split('/').pop()?.replace(/\.json$/i, '') || `character_${Date.now()}`;
    const descriptionMarkdownPath = `markdown/characters/${base}.description.md`;
    const backgroundMarkdownPath = `markdown/characters/${base}.background.md`;
    await this.ensureDirectory('markdown/characters');
    await this.saveTextFile(descriptionMarkdownPath, '');
    await this.saveTextFile(backgroundMarkdownPath, '');

    const character: Character = {
      id: Date.now().toString(),
      name,
      description: '',
      descriptionMarkdownPath,
      motivations: [],
      background: '',
      backgroundMarkdownPath,
      abilities: [],
      weaknesses: [],
      imagePath: ''
    };
    await this.saveFile(filename, character);
    return character;
  }

  async createLore(filename: string, title: string): Promise<Lore> {
    const base = filename.split('/').pop()?.replace(/\.json$/i, '') || `lore_${Date.now()}`;
    const summaryMarkdownPath = `markdown/lore/${base}.summary.md`;
    const detailedInformationMarkdownPath = `markdown/lore/${base}.details.md`;
    await this.ensureDirectory('markdown/lore');
    await this.saveTextFile(summaryMarkdownPath, '');
    await this.saveTextFile(detailedInformationMarkdownPath, '');

    const lore: Lore = {
      id: Date.now().toString(),
      title,
      summary: '',
      summaryMarkdownPath,
      detailedInformation: '',
      detailedInformationMarkdownPath,
      imagePath: ''
    };
    await this.saveFile(filename, lore);
    return lore;
  }

  async loadSettings(): Promise<ProjectSettings> {
    this.ensureRootPath();
    try {
      const fullPath = await this.buildPath('settings.json');
        const content = await window.electronAPI.readFile(fullPath);
        return JSON.parse(content);
    } catch (e) {
        // Return default settings if file doesn't exist
        return {
            ollama: {
                baseUrl: 'http://localhost:11434',
                model: 'llama3',
                systemPrompt: 'You are a helpful AI writing assistant for a video game script.'
            }
        };
    }
  }

  async saveSettings(settings: ProjectSettings): Promise<void> {
    this.ensureRootPath();
    await this.saveFile('settings.json', settings);
  }
}

export const fileSystem = new FileSystemService();
