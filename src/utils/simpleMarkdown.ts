import type { JSONContent } from '@tiptap/react';

type MarkType = 'bold' | 'italic' | 'projectLink';

type TextSegment = {
  text: string;
  marks: MarkType[];
  linkPath?: string;
};

type InlineParseOptions = {
  depth?: number;
  startMs?: number;
  budgetMs?: number;
  maxSourceLength?: number;
};

const DEFAULT_INLINE_PARSE_BUDGET_MS = 20;
const DEFAULT_MAX_INLINE_SOURCE_LENGTH = 25_000;
const DEFAULT_MAX_INLINE_DEPTH = 24;

function applyMarks(text: string, marks: MarkType[], linkPath?: string): string {
  // Stable order to keep output consistent.
  let out = text;
  if (marks.includes('projectLink') && linkPath) {
    out = `[${out}](project:${linkPath})`;
  }
  if (marks.includes('bold')) out = `**${out}**`;
  if (marks.includes('italic')) out = `*${out}*`;
  return out;
}

function serializeInline(node: JSONContent): string {
  if (node.type === 'text') {
    const marks = (node.marks ?? []).map(m => m.type).filter(Boolean) as MarkType[];
    const projectLink = (node.marks ?? []).find(m => m.type === 'projectLink');
    const linkPath = (projectLink?.attrs as any)?.path as string | undefined;
    return applyMarks(String(node.text ?? ''), marks, linkPath);
  }

  if (node.type === 'hardBreak') {
    return '  \n';
  }

  // Unknown inline: try children.
  return (node.content ?? []).map(serializeInline).join('');
}

function serializeBlock(node: JSONContent): string {
  switch (node.type) {
    case 'paragraph':
      return `${(node.content ?? []).map(serializeInline).join('')}`;
    case 'heading': {
      const level = Number((node.attrs as any)?.level ?? 2);
      const hashes = '#'.repeat(Math.min(Math.max(level, 1), 6));
      return `${hashes} ${(node.content ?? []).map(serializeInline).join('')}`;
    }
    case 'bulletList': {
      const items = (node.content ?? []).filter(n => n.type === 'listItem');
      return items
        .map(item => {
          const para = (item.content ?? []).find(n => n.type === 'paragraph') as JSONContent | undefined;
          const text = para ? (para.content ?? []).map(serializeInline).join('') : (item.content ?? []).map(serializeInline).join('');
          return `- ${text}`;
        })
        .join('\n');
    }
    default:
      // Fallback: flatten.
      if (node.content?.length) return node.content.map(serializeBlock).join('\n\n');
      return '';
  }
}

export function tiptapDocToMarkdown(doc: JSONContent): string {
  const blocks = (doc.content ?? []).map(serializeBlock).map(s => s.trimEnd()).filter(Boolean);
  return blocks.join('\n\n').trimEnd() + '\n';
}

function parseInline(source: string, inherited: MarkType[] = []): TextSegment[] {
  // Very small inline parser: **bold** and *italic*, supports nesting.
  const segments: TextSegment[] = [];

  // Safety valves: very large markdown (or adversarial marker patterns) can otherwise
  // cause noticeable UI stalls in Electron when loading/editing big lore docs.
  const options: InlineParseOptions = {
    depth: 0,
    startMs: Date.now(),
    budgetMs: DEFAULT_INLINE_PARSE_BUDGET_MS,
    maxSourceLength: DEFAULT_MAX_INLINE_SOURCE_LENGTH,
  };

  return parseInlineWithOptions(source, inherited, options, segments);
}

function parseInlineWithOptions(
  source: string,
  inherited: MarkType[],
  options: InlineParseOptions,
  out: TextSegment[],
): TextSegment[] {
  const depth = options.depth ?? 0;
  const startMs = options.startMs ?? Date.now();
  const budgetMs = options.budgetMs ?? DEFAULT_INLINE_PARSE_BUDGET_MS;
  const maxSourceLength = options.maxSourceLength ?? DEFAULT_MAX_INLINE_SOURCE_LENGTH;

  if (depth > DEFAULT_MAX_INLINE_DEPTH) {
    out.push({ text: source, marks: inherited });
    return out;
  }

  if (source.length > maxSourceLength) {
    out.push({ text: source, marks: inherited });
    return out;
  }

  const pushText = (text: string, marks: MarkType[], linkPath?: string) => {
    if (!text) return;
    out.push({ text, marks, linkPath });
  };

  let i = 0;
  while (i < source.length) {
    // Cooperative time budget to prevent long-running parses from freezing the UI.
    // We check occasionally instead of every iteration.
    if ((i & 255) === 0 && Date.now() - startMs > budgetMs) {
      pushText(source.slice(i), inherited);
      break;
    }

    // Internal project link: [label](project:path)
    if (source[i] === '[') {
      const closeLabel = source.indexOf(']', i + 1);
      const openParen = closeLabel !== -1 ? source.indexOf('(', closeLabel + 1) : -1;
      const closeParen = openParen !== -1 ? source.indexOf(')', openParen + 1) : -1;
      if (closeLabel !== -1 && openParen === closeLabel + 1 && closeParen !== -1) {
        const label = source.slice(i + 1, closeLabel);
        const target = source.slice(openParen + 1, closeParen);
        if (target.startsWith('project:')) {
          const path = target.slice('project:'.length);
          pushText(label, [...inherited, 'projectLink'], path);
          i = closeParen + 1;
          continue;
        }
      }

      // Not a project link; treat '[' as literal.
      pushText('[', inherited);
      i += 1;
      continue;
    }

    if (source.startsWith('**', i)) {
      const end = source.indexOf('**', i + 2);
      if (end !== -1) {
        const inner = source.slice(i + 2, end);
        parseInlineWithOptions(inner, [...inherited, 'bold'], { ...options, depth: depth + 1 }, out);
        i = end + 2;
        continue;
      }

      // Unmatched marker; treat literally.
      pushText('**', inherited);
      i += 2;
      continue;
    }

    if (source[i] === '*') {
      const end = source.indexOf('*', i + 1);
      if (end !== -1) {
        const inner = source.slice(i + 1, end);
        parseInlineWithOptions(inner, [...inherited, 'italic'], { ...options, depth: depth + 1 }, out);
        i = end + 1;
        continue;
      }

      // Unmatched marker; treat literally.
      pushText('*', inherited);
      i += 1;
      continue;
    }

    // Consume until next marker.
    const nextLink = source.indexOf('[', i);
    const nextBold = source.indexOf('**', i);
    const nextItalic = source.indexOf('*', i);
    const next = [
      nextLink === -1 ? Infinity : nextLink,
      nextBold === -1 ? Infinity : nextBold,
      nextItalic === -1 ? Infinity : nextItalic,
    ].reduce(
      (a, b) => Math.min(a, b),
      Infinity,
    );
    let end = next === Infinity ? source.length : next;
    if (end <= i) {
      // Ensure forward progress even if a marker is at the current index but wasn't consumed.
      end = i + 1;
    }
    pushText(source.slice(i, end), inherited);
    i = end;
  }

  return out;
}

function segmentsToTextNodes(segments: TextSegment[]): JSONContent[] {
  return segments
    .filter(s => s.text.length > 0)
    .map(seg => ({
      type: 'text',
      text: seg.text,
      marks: seg.marks.map(m => (m === 'projectLink' ? { type: m, attrs: { path: seg.linkPath } } : { type: m })),
    }));
}

export function markdownToTiptapDoc(markdown: string): JSONContent {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');

  const doc: JSONContent = { type: 'doc', content: [] };

  const pushParagraph = (text: string) => {
    const segments = parseInline(text);
    doc.content!.push({ type: 'paragraph', content: segmentsToTextNodes(segments) });
  };

  let i = 0;
  while (i < lines.length) {
    const line = lines[i];

    // Skip blank lines.
    if (!line.trim()) {
      i++;
      continue;
    }

    // Heading (supports #..######)
    const headingMatch = line.match(/^(#{1,6})\s+(.*)$/);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const text = headingMatch[2];
      const segments = parseInline(text);
      doc.content!.push({ type: 'heading', attrs: { level }, content: segmentsToTextNodes(segments) });
      i++;
      continue;
    }

    // Bullet list (consecutive - / * lines)
    const listLines: string[] = [];
    while (i < lines.length) {
      const l = lines[i];
      const m = l.match(/^[-*]\s+(.*)$/);
      if (!m) break;
      listLines.push(m[1]);
      i++;
    }
    if (listLines.length) {
      doc.content!.push({
        type: 'bulletList',
        content: listLines.map(itemText => ({
          type: 'listItem',
          content: [{ type: 'paragraph', content: segmentsToTextNodes(parseInline(itemText)) }],
        })),
      });
      continue;
    }

    // Paragraph: consume until blank line
    const paraLines: string[] = [];
    while (i < lines.length && lines[i].trim()) {
      paraLines.push(lines[i]);
      i++;
    }
    pushParagraph(paraLines.join('\n'));
  }

  return doc;
}
