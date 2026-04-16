/**
 * useSimStore.js — Zustand global state store
 *
 * Manages:
 *   • Simulation state (from WebSocket OR mock engine)
 *   • UI state (selected agent, heatmap toggle, panels)
 *   • Replay system (record + playback)
 *   • Control (speed, formation, agents config)
 *   • WebSocket lifecycle
 */

import { create } from 'zustand';
import { MockBattlefield } from '../utils/mockEngine.js';

const WS_URL = 'ws://localhost:8001/ws';
const MAX_REPLAY = 200;

// ── Initial config ──────────────────────────────────────────────────────────
const DEFAULT_CFG = {
  gridSize:      20,
  numBlueAgents: 5,
  numRedAgents:  5,
  numObstacles:  35,
  numObjectives: 3,
  maxSteps:      500,
  trainingMode:  true,
  formation:     'wedge',
  scenario:      'default',
};

// ── Store ────────────────────────────────────────────────────────────────────
const useSimStore = create((set, get) => ({
  // ── Sim state ─────────────────────────────────────────────────────────────
  simState:       null,
  isRunning:      false,
  isPaused:       false,
  config:         { ...DEFAULT_CFG },
  speed:          5,        // 1–10 ticks/sec

  // ── UI state ──────────────────────────────────────────────────────────────
  selectedAgentId: null,
  showHeatmap:     true,
  showFormations:  true,
  showMinimap:     true,
  activeTab:       'xai',   // 'xai' | 'stats' | 'agents'

  // ── WebSocket ─────────────────────────────────────────────────────────────
  wsStatus:   'disconnected',  // connected | connecting | disconnected
  useMock:    true,

  // ── Replay ───────────────────────────────────────────────────────────────
  replayHistory: [],
  replayFrame:   0,
  isReplaying:   false,

  // ── Internal refs (not reactive, just stored here for lifecycle) ──────────
  _ws:           null,
  _mock:         null,
  _tickTimer:    null,
  _replayTimer:  null,

  // ═══════════════════════════════════════════════════════════════════════════
  // Init
  // ═══════════════════════════════════════════════════════════════════════════
  init() {
    const { _tryWs } = get();
    _tryWs();
  },

  // ── Try WebSocket; fall back to mock ─────────────────────────────────────
  _tryWs() {
    set({ wsStatus: 'connecting' });
    const ws = new WebSocket(WS_URL);

    ws.onopen = () => {
      set({ wsStatus: 'connected', useMock: false, _ws: ws });
      ws.send(JSON.stringify({ action: 'start' }));
    };

    ws.onmessage = (e) => {
      try {
        const data = JSON.parse(e.data);
        get()._handleState(data);
      } catch {}
    };

    ws.onerror = () => {
      ws.close();
    };

    ws.onclose = () => {
      set({ wsStatus: 'disconnected', _ws: null });
      // Fall back to mock immediately
      if (!get().useMock || !get()._mock) {
        get()._startMock();
      }
    };

    set({ _ws: ws });
    // If not open within 3s, start mock
    setTimeout(() => {
      if (get().wsStatus !== 'connected') get()._startMock();
    }, 3000);
  },

  // ── Start mock simulation ─────────────────────────────────────────────────
  _startMock() {
    const { config, speed } = get();
    const mock = new MockBattlefield(config);
    set({ _mock: mock, useMock: true, wsStatus: 'mock', isRunning: false, isPaused: false });
    // Emit initial state
    get()._handleState(mock.getState());
  },

  // ── Handle incoming state ─────────────────────────────────────────────────
  _handleState(data) {
    const { replayHistory, isReplaying } = get();
    if (isReplaying) return;

    // Record for replay
    const newHistory = [...replayHistory, data].slice(-MAX_REPLAY);
    set({
      simState:      data,
      replayHistory: newHistory,
      replayFrame:   newHistory.length - 1,
    });
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // Simulation controls
  // ═══════════════════════════════════════════════════════════════════════════
  start() {
    const { _ws, useMock, _mock, _tickTimer, speed } = get();
    if (_tickTimer) clearInterval(_tickTimer);

    if (!useMock && _ws?.readyState === WebSocket.OPEN) {
      _ws.send(JSON.stringify({ action: 'start' }));
      set({ isRunning: true, isPaused: false });
      return;
    }

    // Mock loop
    if (!_mock) { get()._startMock(); return; }

    const interval = Math.max(50, 1000 / speed);
    const timer = setInterval(() => {
      const { _mock: m, isPaused, isReplaying } = get();
      if (!m || isPaused || isReplaying) return;

      const terminated = m.tick();
      const state = m.getState(terminated);
      get()._handleState(state);

      if (terminated) {
        setTimeout(() => {
          m.reset();
          get()._handleState(m.getState());
        }, 3000);
      }
    }, interval);

    set({ isRunning: true, isPaused: false, _tickTimer: timer });
  },

  stop() {
    const { _ws, useMock, _tickTimer } = get();
    if (_tickTimer) clearInterval(_tickTimer);
    if (!useMock) _ws?.send(JSON.stringify({ action: 'stop' }));
    set({ isRunning: false, isPaused: false, _tickTimer: null });
  },

  pause() {
    const { _ws, useMock, isPaused } = get();
    if (!useMock) _ws?.send(JSON.stringify({ action: 'pause' }));
    set({ isPaused: !isPaused });
  },

  reset(newConfig = {}) {
    const { _ws, useMock, _mock, _tickTimer, config } = get();
    if (_tickTimer) clearInterval(_tickTimer);

    const merged = { ...config, ...newConfig };
    set({ config: merged, isRunning: false, isPaused: false, _tickTimer: null, replayHistory: [] });

    if (!useMock && _ws?.readyState === WebSocket.OPEN) {
      _ws.send(JSON.stringify({ action: 'reset', config: merged }));
      return;
    }
    if (_mock) {
      _mock.reset(merged);
      get()._handleState(_mock.getState());
    } else {
      get()._startMock();
    }
  },

  setSpeed(speed) {
    const { isRunning } = get();
    set({ speed });
    if (isRunning) {
      get().stop();
      setTimeout(() => get().start(), 50);
    }
  },

  setFormation(formation) {
    const { _ws, useMock, config } = get();
    set({ config: { ...config, formation } });
    if (!useMock) _ws?.send(JSON.stringify({ action: 'formation', formation }));
  },

  setConfig(updates) {
    set(s => ({ config: { ...s.config, ...updates } }));
  },

  saveModels() {
    const { _ws, useMock } = get();
    if (!useMock) _ws?.send(JSON.stringify({ action: 'save' }));
  },

  loadModels() {
    const { _ws, useMock } = get();
    if (!useMock) _ws?.send(JSON.stringify({ action: 'load' }));
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // Replay
  // ═══════════════════════════════════════════════════════════════════════════
  startReplay() {
    const { replayHistory, _tickTimer, _replayTimer } = get();
    if (!replayHistory.length) return;
    if (_tickTimer)   clearInterval(_tickTimer);
    if (_replayTimer) clearInterval(_replayTimer);

    let frame = 0;
    set({ isReplaying: true, replayFrame: 0, isPaused: false });

    const timer = setInterval(() => {
      const { replayHistory: hist } = get();
      if (frame >= hist.length - 1) {
        get().stopReplay();
        return;
      }
      frame++;
      set({ replayFrame: frame, simState: hist[frame] });
    }, 120);

    set({ _replayTimer: timer });
  },

  stopReplay() {
    const { _replayTimer, replayHistory } = get();
    if (_replayTimer) clearInterval(_replayTimer);
    const latest = replayHistory[replayHistory.length - 1];
    set({ isReplaying: false, _replayTimer: null, simState: latest || null });
  },

  scrubReplay(frame) {
    const { replayHistory, isReplaying, _replayTimer } = get();
    if (_replayTimer) clearInterval(_replayTimer);
    const clamped = Math.max(0, Math.min(frame, replayHistory.length - 1));
    set({
      replayFrame: clamped,
      simState:    replayHistory[clamped] || null,
      _replayTimer: null,
    });
    // Resume if was replaying
    if (isReplaying) get().startReplay();
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // UI actions
  // ═══════════════════════════════════════════════════════════════════════════
  selectAgent:     (id)  => set({ selectedAgentId: id }),
  clearSelection:  ()    => set({ selectedAgentId: null }),
  toggleHeatmap:   ()    => set(s => ({ showHeatmap: !s.showHeatmap })),
  toggleFormations:()    => set(s => ({ showFormations: !s.showFormations })),
  toggleMinimap:   ()    => set(s => ({ showMinimap: !s.showMinimap })),
  setActiveTab:    (tab) => set({ activeTab: tab }),
}));

export default useSimStore;
