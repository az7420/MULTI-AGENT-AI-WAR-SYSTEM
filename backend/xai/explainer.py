"""
explainer.py — XAI (Explainable AI) Layer for War Decisions

Transforms raw DQN XAI metadata into human-readable, structured explanations
suitable for the frontend decision panel.

Produces:
  • Natural-language reason summary
  • Confidence rating (LOW / MEDIUM / HIGH)
  • Strategic context (what game-state influenced the choice)
  • Per-action colour-coded Q-value breakdown
"""

from typing import Dict, List, Optional


# Confidence thresholds
CONF_HIGH   = 0.60
CONF_MEDIUM = 0.35


def explain_decision(
    agent_id:    int,
    role:        str,
    xai_raw:     Dict,   # From DQNAgent._build_xai()
    env_context: Dict,   # Serialised environment snippet
    nearby_enemies: int,
    health_pct:  float,
) -> Dict:
    """
    Build a rich XAI explanation for one agent's last decision.

    Returns a dict consumed by the frontend XAI panel.
    """
    action_name  = xai_raw.get("action_name",  "Unknown")
    confidence   = xai_raw.get("confidence",    0.0)
    q_values     = xai_raw.get("q_values",      [])
    top_rejected = xai_raw.get("top_rejected",  [])
    epsilon      = xai_raw.get("epsilon",        1.0)
    reason_raw   = xai_raw.get("reason",         "")

    # ── Confidence label ──
    if confidence >= CONF_HIGH:
        conf_label = "HIGH"
        conf_color = "#22c55e"   # green
    elif confidence >= CONF_MEDIUM:
        conf_label = "MEDIUM"
        conf_color = "#f59e0b"   # amber
    else:
        conf_label = "LOW"
        conf_color = "#ef4444"   # red

    # ── Contextual narrative ──
    narrative_parts: List[str] = []

    if epsilon > 0.5:
        narrative_parts.append(
            f"Agent is in early training (ε={epsilon:.2f}), exploring randomly."
        )
    elif epsilon > 0.2:
        narrative_parts.append(
            f"Agent is mid-training (ε={epsilon:.2f}), balancing explore/exploit."
        )
    else:
        narrative_parts.append(
            f"Agent is well-trained (ε={epsilon:.2f}), mostly exploiting learned policy."
        )

    if nearby_enemies > 0:
        narrative_parts.append(f"{nearby_enemies} enemy/enemies in range — threat detected.")
    else:
        narrative_parts.append("No enemies in immediate range.")

    if health_pct < 0.3:
        narrative_parts.append(f"Health critical ({health_pct*100:.0f}%) — retreat/heal likely optimal.")
    elif health_pct < 0.6:
        narrative_parts.append(f"Health moderate ({health_pct*100:.0f}%) — cautious engagement.")
    else:
        narrative_parts.append(f"Health good ({health_pct*100:.0f}%) — offensive play viable.")

    narrative_parts.append(f"Chosen: **{action_name}** (Q={_best_q(q_values):.3f}).")

    # ── Q-value breakdown ──
    action_names = [
        "Move Up","Move Down","Move Left","Move Right",
        "Attack","Defend","Communicate","Heal"
    ]
    q_breakdown = []
    for i, q in enumerate(q_values):
        name = action_names[i] if i < len(action_names) else f"Action {i}"
        chosen_flag = (i == xai_raw.get("chosen_action"))
        q_breakdown.append({
            "action":  i,
            "name":    name,
            "q":       round(q, 3),
            "chosen":  chosen_flag,
            "color":   "#22c55e" if chosen_flag else ("#64748b" if q < 0 else "#60a5fa"),
        })
    q_breakdown.sort(key=lambda x: x["q"], reverse=True)

    # ── Rejected top alternatives ──
    rejected_summary = []
    for item in top_rejected:
        diff = _best_q(q_values) - item["q"]
        rejected_summary.append({
            "name": item["name"],
            "q":    item["q"],
            "margin": round(diff, 3),
            "note": _rejection_note(item["name"], diff),
        })

    return {
        "agent_id":       agent_id,
        "role":           role,
        "action_name":    action_name,
        "confidence":     round(confidence, 3),
        "conf_label":     conf_label,
        "conf_color":     conf_color,
        "narrative":      " ".join(narrative_parts),
        "q_breakdown":    q_breakdown,
        "top_rejected":   rejected_summary,
        "epsilon":        round(epsilon, 4),
        "raw_reason":     reason_raw,
    }


def _best_q(q_values: List[float]) -> float:
    return max(q_values) if q_values else 0.0


def _rejection_note(action_name: str, margin: float) -> str:
    """Short text explaining why an alternative was not chosen."""
    if margin < 0.05:
        return "Nearly tied — close call"
    if action_name in ("Attack",) and margin > 0.5:
        return "Lower expected return in current state"
    if action_name in ("Heal",) and margin > 0.3:
        return "Health not critical enough to prioritise"
    if action_name in ("Defend",):
        return "Passive option — less rewarding long-term"
    return f"Q margin {margin:.3f} below chosen action"
