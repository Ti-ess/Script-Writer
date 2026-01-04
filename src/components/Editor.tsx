import { useState, useEffect, useRef } from 'react';
import ScriptGraph from './ScriptGraph';
import { ScriptTreeEditor } from './ScriptTreeEditor';
import { Download, FileText, GitGraph, ListTree, Save } from 'lucide-react';
import type { Episode } from '../types/script';
import { fileSystem } from '../services/fileSystem';
import type { Character, Lore } from '../types/world';
import { exportEpisodeToHtml, exportEpisodeToMarkdown } from '../utils/episodeExport';
import { MarkdownRichTextEditor } from './MarkdownRichTextEditor';

interface EditorProps {
  projectPath: string | null;
  onProjectChange: (path: string | null) => void;
  selectedItem: { type: 'episode' | 'character' | 'lore'; path: string } | null;
  onSelectItem: (item: { type: 'episode' | 'character' | 'lore'; path: string } | null) => void;
}

export const Editor = ({ projectPath, onProjectChange, selectedItem, onSelectItem }: EditorProps) => {
  const [view, setView] = useState<'edit' | 'graph' | 'tree'>('tree');
  const [episode, setEpisode] = useState<Episode | null>(null);
  const [character, setCharacter] = useState<Character | null>(null);
  const [lore, setLore] = useState<Lore | null>(null);
  const [episodePath, setEpisodePath] = useState<string | null>(null);
  const [displayLabel, setDisplayLabel] = useState<string>('');
  const [textContent, setTextContent] = useState<string>('');
  const [textLoading, setTextLoading] = useState(false);
  const [textSaving, setTextSaving] = useState(false);
  const [exportingMd, setExportingMd] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);

  useEffect(() => {
    const load = async () => {
      if (!projectPath || !selectedItem) {
        setEpisode(null);
        setCharacter(null);
        setLore(null);
        setEpisodePath(null);
        setTextContent('');
        setTextLoading(false);
        return;
      }

      setTextLoading(true);

      // Avoid showing stale data from a previous selection while the next one loads.
      // (Important for Character/Lore rich text fields, which otherwise can render with
      // prior markdown-path props and then never refresh.)
      if (selectedItem.type === 'episode') {
        setEpisode(null);
        setEpisodePath(null);
        setCharacter(null);
        setLore(null);
      } else if (selectedItem.type === 'character') {
        setCharacter(null);
        setEpisode(null);
        setEpisodePath(null);
        setLore(null);
      } else if (selectedItem.type === 'lore') {
        setLore(null);
        setEpisode(null);
        setEpisodePath(null);
        setCharacter(null);
      }
      setDisplayLabel('');

      try {
        if (selectedItem.type === 'episode') {
          const ep = await fileSystem.loadEpisode(selectedItem.path);
          setEpisode(ep);
          setEpisodePath(selectedItem.path);
          setDisplayLabel(await fileSystem.getDisplayLabel(selectedItem.path));
          localStorage.setItem('lastEpisodePath', selectedItem.path);
          setCharacter(null);
          setLore(null);
        } else if (selectedItem.type === 'character') {
          const ch = await fileSystem.loadCharacter(selectedItem.path);
          setCharacter(ch);
          setDisplayLabel(await fileSystem.getDisplayLabel(selectedItem.path));
          setLore(null);
          setEpisode(null);
          setEpisodePath(null);
        } else if (selectedItem.type === 'lore') {
          const lr = await fileSystem.loadLore(selectedItem.path);
          setLore(lr);
          setDisplayLabel(await fileSystem.getDisplayLabel(selectedItem.path));
          setCharacter(null);
          setEpisode(null);
          setEpisodePath(null);
        }

        const raw = await fileSystem.readTextFile(selectedItem.path);
        setTextContent(raw);
      } catch (e) {
        console.error('Failed to load selection', e);
        setEpisode(null);
        setCharacter(null);
        setLore(null);
        setEpisodePath(null);
        setDisplayLabel('');
        setTextContent('');
      } finally {
        setTextLoading(false);
      }
    };

    load();
  }, [projectPath, selectedItem]);

  const handleSaveText = async () => {
    if (!selectedItem) return;
    setTextSaving(true);
    await fileSystem.saveTextFile(selectedItem.path, textContent);
    setTextSaving(false);
  };

  const handleOpenProject = async () => {
    const path = await fileSystem.openProject();
    if (path) {
      onProjectChange(path);
    }
  };

  const handleExportMarkdown = async () => {
    if (!projectPath || !episodePath) return;

    setExportingMd(true);
    try {
      const { markdown, suggestedName } = await exportEpisodeToMarkdown(episodePath);
      const defaultPath = await window.electronAPI.pathJoin(projectPath, suggestedName);
      const outputPath = await window.electronAPI.saveFile({
        title: 'Export Episode (Markdown)',
        defaultPath,
        filters: [{ name: 'Markdown', extensions: ['md'] }],
      });
      if (!outputPath) return;
      await window.electronAPI.writeFile(outputPath, markdown);
    } catch (e) {
      console.error('Export Markdown failed', e);
    } finally {
      setExportingMd(false);
    }
  };

  const handleExportPdf = async () => {
    if (!projectPath || !episodePath) return;

    setExportingPdf(true);
    try {
      const { html, suggestedName } = await exportEpisodeToHtml(episodePath);
      const defaultPath = await window.electronAPI.pathJoin(projectPath, suggestedName);
      const outputPath = await window.electronAPI.saveFile({
        title: 'Export Episode (PDF)',
        defaultPath,
        filters: [{ name: 'PDF', extensions: ['pdf'] }],
      });
      if (!outputPath) return;
      await window.electronAPI.exportPdfFromHtml({ html, outputPath });
    } catch (e) {
      console.error('Export PDF failed', e);
    } finally {
      setExportingPdf(false);
    }
  };

  const contentOverflowClass = view === 'graph' || view === 'edit' ? 'overflow-hidden' : 'overflow-auto';

  const handleOpenProjectLink = (projectRelativePath: string) => {
    if (projectRelativePath.startsWith('characters/')) {
      onSelectItem({ type: 'character', path: projectRelativePath });
      return;
    }
    if (projectRelativePath.startsWith('lore/')) {
      onSelectItem({ type: 'lore', path: projectRelativePath });
    }
  };

  return (
    <div className="h-full bg-editor-bg flex flex-col overflow-hidden min-h-0">
      <div className="flex items-center bg-activity-bar-bg border-b border-border-color">
        <button 
          onClick={() => setView('tree')}
          className={`px-4 py-2 text-sm flex items-center gap-2 ${view === 'tree' ? 'bg-editor-bg text-white border-t-2 border-blue-500' : 'text-gray-400 hover:bg-sidebar-bg'}`}
        >
          <ListTree size={14} /> Tree Editor
        </button>
        <button 
          onClick={() => setView('edit')}
          className={`px-4 py-2 text-sm flex items-center gap-2 ${view === 'edit' ? 'bg-editor-bg text-white border-t-2 border-blue-500' : 'text-gray-400 hover:bg-sidebar-bg'}`}
        >
          <FileText size={14} /> Text
        </button>
        <button 
          onClick={() => setView('graph')}
          className={`px-4 py-2 text-sm flex items-center gap-2 ${view === 'graph' ? 'bg-editor-bg text-white border-t-2 border-blue-500' : 'text-gray-400 hover:bg-sidebar-bg'}`}
        >
          <GitGraph size={14} /> Graph
        </button>

        {selectedItem?.type === 'episode' && episodePath && projectPath && (
          <div className="ml-auto flex items-center gap-2 pr-2">
            <button
              onClick={handleExportMarkdown}
              disabled={exportingMd || exportingPdf}
              className="px-3 py-1 text-xs flex items-center gap-2 rounded bg-sidebar-bg border border-border-color text-gray-200 hover:text-white disabled:opacity-50 disabled:cursor-not-allowed"
              title="Export episode as Markdown"
            >
              <Download size={14} /> {exportingMd ? 'Exporting…' : 'Export .md'}
            </button>
            <button
              onClick={handleExportPdf}
              disabled={exportingMd || exportingPdf}
              className="px-3 py-1 text-xs flex items-center gap-2 rounded bg-sidebar-bg border border-border-color text-gray-200 hover:text-white disabled:opacity-50 disabled:cursor-not-allowed"
              title="Export episode as PDF"
            >
              <Download size={14} /> {exportingPdf ? 'Exporting…' : 'Export PDF'}
            </button>
          </div>
        )}
      </div>
      
      <div className={`flex-grow ${contentOverflowClass} p-0 relative h-full min-h-0`}>
        {selectedItem?.type === 'episode' && episode && episodePath && (
          <>
            {view === 'tree' && <ScriptTreeEditor episode={episode} episodePath={episodePath} setEpisode={setEpisode} onOpenProject={handleOpenProject} />}
            {view === 'edit' && (
              <PlainTextEditor
                path={selectedItem.path}
                label={displayLabel || selectedItem.path}
                content={textContent}
                onChange={setTextContent}
                onSave={handleSaveText}
                loading={textLoading}
                saving={textSaving}
              />
            )}
            {view === 'graph' && <ScriptGraph episode={episode} />}
          </>
        )}
        {(selectedItem?.type === 'character') && character && (
          view === 'edit'
            ? <PlainTextEditor path={selectedItem.path} label={displayLabel || selectedItem.path} content={textContent} onChange={setTextContent} onSave={handleSaveText} loading={textLoading} saving={textSaving} />
            : <CharacterEditor path={selectedItem.path} character={character} setCharacter={setCharacter} onOpenProjectLink={handleOpenProjectLink} />
        )}
        {(selectedItem?.type === 'lore') && lore && (
          view === 'edit'
            ? <PlainTextEditor path={selectedItem.path} label={displayLabel || selectedItem.path} content={textContent} onChange={setTextContent} onSave={handleSaveText} loading={textLoading} saving={textSaving} />
            : <LoreEditor path={selectedItem.path} lore={lore} setLore={setLore} onOpenProjectLink={handleOpenProjectLink} />
        )}
        {!selectedItem && (
          <div className="h-full flex items-center justify-center text-gray-500">Select a file from the Explorer</div>
        )}
      </div>
    </div>
  );
};

const CharacterEditor = ({ path, character, setCharacter, onOpenProjectLink }: { path: string; character: Character; setCharacter: (c: Character) => void; onOpenProjectLink: (projectRelativePath: string) => void; }) => {
  const [saving, setSaving] = useState(false);
  const [descriptionMd, setDescriptionMd] = useState('');
  const [backgroundMd, setBackgroundMd] = useState('');
  const [mdLoading, setMdLoading] = useState(false);
  const lastSavedDescription = useRef('');
  const lastSavedBackground = useRef('');
  const autoSaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const update = (key: keyof Character, value: any) => setCharacter({ ...character, [key]: value });

  useEffect(() => {
    let cancelled = false;
    const loadMarkdown = async () => {
      setMdLoading(true);
      // Ensure we don't show stale content from a previously selected item.
      setDescriptionMd('');
      setBackgroundMd('');
      lastSavedDescription.current = '';
      lastSavedBackground.current = '';
      try {
        const base = path.split('/').pop()?.replace(/\.json$/i, '') || `character_${Date.now()}`;
        const descriptionMarkdownPath = character.descriptionMarkdownPath ?? `markdown/characters/${base}.description.md`;
        const backgroundMarkdownPath = character.backgroundMarkdownPath ?? `markdown/characters/${base}.background.md`;

        if (!character.descriptionMarkdownPath || !character.backgroundMarkdownPath) {
          await fileSystem.ensureDirectory('markdown/characters');
          // migrate legacy inline fields into markdown files
          await fileSystem.saveTextFile(descriptionMarkdownPath, character.description ?? '');
          await fileSystem.saveTextFile(backgroundMarkdownPath, character.background ?? '');
          const migrated: Character = {
            ...character,
            descriptionMarkdownPath,
            backgroundMarkdownPath,
            description: '',
            background: '',
          };
          await fileSystem.saveFile(path, migrated);
          if (!cancelled) setCharacter(migrated);
        }

        const desc = await fileSystem.readTextFile(descriptionMarkdownPath);
        const bg = await fileSystem.readTextFile(backgroundMarkdownPath);
        if (!cancelled) {
          setDescriptionMd(desc);
          setBackgroundMd(bg);
          lastSavedDescription.current = desc;
          lastSavedBackground.current = bg;
        }
      } catch (e) {
        console.error('Failed to load character markdown fields', e);
      } finally {
        if (!cancelled) setMdLoading(false);
      }
    };

    loadMarkdown();
    return () => {
      cancelled = true;
    };
  }, [path, character.descriptionMarkdownPath, character.backgroundMarkdownPath]);

  useEffect(() => {
    if (mdLoading) return;

    const base = path.split('/').pop()?.replace(/\.json$/i, '') || `character_${Date.now()}`;
    const descriptionMarkdownPath = character.descriptionMarkdownPath ?? `markdown/characters/${base}.description.md`;
    const backgroundMarkdownPath = character.backgroundMarkdownPath ?? `markdown/characters/${base}.background.md`;

    const needsSave =
      descriptionMd !== lastSavedDescription.current ||
      backgroundMd !== lastSavedBackground.current;

    if (!needsSave) return;

    if (autoSaveTimer.current) clearTimeout(autoSaveTimer.current);
    autoSaveTimer.current = setTimeout(() => {
      void (async () => {
        try {
          await fileSystem.ensureDirectory('markdown/characters');
          if (descriptionMd !== lastSavedDescription.current) {
            await fileSystem.saveTextFile(descriptionMarkdownPath, descriptionMd);
            lastSavedDescription.current = descriptionMd;
          }
          if (backgroundMd !== lastSavedBackground.current) {
            await fileSystem.saveTextFile(backgroundMarkdownPath, backgroundMd);
            lastSavedBackground.current = backgroundMd;
          }
        } catch (e) {
          console.error('Auto-save markdown failed (character)', e);
        }
      })();
    }, 400);

    return () => {
      if (autoSaveTimer.current) clearTimeout(autoSaveTimer.current);
    };
  }, [mdLoading, descriptionMd, backgroundMd, character.descriptionMarkdownPath, character.backgroundMarkdownPath, path]);

  const handleImageUpload = async () => {
    const picked = await fileSystem.pickFile([{ name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'gif', 'webp'] }]);
    if (!picked) return;
    try {
      const relPath = await fileSystem.copyFileIntoProject(picked, 'images/characters');
      update('imagePath', relPath);
      await fileSystem.saveFile(path, { ...character, imagePath: relPath });
    } catch (e) {
      console.error('Failed to attach image', e);
    }
  };

  const imageSrc = (() => {
    const root = fileSystem.getRootPath();
    if (!root || !character.imagePath) return '';
    const normalizedRoot = root.replace(/\\/g, '/');
    return `file://${normalizedRoot}/${character.imagePath}`;
  })();

  const handleSave = async () => {
    setSaving(true);
    try {
      const base = path.split('/').pop()?.replace(/\.json$/i, '') || `character_${Date.now()}`;
      const descriptionMarkdownPath = character.descriptionMarkdownPath ?? `markdown/characters/${base}.description.md`;
      const backgroundMarkdownPath = character.backgroundMarkdownPath ?? `markdown/characters/${base}.background.md`;
      await fileSystem.ensureDirectory('markdown/characters');
      await fileSystem.saveTextFile(descriptionMarkdownPath, descriptionMd);
      await fileSystem.saveTextFile(backgroundMarkdownPath, backgroundMd);

      const updated: Character = {
        ...character,
        descriptionMarkdownPath,
        backgroundMarkdownPath,
        description: '',
        background: '',
      };
      await fileSystem.saveFile(path, updated);
      setCharacter(updated);
    } finally {
      setSaving(false);
    }
  };

  const listField = (key: keyof Character, placeholder: string) => (
    <textarea
      className="bg-sidebar-bg p-2 rounded text-sm w-full"
      value={(character[key] as string[]).join('\n')}
      onChange={e => update(key, e.target.value.split('\n'))}
      placeholder={placeholder}
    />
  );

  return (
    <div className="p-4 flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-bold">Character</h2>
        <button onClick={handleSave} className="flex items-center gap-1 text-sm bg-blue-600 px-3 py-1 rounded">
          <Save size={14} /> {saving ? 'Saving...' : 'Save'}
        </button>
      </div>
      <input className="bg-sidebar-bg p-2 rounded" value={character.name} onChange={e => update('name', e.target.value)} placeholder="Name" />
      <input className="bg-sidebar-bg p-2 rounded" value={character.age ?? ''} onChange={e => update('age', e.target.value)} placeholder="Age" />
      <input className="bg-sidebar-bg p-2 rounded" value={character.height ?? ''} onChange={e => update('height', e.target.value)} placeholder="Height" />
      <MarkdownRichTextEditor
        key={`${path}:character:description`}
        label="Description"
        value={mdLoading ? '' : descriptionMd}
        onChange={setDescriptionMd}
        onOpenProjectPath={onOpenProjectLink}
        placeholder={mdLoading ? 'Loading…' : 'Description'}
        minHeightClass="min-h-[140px]"
      />
      <div className="flex items-center gap-3">
        <button onClick={handleImageUpload} className="bg-activity-bar-bg border border-border-color text-sm px-3 py-1 rounded">Upload Image</button>
        {character.imagePath && <span className="text-xs text-gray-400 truncate" title={character.imagePath}>{character.imagePath}</span>}
      </div>
      {imageSrc && <img src={imageSrc} alt="Character" className="max-h-48 rounded border border-border-color" />}
      {listField('motivations', 'Motivations (one per line)')}
      <MarkdownRichTextEditor
        key={`${path}:character:background`}
        label="Background"
        value={mdLoading ? '' : backgroundMd}
        onChange={setBackgroundMd}
        onOpenProjectPath={onOpenProjectLink}
        placeholder={mdLoading ? 'Loading…' : 'Background'}
        minHeightClass="min-h-[200px]"
      />
      {listField('abilities', 'Abilities (one per line)')}
      {listField('weaknesses', 'Weaknesses (one per line)')}
    </div>
  );
};

const LoreEditor = ({ path, lore, setLore, onOpenProjectLink }: { path: string; lore: Lore; setLore: (l: Lore) => void; onOpenProjectLink: (projectRelativePath: string) => void; }) => {
  const [saving, setSaving] = useState(false);
  const [summaryMd, setSummaryMd] = useState('');
  const [detailsMd, setDetailsMd] = useState('');
  const [mdLoading, setMdLoading] = useState(false);
  const lastSavedSummary = useRef('');
  const lastSavedDetails = useRef('');
  const autoSaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const update = (key: keyof Lore, value: any) => setLore({ ...lore, [key]: value });

  useEffect(() => {
    let cancelled = false;
    const loadMarkdown = async () => {
      setMdLoading(true);
      // Ensure we don't show stale content from a previously selected item.
      setSummaryMd('');
      setDetailsMd('');
      lastSavedSummary.current = '';
      lastSavedDetails.current = '';
      try {
        const base = path.split('/').pop()?.replace(/\.json$/i, '') || `lore_${Date.now()}`;
        const summaryMarkdownPath = lore.summaryMarkdownPath ?? `markdown/lore/${base}.summary.md`;
        const detailedInformationMarkdownPath = lore.detailedInformationMarkdownPath ?? `markdown/lore/${base}.details.md`;

        if (!lore.summaryMarkdownPath || !lore.detailedInformationMarkdownPath) {
          await fileSystem.ensureDirectory('markdown/lore');
          await fileSystem.saveTextFile(summaryMarkdownPath, lore.summary ?? '');
          await fileSystem.saveTextFile(detailedInformationMarkdownPath, lore.detailedInformation ?? '');
          const migrated: Lore = {
            ...lore,
            summaryMarkdownPath,
            detailedInformationMarkdownPath,
            summary: '',
            detailedInformation: '',
          };
          await fileSystem.saveFile(path, migrated);
          if (!cancelled) setLore(migrated);
        }

        const summary = await fileSystem.readTextFile(summaryMarkdownPath);
        const details = await fileSystem.readTextFile(detailedInformationMarkdownPath);
        if (!cancelled) {
          setSummaryMd(summary);
          setDetailsMd(details);
          lastSavedSummary.current = summary;
          lastSavedDetails.current = details;
        }
      } catch (e) {
        console.error('Failed to load lore markdown fields', e);
      } finally {
        if (!cancelled) setMdLoading(false);
      }
    };

    loadMarkdown();
    return () => {
      cancelled = true;
    };
  }, [path, lore.summaryMarkdownPath, lore.detailedInformationMarkdownPath]);

  useEffect(() => {
    if (mdLoading) return;

    const base = path.split('/').pop()?.replace(/\.json$/i, '') || `lore_${Date.now()}`;
    const summaryMarkdownPath = lore.summaryMarkdownPath ?? `markdown/lore/${base}.summary.md`;
    const detailedInformationMarkdownPath = lore.detailedInformationMarkdownPath ?? `markdown/lore/${base}.details.md`;

    const needsSave = summaryMd !== lastSavedSummary.current || detailsMd !== lastSavedDetails.current;
    if (!needsSave) return;

    if (autoSaveTimer.current) clearTimeout(autoSaveTimer.current);
    autoSaveTimer.current = setTimeout(() => {
      void (async () => {
        try {
          await fileSystem.ensureDirectory('markdown/lore');
          if (summaryMd !== lastSavedSummary.current) {
            await fileSystem.saveTextFile(summaryMarkdownPath, summaryMd);
            lastSavedSummary.current = summaryMd;
          }
          if (detailsMd !== lastSavedDetails.current) {
            await fileSystem.saveTextFile(detailedInformationMarkdownPath, detailsMd);
            lastSavedDetails.current = detailsMd;
          }
        } catch (e) {
          console.error('Auto-save markdown failed (lore)', e);
        }
      })();
    }, 400);

    return () => {
      if (autoSaveTimer.current) clearTimeout(autoSaveTimer.current);
    };
  }, [mdLoading, summaryMd, detailsMd, lore.summaryMarkdownPath, lore.detailedInformationMarkdownPath, path]);

  const handleImageUpload = async () => {
    const picked = await fileSystem.pickFile([{ name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'gif', 'webp'] }]);
    if (!picked) return;
    try {
      const relPath = await fileSystem.copyFileIntoProject(picked, 'images/lore');
      update('imagePath', relPath);
      await fileSystem.saveFile(path, { ...lore, imagePath: relPath });
    } catch (e) {
      console.error('Failed to attach image', e);
    }
  };

  const imageSrc = (() => {
    const root = fileSystem.getRootPath();
    if (!root || !lore.imagePath) return '';
    const normalizedRoot = root.replace(/\\/g, '/');
    return `file://${normalizedRoot}/${lore.imagePath}`;
  })();

  const handleSave = async () => {
    setSaving(true);
    try {
      const base = path.split('/').pop()?.replace(/\.json$/i, '') || `lore_${Date.now()}`;
      const summaryMarkdownPath = lore.summaryMarkdownPath ?? `markdown/lore/${base}.summary.md`;
      const detailedInformationMarkdownPath = lore.detailedInformationMarkdownPath ?? `markdown/lore/${base}.details.md`;
      await fileSystem.ensureDirectory('markdown/lore');
      await fileSystem.saveTextFile(summaryMarkdownPath, summaryMd);
      await fileSystem.saveTextFile(detailedInformationMarkdownPath, detailsMd);
      const updated: Lore = {
        ...lore,
        summaryMarkdownPath,
        detailedInformationMarkdownPath,
        summary: '',
        detailedInformation: '',
      };
      await fileSystem.saveFile(path, updated);
      setLore(updated);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="p-4 flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-bold">Lore</h2>
        <button onClick={handleSave} className="flex items-center gap-1 text-sm bg-blue-600 px-3 py-1 rounded">
          <Save size={14} /> {saving ? 'Saving...' : 'Save'}
        </button>
      </div>
      <input className="bg-sidebar-bg p-2 rounded" value={lore.title} onChange={e => update('title', e.target.value)} placeholder="Title" />
      <MarkdownRichTextEditor
        key={`${path}:lore:summary`}
        label="Summary"
        value={mdLoading ? '' : summaryMd}
        onChange={setSummaryMd}
        onOpenProjectPath={onOpenProjectLink}
        placeholder={mdLoading ? 'Loading…' : 'Summary'}
        minHeightClass="min-h-[120px]"
      />
      <div className="flex items-center gap-3">
        <button onClick={handleImageUpload} className="bg-activity-bar-bg border border-border-color text-sm px-3 py-1 rounded">Upload Image</button>
        {lore.imagePath && <span className="text-xs text-gray-400 truncate" title={lore.imagePath}>{lore.imagePath}</span>}
      </div>
      {imageSrc && <img src={imageSrc} alt="Lore" className="max-h-48 rounded border border-border-color" />}
      <MarkdownRichTextEditor
        key={`${path}:lore:details`}
        label="Detailed Information"
        value={mdLoading ? '' : detailsMd}
        onChange={setDetailsMd}
        onOpenProjectPath={onOpenProjectLink}
        placeholder={mdLoading ? 'Loading…' : 'Detailed information'}
        minHeightClass="min-h-[260px]"
      />
    </div>
  );
};

const PlainTextEditor = ({ path, label, content, onChange, onSave, loading, saving }: {
  path: string;
  label?: string;
  content: string;
  onChange: (value: string) => void;
  onSave: () => void;
  loading: boolean;
  saving: boolean;
}) => {
  return (
    <div className="h-full flex flex-col">
      <div className="flex items-center justify-between px-4 py-2 border-b border-border-color text-sm bg-sidebar-bg">
        <div className="flex flex-col">
          <span className="text-gray-100 font-semibold leading-tight">{label || path}</span>
          <span className="text-gray-500 text-xs leading-tight">{path}</span>
        </div>
        <button onClick={onSave} disabled={saving || loading} className="flex items-center gap-1 bg-blue-600 disabled:bg-gray-600 px-3 py-1 rounded text-sm">
          <Save size={14} /> {saving ? 'Saving...' : 'Save'}
        </button>
      </div>
      <textarea
        className="flex-grow w-full bg-editor-bg text-gray-100 p-4 font-mono text-sm outline-none"
        value={loading ? 'Loading...' : content}
        onChange={(e) => onChange(e.target.value)}
        disabled={loading}
      />
    </div>
  );
};
