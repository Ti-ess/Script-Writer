import { Files, Search, GitBranch, Settings } from 'lucide-react';

interface SidebarProps {
  activeView: string;
  onViewChange: (view: string) => void;
}

export const Sidebar = ({ activeView, onViewChange }: SidebarProps) => {
  const items = [
    { id: 'explorer', icon: Files, title: 'Explorer' },
    { id: 'search', icon: Search, title: 'Search' },
    { id: 'git', icon: GitBranch, title: 'Source Control' },
  ];

  return (
    <div className="w-12 bg-activity-bar-bg flex flex-col items-center py-2 border-r border-border-color">
      {items.map(item => (
        <div 
          key={item.id}
          className={`p-2 cursor-pointer rounded mb-2 ${activeView === item.id ? 'text-white border-l-2 border-blue-500' : 'text-gray-400 hover:bg-sidebar-bg'}`}
          title={item.title}
          onClick={() => onViewChange(item.id)}
        >
          <item.icon size={24} />
        </div>
      ))}
      
      <div className="flex-grow" />
      <div 
        className={`p-2 cursor-pointer rounded mb-2 ${activeView === 'settings' ? 'text-white border-l-2 border-blue-500' : 'text-gray-400 hover:bg-sidebar-bg'}`}
        title="Settings"
        onClick={() => onViewChange('settings')}
      >
        <Settings size={24} />
      </div>
    </div>
  );
};
