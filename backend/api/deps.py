"""
Fix: routes need to access app.state.engine via the request object.
This file provides a helper dependency.
"""
from fastapi import Request
from simulation.game_engine import GameEngine


def get_engine(request: Request) -> GameEngine:
    return request.app.state.engine
