import React, { useState, useEffect } from 'react';
import { Sidebar } from './Sidebar';
import { FileExplorer } from './FileExplorer';
import { SearchPanel } from './SearchPanel';
import { Editor } from './Editor';
import { RightPanel } from './RightPanel';
import { fileSystem } from '../services/fileSystem';

type SelectedItem = { type: 'episode' | 'character' | 'lore'; path: string } | null;

export const Layout = () => {
  const [activeView, setActiveView] = useState('explorer');
  const [projectPath, setProjectPath] = useState<string | null>(null);
  const [selectedItem, setSelectedItem] = useState<SelectedItem>(null);
  const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);
  const defaultLeft = 240;
  const defaultRight = 320;
  const [leftWidth, setLeftWidth] = useState(() => {
    const stored = localStorage.getItem('panel:leftWidth');
    return stored ? clamp(parseInt(stored, 10), 180, 520) : defaultLeft;
  });
  const [rightWidth, setRightWidth] = useState(() => {
    const stored = localStorage.getItem('panel:rightWidth');
    return stored ? clamp(parseInt(stored, 10), 220, 520) : defaultRight;
  });

  useEffect(() => {
    const last = localStorage.getItem('lastProjectPath');
    if (last) {
      fileSystem.setRootPath(last);
      setProjectPath(last);
    }
  }, []);

  useEffect(() => {
    if (projectPath) {
      localStorage.setItem('lastProjectPath', projectPath);
    } else {
      localStorage.removeItem('lastProjectPath');
    }
  }, [projectPath]);

  useEffect(() => {
    localStorage.setItem('panel:leftWidth', String(leftWidth));
  }, [leftWidth]);

  useEffect(() => {
    localStorage.setItem('panel:rightWidth', String(rightWidth));
  }, [rightWidth]);

  const startLeftResize = (e: React.MouseEvent<HTMLDivElement>) => {
    e.preventDefault();
    const startX = e.clientX;
    const startWidth = leftWidth;
    const onMove = (move: MouseEvent) => {
      const delta = move.clientX - startX;
      setLeftWidth(clamp(startWidth + delta, 180, 520));
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const startRightResize = (e: React.MouseEvent<HTMLDivElement>) => {
    e.preventDefault();
    const startX = e.clientX;
    const startWidth = rightWidth;
    const onMove = (move: MouseEvent) => {
      const delta = move.clientX - startX;
      setRightWidth(clamp(startWidth - delta, 220, 520));
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  return (
    <div className="flex h-screen w-screen text-text-primary overflow-hidden min-h-0">
      <Sidebar activeView={activeView} onViewChange={setActiveView} />
      <div style={{ width: `${leftWidth}px` }} className="h-full flex-shrink-0 min-h-0 flex flex-col">
        {activeView === 'explorer' && <FileExplorer projectPath={projectPath} onProjectChange={(path) => { setProjectPath(path); if (!path) setSelectedItem(null); }} onSelectItem={setSelectedItem} selectedItem={selectedItem} />}
        {activeView === 'search' && <SearchPanel projectPath={projectPath} onSelectItem={setSelectedItem} />}
        {activeView === 'git' && <div className="h-full overflow-auto bg-sidebar-bg border-r border-border-color p-4">Source Control (Coming Soon)</div>}
        {activeView === 'settings' && <div className="h-full overflow-auto bg-sidebar-bg border-r border-border-color p-4">Settings (Coming Soon)</div>}
      </div>

      <div className="w-1 cursor-col-resize bg-border-color/30 hover:bg-blue-500 transition-colors" onMouseDown={startLeftResize} />

      <div className="flex-grow h-full min-h-0 flex flex-col">
        <Editor projectPath={projectPath} onProjectChange={setProjectPath} selectedItem={selectedItem} onSelectItem={setSelectedItem} />
      </div>

      <div className="w-1 cursor-col-resize bg-border-color/30 hover:bg-blue-500 transition-colors" onMouseDown={startRightResize} />

      <div style={{ width: `${rightWidth}px` }} className="h-full flex-shrink-0 min-h-0">
        <RightPanel />
      </div>
    </div>
  );
};
