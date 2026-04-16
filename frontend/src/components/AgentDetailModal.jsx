/**
 * AgentDetailModal.jsx — Full agent detail overlay
 * Opens when an agent is clicked on the battlefield.
 */

import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Heart, Crosshair, Shield, Radio, Zap } from 'lucide-react';
import useSimStore from '../store/useSimStore.js';

const ROLE_ICON  = { leader:'👑', scout:'🔭', soldier:'🎯', medic:'🏥' };
const ROLE_COLOR = { leader:'#f59e0b', scout:'#22c55e', soldier:'#3b82f6', medic:'#a855f7' };

export default function AgentDetailModal() {
  const selectedId     = useSimStore(s => s.selectedAgentId);
  const clearSelection = useSimStore(s => s.clearSelection);
  const agents         = useSimStore(s => s.simState?.agents) ?? [];
  const agent          = agents.find(a => a.id === selectedId);

  return (
    <AnimatePresence>
      {agent && (
        <motion.div
          initial={{ opacity:0, scale:0.92 }}
          animate={{ opacity:1, scale:1 }}
          exit={{    opacity:0, scale:0.92 }}
          className="absolute inset-0 flex items-center justify-center z-50 pointer-events-none"
        >
          <motion.div
            className="relative glass-bright rounded-2xl p-5 w-80 pointer-events-auto"
            style={{
              border:     `1px solid ${agent.team==='blue' ? '#3b82f644' : '#ef444444'}`,
              boxShadow:  `0 0 40px ${agent.team==='blue' ? '#3b82f622' : '#ef444422'}, 0 20px 60px #00000088`,
            }}
            onClick={e => e.stopPropagation()}
          >
            {/* Close */}
            <button
              onClick={clearSelection}
              className="absolute top-3 right-3 w-6 h-6 rounded-lg bg-slate-700/60 flex items-center justify-center text-slate-400 hover:text-white transition-colors"
            >
              <X size={12}/>
            </button>

            {/* Header */}
            <div className="flex items-center gap-3 mb-4">
              <div
                className="w-12 h-12 rounded-xl flex items-center justify-center text-2xl"
                style={{
                  background: `radial-gradient(circle at 35% 35%, ${ROLE_COLOR[agent.role]}33, transparent)`,
                  border: `2px solid ${ROLE_COLOR[agent.role]}55`,
                  boxShadow: `0 0 16px ${ROLE_COLOR[agent.role]}44`,
                }}
              >
                {ROLE_ICON[agent.role]}
              </div>
              <div>
                <div className="font-black text-white text-lg leading-none font-mono">
                  Agent #{agent.id}
                </div>
                <div className="flex items-center gap-2 mt-0.5">
                  <span
                    className="text-xs font-bold capitalize"
                    style={{ color: ROLE_COLOR[agent.role] }}
                  >
                    {agent.role}
                  </span>
                  <span className={`text-xs font-mono ${agent.team==='blue'?'text-blue-400':'text-red-400'}`}>
                    · {agent.team.toUpperCase()}
                  </span>
                  {agent.is_leader && <span className="text-yellow-400 text-xs">LEADER</span>}
                </div>
              </div>
              <div className="ml-auto">
                <div className={`w-3 h-3 rounded-full ${agent.alive ? 'bg-green-400 animate-pulse' : 'bg-red-500'}`}/>
              </div>
            </div>

            {/* Stat bars */}
            <div className="space-y-2.5 mb-4">
              <StatBar
                icon={<Heart size={11} className="text-red-400"/>}
                label="Health"
                value={agent.health}
                max={agent.max_health}
                pct={(agent.health/agent.max_health)*100}
                color={agent.health/agent.max_health > 0.55 ? '#22c55e' : agent.health/agent.max_health > 0.28 ? '#f59e0b' : '#ef4444'}
              />
              <StatBar
                icon={<Crosshair size={11} className="text-blue-400"/>}
                label="Ammo"
                value={agent.ammo}
                max={30}
                pct={(agent.ammo/30)*100}
                color="#3b82f6"
              />
            </div>

            {/* Stats grid */}
            <div className="grid grid-cols-3 gap-2 mb-4">
              <StatChip label="Kills"    value={agent.kills}        color="#ef4444" />
              <StatChip label="Reward"   value={(agent.total_reward??0).toFixed(1)} color="#00d4ff" />
              <StatChip label="Steps"    value={agent.steps_survived ?? 0} color="#a855f7" />
            </div>

            {/* Position */}
            <div className="text-[10px] text-slate-500 mb-3 font-mono">
              Position: ({agent.row}, {agent.col}) &nbsp;|&nbsp;
              {agent.shield ? '🛡 Shield ON' : 'Shield OFF'}
            </div>

            {/* XAI mini summary */}
            {agent.xai?.action_name && (
              <div
                className="rounded-xl p-3 space-y-2"
                style={{ background:'rgba(0,212,255,0.06)', border:'1px solid rgba(0,212,255,0.15)' }}
              >
                <div className="text-[9px] text-cyan-500 uppercase tracking-widest font-mono">Last Decision</div>
                <div className="flex items-center justify-between">
                  <span
                    className="text-sm font-bold px-2 py-0.5 rounded-lg"
                    style={{
                      color: '#00d4ff',
                      background: 'rgba(0,212,255,0.12)',
                      border: '1px solid rgba(0,212,255,0.3)',
                    }}
                  >
                    {agent.xai.action_name}
                  </span>
                  <div className="flex items-center gap-1">
                    <div
                      className="w-2 h-2 rounded-full"
                      style={{ background: agent.xai.conf_color }}
                    />
                    <span className="text-[10px] font-mono" style={{ color: agent.xai.conf_color }}>
                      {agent.xai.conf_label} ({Math.round((agent.xai.confidence??0)*100)}%)
                    </span>
                  </div>
                </div>
                <p className="text-[10px] text-slate-400 leading-relaxed">{agent.xai.narrative}</p>
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function StatBar({ icon, label, value, max, pct, color }) {
  return (
    <div>
      <div className="flex items-center gap-1.5 mb-1">
        {icon}
        <span className="text-[10px] text-slate-400">{label}</span>
        <span className="ml-auto text-[10px] font-mono text-slate-300">{value}/{max}</span>
      </div>
      <div className="stat-bar">
        <motion.div
          className="stat-bar-fill"
          animate={{ width: `${pct}%` }}
          style={{ background: color, boxShadow: `0 0 6px ${color}88` }}
        />
      </div>
    </div>
  );
}

function StatChip({ label, value, color }) {
  return (
    <div className="rounded-lg bg-slate-800/40 p-2 text-center border border-slate-700/30">
      <div className="text-[9px] text-slate-500 uppercase tracking-wider">{label}</div>
      <div className="font-black font-mono text-sm mt-0.5" style={{ color }}>{value}</div>
    </div>
  );
}
