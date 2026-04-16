/**
 * ReplayTimeline.jsx — Simulation Replay System
 *
 * Features:
 *  • Record history automatically during simulation
 *  • Play/Pause replay
 *  • Timeline scrubber showing step
 *  • Key event markers (kills, objective captures)
 */

import React from 'react';
import { motion } from 'framer-motion';
import { Play, Pause, SkipBack, SkipForward, Clock } from 'lucide-react';
import useSimStore from '../store/useSimStore.js';

export default function ReplayTimeline() {
  const replayHistory  = useSimStore(s => s.replayHistory);
  const replayFrame    = useSimStore(s => s.replayFrame);
  const isReplaying    = useSimStore(s => s.isReplaying);
  const startReplay    = useSimStore(s => s.startReplay);
  const stopReplay     = useSimStore(s => s.stopReplay);
  const scrubReplay    = useSimStore(s => s.scrubReplay);

  const total   = Math.max(replayHistory.length - 1, 1);
  const current = replayHistory[replayFrame];
  const pct     = (replayFrame / total) * 100;

  // Find kill events for markers
  const killMarkers = replayHistory
    .map((s, i) => ({ i, kills: (s.metrics?.blue_kills??0) + (s.metrics?.red_kills??0) }))
    .filter((s, i, arr) => i > 0 && s.kills > arr[i-1].kills)
    .slice(0, 20);

  const objMarkers = replayHistory
    .map((s, i) => ({ i, cap: s.metrics?.objectives_captured??0 }))
    .filter((s, i, arr) => i > 0 && s.cap > arr[i-1]?.cap)
    .slice(0, 5);

  return (
    <div className="glass-bright border-t border-slate-700/30 px-4 py-2.5 flex items-center gap-4 flex-shrink-0">
      {/* Label */}
      <div className="flex items-center gap-1.5 flex-shrink-0">
        <Clock size={12} className="text-cyan-400"/>
        <span className="text-[10px] font-mono text-cyan-400 uppercase tracking-widest">
          Replay
        </span>
        {isReplaying && (
          <span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-pulse ml-1"/>
        )}
      </div>

      {/* Controls */}
      <div className="flex items-center gap-1 flex-shrink-0">
        <ReplayBtn icon={<SkipBack size={11}/>}    onClick={() => scrubReplay(0)} />
        <ReplayBtn
          icon={isReplaying ? <Pause size={11}/> : <Play size={11}/>}
          onClick={isReplaying ? stopReplay : startReplay}
          active={isReplaying}
        />
        <ReplayBtn icon={<SkipForward size={11}/>} onClick={() => scrubReplay(total)} />
      </div>

      {/* Timeline bar */}
      <div className="flex-1 relative">
        {/* Track */}
        <div
          className="relative h-2 bg-slate-800 rounded-full cursor-pointer overflow-hidden group"
          onClick={e => {
            const rect = e.currentTarget.getBoundingClientRect();
            const ratio = (e.clientX - rect.left) / rect.width;
            scrubReplay(Math.round(ratio * total));
          }}
        >
          {/* Fill */}
          <motion.div
            className="absolute left-0 top-0 h-full rounded-full bg-gradient-to-r from-cyan-600 to-cyan-400"
            style={{ width:`${pct}%` }}
          />

          {/* Kill markers */}
          {killMarkers.map(m => (
            <div
              key={m.i}
              className="absolute top-1/2 -translate-y-1/2 w-1 h-3 bg-red-500 rounded-full opacity-70"
              style={{ left:`${(m.i/total)*100}%` }}
              title="Kill event"
            />
          ))}

          {/* Objective markers */}
          {objMarkers.map(m => (
            <div
              key={m.i}
              className="absolute top-1/2 -translate-y-1/2 w-1.5 h-3 bg-yellow-400 rounded-full"
              style={{ left:`${(m.i/total)*100}%` }}
              title="Objective captured"
            />
          ))}

          {/* Playhead */}
          <div
            className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3 h-3 rounded-full bg-cyan-400 shadow-lg cursor-grab"
            style={{
              left: `${pct}%`,
              boxShadow: '0 0 8px rgba(0,212,255,0.8)',
            }}
          />
        </div>

        {/* Range input for precise scrubbing */}
        <input
          type="range"
          min={0}
          max={total}
          value={replayFrame}
          onChange={e => scrubReplay(Number(e.target.value))}
          className="absolute inset-0 w-full opacity-0 cursor-pointer"
          style={{ height: '100%' }}
        />
      </div>

      {/* Frame info */}
      <div className="text-[10px] font-mono text-slate-400 flex-shrink-0 space-x-2">
        <span className="text-white">{replayFrame}</span>
        <span>/</span>
        <span>{total}</span>
        {current?.metrics && (
          <>
            <span className="text-blue-400 ml-2">🔵 {current.metrics.blue_alive}</span>
            <span className="text-red-400">🔴 {current.metrics.red_alive}</span>
          </>
        )}
      </div>

      {/* Legend */}
      <div className="flex items-center gap-2 text-[9px] text-slate-600 flex-shrink-0">
        <span className="flex items-center gap-1"><span className="w-2 h-2 bg-red-500 rounded-sm"/> Kill</span>
        <span className="flex items-center gap-1"><span className="w-2 h-2 bg-yellow-400 rounded-sm"/> Objective</span>
      </div>
    </div>
  );
}

function ReplayBtn({ icon, onClick, active }) {
  return (
    <button
      onClick={onClick}
      className={`w-7 h-7 rounded-lg flex items-center justify-center transition-all ${
        active
          ? 'bg-cyan-500/25 text-cyan-400 border border-cyan-500/50 glow-cyan'
          : 'bg-slate-800/60 text-slate-400 border border-slate-700/50 hover:text-slate-200'
      }`}
    >
      {icon}
    </button>
  );
}
