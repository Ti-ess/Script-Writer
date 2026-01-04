import { useRef } from 'react';

function wrapSelection(text: string, selectionStart: number, selectionEnd: number, prefix: string, suffix: string) {
  const before = text.slice(0, selectionStart);
  const selected = text.slice(selectionStart, selectionEnd);
  const after = text.slice(selectionEnd);

  const nextText = `${before}${prefix}${selected}${suffix}${after}`;
  const nextSelectionStart = selectionStart + prefix.length;
  const nextSelectionEnd = selectionEnd + prefix.length;

  return { nextText, nextSelectionStart, nextSelectionEnd };
}

function prefixLines(text: string, selectionStart: number, selectionEnd: number, prefix: string) {
  const before = text.slice(0, selectionStart);
  const selected = text.slice(selectionStart, selectionEnd);
  const after = text.slice(selectionEnd);

  const lines = selected.length ? selected.split('\n') : [''];
  const prefixed = lines.map(l => (l.startsWith(prefix) ? l : `${prefix}${l}`)).join('\n');

  const nextText = `${before}${prefixed}${after}`;
  const nextSelectionStart = selectionStart;
  const nextSelectionEnd = selectionStart + prefixed.length;

  return { nextText, nextSelectionStart, nextSelectionEnd };
}

export const MarkdownEditor = ({
  label,
  value,
  onChange,
  placeholder,
  minRows = 4,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  minRows?: number;
}) => {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const apply = (fn: (text: string, start: number, end: number) => { nextText: string; nextSelectionStart: number; nextSelectionEnd: number }) => {
    const el = textareaRef.current;
    if (!el) return;

    const start = el.selectionStart ?? 0;
    const end = el.selectionEnd ?? 0;
    const { nextText, nextSelectionStart, nextSelectionEnd } = fn(value, start, end);
    onChange(nextText);

    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(nextSelectionStart, nextSelectionEnd);
    });
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <div className="text-sm font-semibold text-gray-200">{label}</div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            className="px-2 py-1 text-xs rounded bg-activity-bar-bg border border-border-color text-gray-200 hover:text-white"
            onClick={() => apply((t, s, e) => wrapSelection(t, s, e, '**', '**'))}
            title="Bold"
          >
            B
          </button>
          <button
            type="button"
            className="px-2 py-1 text-xs rounded bg-activity-bar-bg border border-border-color text-gray-200 hover:text-white"
            onClick={() => apply((t, s, e) => wrapSelection(t, s, e, '*', '*'))}
            title="Italic"
          >
            I
          </button>
          <button
            type="button"
            className="px-2 py-1 text-xs rounded bg-activity-bar-bg border border-border-color text-gray-200 hover:text-white"
            onClick={() => apply((t, s, e) => prefixLines(t, s, e, '## '))}
            title="Heading"
          >
            H
          </button>
          <button
            type="button"
            className="px-2 py-1 text-xs rounded bg-activity-bar-bg border border-border-color text-gray-200 hover:text-white"
            onClick={() => apply((t, s, e) => prefixLines(t, s, e, '- '))}
            title="Bullets"
          >
            •
          </button>
          <button
            type="button"
            className="px-2 py-1 text-xs rounded bg-activity-bar-bg border border-border-color text-gray-200 hover:text-white"
            onClick={() =>
              apply((t, s, e) => {
                const selected = t.slice(s, e) || 'text';
                return wrapSelection(t, s, e, `[${selected}](`, ')');
              })
            }
            title="Link"
          >
            Link
          </button>
        </div>
      </div>
      <textarea
        ref={textareaRef}
        className="bg-sidebar-bg p-2 rounded text-sm w-full"
        value={value}
        onChange={e => onChange(e.target.value)}
        placeholder={placeholder}
        rows={minRows}
      />
      <div className="text-xs text-gray-500">Markdown supported (bold, italic, headings, lists, links).</div>
    </div>
  );
};
