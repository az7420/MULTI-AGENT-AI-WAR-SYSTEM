/**
 * MetricsDashboard.jsx — Real-time performance charts and KPIs
 *
 * Shows:
 *   • Team alive count comparison (bar)
 *   • Cumulative reward over time (line)
 *   • Training loss (line)
 *   • Epsilon annealing (line)
 *   • Kill counts and objectives
 */

import React, { useState, useRef, useEffect } from "react";
import {
  LineChart, Line, BarChart, Bar, XAxis, YAxis, Tooltip,
  ResponsiveContainer, CartesianGrid, Legend, ReferenceLine,
} from "recharts";
import { TrendingUp, Target, Sword, Brain } from "lucide-react";

const MAX_HISTORY = 80;

export default function MetricsDashboard({ simState }) {
  const historyRef = useRef([]);
  const [history, setHistory] = useState([]);

  useEffect(() => {
    if (!simState?.metrics) return;
    const m  = simState.metrics;
    const dq = simState.blue_dqn ?? {};

    const point = {
      step:       simState.step,
      blueReward: m.blue_reward,
      redReward:  m.red_reward,
      blueAlive:  m.blue_alive,
      redAlive:   m.red_alive,
      loss:       dq.avg_loss_50 ?? 0,
      epsilon:    dq.epsilon ?? 1,
      blueKills:  m.blue_kills,
      redKills:   m.red_kills,
    };

    historyRef.current = [...historyRef.current.slice(-MAX_HISTORY + 1), point];
    setHistory([...historyRef.current]);
  }, [simState?.step]);

  const metrics = simState?.metrics ?? {};
  const blueDqn = simState?.blue_dqn  ?? {};
  const redDqn  = simState?.red_dqn   ?? {};

  return (
    <div className="space-y-3">
      {/* KPI row */}
      <div className="grid grid-cols-2 gap-2">
        <KPICard
          icon={<Target size={14} className="text-cyan-400"/>}
          label="Objectives"
          value={`${metrics.objectives_captured ?? 0} / ${simState?.env?.objectives?.length ?? 0}`}
          accent="#00d4ff"
        />
        <KPICard
          icon={<Sword size={14} className="text-red-400"/>}
          label="Blue Kills"
          value={metrics.blue_kills ?? 0}
          accent="#ef4444"
        />
        <KPICard
          icon={<Brain size={14} className="text-purple-400"/>}
          label="ε (Epsilon)"
          value={(blueDqn.epsilon ?? 1).toFixed(3)}
          accent="#a855f7"
          small
        />
        <KPICard
          icon={<TrendingUp size={14} className="text-green-400"/>}
          label="Avg Loss"
          value={(blueDqn.avg_loss_50 ?? 0).toFixed(4)}
          accent="#22c55e"
          small
        />
      </div>

      {/* Team alive bar */}
      <ChartCard title="Units Alive" icon="⚔️">
        <ResponsiveContainer width="100%" height={80}>
          <BarChart
            data={[
              { name: "Blue", value: metrics.blue_alive ?? 0, fill: "#3b82f6" },
              { name: "Red",  value: metrics.red_alive  ?? 0, fill: "#ef4444" },
            ]}
            margin={{ top: 4, right: 4, left: -20, bottom: 0 }}
          >
            <XAxis dataKey="name" tick={{ fontSize: 10, fill: "#94a3b8" }} />
            <YAxis tick={{ fontSize: 9, fill: "#64748b" }} />
            <Tooltip contentStyle={tooltipStyle} />
            <Bar dataKey="value" radius={[3,3,0,0]}>
              {[{ fill: "#3b82f6" }, { fill: "#ef4444" }].map((entry, i) => (
                <rect key={i} {...entry} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </ChartCard>

      {/* Reward history */}
      <ChartCard title="Cumulative Reward" icon="📈">
        <ResponsiveContainer width="100%" height={90}>
          <LineChart data={history} margin={{ top: 4, right: 4, left: -20, bottom: 0 }}>
            <CartesianGrid strokeDasharray="2 4" stroke="#162033" />
            <XAxis dataKey="step" tick={{ fontSize: 9, fill: "#64748b" }} />
            <YAxis tick={{ fontSize: 9, fill: "#64748b" }} />
            <Tooltip contentStyle={tooltipStyle} />
            <Line type="monotone" dataKey="blueReward" stroke="#3b82f6" dot={false} strokeWidth={2} name="Blue" />
            <Line type="monotone" dataKey="redReward"  stroke="#ef4444" dot={false} strokeWidth={2} name="Red" />
          </LineChart>
        </ResponsiveContainer>
      </ChartCard>

      {/* Training loss */}
      <ChartCard title="Training Loss" icon="🧠">
        <ResponsiveContainer width="100%" height={80}>
          <LineChart data={history} margin={{ top: 4, right: 4, left: -20, bottom: 0 }}>
            <CartesianGrid strokeDasharray="2 4" stroke="#162033" />
            <XAxis dataKey="step" tick={{ fontSize: 9, fill: "#64748b" }} />
            <YAxis tick={{ fontSize: 9, fill: "#64748b" }} />
            <Tooltip contentStyle={tooltipStyle} />
            <Line type="monotone" dataKey="loss" stroke="#a855f7" dot={false} strokeWidth={2} name="Loss" />
          </LineChart>
        </ResponsiveContainer>
      </ChartCard>

      {/* Epsilon */}
      <ChartCard title="ε Epsilon Annealing" icon="🎯">
        <ResponsiveContainer width="100%" height={70}>
          <LineChart data={history} margin={{ top: 4, right: 4, left: -20, bottom: 0 }}>
            <CartesianGrid strokeDasharray="2 4" stroke="#162033" />
            <XAxis dataKey="step" tick={{ fontSize: 9, fill: "#64748b" }} />
            <YAxis domain={[0, 1]} tick={{ fontSize: 9, fill: "#64748b" }} />
            <Tooltip contentStyle={tooltipStyle} />
            <ReferenceLine y={0.05} stroke="#22c55e44" strokeDasharray="3 3" label={{ value: "min", fill: "#22c55e", fontSize: 9 }} />
            <Line type="monotone" dataKey="epsilon" stroke="#f59e0b" dot={false} strokeWidth={2} />
          </LineChart>
        </ResponsiveContainer>
      </ChartCard>

      {/* DQN Stats */}
      <div className="glass rounded-lg p-2.5 text-xs space-y-1.5">
        <div className="text-slate-400 font-semibold uppercase tracking-wider mb-1 text-[10px]">DQN Stats</div>
        <StatRow label="Buffer Size" value={`${blueDqn.buffer_size ?? 0} / 20000`} color="cyan" />
        <StatRow label="Steps Done"  value={blueDqn.steps_done ?? 0} color="purple" />
        <StatRow label="Blue Reward" value={(metrics.blue_reward ?? 0).toFixed(1)} color="blue" />
        <StatRow label="Red Reward"  value={(metrics.red_reward ?? 0).toFixed(1)}  color="red" />
      </div>
    </div>
  );
}

// ─── Sub-components ────────────────────────────────

function KPICard({ icon, label, value, accent, small }) {
  return (
    <div
      className="glass rounded-lg p-2.5 flex flex-col gap-1"
      style={{ borderColor: `${accent}22` }}
    >
      <div className="flex items-center gap-1 text-slate-400 text-[10px] uppercase tracking-wider">
        {icon} {label}
      </div>
      <div
        className={`font-bold font-mono ${small ? "text-sm" : "text-lg"} text-glow`}
        style={{ color: accent }}
      >
        {value}
      </div>
    </div>
  );
}

function ChartCard({ title, icon, children }) {
  return (
    <div className="glass rounded-lg p-2.5">
      <div className="flex items-center gap-1.5 mb-1.5 text-xs text-slate-400">
        <span>{icon}</span>
        <span className="uppercase tracking-wider">{title}</span>
      </div>
      {children}
    </div>
  );
}

function StatRow({ label, value, color }) {
  const colorMap = {
    cyan:   "text-cyan-400",
    purple: "text-purple-400",
    blue:   "text-blue-400",
    red:    "text-red-400",
  };
  return (
    <div className="flex items-center justify-between">
      <span className="text-slate-500">{label}</span>
      <span className={`font-mono font-medium ${colorMap[color]}`}>{value}</span>
    </div>
  );
}

const tooltipStyle = {
  background:   "#0f1629",
  border:       "1px solid #253856",
  borderRadius: 8,
  fontSize:     11,
  color:        "#e2e8f0",
};
