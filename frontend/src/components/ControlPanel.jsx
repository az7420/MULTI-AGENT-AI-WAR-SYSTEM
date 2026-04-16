/**
 * ControlPanel.jsx — Full simulation control with sliders, dropdowns, toggles
 */

import React from 'react';
import { motion } from 'framer-motion';
import {
  Play, Square, Pause, RotateCcw, Save, FolderOpen,
  Zap, Settings, ChevronDown, Layers, Users
} from 'lucide-react';
import useSimStore from '../store/useSimStore.js';

const FORMATIONS = ['wedge','line','circle','spread'];
const SCENARIOS   = ['Default','Desert Storm','Urban Combat','Arctic Warfare','Jungle Ops'];

export default function ControlPanel() {
  const isRunning    = useSimStore(s => s.isRunning);
  const isPaused     = useSimStore(s => s.isPaused);
  const speed        = useSimStore(s => s.speed);
  const config       = useSimStore(s => s.config);
  const start        = useSimStore(s => s.start);
  const stop         = useSimStore(s => s.stop);
  const pause        = useSimStore(s => s.pause);
  const reset        = useSimStore(s => s.reset);
  const setSpeed     = useSimStore(s => s.setSpeed);
  const setConfig    = useSimStore(s => s.setConfig);
  const setFormation = useSimStore(s => s.setFormation);
  const saveModels   = useSimStore(s => s.saveModels);
  const loadModels   = useSimStore(s => s.loadModels);
  const useMock      = useSimStore(s => s.useMock);

  return (
    <div className="glass rounded-xl flex flex-col overflow-hidden panel-enter">
      {/* Header */}
      <div className="flex items-center gap-2 px-3 py-2.5 border-b border-slate-700/40 flex-shrink-0">
        <Settings size={14} className="text-cyan-400"/>
        <span className="text-xs font-bold text-cyan-400 tracking-widest uppercase">Command</span>
        {useMock && (
          <span className="ml-auto text-[9px] px-1.5 py-0.5 rounded font-mono bg-yellow-500/15 text-yellow-400 border border-yellow-500/30">
            MOCK
          </span>
        )}
      </div>

      <div className="p-3 space-y-4 overflow-y-auto flex-1">
        {/* Status indicator */}
        <div className="flex items-center gap-2">
          <div className={`w-2 h-2 rounded-full flex-shrink-0 ${
            isRunning && !isPaused ? 'bg-green-400 animate-pulse'
            : isPaused             ? 'bg-yellow-400 animate-pulse'
            :                        'bg-slate-600'
          }`}/>
          <span className="text-[11px] font-mono uppercase tracking-widest text-slate-300">
            {isRunning && !isPaused ? 'Simulating' : isPaused ? 'Paused' : 'Standby'}
          </span>
          <span className={`ml-auto text-[9px] px-2 py-0.5 rounded-full font-mono uppercase border ${
            config.trainingMode
              ? 'bg-cyan-500/15 text-cyan-400 border-cyan-500/40'
              : 'bg-purple-500/15 text-purple-400 border-purple-500/40'
          }`}>
            {config.trainingMode ? 'Train' : 'Test'}
          </span>
        </div>

        {/* Main buttons */}
        <div className="grid grid-cols-2 gap-2">
          <CtrlBtn
            icon={<Play size={13}/>}  label={isRunning && !isPaused ? 'Running' : 'Start'}
            cls="btn-neon-green" disabled={isRunning && !isPaused} onClick={start}
          />
          <CtrlBtn
            icon={<Pause size={13}/>} label={isPaused ? 'Resume' : 'Pause'}
            cls="btn-neon-yellow" disabled={!isRunning} onClick={pause}
          />
          <CtrlBtn
            icon={<Square size={13}/>} label="Stop"
            cls="btn-neon-red" disabled={!isRunning} onClick={stop}
          />
          <CtrlBtn
            icon={<RotateCcw size={13}/>} label="Reset"
            cls="btn-neon-cyan" onClick={() => reset()}
          />
        </div>

        {/* Speed slider */}
        <div>
          <div className="flex justify-between text-[10px] text-slate-400 mb-1.5">
            <span className="flex items-center gap-1"><Zap size={9}/> Speed</span>
            <span className="font-mono text-cyan-400">{speed} fps</span>
          </div>
          <input
            type="range" min={1} max={20} value={speed}
            onChange={e => setSpeed(Number(e.target.value))}
            className="w-full"
          />
        </div>

        {/* Formation picker */}
        <div>
          <div className="text-[10px] text-slate-400 mb-1.5 flex items-center gap-1">
            <Layers size={9}/> Formation (Blue)
          </div>
          <div className="grid grid-cols-2 gap-1">
            {FORMATIONS.map(f => (
              <button
                key={f}
                onClick={() => setFormation(f)}
                className={`text-[10px] py-1.5 rounded-lg font-mono capitalize border transition-all ${
                  config.formation === f
                    ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/50 glow-cyan'
                    : 'bg-slate-800/40 text-slate-500 border-slate-700/40 hover:text-slate-300 hover:border-slate-600'
                }`}
              >
                {f}
              </button>
            ))}
          </div>
        </div>

        {/* Scenario */}
        <div>
          <div className="text-[10px] text-slate-400 mb-1.5">Scenario</div>
          <div className="relative">
            <select
              value={config.scenario || 'default'}
              onChange={e => setConfig({ scenario: e.target.value })}
              className="w-full bg-slate-800/60 border border-slate-700/60 text-slate-300 text-[11px] rounded-lg px-2 py-1.5 font-mono appearance-none cursor-pointer"
            >
              {SCENARIOS.map(s => (
                <option key={s} value={s.toLowerCase().replace(/ /g,'_')}>{s}</option>
              ))}
            </select>
            <ChevronDown size={11} className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-500 pointer-events-none"/>
          </div>
        </div>

        {/* Agent sliders */}
        <div className="space-y-2">
          <div className="text-[10px] text-slate-400 flex items-center gap-1"><Users size={9}/> Agents</div>
          {[
            { key:'numBlueAgents', label:'Blue', color:'text-blue-400', min:2, max:8 },
            { key:'numRedAgents',  label:'Red',  color:'text-red-400',  min:2, max:8 },
          ].map(({ key, label, color, min, max }) => (
            <div key={key} className="flex items-center gap-2">
              <span className={`text-[10px] W-8 flex-shrink-0 ${color} font-mono`}>{label}</span>
              <input
                type="range" min={min} max={max} value={config[key] ?? 5}
                onChange={e => setConfig({ [key]: Number(e.target.value) })}
                className="flex-1"
              />
              <span className="text-[10px] font-mono text-white w-4 text-right flex-shrink-0">
                {config[key] ?? 5}
              </span>
            </div>
          ))}
        </div>

        {/* Config sliders */}
        <div className="space-y-2">
          {[
            { key:'gridSize',     label:'Grid',      min:12, max:25, suffix:'' },
            { key:'numObstacles', label:'Obstacles',  min:10, max:70, suffix:'' },
          ].map(({ key, label, min, max, suffix }) => (
            <div key={key} className="flex items-center gap-2">
              <span className="text-[10px] text-slate-400 w-16 flex-shrink-0">{label}</span>
              <input
                type="range" min={min} max={max} value={config[key] ?? 20}
                onChange={e => setConfig({ [key]: Number(e.target.value) })}
                className="flex-1"
              />
              <span className="text-[10px] font-mono text-white w-6 text-right flex-shrink-0">
                {config[key] ?? 20}{suffix}
              </span>
            </div>
          ))}
        </div>

        {/* Training mode toggle */}
        <div className="flex items-center gap-3">
          <span className="text-[10px] text-slate-400 flex-1">Training Mode</span>
          <button
            onClick={() => setConfig({ trainingMode: !config.trainingMode })}
            className={`relative w-10 h-5 rounded-full transition-colors flex-shrink-0 ${
              config.trainingMode ? 'bg-cyan-500' : 'bg-slate-700'
            }`}
          >
            <motion.div
              className="absolute top-0.5 w-4 h-4 bg-white rounded-full shadow"
              animate={{ x: config.trainingMode ? 20 : 2 }}
              transition={{ type:'spring', stiffness:500, damping:30 }}
            />
          </button>
        </div>

        {/* Apply & Save/Load */}
        <div className="space-y-2 pt-1 border-t border-slate-700/30">
          <button
            onClick={() => reset(config)}
            className="w-full py-2 rounded-lg btn-neon-cyan text-xs font-bold font-mono"
          >
            APPLY & RESTART
          </button>
          <div className="grid grid-cols-2 gap-2">
            <button onClick={saveModels}
              className="flex items-center justify-center gap-1 py-1.5 rounded-lg bg-slate-800/50 border border-slate-700/50 text-slate-400 hover:text-slate-200 text-[10px] transition-colors">
              <Save size={10}/> Save
            </button>
            <button onClick={loadModels}
              className="flex items-center justify-center gap-1 py-1.5 rounded-lg bg-slate-800/50 border border-slate-700/50 text-slate-400 hover:text-slate-200 text-[10px] transition-colors">
              <FolderOpen size={10}/> Load
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function CtrlBtn({ icon, label, cls, disabled, onClick }) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={`flex flex-col items-center justify-center gap-1 py-2.5 rounded-xl text-xs font-bold ${cls} ${
        disabled ? 'opacity-35 cursor-not-allowed' : 'cursor-pointer'
      }`}
    >
      {icon}
      <span className="text-[9px] leading-none">{label}</span>
    </button>
  );
}
