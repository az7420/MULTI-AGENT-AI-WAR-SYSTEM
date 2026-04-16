"""
swarm.py — Swarm Intelligence + Leader-Follower Strategy

Implements:
  • Hierarchical agent structure (Leader → Followers)
  • Formation movement (line, wedge, circle, spread)
  • Dynamic role promotion (if leader dies, best follower promoted)
  • Boids-style cohesion / separation for group coordination
"""

import math
import random
from typing import List, Dict, Optional, Tuple
from simulation.agent import Agent, AgentRole, AgentTeam, NUM_ACTIONS


# ──────────────────────────────────────────────
# Formation Templates (row/col offsets from leader)
# ──────────────────────────────────────────────
FORMATIONS = {
    "line": [
        (0, 0), (1, 0), (2, 0), (3, 0), (4, 0),
    ],
    "wedge": [
        (0, 0), (1, -1), (1, 1), (2, -2), (2, 2),
    ],
    "circle": [
        (0, 0), (-2, 0), (2, 0), (0, -2), (0, 2),
    ],
    "spread": [
        (0, 0), (-1, -1), (-1, 1), (1, -1), (1, 1),
    ],
}


class SwarmController:
    """
    Controls a team's swarm intelligence.
    One SwarmController per team per simulation.
    """

    def __init__(self, team: AgentTeam, formation: str = "wedge"):
        self.team      = team
        self.formation = formation
        self.leader_id: Optional[int] = None
        self.offsets: Dict[int, Tuple[int, int]] = {}   # agent_id → (dr, dc)

    # ─────────────────────────────────────────
    # Setup
    # ─────────────────────────────────────────
    def assign_leader(self, agents: List[Agent]) -> Optional[Agent]:
        """
        Elect or confirm the leader for this team.
        Prefers explicit LEADER role; falls back to highest health.
        """
        team_agents = [a for a in agents if a.team == self.team and a.alive]
        if not team_agents:
            self.leader_id = None
            return None

        # Try designated leader first
        leaders = [a for a in team_agents if a.role == AgentRole.LEADER]
        if leaders:
            elected = leaders[0]
        else:
            # Promote highest-health agent
            elected = max(team_agents, key=lambda a: a.health)
            elected.is_leader = True

        self.leader_id = elected.id
        elected.followers = [a.id for a in team_agents if a.id != elected.id]

        for a in team_agents:
            if a.id != elected.id:
                a.leader_id = elected.id

        self._assign_formation_offsets(team_agents, elected)
        return elected

    def _assign_formation_offsets(self, team_agents: List[Agent], leader: Agent):
        """Map each follower to a formation slot."""
        offsets = FORMATIONS.get(self.formation, FORMATIONS["wedge"])
        followers = [a for a in team_agents if a.id != leader.id]
        self.offsets[leader.id] = (0, 0)
        for i, follower in enumerate(followers):
            slot = offsets[(i + 1) % len(offsets)]
            self.offsets[follower.id] = slot

    # ─────────────────────────────────────────
    # Per-step Update
    # ─────────────────────────────────────────
    def update(self, agents: List[Agent], env) -> Dict[int, int]:
        """
        Compute swarm-guided actions for each agent in the team.
        Returns {agent_id: suggested_action}.
        Only provides GUIDANCE — DQN can override this.
        """
        team_agents = [a for a in agents if a.team == self.team and a.alive]
        if not team_agents:
            return {}

        # Re-elect leader if current one died
        if self.leader_id is None or not any(
            a.id == self.leader_id for a in team_agents
        ):
            self.assign_leader(agents)

        leader = next((a for a in team_agents if a.id == self.leader_id), None)
        if leader is None:
            return {}

        suggestions: Dict[int, int] = {}

        for agent in team_agents:
            if agent.id == self.leader_id:
                suggestions[agent.id] = self._leader_action(agent, agents, env)
            else:
                suggestions[agent.id] = self._follower_action(
                    agent, leader, agents, env
                )

        return suggestions

    def _leader_action(self, leader: Agent, agents: List[Agent], env) -> int:
        """
        Leader chooses strategically:
          1. Attack if enemy nearby
          2. Move toward nearest objective
          3. Communicate to rally followers
        """
        enemies = [a for a in agents if a.team != self.team and a.alive]
        close_enemy = self._nearest(leader, enemies, max_dist=3)
        if close_enemy and leader.ammo > 0:
            return 4  # Attack

        # Find nearest uncaptured objective
        targets = [o for o in env.objectives if not o["captured_by"]]
        if targets:
            nearest_obj = min(
                targets,
                key=lambda o: math.dist((leader.row, leader.col), (o["row"], o["col"])),
            )
            return self._move_toward(leader, nearest_obj["row"], nearest_obj["col"])

        return 6  # Communicate — rally followers

    def _follower_action(
        self, agent: Agent, leader: Agent, agents: List[Agent], env
    ) -> int:
        """
        Follower tries to stay in formation or act if enemy is adjacent.
        """
        offset = self.offsets.get(agent.id, (1, 0))
        target_r = leader.row + offset[0]
        target_c = leader.col + offset[1]

        # Attack if adjacent enemy
        enemies = [a for a in agents if a.team != self.team and a.alive]
        close_enemy = self._nearest(agent, enemies, max_dist=2)
        if close_enemy and agent.ammo > 0:
            return 4

        # Medic: heal instead of fighting
        if agent.role == AgentRole.MEDIC:
            allies = [a for a in agents if a.team == self.team and a.alive and a.health < a.max_health * 0.7]
            if allies:
                return 7   # Heal

        # Move toward formation slot
        return self._move_toward(agent, target_r, target_c)

    @staticmethod
    def _nearest(
        agent: Agent, others: List[Agent], max_dist: float = 5
    ) -> Optional[Agent]:
        candidates = [
            a for a in others
            if math.dist((agent.row, agent.col), (a.row, a.col)) <= max_dist
        ]
        if not candidates:
            return None
        return min(candidates, key=lambda a: math.dist((agent.row, agent.col), (a.row, a.col)))

    @staticmethod
    def _move_toward(agent: Agent, target_r: int, target_c: int) -> int:
        """Return action index to move one step closer to (target_r, target_c)."""
        dr = target_r - agent.row
        dc = target_c - agent.col
        if abs(dr) >= abs(dc):
            return 1 if dr > 0 else 0   # down or up
        else:
            return 3 if dc > 0 else 2   # right or left

    def change_formation(self, formation: str, agents: List[Agent]):
        """Dynamically switch formation (called by leader or external trigger)."""
        if formation in FORMATIONS:
            self.formation = formation
            team_agents = [a for a in agents if a.team == self.team and a.alive]
            leader = next((a for a in team_agents if a.id == self.leader_id), None)
            if leader:
                self._assign_formation_offsets(team_agents, leader)

    def get_status(self) -> Dict:
        return {
            "team":      self.team.value,
            "leader_id": self.leader_id,
            "formation": self.formation,
            "offsets":   {str(k): v for k, v in self.offsets.items()},
        }
