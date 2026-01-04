import { fileSystem } from '../services/fileSystem';
import type { Line, Beat, Scene, Episode } from '../types/script';

export async function convertSceneToMarkdown(sceneFilename: string): Promise<string> {
  try {
    const scene = await fileSystem.loadScene(sceneFilename);
    let markdown = `# ${scene.title}\n\n`;
    if (scene.description) markdown += `> ${scene.description}\n\n`;

    for (const beatFile of scene.beats) {
      const beat = await fileSystem.loadBeat(beatFile);
      markdown += `## ${beat.title}\n\n`;
      if (beat.description) markdown += `*${beat.description}*\n\n`;
      
      for (const lineFile of beat.lines) {
        const line = await fileSystem.loadLine(lineFile);
        markdown += formatLine(line);
      }
      markdown += '\n';
    }
    
    return markdown;
  } catch (error) {
    console.error("Error converting scene to markdown:", error);
    return "Error generating script context.";
  }
}

export async function convertEpisodeToMarkdown(episodeFilename: string): Promise<string> {
  try {
    const episode: Episode = await fileSystem.loadEpisode(episodeFilename);
    let md = `# Episode: ${episode.title}\n\n`;
    if (episode.synopsis) md += `> ${episode.synopsis}\n\n`;

    for (const sceneFile of episode.scenes) {
      const scene: Scene = await fileSystem.loadScene(sceneFile);
      md += `## Scene: ${scene.title} (${sceneFile})\n\n`;
      if (scene.description) md += `> ${scene.description}\n\n`;

      // Load beats
      const beatMap = new Map<string, Beat>();
      for (const beatFile of scene.beats) {
        beatMap.set(beatFile, await fileSystem.loadBeat(beatFile));
      }

      // incoming references to mark convergence
      const incoming = new Map<string, number>();
      const addIncoming = (target: string) => incoming.set(target, (incoming.get(target) ?? 0) + 1);
      for (const beat of beatMap.values()) {
        const nextList = normalizeNext(beat.next);
        nextList.forEach(addIncoming);
      }

      const entryBeats = scene.entryBeats?.length ? scene.entryBeats : scene.rootBeatId ? [scene.rootBeatId] : scene.beats.length ? [scene.beats[0]] : [];

      for (const beatFile of scene.beats) {
        const beat = beatMap.get(beatFile);
        if (!beat) continue;
        md += `### Beat: ${beat.title} (${beatFile})\n\n`;
        if (incoming.get(beatFile) && (incoming.get(beatFile) ?? 0) > 1) {
          md += `> Converges from ${incoming.get(beatFile)} branches. Continue from here.\n\n`;
        } else if (entryBeats.includes(beatFile) && (incoming.get(beatFile) ?? 0) === 0) {
          md += `> Entry point for this scene.\n\n`;
        }
        if (beat.description) md += `*${beat.description}*\n\n`;

        for (const lineFile of beat.lines) {
          const line = await fileSystem.loadLine(lineFile);
          md += formatLine(line);
        }

        const nextList = normalizeNext(beat.next);
        if (nextList.length > 1) {
          md += `> Branches to beats: ${nextList.join(', ')}. Read each branch separately and continue from the referenced beats.\n\n`;
        } else if (nextList.length === 1) {
          md += `> Next beat: ${nextList[0]}\n\n`;
        } else {
          md += `> End of branch here unless later beats converge back.\n\n`;
        }
      }
    }

    return md;
  } catch (error) {
    console.error('Error converting episode to markdown:', error);
    return 'Error generating episode context.';
  }
}

function normalizeNext(next?: string | string[]): string[] {
  if (!next) return [];
  return Array.isArray(next) ? next : [next];
}

function formatLine(line: Line): string {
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
      return line.choices
        .map(choice => `- ${choice.text} → ${choice.next}`)
        .join('\n') + '\n\n';
    case 'fade':
      return `*(fade ${line.direction} ${line.time} frames)*\n\n`;
    case 'changeBGM':
      return `*(change BGM to ${line.resource})*\n\n`;
    case 'checkFlag':
      return `*(check flag ${line.flag} → ${line.nextTrue}/${line.nextFalse})*\n\n`;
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
