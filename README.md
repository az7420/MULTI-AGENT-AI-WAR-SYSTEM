# 🎖️ MAWAR — Multi-Agent AI War Strategy System

> Real-time intelligent warfare simulation platform with Deep Reinforcement Learning, Swarm Intelligence, and Explainable AI.

---

## 🗂️ Project Structure

```
MULTI_AGENT_WAR_ANTI/
├── backend/                     # Python FastAPI server
│   ├── main.py                  # App entry point + WebSocket
│   ├── requirements.txt
│   ├── api/
│   │   ├── deps.py              # FastAPI dependency injection
│   │   ├── websocket.py         # WebSocket connection manager
│   │   └── routes/
│   │       ├── simulation.py    # Simulation control routes
│   │       └── agents.py        # Agent data routes
│   ├── ai/
│   │   ├── dqn_agent.py         # Dueling Double DQN + XAI
│   │   ├── neural_net.py        # PyTorch networks
│   │   └── replay_buffer.py     # Experience replay / PER
│   ├── simulation/
│   │   ├── environment.py       # 2D Grid battlefield
│   │   ├── agent.py             # Agent class (roles, actions)
│   │   ├── swarm.py             # Swarm intelligence controller
│   │   └── game_engine.py       # Main simulation orchestrator
│   ├── xai/
│   │   └── explainer.py         # XAI decision explainer
│   └── database/
│       └── mongo_client.py      # Async MongoDB logger
│
├── frontend/                    # React + Tailwind CSS
│   ├── index.html
│   ├── vite.config.js
│   ├── tailwind.config.js
│   └── src/
│       ├── main.jsx
│       ├── App.jsx              # Root layout
│       ├── index.css            # Global styles + animations
│       ├── hooks/
│       │   └── useWebSocket.js  # Auto-reconnect WS hook
│       └── components/
│           ├── BattlefieldGrid.jsx   # 2D grid visualiser
│           ├── ControlPanel.jsx      # Start/Stop/Config controls
│           ├── XAIPanel.jsx          # Explainable AI panel
│           ├── AgentPanel.jsx        # Agent status list
│           ├── MetricsDashboard.jsx  # Live charts + KPIs
│           └── SwarmPanel.jsx        # Swarm formation display
│
└── README.md
```

---

## ⚙️ Prerequisites

| Requirement | Version |
|-------------|---------|
| Python      | 3.10+   |
| Node.js     | 18+     |
| npm         | 9+      |
| MongoDB     | 6+ (optional) |

---

## 🚀 Installation & Run

### 1. Clone / Navigate to project

```bash
cd d:\MULTI_AGENT_WAR_ANTI
```

### 2. Backend Setup

```bash
cd backend

# Create virtual environment
python -m venv venv

# Activate (Windows)
venv\Scripts\activate

# Install dependencies
pip install -r requirements.txt

# Start the server
python -m uvicorn main:app --host 0.0.0.0 --port 8000 --reload
```

> **MongoDB is optional.** The system runs without it; data is only not persisted.

### 3. Frontend Setup

```bash
cd frontend

# Install packages
npm install

# Start dev server
npm run dev
```

Open **http://localhost:3000** in your browser.

---

## 🎮 Using the System

### Controls
| Button | Action |
|--------|--------|
| **Start** | Begin simulation loop |
| **Pause** | Freeze / unfreeze simulation |
| **Stop** | Halt simulation |
| **Reset** | New episode with current config |

### Formations (Blue Team)
- **Wedge** — Offensive V-shape, leader at tip
- **Line** — Horizontal sweep formation
- **Circle** — Defensive perimeter
- **Spread** — Maximum coverage

### Training Mode
Toggle **Training Mode** ON/OFF to switch between:
- **Training**: DQN learns from each step (epsilon-greedy exploration)
- **Testing**: Greedy exploitation of learned policy

### Save / Load Models
- **Save**: Persists DQN weights to `backend/checkpoints/`
- **Load**: Resumes from saved checkpoint

---

## 🧠 AI Architecture

### Deep Q-Network (Dueling Double DQN)
- **State**: Local vision grid (observation window) flattened to vector
- **Actions**: 8 discrete — Move×4, Attack, Defend, Communicate, Heal
- **Network**: Dueling architecture (V + A streams)
- **Training**: Double DQN with SmoothL1 loss, gradient clipping
- **Buffer**: Uniform experience replay (20K transitions)
- **Epsilon**: Exponential annealing 1.0 → 0.05 over 2000 steps

### Multi-Agent Setup
- **Blue Team**: One shared DQN policy (centralised training, decentralised execution)
- **Red Team**: Separate DQN (adversarial opponent)

### Swarm Intelligence
- **Leader election**: Role-based (LEADER role) or highest-health fallback
- **Formation movement**: Wedge, Line, Circle, Spread
- **Dynamic promotion**: If leader dies, best follower becomes leader
- **Role behaviour**: Leaders attack/move to objectives; Medics heal; Scouts flank

### XAI (Explainable AI)
For every agent decision, the system records:
- ✅ Chosen action + Q-value
- 📊 Q-values for all 8 actions
- 🎯 Confidence score (softmax probability)
- ❌ Top-3 rejected actions with "why not" reasoning
- 📝 Natural-language narrative

---

## 🌐 API Reference

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/ws` | WS | Real-time simulation stream |
| `/api/simulation/start` | POST | Start simulation |
| `/api/simulation/stop` | POST | Stop simulation |
| `/api/simulation/pause` | POST | Pause/resume |
| `/api/simulation/reset` | POST | Reset with config |
| `/api/simulation/state` | GET | Current state snapshot |
| `/api/simulation/formation` | POST | Change formation |
| `/api/simulation/save` | POST | Save DQN models |
| `/api/simulation/load` | POST | Load DQN models |
| `/api/agents/` | GET | All agents |
| `/api/agents/{id}` | GET | Single agent |
| `/api/agents/{id}/xai` | GET | Agent XAI explanation |
| `/api/agents/metrics/summary` | GET | Team metrics |
| `/health` | GET | Health check |

### WebSocket Control Messages (Frontend → Backend)
```json
{ "action": "start" }
{ "action": "pause" }
{ "action": "stop" }
{ "action": "reset", "config": { "grid_size": 20, "num_blue_agents": 5 } }
{ "action": "formation", "formation": "wedge" }
{ "action": "save" }
{ "action": "load" }
```

---

## 📊 Sample Test Scenario

```python
# Default config (in backend/simulation/game_engine.py)
DEFAULT_CONFIG = {
    "grid_size":        20,   # 20×20 grid
    "num_obstacles":    40,   # Random obstacles
    "num_objectives":   3,    # Capture points
    "num_blue_agents":  5,    # 1 Leader + 3 Soldiers + 1 Medic
    "num_red_agents":   5,    # Same structure
    "vision_range":     4,    # Agent sight radius
    "max_steps":        500,  # Episode length
    "training_mode":    True, # DQN learning ON
    "formation":        "wedge",
    "seed":             42,
}
```

**Win conditions:**
- Eliminate all enemy agents → Team wins
- Capture all objectives → Objectives win
- Timeout → Draw

---

## 🔥 Standout Features

### 1. Explainable AI (XAI Layer)
Every agent action comes with:
- Q-value bars for all 8 actions
- Confidence score + colour-coded label (LOW/MEDIUM/HIGH)
- Natural language: "Agent is well-trained, 2 enemies nearby, health 80% — chose Attack"
- Top-3 alternatives with reasons they were rejected

### 2. Swarm Intelligence + Leader-Follower
- Hierarchical structure: Leader plans, Followers execute
- Dynamic leader election if current leader dies
- Formation movement: Wedge/Line/Circle/Spread
- Medic agents automatically seek wounded allies

---

## 🗃️ MongoDB Collections (optional)

| Collection | Contents |
|------------|----------|
| `episodes` | Episode summary: result, steps, rewards, DQN stats |
| `steps`    | Per-step metrics (sampled every 10 steps) |
| `agents`   | Final agent stats per episode |

Set `MONGO_URI` environment variable to point to your instance:
```
MONGO_URI=mongodb://localhost:27017
```

---

## 🎓 Academic Context

This project demonstrates:
- **Multi-Agent Reinforcement Learning (MARL)**: Shared policy, adversarial agents
- **Deep Q-Network (DQN)**: Neural Q-function approximation
- **Dueling Architecture**: Separate value/advantage estimation
- **Double DQN**: Reduces overestimation bias
- **Experience Replay**: Breaks temporal correlation
- **Swarm Intelligence**: Boid-inspired coordination
- **Game Theory**: Zero-sum adversarial competition
- **XAI**: Policy interpretability without retraining

---

*Built for B.Tech Final Year Project — Multi-Agent AI War Strategy System*
