"""
main.py — FastAPI Application Entry Point

Handles:
  • App lifespan (startup/shutdown)
  • CORS for React frontend
  • WebSocket endpoint for real-time state streaming
  • REST route registration
  • Background simulation loop task
"""

import asyncio
import sys
import os

# Allow sibling imports
sys.path.insert(0, os.path.dirname(__file__))

from fastapi import FastAPI, WebSocket, WebSocketDisconnect, Request
from fastapi.middleware.cors import CORSMiddleware
from contextlib import asynccontextmanager

from simulation.game_engine import GameEngine, DEFAULT_CONFIG
from api.websocket import manager
from api.routes.simulation import router as sim_router
from api.routes.agents import router as agent_router
from database.mongo_client import mongo_logger


# ──────────────────────────────────────────────
# App Lifespan
# ──────────────────────────────────────────────
@asynccontextmanager
async def lifespan(app: FastAPI):
    """Startup: connect DB and launch simulation loop task."""
    await mongo_logger.connect()

    engine = GameEngine(DEFAULT_CONFIG)
    app.state.engine = engine
    app.state.sim_task = asyncio.create_task(_simulation_loop(app))

    yield

    # Shutdown
    app.state.sim_task.cancel()
    await mongo_logger.disconnect()


async def _simulation_loop(app: FastAPI):
    """
    Background coroutine that advances simulation at ~10 steps/sec
    and broadcasts state over WebSocket.
    """
    engine: GameEngine = app.state.engine
    TICK_RATE = 0.1   # 100ms per tick → 10 Hz

    while True:
        try:
            state = engine.step()
            if manager.count > 0:
                await manager.broadcast(state)

            # Persist to MongoDB
            await mongo_logger.log_step(state, engine.episode, engine.step_count)

            # On termination, log episode and auto-reset after 3 s
            if state.get("terminated"):
                await mongo_logger.log_episode({
                    "episode":    engine.episode,
                    "result":     state["terminated"],
                    "steps":      engine.step_count,
                    "metrics":    state["metrics"],
                    "blue_dqn":   state["blue_dqn"],
                    "red_dqn":    state["red_dqn"],
                })
                await mongo_logger.log_agent_stats(
                    [a.serialize() for a in engine.agents], engine.episode
                )
                await asyncio.sleep(3)
                engine.reset()
                engine.start()

            await asyncio.sleep(TICK_RATE)

        except asyncio.CancelledError:
            break
        except Exception as e:
            print(f"[SimLoop] Error: {e}")
            await asyncio.sleep(1)


# ──────────────────────────────────────────────
# App
# ──────────────────────────────────────────────
app = FastAPI(
    title="Multi-Agent AI War Strategy System",
    version="1.0.0",
    description="Real-time MARL battlefield simulation with XAI and Swarm Intelligence",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Register routers — pass request so routes can access app.state
@app.middleware("http")
async def inject_request(request: Request, call_next):
    return await call_next(request)

app.include_router(sim_router)
app.include_router(agent_router)


# ──────────────────────────────────────────────
# WebSocket endpoint
# ──────────────────────────────────────────────
@app.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket):
    await manager.connect(websocket)
    engine: GameEngine = websocket.app.state.engine
    try:
        # Send immediate state on connect
        await websocket.send_json(engine._build_state())
        while True:
            # Listen for control messages from frontend
            data = await websocket.receive_json()
            action = data.get("action")
            if   action == "start":     engine.start()
            elif action == "stop":      engine.stop()
            elif action == "pause":     engine.pause()
            elif action == "reset":     engine.reset(data.get("config"))
            elif action == "formation": engine.set_formation(data.get("formation", "wedge"))
            elif action == "save":      engine.save_models()
            elif action == "load":      engine.load_models()
    except WebSocketDisconnect:
        manager.disconnect(websocket)
    except Exception as e:
        print(f"[WS] Error: {e}")
        manager.disconnect(websocket)


# ──────────────────────────────────────────────
# Health check
# ──────────────────────────────────────────────
@app.get("/health")
async def health():
    return {
        "status":    "ok",
        "clients":   manager.count,
        "ws_clients": manager.count,
    }


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=False)
