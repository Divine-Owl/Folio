import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Maximize2,
  Minus,
  Plus,
  Search,
  X,
} from 'lucide-react';
import { extractNoteExcerpt } from '../core/dbView';
import { getFolderFromPath } from '../core/parser';
import { AttachmentRecord, NoteRecord, ThemeMode } from '../core/types';

interface KnowledgeGraphViewProps {
  notes: NoteRecord[];
  attachments: AttachmentRecord[];
  activeNoteId: string | null;
  theme: ThemeMode;
  onOpenNote: (note: NoteRecord) => void;
}

type NodeKind = 'note' | 'tag' | 'attachment';
type ClusterKey = 'projects' | 'daily' | 'mcp' | 'knowledge' | 'tag' | 'attachment';

interface SimNode {
  id: string;
  label: string;
  kind: NodeKind;
  cluster: ClusterKey;
  note?: NoteRecord;
  attachment?: AttachmentRecord;
  degree: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  pinned?: boolean;
}

interface SimEdge {
  source: string;
  target: string;
  kind: 'wiki' | 'tag' | 'attachment';
}

function classifyCluster(note: NoteRecord): ClusterKey {
  const path = note.path.toLowerCase();
  if (path.startsWith('daily/')) return 'daily';
  if (
    path.includes('mcp') ||
    path.includes('agent') ||
    note.tags.some((t) => t.toLowerCase().includes('agent') || t.toLowerCase().includes('mcp'))
  ) {
    return 'mcp';
  }
  if (path.startsWith('projects/') || path.startsWith('meetings/')) return 'projects';
  return 'knowledge';
}

function clusterColor(cluster: ClusterKey, theme: ThemeMode): string {
  if (cluster === 'projects') return '#2FB858';
  if (cluster === 'daily') return '#FF7614';
  if (cluster === 'mcp') return '#FF2E78';
  if (cluster === 'tag') return theme === 'dark' ? '#5DDF7A' : '#6C6C72';
  if (cluster === 'attachment') return theme === 'dark' ? '#65666D' : '#9A9AA1';
  return theme === 'dark' ? '#F2F2F4' : '#18181A';
}

export const KnowledgeGraphView: React.FC<KnowledgeGraphViewProps> = ({
  notes,
  attachments,
  activeNoteId,
  theme,
  onOpenNote,
}) => {
  const [search, setSearch] = useState('');
  const [controlsOpen, setControlsOpen] = useState(true);
  const [showOrphans, setShowOrphans] = useState(false);
  const [showTags, setShowTags] = useState(true);
  const [showAttachments, setShowAttachments] = useState(false);
  const [nodeScale, setNodeScale] = useState(1);
  const [linkDistance, setLinkDistance] = useState(125);
  const [repelForce, setRepelForce] = useState(280);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [selectedId, setSelectedId] = useState<string | null>(activeNoteId);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [tooltipPos, setTooltipPos] = useState<{ x: number; y: number } | null>(null);
  const [canvasSize, setCanvasSize] = useState({ width: 960, height: 640 });

  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const nodesRef = useRef<SimNode[]>([]);
  const edgesRef = useRef<SimEdge[]>([]);
  const stateRef = useRef({
    zoom: 1,
    pan: { x: 0, y: 0 },
    nodeScale: 1,
    linkDistance: 125,
    repelForce: 280,
    theme: 'light' as ThemeMode,
    activeNoteId: null as string | null,
    selectedId: null as string | null,
    hoveredId: null as string | null,
    search: '',
  });
  const dragRef = useRef<{
    type: 'node' | 'pan';
    nodeId?: string;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
    moved: boolean;
  } | null>(null);
  const alphaRef = useRef(1);

  // Build topology
  const topology = useMemo(() => {
    const titleMap = new Map<string, NoteRecord>();
    notes.forEach((n) => {
      titleMap.set(n.title.toLowerCase(), n);
      titleMap.set(n.path.replace(/\.md$/i, '').toLowerCase(), n);
    });

    const rawEdges: SimEdge[] = [];
    const seen = new Set<string>();
    const degreeMap = new Map<string, number>();
    const inc = (id: string) => degreeMap.set(id, (degreeMap.get(id) ?? 0) + 1);

    for (const note of notes) {
      for (const link of note.links) {
        const target = titleMap.get(link.toLowerCase());
        if (target && target.id !== note.id) {
          const key = [note.id, target.id].sort().join('::');
          if (!seen.has(key)) {
            seen.add(key);
            rawEdges.push({ source: note.id, target: target.id, kind: 'wiki' });
            inc(note.id);
            inc(target.id);
          }
        }
      }
    }

    const tagSet = new Set<string>();
    if (showTags) {
      for (const note of notes) {
        for (const tag of note.tags.slice(0, 3)) {
          const tid = `tag:${tag}`;
          tagSet.add(tag);
          rawEdges.push({ source: note.id, target: tid, kind: 'tag' });
          inc(note.id);
          inc(tid);
        }
      }
    }

    const usedAttachments = showAttachments ? attachments : [];
    if (showAttachments) {
      for (const att of usedAttachments) {
        const aid = `att:${att.id}`;
        const nameLower = att.name.toLowerCase();
        for (const note of notes) {
          if (note.content.toLowerCase().includes(`![[${nameLower}]]`)) {
            rawEdges.push({ source: note.id, target: aid, kind: 'attachment' });
            inc(note.id);
            inc(aid);
          }
        }
      }
    }

    const nodes: SimNode[] = [];
    const total = notes.length + (showTags ? tagSet.size : 0) + usedAttachments.length;
    let idx = 0;

    for (const note of notes) {
      const deg = degreeMap.get(note.id) ?? 0;
      if (!showOrphans && deg === 0) continue;
      const angle = (idx / Math.max(1, total)) * Math.PI * 2;
      const radius = deg >= 3 ? 90 : deg >= 1 ? 180 : 260;
      nodes.push({
        id: note.id,
        label: note.title,
        kind: 'note',
        cluster: classifyCluster(note),
        note,
        degree: deg,
        x: Math.cos(angle) * radius,
        y: Math.sin(angle) * radius,
        vx: 0,
        vy: 0,
      });
      idx++;
    }

    if (showTags) {
      tagSet.forEach((tag) => {
        const tid = `tag:${tag}`;
        const angle = (idx / Math.max(1, total)) * Math.PI * 2;
        nodes.push({
          id: tid,
          label: `#${tag}`,
          kind: 'tag',
          cluster: 'tag',
          degree: degreeMap.get(tid) ?? 1,
          x: Math.cos(angle) * 235,
          y: Math.sin(angle) * 235,
          vx: 0,
          vy: 0,
        });
        idx++;
      });
    }

    if (showAttachments) {
      for (const att of usedAttachments) {
        const aid = `att:${att.id}`;
        const deg = degreeMap.get(aid) ?? 0;
        if (!showOrphans && deg === 0) continue;
        const angle = (idx / Math.max(1, total)) * Math.PI * 2;
        nodes.push({
          id: aid,
          label: att.name,
          kind: 'attachment',
          cluster: 'attachment',
          attachment: att,
          degree: deg,
          x: Math.cos(angle) * 270,
          y: Math.sin(angle) * 270,
          vx: 0,
          vy: 0,
        });
        idx++;
      }
    }

    const validIds = new Set(nodes.map((n) => n.id));
    const edges = rawEdges.filter((e) => validIds.has(e.source) && validIds.has(e.target));
    return { nodes, edges };
  }, [notes, attachments, showOrphans, showTags, showAttachments]);

  // Keep refs in sync with React state
  useEffect(() => {
    stateRef.current = {
      zoom,
      pan,
      nodeScale,
      linkDistance,
      repelForce,
      theme,
      activeNoteId,
      selectedId,
      hoveredId,
      search,
    };
  }, [zoom, pan, nodeScale, linkDistance, repelForce, theme, activeNoteId, selectedId, hoveredId, search]);

  // Reheat physics when topology or sliders change
  useEffect(() => {
    const prevById = new Map(nodesRef.current.map((n) => [n.id, n]));
    nodesRef.current = topology.nodes.map((n) => {
      const prev = prevById.get(n.id);
      return prev ? { ...n, x: prev.x, y: prev.y, vx: prev.vx * 0.2, vy: prev.vy * 0.2 } : { ...n };
    });
    edgesRef.current = topology.edges;
    alphaRef.current = 1;
  }, [topology]);

  useEffect(() => {
    alphaRef.current = Math.max(alphaRef.current, 0.75);
  }, [linkDistance, repelForce]);

  // Observe container dimensions
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        setCanvasSize({
          width: Math.max(300, entry.contentRect.width),
          height: Math.max(300, entry.contentRect.height),
        });
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Main Canvas physics & rendering loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;

    const getNodeRadius = (n: SimNode, scale: number) =>
      (n.kind === 'tag' ? 5.5 : n.kind === 'attachment' ? 6 : 7.5 + Math.min(11, n.degree * 2.2)) *
      scale;

    const render = () => {
      const s = stateRef.current;
      const dpr = window.devicePixelRatio || 1;
      const w = canvasSize.width;
      const h = canvasSize.height;
      if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
        canvas.width = Math.floor(w * dpr);
        canvas.height = Math.floor(h * dpr);
      }

      const nodes = nodesRef.current;
      const edges = edgesRef.current;
      const byId = new Map(nodes.map((n) => [n.id, n]));

      // Force simulation step when warm
      if (alphaRef.current > 0.015) {
        const alpha = alphaRef.current;
        for (let i = 0; i < nodes.length; i++) {
          for (let j = i + 1; j < nodes.length; j++) {
            const a = nodes[i];
            const b = nodes[j];
            const dx = b.x - a.x;
            const dy = b.y - a.y;
            const distSq = dx * dx + dy * dy + 25;
            const dist = Math.sqrt(distSq);
            const force = ((s.repelForce * 16) / distSq) * alpha;
            const fx = (dx / dist) * force;
            const fy = (dy / dist) * force;
            if (!a.pinned) {
              a.vx -= fx;
              a.vy -= fy;
            }
            if (!b.pinned) {
              b.vx += fx;
              b.vy += fy;
            }
          }
        }

        for (const e of edges) {
          const a = byId.get(e.source);
          const b = byId.get(e.target);
          if (!a || !b) continue;
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const dist = Math.sqrt(dx * dx + dy * dy) || 1;
          const targetDist =
            e.kind === 'tag' ? s.linkDistance * 0.8 : e.kind === 'attachment' ? s.linkDistance * 0.72 : s.linkDistance;
          const force = (dist - targetDist) * 0.036 * alpha;
          const fx = (dx / dist) * force;
          const fy = (dy / dist) * force;
          if (!a.pinned) {
            a.vx += fx;
            a.vy += fy;
          }
          if (!b.pinned) {
            b.vx -= fx;
            b.vy -= fy;
          }
        }

        for (const n of nodes) {
          if (n.pinned) continue;
          n.vx += -n.x * 0.01 * alpha;
          n.vy += -n.y * 0.01 * alpha;
          n.vx *= 0.82;
          n.vy *= 0.82;
          n.x += n.vx;
          n.y += n.vy;
        }
        alphaRef.current *= 0.965;
      }

      // Clear & transform
      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, w, h);

      ctx.translate(w / 2 + s.pan.x, h / 2 + s.pan.y);
      ctx.scale(s.zoom, s.zoom);

      const focusId = s.hoveredId || s.selectedId;
      const connected = new Set<string>();
      if (focusId) {
        connected.add(focusId);
        edges.forEach((e) => {
          if (e.source === focusId) connected.add(e.target);
          if (e.target === focusId) connected.add(e.source);
        });
      }

      const q = s.search.trim().toLowerCase();
      const matched = q
        ? new Set(
            nodes
              .filter(
                (n) =>
                  n.label.toLowerCase().includes(q) ||
                  n.note?.tags.some((t) => t.toLowerCase().includes(q))
              )
              .map((n) => n.id)
          )
        : null;

      // Draw edges
      for (const e of edges) {
        const a = byId.get(e.source);
        const b = byId.get(e.target);
        if (!a || !b) continue;
        const isActive = Boolean(focusId && (e.source === focusId || e.target === focusId));
        const isDim = Boolean(focusId && !isActive);

        ctx.save();
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        if (e.kind === 'tag' || e.kind === 'attachment') {
          ctx.setLineDash([3, 3]);
        }
        ctx.lineWidth = isActive ? 1.75 : 1;
        ctx.globalAlpha = isDim ? 0.16 : matched && (!matched.has(a.id) && !matched.has(b.id)) ? 0.15 : 1;
        ctx.strokeStyle = isActive
          ? s.theme === 'dark'
            ? '#E2F51B'
            : '#18181A'
          : e.kind === 'tag'
          ? s.theme === 'dark'
            ? 'rgba(93,223,122,0.28)'
            : 'rgba(47,184,88,0.28)'
          : s.theme === 'dark'
          ? 'rgba(242,242,244,0.16)'
          : 'rgba(24,24,26,0.16)';
        ctx.stroke();
        ctx.restore();
      }

      // Draw nodes
      for (const n of nodes) {
        const r = getNodeRadius(n, s.nodeScale);
        const isSelected = n.id === s.selectedId;
        const isHovered = n.id === s.hoveredId;
        const isActiveNote = n.id === s.activeNoteId;
        const isMatched = matched ? matched.has(n.id) : true;
        const dim = (focusId && !connected.has(n.id)) || (matched !== null && !isMatched);

        ctx.save();
        ctx.globalAlpha = dim ? 0.2 : 1;

        // Acid-volt ring for active/selected/hovered node
        if (isHovered || isSelected || isActiveNote) {
          ctx.beginPath();
          ctx.arc(n.x, n.y, r + 5.5, 0, Math.PI * 2);
          ctx.fillStyle = s.theme === 'dark' ? 'rgba(226,245,27,0.14)' : 'rgba(226,245,27,0.28)';
          ctx.fill();
          ctx.beginPath();
          ctx.arc(n.x, n.y, r + 3.5, 0, Math.PI * 2);
          ctx.lineWidth = isHovered || isSelected ? 2.5 : 2;
          ctx.strokeStyle = '#E2F51B';
          ctx.stroke();
        }

        // Main node circle
        ctx.beginPath();
        ctx.arc(n.x, n.y, r, 0, Math.PI * 2);
        ctx.fillStyle = clusterColor(n.cluster, s.theme);
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = s.theme === 'dark' ? '#16171B' : '#FFFFFF';
        ctx.stroke();

        // Node label (always show notes with degree >= 2, active, hovered, selected, matched)
        const showLabel =
          n.kind === 'note'
            ? n.degree >= 2 || isHovered || isSelected || isActiveNote || (matched !== null && isMatched) || s.zoom >= 1.15
            : isHovered || isSelected || (matched !== null && isMatched) || s.zoom >= 1.25;

        if (showLabel) {
          ctx.font = `${isHovered || isSelected ? 600 : 400} ${n.kind === 'tag' ? 10.5 : 11.5}px Inter, system-ui, sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'top';
          ctx.fillStyle = s.theme === 'dark' ? '#F2F2F4' : '#18181A';
          ctx.fillText(n.label, n.x, n.y + r + 7);
        }

        ctx.restore();
      }

      ctx.restore();

      // Update floating tooltip screen coordinates for hovered or selected note
      const focusNodeId = s.hoveredId || s.selectedId;
      const focusNode = focusNodeId ? byId.get(focusNodeId) : undefined;
      if (focusNode && focusNode.kind === 'note') {
        const sx = w / 2 + s.pan.x + focusNode.x * s.zoom;
        const sy = h / 2 + s.pan.y + focusNode.y * s.zoom;
        setTooltipPos((prev) =>
          prev && Math.abs(prev.x - sx) < 0.75 && Math.abs(prev.y - sy) < 0.75
            ? prev
            : { x: sx, y: sy }
        );
      }

      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [canvasSize]);

  // Convert screen coordinates to world coordinates
  const toWorld = (clientX: number, clientY: number) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;
    return {
      x: (sx - canvasSize.width / 2 - pan.x) / zoom,
      y: (sy - canvasSize.height / 2 - pan.y) / zoom,
    };
  };

  const hitTestNode = (wx: number, wy: number): SimNode | null => {
    const nodes = nodesRef.current;
    for (let i = nodes.length - 1; i >= 0; i--) {
      const n = nodes[i];
      const r =
        (n.kind === 'tag' ? 5.5 : n.kind === 'attachment' ? 6 : 7.5 + Math.min(11, n.degree * 2.2)) *
          nodeScale +
        6;
      const dx = wx - n.x;
      const dy = wy - n.y;
      if (dx * dx + dy * dy <= r * r) return n;
    }
    return null;
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const w = toWorld(e.clientX, e.clientY);
    const hit = hitTestNode(w.x, w.y);
    e.currentTarget.setPointerCapture?.(e.pointerId);
    if (hit) {
      hit.pinned = true;
      setSelectedId(hit.id);
      dragRef.current = {
        type: 'node',
        nodeId: hit.id,
        startX: e.clientX,
        startY: e.clientY,
        originX: hit.x,
        originY: hit.y,
        moved: false,
      };
    } else {
      dragRef.current = {
        type: 'pan',
        startX: e.clientX,
        startY: e.clientY,
        originX: pan.x,
        originY: pan.y,
        moved: false,
      };
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const d = dragRef.current;
    if (d) {
      const distMoved = Math.hypot(e.clientX - d.startX, e.clientY - d.startY);
      if (distMoved > 3) d.moved = true;
      if (d.type === 'pan') {
        setPan({
          x: d.originX + (e.clientX - d.startX),
          y: d.originY + (e.clientY - d.startY),
        });
      } else if (d.type === 'node' && d.nodeId) {
        const target = nodesRef.current.find((n) => n.id === d.nodeId);
        if (target) {
          target.x = d.originX + (e.clientX - d.startX) / zoom;
          target.y = d.originY + (e.clientY - d.startY) / zoom;
          alphaRef.current = Math.max(alphaRef.current, 0.35);
        }
      }
      return;
    }
    const w = toWorld(e.clientX, e.clientY);
    const hit = hitTestNode(w.x, w.y);
    setHoveredId(hit?.id ?? null);
  };

  const handlePointerUp = () => {
    const d = dragRef.current;
    if (d?.type === 'node' && d.nodeId) {
      const target = nodesRef.current.find((n) => n.id === d.nodeId);
      if (target) target.pinned = false;
    } else if (d?.type === 'pan' && !d.moved) {
      setSelectedId(null);
    }
    dragRef.current = null;
  };

  const handleResetView = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
    alphaRef.current = 0.6;
  };

  const activeTooltipNode = useMemo(() => {
    const id = hoveredId || selectedId;
    if (!id) return null;
    const found = topology.nodes.find((n) => n.id === id);
    return found && found.kind === 'note' && found.note ? found : null;
  }, [hoveredId, selectedId, topology.nodes]);

  const tooltipStyle = useMemo<React.CSSProperties>(() => {
    if (!tooltipPos) return { display: 'none' };
    const cardW = 264;
    const cardH = 160;
    const controlsRightReserve = controlsOpen ? 290 : 20;
    let left = tooltipPos.x + 26;
    let top = tooltipPos.y - cardH / 2;
    if (left + cardW > canvasSize.width - controlsRightReserve) {
      left = Math.max(16, tooltipPos.x - cardW - 26);
    }
    if (top < 68) top = 68;
    if (top + cardH > canvasSize.height - 16) {
      top = Math.max(68, canvasSize.height - cardH - 16);
    }
    return { left, top };
  }, [tooltipPos, canvasSize, controlsOpen]);

  return (
    <div
      ref={containerRef}
      className="relative flex-1 min-w-0 h-full rounded-[28px] overflow-hidden graph-ambient pane-shadow border border-white/80 dark:border-white/[0.06] pane-enter"
    >
      {/* Top-left frosted Search Pill */}
      <div className="absolute top-4 left-4 z-20 flex items-center gap-2">
        <div className="frosted-pill inline-flex items-center gap-2 px-4 py-2 rounded-full border border-white/85 dark:border-white/[0.08] shadow-[0_6px_20px_rgba(18,18,20,0.04)]">
          <Search className="w-4 h-4 text-[#6C6C72] dark:text-[#9B9CA3]" strokeWidth={1.5} />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Highlight note or #tag..."
            aria-label="Highlight graph nodes"
            className="w-[190px] bg-transparent text-[13px] text-[#18181A] dark:text-[#F2F2F4] placeholder:text-[#9A9AA1] outline-none"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              aria-label="Clear graph search"
              className="text-[#9A9AA1] hover:text-[#18181A] dark:hover:text-[#F2F2F4]"
            >
              <X className="w-3.5 h-3.5" strokeWidth={1.75} />
            </button>
          )}
        </div>
      </div>

      {/* Top-right collapsible Graph Controls card matching D7 */}
      <div className="absolute top-4 right-4 z-20">
        <div className="frosted-modal pane-shadow w-[238px] rounded-[22px] border border-white/85 dark:border-white/[0.08] overflow-hidden">
          <button
            type="button"
            onClick={() => setControlsOpen((o) => !o)}
            className="w-full flex items-center justify-between px-4 py-3 text-[14px] font-medium text-[#18181A] dark:text-[#F2F2F4]"
          >
            <span>Graph Controls</span>
            {controlsOpen ? (
              <ChevronUp className="w-4 h-4 text-[#6C6C72]" strokeWidth={1.5} />
            ) : (
              <ChevronDown className="w-4 h-4 text-[#6C6C72]" strokeWidth={1.5} />
            )}
          </button>

          {controlsOpen && (
            <div className="px-4 pb-4 pt-1 flex flex-col gap-3 text-[12.5px]">
              {/* Toggles */}
              {[
                { label: 'Orphans', value: showOrphans, toggle: () => setShowOrphans((v) => !v) },
                { label: 'Tags', value: showTags, toggle: () => setShowTags((v) => !v) },
                {
                  label: 'Attachments',
                  value: showAttachments,
                  toggle: () => setShowAttachments((v) => !v),
                },
              ].map((item) => (
                <div key={item.label} className="flex items-center justify-between">
                  <span className="text-[#18181A] dark:text-[#F2F2F4]">{item.label}</span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={item.value}
                    aria-label={`Toggle ${item.label}`}
                    onClick={item.toggle}
                    className={`w-9 h-5 rounded-full transition-colors relative ${
                      item.value
                        ? 'bg-[#18181A] dark:bg-[#F2F2F4]'
                        : 'bg-[#E4E2E4] dark:bg-[#303032]'
                    }`}
                  >
                    <span
                      className={`absolute top-0.5 w-4 h-4 rounded-full transition-all ${
                        item.value
                          ? 'left-[18px] bg-white dark:bg-[#0D0E11]'
                          : 'left-0.5 bg-white dark:bg-[#9B9CA3]'
                      }`}
                    />
                  </button>
                </div>
              ))}

              {/* Sliders */}
              <div className="space-y-2.5 pt-1">
                <label className="block">
                  <div className="flex justify-between text-[11.5px] text-[#6C6C72] dark:text-[#9B9CA3] mb-1">
                    <span>Node Size</span>
                    <span className="tabular-nums">{nodeScale.toFixed(1)}×</span>
                  </div>
                  <input
                    type="range"
                    min="0.7"
                    max="1.6"
                    step="0.1"
                    value={nodeScale}
                    onChange={(e) => setNodeScale(Number(e.target.value))}
                    className="w-full h-1 rounded-full bg-[#E4E2E4] dark:bg-[#303032] accent-[#18181A] dark:accent-[#F2F2F4] cursor-pointer"
                  />
                </label>

                <label className="block">
                  <div className="flex justify-between text-[11.5px] text-[#6C6C72] dark:text-[#9B9CA3] mb-1">
                    <span>Link Distance</span>
                    <span className="tabular-nums">{linkDistance}</span>
                  </div>
                  <input
                    type="range"
                    min="75"
                    max="210"
                    step="5"
                    value={linkDistance}
                    onChange={(e) => setLinkDistance(Number(e.target.value))}
                    className="w-full h-1 rounded-full bg-[#E4E2E4] dark:bg-[#303032] accent-[#18181A] dark:accent-[#F2F2F4] cursor-pointer"
                  />
                </label>

                <label className="block">
                  <div className="flex justify-between text-[11.5px] text-[#6C6C72] dark:text-[#9B9CA3] mb-1">
                    <span>Repel Force</span>
                    <span className="tabular-nums">{repelForce}</span>
                  </div>
                  <input
                    type="range"
                    min="140"
                    max="440"
                    step="20"
                    value={repelForce}
                    onChange={(e) => setRepelForce(Number(e.target.value))}
                    className="w-full h-1 rounded-full bg-[#E4E2E4] dark:bg-[#303032] accent-[#18181A] dark:accent-[#F2F2F4] cursor-pointer"
                  />
                </label>
              </div>

              {/* Zoom & Fit bar */}
              <div className="flex items-center justify-between pt-1.5 border-t border-black/[0.06] dark:border-white/[0.07]">
                <div className="inline-flex items-center gap-0.5 rounded-full bg-[#F6F5F3] dark:bg-[#1E2025] px-1.5 py-0.5">
                  <button
                    type="button"
                    onClick={() => setZoom((z) => Math.max(0.45, z - 0.15))}
                    aria-label="Zoom out"
                    className="w-6 h-6 rounded-full inline-flex items-center justify-center text-[#6C6C72] dark:text-[#9B9CA3] hover:text-[#18181A] dark:hover:text-[#F2F2F4]"
                  >
                    <Minus className="w-3 h-3" strokeWidth={1.75} />
                  </button>
                  <span className="px-1 text-[11.5px] font-medium tabular-nums text-[#18181A] dark:text-[#F2F2F4] min-w-[38px] text-center">
                    {Math.round(zoom * 100)}%
                  </span>
                  <button
                    type="button"
                    onClick={() => setZoom((z) => Math.min(2.2, z + 0.15))}
                    aria-label="Zoom in"
                    className="w-6 h-6 rounded-full inline-flex items-center justify-center text-[#6C6C72] dark:text-[#9B9CA3] hover:text-[#18181A] dark:hover:text-[#F2F2F4]"
                  >
                    <Plus className="w-3 h-3" strokeWidth={1.75} />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleResetView}
                  aria-label="Fit graph"
                  title="Fit to screen"
                  className="w-7 h-7 rounded-full bg-[#F6F5F3] dark:bg-[#1E2025] inline-flex items-center justify-center text-[#6C6C72] dark:text-[#9B9CA3] hover:text-[#18181A] dark:hover:text-[#F2F2F4]"
                >
                  <Maximize2 className="w-3.5 h-3.5" strokeWidth={1.5} />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Interactive HTML5 Canvas */}
      <canvas
        ref={canvasRef}
        data-testid="knowledge-graph-canvas"
        className={`w-full h-full block ${hoveredId ? 'cursor-pointer' : 'cursor-grab active:cursor-grabbing'}`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onPointerLeave={() => {
          handlePointerUp();
          setHoveredId(null);
        }}
        onWheel={(e) => {
          e.preventDefault();
          setZoom((z) => Math.min(2.2, Math.max(0.45, z - e.deltaY * 0.001)));
        }}
      />

      {/* Hover / Selection Tooltip Card */}
      {activeTooltipNode && activeTooltipNode.note && tooltipPos && (
        <div
          style={tooltipStyle}
          className="frosted-modal pane-shadow absolute z-20 w-[280px] rounded-[22px] p-4 border border-white/85 dark:border-white/[0.08] flex flex-col gap-2"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <h3 className="text-[15px] font-medium text-[#18181A] dark:text-[#F2F2F4] truncate">
                {activeTooltipNode.note.title}
              </h3>
              <p className="text-[11.5px] text-[#6C6C72] dark:text-[#9B9CA3] truncate">
                {getFolderFromPath(activeTooltipNode.note.path).replace(/\//g, ' / ') || 'Root'}
              </p>
            </div>
            <div className="rounded-full bg-[#F6F5F3] dark:bg-[#1E2025] px-2.5 py-1 inline-flex items-baseline gap-1 shrink-0">
              <span className="font-kpi font-bold text-[16px] leading-none text-[#18181A] dark:text-[#F2F2F4] tabular-nums">
                {activeTooltipNode.degree}
              </span>
              <span className="text-[11px] text-[#6C6C72] dark:text-[#9B9CA3]">links</span>
            </div>
          </div>

          <p className="text-[12.5px] text-[#6C6C72] dark:text-[#9B9CA3] line-clamp-2 leading-relaxed">
            {extractNoteExcerpt(activeTooltipNode.note.content, 110)}
          </p>

          <div className="flex justify-end pt-0.5">
            <button
              type="button"
              onClick={() => onOpenNote(activeTooltipNode.note!)}
              className="px-4 py-1.5 rounded-full text-[12px] font-medium bg-[#18181A] text-white dark:bg-[#F2F2F4] dark:text-[#0D0E11] hover:opacity-90 transition-opacity"
            >
              Open Note
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
