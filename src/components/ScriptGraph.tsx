import { useCallback, useEffect } from 'react';
import ReactFlow, {
  MiniMap,
  Controls,
  Background,
  useNodesState,
  useEdgesState,
  addEdge,
  type Connection,
  type Edge,
  type Node,
} from 'reactflow';
import 'reactflow/dist/style.css';
import type { Episode } from '../types/script';
import { fileSystem } from '../services/fileSystem';

export default function ScriptGraph({ episode }: { episode: Episode | null }) {
  const [nodes, setNodes, onNodesChange] = useNodesState([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState([]);

  const onConnect = useCallback((params: Edge | Connection) => setEdges((eds) => addEdge(params, eds)), [setEdges]);

  useEffect(() => {
    if (!episode) return;

    const buildGraph = async () => {
      const newNodes: Node[] = [];
      const newEdges: Edge[] = [];

      const normalizeNext = (next?: string | string[]) => {
        if (!next) return [] as string[];
        return Array.isArray(next) ? next : [next];
      };

      newNodes.push({
        id: 'episode',
        position: { x: 0, y: 0 },
        data: { label: episode.title },
        style: { background: '#007acc', color: '#fff', border: '1px solid #fff', width: 220 }
      });

      let sceneYOffset = 0;

      for (const sceneFile of episode.scenes) {
        try {
          const scene = await fileSystem.loadScene(sceneFile);
          const sceneNodeId = `scene-${scene.id}`;

          newNodes.push({
            id: sceneNodeId,
            position: { x: 260, y: sceneYOffset },
            data: { label: scene.title },
            style: { background: '#252526', color: '#fff', border: '1px solid #007acc', width: 200 }
          });

          newEdges.push({
            id: `e-ep-${sceneNodeId}`,
            source: 'episode',
            target: sceneNodeId,
            animated: true
          });

          const beatMap = new Map<string, { beat: Awaited<ReturnType<typeof fileSystem.loadBeat>>; }>();
          for (const beatFile of scene.beats) {
            try {
              const beat = await fileSystem.loadBeat(beatFile);
              beatMap.set(beatFile, { beat });
            } catch (err) {
              console.error(`Failed to load beat ${beatFile}`, err);
            }
          }

          const entryBeats = scene.entryBeats?.length ? scene.entryBeats : scene.rootBeatId ? [scene.rootBeatId] : scene.beats.length ? [scene.beats[0]] : [];

          const levels = new Map<string, number>();
          const queue = [...entryBeats];
          queue.forEach(b => levels.set(b, 0));

          while (queue.length) {
            const current = queue.shift()!;
            const currentLevel = levels.get(current) ?? 0;
            const node = beatMap.get(current)?.beat;
            if (!node) continue;
            const targets = normalizeNext(node.next);
            targets.forEach(t => {
              if (!levels.has(t)) {
                levels.set(t, currentLevel + 1);
                queue.push(t);
              }
            });
            if (!targets.length) {
              const linearNext = scene.beats[scene.beats.indexOf(current) + 1];
              if (linearNext && !levels.has(linearNext)) {
                levels.set(linearNext, currentLevel + 1);
                queue.push(linearNext);
              }
            }
          }

          const columnHeights = new Map<number, number>();
          const getYForLevel = (level: number) => {
            const count = columnHeights.get(level) ?? 0;
            columnHeights.set(level, count + 1);
            return count * 140 + sceneYOffset;
          };

          for (const [beatFile, { beat }] of beatMap.entries()) {
            const level = levels.get(beatFile) ?? 0;
            const posY = getYForLevel(level);
            newNodes.push({
              id: beatFile,
              position: { x: 520 + level * 220, y: posY },
              data: { label: beat.title },
              style: { background: '#333', color: '#ccc', border: '1px solid #555', width: 170 }
            });

            const targets = normalizeNext(beat.next);
            if (targets.length) {
              targets.forEach(target => {
                newEdges.push({
                  id: `e-${beatFile}-${target}`,
                  source: beatFile,
                  target,
                  animated: targets.length > 1
                });
              });
            } else {
              const linearNext = scene.beats[scene.beats.indexOf(beatFile) + 1];
              if (linearNext) {
                newEdges.push({
                  id: `e-${beatFile}-${linearNext}`,
                  source: beatFile,
                  target: linearNext
                });
              }
            }
          }

          // Advance vertical offset for next scene
          const rows = Math.max(...Array.from(columnHeights.values()), 1);
          sceneYOffset += rows * 160 + 100;
        } catch (e) {
          console.error(`Failed to load scene ${sceneFile}`, e);
        }
      }

      setNodes(newNodes);
      setEdges(newEdges);
    };

    buildGraph();
  }, [episode, setNodes, setEdges]);

  if (!episode) {
      return <div className="flex items-center justify-center h-full text-gray-500">No episode loaded. Open a project in Tree Editor first.</div>;
  }

  return (
    <div style={{ width: '100%', height: '100%' }}>
      <ReactFlow
        nodes={nodes}
        edges={edges}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onConnect={onConnect}
        fitView
        className="bg-editor-bg"
      >
        <Controls style={{ fill: '#fff' }} />
        <MiniMap style={{ background: '#252526' }} nodeColor={() => '#007acc'} />
        <Background gap={12} size={1} color="#454545" />
      </ReactFlow>
    </div>
  );
}
