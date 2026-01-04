import { useEffect, useMemo, useState } from 'react';
import { Search, Loader2 } from 'lucide-react';
import { fileSystem } from '../services/fileSystem';
import type { Episode } from '../types/script';

interface SearchResult {
  path: string;
  snippet: string;
  label: string;
}

interface SearchPanelProps {
  projectPath: string | null;
  onSelectItem: (item: { type: 'episode' | 'character' | 'lore'; path: string }) => void;
}

const textExtensions = ['.json', '.txt', '.md', '.ts', '.tsx', '.js', '.jsx'];

const isTextFile = (name: string) => textExtensions.some(ext => name.toLowerCase().endsWith(ext));

type ItemKind = 'episode' | 'character' | 'lore' | 'scene' | 'beat' | 'line' | 'unknown';

const detectKind = (path: string): ItemKind => {
  if (path.startsWith('characters/')) return 'character';
  if (path.startsWith('lore/')) return 'lore';
  if (path.startsWith('scenes/')) return 'scene';
  if (path.startsWith('beats/')) return 'beat';
  if (path.startsWith('lines/')) return 'line';
  if (path.endsWith('.json')) return 'episode';
  return 'unknown';
};

export const SearchPanel = ({ projectPath, onSelectItem }: SearchPanelProps) => {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!projectPath) {
      setResults([]);
      setError(null);
    }
  }, [projectPath]);

  const handleSearch = async () => {
    if (!projectPath || !query.trim()) return;
    setLoading(true);
    setError(null);
    try {
      const files = await collectFiles('');
      const hits: { path: string; snippet: string; }[] = [];
      const q = query.toLowerCase();
      for (const file of files) {
        try {
          const content = await fileSystem.readTextFile(file);
          const idx = content.toLowerCase().indexOf(q);
          if (idx !== -1) {
            const start = Math.max(0, idx - 40);
            const end = Math.min(content.length, idx + q.length + 40);
            const snippet = content.substring(start, end).replace(/\s+/g, ' ').trim();
            hits.push({ path: file, snippet });
          }
        } catch (e) {
          console.warn('search read error', file, e);
        }
      }
      const withLabels = await Promise.all(hits.map(async (h) => ({ ...h, label: await loadLabel(h.path) })));
      setResults(withLabels);
    } catch (e: any) {
      setError(String(e?.message ?? e));
    } finally {
      setLoading(false);
    }
  };

  const collectFiles = async (relPath: string): Promise<string[]> => {
    const entries = await fileSystem.listEntries(relPath);
    const files: string[] = [];
    for (const entry of entries) {
      if (entry.isDirectory) {
        const childFiles = await collectFiles(entry.relPath);
        files.push(...childFiles);
      } else if (isTextFile(entry.name)) {
        files.push(entry.relPath);
      }
    }
    return files;
  };

  const loadLabel = async (path: string): Promise<string> => fileSystem.getDisplayLabel(path);

  const findContainingEpisode = async (targetPath: string): Promise<string | null> => {
    const root = await fileSystem.listFiles();
    const episodes = root.filter(f => f.endsWith('.json') && !f.startsWith('scenes/') && !f.startsWith('beats/') && !f.startsWith('lines/') && f !== 'project.json' && f !== 'settings.json');
    for (const epPath of episodes) {
      try {
        const ep: Episode = await fileSystem.loadEpisode(epPath);
        if (ep.scenes.includes(targetPath)) return epPath;
        for (const scenePath of ep.scenes) {
          if (scenePath === targetPath) return epPath;
          try {
            const scene = await fileSystem.loadScene(scenePath);
            if (scene.beats.includes(targetPath)) return epPath;
            for (const beatPath of scene.beats) {
              if (beatPath === targetPath) return epPath;
              try {
                const beat = await fileSystem.loadBeat(beatPath);
                if ((beat.lines || []).includes(targetPath)) return epPath;
              } catch (e) {
                console.warn('beat load failed', beatPath, e);
              }
            }
          } catch (e) {
            console.warn('scene load failed', scenePath, e);
          }
        }
      } catch (e) {
        console.warn('episode load failed', epPath, e);
      }
    }
    return null;
  };

  const hasResults = useMemo(() => results.length > 0, [results]);

  return (
    <div className="h-full bg-sidebar-bg border-r border-border-color flex flex-col min-h-0">
      <div className="p-3 border-b border-border-color flex items-center gap-2">
        <Search size={16} />
        <span className="font-bold text-sm">Search</span>
      </div>
      <div className="p-3 flex flex-col gap-2">
        <input
          className="bg-editor-bg border border-border-color rounded px-2 py-1 text-sm"
          placeholder="Search text..."
          value={query}
          onChange={e => setQuery(e.target.value)}
          onKeyDown={e => {
            if (e.key === 'Enter') handleSearch();
          }}
          disabled={!projectPath}
        />
        <button
          className="bg-blue-600 hover:bg-blue-700 text-white text-sm px-3 py-1 rounded disabled:bg-gray-600"
          onClick={handleSearch}
          disabled={!projectPath || loading}
        >
          {loading ? <Loader2 size={14} className="animate-spin" /> : 'Search'}
        </button>
        {!projectPath && <p className="text-xs text-gray-400">Open a project to search.</p>}
        {error && <p className="text-xs text-red-400">{error}</p>}
      </div>
      <div className="flex-grow overflow-auto divide-y divide-border-color">
        {hasResults ? results.map((r, idx) => (
          <button
            key={`${r.path}-${idx}`}
            className="w-full text-left p-3 hover:bg-activity-bar-bg"
            onClick={async () => {
              const kind = detectKind(r.path);
              if (kind === 'episode' || kind === 'character' || kind === 'lore') {
                onSelectItem({ type: kind as 'episode' | 'character' | 'lore', path: r.path });
              } else {
                const epPath = await findContainingEpisode(r.path);
                if (epPath) {
                  onSelectItem({ type: 'episode', path: epPath });
                }
              }
            }}
          >
            <div className="text-sm text-gray-100 font-semibold">{r.label}</div>
            <div className="text-xs text-gray-400 mb-1">{r.path}</div>
            <div className="text-sm text-gray-200 line-clamp-2">{r.snippet}</div>
          </button>
        )) : !loading && projectPath && (
          <div className="p-3 text-xs text-gray-500">No results.</div>
        )}
      </div>
    </div>
  );
};
