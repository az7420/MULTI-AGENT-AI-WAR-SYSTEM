/**
 * AgentPanel.jsx — Live agent status list
 *
 * Shows all agents with health bars, roles, status, and kill counts.
 * Clicking an agent highlights it in the XAI panel.
 */

import React from "react";

const ROLE_ICONS = { leader: "👑", scout: "🔍", soldier: "⚔️", medic: "➕" };

export default function AgentPanel({ agents = [], onSelect, selectedId }) {
  const blueAgents = agents.filter(a => a.team === "blue");
  const redAgents  = agents.filter(a => a.team === "red");

  return (
    <div className="glass rounded-xl overflow-hidden panel-enter">
      <div className="flex items-center gap-2 px-3 py-2 border-b border-slate-700/50">
        <span className="text-sm font-semibold text-slate-200 tracking-wide">AGENTS</span>
        <span className="ml-auto text-xs font-mono text-blue-400">
          {blueAgents.filter(a=>a.alive).length}/{blueAgents.length} 🟦
        </span>
        <span className="text-xs font-mono text-red-400">
          {redAgents.filter(a=>a.alive).length}/{redAgents.length} 🟥
        </span>
      </div>

      <div className="overflow-y-auto" style={{ maxHeight: 320 }}>
        {/* Blue team */}
        <TeamSection
          label="Blue Team"
          agents={blueAgents}
          color="blue"
          onSelect={onSelect}
          selectedId={selectedId}
        />

        {/* Red team */}
        <TeamSection
          label="Red Team"
          agents={redAgents}
          color="red"
          onSelect={onSelect}
          selectedId={selectedId}
        />
      </div>
    </div>
  );
}

function TeamSection({ label, agents, color, onSelect, selectedId }) {
  return (
    <div>
      <div className={`px-3 py-1 text-[10px] uppercase tracking-widest font-mono ${
        color === "blue" ? "text-blue-400 bg-blue-500/10" : "text-red-400 bg-red-500/10"
      }`}>
        {label}
      </div>
      {agents.map(agent => (
        <AgentRow
          key={agent.id}
          agent={agent}
          color={color}
          selected={selectedId === agent.id}
          onClick={() => onSelect?.(agent.id)}
        />
      ))}
    </div>
  );
}

function AgentRow({ agent, color, selected, onClick }) {
  const hp = agent.health / agent.max_health;

  return (
    <button
      onClick={onClick}
      className={`w-full flex items-center gap-2 px-3 py-2 transition-all text-left ${
        !agent.alive
          ? "opacity-30 cursor-default"
          : selected
            ? color === "blue"
              ? "bg-blue-500/15 border-l-2 border-blue-500"
              : "bg-red-500/15 border-l-2 border-red-500"
            : "hover:bg-slate-700/30 border-l-2 border-transparent"
      }`}
    >
      {/* Role icon */}
      <div className={`w-6 h-6 rounded-full flex items-center justify-center text-xs flex-shrink-0 ${
        !agent.alive ? "bg-slate-800" :
        color === "blue"
          ? "bg-blue-600/30 border border-blue-500/50"
          : "bg-red-600/30 border border-red-500/50"
      }`}>
        {ROLE_ICONS[agent.role] ?? "●"}
      </div>

      {/* Info */}
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-1">
          <span className="text-xs font-mono text-slate-300">#{agent.id}</span>
          {agent.is_leader && <span className="text-yellow-400 text-[10px]">LEAD</span>}
          {!agent.alive && <span className="text-red-500 text-[10px]">KIA</span>}
        </div>

        {/* HP bar */}
        {agent.alive && (
          <div className="stat-bar mt-0.5" style={{ height: 3, width: "100%" }}>
            <div
              className="stat-bar-fill"
              style={{
                width:      `${hp * 100}%`,
                background: hp > 0.5 ? "#22c55e" : hp > 0.25 ? "#f59e0b" : "#ef4444",
              }}
            />
          </div>
        )}
      </div>

      {/* Stats */}
      <div className="text-right flex-shrink-0">
        <div className="text-[10px] font-mono text-slate-400">
          ×{agent.kills}
        </div>
        <div className={`text-[10px] font-mono ${
          agent.current_reward > 0 ? "text-green-400" : "text-slate-600"
        }`}>
          {agent.current_reward > 0 ? "+" : ""}{(agent.current_reward ?? 0).toFixed(2)}
        </div>
      </div>
    </button>
  );
}
