import { useState, useEffect, useRef } from 'react';
import { Sparkles, Send, Settings, X, Save, PlusCircle, RefreshCcw, Paperclip } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import type { Components } from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { ollamaService, type OllamaMessage, type OllamaToolDefinition, type OllamaToolCall } from '../services/ollama';
import { fileSystem } from '../services/fileSystem';
import type { ProjectSettings } from '../services/fileSystem';
import { convertEpisodeToMarkdown } from '../utils/markdownConverter';

const initialAssistantMessage: OllamaMessage = {
  role: 'assistant',
  content: 'Hello! I am your AI writing assistant. How can I help you with your script today?'
};

export const RightPanel = () => {
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<OllamaMessage[]>([initialAssistantMessage]);
  const [loading, setLoading] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settings, setSettings] = useState<ProjectSettings['ollama']>({
    baseUrl: 'http://localhost:11434',
    model: 'llama3',
    systemPrompt: 'You are a helpful AI writing assistant for a video game script.'
  });
  const [models, setModels] = useState<string[]>([]);
  const [modelsLoading, setModelsLoading] = useState(false);
  const [modelError, setModelError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  
  const [episodePath, setEpisodePath] = useState<string>('');
  const [episodeLabel, setEpisodeLabel] = useState<string>('');
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    loadSettings();
    loadEpisodeContext();
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  useEffect(() => {
    if (settingsOpen && models.length === 0) {
      void refreshModels();
    }
  }, [settingsOpen, models.length]);

  const loadSettings = async () => {
    try {
      const s = await fileSystem.loadSettings();
      if (s && s.ollama) {
        setSettings(s.ollama);
      }
    } catch (e) {
      console.error("Failed to load settings", e);
    }
  };

  const loadEpisodeContext = async () => {
    try {
      const last = localStorage.getItem('lastEpisodePath');
      const all = await fileSystem.listFiles();
      const episodeFiles = all.filter(f => f.endsWith('.json') && !f.startsWith('scenes/') && !f.startsWith('beats/') && !f.startsWith('lines/') && f !== 'project.json' && f !== 'settings.json');
      const path = last && episodeFiles.includes(last) ? last : episodeFiles[0];
      if (path) {
        setEpisodePath(path);
        const label = await fileSystem.getDisplayLabel(path);
        setEpisodeLabel(label);
      } else {
        setEpisodePath('');
        setEpisodeLabel('');
      }
    } catch (e) {
      console.error('Failed to load episode context', e);
      setEpisodePath('');
      setEpisodeLabel('');
    }
  };

  const saveSettings = async (newSettings: ProjectSettings['ollama']) => {
    setSettings(newSettings);
    try {
      await fileSystem.saveSettings({ ollama: newSettings });
    } catch (e) {
      console.error("Failed to save settings", e);
    }
  };

  const refreshModels = async () => {
    setModelsLoading(true);
    setModelError(null);
    try {
      const list = await ollamaService.listModels(settings.baseUrl);
      setModels(list);
      if (list.length && !list.includes(settings.model)) {
        await saveSettings({ ...settings, model: list[0] });
      }
    } catch (e: any) {
      setModelError(String(e?.message ?? e));
    } finally {
      setModelsLoading(false);
    }
  };

  const handleNewChat = () => {
    setMessages([initialAssistantMessage]);
    setInput('');
  };

  const handleSaveChat = async () => {
    if (saving) return;
    if (!fileSystem.getRootPath()) {
      setMessages(prev => [...prev, { role: 'assistant', content: 'Open a project before saving chats.' }]);
      return;
    }
    setSaving(true);
    try {
      await fileSystem.ensureDirectory('chats');
      const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
      const relPath = `chats/chat-${timestamp}.json`;
      const payload = {
        savedAt: new Date().toISOString(),
        episodePath,
        settings,
        messages
      };
      await fileSystem.saveTextFile(relPath, JSON.stringify(payload, null, 2));
      setMessages(prev => [...prev, { role: 'assistant', content: `Saved chat to ${relPath}` }]);
    } catch (e) {
      setMessages(prev => [...prev, { role: 'assistant', content: `Failed to save chat: ${e}` }]);
    } finally {
      setSaving(false);
    }
  };

  const handleUploadForLLM = async () => {
    if (uploading) return;
    if (!fileSystem.getRootPath()) {
      setMessages(prev => [...prev, { role: 'assistant', content: 'Open a project before uploading files.' }]);
      return;
    }
    setUploading(true);
    try {
      const picked = await fileSystem.pickFile([
        { name: 'Documents', extensions: ['txt', 'md', 'json', 'csv', 'js', 'ts', 'tsx', 'py'] }
      ]);
      if (!picked) return;
      const relPath = await fileSystem.copyFileIntoProject(picked, 'uploads/llm');
      let content: string | null = null;
      try {
        content = await fileSystem.readTextFile(relPath);
      } catch (e) {
        console.warn('Could not read uploaded file as text', e);
      }
      if (content) {
        setMessages(prev => [...prev, { role: 'user', content: `[Uploaded file: ${relPath}]
${content}` }]);
      } else {
        setMessages(prev => [...prev, { role: 'user', content: `Uploaded file saved at ${relPath}. The assistant can read it via tools.` }]);
      }
    } catch (e) {
      setMessages(prev => [...prev, { role: 'assistant', content: `Failed to upload file: ${e}` }]);
    } finally {
      setUploading(false);
    }
  };

  const handleSend = async () => {
    if (!input.trim() || loading) return;
    
    const userMsg: OllamaMessage = { role: 'user', content: input };
    const newMessages = [...messages, userMsg];
    setMessages(newMessages);
    setInput('');
    setLoading(true);

    try {
      let context = '';
      if (episodePath) {
        const md = await convertEpisodeToMarkdown(episodePath);
        context = `\n\n[CONTEXT - CURRENT EPISODE]\n${md}\n[END CONTEXT]\n\n`;
      }

      const tools: OllamaToolDefinition[] = [
        {
          type: 'function',
          function: {
            name: 'list_files',
            description: 'List files in the project directory at a relative path',
            parameters: {
              type: 'object',
              properties: {
                path: { type: 'string', description: 'Relative path from project root. Use empty string for root.' }
              },
              required: []
            }
          }
        },
        {
          type: 'function',
          function: {
            name: 'read_file',
            description: 'Read a UTF-8 text file from the project directory',
            parameters: {
              type: 'object',
              properties: {
                path: { type: 'string', description: 'Relative path from project root' }
              },
              required: ['path']
            }
          }
        }
      ];

      const messagesToSend: OllamaMessage[] = [
        { role: 'system', content: settings.systemPrompt + context },
        ...newMessages.filter(m => m.role !== 'system')
      ];

      const toolHandler = async (call: OllamaToolCall) => {
        if (call.function.name === 'list_files') {
          const relPath = (call.function.arguments?.path as string) || '';
          const list = await fileSystem.listFiles(relPath);
          return JSON.stringify({ files: list });
        }
        if (call.function.name === 'read_file') {
          const relPath = call.function.arguments?.path as string;
          if (!relPath) return JSON.stringify({ error: 'path is required' });
          try {
            const content = await fileSystem.readTextFile(relPath);
            return JSON.stringify({ content });
          } catch (e: any) {
            return JSON.stringify({ error: String(e?.message ?? e) });
          }
        }
        return JSON.stringify({ error: 'Unknown tool' });
      };

      const assistantMsg = await ollamaService.chatWithTools(messagesToSend, settings, tools, toolHandler);
      setMessages(prev => [...prev, assistantMsg]);

    } catch (error) {
      setMessages(prev => [...prev, { role: 'assistant', content: `Error: ${error}` }]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-sidebar-bg border-l border-border-color flex flex-col h-full w-full min-h-0">
      <div className="p-2 border-b border-border-color flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Sparkles size={16} className="text-yellow-500" />
          <span className="font-bold text-sm">AI Assistant</span>
        </div>
        <div className="flex items-center gap-1">
          <button onClick={handleNewChat} className="p-1 hover:bg-activity-bar-bg rounded" title="Start new chat">
            <PlusCircle size={16} />
          </button>
          <button onClick={handleUploadForLLM} disabled={uploading} className="p-1 hover:bg-activity-bar-bg rounded disabled:opacity-50" title="Upload file for LLM">
            <Paperclip size={16} />
          </button>
          <button onClick={handleSaveChat} disabled={saving} className="p-1 hover:bg-activity-bar-bg rounded disabled:opacity-50" title="Save chat">
            <Save size={16} />
          </button>
          <button onClick={() => setSettingsOpen(true)} className="p-1 hover:bg-activity-bar-bg rounded">
            <Settings size={16} />
          </button>
        </div>
      </div>

      {settingsOpen && (
        <div className="absolute inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-editor-bg border border-border-color p-4 rounded w-96 shadow-xl">
            <div className="flex justify-between items-center mb-4">
              <h3 className="font-bold">Ollama Settings</h3>
              <button onClick={() => setSettingsOpen(false)}><X size={16} /></button>
            </div>
            <div className="flex flex-col gap-3">
              <div>
                <label className="text-xs text-gray-400">Base URL</label>
                <input 
                  className="w-full bg-sidebar-bg border border-border-color rounded p-1 text-sm"
                  value={settings.baseUrl}
                  onChange={e => saveSettings({...settings, baseUrl: e.target.value})}
                />
              </div>
              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label className="text-xs text-gray-400">Model</label>
                  <button onClick={refreshModels} className="flex items-center gap-1 text-xs px-2 py-1 bg-activity-bar-bg rounded border border-border-color" disabled={modelsLoading}>
                    <RefreshCcw size={12} />
                    {modelsLoading ? 'Loading...' : 'Refresh'}
                  </button>
                </div>
                {models.length > 0 ? (
                  <select
                    className="w-full bg-sidebar-bg border border-border-color rounded p-1 text-sm"
                    value={settings.model}
                    onChange={e => saveSettings({ ...settings, model: e.target.value })}
                  >
                    {models.map(m => (
                      <option key={m} value={m}>{m}</option>
                    ))}
                  </select>
                ) : (
                  <input 
                    className="w-full bg-sidebar-bg border border-border-color rounded p-1 text-sm"
                    value={settings.model}
                    onChange={e => saveSettings({...settings, model: e.target.value})}
                    placeholder="llama3"
                  />
                )}
                {modelError && <p className="text-xs text-red-400 mt-1">{modelError}</p>}
              </div>
              <div>
                <label className="text-xs text-gray-400">System Prompt</label>
                <textarea 
                  className="w-full bg-sidebar-bg border border-border-color rounded p-1 text-sm h-24"
                  value={settings.systemPrompt}
                  onChange={e => saveSettings({...settings, systemPrompt: e.target.value})}
                />
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="p-2 border-b border-border-color bg-activity-bar-bg text-xs text-gray-300">
        {episodePath ? (
          <span>Context: {episodeLabel || episodePath}</span>
        ) : (
          <span>No episode context found.</span>
        )}
      </div>

      <div className="flex-grow overflow-auto p-4 flex flex-col gap-4 min-h-0">
        {messages.map((msg, idx) => {
          const components: Components = {
            code({ inline, className, children, ...props }: any) {
              const codeClass = className || '';
              if (inline) {
                return <code className={`px-1 py-0.5 rounded bg-black/40 ${codeClass}`} {...props}>{children}</code>;
              }
              return (
                <pre className="bg-black/40 p-2 rounded overflow-auto">
                  <code className={codeClass} {...props}>{children}</code>
                </pre>
              );
            }
          };
          return (
            <div key={idx} className={`p-3 rounded text-sm ${msg.role === 'assistant' ? 'bg-activity-bar-bg' : 'bg-blue-900 self-end'}`}>
              <div className="prose prose-invert prose-sm max-w-none">
                <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>
                  {msg.content}
                </ReactMarkdown>
              </div>
            </div>
          );
        })}
        <div ref={messagesEndRef} />
      </div>

      <div className="p-2 border-t border-border-color flex gap-2">
        <input 
          type="text" 
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && !e.shiftKey && handleSend()}
          placeholder="Ask Ollama..." 
          disabled={loading}
          className="flex-grow bg-editor-bg border border-border-color rounded px-2 py-1 text-sm focus:outline-none focus:border-blue-500 disabled:opacity-50"
        />
        <button onClick={handleSend} disabled={loading} className="p-1 hover:bg-activity-bar-bg rounded disabled:opacity-50">
          <Send size={16} />
        </button>
      </div>
    </div>
  );
};
