"""
game_engine.py — Main Simulation Loop

Orchestrates:
  • Environment + agents initialisation
  • Per-step DQN action selection (with swarm hints)
  • Reward computation + replay buffer storage
  • Training step trigger
  • XAI explanation generation
  • Mission termination logic
"""

import math
import random
import asyncio
from typing import Dict, List, Optional, Tuple

import numpy as np

from simulation.environment import BattlefieldEnvironment
from simulation.agent import Agent, AgentRole, AgentTeam
from simulation.swarm import SwarmController
from ai.dqn_agent import DQNAgent
from xai.explainer import explain_decision


# ──────────────────────────────────────────────
# Default scenario parameters
# ──────────────────────────────────────────────
DEFAULT_CONFIG = {
    "grid_size":        20,
    "num_obstacles":    40,
    "num_objectives":   3,
    "num_blue_agents":  5,
    "num_red_agents":   5,
    "vision_range":     4,
    "max_steps":        500,
    "training_mode":    True,
    "formation":        "wedge",
    "seed":             42,
}


class GameEngine:
    """
    Central controller for one simulation episode.
    Call `step()` to advance simulation by one tick.
    """

    def __init__(self, config: Optional[Dict] = None):
        self.config  = {**DEFAULT_CONFIG, **(config or {})}
        self.running = False
        self.paused  = False
        self.episode = 0
        self.step_count = 0

        # Computed observation dimension
        vision     = self.config["vision_range"]
        obs_size   = 2 * vision + 1
        self.obs_dim = 2 * obs_size * obs_size   # 2 channels flattened

        self._init_simulation()

    # ─────────────────────────────────────────
    # Initialisation
    # ─────────────────────────────────────────
    def _init_simulation(self):
        """(Re)create env, agents, DQN, swarm controllers."""
        cfg = self.config
        Agent._id_counter = 0

        self.env = BattlefieldEnvironment(
            grid_size    = cfg["grid_size"],
            num_obstacles= cfg["num_obstacles"],
            num_objectives= cfg["num_objectives"],
            seed         = cfg["seed"],
        )

        self.agents: List[Agent] = []
        self._spawn_team(AgentTeam.BLUE, cfg["num_blue_agents"])
        self._spawn_team(AgentTeam.RED,  cfg["num_red_agents"])

        # One shared DQN per team
        self.blue_dqn = DQNAgent(obs_dim=self.obs_dim)
        self.red_dqn  = DQNAgent(obs_dim=self.obs_dim)
        self.blue_dqn.training_mode = cfg["training_mode"]
        self.red_dqn.training_mode  = cfg["training_mode"]

        # Swarm controllers
        self.blue_swarm = SwarmController(AgentTeam.BLUE, cfg["formation"])
        self.red_swarm  = SwarmController(AgentTeam.RED,  "spread")
        self.blue_swarm.assign_leader(self.agents)
        self.red_swarm.assign_leader(self.agents)

        # Metrics
        self.episode_rewards      = {"blue": 0.0, "red": 0.0}
        self.episode_losses:       List[float] = []
        self.step_count = 0
        self.last_state: Optional[Dict] = None
        self.xai_explanations: List[Dict] = []

    def _spawn_team(self, team: AgentTeam, count: int):
        """Place agents for a team in safe spawn zones."""
        roles = [AgentRole.LEADER] + [AgentRole.SOLDIER] * (count - 2) + [AgentRole.MEDIC]
        if count > len(roles):
            roles += [AgentRole.SCOUT] * (count - len(roles))
        roles = roles[:count]

        grid = self.config["grid_size"]
        occupied = set()

        for i in range(count):
            if team == AgentTeam.BLUE:
                # Spawn left side
                r = random.randint(1, grid - 2)
                c = random.randint(1, grid // 4)
            else:
                # Spawn right side
                r = random.randint(1, grid - 2)
                c = random.randint(3 * grid // 4, grid - 2)

            # Avoid obstacles / collisions
            attempts = 0
            while (
                not self.env.is_passable(r, c) or (r, c) in occupied
            ) and attempts < 50:
                r = random.randint(1, grid - 2)
                c = random.randint(1, grid // 4) if team == AgentTeam.BLUE else random.randint(3 * grid // 4, grid - 2)
                attempts += 1

            occupied.add((r, c))
            self.agents.append(Agent(row=r, col=c, team=team, role=roles[i]))

    # ─────────────────────────────────────────
    # Step
    # ─────────────────────────────────────────
    def step(self) -> Dict:
        """
        Advance the simulation one tick.
        Returns complete state dict for the API / WebSocket.
        """
        if not self.running or self.paused:
            return self._build_state()

        self.step_count += 1
        alive_agents = [a for a in self.agents if a.alive]

        # Reset per-step agent state
        for a in alive_agents:
            a.reset_shield()

        # Swarm hints
        blue_hints = self.blue_swarm.update(self.agents, self.env)
        red_hints  = self.red_swarm.update(self.agents, self.env)

        # ── Collect observations and select actions ──
        obs_map:    Dict[int, np.ndarray] = {}
        action_map: Dict[int, int]        = {}
        xai_map:    Dict[int, Dict]       = {}

        for agent in alive_agents:
            obs = self.env.get_observation(agent.row, agent.col, self.config["vision_range"])
            flat_obs = obs.flatten()
            obs_map[agent.id] = flat_obs

            dqn = self.blue_dqn if agent.team == AgentTeam.BLUE else self.red_dqn
            hint= blue_hints.get(agent.id) if agent.team == AgentTeam.BLUE else red_hints.get(agent.id)
            action, xai = dqn.select_action(flat_obs, swarm_hint=hint)
            action_map[agent.id] = action
            xai_map[agent.id]    = xai

            # Attach XAI to agent
            agent.xai = xai

        # ── Execute actions and compute rewards ──
        rewards_collected: Dict[int, float] = {}
        for agent in alive_agents:
            action = action_map[agent.id]
            reward = agent.execute_action(action, self.env, self.agents)
            rewards_collected[agent.id] = reward
            self.episode_rewards[agent.team.value] += reward

        # ── Compute next observations and store transitions ──
        next_alive = [a for a in self.agents if a.alive]
        for agent in alive_agents:
            if not agent.alive:
                done = True
                next_obs = np.zeros(self.obs_dim, dtype=np.float32)
            else:
                done = False
                next_obs = self.env.get_observation(
                    agent.row, agent.col, self.config["vision_range"]
                ).flatten()

            dqn = self.blue_dqn if agent.team == AgentTeam.BLUE else self.red_dqn
            dqn.store_transition(
                obs_map[agent.id],
                action_map[agent.id],
                rewards_collected[agent.id],
                next_obs,
                done,
            )

        # ── Training steps ──
        if self.config["training_mode"]:
            for dqn in (self.blue_dqn, self.red_dqn):
                loss = dqn.train_step()
                if loss is not None:
                    self.episode_losses.append(loss)

        # ── Advance environment ──
        self.env.step(self.agents)

        # ── Build XAI explanations (sample 3 agents for perf) ──
        self.xai_explanations = []
        sample = alive_agents[:4]
        for agent in sample:
            enemies_nearby = sum(
                1 for a in self.agents
                if a.team != agent.team and a.alive
                and math.dist((agent.row, agent.col), (a.row, a.col)) <= 3
            )
            expl = explain_decision(
                agent_id       = agent.id,
                role           = agent.role.value,
                xai_raw        = agent.xai,
                env_context    = {},
                nearby_enemies = enemies_nearby,
                health_pct     = agent.health / agent.max_health,
            )
            self.xai_explanations.append(expl)

        # ── Check termination ──
        terminated = self._check_termination()

        state = self._build_state(terminated)
        self.last_state = state
        return state

    # ─────────────────────────────────────────
    # Termination
    # ─────────────────────────────────────────
    def _check_termination(self) -> Optional[str]:
        blue_alive = sum(1 for a in self.agents if a.team == AgentTeam.BLUE and a.alive)
        red_alive  = sum(1 for a in self.agents if a.team == AgentTeam.RED  and a.alive)
        all_captured = all(o["captured_by"] for o in self.env.objectives)

        if red_alive == 0:
            return "BLUE_WIN"
        if blue_alive == 0:
            return "RED_WIN"
        if all_captured:
            return "OBJECTIVES_CAPTURED"
        if self.step_count >= self.config["max_steps"]:
            return "TIMEOUT"
        return None

    # ─────────────────────────────────────────
    # State serialisation
    # ─────────────────────────────────────────
    def _build_state(self, terminated: Optional[str] = None) -> Dict:
        blue_alive = [a for a in self.agents if a.team == AgentTeam.BLUE and a.alive]
        red_alive  = [a for a in self.agents if a.team == AgentTeam.RED  and a.alive]
        avg_loss   = float(np.mean(self.episode_losses[-20:])) if self.episode_losses else 0.0

        return {
            "step":       self.step_count,
            "episode":    self.episode,
            "running":    self.running,
            "paused":     self.paused,
            "terminated": terminated,
            "mode":       "training" if self.config["training_mode"] else "testing",
            "env":        self.env.serialize(),
            "agents":     [a.serialize() for a in self.agents],
            "metrics": {
                "blue_alive":    len(blue_alive),
                "red_alive":     len(red_alive),
                "blue_reward":   round(self.episode_rewards["blue"], 2),
                "red_reward":    round(self.episode_rewards["red"], 2),
                "avg_loss":      round(avg_loss, 5),
                "blue_kills":    sum(a.kills for a in self.agents if a.team == AgentTeam.BLUE),
                "red_kills":     sum(a.kills for a in self.agents if a.team == AgentTeam.RED),
                "objectives_captured": sum(1 for o in self.env.objectives if o["captured_by"]),
            },
            "blue_dqn":   self.blue_dqn.stats(),
            "red_dqn":    self.red_dqn.stats(),
            "blue_swarm": self.blue_swarm.get_status(),
            "red_swarm":  self.red_swarm.get_status(),
            "xai":        self.xai_explanations,
        }

    # ─────────────────────────────────────────
    # Control
    # ─────────────────────────────────────────
    def start(self):
        self.running = True
        self.paused  = False

    def stop(self):
        self.running = False

    def pause(self):
        self.paused = not self.paused

    def reset(self, config: Optional[Dict] = None):
        if config:
            self.config.update(config)
        self.episode += 1
        self._init_simulation()

    def set_formation(self, formation: str):
        self.blue_swarm.change_formation(formation, self.agents)

    def save_models(self):
        path_b = self.blue_dqn.save("blue_dqn")
        path_r = self.red_dqn.save("red_dqn")
        return {"blue": path_b, "red": path_r}

    def load_models(self):
        ok_b = self.blue_dqn.load("blue_dqn")
        ok_r = self.red_dqn.load("red_dqn")
        return {"blue": ok_b, "red": ok_r}
