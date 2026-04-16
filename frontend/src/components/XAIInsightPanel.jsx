/**
 * XAIInsightPanel.jsx — Explainable AI Decision Visualiser
 *
 * For each agent shows:
 *  • Chosen action with animated neon badge
 *  • Confidence gauge (arc + percentage)
 *  • Q-value horizontal bar chart (Recharts + custom)
 *  • Natural-language narrative
 *  • Top-3 rejected alternatives
 *  • Epsilon / exploitation progress
 */

import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { BarChart2, ChevronDown, ChevronRight, Brain, Info } from 'lucide-react';
import {
  RadarChart, Radar, PolarGrid, PolarAngleAxis, ResponsiveContainer, Tooltip
} from 'recharts';
import useSimStore from '../store/useSimStore.js';

const ACTION_COLOR = {
  'Move Up':     '#60a5fa',
  'Move Down':   '#60a5fa',
  'Move Left':   '#60a5fa',
  'Move Right':  '#60a5fa',
  'Attack':      '#ef4444',
  'Defend':      '#22c55e',
  'Communicate': '#f59e0b',
  'Heal':        '#a855f7',
};

const ROLE_ICON = { leader:'👑', scout:'🔭', soldier:'🎯', medic:'🏥' };

export default function XAIInsightPanel() {
  const xaiData      = useSimStore(s => s.simState?.xai) ?? [];
  const selectedId   = useSimStore(s => s.selectedAgentId);
  const agents       = useSimStore(s => s.simState?.agents) ?? [];

  const [activeIdx, setActiveIdx] = useState(0);
  const [showRejected, setShowRejected] = useState(false);

  // If an agent is selected, show its XAI first
  const orderedXai = selectedId
    ? [...xaiData].sort((a,b) => (a.agent_id===selectedId ? -1 : b.agent_id===selectedId ? 1 : 0))
    : xaiData;

  const current = orderedXai[activeIdx] ?? orderedXai[0];

  // Radar data for action types
  const radarData = current?.q_breakdown
    ? current.q_breakdown.slice(0,5).map(item => ({
        action: item.name.replace('Move ',''),
        value:  Math.max(0, item.q + 1),
      }))
    : [];

  return (
    <div className="glass rounded-xl flex flex-col overflow-hidden panel-enter h-full">
      {/* Header */}
      <div className="flex items-center gap-2 px-3 py-2.5 border-b border-slate-700/40 flex-shrink-0">
        <Brain size={14} className="text-cyan-400"/>
        <span className="text-xs font-bold text-cyan-400 tracking-widest uppercase">XAI Insight</span>
        <span className="ml-auto text-[10px] text-slate-500 font-mono">{xaiData.length} agent{xaiData.length!==1?'s':''}</span>
      </div>

      {/* Agent tabs */}
      {orderedXai.length > 1 && (
        <div className="flex border-b border-slate-700/30 overflow-x-auto flex-shrink-0">
          {orderedXai.map((xai, i) => (
            <button
              key={xai.agent_id}
              onClick={() => { setActiveIdx(i); setShowRejected(false); }}
              className={`flex-shrink-0 px-3 py-1.5 text-[10px] font-mono transition-colors border-b-2 ${
                activeIdx === i
                  ? 'border-cyan-500 text-cyan-300 bg-cyan-500/10'
                  : 'border-transparent text-slate-500 hover:text-slate-300'
              }`}
            >
              {ROLE_ICON[xai.role]} #{xai.agent_id}
            </button>
          ))}
        </div>
      )}

      {/* Content */}
      <div className="flex-1 overflow-y-auto p-3 space-y-3">
        {!current ? (
          <div className="flex flex-col items-center justify-center h-24 text-slate-600 text-xs gap-2">
            <Brain size={22} className="text-slate-700"/>
            Start simulation to see XAI data
          </div>
        ) : (
          <AnimatePresence mode="wait">
            <motion.div
              key={`${current.agent_id}_${current.action_name}`}
              initial={{ opacity:0, y:6 }}
              animate={{ opacity:1, y:0 }}
              exit={{    opacity:0, y:-4 }}
              className="space-y-3"
            >
              {/* Chosen action + confidence */}
              <div className="flex items-center gap-3">
                <div
                  className="px-3 py-1.5 rounded-lg text-sm font-black flex-shrink-0"
                  style={{
                    background: (ACTION_COLOR[current.action_name] ?? '#00d4ff') + '22',
                    color:       ACTION_COLOR[current.action_name] ?? '#00d4ff',
                    border:     `1px solid ${(ACTION_COLOR[current.action_name] ?? '#00d4ff')}44`,
                    boxShadow:  `0 0 10px ${(ACTION_COLOR[current.action_name] ?? '#00d4ff')}33`,
                  }}
                >
                  {current.action_name}
                </div>

                {/* Confidence arc gauge */}
                <div className="flex-1">
                  <ConfidenceGauge value={current.confidence ?? 0} label={current.conf_label} color={current.conf_color} />
                </div>
              </div>

              {/* Q-value bars */}
              <div>
                <div className="text-[9px] text-slate-500 uppercase tracking-widest mb-2 flex items-center gap-1">
                  <BarChart2 size={10}/> Q-Values
                </div>
                <div className="space-y-1.5">
                  {(current.q_breakdown ?? []).slice(0,8).map(item => {
                    const maxAbsQ = Math.max(...(current.q_breakdown??[]).map(b=>Math.abs(b.q)), 0.01);
                    const norm   = (item.q + maxAbsQ) / (2*maxAbsQ);
                    const barW   = `${Math.max(4, norm*100)}%`;
                    const col    = item.chosen ? '#00d4ff' : item.q < 0 ? '#475569' : (ACTION_COLOR[item.name] ?? '#60a5fa');
                    return (
                      <div key={item.action} className="flex items-center gap-2">
                        <span className="text-[10px] font-mono text-slate-400 w-[72px] truncate flex-shrink-0">
                          {item.name}
                        </span>
                        <div className="flex-1 h-3.5 bg-slate-800/60 rounded-sm overflow-hidden relative">
                          <motion.div
                            className="absolute left-0 top-0 h-full rounded-sm q-fill"
                            animate={{ width: barW }}
                            style={{
                              background: item.chosen
                                ? `linear-gradient(90deg, ${col}77, ${col})`
                                : col + '88',
                              boxShadow: item.chosen ? `0 0 6px ${col}88` : 'none',
                            }}
                          />
                        </div>
                        <span className={`text-[10px] font-mono w-12 text-right flex-shrink-0 ${
                          item.chosen ? 'text-cyan-300 font-bold' : 'text-slate-500'
                        }`}>
                          {item.q >= 0 ? '+' : ''}{item.q.toFixed(3)}
                        </span>
                        {item.chosen && <span className="text-cyan-500 text-[9px]">✓</span>}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Narrative */}
              <div className="bg-slate-800/30 rounded-lg p-2.5 border border-slate-700/30">
                <div className="flex gap-2">
                  <Info size={12} className="text-cyan-500 mt-0.5 flex-shrink-0"/>
                  <p className="text-[11px] text-slate-300 leading-relaxed">{current.narrative}</p>
                </div>
              </div>

              {/* Rejected alternatives */}
              {(current.top_rejected ?? []).length > 0 && (
                <div>
                  <button
                    onClick={() => setShowRejected(!showRejected)}
                    className="flex items-center gap-1 text-[10px] text-slate-500 hover:text-slate-300 transition-colors w-full mb-1"
                  >
                    {showRejected ? <ChevronDown size={10}/> : <ChevronRight size={10}/>}
                    Rejected alternatives ({current.top_rejected.length})
                  </button>
                  <AnimatePresence>
                    {showRejected && (
                      <motion.div
                        initial={{height:0,opacity:0}} animate={{height:'auto',opacity:1}} exit={{height:0,opacity:0}}
                        className="space-y-1 overflow-hidden"
                      >
                        {current.top_rejected.map((r,i) => (
                          <div key={i} className="flex items-center gap-2 text-[10px] bg-slate-800/20 rounded px-2 py-1">
                            <span className="text-slate-400 w-20 truncate">{r.name}</span>
                            <span className="font-mono text-slate-500">Q={r.q.toFixed(3)}</span>
                            <span className="font-mono text-red-400">-{r.margin.toFixed(3)}</span>
                            <span className="text-slate-600 flex-1 truncate">{r.note}</span>
                          </div>
                        ))}
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              )}

              {/* Epsilon exploration bar */}
              <div className="flex items-center gap-2 text-[10px] text-slate-500 border-t border-slate-700/30 pt-2">
                <span className="font-mono flex-shrink-0">ε={current.epsilon?.toFixed(4)}</span>
                <div className="h-1.5 flex-1 bg-slate-800 rounded-full overflow-hidden">
                  <motion.div
                    className="h-full rounded-full bg-gradient-to-r from-cyan-600 to-purple-500"
                    animate={{ width: `${(1-(current.epsilon??1))*100}%` }}
                    transition={{ duration:0.4 }}
                  />
                </div>
                <span className="flex-shrink-0">Exploit</span>
              </div>
            </motion.div>
          </AnimatePresence>
        )}
      </div>
    </div>
  );
}

// ── Confidence Gauge ─────────────────────────────────────────────────────────
function ConfidenceGauge({ value, label, color }) {
  const pct   = Math.round(value * 100);
  const angle = value * 180;  // half circle 0–180°
  const r     = 28;
  const cx    = 40, cy = 36;

  // Arc endpoints
  const startAngle = Math.PI;
  const endAngle   = Math.PI + (Math.PI * value);
  const x1 = cx + r * Math.cos(startAngle);
  const y1 = cy + r * Math.sin(startAngle);
  const x2 = cx + r * Math.cos(endAngle);
  const y2 = cy + r * Math.sin(endAngle);
  const large = value > 0.5 ? 1 : 0;

  return (
    <div className="flex items-center gap-3">
      <svg width={80} height={44} className="flex-shrink-0">
        {/* Track */}
        <path d={`M ${cx-r} ${cy} A ${r} ${r} 0 0 1 ${cx+r} ${cy}`}
          fill="none" stroke="#1e293b" strokeWidth={5} strokeLinecap="round"/>
        {/* Fill */}
        {value > 0 && (
          <motion.path
            d={`M ${x1} ${y1} A ${r} ${r} 0 ${large} 1 ${x2} ${y2}`}
            fill="none" stroke={color} strokeWidth={5} strokeLinecap="round"
            initial={{ pathLength: 0 }} animate={{ pathLength: 1 }}
            style={{ filter: `drop-shadow(0 0 4px ${color})` }}
          />
        )}
        <text x={cx} y={cy-2} textAnchor="middle"
          fontSize={12} fontWeight="bold" fill={color} fontFamily="monospace">
          {pct}%
        </text>
      </svg>
      <div className="flex flex-col">
        <span style={{color}} className="text-xs font-bold font-mono">{label}</span>
        <span className="text-[9px] text-slate-500">confidence</span>
      </div>
    </div>
  );
}
