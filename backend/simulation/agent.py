"""
agent.py — Agent class representing a single battlefield unit.

Each agent has:
  • Role: LEADER | SCOUT | SOLDIER | MEDIC
  • Actions: move (4-dir), attack, defend, communicate, heal
  • Health, ammo, shield, rewards
  • XAI metadata (last decision + reasoning)
"""

import random
import math
from typing import Dict, List, Optional, Tuple
from enum import Enum
import numpy as np


# ──────────────────────────────────────────────
# Enumerations
# ──────────────────────────────────────────────
class AgentRole(str, Enum):
    LEADER  = "leader"
    SCOUT   = "scout"
    SOLDIER = "soldier"
    MEDIC   = "medic"


class AgentTeam(str, Enum):
    BLUE = "blue"   # Friendly / ally
    RED  = "red"    # Enemy


# Action indices
ACTION_MOVE_UP    = 0
ACTION_MOVE_DOWN  = 1
ACTION_MOVE_LEFT  = 2
ACTION_MOVE_RIGHT = 3
ACTION_ATTACK     = 4
ACTION_DEFEND     = 5
ACTION_COMMUNICATE= 6
ACTION_HEAL       = 7
NUM_ACTIONS       = 8

ACTION_NAMES = {
    0: "Move Up",
    1: "Move Down",
    2: "Move Left",
    3: "Move Right",
    4: "Attack",
    5: "Defend",
    6: "Communicate",
    7: "Heal",
}


# Role-specific attribute multipliers
ROLE_STATS = {
    AgentRole.LEADER:  dict(hp=120, attack=1.2, defense=1.1, vision=5, speed=1.0),
    AgentRole.SCOUT:   dict(hp=80,  attack=0.8, defense=0.7, vision=6, speed=1.4),
    AgentRole.SOLDIER: dict(hp=100, attack=1.5, defense=1.0, vision=4, speed=1.0),
    AgentRole.MEDIC:   dict(hp=90,  attack=0.5, defense=0.9, vision=4, speed=1.1),
}


class Agent:
    """A single battlefield agent (ally or enemy)."""

    _id_counter = 0

    def __init__(
        self,
        row: int,
        col: int,
        team: AgentTeam,
        role: AgentRole,
        agent_id: Optional[int] = None,
    ):
        if agent_id is not None:
            self.id = agent_id
        else:
            Agent._id_counter += 1
            self.id = Agent._id_counter

        self.row    = row
        self.col    = col
        self.team   = team
        self.role   = role
        self.alive  = True

        stats = ROLE_STATS[role]
        self.max_health = stats["hp"]
        self.health     = stats["hp"]
        self.attack_mul = stats["attack"]
        self.defense_mul= stats["defense"]
        self.vision     = stats["vision"]
        self.speed      = stats["speed"]

        self.ammo        = 30
        self.shield_active = False
        self.is_leader   = (role == AgentRole.LEADER)

        # Metrics
        self.total_reward   = 0.0
        self.kills          = 0
        self.steps_survived = 0
        self.current_reward = 0.0

        # XAI metadata — filled by the DQN agent after each step
        self.xai: Dict = {
            "chosen_action":   None,
            "action_name":     None,
            "q_values":        [],
            "confidence":      0.0,
            "top_rejected":    [],
            "reason":          "Awaiting first decision",
            "epsilon":         1.0,
        }

        # Swarm / leader-follower
        self.leader_id: Optional[int] = None    # ID of assigned leader
        self.followers: List[int]     = []      # IDs of followers (if leader)
        self.formation_offset: Tuple  = (0, 0)  # Relative target offset from leader

    # ─────────────────────────────────────────
    # Action Execution
    # ─────────────────────────────────────────
    def execute_action(
        self,
        action: int,
        env,
        all_agents: List["Agent"],
    ) -> float:
        """
        Execute the given action and return immediate reward.
        Handles collisions, attacks, healing, defence.
        """
        if not self.alive:
            return 0.0

        reward = -0.01   # Small step penalty to encourage efficiency
        self.steps_survived += 1

        if action == ACTION_MOVE_UP:
            reward += self._try_move(-1, 0, env)
        elif action == ACTION_MOVE_DOWN:
            reward += self._try_move(1, 0, env)
        elif action == ACTION_MOVE_LEFT:
            reward += self._try_move(0, -1, env)
        elif action == ACTION_MOVE_RIGHT:
            reward += self._try_move(0, 1, env)
        elif action == ACTION_ATTACK:
            reward += self._do_attack(all_agents)
        elif action == ACTION_DEFEND:
            reward += self._do_defend()
        elif action == ACTION_COMMUNICATE:
            reward += self._do_communicate(all_agents)
        elif action == ACTION_HEAL:
            reward += self._do_heal(all_agents)

        # Danger-zone penalty
        cell = env.grid[self.row][self.col]
        reward -= cell.danger_level * 0.5

        # Objective bonus
        for obj in env.objectives:
            if abs(self.row - obj["row"]) <= 1 and abs(self.col - obj["col"]) <= 1:
                if not obj["captured_by"]:
                    reward += 0.2

        self.current_reward  = reward
        self.total_reward   += reward
        return reward

    def _try_move(self, dr: int, dc: int, env) -> float:
        nr, nc = self.row + dr, self.col + dc
        if env.is_passable(nr, nc):
            self.row = nr
            self.col = nc
            return 0.05   # Small exploration reward
        return -0.1        # Bumped into wall

    def _do_attack(self, all_agents: List["Agent"]) -> float:
        if self.ammo <= 0:
            return -0.2
        enemies = [
            a for a in all_agents
            if a.team != self.team and a.alive
            and math.dist((self.row, self.col), (a.row, a.col)) <= 2.5
        ]
        if not enemies:
            return -0.05   # Wasted shot

        target = random.choice(enemies)
        dmg = int(20 * self.attack_mul * random.uniform(0.8, 1.2))
        target.health -= dmg
        self.ammo -= 1
        if target.health <= 0:
            target.alive  = False
            target.health = 0
            self.kills   += 1
            return 2.0    # Kill reward

        return 0.5        # Hit reward

    def _do_defend(self) -> float:
        self.shield_active = True
        return 0.1

    def _do_communicate(self, all_agents: List["Agent"]) -> float:
        """
        Broadcast position to nearby allies.
        Returns bonus when near meaningful allies.
        """
        allies_nearby = [
            a for a in all_agents
            if a.team == self.team and a.alive and a.id != self.id
            and math.dist((self.row, self.col), (a.row, a.col)) <= 4
        ]
        return 0.05 * len(allies_nearby)

    def _do_heal(self, all_agents: List["Agent"]) -> float:
        if self.role != AgentRole.MEDIC:
            # Non-medics can self-heal a little
            if self.health < self.max_health:
                heal = min(5, self.max_health - self.health)
                self.health += heal
                return heal * 0.02
            return -0.1

        # Medic heals nearest wounded ally
        allies = [
            a for a in all_agents
            if a.team == self.team and a.alive and a.id != self.id
            and a.health < a.max_health
            and math.dist((self.row, self.col), (a.row, a.col)) <= 2
        ]
        if not allies:
            return 0.0
        target = min(allies, key=lambda a: a.health)
        heal = min(20, target.max_health - target.health)
        target.health += int(heal)
        return heal * 0.03

    # ─────────────────────────────────────────
    # Serialisation
    # ─────────────────────────────────────────
    def serialize(self) -> Dict:
        return {
            "id":            self.id,
            "row":           self.row,
            "col":           self.col,
            "team":          self.team.value,
            "role":          self.role.value,
            "alive":         self.alive,
            "health":        self.health,
            "max_health":    self.max_health,
            "ammo":          self.ammo,
            "shield":        self.shield_active,
            "total_reward":  round(self.total_reward, 3),
            "current_reward":round(self.current_reward, 3),
            "kills":         self.kills,
            "steps_survived":self.steps_survived,
            "is_leader":     self.is_leader,
            "leader_id":     self.leader_id,
            "followers":     self.followers,
            "xai":           self.xai,
        }

    def reset_shield(self):
        self.shield_active = False
