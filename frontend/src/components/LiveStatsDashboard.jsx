/**
 * LiveStatsDashboard.jsx — Animated metrics, charts, agent list
 *
 * Tabs:
 *  • Stats    — KPIs + live charts (reward, loss, epsilon)
 *  • Agents   — Team roster with role icons + HP bars
 *  • Swarm    — Leader + formation info
 *  • 🗄 DB    — MongoDB episode history (for faculty demo)
 */

import React, { useRef, useEffect, useState, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  LineChart, Line, BarChart, Bar, XAxis, YAxis,
  Tooltip, ResponsiveContainer, CartesianGrid
} from 'recharts';
import { TrendingUp, Users, Layers, Target, Cpu, Sword, Database, RefreshCw } from 'lucide-react';
import useSimStore from '../store/useSimStore.js';

const ROLE_ICON  = { leader:'👑', scout:'🔭', soldier:'🎯', medic:'🏥' };
const MAX_HIST   = 60;
const CHART_STYLE = {
  background:'#070b14', border:'1px solid #1e3a5f', borderRadius:8, fontSize:10, color:'#94a3b8'
};

export default function LiveStatsDashboard() {
  const activeTab  = useSimStore(s => s.activeTab);
  const setTab     = useSimStore(s => s.setActiveTab);
  const simState   = useSimStore(s => s.simState);

  const histRef    = useRef([]);
  const [history, setHistory] = useState([]);

  useEffect(() => {
    if (!simState?.metrics) return;
    const m = simState.metrics, d = simState.blue_dqn ?? {};
    histRef.current = [
      ...histRef.current.slice(-MAX_HIST+1),
      {
        step:       simState.step,
        blue:       m.blue_reward,
        red:        m.red_reward,
        loss:       d.avg_loss_50 ?? 0,
        epsilon:    d.epsilon ?? 1,
        blueAlive:  m.blue_alive,
        redAlive:   m.red_alive,
      }
    ];
    setHistory([...histRef.current]);
  }, [simState?.step]);

  const metrics = simState?.metrics  ?? {};
  const blueDqn = simState?.blue_dqn ?? {};
  const agents  = simState?.agents   ?? [];

  const TABS = [
    { id:'stats',  label:'Stats',  icon:<TrendingUp size={11}/> },
    { id:'agents', label:'Agents', icon:<Users size={11}/> },
    { id:'swarm',  label:'Swarm',  icon:<Layers size={11}/> },
    { id:'db',     label:'DB',     icon:<Database size={11}/> },
  ];

  return (
    <div className="glass rounded-xl flex flex-col overflow-hidden panel-enter h-full">
      {/* Tab bar */}
      <div className="flex border-b border-slate-700/40 flex-shrink-0">
        {TABS.map(t => (
          <button key={t.id} onClick={() => setTab(t.id)}
            className={`flex-1 flex items-center justify-center gap-1 py-2 text-[10px] font-mono uppercase tracking-wider border-b-2 transition-colors ${
              activeTab === t.id
                ? t.id === 'db'
                  ? 'border-green-500 text-green-400 bg-green-500/8'
                  : 'border-cyan-500 text-cyan-400 bg-cyan-500/8'
                : 'border-transparent text-slate-500 hover:text-slate-300'
            }`}>
            {t.icon} {t.label}
          </button>
        ))}
      </div>

      <div className="flex-1 overflow-y-auto">
        <AnimatePresence mode="wait">
          {activeTab === 'stats' && (
            <motion.div key="stats" initial={{opacity:0,x:10}} animate={{opacity:1,x:0}} exit={{opacity:0,x:-10}}
              className="p-3 space-y-3">
              {/* KPI Grid */}
              <div className="grid grid-cols-2 gap-2">
                <KPI icon={<Target size={12}/>} label="Objectives"
                  value={`${metrics.objectives_captured??0}/${simState?.env?.objectives?.length??0}`} color="#f59e0b" />
                <KPI icon={<Sword size={12}/>} label="Blue Kills" value={metrics.blue_kills??0} color="#3b82f6" />
                <KPI icon={<Cpu size={12}/>} label="ε Epsilon"
                  value={(blueDqn.epsilon??1).toFixed(3)} color="#a855f7" small />
                <KPI icon={<TrendingUp size={12}/>} label="Loss"
                  value={(blueDqn.avg_loss_50??0).toFixed(4)} color="#22c55e" small />
              </div>

              {/* Buffer fill bar */}
              <div>
                <div className="flex justify-between text-[10px] text-slate-500 mb-1">
                  <span>Replay Buffer</span>
                  <span className="font-mono text-slate-400">{blueDqn.buffer_size??0} / 20000</span>
                </div>
                <div className="stat-bar">
                  <motion.div className="stat-bar-fill bg-gradient-to-r from-purple-600 to-cyan-500"
                    animate={{ width:`${((blueDqn.buffer_size??0)/20000)*100}%` }} />
                </div>
              </div>

              <ChartCard title="Reward" icon="📈">
                <ResponsiveContainer width="100%" height={80}>
                  <LineChart data={history} margin={{top:4,right:4,left:-22,bottom:0}}>
                    <CartesianGrid strokeDasharray="2 4" stroke="#1e293b"/>
                    <XAxis dataKey="step" tick={{fontSize:8,fill:'#475569'}} />
                    <YAxis tick={{fontSize:8,fill:'#475569'}} />
                    <Tooltip contentStyle={CHART_STYLE}/>
                    <Line type="monotone" dataKey="blue" stroke="#3b82f6" dot={false} strokeWidth={2} name="Blue"/>
                    <Line type="monotone" dataKey="red"  stroke="#ef4444" dot={false} strokeWidth={2} name="Red"/>
                  </LineChart>
                </ResponsiveContainer>
              </ChartCard>

              <ChartCard title="Training Loss" icon="🧠">
                <ResponsiveContainer width="100%" height={70}>
                  <LineChart data={history} margin={{top:4,right:4,left:-22,bottom:0}}>
                    <CartesianGrid strokeDasharray="2 4" stroke="#1e293b"/>
                    <XAxis dataKey="step" tick={{fontSize:8,fill:'#475569'}} />
                    <YAxis tick={{fontSize:8,fill:'#475569'}} />
                    <Tooltip contentStyle={CHART_STYLE}/>
                    <Line type="monotone" dataKey="loss" stroke="#a855f7" dot={false} strokeWidth={2}/>
                  </LineChart>
                </ResponsiveContainer>
              </ChartCard>

              <ChartCard title="Units Alive" icon="⚔️">
                <ResponsiveContainer width="100%" height={65}>
                  <BarChart
                    data={[{name:'Blue',v:metrics.blue_alive??0},{name:'Red',v:metrics.red_alive??0}]}
                    margin={{top:4,right:4,left:-22,bottom:0}}
                  >
                    <XAxis dataKey="name" tick={{fontSize:9,fill:'#94a3b8'}}/>
                    <YAxis tick={{fontSize:8,fill:'#475569'}}/>
                    <Tooltip contentStyle={CHART_STYLE}/>
                    <Bar dataKey="v" radius={[3,3,0,0]} name="Units" fill="#3b82f6" />
                  </BarChart>
                </ResponsiveContainer>
              </ChartCard>

              <ChartCard title="ε Annealing" icon="🎯">
                <ResponsiveContainer width="100%" height={60}>
                  <LineChart data={history} margin={{top:4,right:4,left:-22,bottom:0}}>
                    <CartesianGrid strokeDasharray="2 4" stroke="#1e293b"/>
                    <XAxis dataKey="step" tick={{fontSize:8,fill:'#475569'}} />
                    <YAxis domain={[0,1]} tick={{fontSize:8,fill:'#475569'}} />
                    <Tooltip contentStyle={CHART_STYLE}/>
                    <Line type="monotone" dataKey="epsilon" stroke="#f59e0b" dot={false} strokeWidth={2}/>
                  </LineChart>
                </ResponsiveContainer>
              </ChartCard>
            </motion.div>
          )}

          {activeTab === 'agents' && (
            <motion.div key="agents" initial={{opacity:0,x:10}} animate={{opacity:1,x:0}} exit={{opacity:0,x:-10}}>
              <AgentList agents={agents} />
            </motion.div>
          )}

          {activeTab === 'swarm' && (
            <motion.div key="swarm" initial={{opacity:0,x:10}} animate={{opacity:1,x:0}} exit={{opacity:0,x:-10}}
              className="p-3 space-y-3">
              <SwarmInfo swarm={simState?.blue_swarm} agents={agents} color="blue" />
              <SwarmInfo swarm={simState?.red_swarm}  agents={agents} color="red"  />
            </motion.div>
          )}

          {activeTab === 'db' && (
            <motion.div key="db" initial={{opacity:0,x:10}} animate={{opacity:1,x:0}} exit={{opacity:0,x:-10}}>
              <DBHistoryPanel />
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}

// ── KPI Card ─────────────────────────────────────────────────────────────────
function KPI({ icon, label, value, color, small }) {
  return (
    <div className="glass rounded-lg p-2.5 space-y-1" style={{borderColor:`${color}22`}}>
      <div className="flex items-center gap-1 text-[9px] text-slate-500 uppercase tracking-wider">
        <span style={{color}}>{icon}</span> {label}
      </div>
      <motion.div
        key={String(value)}
        initial={{opacity:0,y:3}} animate={{opacity:1,y:0}}
        className={`font-bold font-mono leading-none ${small?'text-sm':'text-xl'}`}
        style={{color, filter:`drop-shadow(0 0 6px ${color}66)`}}
      >
        {value}
      </motion.div>
    </div>
  );
}

function ChartCard({ title, icon, children }) {
  return (
    <div className="glass rounded-lg p-2.5">
      <div className="text-[9px] text-slate-500 uppercase tracking-widest mb-1.5 flex items-center gap-1">
        {icon} {title}
      </div>
      {children}
    </div>
  );
}

// ── Agent List ────────────────────────────────────────────────────────────────
function AgentList({ agents }) {
  const selectAgent    = useSimStore(s => s.selectAgent);
  const clearSelection = useSimStore(s => s.clearSelection);
  const selectedId     = useSimStore(s => s.selectedAgentId);
  const blue = agents.filter(a => a.team==='blue');
  const red  = agents.filter(a => a.team==='red');

  return (
    <div>
      {[{list:blue,team:'blue'},{list:red,team:'red'}].map(({list,team}) => (
        <div key={team}>
          <div className={`px-3 py-1.5 text-[9px] font-mono uppercase tracking-widest ${
            team==='blue' ? 'text-blue-400 bg-blue-500/8' : 'text-red-400 bg-red-500/8'
          }`}>
            {team} team — {list.filter(a=>a.alive).length}/{list.length} alive
          </div>
          {list.map(agent => {
            const hp  = agent.health / agent.max_health;
            const sel = selectedId === agent.id;
            return (
              <button
                key={agent.id}
                onClick={() => sel ? clearSelection() : selectAgent(agent.id)}
                className={`w-full flex items-center gap-2 px-3 py-2 text-left transition-all border-l-2 ${
                  !agent.alive ? 'opacity-25 cursor-default border-transparent'
                  : sel
                    ? team==='blue' ? 'bg-blue-500/12 border-blue-500' : 'bg-red-500/12 border-red-500'
                    : 'hover:bg-slate-700/20 border-transparent'
                }`}
              >
                <span className="text-base flex-shrink-0">{ROLE_ICON[agent.role]}</span>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1">
                    <span className="text-[10px] font-mono text-slate-300">#{agent.id}</span>
                    <span className="text-[9px] text-slate-500 capitalize">{agent.role}</span>
                    {agent.is_leader && <span className="text-yellow-400 text-[9px]">LEAD</span>}
                    {!agent.alive  && <span className="text-red-500 text-[9px]">KIA</span>}
                  </div>
                  {agent.alive && (
                    <div className="stat-bar mt-0.5" style={{height:3}}>
                      <div className="stat-bar-fill" style={{
                        width:`${hp*100}%`,
                        background: hp>0.55?'#22c55e':hp>0.28?'#f59e0b':'#ef4444'
                      }}/>
                    </div>
                  )}
                </div>
                <div className="text-right flex-shrink-0">
                  <div className="text-[9px] font-mono text-slate-500">×{agent.kills}</div>
                  <div className={`text-[9px] font-mono ${agent.current_reward>0?'text-green-400':'text-slate-600'}`}>
                    {agent.current_reward>0?'+':''}{(agent.current_reward??0).toFixed(2)}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      ))}
    </div>
  );
}

// ── Swarm Panel ───────────────────────────────────────────────────────────────
const FORMATIONS_DIAG = {
  wedge:  ['  ●  ','  ●●  ','●●●●●'],
  line:   ['●●●●●','     ','     '],
  circle: [' ● ● ','●   ●',' ● ● '],
  spread: ['●   ●','  ●  ','●   ●'],
};

function SwarmInfo({ swarm, agents, color }) {
  if (!swarm) return null;
  const leader   = agents.find(a => a.id===swarm.leader_id && a.alive);
  const form     = swarm.formation ?? 'wedge';
  const diag     = FORMATIONS_DIAG[form] ?? FORMATIONS_DIAG.wedge;
  const followers= Object.keys(swarm.offsets || {}).length - 1;

  return (
    <div className={`rounded-xl p-3 space-y-2 ${color==='blue'?'bg-blue-500/6 border border-blue-500/15':'bg-red-500/6 border border-red-500/15'}`}>
      <div className="flex items-center justify-between">
        <span className={`text-xs font-bold ${color==='blue'?'text-blue-400':'text-red-400'}`}>
          {color.toUpperCase()} SWARM
        </span>
        <span className="text-[9px] font-mono text-slate-500 capitalize">{form}</span>
      </div>
      {leader ? (
        <div className="flex items-center gap-2">
          <span className="text-yellow-400">👑</span>
          <span className="text-xs text-slate-300">Leader #{leader.id}</span>
          <div className="stat-bar flex-1 mx-1" style={{height:3}}>
            <div className="stat-bar-fill" style={{
              width:`${(leader.health/leader.max_health)*100}%`,
              background:'#f59e0b'
            }}/>
          </div>
          <span className="text-[9px] text-slate-500">{leader.health}hp</span>
        </div>
      ) : (
        <p className="text-[10px] text-red-400">Leader eliminated — re-electing…</p>
      )}
      <div className="text-[10px] text-slate-400">{Math.max(0,followers)} follower{followers!==1?'s':''}</div>
      <div className="flex justify-center">
        <div className={`font-mono text-[10px] leading-tight bg-slate-900/40 px-3 py-1.5 rounded ${color==='blue'?'text-blue-400':'text-red-400'}`}>
          {diag.map((row,i) => <div key={i}>{row}</div>)}
        </div>
      </div>
    </div>
  );
}

// ══════════════════════════════════════════════════════════════════════════════
// 🗄️ DB History Panel — fetches from backend MongoDB
// ══════════════════════════════════════════════════════════════════════════════
function DBHistoryPanel() {
  const [episodes, setEpisodes]   = useState([]);
  const [loading, setLoading]     = useState(false);
  const [dbStatus, setDbStatus]   = useState('unknown'); // connected | disconnected | unknown
  const [lastFetch, setLastFetch] = useState(null);

  const fetchHistory = useCallback(async () => {
    setLoading(true);
    try {
      const res  = await fetch('/api/simulation/history');
      const data = await res.json();
      setEpisodes(data.history ?? []);
      setDbStatus(data.history !== undefined ? 'connected' : 'disconnected');
      setLastFetch(new Date().toLocaleTimeString());
    } catch (e) {
      setDbStatus('disconnected');
    } finally {
      setLoading(false);
    }
  }, []);

  // Auto-fetch on mount and every 15s
  useEffect(() => {
    fetchHistory();
    const t = setInterval(fetchHistory, 15000);
    return () => clearInterval(t);
  }, [fetchHistory]);

  const resultBadge = (r) => {
    if (!r) return <span className="text-slate-500 text-[9px]">—</span>;
    const map = {
      BLUE_WIN:             { label:'🔵 Blue Win',  color:'#3b82f6' },
      RED_WIN:              { label:'🔴 Red Win',   color:'#ef4444' },
      TIMEOUT:              { label:'⏱ Timeout',    color:'#f59e0b' },
      OBJECTIVES_CAPTURED:  { label:'🚩 Objectives', color:'#22c55e' },
    };
    const m = map[r] ?? { label: r, color:'#94a3b8' };
    return (
      <span className="text-[9px] font-bold font-mono px-1.5 py-0.5 rounded"
        style={{ color: m.color, background: m.color+'18', border:`1px solid ${m.color}44` }}>
        {m.label}
      </span>
    );
  };

  return (
    <div className="p-3 space-y-3">
      {/* Header row */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Database size={13} className="text-green-400" />
          <span className="text-xs font-bold text-green-400 font-mono">MongoDB</span>
          <div className={`flex items-center gap-1 text-[9px] px-2 py-0.5 rounded-full font-mono border ${
            dbStatus === 'connected'
              ? 'text-green-400 border-green-500/40 bg-green-500/10'
              : dbStatus === 'disconnected'
                ? 'text-red-400 border-red-500/40 bg-red-500/10'
                : 'text-slate-400 border-slate-600 bg-slate-800/40'
          }`}>
            <span className={`w-1.5 h-1.5 rounded-full ${
              dbStatus === 'connected' ? 'bg-green-400 animate-pulse'
              : dbStatus === 'disconnected' ? 'bg-red-500' : 'bg-slate-500'
            }`}/>
            {dbStatus === 'connected' ? 'CONNECTED' : dbStatus === 'disconnected' ? 'OFFLINE' : '...'}
          </div>
        </div>
        <button
          onClick={fetchHistory}
          disabled={loading}
          className="flex items-center gap-1 text-[10px] text-slate-400 hover:text-cyan-400 transition-colors"
        >
          <RefreshCw size={10} className={loading ? 'animate-spin' : ''} />
          {lastFetch ?? 'Refresh'}
        </button>
      </div>

      {/* DB not connected notice */}
      {dbStatus === 'disconnected' && (
        <div className="rounded-lg p-3 bg-yellow-500/8 border border-yellow-500/25 text-[10px] text-yellow-300 space-y-1">
          <div className="font-bold">⚠ MongoDB not connected</div>
          <div className="text-yellow-500">To enable data persistence:</div>
          <code className="block text-[9px] bg-slate-800/60 rounded p-1.5 mt-1 text-green-300">
            set MONGO_URI=&lt;your Atlas URI&gt;
          </code>
          <div className="text-slate-500 text-[9px]">Get free DB at cloud.mongodb.com</div>
        </div>
      )}

      {/* Episode history table */}
      {episodes.length === 0 && dbStatus === 'connected' ? (
        <div className="text-center text-slate-500 text-[11px] py-6">
          <Database size={24} className="mx-auto mb-2 text-slate-700"/>
          No episodes recorded yet.<br/>
          <span className="text-[10px]">Run the simulation to generate data.</span>
        </div>
      ) : episodes.length > 0 ? (
        <div className="space-y-2">
          <div className="text-[9px] text-slate-500 font-mono uppercase tracking-widest">
            {episodes.length} Episode{episodes.length !== 1 ? 's' : ''} recorded
          </div>

          {/* Reward trend chart across episodes */}
          {episodes.length > 1 && (
            <ChartCard title="Blue Reward / Episode" icon="📊">
              <ResponsiveContainer width="100%" height={65}>
                <LineChart
                  data={[...episodes].reverse().map((e,i) => ({
                    ep: `E${e.episode ?? i+1}`,
                    blue: e.blue_reward ?? 0,
                    red:  e.red_reward  ?? 0,
                  }))}
                  margin={{top:4,right:4,left:-22,bottom:0}}
                >
                  <CartesianGrid strokeDasharray="2 4" stroke="#1e293b"/>
                  <XAxis dataKey="ep" tick={{fontSize:8,fill:'#475569'}}/>
                  <YAxis tick={{fontSize:8,fill:'#475569'}}/>
                  <Tooltip contentStyle={CHART_STYLE}/>
                  <Line type="monotone" dataKey="blue" stroke="#3b82f6" dot={true} strokeWidth={2} name="Blue"/>
                  <Line type="monotone" dataKey="red"  stroke="#ef4444" dot={true} strokeWidth={2} name="Red"/>
                </LineChart>
              </ResponsiveContainer>
            </ChartCard>
          )}

          {/* Episode rows */}
          <div className="space-y-1.5">
            {episodes.map((ep, i) => (
              <motion.div
                key={i}
                initial={{ opacity:0, x: -8 }}
                animate={{ opacity:1, x:  0  }}
                transition={{ delay: i * 0.04 }}
                className="glass rounded-lg p-2.5 space-y-1.5"
                style={{ border:'1px solid rgba(0,212,255,0.08)' }}
              >
                {/* Row 1: Episode # + result + timestamp */}
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold font-mono text-cyan-400">
                    Episode {ep.episode ?? i+1}
                  </span>
                  {resultBadge(ep.result ?? ep.terminated)}
                  <span className="text-[9px] text-slate-600 font-mono">
                    {ep.timestamp ? new Date(ep.timestamp).toLocaleTimeString() : ''}
                  </span>
                </div>

                {/* Row 2: Stats chips */}
                <div className="grid grid-cols-4 gap-1 text-center">
                  <DBChip label="Steps"    value={ep.steps ?? ep.total_steps ?? '—'}  color="#94a3b8" />
                  <DBChip label="🔵 Rew"   value={(ep.blue_reward ?? 0).toFixed(1)}   color="#3b82f6" />
                  <DBChip label="🔴 Rew"   value={(ep.red_reward  ?? 0).toFixed(1)}   color="#ef4444" />
                  <DBChip label="Kills"    value={`${ep.blue_kills??0}v${ep.red_kills??0}`} color="#f59e0b" />
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      ) : null}

      {/* DB info footer */}
      <div className="text-[9px] text-slate-600 font-mono border-t border-slate-700/30 pt-2 space-y-0.5">
        <div>📦 DB: <span className="text-slate-500">mawar_db</span></div>
        <div>📁 Collections: <span className="text-slate-500">episodes · steps · agents</span></div>
        <div>🔄 Auto-refresh: <span className="text-slate-500">every 15s</span></div>
      </div>
    </div>
  );
}

function DBChip({ label, value, color }) {
  return (
    <div className="bg-slate-800/40 rounded p-1 border border-slate-700/30">
      <div className="text-[8px] text-slate-600">{label}</div>
      <div className="text-[10px] font-mono font-bold" style={{color}}>{value}</div>
    </div>
  );
}
