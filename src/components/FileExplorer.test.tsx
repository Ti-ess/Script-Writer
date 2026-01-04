import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { FileExplorer } from './FileExplorer';
import { fileSystem } from '../services/fileSystem';

// Mock the fileSystem service
vi.mock('../services/fileSystem', () => ({
  fileSystem: {
    openProject: vi.fn(),
    createProject: vi.fn(),
    closeProject: vi.fn(),
    listFiles: vi.fn(),
    deleteFile: vi.fn(),
    createEpisode: vi.fn(),
    loadEpisode: vi.fn(),
    loadCharacter: vi.fn(),
    loadLore: vi.fn(),
    createCharacter: vi.fn(),
    createLore: vi.fn(),
  }
}));

describe('FileExplorer', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(fileSystem.loadEpisode).mockResolvedValue({ id: 'ep1', title: 'Episode One', scenes: [] } as any);
    vi.mocked(fileSystem.loadCharacter).mockResolvedValue({ id: 'c1', name: 'Hero', description: '', motivations: [], background: '', abilities: [], weaknesses: [] } as any);
    vi.mocked(fileSystem.loadLore).mockResolvedValue({ id: 'l1', title: 'World', summary: '', detailedInformation: '' } as any);
  });

  it('renders initial state correctly', () => {
    const onProjectChange = vi.fn();
    const onSelectItem = vi.fn();
    render(<FileExplorer projectPath={null} onProjectChange={onProjectChange} onSelectItem={onSelectItem} />);
    expect(screen.getByText('No Project Open')).toBeInTheDocument();
    expect(screen.getByText('Open Project')).toBeInTheDocument();
    expect(screen.getByText('New Project')).toBeInTheDocument();
  });

  it('handles Open Project click', async () => {
    vi.mocked(fileSystem.openProject).mockResolvedValue('/test/path');
    vi.mocked(fileSystem.listFiles)
      .mockResolvedValueOnce(['episode.json'])
      .mockResolvedValueOnce(['hero.json'])
      .mockResolvedValueOnce(['world.json']);
    const onProjectChange = vi.fn();
    const onSelectItem = vi.fn();

    const { rerender } = render(<FileExplorer projectPath={null} onProjectChange={onProjectChange} onSelectItem={onSelectItem} />);
    
    const openBtn = screen.getByText('Open Project');
    fireEvent.click(openBtn);

    expect(fileSystem.openProject).toHaveBeenCalled();
    
    await waitFor(() => {
      expect(onProjectChange).toHaveBeenCalledWith('/test/path');
    });

    rerender(<FileExplorer projectPath="/test/path" onProjectChange={onProjectChange} onSelectItem={onSelectItem} />);

    await waitFor(() => {
      expect(screen.queryByText('No Project Open')).not.toBeInTheDocument();
      expect(screen.getByText('Episode One')).toBeInTheDocument();
    });
  });

  it('handles New Project click', async () => {
    vi.mocked(fileSystem.createProject).mockResolvedValue('/test/path');
    vi.mocked(fileSystem.listFiles)
      .mockResolvedValueOnce(['episode.json'])
      .mockResolvedValueOnce(['hero.json'])
      .mockResolvedValueOnce(['world.json']);
    const onProjectChange = vi.fn();
    const onSelectItem = vi.fn();

    const { rerender } = render(<FileExplorer projectPath={null} onProjectChange={onProjectChange} onSelectItem={onSelectItem} />);
    
    const newBtn = screen.getByText('New Project');
    fireEvent.click(newBtn);

    expect(fileSystem.createProject).toHaveBeenCalled();
    
    await waitFor(() => {
      expect(onProjectChange).toHaveBeenCalledWith('/test/path');
    });

    rerender(<FileExplorer projectPath="/test/path" onProjectChange={onProjectChange} onSelectItem={onSelectItem} />);

    await waitFor(() => {
      expect(screen.queryByText('No Project Open')).not.toBeInTheDocument();
      expect(screen.getByText('Episode One')).toBeInTheDocument();
    });
  });

  it('handles Close Project click', async () => {
    vi.mocked(fileSystem.listFiles)
      .mockResolvedValueOnce(['episode.json'])
      .mockResolvedValueOnce(['hero.json'])
      .mockResolvedValueOnce(['world.json']);
    const onProjectChange = vi.fn();
    const onSelectItem = vi.fn();

    const { rerender } = render(<FileExplorer projectPath="/test/path" onProjectChange={onProjectChange} onSelectItem={onSelectItem} />);

    await waitFor(() => {
      expect(screen.getByText('Episode One')).toBeInTheDocument();
    });

    const closeBtn = screen.getByText('Close');
    fireEvent.click(closeBtn);

    expect(fileSystem.closeProject).toHaveBeenCalled();
    expect(onProjectChange).toHaveBeenCalledWith(null);
    expect(onSelectItem).toHaveBeenCalledWith(null);

    rerender(<FileExplorer projectPath={null} onProjectChange={onProjectChange} onSelectItem={onSelectItem} />);

    await waitFor(() => {
      expect(screen.getByText('No Project Open')).toBeInTheDocument();
    });
  });

  it('shows and selects characters when expanded', async () => {
    vi.mocked(fileSystem.listFiles)
      .mockResolvedValueOnce(['episode.json'])
      .mockResolvedValueOnce(['hero.json'])
      .mockResolvedValueOnce(['world.json']);
    const onProjectChange = vi.fn();
    const onSelectItem = vi.fn();
    
    render(<FileExplorer projectPath="/test/path" onProjectChange={onProjectChange} onSelectItem={onSelectItem} />);
    
    fireEvent.click(screen.getByText('Characters'));

    await waitFor(() => {
      expect(screen.getByText('Hero')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText('Hero'));
    expect(onSelectItem).toHaveBeenCalledWith({ type: 'character', path: 'characters/hero.json' });
  });

  it('adds a new episode and selects it', async () => {
    vi.mocked(fileSystem.listFiles)
      .mockResolvedValueOnce(['episode.json'])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce(['episode.json', 'episode_1234.json'])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([]);
    vi.mocked(fileSystem.createEpisode).mockResolvedValue({ id: 'ep_new', title: 'New Episode', synopsis: '', scenes: [] } as any);
    vi.mocked(fileSystem.loadEpisode).mockImplementation(async (path: string) => {
      if (path === 'episode_1234.json') return { id: 'ep_new', title: 'New Episode', synopsis: '', scenes: [] } as any;
      return { id: 'ep1', title: 'Episode One', scenes: [] } as any;
    });
    vi.spyOn(Date, 'now').mockReturnValue(1234);

    const onProjectChange = vi.fn();
    const onSelectItem = vi.fn();

    render(<FileExplorer projectPath="/test/path" onProjectChange={onProjectChange} onSelectItem={onSelectItem} />);

    await waitFor(() => {
      expect(screen.getByText('Episode One')).toBeInTheDocument();
    });

    const addButton = screen.getByText('Add');
    fireEvent.click(addButton);

    await waitFor(() => {
      expect(fileSystem.createEpisode).toHaveBeenCalledWith('episode_1234.json', 'New Episode', '');
      expect(onSelectItem).toHaveBeenCalledWith({ type: 'episode', path: 'episode_1234.json' });
      expect(screen.getByText('New Episode')).toBeInTheDocument();
    });
  });

  it('can delete an episode from the list', async () => {
    vi.mocked(fileSystem.listFiles)
      .mockResolvedValueOnce(['episode.json'])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([]);

    Object.defineProperty(window, 'confirm', { value: vi.fn().mockReturnValue(true), configurable: true });

    const onProjectChange = vi.fn();
    const onSelectItem = vi.fn();

    render(<FileExplorer projectPath="/test/path" onProjectChange={onProjectChange} onSelectItem={onSelectItem} />);

    await waitFor(() => {
      expect(screen.getByText('Episode One')).toBeInTheDocument();
    });

    const deleteButtons = screen.getAllByTitle('Delete');
    fireEvent.click(deleteButtons[0]);

    await waitFor(() => {
      expect(fileSystem.deleteFile).toHaveBeenCalledWith('episode.json');
    });

  });

  it('clears selection when deleting the selected item', async () => {
    vi.mocked(fileSystem.listFiles)
      .mockResolvedValueOnce(['episode.json'])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([]);

    Object.defineProperty(window, 'confirm', { value: vi.fn().mockReturnValue(true), configurable: true });

    const onProjectChange = vi.fn();
    const onSelectItem = vi.fn();

    render(
      <FileExplorer
        projectPath="/test/path"
        onProjectChange={onProjectChange}
        onSelectItem={onSelectItem}
        selectedItem={{ type: 'episode', path: 'episode.json' }}
      />
    );

    await waitFor(() => {
      expect(screen.getByText('Episode One')).toBeInTheDocument();
    });

    const deleteButtons = screen.getAllByTitle('Delete');
    fireEvent.click(deleteButtons[0]);

    await waitFor(() => {
      expect(fileSystem.deleteFile).toHaveBeenCalledWith('episode.json');
      expect(onSelectItem).toHaveBeenCalledWith(null);
    });

  });
});
