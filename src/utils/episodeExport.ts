import { fileSystem } from '../services/fileSystem';
import type { Beat, Episode, Line, Scene } from '../types/script';

type BeatRef = {
  sceneIndex: number; // 1-based
  sceneTitle: string;
  beatIndex: number; // 1-based
  beatTitle: string;
  beatFile: string;
};

function normalizeNext(next?: string | string[]): string[] {
  if (!next) return [];
  return Array.isArray(next) ? next : [next];
}

function safeFileName(input: string): string {
  return input
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/[\\/:*?"<>|]/g, '')
    .replace(/\.$/, '')
    .slice(0, 120);
}

function formatLineMarkdown(line: Line, beatRefLookup: (ref: string) => string): string {
  const content = (line as any).content ?? (line as any).speech ?? '';

  switch (line.type) {
    case 'dialogue':
      return `**${line.speaker?.toUpperCase() ?? 'SPEAKER'}**: ${content}\n\n`;
    case 'action':
      return `${content}\n\n`;
    case 'narration':
      return `_${content}_\n\n`;
    case 'note':
      return `<!-- ${content} -->\n\n`;
    case 'choice':
      return (
        line.choices
          .map(choice => {
            const next = choice.next ? beatRefLookup(choice.next) : '';
            return `- ${choice.text}${next ? ` → ${next}` : ''}`;
          })
          .join('\n') +
        '\n\n'
      );
    case 'fade':
      return `*(fade ${line.direction} ${line.time} frames)*\n\n`;
    case 'changeBGM':
      return `*(change BGM to ${line.resource})*\n\n`;
    case 'checkFlag':
      return `*(check flag ${line.flag} → ${beatRefLookup(line.nextTrue)}/${beatRefLookup(line.nextFalse)})*\n\n`;
    case 'changeParty':
      return `*(party ${line.changeType}: ${line.actor})*\n\n`;
    case 'goToMap':
      return `*(go to map ${line.mapName} @ ${line.position.join(', ')})*\n\n`;
    case 'page':
      return `*(page ${line.resource})*\n\n`;
    default:
      return `${content}\n\n`;
  }
}

function formatLineHtml(line: Line, beatRefLookup: (ref: string) => string): string {
  const esc = (s: string) => s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

  const content = esc(String((line as any).content ?? (line as any).speech ?? ''));

  switch (line.type) {
    case 'dialogue':
      return `<p class="dialogue"><span class="speaker">${esc(line.speaker?.toUpperCase() ?? 'SPEAKER')}</span>: ${content}</p>`;
    case 'action':
      return `<p class="action">${content}</p>`;
    case 'narration':
      return `<p class="narration"><em>${content}</em></p>`;
    case 'note':
      return `<p class="note">${content}</p>`;
    case 'choice':
      return `<div class="choice"><div class="choice-title">CHOICES</div><ul>${line.choices
        .map(choice => {
          const next = choice.next ? beatRefLookup(choice.next) : '';
          return `<li>${esc(choice.text)}${next ? ` <span class="jump">→ ${esc(next)}</span>` : ''}</li>`;
        })
        .join('')}</ul></div>`;
    case 'fade':
      return `<p class="control"><em>(fade ${esc(String((line as any).direction))} ${esc(String((line as any).time))} frames)</em></p>`;
    case 'changeBGM':
      return `<p class="control"><em>(change BGM to ${esc(String((line as any).resource))})</em></p>`;
    case 'checkFlag':
      return `<p class="control"><em>(check flag ${esc(String((line as any).flag))} → ${esc(beatRefLookup((line as any).nextTrue))}/${esc(beatRefLookup((line as any).nextFalse))})</em></p>`;
    case 'changeParty':
      return `<p class="control"><em>(party ${esc(String((line as any).changeType))}: ${esc(String((line as any).actor))})</em></p>`;
    case 'goToMap':
      return `<p class="control"><em>(go to map ${esc(String((line as any).mapName))} @ ${esc(((line as any).position || []).join(', '))})</em></p>`;
    case 'page':
      return `<p class="control"><em>(page ${esc(String((line as any).resource))})</em></p>`;
    default:
      return `<p>${content}</p>`;
  }
}

async function buildBeatIndex(episode: Episode): Promise<Map<string, BeatRef>> {
  const map = new Map<string, BeatRef>();

  for (let sIdx = 0; sIdx < episode.scenes.length; sIdx++) {
    const sceneFile = episode.scenes[sIdx];
    const scene: Scene = await fileSystem.loadScene(sceneFile);

    for (let bIdx = 0; bIdx < scene.beats.length; bIdx++) {
      const beatFile = scene.beats[bIdx];
      const beat: Beat = await fileSystem.loadBeat(beatFile);
      map.set(beatFile, {
        sceneIndex: sIdx + 1,
        sceneTitle: scene.title,
        beatIndex: bIdx + 1,
        beatTitle: beat.title,
        beatFile,
      });
    }
  }

  return map;
}

function renderBeatRef(ref: string, beatIndex: Map<string, BeatRef>): string {
  if (!ref) return '';
  const hit = beatIndex.get(ref);
  if (!hit) return ref;
  return `Scene ${hit.sceneIndex}, Beat ${hit.beatIndex} (${hit.beatTitle})`;
}

export async function exportEpisodeToMarkdown(episodeFilename: string): Promise<{ markdown: string; suggestedName: string }>{
  const episode: Episode = await fileSystem.loadEpisode(episodeFilename);
  const beatIndex = await buildBeatIndex(episode);
  const beatRefLookup = (ref: string) => renderBeatRef(ref, beatIndex);

  let md = `# ${episode.title}\n\n`;
  if (episode.synopsis) md += `> ${episode.synopsis}\n\n`;

  for (let sIdx = 0; sIdx < episode.scenes.length; sIdx++) {
    const sceneFile = episode.scenes[sIdx];
    const scene: Scene = await fileSystem.loadScene(sceneFile);
    const sceneNumber = sIdx + 1;

    md += `## Scene ${sceneNumber}: ${scene.title}\n\n`;
    if (scene.description) md += `> ${scene.description}\n\n`;

    const beats: Array<{ beatFile: string; beat: Beat }> = [];
    for (const beatFile of scene.beats) {
      beats.push({ beatFile, beat: await fileSystem.loadBeat(beatFile) });
    }

    // incoming references to mark convergence
    const incoming = new Map<string, number>();
    const addIncoming = (target: string) => incoming.set(target, (incoming.get(target) ?? 0) + 1);
    for (const { beat } of beats) {
      normalizeNext(beat.next).forEach(addIncoming);
    }

    const entryBeats = scene.entryBeats?.length
      ? scene.entryBeats
      : scene.rootBeatId
        ? [scene.rootBeatId]
        : scene.beats.length
          ? [scene.beats[0]]
          : [];

    for (let bIdx = 0; bIdx < beats.length; bIdx++) {
      const { beatFile, beat } = beats[bIdx];
      const beatNumber = bIdx + 1;

      md += `### Beat ${sceneNumber}.${beatNumber}: ${beat.title}\n\n`;

      const incomingCount = incoming.get(beatFile) ?? 0;
      if (incomingCount > 1) {
        md += `> Converges from ${incomingCount} branches.\n\n`;
      } else if (entryBeats.includes(beatFile) && incomingCount === 0) {
        md += `> Entry point for Scene ${sceneNumber}.\n\n`;
      }

      if (beat.description) md += `*${beat.description}*\n\n`;

      for (const lineFile of beat.lines) {
        const line = await fileSystem.loadLine(lineFile);
        md += formatLineMarkdown(line, beatRefLookup);
      }

      const nextList = normalizeNext(beat.next);
      if (nextList.length > 1) {
        const rendered = nextList.map(beatRefLookup).join(' | ');
        md += `> Branch: choose a path → ${rendered}\n\n`;
      } else if (nextList.length === 1) {
        md += `> Continue → ${beatRefLookup(nextList[0])}\n\n`;
      } else {
        md += `> End of branch (unless later beats converge).\n\n`;
      }
    }
  }

  const suggestedName = `${safeFileName(episode.title || 'episode')}.md`;
  return { markdown: md, suggestedName };
}

export async function exportEpisodeToHtml(episodeFilename: string): Promise<{ html: string; suggestedName: string }>{
  const episode: Episode = await fileSystem.loadEpisode(episodeFilename);
  const beatIndex = await buildBeatIndex(episode);
  const beatRefLookup = (ref: string) => renderBeatRef(ref, beatIndex);
  const esc = (s: string) => s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

  let body = `<h1>${esc(episode.title)}</h1>`;
  if (episode.synopsis) body += `<p class="synopsis">${esc(episode.synopsis)}</p>`;

  for (let sIdx = 0; sIdx < episode.scenes.length; sIdx++) {
    const sceneFile = episode.scenes[sIdx];
    const scene: Scene = await fileSystem.loadScene(sceneFile);
    const sceneNumber = sIdx + 1;

    body += `<h2>Scene ${sceneNumber}: ${esc(scene.title)}</h2>`;
    if (scene.description) body += `<p class="scene-desc">${esc(scene.description)}</p>`;

    const beats: Array<{ beatFile: string; beat: Beat }> = [];
    for (const beatFile of scene.beats) {
      beats.push({ beatFile, beat: await fileSystem.loadBeat(beatFile) });
    }

    const incoming = new Map<string, number>();
    const addIncoming = (target: string) => incoming.set(target, (incoming.get(target) ?? 0) + 1);
    for (const { beat } of beats) {
      normalizeNext(beat.next).forEach(addIncoming);
    }

    const entryBeats = scene.entryBeats?.length
      ? scene.entryBeats
      : scene.rootBeatId
        ? [scene.rootBeatId]
        : scene.beats.length
          ? [scene.beats[0]]
          : [];

    for (let bIdx = 0; bIdx < beats.length; bIdx++) {
      const { beatFile, beat } = beats[bIdx];
      const beatNumber = bIdx + 1;
      body += `<h3>Beat ${sceneNumber}.${beatNumber}: ${esc(beat.title)}</h3>`;

      const incomingCount = incoming.get(beatFile) ?? 0;
      if (incomingCount > 1) {
        body += `<p class="meta">Converges from ${incomingCount} branches.</p>`;
      } else if (entryBeats.includes(beatFile) && incomingCount === 0) {
        body += `<p class="meta">Entry point for Scene ${sceneNumber}.</p>`;
      }

      if (beat.description) body += `<p class="beat-desc">${esc(beat.description)}</p>`;

      for (const lineFile of beat.lines) {
        const line = await fileSystem.loadLine(lineFile);
        body += formatLineHtml(line, beatRefLookup);
      }

      const nextList = normalizeNext(beat.next);
      if (nextList.length > 1) {
        const rendered = nextList.map(beatRefLookup).map(esc).join(' | ');
        body += `<p class="jump">Branch: choose a path → ${rendered}</p>`;
      } else if (nextList.length === 1) {
        body += `<p class="jump">Continue → ${esc(beatRefLookup(nextList[0]))}</p>`;
      } else {
        body += `<p class="jump">End of branch (unless later beats converge).</p>`;
      }
    }
  }

  const html = `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<title>${esc(episode.title)}</title>
<style>
  body { font-family: system-ui, -apple-system, Segoe UI, Roboto, Arial, sans-serif; color: #111; margin: 32px; line-height: 1.35; }
  h1 { margin: 0 0 8px; }
  h2 { margin-top: 28px; border-top: 1px solid #ddd; padding-top: 16px; }
  h3 { margin-top: 16px; }
  .synopsis { color: #333; font-style: italic; margin: 0 0 18px; }
  .scene-desc { color: #333; margin: 6px 0 14px; }
  .beat-desc { color: #333; font-style: italic; margin: 6px 0 10px; }
  .meta { color: #555; margin: 6px 0 10px; }
  .jump { color: #444; border-left: 3px solid #ddd; padding-left: 10px; margin: 10px 0 14px; }
  .dialogue { margin: 6px 0; }
  .speaker { font-weight: 700; letter-spacing: 0.02em; }
  .action { margin: 6px 0; }
  .narration { margin: 6px 0; }
  .note { margin: 6px 0; color: #666; font-size: 0.95em; }
  .control { margin: 6px 0; color: #444; }
  .choice { margin: 10px 0; }
  .choice-title { font-weight: 700; color: #333; margin-bottom: 4px; }
  ul { margin: 6px 0 0 18px; }
  .jump span.jump { color: #444; }
</style>
</head>
<body>
${body}
</body>
</html>`;

  const suggestedName = `${safeFileName(episode.title || 'episode')}.pdf`;
  return { html, suggestedName };
}
