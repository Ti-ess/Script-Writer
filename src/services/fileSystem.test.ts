import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fileSystem } from './fileSystem';

describe('FileSystemService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // Reset internal state if possible, or just rely on mocks
    // Since fileSystem is a singleton instance, we might need to be careful.
    // But for these tests, we are mostly testing interactions with window.electronAPI
  });

  it('should open a project and set the root path', async () => {
    const mockPath = '/path/to/project';
    vi.mocked(window.electronAPI.openDirectory).mockResolvedValue(mockPath);

    const path = await fileSystem.openProject();

    expect(window.electronAPI.openDirectory).toHaveBeenCalled();
    expect(path).toBe(mockPath);
  });

  it('should create project structure', async () => {
    const rootPath = '/path/to/project';
    vi.mocked(window.electronAPI.pathJoin).mockImplementation((...args) => Promise.resolve(args.join('/')));
    
    await fileSystem.createProjectStructure(rootPath);

    expect(window.electronAPI.initGit).toHaveBeenCalledWith(rootPath);

    expect(window.electronAPI.mkdir).toHaveBeenCalledWith('/path/to/project/scenes');
    expect(window.electronAPI.mkdir).toHaveBeenCalledWith('/path/to/project/beats');
    expect(window.electronAPI.mkdir).toHaveBeenCalledWith('/path/to/project/lines');
    expect(window.electronAPI.mkdir).toHaveBeenCalledWith('/path/to/project/characters');
    expect(window.electronAPI.mkdir).toHaveBeenCalledWith('/path/to/project/lore');
    expect(window.electronAPI.mkdir).toHaveBeenCalledWith('/path/to/project/markdown');
    expect(window.electronAPI.mkdir).toHaveBeenCalledWith('/path/to/project/markdown/characters');
    expect(window.electronAPI.mkdir).toHaveBeenCalledWith('/path/to/project/markdown/lore');
    
    expect(window.electronAPI.writeFile).toHaveBeenCalledWith(
      '/path/to/project/project.json',
      expect.stringContaining('"name": "New Project"')
    );

    expect(window.electronAPI.writeFile).toHaveBeenCalledWith(
      '/path/to/project/episode.json',
      expect.stringContaining('"title": "New Episode"')
    );

    expect(window.electronAPI.writeFile).toHaveBeenCalledWith(
      '/path/to/project/characters/protagonist.json',
      expect.stringContaining('"name": "Protagonist"')
    );

    expect(window.electronAPI.writeFile).toHaveBeenCalledWith(
      '/path/to/project/lore/world.json',
      expect.stringContaining('"title": "World Setting"')
    );
  });

  it('should load an episode', async () => {
    const rootPath = '/path/to/project';
    // We need to "open" the project first to set the rootPath in the service
    vi.mocked(window.electronAPI.openDirectory).mockResolvedValue(rootPath);
    await fileSystem.openProject();

    const mockEpisode = { id: 'ep1', title: 'Test Episode', scenes: [] };
    vi.mocked(window.electronAPI.readFile).mockResolvedValue(JSON.stringify(mockEpisode));

    const episode = await fileSystem.loadEpisode('episode.json');

    expect(window.electronAPI.readFile).toHaveBeenCalledWith('/path/to/project/episode.json');
    expect(episode).toEqual(mockEpisode);
  });

  it('should create a new scene', async () => {
    const rootPath = '/path/to/project';
    vi.mocked(window.electronAPI.openDirectory).mockResolvedValue(rootPath);
    await fileSystem.openProject();

    const filename = 'scenes/scene_1.json';
    const title = 'New Scene';

    const scene = await fileSystem.createScene(filename, title);

    expect(scene.title).toBe(title);
    expect(window.electronAPI.writeFile).toHaveBeenCalledWith(
      '/path/to/project/scenes/scene_1.json',
      expect.stringContaining(title)
    );
  });

  it('should create and load a character', async () => {
    const rootPath = '/path/to/project';
    vi.mocked(window.electronAPI.openDirectory).mockResolvedValue(rootPath);
    await fileSystem.openProject();

    const filename = 'characters/char_1.json';
    const name = 'Hero';

    const character = await fileSystem.createCharacter(filename, name);

    expect(character.name).toBe(name);
    expect(window.electronAPI.writeFile).toHaveBeenCalledWith(
      '/path/to/project/characters/char_1.json',
      expect.stringContaining(name)
    );

    expect(window.electronAPI.writeFile).toHaveBeenCalledWith(
      '/path/to/project/markdown/characters/char_1.description.md',
      expect.any(String)
    );
    expect(window.electronAPI.writeFile).toHaveBeenCalledWith(
      '/path/to/project/markdown/characters/char_1.background.md',
      expect.any(String)
    );

    vi.mocked(window.electronAPI.readFile).mockResolvedValue(JSON.stringify(character));
    const loadedCharacter = await fileSystem.loadCharacter(filename);
    expect(loadedCharacter).toEqual(character);
  });

  it('should create and load lore', async () => {
    const rootPath = '/path/to/project';
    vi.mocked(window.electronAPI.openDirectory).mockResolvedValue(rootPath);
    await fileSystem.openProject();

    const filename = 'lore/lore_1.json';
    const title = 'Ancient History';

    const lore = await fileSystem.createLore(filename, title);

    expect(lore.title).toBe(title);
    expect(window.electronAPI.writeFile).toHaveBeenCalledWith(
      '/path/to/project/lore/lore_1.json',
      expect.stringContaining(title)
    );

    expect(window.electronAPI.writeFile).toHaveBeenCalledWith(
      '/path/to/project/markdown/lore/lore_1.summary.md',
      expect.any(String)
    );
    expect(window.electronAPI.writeFile).toHaveBeenCalledWith(
      '/path/to/project/markdown/lore/lore_1.details.md',
      expect.any(String)
    );

    vi.mocked(window.electronAPI.readFile).mockResolvedValue(JSON.stringify(lore));
    const loadedLore = await fileSystem.loadLore(filename);
    expect(loadedLore).toEqual(lore);
  });
});
