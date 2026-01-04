import { useState, useEffect } from 'react';
import { FolderPlus, FilePlus, Save, ChevronDown, ChevronRight, Trash2 } from 'lucide-react';
import { fileSystem } from '../services/fileSystem';

interface LabeledItem { path: string; label: string; }

interface FileExplorerProps {
  projectPath: string | null;
  onProjectChange: (path: string | null) => void;
  selectedItem?: { type: 'episode' | 'character' | 'lore', path: string } | null;
  onSelectItem: (item: { type: 'episode' | 'character' | 'lore', path: string } | null) => void;
}

export const FileExplorer = ({ projectPath, onProjectChange, onSelectItem, selectedItem }: FileExplorerProps) => {
  const [episodes, setEpisodes] = useState<LabeledItem[]>([]);
  const [characters, setCharacters] = useState<LabeledItem[]>([]);
  const [lore, setLore] = useState<LabeledItem[]>([]);
  const [openSection, setOpenSection] = useState<'episodes' | 'characters' | 'lore' | null>('episodes');

  useEffect(() => {
    if (projectPath) {
      loadLists();
    } else {
      setEpisodes([]);
      setCharacters([]);
      setLore([]);
    }
  }, [projectPath]);

  const handleOpenProject = async () => {
    try {
      const path = await fileSystem.openProject();
      if (path) {
        onProjectChange(path);
      }
    } catch (error) {
      console.error("Failed to open project:", error);
    }
  };

  const handleNewProject = async () => {
    console.log("New Project button clicked");
    try {
      const path = await fileSystem.createProject();
      console.log("createProject returned:", path);
      if (path) {
        onProjectChange(path);
      }
    } catch (error) {
      console.error("Failed to create project:", error);
    }
  };

  const handleCloseProject = () => {
    fileSystem.closeProject();
    onProjectChange(null);
    onSelectItem(null);
  };

  const handleSaveProject = async () => {
    // In a real app, this might trigger a save on all open editors, 
    // or save specific project metadata.
    // For now, since we auto-save on edit, we can just show a confirmation or no-op.
    console.log("Project saved");
    // Maybe we can save the current episode explicitly if needed
  };

  const loadLists = async () => {
      const root = await fileSystem.listFiles();
      const episodeFiles = root.filter(f => f.endsWith('.json') && !f.startsWith('scenes/') && !f.startsWith('beats/') && !f.startsWith('lines/') && f !== 'project.json' && f !== 'settings.json');
      const characterFiles = await fileSystem.listFiles('characters');
      const loreFiles = await fileSystem.listFiles('lore');

      const loadLabel = async (path: string, loader: (p: string) => Promise<{ title?: string; name?: string; summary?: string }>) => {
        try {
          const data = await loader(path);
          const label = (data as any).title || (data as any).name || (data as any).summary || path;
          return { path, label };
        } catch (e) {
          console.error('Failed to read file for label', path, e);
          return { path, label: path };
        }
      };

      setEpisodes(await Promise.all(episodeFiles.map(f => loadLabel(f, fileSystem.loadEpisode.bind(fileSystem)))));
      setCharacters(await Promise.all(characterFiles.map(f => loadLabel(`characters/${f}`, fileSystem.loadCharacter.bind(fileSystem)))));
      setLore(await Promise.all(loreFiles.map(f => loadLabel(`lore/${f}`, fileSystem.loadLore.bind(fileSystem)))));
  };

  const handleAddEpisode = async () => {
    const filename = `episode_${Date.now()}.json`;
    await fileSystem.createEpisode(filename, 'New Episode', '');
    await loadLists();
    handleSelect('episode', filename);
  };

  const handleSelect = (type: 'episode' | 'character' | 'lore', path: string) => {
    onSelectItem({ type, path });
  };

  const handleDelete = async (_type: 'episode' | 'character' | 'lore', item: LabeledItem) => {
    const label = item.label || item.path;
    const ok = window.confirm(`Delete "${label}"? This will remove the file from disk.`);
    if (!ok) return;
    try {
      await fileSystem.deleteFile(item.path);
      if (selectedItem?.path === item.path) {
        onSelectItem(null);
      }
      await loadLists();
    } catch (e) {
      console.error('Failed to delete file', item.path, e);
    }
  };

  const handleAddCharacter = async () => {
    const filename = `characters/character_${Date.now()}.json`;
    await fileSystem.createCharacter(filename, 'New Character');
    await loadLists();
    handleSelect('character', filename);
  };

  const handleAddLore = async () => {
    const filename = `lore/lore_${Date.now()}.json`;
    await fileSystem.createLore(filename, 'New Lore');
    await loadLists();
    handleSelect('lore', filename);
  };

  if (!projectPath) {
    return (
      <div className="bg-sidebar-bg border-r border-border-color flex flex-col items-center justify-center gap-4 h-full">
        <div className="text-xs font-bold uppercase tracking-wider text-gray-500 mb-4">No Project Open</div>
        <button 
          onClick={handleOpenProject}
          className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded text-sm flex items-center gap-2 w-40 justify-center"
        >
          <FolderPlus size={16} /> Open Project
        </button>
        <button 
          onClick={handleNewProject}
          className="bg-green-600 hover:bg-green-700 text-white px-4 py-2 rounded text-sm flex items-center gap-2 w-40 justify-center"
        >
          <FilePlus size={16} /> New Project
        </button>
      </div>
    );
  }

  return (
    <div className="bg-sidebar-bg border-r border-border-color flex flex-col h-full w-full min-h-0">
      <div className="p-2 text-xs font-bold uppercase tracking-wider text-gray-500 flex justify-between items-center border-b border-border-color">
        <span>Explorer</span>
        <div className="flex gap-2">
            <button title="Save Project" onClick={handleSaveProject} className="hover:text-white"><Save size={14} /></button>
            <button onClick={handleCloseProject} className="hover:text-white">Close</button>
        </div>
      </div>
      <div className="overflow-auto flex-grow py-2">
        <Section
          title="Episodes"
          isOpen={openSection === 'episodes'}
          onToggle={() => setOpenSection(openSection === 'episodes' ? null : 'episodes')}
          items={episodes}
          onSelect={(path) => handleSelect('episode', path)}
          onDelete={(item) => handleDelete('episode', item)}
          actionLabel="Add"
          onAction={handleAddEpisode}
        />
        <Section
          title="Characters"
          isOpen={openSection === 'characters'}
          onToggle={() => setOpenSection(openSection === 'characters' ? null : 'characters')}
          items={characters}
          onSelect={(path) => handleSelect('character', path)}
          onDelete={(item) => handleDelete('character', item)}
          actionLabel="Add"
          onAction={handleAddCharacter}
        />
        <Section
          title="Lore"
          isOpen={openSection === 'lore'}
          onToggle={() => setOpenSection(openSection === 'lore' ? null : 'lore')}
          items={lore}
          onSelect={(path) => handleSelect('lore', path)}
          onDelete={(item) => handleDelete('lore', item)}
          actionLabel="Add"
          onAction={handleAddLore}
        />
      </div>
    </div>
  );
};

const Section = ({ title, isOpen, onToggle, items, onSelect, onDelete, actionLabel, onAction }: {
  title: string;
  isOpen: boolean;
  onToggle: () => void;
  items: LabeledItem[];
  onSelect: (path: string) => void;
  onDelete?: (item: LabeledItem) => void;
  actionLabel?: string;
  onAction?: () => void;
}) => (
  <div className="border-b border-border-color">
    <button className="w-full flex items-center justify-between px-3 py-2 text-left text-sm hover:bg-sidebar-bg" onClick={onToggle}>
      <span className="flex items-center gap-2">{isOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />} {title}</span>
      {onAction && actionLabel && isOpen && (
        <span onClick={(e) => { e.stopPropagation(); onAction(); }} className="text-xs bg-blue-600 px-2 py-1 rounded">{actionLabel}</span>
      )}
    </button>
    {isOpen && (
      <div className="pl-6 pb-2 flex flex-col gap-1">
        {items.length === 0 && <div className="text-xs text-gray-500 italic">Empty</div>}
        {items.map(item => (
          <div key={item.path} className="flex items-center gap-2 pr-2">
            <button
              className="flex-1 text-left text-sm text-gray-200 hover:text-white truncate"
              onClick={() => onSelect(item.path)}
              title={item.label}
            >
              {item.label}
            </button>
            {onDelete && (
              <button
                className="text-gray-500 hover:text-red-300"
                title="Delete"
                onClick={(e) => {
                  e.stopPropagation();
                  onDelete(item);
                }}
              >
                <Trash2 size={14} />
              </button>
            )}
          </div>
        ))}
      </div>
    )}
  </div>
);
