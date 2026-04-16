"""
agents.py — Agent-specific REST routes.
Updated to use FastAPI Depends for engine injection.
"""

from fastapi import APIRouter, HTTPException, Depends
from typing import Dict

from api.deps import get_engine
from simulation.game_engine import GameEngine

router = APIRouter(prefix="/api/agents", tags=["Agents"])


@router.get("/")
async def list_agents(engine: GameEngine = Depends(get_engine)) -> Dict:
    """Return all agents with current stats."""
    return {"agents": [a.serialize() for a in engine.agents]}


@router.get("/metrics/summary")
async def metrics_summary(engine: GameEngine = Depends(get_engine)) -> Dict:
    """Return aggregated metrics across all agents."""
    blue = [a for a in engine.agents if a.team.value == "blue"]
    red  = [a for a in engine.agents if a.team.value == "red"]
    return {
        "blue": {
            "alive":        sum(1 for a in blue if a.alive),
            "total":        len(blue),
            "total_kills":  sum(a.kills for a in blue),
            "avg_health":   round(
                sum(a.health for a in blue if a.alive) / max(1, sum(1 for a in blue if a.alive)), 1
            ),
            "total_reward": round(sum(a.total_reward for a in blue), 2),
        },
        "red": {
            "alive":        sum(1 for a in red if a.alive),
            "total":        len(red),
            "total_kills":  sum(a.kills for a in red),
            "avg_health":   round(
                sum(a.health for a in red if a.alive) / max(1, sum(1 for a in red if a.alive)), 1
            ),
            "total_reward": round(sum(a.total_reward for a in red), 2),
        },
    }


@router.get("/{agent_id}")
async def get_agent(
    agent_id: int,
    engine: GameEngine = Depends(get_engine),
) -> Dict:
    """Return a specific agent's full state."""
    agent = next((a for a in engine.agents if a.id == agent_id), None)
    if not agent:
        raise HTTPException(status_code=404, detail=f"Agent {agent_id} not found")
    return agent.serialize()


@router.get("/{agent_id}/xai")
async def get_agent_xai(
    agent_id: int,
    engine: GameEngine = Depends(get_engine),
) -> Dict:
    """Return XAI explanation for an agent's last decision."""
    agent = next((a for a in engine.agents if a.id == agent_id), None)
    if not agent:
        raise HTTPException(status_code=404, detail=f"Agent {agent_id} not found")

    from xai.explainer import explain_decision
    import math
    enemies_nearby = sum(
        1 for a in engine.agents
        if a.team != agent.team and a.alive
        and math.dist((agent.row, agent.col), (a.row, a.col)) <= 3
    )
    explanation = explain_decision(
        agent_id       = agent.id,
        role           = agent.role.value,
        xai_raw        = agent.xai,
        env_context    = {},
        nearby_enemies = enemies_nearby,
        health_pct     = agent.health / agent.max_health if agent.max_health > 0 else 0,
    )
    return explanation
