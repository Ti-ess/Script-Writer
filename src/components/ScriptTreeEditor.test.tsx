import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { ScriptTreeEditor } from './ScriptTreeEditor';
import { fileSystem } from '../services/fileSystem';
import type { Episode } from '../types/script';

// Mock the fileSystem service
vi.mock('../services/fileSystem', () => ({
  fileSystem: {
    openProject: vi.fn(),
    loadEpisode: vi.fn(),
    createProjectStructure: vi.fn(),
    createScene: vi.fn(),
    addSceneToEpisode: vi.fn(),
    saveFile: vi.fn(),
    loadScene: vi.fn(),
    loadBeat: vi.fn(),
    loadLine: vi.fn(),
  }
}));

describe('ScriptTreeEditor', () => {
  const mockSetEpisode = vi.fn();
  const mockOnOpenProject = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should render open project button when no episode is provided', () => {
    render(<ScriptTreeEditor episode={null} episodePath="" setEpisode={mockSetEpisode} onOpenProject={mockOnOpenProject} />);
    expect(screen.getByText('Open Project Folder')).toBeInTheDocument();
  });

  it('should call onOpenProject when button is clicked', async () => {
    render(<ScriptTreeEditor episode={null} episodePath="" setEpisode={mockSetEpisode} onOpenProject={mockOnOpenProject} />);
    
    const openButton = screen.getByText('Open Project Folder');
    fireEvent.click(openButton);

    expect(mockOnOpenProject).toHaveBeenCalled();
  });

  it('should render episode title when episode is provided', () => {
    const mockEpisode: Episode = { id: 'ep1', title: 'My Awesome Script', scenes: [], synopsis: 'A great story' };
    render(<ScriptTreeEditor episode={mockEpisode} episodePath="episode.json" setEpisode={mockSetEpisode} onOpenProject={mockOnOpenProject} />);

    expect(screen.getByDisplayValue('My Awesome Script')).toBeInTheDocument();
    expect(screen.getByDisplayValue('A great story')).toBeInTheDocument();
  });

  it('should call createScene when Add Scene button is clicked', async () => {
    const mockEpisode: Episode = { id: 'ep1', title: 'My Awesome Script', scenes: [] };
    const mockNewScene = { id: 'sc1', title: 'New Scene', beats: [], rootBeatId: '' };
    const mockUpdatedEpisode: Episode = { ...mockEpisode, scenes: ['scenes/scene_123.json'] };
    
    vi.mocked(fileSystem.createScene).mockResolvedValue(mockNewScene);
    vi.mocked(fileSystem.addSceneToEpisode).mockResolvedValue(mockUpdatedEpisode);

    render(<ScriptTreeEditor episode={mockEpisode} episodePath="episode.json" setEpisode={mockSetEpisode} onOpenProject={mockOnOpenProject} />);
    
    const addButton = screen.getByText('Add Scene');
    fireEvent.click(addButton);

    await waitFor(() => {
      expect(fileSystem.createScene).toHaveBeenCalled();
      expect(fileSystem.addSceneToEpisode).toHaveBeenCalled();
      expect(mockSetEpisode).toHaveBeenCalledWith(mockUpdatedEpisode);
    });
  });

  it('allows editing episode title (clear + type)', async () => {
    const user = userEvent.setup();

    const initial: Episode = { id: 'ep1', title: 'Old Title', scenes: [], synopsis: '' };

    const Wrapper = () => {
      const [ep, setEp] = useState<Episode | null>(initial);
      return <ScriptTreeEditor episode={ep} episodePath="episode.json" setEpisode={setEp} onOpenProject={mockOnOpenProject} />;
    };

    render(<Wrapper />);

    const input = screen.getByDisplayValue('Old Title');
    await user.clear(input);
    await user.type(input, 'New Title');

    expect(screen.getByDisplayValue('New Title')).toBeInTheDocument();
  });
});
