/**
 * BattlefieldGrid.jsx — Core visualisation component
 *
 * Features:
 *  • 2D grid with colour-coded cells
 *  • Framer Motion smooth agent movement (spring physics)
 *  • Role-specific SVG agent icons
 *  • HP bars below each agent
 *  • Canvas heatmap overlay for combat zones
 *  • Formation lines between leaders and followers
 *  • Minimap (bottom-left inset)
 *  • Click-to-select agents
 *  • Rich hover tooltips
 *  • Objective capture progress rings
 */

import React, { useRef, useEffect, useCallback, useState, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import useSimStore from '../store/useSimStore.js';
import { Map, Layers, Eye } from 'lucide-react';

// ── Cell type constants ────────────────────────────────────────────────────
const EMPTY = 0, OBSTACLE = 1, OBJECTIVE = 2;

// ── Role icons (SVG paths) ─────────────────────────────────────────────────
const ROLE_ICON = {
  leader:  '👑',
  scout:   '🔭',
  soldier: '🎯',
  medic:   '🏥',
};

// ── Cell size (px) ─────────────────────────────────────────────────────────
const CELL = 28;

export default function BattlefieldGrid() {
  const simState        = useSimStore(s => s.simState);
  const selectedId      = useSimStore(s => s.selectedAgentId);
  const showHeatmap     = useSimStore(s => s.showHeatmap);
  const showFormations  = useSimStore(s => s.showFormations);
  const showMinimap     = useSimStore(s => s.showMinimap);
  const selectAgent     = useSimStore(s => s.selectAgent);
  const clearSelection  = useSimStore(s => s.clearSelection);
  const toggleHeatmap   = useSimStore(s => s.toggleHeatmap);
  const toggleFormations= useSimStore(s => s.toggleFormations);
  const toggleMinimap   = useSimStore(s => s.toggleMinimap);

  const heatmapRef  = useRef(null);
  const minimapRef  = useRef(null);

  const env    = simState?.env;
  const agents = simState?.agents ?? [];
  const grid   = env?.grid ?? [];
  const gs     = env?.grid_size ?? 20;
  const W      = gs * CELL;
  const H      = gs * CELL;

  // ─── Heatmap canvas ──────────────────────────────────────────────────────
  useEffect(() => {
    const canvas = heatmapRef.current;
    if (!canvas || !showHeatmap) return;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, W, H);

    const combatHistory = simState?.combat_history ?? [];
    const now           = simState?.step ?? 0;

    for (const evt of combatHistory) {
      const age    = now - evt.step;
      const alpha  = Math.max(0, 0.5 - age * 0.03);
      if (alpha <= 0) continue;
      const cx = (evt.col + 0.5) * CELL;
      const cy = (evt.row + 0.5) * CELL;
      const r  = CELL * 2;
      const g  = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
      const baseColor = evt.team === 'blue' ? '59,130,246' : '239,68,68';
      g.addColorStop(0,   `rgba(${baseColor},${alpha})`);
      g.addColorStop(0.5, `rgba(${baseColor},${alpha*0.4})`);
      g.addColorStop(1,   `rgba(${baseColor},0)`);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI*2);
      ctx.fill();
    }

    // Danger zone overlay
    for (const r of grid) {
      for (const cell of (r || [])) {
        // handled per-cell in render
      }
    }
  }, [simState, showHeatmap, W, H, grid]);

  // ─── Minimap canvas ───────────────────────────────────────────────────────
  useEffect(() => {
    const canvas = minimapRef.current;
    if (!canvas || !showMinimap || !grid.length) return;
    const ctx = canvas.getContext('2d');
    const MW  = canvas.width;
    const MH  = canvas.height;
    const cs  = MW / gs;

    ctx.clearRect(0, 0, MW, MH);
    ctx.fillStyle = '#070b14';
    ctx.fillRect(0, 0, MW, MH);

    for (let r = 0; r < gs; r++) {
      for (let c = 0; c < gs; c++) {
        const cell = grid[r]?.[c];
        if (!cell) continue;
        if (cell.type === OBSTACLE) ctx.fillStyle = '#1e293b';
        else if (cell.type === OBJECTIVE) ctx.fillStyle = '#92400e';
        else if (cell.danger > 0.3) ctx.fillStyle = `rgba(239,68,68,${cell.danger*0.6})`;
        else continue;
        ctx.fillRect(c*cs, r*cs, cs, cs);
      }
    }

    for (const agent of agents.filter(a => a.alive)) {
      const x = agent.col * cs + cs/2;
      const y = agent.row * cs + cs/2;
      ctx.fillStyle = agent.team === 'blue' ? '#3b82f6' : '#ef4444';
      ctx.beginPath();
      ctx.arc(x, y, Math.max(cs * 0.55, 1.5), 0, Math.PI*2);
      ctx.fill();
    }
  }, [simState, showMinimap, gs, grid, agents]);

  // ─── Agent tooltip state ──────────────────────────────────────────────────
  const [hoveredId, setHoveredId] = useState(null);
  const hoveredAgent = agents.find(a => a.id === hoveredId);

  // ─── Formation lines ──────────────────────────────────────────────────────
  const formationLines = useMemo(() => {
    if (!showFormations) return [];
    const lines = [];
    const blueLeader = agents.find(a => a.team==='blue' && a.role==='leader' && a.alive);
    const redLeader  = agents.find(a => a.team==='red'  && a.role==='leader' && a.alive);
    for (const leader of [blueLeader, redLeader].filter(Boolean)) {
      const followers = agents.filter(a => a.team===leader.team && a.id!==leader.id && a.alive);
      for (const f of followers) {
        lines.push({
          x1: (leader.col+0.5)*CELL, y1: (leader.row+0.5)*CELL,
          x2: (f.col+0.5)*CELL,      y2: (f.row+0.5)*CELL,
          color: leader.team==='blue' ? '#3b82f633' : '#ef444433',
        });
      }
    }
    return lines;
  }, [agents, showFormations]);

  if (!env) {
    return (
      <div className="flex items-center justify-center h-full text-slate-600">
        <div className="text-center space-y-2">
          <div className="text-4xl">⚔</div>
          <p className="text-sm">Initialising battlefield...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full overflow-auto items-center">
      {/* Toolbar */}
      <div className="flex items-center gap-2 mb-2 flex-shrink-0 self-start">
        <ToggleBtn active={showHeatmap}    onClick={toggleHeatmap}    label="Heatmap" icon={<Layers size={11}/>} />
        <ToggleBtn active={showFormations} onClick={toggleFormations} label="Formations" icon={<Map size={11}/>} />
        <ToggleBtn active={showMinimap}    onClick={toggleMinimap}    label="Minimap" icon={<Eye size={11}/>} />
        <span className="text-xs text-slate-600 ml-2 font-mono">{gs}×{gs} grid</span>
      </div>

      {/* Main battlefield wrapper */}
      <div
        className="relative scan-container flex-shrink-0"
        style={{ width: W, height: H }}
        onClick={e => { if(e.target === e.currentTarget) clearSelection(); }}
      >
        {/* ── Base grid cells ── */}
        <div
          className="absolute inset-0"
          style={{ display:'grid', gridTemplateColumns:`repeat(${gs}, ${CELL}px)`, gap: 0 }}
        >
          {grid.map((row, r) =>
            row.map((cell, c) => (
              <GridCell key={`${r}_${c}`} cell={cell} />
            ))
          )}
        </div>

        {/* ── Objective rings ── */}
        {env.objectives?.map(obj => (
          <ObjectiveMarker key={obj.id} obj={obj} cellSize={CELL} />
        ))}

        {/* ── Heatmap canvas ── */}
        <canvas
          ref={heatmapRef}
          width={W} height={H}
          className="absolute inset-0 pointer-events-none"
          style={{ opacity: showHeatmap ? 1 : 0, transition:'opacity 0.3s', mixBlendMode:'screen' }}
        />

        {/* ── Formation SVG lines ── */}
        {showFormations && (
          <svg className="absolute inset-0 pointer-events-none" width={W} height={H}>
            {formationLines.map((l, i) => (
              <line key={i} x1={l.x1} y1={l.y1} x2={l.x2} y2={l.y2}
                stroke={l.color} strokeWidth={1.5} className="formation-line" />
            ))}
          </svg>
        )}

        {/* ── Agent tokens ── */}
        {agents.map(agent => (
          <AgentToken
            key={agent.id}
            agent={agent}
            cellSize={CELL}
            selected={selectedId === agent.id}
            hovered={hoveredId === agent.id}
            onClick={() => selectedId === agent.id ? clearSelection() : selectAgent(agent.id)}
            onMouseEnter={() => setHoveredId(agent.id)}
            onMouseLeave={() => setHoveredId(null)}
          />
        ))}

        {/* ── Hover tooltip ── */}
        <AnimatePresence>
          {hoveredAgent && (
            <AgentTooltip agent={hoveredAgent} cellSize={CELL} />
          )}
        </AnimatePresence>

        {/* ── Minimap inset ── */}
        {showMinimap && (
          <div className="absolute bottom-2 left-2 glass rounded-lg overflow-hidden border border-cyan-500/20" style={{zIndex:20}}>
            <div className="text-[8px] text-cyan-500 px-1 py-0.5 font-mono uppercase tracking-widest">OVERVIEW</div>
            <canvas ref={minimapRef} width={100} height={100} />
          </div>
        )}
      </div>
    </div>
  );
}

// ── Grid Cell ────────────────────────────────────────────────────────────────
const GridCell = React.memo(function GridCell({ cell }) {
  const danger = cell.danger ?? 0;
  let bg = '#0c1520';
  if (cell.type === OBSTACLE)  bg = '#0c1422';
  else if (danger > 0.6) bg = `rgba(220,38,38,${danger*0.35})`;
  else if (danger > 0.25) bg = `rgba(251,146,60,${danger*0.25})`;

  return (
    <div
      className={`${cell.type===OBSTACLE ? 'cell-obstacle' : ''} ${danger>0.4 ? 'cell-danger' : ''}`}
      style={{
        width: CELL, height: CELL,
        background: bg,
        borderRight: '1px solid rgba(30,42,60,0.5)',
        borderBottom: '1px solid rgba(30,42,60,0.5)',
      }}
    />
  );
});

// ── Objective Marker ─────────────────────────────────────────────────────────
function ObjectiveMarker({ obj, cellSize }) {
  const x = obj.col * cellSize;
  const y = obj.row * cellSize;
  const prog = obj.capture_progress ?? 0;
  const radius = cellSize * 0.4;
  const circumference = 2 * Math.PI * radius;
  const dash = circumference * prog;

  const captureColor = obj.captured_by === 'blue' ? '#3b82f6'
                     : obj.captured_by === 'red'  ? '#ef4444' : '#f59e0b';

  return (
    <div className="absolute pointer-events-none" style={{ left: x, top: y, width: cellSize, height: cellSize, zIndex: 5 }}>
      <svg width={cellSize} height={cellSize}>
        {/* Background ring */}
        <circle cx={cellSize/2} cy={cellSize/2} r={radius}
          fill="none" stroke={captureColor+'22'} strokeWidth={2} />
        {/* Progress ring */}
        {prog > 0 && (
          <circle cx={cellSize/2} cy={cellSize/2} r={radius}
            fill="none" stroke={captureColor} strokeWidth={2}
            strokeDasharray={`${dash} ${circumference}`}
            strokeLinecap="round"
            transform={`rotate(-90 ${cellSize/2} ${cellSize/2})`}
            style={{ filter: `drop-shadow(0 0 3px ${captureColor})` }}
          />
        )}
        {/* Star icon */}
        <text x={cellSize/2} y={cellSize/2 + 5} textAnchor="middle"
          fontSize={cellSize*0.38} className="objective-star"
          fill={captureColor} style={{ filter: `drop-shadow(0 0 4px ${captureColor})` }}>
          ★
        </text>
      </svg>
    </div>
  );
}

// ── Agent Token ───────────────────────────────────────────────────────────────
function AgentToken({ agent, cellSize, selected, onClick, onMouseEnter, onMouseLeave }) {
  const isBlue = agent.team === 'blue';
  const hp     = agent.health / agent.max_health;
  const icon   = ROLE_ICON[agent.role] ?? '●';

  const baseColor = isBlue ? '#1d4ed8' : '#991b1b';
  const glowColor = isBlue ? '#3b82f6' : '#ef4444';
  const ringColor = isBlue ? '#60a5fa' : '#f87171';
  const tokenSize = agent.is_leader ? cellSize * 0.88 : cellSize * 0.78;

  return (
    <motion.div
      className="absolute cursor-pointer"
      style={{ width: cellSize, height: cellSize, zIndex: 10 }}
      animate={{ x: agent.col * cellSize, y: agent.row * cellSize }}
      transition={{ type: 'spring', stiffness: 320, damping: 28, mass: 0.8 }}
      onClick={onClick}
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
    >
      {!agent.alive ? (
        // Dead agent — ghost
        <div className="flex items-center justify-center w-full h-full opacity-20">
          <span className="text-base">💀</span>
        </div>
      ) : (
        <div className="relative flex flex-col items-center justify-center w-full h-full">
          {/* Selection ring */}
          {selected && (
            <motion.div
              className="absolute inset-0 rounded-full border-2"
              style={{ borderColor: glowColor }}
              animate={{ scale: [1, 1.3, 1], opacity: [1, 0.4, 1] }}
              transition={{ repeat: Infinity, duration: 1.2 }}
            />
          )}

          {/* Agent circle */}
          <div
            className={`flex items-center justify-center rounded-full relative
              ${agent.is_leader ? 'agent-leader' : isBlue ? 'agent-blue' : 'agent-red'}`}
            style={{
              width:      tokenSize,
              height:     tokenSize,
              background: `radial-gradient(circle at 35% 35%, ${isBlue?'#2563eb':'#dc2626'}, ${baseColor})`,
              border:     `2px solid ${selected ? glowColor : ringColor+'88'}`,
              fontSize:   tokenSize * 0.42,
            }}
          >
            {icon}
          </div>

          {/* Leader crown indicator */}
          {agent.is_leader && (
            <div className="absolute -top-2 left-1/2 -translate-x-1/2 text-yellow-400"
              style={{ fontSize: 9, filter: 'drop-shadow(0 0 4px #f59e0b)' }}>
              ▲
            </div>
          )}

          {/* HP bar */}
          <div
            className="absolute bottom-0 left-0.5 right-0.5 rounded-full overflow-hidden"
            style={{ height: 3, background: '#0f172a' }}
          >
            <motion.div
              className="h-full rounded-full"
              animate={{ width: `${hp * 100}%` }}
              transition={{ duration: 0.3 }}
              style={{
                background: hp > 0.55 ? '#22c55e' : hp > 0.28 ? '#f59e0b' : '#ef4444',
                boxShadow:  hp > 0.55 ? '0 0 4px #22c55e' : hp > 0.28 ? '0 0 4px #f59e0b' : '0 0 4px #ef4444',
              }}
            />
          </div>
        </div>
      )}
    </motion.div>
  );
}

// ── Tooltip ───────────────────────────────────────────────────────────────────
function AgentTooltip({ agent, cellSize }) {
  const hp = agent.health / agent.max_health;
  const x  = agent.col * cellSize;
  const y  = agent.row * cellSize;
  const above = agent.row > 6;

  return (
    <motion.div
      key={agent.id}
      initial={{ opacity:0, scale:0.9, y: above ? 6 : -6 }}
      animate={{ opacity:1, scale:1,   y: 0 }}
      exit={{    opacity:0, scale:0.9              }}
      className="absolute glass-bright rounded-xl p-3 min-w-[160px] pointer-events-none"
      style={{
        left:      Math.min(x, W - 180),
        top:       above ? y - 140 : y + cellSize + 4,
        zIndex:    50,
        border:    `1px solid ${agent.team==='blue' ? '#3b82f644' : '#ef444444'}`,
        boxShadow: `0 0 16px ${agent.team==='blue' ? '#3b82f622' : '#ef444422'}`,
      }}
    >
      <div className="flex items-center gap-2 mb-2">
        <span className="text-xl">{ROLE_ICON[agent.role]}</span>
        <div>
          <div className="text-xs font-bold font-mono">
            #{agent.id} — <span className="capitalize">{agent.role}</span>
          </div>
          <div className={`text-[10px] font-mono uppercase ${agent.team==='blue'?'text-blue-400':'text-red-400'}`}>
            {agent.team} team
          </div>
        </div>
        {agent.is_leader && <span className="ml-auto text-yellow-400 text-xs font-bold">LEAD</span>}
      </div>

      <div className="space-y-1">
        <TooltipRow label="HP" value={`${agent.health}/${agent.max_health}`}>
          <div className="stat-bar flex-1 mx-2" style={{height:4}}>
            <div className="stat-bar-fill" style={{
              width: `${hp*100}%`,
              background: hp>0.55?'#22c55e':hp>0.28?'#f59e0b':'#ef4444'
            }}/>
          </div>
        </TooltipRow>
        <TooltipRow label="Ammo"   value={agent.ammo} />
        <TooltipRow label="Kills"  value={agent.kills} />
        <TooltipRow label="Reward" value={(agent.total_reward ?? 0).toFixed(1)} color="text-cyan-400" />
        {agent.xai?.action_name && (
          <div className="mt-1 pt-1 border-t border-slate-700/50 text-[10px] text-cyan-300 font-mono">
            → {agent.xai.action_name}
            <span className="ml-1 text-slate-500">({(agent.xai.confidence*100).toFixed(0)}%)</span>
          </div>
        )}
      </div>
    </motion.div>
  );
}

function TooltipRow({ label, value, color, children }) {
  return (
    <div className="flex items-center text-[10px] gap-1">
      <span className="text-slate-500 w-10 flex-shrink-0">{label}</span>
      {children}
      {value !== undefined && (
        <span className={`font-mono font-medium ml-auto ${color ?? 'text-slate-300'}`}>{value}</span>
      )}
    </div>
  );
}

function ToggleBtn({ active, onClick, label, icon }) {
  return (
    <button
      onClick={onClick}
      className={`flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-mono uppercase border transition-all ${
        active
          ? 'bg-cyan-500/15 border-cyan-500/40 text-cyan-400'
          : 'bg-slate-800/50 border-slate-700/40 text-slate-500 hover:text-slate-300'
      }`}
    >
      {icon} {label}
    </button>
  );
}

// expose W for tooltip clamp
let W = 20 * CELL;
