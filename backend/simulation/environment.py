"""
environment.py — 2D Grid Battlefield Environment
Manages the battlefield state, obstacles, objectives, and agent positions.
"""

import numpy as np
import random
from typing import List, Dict, Tuple, Optional
from dataclasses import dataclass, field


# ──────────────────────────────────────────────
# Cell Types
# ──────────────────────────────────────────────
CELL_EMPTY     = 0
CELL_OBSTACLE  = 1
CELL_OBJECTIVE = 2
CELL_AGENT_RED = 3   # Team Red (enemies)
CELL_AGENT_BLUE= 4   # Team Blue (allies / player-controlled)
CELL_DANGER    = 5   # Explosion / fire zone


@dataclass
class GridCell:
    cell_type: int = CELL_EMPTY
    danger_level: float = 0.0   # 0–1 danger score
    visibility: float = 1.0     # 0–1 fog-of-war


class BattlefieldEnvironment:
    """
    2D grid-based battlefield.

    Grid coordinate convention:
        (row, col) — row=0 is top, row=grid_size-1 is bottom.

    Supports:
        • Random / seeded map generation
        • Fog of war
        • Objectives with capture radius
        • Dynamic danger zones (explosion propagation)
        • Serialisation to JSON-compatible dict for API responses
    """

    def __init__(
        self,
        grid_size: int = 20,
        num_obstacles: int = 40,
        num_objectives: int = 3,
        seed: Optional[int] = None,
    ):
        self.grid_size     = grid_size
        self.num_obstacles = num_obstacles
        self.num_objectives= num_objectives
        self.seed          = seed
        self.rng           = random.Random(seed)
        self.np_rng        = np.random.default_rng(seed)

        self.grid: List[List[GridCell]] = []
        self.objectives: List[Dict]    = []  # [{row, col, captured_by}]
        self.danger_zones: List[Dict]  = []  # [{row, col, radius, ttl}]

        self.step_count = 0
        self.reset()

    # ─────────────────────────────────────────
    # Reset / Initialisation
    # ─────────────────────────────────────────
    def reset(self) -> Dict:
        """Reset the battlefield to initial state."""
        self.step_count = 0
        self.danger_zones.clear()

        # Build fresh empty grid
        self.grid = [
            [GridCell() for _ in range(self.grid_size)]
            for _ in range(self.grid_size)
        ]

        self._place_obstacles()
        self._place_objectives()
        return self.serialize()

    def _place_obstacles(self):
        """Scatter obstacles, ensuring borders and corners stay clear."""
        placed = 0
        attempts = 0
        while placed < self.num_obstacles and attempts < self.num_obstacles * 10:
            r = self.rng.randint(1, self.grid_size - 2)
            c = self.rng.randint(1, self.grid_size - 2)
            if self.grid[r][c].cell_type == CELL_EMPTY:
                self.grid[r][c].cell_type = CELL_OBSTACLE
                placed += 1
            attempts += 1

    def _place_objectives(self):
        """Place objective capture points in open cells."""
        self.objectives.clear()
        placed = 0
        while placed < self.num_objectives:
            r = self.rng.randint(2, self.grid_size - 3)
            c = self.rng.randint(2, self.grid_size - 3)
            if self.grid[r][c].cell_type == CELL_EMPTY:
                self.grid[r][c].cell_type = CELL_OBJECTIVE
                self.objectives.append({
                    "id": placed,
                    "row": r,
                    "col": c,
                    "captured_by": None,
                    "capture_progress": 0.0,
                })
                placed += 1

    # ─────────────────────────────────────────
    # Step Update
    # ─────────────────────────────────────────
    def step(self, agents: List) -> Dict:
        """
        Advance environment one tick.
        Updates danger zones, checks objectives, returns observation dict.
        """
        self.step_count += 1
        self._update_danger_zones()
        self._update_objective_capture(agents)

        # Randomly spawn new danger zone occasionally
        if self.rng.random() < 0.05:
            self._spawn_danger_zone()

        return self.serialize()

    def _update_danger_zones(self):
        """Decay danger zones and clear expired ones."""
        alive = []
        for dz in self.danger_zones:
            dz["ttl"] -= 1
            if dz["ttl"] > 0:
                alive.append(dz)
                # Update grid danger levels
                for dr in range(-dz["radius"], dz["radius"] + 1):
                    for dc in range(-dz["radius"], dz["radius"] + 1):
                        r, c = dz["row"] + dr, dz["col"] + dc
                        if 0 <= r < self.grid_size and 0 <= c < self.grid_size:
                            dist = (dr**2 + dc**2) ** 0.5
                            if dist <= dz["radius"]:
                                level = max(0.0, 1.0 - dist / dz["radius"])
                                self.grid[r][c].danger_level = min(
                                    1.0, self.grid[r][c].danger_level + level * 0.3
                                )
            else:
                # Clear residual danger
                for dr in range(-dz["radius"], dz["radius"] + 1):
                    for dc in range(-dz["radius"], dz["radius"] + 1):
                        r, c = dz["row"] + dr, dz["col"] + dc
                        if 0 <= r < self.grid_size and 0 <= c < self.grid_size:
                            self.grid[r][c].danger_level = max(
                                0.0, self.grid[r][c].danger_level - 0.2
                            )
        self.danger_zones = alive

    def _spawn_danger_zone(self):
        """Create a random explosion / fire zone."""
        r = self.rng.randint(2, self.grid_size - 3)
        c = self.rng.randint(2, self.grid_size - 3)
        self.danger_zones.append({
            "row": r,
            "col": c,
            "radius": self.rng.randint(1, 3),
            "ttl": self.rng.randint(5, 15),
        })

    def _update_objective_capture(self, agents: List):
        """Increment capture progress when agents stand on objectives."""
        for obj in self.objectives:
            if obj["captured_by"]:
                continue
            nearby = [
                a for a in agents
                if abs(a.row - obj["row"]) <= 1 and abs(a.col - obj["col"]) <= 1
                and a.alive
            ]
            if nearby:
                obj["capture_progress"] = min(1.0, obj["capture_progress"] + 0.1)
                if obj["capture_progress"] >= 1.0:
                    obj["captured_by"] = nearby[0].team
            else:
                obj["capture_progress"] = max(0.0, obj["capture_progress"] - 0.05)

    # ─────────────────────────────────────────
    # Observation helpers
    # ─────────────────────────────────────────
    def get_observation(self, row: int, col: int, vision_range: int = 4) -> np.ndarray:
        """
        Return local observation matrix centred on (row, col).
        Channels: [cell_type, danger_level]
        Shape: (2, 2*vision_range+1, 2*vision_range+1)
        """
        size = 2 * vision_range + 1
        obs = np.zeros((2, size, size), dtype=np.float32)
        for dr in range(-vision_range, vision_range + 1):
            for dc in range(-vision_range, vision_range + 1):
                r, c = row + dr, col + dc
                ri, ci = dr + vision_range, dc + vision_range
                if 0 <= r < self.grid_size and 0 <= c < self.grid_size:
                    cell = self.grid[r][c]
                    obs[0, ri, ci] = cell.cell_type / 5.0
                    obs[1, ri, ci] = cell.danger_level
                else:
                    obs[0, ri, ci] = CELL_OBSTACLE / 5.0  # treat out-of-bounds as wall
        return obs

    def is_passable(self, row: int, col: int) -> bool:
        """Return True if a cell can be walked into."""
        if not (0 <= row < self.grid_size and 0 <= col < self.grid_size):
            return False
        return self.grid[row][col].cell_type not in (CELL_OBSTACLE,)

    # ─────────────────────────────────────────
    # Serialisation
    # ─────────────────────────────────────────
    def serialize(self) -> Dict:
        """Convert full environment state to JSON-safe dict."""
        grid_data = []
        for r in range(self.grid_size):
            row_data = []
            for c in range(self.grid_size):
                cell = self.grid[r][c]
                row_data.append({
                    "type":    cell.cell_type,
                    "danger":  round(cell.danger_level, 2),
                    "visible": round(cell.visibility, 2),
                })
            grid_data.append(row_data)

        return {
            "grid_size":   self.grid_size,
            "step":        self.step_count,
            "grid":        grid_data,
            "objectives":  self.objectives,
            "danger_zones": self.danger_zones,
        }
