/**
 * SwarmPanel.jsx — Swarm Intelligence Status Display
 *
 * Shows:
 *   • Leader agent identification
 *   • Current formation shape
 *   • Follower count and assignments
 *   • Formation diagram preview
 */

import React from "react";
import { Users, Crown, Target } from "lucide-react";

const FORMATION_DIAGRAMS = {
  wedge: [
    "  ●  ",
    " ● ● ",
    "● ● ●",
  ],
  line: [
    "●●●●●",
    "     ",
    "     ",
  ],
  circle: [
    " ● ● ",
    "●  ●● ",
    " ● ● ",
  ],
  spread: [
    "●   ●",
    "  ●  ",
    "●   ●",
  ],
};

export default function SwarmPanel({ blueSwarm, redSwarm, agents = [] }) {
  return (
    <div className="glass rounded-xl overflow-hidden panel-enter">
      <div className="flex items-center gap-2 px-3 py-2 border-b border-slate-700/50">
        <Users size={14} className="text-cyan-400"/>
        <span className="text-sm font-semibold text-cyan-400 tracking-wide">SWARM</span>
      </div>

      <div className="p-3 space-y-3">
        <SwarmTeam
          label="Blue Swarm"
          swarm={blueSwarm}
          agents={agents}
          color="blue"
        />
        <SwarmTeam
          label="Red Swarm"
          swarm={redSwarm}
          agents={agents}
          color="red"
        />
      </div>
    </div>
  );
}

function SwarmTeam({ label, swarm, agents, color }) {
  if (!swarm) return null;

  const leader     = agents.find(a => a.id === swarm.leader_id);
  const formation  = swarm.formation ?? "wedge";
  const diagram    = FORMATION_DIAGRAMS[formation] ?? FORMATION_DIAGRAMS.wedge;
  const colorClass = color === "blue" ? "text-blue-400" : "text-red-400";
  const bgClass    = color === "blue" ? "bg-blue-500/10" : "bg-red-500/10";

  const followerCount = Object.keys(swarm.offsets ?? {}).length - 1;

  return (
    <div className={`rounded-lg ${bgClass} p-2.5 space-y-2`}>
      <div className="flex items-center justify-between">
        <span className={`text-xs font-semibold ${colorClass}`}>{label}</span>
        <span className="text-[10px] font-mono text-slate-400 capitalize">{formation}</span>
      </div>

      {/* Leader info */}
      {leader ? (
        <div className="flex items-center gap-2">
          <Crown size={12} className="text-yellow-400"/>
          <span className="text-xs text-slate-300">
            Leader: <span className="font-mono text-yellow-400">#{leader.id}</span>
            {" · "}<span className="text-slate-400">{leader.role}</span>
          </span>
          <div className="ml-auto stat-bar w-16" style={{ height: 3 }}>
            <div
              className="stat-bar-fill"
              style={{
                width:      `${(leader.health / leader.max_health) * 100}%`,
                background: "#f59e0b",
              }}
            />
          </div>
        </div>
      ) : (
        <div className="text-xs text-red-400 flex items-center gap-1">
          <Crown size={10}/> No leader — electing…
        </div>
      )}

      {/* Followers */}
      <div className="flex items-center gap-1.5 text-[10px] text-slate-400">
        <Users size={10}/>
        <span>{followerCount} follower{followerCount !== 1 ? "s" : ""}</span>
        {followerCount === 0 && <span className="text-red-400">· All eliminated</span>}
      </div>

      {/* Formation diagram */}
      <div className="flex justify-center">
        <div className="font-mono text-[10px] leading-tight bg-slate-800/40 px-3 py-1.5 rounded">
          {diagram.map((row, i) => (
            <div key={i} className={colorClass}>{row}</div>
          ))}
        </div>
      </div>
    </div>
  );
}
