"""
websocket.py — WebSocket endpoint for real-time simulation streaming.

Streams simulation state at ~10 FPS to all connected frontend clients.
"""

import asyncio
import json
from typing import Set
from fastapi import WebSocket, WebSocketDisconnect


class ConnectionManager:
    """Manages all active WebSocket connections."""

    def __init__(self):
        self.active: Set[WebSocket] = set()

    async def connect(self, ws: WebSocket):
        await ws.accept()
        self.active.add(ws)

    def disconnect(self, ws: WebSocket):
        self.active.discard(ws)

    async def broadcast(self, data: dict):
        """Send JSON to all connected clients. Removes stale connections."""
        if not self.active:
            return
        payload = json.dumps(data, default=str)
        dead = set()
        for ws in self.active:
            try:
                await ws.send_text(payload)
            except Exception:
                dead.add(ws)
        for ws in dead:
            self.active.discard(ws)

    @property
    def count(self) -> int:
        return len(self.active)


# Global singleton
manager = ConnectionManager()
