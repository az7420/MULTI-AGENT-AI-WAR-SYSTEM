"""
simulation.py — REST API routes for simulation control.
Updated to use FastAPI Depends for engine injection.
"""

from fastapi import APIRouter, Depends
from pydantic import BaseModel
from typing import Optional, Dict

from api.deps import get_engine
from simulation.game_engine import GameEngine

router = APIRouter(prefix="/api/simulation", tags=["Simulation"])


# ──────────────────────────────────────────────
# Request schemas
# ──────────────────────────────────────────────
class SimConfig(BaseModel):
    grid_size:       Optional[int]  = 20
    num_blue_agents: Optional[int]  = 5
    num_red_agents:  Optional[int]  = 5
    num_obstacles:   Optional[int]  = 40
    num_objectives:  Optional[int]  = 3
    training_mode:   Optional[bool] = True
    formation:       Optional[str]  = "wedge"
    seed:            Optional[int]  = 42
    max_steps:       Optional[int]  = 500


class FormationRequest(BaseModel):
    formation: str   # line | wedge | circle | spread


# ──────────────────────────────────────────────
# Routes
# ──────────────────────────────────────────────
@router.post("/start")
async def start_simulation(engine: GameEngine = Depends(get_engine)) -> Dict:
    """Start the simulation loop."""
    engine.start()
    return {"status": "started", "episode": engine.episode}


@router.post("/stop")
async def stop_simulation(engine: GameEngine = Depends(get_engine)) -> Dict:
    engine.stop()
    return {"status": "stopped"}


@router.post("/pause")
async def pause_simulation(engine: GameEngine = Depends(get_engine)) -> Dict:
    engine.pause()
    return {"status": "paused" if engine.paused else "resumed"}


@router.post("/reset")
async def reset_simulation(
    config: Optional[SimConfig] = None,
    engine: GameEngine = Depends(get_engine),
) -> Dict:
    engine.reset(config.model_dump(exclude_none=True) if config else None)
    return {"status": "reset", "episode": engine.episode}


@router.get("/state")
async def get_state(engine: GameEngine = Depends(get_engine)) -> Dict:
    """Return current state snapshot (REST fallback for WebSocket)."""
    return engine._build_state()


@router.post("/formation")
async def set_formation(
    body: FormationRequest,
    engine: GameEngine = Depends(get_engine),
) -> Dict:
    engine.set_formation(body.formation)
    return {"status": "ok", "formation": body.formation}


@router.post("/save")
async def save_models(engine: GameEngine = Depends(get_engine)) -> Dict:
    paths = engine.save_models()
    return {"status": "saved", "paths": paths}


@router.post("/load")
async def load_models(engine: GameEngine = Depends(get_engine)) -> Dict:
    result = engine.load_models()
    return {"status": "loaded", "result": result}


@router.get("/history")
async def get_history() -> Dict:
    from database.mongo_client import mongo_logger
    history = await mongo_logger.get_episode_history(20)
    return {"history": history}
