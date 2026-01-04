import { useEffect, useMemo, useRef } from 'react';
import type { JSONContent } from '@tiptap/react';
import { EditorContent, useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Placeholder from '@tiptap/extension-placeholder';
import { markdownToTiptapDoc, tiptapDocToMarkdown } from '../utils/simpleMarkdown';
import { ProjectLink } from './tiptap/ProjectLink';

export const MarkdownRichTextEditor = ({
  label,
  value,
  onChange,
  onOpenProjectPath,
  placeholder,
  minHeightClass = 'min-h-[160px]',
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  onOpenProjectPath?: (projectRelativePath: string) => void;
  placeholder?: string;
  minHeightClass?: string;
}) => {
  const lastEmitted = useRef<string | null>(null);
  const lastApplied = useRef<string | null>(null);
  const pendingEmitTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastUpdateSeq = useRef(0);

  const extensions = useMemo(
    () => [
      StarterKit,
      ProjectLink,
      Placeholder.configure({ placeholder: placeholder ?? '' }),
    ],
    [placeholder],
  );

  const editor = useEditor({
    extensions,
    content: markdownToTiptapDoc(value ?? '') as JSONContent,
    editorProps: {
      attributes: {
        class: `prose prose-invert max-w-none focus:outline-none ${minHeightClass} p-2 bg-sidebar-bg rounded text-gray-100`,
      },
      handleKeyDown(_view, event) {
        // Prevent parent containers from accidentally intercepting typing shortcuts.
        event.stopPropagation();
        return false;
      },
      handleClick(_view, _pos, event) {
        const el = event.target as HTMLElement | null;
        const anchor = el?.closest?.('a[data-project-path]') as HTMLAnchorElement | null;
        if (!anchor) return false;
        const path = anchor.getAttribute('data-project-path') ?? '';
        if (path && onOpenProjectPath) {
          onOpenProjectPath(path);
        }
        event.preventDefault();
        event.stopPropagation();
        return true;
      },
    },
    onUpdate: ({ editor }) => {
      // Converting the entire doc to Markdown on every keystroke can get expensive
      // for large lore files. Debounce to keep typing responsive.
      lastUpdateSeq.current += 1;
      const seq = lastUpdateSeq.current;

      if (pendingEmitTimer.current) clearTimeout(pendingEmitTimer.current);
      pendingEmitTimer.current = setTimeout(() => {
        // Only emit the latest update.
        if (seq !== lastUpdateSeq.current) return;
        try {
          const json = editor.getJSON() as JSONContent;
          const md = tiptapDocToMarkdown(json);
          lastEmitted.current = md;
          onChange(md);
        } catch (e) {
          console.error('Failed to serialize rich text to Markdown', e);
        }
      }, 120);
    },
  });

  useEffect(() => {
    if (!editor) return;
    if (value === lastEmitted.current) return;
    if (value === lastApplied.current) return;

    // Apply external changes (load/migration) without nuking selection too often.
    lastApplied.current = value;
    // Cancel any pending debounced emission from a previous document so it can't
    // overwrite newly loaded content after switching selections.
    lastUpdateSeq.current += 1;
    if (pendingEmitTimer.current) {
      clearTimeout(pendingEmitTimer.current);
      pendingEmitTimer.current = null;
    }
    editor.commands.setContent(markdownToTiptapDoc(value || '') as JSONContent, { emitUpdate: false });
  }, [editor, value]);

  useEffect(() => {
    return () => {
      if (pendingEmitTimer.current) clearTimeout(pendingEmitTimer.current);
    };
  }, []);

  const setProjectLink = async () => {
    if (!editor) return;
    const selectedText = editor.state.doc.textBetween(editor.state.selection.from, editor.state.selection.to, ' ');
    const defaultLabel = selectedText || 'link text';
    const defaultPath = 'characters/';
    const path = window.prompt('Link target (project relative path, e.g. characters/hero.json or lore/world.json):', defaultPath);
    if (!path) return;
    const trimmed = path.trim();
    if (!trimmed.startsWith('characters/') && !trimmed.startsWith('lore/')) {
      window.alert('Project links currently support only characters/… and lore/…');
      return;
    }

    // If no selection, insert label first.
    if (!selectedText) {
      editor.chain().focus().insertContent(defaultLabel).setTextSelection({ from: editor.state.selection.from - defaultLabel.length, to: editor.state.selection.from }).run();
    }

    editor.chain().focus().setProjectLink({ path: trimmed }).run();
  };

  const unsetProjectLink = () => {
    if (!editor) return;
    editor.chain().focus().unsetProjectLink().run();
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <div className="text-sm font-semibold text-gray-200">{label}</div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            className="px-2 py-1 text-xs rounded bg-activity-bar-bg border border-border-color text-gray-200 hover:text-white"
            onClick={() => editor?.chain().focus().toggleBold().run()}
            disabled={!editor}
            title="Bold"
          >
            B
          </button>
          <button
            type="button"
            className="px-2 py-1 text-xs rounded bg-activity-bar-bg border border-border-color text-gray-200 hover:text-white"
            onClick={() => editor?.chain().focus().toggleItalic().run()}
            disabled={!editor}
            title="Italic"
          >
            I
          </button>
          <button
            type="button"
            className="px-2 py-1 text-xs rounded bg-activity-bar-bg border border-border-color text-gray-200 hover:text-white"
            onClick={() => editor?.chain().focus().toggleHeading({ level: 2 }).run()}
            disabled={!editor}
            title="Heading"
          >
            H
          </button>
          <button
            type="button"
            className="px-2 py-1 text-xs rounded bg-activity-bar-bg border border-border-color text-gray-200 hover:text-white"
            onClick={() => editor?.chain().focus().toggleBulletList().run()}
            disabled={!editor}
            title="Bullets"
          >
            •
          </button>
          <button
            type="button"
            className="px-2 py-1 text-xs rounded bg-activity-bar-bg border border-border-color text-gray-200 hover:text-white"
            onClick={setProjectLink}
            disabled={!editor}
            title="Link to character/lore"
          >
            Link
          </button>
          <button
            type="button"
            className="px-2 py-1 text-xs rounded bg-activity-bar-bg border border-border-color text-gray-200 hover:text-white"
            onClick={unsetProjectLink}
            disabled={!editor}
            title="Remove link"
          >
            Unlink
          </button>
        </div>
      </div>

      <div className="border border-border-color rounded overflow-hidden">
        <EditorContent editor={editor} />
      </div>

      <div className="text-xs text-gray-500">Saved as Markdown (.md) files; formatting is shown while you edit.</div>
    </div>
  );
};
