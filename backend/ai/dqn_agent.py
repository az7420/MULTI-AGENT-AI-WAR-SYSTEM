"""
dqn_agent.py — Deep Q-Network Agent with XAI integration.

Features:
  • Epsilon-greedy policy with annealing
  • Target network soft-updates
  • Double DQN via target network
  • Full XAI explanation after every decision
  • Save / load checkpoint
"""

import math
import random
import os
import numpy as np
import torch
import torch.nn as nn
import torch.optim as optim
from typing import Dict, List, Optional, Tuple

from ai.neural_net import DuelingDQN
from ai.replay_buffer import ReplayBuffer
from simulation.agent import NUM_ACTIONS, ACTION_NAMES


# ──────────────────────────────────────────────
# Hyperparameters
# ──────────────────────────────────────────────
GAMMA         = 0.99   # Discount factor
LR            = 1e-3   # Learning rate
BATCH_SIZE    = 64
BUFFER_SIZE   = 20_000
TARGET_UPDATE = 200    # Steps between target-net sync
EPS_START     = 1.0
EPS_END       = 0.05
EPS_DECAY     = 2000   # Steps to decay epsilon
HIDDEN_DIM    = 256


class DQNAgent:
    """
    Shared DQN policy used by all agents of the same team.
    (Each team has its own DQNAgent; agents share weights.)
    """

    def __init__(
        self,
        obs_dim:     int,
        num_actions: int = NUM_ACTIONS,
        device:      str = "cpu",
        checkpoint_dir: str = "./checkpoints",
    ):
        self.obs_dim    = obs_dim
        self.num_actions= num_actions
        self.device     = torch.device(device)
        self.checkpoint_dir = checkpoint_dir

        # Online + Target networks (Double DQN)
        self.online_net = DuelingDQN(obs_dim, num_actions, HIDDEN_DIM).to(self.device)
        self.target_net = DuelingDQN(obs_dim, num_actions, HIDDEN_DIM).to(self.device)
        self.target_net.load_state_dict(self.online_net.state_dict())
        self.target_net.eval()

        self.optimizer = optim.Adam(self.online_net.parameters(), lr=LR)
        self.buffer    = ReplayBuffer(BUFFER_SIZE)

        self.steps_done = 0
        self.epsilon    = EPS_START
        self.losses: List[float] = []
        self.training_mode = True

    # ─────────────────────────────────────────
    # Action Selection
    # ─────────────────────────────────────────
    def select_action(
        self,
        obs: np.ndarray,
        swarm_hint: Optional[int] = None,
    ) -> Tuple[int, Dict]:
        """
        Epsilon-greedy action selection with XAI metadata.

        Returns:
            (chosen_action, xai_dict)
        """
        self.epsilon = EPS_END + (EPS_START - EPS_END) * math.exp(
            -self.steps_done / EPS_DECAY
        )
        self.steps_done += 1

        with torch.no_grad():
            obs_t  = torch.tensor(obs, dtype=torch.float32).unsqueeze(0).to(self.device)
            q_vals = self.online_net(obs_t).squeeze(0).cpu().numpy()

        if self.training_mode and random.random() < self.epsilon:
            # Exploration: random action (swarm hint preferred)
            if swarm_hint is not None and random.random() < 0.4:
                action = swarm_hint
                reason = f"Swarm hint (explore): {ACTION_NAMES[action]}"
            else:
                action = random.randrange(self.num_actions)
                reason = f"Random exploration (ε={self.epsilon:.3f})"
        else:
            action = int(np.argmax(q_vals))
            reason = f"Best Q-value: {q_vals[action]:.3f} for {ACTION_NAMES[action]}"

        xai = self._build_xai(q_vals, action, reason)
        return action, xai

    def _build_xai(self, q_vals: np.ndarray, chosen: int, reason: str) -> Dict:
        """Build Explainable-AI metadata dictionary."""
        sorted_actions = sorted(
            range(self.num_actions), key=lambda i: q_vals[i], reverse=True
        )
        # Softmax for confidence
        exp_q = np.exp(q_vals - q_vals.max())
        probs  = exp_q / exp_q.sum()
        confidence = float(probs[chosen])

        top_rejected = [
            {
                "action": i,
                "name":   ACTION_NAMES[i],
                "q":      round(float(q_vals[i]), 3),
                "prob":   round(float(probs[i]), 3),
            }
            for i in sorted_actions if i != chosen
        ][:3]   # Top-3 rejected actions

        return {
            "chosen_action": chosen,
            "action_name":   ACTION_NAMES[chosen],
            "q_values":      [round(float(v), 3) for v in q_vals],
            "confidence":    round(confidence, 3),
            "top_rejected":  top_rejected,
            "reason":        reason,
            "epsilon":       round(self.epsilon, 4),
        }

    # ─────────────────────────────────────────
    # Training
    # ─────────────────────────────────────────
    def store_transition(
        self,
        obs:       np.ndarray,
        action:    int,
        reward:    float,
        next_obs:  np.ndarray,
        done:      bool,
    ):
        self.buffer.push(obs, action, reward, next_obs, done)

    def train_step(self) -> Optional[float]:
        """
        Sample a mini-batch and perform one gradient update.
        Returns loss value or None if buffer too small.
        """
        if len(self.buffer) < BATCH_SIZE:
            return None

        states, actions, rewards, next_states, dones = self.buffer.sample(BATCH_SIZE)

        states      = torch.tensor(states,      device=self.device)
        actions     = torch.tensor(actions,     device=self.device).unsqueeze(1)
        rewards     = torch.tensor(rewards,     device=self.device).unsqueeze(1)
        next_states = torch.tensor(next_states, device=self.device)
        dones       = torch.tensor(dones,       device=self.device).unsqueeze(1)

        # Current Q values
        current_q = self.online_net(states).gather(1, actions)

        # Double DQN: select action with online net, evaluate with target net
        with torch.no_grad():
            online_next_q  = self.online_net(next_states)
            best_actions   = online_next_q.argmax(dim=1, keepdim=True)
            target_next_q  = self.target_net(next_states).gather(1, best_actions)
            target_q       = rewards + GAMMA * target_next_q * (1 - dones)

        loss = nn.SmoothL1Loss()(current_q, target_q)

        self.optimizer.zero_grad()
        loss.backward()
        nn.utils.clip_grad_norm_(self.online_net.parameters(), 10.0)
        self.optimizer.step()

        # Sync target network
        if self.steps_done % TARGET_UPDATE == 0:
            self.target_net.load_state_dict(self.online_net.state_dict())

        loss_val = loss.item()
        self.losses.append(loss_val)
        return loss_val

    # ─────────────────────────────────────────
    # Checkpoint
    # ─────────────────────────────────────────
    def save(self, name: str = "dqn_checkpoint"):
        os.makedirs(self.checkpoint_dir, exist_ok=True)
        path = os.path.join(self.checkpoint_dir, f"{name}.pt")
        torch.save({
            "online": self.online_net.state_dict(),
            "target": self.target_net.state_dict(),
            "optim":  self.optimizer.state_dict(),
            "steps":  self.steps_done,
        }, path)
        return path

    def load(self, name: str = "dqn_checkpoint"):
        path = os.path.join(self.checkpoint_dir, f"{name}.pt")
        if not os.path.exists(path):
            return False
        ckpt = torch.load(path, map_location=self.device)
        self.online_net.load_state_dict(ckpt["online"])
        self.target_net.load_state_dict(ckpt["target"])
        self.optimizer.load_state_dict(ckpt["optim"])
        self.steps_done = ckpt["steps"]
        return True

    # ─────────────────────────────────────────
    # Stats
    # ─────────────────────────────────────────
    def stats(self) -> Dict:
        avg_loss = float(np.mean(self.losses[-50:])) if self.losses else 0.0
        return {
            "steps_done":  self.steps_done,
            "epsilon":     round(self.epsilon, 4),
            "buffer_size": len(self.buffer),
            "avg_loss_50": round(avg_loss, 5),
        }
