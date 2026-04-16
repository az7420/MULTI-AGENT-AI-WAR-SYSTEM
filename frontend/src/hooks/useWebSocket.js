/**
 * useWebSocket.js — WebSocket hook for real-time simulation state.
 *
 * Features:
 *   • Auto-reconnect with exponential backoff
 *   • Control message sending (start/stop/pause/reset/formation)
 *   • Connection status tracking
 */

import { useState, useEffect, useRef, useCallback } from "react";

const WS_URL = "ws://localhost:8001/ws";
const MAX_RECONNECT_DELAY = 8000;

export function useWebSocket() {
  const [state, setState]   = useState(null);
  const [status, setStatus] = useState("disconnected"); // connected | connecting | disconnected
  const wsRef               = useRef(null);
  const reconnectDelay      = useRef(1000);
  const reconnectTimer      = useRef(null);

  const connect = useCallback(() => {
    if (wsRef.current?.readyState === WebSocket.OPEN) return;

    setStatus("connecting");
    const ws = new WebSocket(WS_URL);
    wsRef.current = ws;

    ws.onopen = () => {
      setStatus("connected");
      reconnectDelay.current = 1000;
    };

    ws.onmessage = (evt) => {
      try {
        const data = JSON.parse(evt.data);
        setState(data);
      } catch (err) {
        console.warn("[WS] Failed to parse message:", err);
      }
    };

    ws.onclose = () => {
      setStatus("disconnected");
      // Exponential backoff reconnect
      reconnectTimer.current = setTimeout(() => {
        reconnectDelay.current = Math.min(
          reconnectDelay.current * 2,
          MAX_RECONNECT_DELAY
        );
        connect();
      }, reconnectDelay.current);
    };

    ws.onerror = () => {
      ws.close();
    };
  }, []);

  useEffect(() => {
    connect();
    return () => {
      clearTimeout(reconnectTimer.current);
      wsRef.current?.close();
    };
  }, [connect]);

  /** Send a control message to the backend. */
  const send = useCallback((action, extra = {}) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ action, ...extra }));
    }
  }, []);

  return { state, status, send };
}
