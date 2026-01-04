import { useState, useEffect } from 'react';
import type React from 'react';
import { ChevronRight, ChevronDown, Plus, FolderOpen, Save, Trash2, ArrowUp, ArrowDown } from 'lucide-react';
import type { Episode, Scene, Beat, Line, LineType, ChoiceLine, ChoiceOption } from '../types/script';
import { fileSystem } from '../services/fileSystem';

const DeleteWithPrompt = ({ onDelete, label, iconOnly = false }: { onDelete: (deleteFile: boolean) => void; label?: string; iconOnly?: boolean }) => {
  const handleClick = () => {
    const proceed = window.confirm('Remove reference?');
    if (!proceed) return;
    const deleteFile = window.confirm('Also delete the file from disk?');
    onDelete(deleteFile);
  };

  return (
    <button onClick={handleClick} className={`flex items-center gap-1 ${iconOnly ? '' : 'text-red-400 hover:text-red-200'}`} title="Remove">
      <Trash2 size={iconOnly ? 14 : 12} />
      {!iconOnly && (label ?? 'Remove')}
    </button>
  );
};

const LineEditor = ({
  filename,
  onDelete,
  onMove,
  canMoveUp,
  canMoveDown,
  onDragStart,
  onDragOver,
  onDrop
}: {
  filename: string;
  onDelete: (deleteFile: boolean) => void;
  onMove: (direction: 'up' | 'down') => void;
  canMoveUp: boolean;
  canMoveDown: boolean;
  onDragStart: (e: React.DragEvent) => void;
  onDragOver: (e: React.DragEvent) => void;
  onDrop: (e: React.DragEvent) => void;
}) => {
  const [line, setLine] = useState<Line | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      try {
        const data = await fileSystem.loadLine(filename);
        setLine(data);
      } catch (e) {
        console.error(e);
      }
      setLoading(false);
    };
    load();
  }, [filename]);

  const handleChange = (key: string, value: any) => {
    setLine(prev => (prev ? { ...prev, [key]: value } : prev));
  };

  const handleChoiceChange = (idx: number, key: keyof ChoiceOption, value: any) => {
    setLine(prev => {
      if (!prev || prev.type !== 'choice') return prev;
      const choices = [...prev.choices];
      choices[idx] = { ...choices[idx], [key]: value };
      return { ...prev, choices } as ChoiceLine;
    });
  };

  const addChoice = () => {
    setLine(prev => {
      if (!prev || prev.type !== 'choice') return prev;
      const choices = [...prev.choices, { text: 'New choice', next: '' }];
      return { ...prev, choices } as ChoiceLine;
    });
  };

  const removeChoice = (idx: number) => {
    setLine(prev => {
      if (!prev || prev.type !== 'choice') return prev;
      const choices = prev.choices.filter((_, i) => i !== idx);
      return { ...prev, choices } as ChoiceLine;
    });
  };

  const handleSave = async () => {
    if (!line) return;
    setSaving(true);
    await fileSystem.saveFile(filename, line);
    setSaving(false);
  };

  if (loading) return <div className="p-2 text-xs text-gray-500">Loading line...</div>;
  if (!line) return <div className="p-2 text-xs text-red-500">Error loading line</div>;

  const renderTypeSpecific = () => {
    switch (line.type) {
      case 'dialogue':
        return (
          <div className="flex flex-col gap-2">
            <input
              className="bg-sidebar-bg p-1 rounded text-sm"
              placeholder="Speaker"
              value={line.speaker ?? ''}
              onChange={e => handleChange('speaker', e.target.value)}
            />
            <input
              className="bg-sidebar-bg p-1 rounded text-sm"
              placeholder="Voice path"
              value={(line as any).voice ?? ''}
              onChange={e => handleChange('voice', e.target.value)}
            />
            <textarea
              className="bg-sidebar-bg p-2 rounded text-sm"
              placeholder="Line content"
              value={line.content ?? ''}
              onChange={e => handleChange('content', e.target.value)}
            />
          </div>
        );
      case 'choice':
        return (
          <div className="flex flex-col gap-3">
            {line.choices.map((choice, idx) => (
              <div key={idx} className="bg-sidebar-bg p-2 rounded border border-border-color flex flex-col gap-2">
                <input
                  className="bg-editor-bg p-1 rounded text-sm"
                  value={choice.text}
                  onChange={e => handleChoiceChange(idx, 'text', e.target.value)}
                  placeholder="Choice text"
                />
                <input
                  className="bg-editor-bg p-1 rounded text-sm"
                  value={choice.next}
                  onChange={e => handleChoiceChange(idx, 'next', e.target.value)}
                  placeholder="Next line id/file"
                />
                <button
                  className="text-xs text-red-400 self-start flex items-center gap-1"
                  onClick={() => removeChoice(idx)}
                >
                  <Trash2 size={12} /> Remove choice
                </button>
              </div>
            ))}
            <button className="text-xs flex items-center gap-1 text-gray-400 hover:text-white" onClick={addChoice}>
              <Plus size={12} /> Add choice
            </button>
          </div>
        );
      case 'fade':
        return (
          <div className="flex gap-2">
            <select
              className="bg-sidebar-bg p-1 rounded text-sm"
              value={line.direction}
              onChange={e => handleChange('direction', e.target.value as any)}
            >
              <option value="in">Fade In</option>
              <option value="out">Fade Out</option>
            </select>
            <input
              type="number"
              className="bg-sidebar-bg p-1 rounded text-sm w-24"
              value={line.time}
              onChange={e => handleChange('time', Number(e.target.value))}
            />
          </div>
        );
      case 'changeBGM':
        return (
          <input
            className="bg-sidebar-bg p-1 rounded text-sm"
            value={line.resource}
            onChange={e => handleChange('resource', e.target.value)}
            placeholder="Audio path"
          />
        );
      case 'checkFlag':
        return (
          <div className="flex flex-col gap-2">
            <input
              className="bg-sidebar-bg p-1 rounded text-sm"
              value={line.flag}
              onChange={e => handleChange('flag', e.target.value)}
              placeholder="Flag name"
            />
            <div className="flex gap-2">
              <input
                className="bg-sidebar-bg p-1 rounded text-sm"
                value={line.nextTrue}
                onChange={e => handleChange('nextTrue', e.target.value)}
                placeholder="Next (true)"
              />
              <input
                className="bg-sidebar-bg p-1 rounded text-sm"
                value={line.nextFalse}
                onChange={e => handleChange('nextFalse', e.target.value)}
                placeholder="Next (false)"
              />
            </div>
          </div>
        );
      case 'changeParty':
        return (
          <div className="flex flex-col gap-2">
            <select
              className="bg-sidebar-bg p-1 rounded text-sm"
              value={line.changeType}
              onChange={e => handleChange('changeType', e.target.value as any)}
            >
              <option value="add">Add</option>
              <option value="remove">Remove</option>
            </select>
            <input
              className="bg-sidebar-bg p-1 rounded text-sm"
              value={line.actor}
              onChange={e => handleChange('actor', e.target.value)}
              placeholder="Actor"
            />
          </div>
        );
      case 'goToMap':
        return (
          <div className="flex flex-col gap-2">
            <input
              className="bg-sidebar-bg p-1 rounded text-sm"
              value={line.mapName}
              onChange={e => handleChange('mapName', e.target.value)}
              placeholder="Map name"
            />
            <div className="flex gap-2">
              {(line.position || [0, 0, 0]).map((v, idx) => (
                <input
                  key={idx}
                  type="number"
                  className="bg-sidebar-bg p-1 rounded text-sm w-20"
                  value={v}
                  onChange={e => {
                    const next = [...(line.position || [0, 0, 0])];
                    next[idx] = Number(e.target.value);
                    handleChange('position', next as [number, number, number]);
                  }}
                />
              ))}
            </div>
          </div>
        );
      default:
        return (
          <textarea
            className="bg-sidebar-bg p-2 rounded text-sm"
            placeholder="Content"
            value={line.content ?? ''}
            onChange={e => handleChange('content', e.target.value)}
          />
        );
    }
  };

  const handleTypeChange = (newType: LineType) => {
    setLine(prev => {
      if (!prev) return prev;
      const defaults = (fileSystem as any).defaultLine?.(newType) ?? { type: newType };
      return { ...defaults, id: prev.id, type: newType } as Line;
    });
  };

  return (
    <div
      className="flex gap-2 items-start p-2 border-b border-border-color bg-editor-bg hover:bg-activity-bar-bg group"
      draggable
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDrop={onDrop}
    >
      <div className="flex flex-col gap-2 w-28 text-xs text-gray-500 uppercase pt-1">
        <select
          className="bg-sidebar-bg p-1 rounded text-sm"
          value={line.type}
          onChange={e => handleTypeChange(e.target.value as LineType)}
        >
          {[
            'dialogue','narration','action','note','control','choice','fade','changeBGM','checkFlag','changeParty','goToMap','page','custom'
          ].map(t => (
            <option key={t} value={t}>{t}</option>
          ))}
        </select>
        <div className="flex gap-1">
          <button disabled={!canMoveUp} onClick={() => onMove('up')} className={`p-1 rounded ${canMoveUp ? 'hover:bg-sidebar-bg' : 'opacity-40'}`}><ArrowUp size={14} /></button>
          <button disabled={!canMoveDown} onClick={() => onMove('down')} className={`p-1 rounded ${canMoveDown ? 'hover:bg-sidebar-bg' : 'opacity-40'}`}><ArrowDown size={14} /></button>
        </div>
      </div>
      <div className="flex-grow flex flex-col gap-2">
        {renderTypeSpecific()}
        <div className="flex gap-2 text-xs text-gray-400">
          <button onClick={handleSave} className="flex items-center gap-1 hover:text-white">
            <Save size={12} /> {saving ? 'Saving...' : 'Save'}
          </button>
          <DeleteWithPrompt label="Remove" onDelete={onDelete} />
        </div>
      </div>
    </div>
  );
};

const BeatEditor = ({
  filename,
  onDelete,
  onMove,
  canMoveUp,
  canMoveDown,
  onDrop,
  onDragStart,
  onDragOver,
  scenePath,
  sceneBeats,
  onSceneUpdate
}: {
  filename: string;
  onDelete: (deleteFile: boolean) => void;
  onMove: (direction: 'up' | 'down') => void;
  canMoveUp: boolean;
  canMoveDown: boolean;
  onDrop: (e: React.DragEvent) => void;
  onDragStart: (e: React.DragEvent) => void;
  onDragOver: (e: React.DragEvent) => void;
  scenePath: string;
  sceneBeats: string[];
  onSceneUpdate: (scene: Scene) => void;
}) => {
  const [beat, setBeat] = useState<Beat | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const nextList = beat ? (Array.isArray(beat.next) ? beat.next : beat.next ? [beat.next] : []) : [];

  const load = async () => {
    setLoading(true);
    try {
      const data = await fileSystem.loadBeat(filename);
      setBeat(data);
    } catch (e) {
      console.error(e);
    }
    setLoading(false);
  };

  const toggleExpand = () => {
    if (!expanded && !beat) {
      load();
    }
    setExpanded(!expanded);
  };

  const handleAddLine = async () => {
      if (!beat) return;
      const newLineFilename = `lines/line_${Date.now()}.json`;
      await fileSystem.createLine(newLineFilename, "New line content");
      const updatedBeat = await fileSystem.addLineToBeat(filename, newLineFilename);
      setBeat(updatedBeat);
  };

  const handleDeleteLine = async (lineFile: string, deleteFile = false) => {
    if (!beat) return;
    const updated = { ...beat, lines: beat.lines.filter(l => l !== lineFile) };
    await fileSystem.saveFile(filename, updated);
    if (deleteFile) {
      await fileSystem.deleteFile(lineFile);
    }
    setBeat(updated);
  };

  const handleMoveLine = async (from: number, direction: 'up' | 'down') => {
    if (!beat) return;
    const to = direction === 'up' ? from - 1 : from + 1;
    if (to < 0 || to >= beat.lines.length) return;
    const updated = await fileSystem.reorderLinesInBeat(filename, from, to);
    setBeat(updated);
  };

  const handleReorderLine = async (from: number, to: number) => {
    if (!beat) return;
    if (from === to) return;
    const updated = await fileSystem.reorderLinesInBeat(filename, from, to);
    setBeat(updated);
  };

  const onDragStartLine = (e: React.DragEvent, idx: number) => {
    e.dataTransfer.setData('line-index', String(idx));
  };

  const onDropLine = (e: React.DragEvent, targetIdx: number) => {
    e.preventDefault();
    const from = Number(e.dataTransfer.getData('line-index'));
    if (Number.isNaN(from)) return;
    handleReorderLine(from, targetIdx);
  };

  const handleSaveBeat = async () => {
    if (!beat) return;
    setSaving(true);
    await fileSystem.saveFile(filename, beat);
    setSaving(false);
  };

  const handleUpdateNext = async (targets: string[]) => {
    if (!beat) return;
    const nextValue = targets.length === 0 ? undefined : targets.length === 1 ? targets[0] : targets;
    const updated: Beat = { ...beat, next: nextValue };
    setBeat(updated);
    await fileSystem.saveFile(filename, updated);
  };

  const handleRemoveNext = async (target: string) => {
    await handleUpdateNext(nextList.filter(t => t !== target));
  };

  const handleAddExistingNext = async (target: string) => {
    if (!target) return;
    if (nextList.includes(target)) return;
    await handleUpdateNext([...nextList, target]);
  };

  const createNewBeatAndAttach = async (title: string) => {
    const newBeatFilename = `beats/beat_${Date.now()}_${Math.floor(Math.random() * 1000)}.json`;
    await fileSystem.createBeat(newBeatFilename, title);
    const updatedScene = await fileSystem.addBeatToScene(scenePath, newBeatFilename);
    onSceneUpdate(updatedScene);
    return newBeatFilename;
  };

  const handleAddBranchBeat = async () => {
    const newBeatFile = await createNewBeatAndAttach('Branch Beat');
    await handleAddExistingNext(newBeatFile);
  };

  const handleForkTwo = async () => {
    const a = await createNewBeatAndAttach('Branch A');
    const b = await createNewBeatAndAttach('Branch B');
    await handleUpdateNext([a, b]);
  };

  return (
    <div
      className="ml-4 border-l-2 border-border-color pl-2 mb-2"
      draggable
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDrop={onDrop}
    >
      <div 
        className="flex items-center gap-2 p-2 cursor-pointer hover:bg-sidebar-bg rounded"
        onClick={toggleExpand}
      >
        {expanded ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
        <span className="font-bold text-green-400">
            {beat ? `Beat: ${beat.title}` : `Beat (${filename})`}
        </span>
        <div className="ml-auto flex gap-1 text-gray-400">
          <button disabled={!canMoveUp} onClick={() => onMove('up')} className={`p-1 rounded ${canMoveUp ? 'hover:bg-sidebar-bg' : 'opacity-40'}`}><ArrowUp size={14} /></button>
          <button disabled={!canMoveDown} onClick={() => onMove('down')} className={`p-1 rounded ${canMoveDown ? 'hover:bg-sidebar-bg' : 'opacity-40'}`}><ArrowDown size={14} /></button>
          <DeleteWithPrompt iconOnly onDelete={onDelete} />
        </div>
      </div>
      
      {expanded && (
        <div className="pl-4 flex flex-col gap-3">
          {loading && <div className="text-xs text-gray-500">Loading beat...</div>}
          {beat && (
            <>
              <input
                className="bg-sidebar-bg p-2 rounded text-sm"
                value={beat.title}
                onChange={e => setBeat({ ...beat, title: e.target.value })}
                placeholder="Beat title"
              />
              <textarea
                className="bg-sidebar-bg p-2 rounded text-sm"
                value={beat.description ?? ''}
                onChange={e => setBeat({ ...beat, description: e.target.value })}
                placeholder="Beat description"
              />
              <div className="border border-border-color rounded p-2 bg-sidebar-bg/50 flex flex-col gap-2">
                <div className="text-xs uppercase text-gray-400">Next beats</div>
                {nextList.length === 0 && <div className="text-xs text-gray-500">No next beats</div>}
                {nextList.map(target => (
                  <div key={target} className="flex items-center gap-2 text-sm">
                    <span className="text-gray-200">{target}</span>
                    <button className="text-xs text-red-300 hover:text-red-100" onClick={() => handleRemoveNext(target)}>Remove</button>
                  </div>
                ))}
                <div className="flex flex-wrap gap-2 items-center text-xs text-gray-300">
                  <select
                    className="bg-sidebar-bg p-1 rounded text-sm"
                    onChange={(e) => { const val = e.target.value; if (val) { handleAddExistingNext(val); e.target.value = ''; }}}
                    defaultValue=""
                  >
                    <option value="" disabled>Link to existing beat...</option>
                    {sceneBeats.filter(b => b !== filename).map(b => (
                      <option key={b} value={b}>{b}</option>
                    ))}
                  </select>
                  <button onClick={handleAddBranchBeat} className="flex items-center gap-1 hover:text-white">
                    <Plus size={12} /> New next beat
                  </button>
                  <button onClick={handleForkTwo} className="flex items-center gap-1 hover:text-white">
                    <Plus size={12} /> Fork into 2
                  </button>
                </div>
              </div>
              <div className="border border-border-color rounded">
                {beat.lines.map((lineFile, idx) => (
                  <LineEditor
                    key={lineFile}
                    filename={lineFile}
                    onDelete={(deleteFile) => handleDeleteLine(lineFile, deleteFile)}
                    onMove={(dir) => handleMoveLine(idx, dir)}
                    canMoveUp={idx > 0}
                    canMoveDown={idx < beat.lines.length - 1}
                    onDragStart={(e) => onDragStartLine(e, idx)}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => onDropLine(e, idx)}
                  />
                ))}
              </div>
              <div className="flex gap-2 text-xs text-gray-400">
                <button 
                    onClick={handleAddLine}
                    className="flex items-center gap-1 hover:text-white"
                >
                    <Plus size={12} /> Add Line
                </button>
                <button onClick={handleSaveBeat} className="flex items-center gap-1 hover:text-white">
                  <Save size={12} /> {saving ? 'Saving...' : 'Save Beat'}
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
};

const SceneEditor = ({
  filename,
  onDelete,
  onMove,
  canMoveUp,
  canMoveDown,
  onDragStart,
  onDragOver,
  onDrop
}: {
  filename: string;
  onDelete: (deleteFile: boolean) => void;
  onMove: (direction: 'up' | 'down') => void;
  canMoveUp: boolean;
  canMoveDown: boolean;
  onDragStart: (e: React.DragEvent) => void;
  onDragOver: (e: React.DragEvent) => void;
  onDrop: (e: React.DragEvent) => void;
}) => {
  const [scene, setScene] = useState<Scene | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const data = await fileSystem.loadScene(filename);
      setScene(data);
    } catch (e) {
      console.error(e);
    }
    setLoading(false);
  };

  const toggleExpand = () => {
    if (!expanded && !scene) {
      load();
    }
    setExpanded(!expanded);
  };

  const handleAddBeat = async () => {
      if (!scene) return;
      const newBeatFilename = `beats/beat_${Date.now()}.json`;
      await fileSystem.createBeat(newBeatFilename, "New Beat");
      const updatedScene = await fileSystem.addBeatToScene(filename, newBeatFilename);
      setScene(updatedScene);
  };

  const handleDeleteBeat = async (beatFile: string, deleteFile = false) => {
    if (!scene) return;
    const updated = { ...scene, beats: scene.beats.filter(b => b !== beatFile) };
    await fileSystem.saveFile(filename, updated);
    if (deleteFile) {
      await fileSystem.deleteFile(beatFile);
    }
    setScene(updated);
  };

  const handleMoveBeat = async (from: number, direction: 'up' | 'down') => {
    if (!scene) return;
    const to = direction === 'up' ? from - 1 : from + 1;
    if (to < 0 || to >= scene.beats.length) return;
    const updated = await fileSystem.reorderBeats(filename, from, to);
    setScene(updated);
  };

  const handleReorderBeat = async (from: number, to: number) => {
    if (!scene) return;
    if (from === to) return;
    const updated = await fileSystem.reorderBeats(filename, from, to);
    setScene(updated);
  };

  const onDragStartBeat = (e: React.DragEvent, idx: number) => {
    e.dataTransfer.setData('beat-index', String(idx));
  };

  const onDropBeat = (e: React.DragEvent, targetIdx: number) => {
    e.preventDefault();
    const from = Number(e.dataTransfer.getData('beat-index'));
    if (Number.isNaN(from)) return;
    handleReorderBeat(from, targetIdx);
  };

  const handleSaveScene = async () => {
    if (!scene) return;
    setSaving(true);
    await fileSystem.saveFile(filename, scene);
    setSaving(false);
  };

  return (
    <div
      className="ml-4 border-l-2 border-blue-900 pl-2 mb-4"
      draggable
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDrop={onDrop}
    >
      <div 
        className="flex items-center gap-2 p-2 cursor-pointer hover:bg-sidebar-bg rounded bg-activity-bar-bg"
        onClick={toggleExpand}
      >
        {expanded ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
        <span className="font-bold text-blue-400">
            {scene ? `Scene: ${scene.title}` : `Scene (${filename})`}
        </span>
        {scene && <span className="text-xs text-gray-500 ml-2">{scene.description}</span>}
        <div className="ml-auto flex gap-1 text-gray-400">
          <button disabled={!canMoveUp} onClick={() => onMove('up')} className={`p-1 rounded ${canMoveUp ? 'hover:bg-sidebar-bg' : 'opacity-40'}`}><ArrowUp size={14} /></button>
          <button disabled={!canMoveDown} onClick={() => onMove('down')} className={`p-1 rounded ${canMoveDown ? 'hover:bg-sidebar-bg' : 'opacity-40'}`}><ArrowDown size={14} /></button>
          <DeleteWithPrompt iconOnly onDelete={onDelete} />
        </div>
      </div>

      {expanded && (
        <div className="pl-4 mt-2 flex flex-col gap-3">
            {loading && <div className="text-xs text-gray-500">Loading scene...</div>}
            {scene && (
                <>
                    <input
                      className="bg-sidebar-bg p-2 rounded text-sm"
                      value={scene.title}
                      onChange={e => setScene({ ...scene, title: e.target.value })}
                      placeholder="Scene title"
                    />
                    <textarea
                      className="bg-sidebar-bg p-2 rounded text-sm"
                      value={scene.description ?? ''}
                      onChange={e => setScene({ ...scene, description: e.target.value })}
                      placeholder="Scene description"
                    />
                    <div className="border border-border-color rounded">
                      {scene.beats.map((beatFile, idx) => (
                        <BeatEditor
                          key={beatFile}
                          filename={beatFile}
                          onDelete={(deleteFile) => handleDeleteBeat(beatFile, deleteFile)}
                          onMove={(dir) => handleMoveBeat(idx, dir)}
                          canMoveUp={idx > 0}
                          canMoveDown={idx < scene.beats.length - 1}
                          onDragStart={(e) => onDragStartBeat(e, idx)}
                          onDragOver={(e) => e.preventDefault()}
                          onDrop={(e) => onDropBeat(e, idx)}
                          scenePath={filename}
                          sceneBeats={scene.beats}
                          onSceneUpdate={setScene}
                        />
                      ))}
                    </div>
                    <div className="flex gap-2 text-xs text-gray-400">
                      <button 
                          onClick={handleAddBeat}
                          className="flex items-center gap-1 hover:text-white"
                      >
                          <Plus size={12} /> Add Beat
                      </button>
                      <button onClick={handleSaveScene} className="flex items-center gap-1 hover:text-white">
                        <Save size={12} /> {saving ? 'Saving...' : 'Save Scene'}
                      </button>
                    </div>
                </>
            )}
        </div>
      )}
    </div>
  );
};

export const ScriptTreeEditor = ({ episode, setEpisode, onOpenProject, episodePath }: { episode: Episode | null, setEpisode: (ep: Episode | null) => void, onOpenProject: () => void, episodePath: string }) => {
  const [warnings, setWarnings] = useState<string[]>([]);
  
  const handleAddScene = async () => {
      if (!episode) return;
      const newSceneFilename = `scenes/scene_${Date.now()}.json`;
      await fileSystem.createScene(newSceneFilename, "New Scene");
      const updatedEpisode = await fileSystem.addSceneToEpisode(episodePath, newSceneFilename);
      setEpisode(updatedEpisode);
  };

  const handleMoveScene = async (from: number, direction: 'up' | 'down') => {
    if (!episode) return;
    const to = direction === 'up' ? from - 1 : from + 1;
    if (to < 0 || to >= episode.scenes.length) return;
    const updated = await fileSystem.reorderScenes(episodePath, from, to);
    setEpisode(updated);
  };

  const handleReorderScene = async (from: number, to: number) => {
    if (!episode) return;
    if (from === to) return;
    const updated = await fileSystem.reorderScenes(episodePath, from, to);
    setEpisode(updated);
  };

  const handleDeleteScene = async (sceneFile: string, deleteFile = false) => {
    if (!episode) return;
    const updated = { ...episode, scenes: episode.scenes.filter(s => s !== sceneFile) };
    await fileSystem.saveFile('episode.json', updated);
    if (deleteFile) {
      await fileSystem.deleteFile(sceneFile);
    }
    setEpisode(updated);
  };

  const handleSaveEpisode = async (updated: Episode) => {
    await fileSystem.saveFile(episodePath, updated);
    setEpisode(updated);
  };

  useEffect(() => {
    let cancelled = false;
    const validate = async () => {
      if (!episode) {
        setWarnings([]);
        return;
      }
      const found: string[] = [];
      for (const scenePath of episode.scenes) {
        const sceneExists = await fileSystem.fileExists(scenePath);
        if (!sceneExists) {
          found.push(`Missing scene file: ${scenePath}`);
          continue;
        }
        try {
          const scene = await fileSystem.loadScene(scenePath);
          for (const beatPath of scene.beats) {
            const beatExists = await fileSystem.fileExists(beatPath);
            if (!beatExists) {
              found.push(`Missing beat file: ${beatPath} (scene ${scene.title})`);
              continue;
            }
            const beat = await fileSystem.loadBeat(beatPath);
            for (const linePath of beat.lines) {
              const lineExists = await fileSystem.fileExists(linePath);
              if (!lineExists) {
                found.push(`Missing line file: ${linePath} (beat ${beat.title})`);
              }
            }
          }
        } catch (err) {
          console.error('Validation error', err);
          found.push(`Error reading scene: ${scenePath}`);
        }
      }
      if (!cancelled) setWarnings(found);
    };
    validate();
    return () => { cancelled = true; };
  }, [episode]);

  const onDragStartScene = (e: React.DragEvent, idx: number) => {
    e.dataTransfer.setData('scene-index', String(idx));
  };

  const onDropScene = (e: React.DragEvent, targetIdx: number) => {
    e.preventDefault();
    const from = Number(e.dataTransfer.getData('scene-index'));
    if (Number.isNaN(from)) return;
    handleReorderScene(from, targetIdx);
  };

  if (!episode) {
    return (
      <div className="flex flex-col items-center justify-center h-full text-gray-400">
        <button 
          onClick={onOpenProject}
          className="flex items-center gap-2 px-6 py-3 bg-blue-600 hover:bg-blue-700 rounded text-white font-bold"
        >
          <FolderOpen size={20} /> Open Project Folder
        </button>
        <p className="mt-4 text-sm">Select a folder to start a new script project</p>
      </div>
    );
  }

  return (
    <div className="h-full p-4 text-text-primary min-h-0 flex flex-col">
      <div className="mb-6 flex justify-between items-start">
        <div>
          <input
            className="text-3xl font-bold mb-2 bg-transparent border-b border-border-color focus:outline-none w-full"
            value={episode.title ?? ''}
            onKeyDown={(e) => e.stopPropagation()}
            onChange={e => setEpisode({ ...episode, title: e.target.value })}
          />
          <textarea
            className="text-gray-200 italic bg-sidebar-bg p-2 rounded text-sm w-full max-w-xl"
            value={episode.synopsis ?? ''}
            onKeyDown={(e) => e.stopPropagation()}
            onChange={e => setEpisode({ ...episode, synopsis: e.target.value })}
            placeholder="Synopsis"
          />
        </div>
        <button className="p-2 hover:bg-sidebar-bg rounded" title="Save Project" onClick={() => handleSaveEpisode(episode)}>
            <Save size={20} />
        </button>
      </div>

      {warnings.length > 0 && (
        <div className="mb-4 p-3 border border-yellow-700 bg-yellow-900/30 rounded text-sm text-yellow-200">
          <div className="font-bold mb-2">Link issues</div>
          <ul className="list-disc ml-5 space-y-1">
            {warnings.map((w, i) => (
              <li key={i}>{w}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="space-y-4">
        {episode.scenes.map((scenePath, idx) => (
            <SceneEditor
              key={scenePath}
              filename={scenePath}
              onDelete={(deleteFile) => handleDeleteScene(scenePath, deleteFile)}
              onMove={(dir) => handleMoveScene(idx, dir)}
              canMoveUp={idx > 0}
              canMoveDown={idx < episode.scenes.length - 1}
              onDragStart={(e) => onDragStartScene(e, idx)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => onDropScene(e, idx)}
            />
        ))}
      </div>
      
      <button 
        onClick={handleAddScene}
        className="mt-4 flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 rounded text-white"
      >
        <Plus size={16} /> Add Scene
      </button>
    </div>
  );
};

