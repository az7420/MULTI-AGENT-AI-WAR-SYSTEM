/**
 * TopBar.jsx — Command Header / HUD
 *
 * Displays: logo, episode/step, mode badge, team status bars,
 * connection indicator, and mission result banner.
 */

import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Wifi, WifiOff, Radio, Zap } from 'lucide-react';
import useSimStore from '../store/useSimStore.js';

export default function TopBar() {
  const simState = useSimStore(s => s.simState);
  const wsStatus = useSimStore(s => s.wsStatus);
  const useMock  = useSimStore(s => s.useMock);

  const step     = simState?.step     ?? 0;
  const episode  = simState?.episode  ?? 0;
  const mode     = simState?.mode     ?? '—';
  const metrics  = simState?.metrics  ?? {};
  const term     = simState?.terminated;

  const blueAlive = metrics.blue_alive ?? 0;
  const redAlive  = metrics.red_alive  ?? 0;
  const blueTotal = simState?.agents?.filter(a=>a.team==='blue').length ?? 5;
  const redTotal  = simState?.agents?.filter(a=>a.team==='red').length  ?? 5;

  const bluePct = blueTotal ? (blueAlive / blueTotal) * 100 : 0;
  const redPct  = redTotal  ? (redAlive  / redTotal)  * 100 : 0;

  const connLabel = useMock ? 'MOCK' : wsStatus === 'connected' ? 'LIVE' : wsStatus.toUpperCase();
  const connColor = wsStatus === 'connected' ? '#22c55e'
                  : useMock                  ? '#f59e0b'
                  :                            '#ef4444';

  return (
    <header className="flex-shrink-0 glass-bright border-b border-cyan-500/10 px-4 py-2 flex items-center gap-4 relative">
      {/* Logo */}
      <div className="flex items-center gap-3 flex-shrink-0">
        <div className="relative w-10 h-10 flex-shrink-0">
          <div className="absolute inset-0 rounded-lg bg-gradient-to-br from-cyan-500 to-blue-700 glow-cyan flex items-center justify-center">
            <span className="text-white font-black text-lg leading-none hud-text">⚔</span>
          </div>
        </div>
        <div>
          <h1 className="text-base font-black tracking-widest text-cyan-400 text-glow-cyan leading-none hud-text">
            MAWAR
          </h1>
          <p className="text-[9px] text-slate-500 tracking-[0.22em] uppercase leading-none">
            Multi-Agent AI War Strategy
          </p>
        </div>
      </div>

      {/* Divider */}
      <div className="w-px h-8 bg-slate-700/60 flex-shrink-0" />

      {/* Episode / Step / Mode */}
      <div className="flex items-center gap-5">
        <HUDStat label="EPISODE" value={episode} />
        <HUDStat label="STEP"    value={step} />
        <div className="flex flex-col items-center">
          <span className="text-[9px] text-slate-500 tracking-widest uppercase">MODE</span>
          <span className={`text-sm font-bold font-mono uppercase leading-none ${
            mode === 'training' ? 'text-cyan-400 text-glow-cyan' : 'text-purple-400'
          }`}>{mode}</span>
        </div>
      </div>

      <div className="w-px h-8 bg-slate-700/60 flex-shrink-0" />

      {/* Team status bars */}
      <div className="flex items-center gap-4 flex-1">
        <TeamBar label="BLUE" alive={blueAlive} total={blueTotal} pct={bluePct} color="#3b82f6" accentText="text-blue-400" kills={metrics.blue_kills} reward={metrics.blue_reward} />
        <TeamBar label="RED"  alive={redAlive}  total={redTotal}  pct={redPct}  color="#ef4444" accentText="text-red-400"  kills={metrics.red_kills}  reward={metrics.red_reward}  />
      </div>

      {/* Connection badge */}
      <div className="flex-shrink-0">
        <div
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-mono font-bold border"
          style={{
            color:            connColor,
            borderColor:      connColor + '44',
            backgroundColor:  connColor + '14',
          }}
        >
          {wsStatus === 'connected' ? <Wifi size={11}/> : <Radio size={11}/>}
          {connLabel}
          {(wsStatus === 'connected' || useMock) && (
            <span className="w-1.5 h-1.5 rounded-full animate-pulse" style={{ background: connColor }}/>
          )}
        </div>
      </div>

      {/* Mission result banner */}
      <AnimatePresence>
        {term && (
          <motion.div
            key={term}
            initial={{ opacity:0, scale:0.7, y:-20 }}
            animate={{ opacity:1, scale:1,   y:0  }}
            exit={{    opacity:0, scale:0.8,  y:-10 }}
            className="absolute left-1/2 -translate-x-1/2 top-1 z-50 px-6 py-2 rounded-full font-black text-sm tracking-widest border"
            style={{
              background:  term === 'BLUE_WIN' ? 'rgba(59,130,246,0.2)'  :
                           term === 'RED_WIN'  ? 'rgba(239,68,68,0.2)'   :
                                                 'rgba(245,158,11,0.2)',
              borderColor: term === 'BLUE_WIN' ? '#3b82f6' :
                           term === 'RED_WIN'  ? '#ef4444' : '#f59e0b',
              color:       term === 'BLUE_WIN' ? '#93c5fd' :
                           term === 'RED_WIN'  ? '#fca5a5' : '#fde68a',
              boxShadow:   term === 'BLUE_WIN' ? '0 0 24px rgba(59,130,246,0.4)' :
                           term === 'RED_WIN'  ? '0 0 24px rgba(239,68,68,0.4)'  :
                                                 '0 0 24px rgba(245,158,11,0.4)',
            }}
          >
            {term === 'BLUE_WIN' ? '🏆 BLUE VICTORY'  :
             term === 'RED_WIN'  ? '💀 RED VICTORY'   :
             term === 'TIMEOUT'  ? '⏱ TIMEOUT'        :
                                   '🚩 OBJECTIVES CAPTURED'}
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}

function HUDStat({ label, value }) {
  return (
    <div className="flex flex-col items-center">
      <span className="text-[9px] text-slate-500 tracking-widest uppercase">{label}</span>
      <motion.span
        key={value}
        initial={{ opacity:0.3, y:3 }}
        animate={{ opacity:1,   y:0 }}
        className="text-sm font-bold font-mono text-white leading-none"
      >
        {value}
      </motion.span>
    </div>
  );
}

function TeamBar({ label, alive, total, pct, color, accentText, kills, reward }) {
  return (
    <div className="flex items-center gap-2 flex-1 min-w-0">
      <span className={`text-xs font-bold font-mono flex-shrink-0 ${accentText}`}>{label}</span>
      <div className="flex-1 h-2 bg-slate-800/80 rounded-full overflow-hidden">
        <motion.div
          className="h-full rounded-full"
          style={{ background: color }}
          animate={{ width: `${pct}%` }}
          transition={{ duration: 0.4 }}
        />
      </div>
      <span className="text-xs font-mono text-slate-400 flex-shrink-0">{alive}/{total}</span>
      <span className="text-[10px] text-slate-600 flex-shrink-0">×{kills ?? 0}</span>
      <span className={`text-[10px] font-mono flex-shrink-0 ${accentText}`}>
        {(reward ?? 0) > 0 ? '+' : ''}{(reward ?? 0).toFixed(0)}
      </span>
    </div>
  );
}
