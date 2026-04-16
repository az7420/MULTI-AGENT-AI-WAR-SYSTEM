"""
mongo_client.py — Async MongoDB client for logging simulation data.

Collections:
  • episodes   — summary per episode
  • steps      — per-step snapshots (sampled, not every step)
  • agents     — agent final stats
"""

import os
from typing import Dict, Optional, List
from datetime import datetime

# Auto-load .env file
try:
    from dotenv import load_dotenv
    load_dotenv()
except ImportError:
    pass

# Motor is the async MongoDB driver for Python
try:
    from motor.motor_asyncio import AsyncIOMotorClient
    MONGO_AVAILABLE = True
except ImportError:
    MONGO_AVAILABLE = False

MONGO_URI = os.getenv("MONGO_URI", "mongodb://localhost:27017")
DB_NAME   = "mawar_db"   # Multi-Agent WAR


class MongoLogger:
    """Async logger that stores simulation data to MongoDB."""

    def __init__(self):
        self.client = None
        self.db     = None
        self.connected = False

    async def connect(self):
        if not MONGO_AVAILABLE:
            print("[MongoDB] motor not installed — logging disabled.")
            return
        try:
            self.client = AsyncIOMotorClient(MONGO_URI, serverSelectionTimeoutMS=3000)
            # Ping to verify connection
            await self.client.admin.command("ping")
            self.db        = self.client[DB_NAME]
            self.connected = True
            print(f"[MongoDB] Connected to {MONGO_URI}/{DB_NAME}")
        except Exception as e:
            print(f"[MongoDB] Connection failed: {e} — running without persistence.")

    async def log_episode(self, data: Dict):
        if not self.connected:
            return
        doc = {**data, "timestamp": datetime.utcnow()}
        await self.db.episodes.insert_one(doc)

    async def log_step(self, step_data: Dict, episode: int, step: int):
        """Only log every 10th step to avoid excessive DB writes."""
        if not self.connected or step % 10 != 0:
            return
        doc = {
            "episode":   episode,
            "step":      step,
            "metrics":   step_data.get("metrics"),
            "blue_dqn":  step_data.get("blue_dqn"),
            "red_dqn":   step_data.get("red_dqn"),
            "timestamp": datetime.utcnow(),
        }
        await self.db.steps.insert_one(doc)

    async def log_agent_stats(self, agents: List[Dict], episode: int):
        if not self.connected:
            return
        docs = [
            {**a, "episode": episode, "timestamp": datetime.utcnow()}
            for a in agents
        ]
        if docs:
            await self.db.agents.insert_many(docs)

    async def get_episode_history(self, limit: int = 20) -> List[Dict]:
        if not self.connected:
            return []
        cursor = self.db.episodes.find(
            {}, {"_id": 0}
        ).sort("timestamp", -1).limit(limit)
        return await cursor.to_list(length=limit)

    async def disconnect(self):
        if self.client:
            self.client.close()


# Singleton
mongo_logger = MongoLogger()
