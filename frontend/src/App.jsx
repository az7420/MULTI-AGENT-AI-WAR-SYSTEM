/**
 * App.jsx — MAWAR v3 — 3D Immersive Layout
 *
 * ┌──────────────────────────────────────────────────────────┐
 * │                        TOP BAR                           │
 * ├──────────┬───────────────────────────────┬──────────────┤
 * │ Controls │                               │  XAI Insight │
 * │          │   3D BATTLEFIELD CANVAS       │  Live Stats  │
 * │          │   (Three.js, full-height)     │  Agents      │
 * ├──────────┴───────────────────────────────┴──────────────┤
 * │                   REPLAY TIMELINE                        │
 * └──────────────────────────────────────────────────────────┘
 */

import React, { useEffect } from 'react';
import TopBar             from './components/TopBar.jsx';
import Battlefield3D      from './components/Battlefield3D.jsx';
import ControlPanel       from './components/ControlPanel.jsx';
import XAIInsightPanel    from './components/XAIInsightPanel.jsx';
import LiveStatsDashboard from './components/LiveStatsDashboard.jsx';
import ReplayTimeline     from './components/ReplayTimeline.jsx';
import AgentDetailModal   from './components/AgentDetailModal.jsx';
import useSimStore        from './store/useSimStore.js';

export default function App() {
  const init  = useSimStore(s => s.init);
  const start = useSimStore(s => s.start);

  useEffect(() => {
    init();
    setTimeout(() => start(), 1200);
  }, []);

  return (
    <div className="h-screen flex flex-col overflow-hidden bg-[#020408]">
      {/* ── Top bar ── */}
      <TopBar />

      {/* ── Main area ── */}
      <div className="flex-1 flex gap-2 p-2 overflow-hidden min-h-0">

        {/* LEFT — Controls */}
        <div className="w-[215px] flex-shrink-0 overflow-y-auto">
          <ControlPanel />
        </div>

        {/* CENTER — 3D Battlefield (hero) */}
        <div className="flex-1 relative rounded-xl overflow-hidden glass"
          style={{ border: '1px solid rgba(0,212,255,0.12)' }}>

          {/* Full-size 3D canvas */}
          <Battlefield3D />

          {/* Agent detail modal overlaid on 3D scene */}
          <div className="absolute inset-0 pointer-events-none">
            <AgentDetailModal />
          </div>

          {/* Corner HUD overlays */}
          <div className="absolute bottom-3 right-3 pointer-events-none">
            <CameraHint />
          </div>
        </div>

        {/* RIGHT — XAI + Stats */}
        <div className="w-[280px] flex-shrink-0 flex flex-col gap-2 overflow-hidden">
          <div className="flex-[45] min-h-0">
            <XAIInsightPanel />
          </div>
          <div className="flex-[55] min-h-0">
            <LiveStatsDashboard />
          </div>
        </div>
      </div>

      {/* ── Replay timeline ── */}
      <ReplayTimeline />
    </div>
  );
}

// Small camera control hint overlay
function CameraHint() {
  return (
    <div style={{
      background: 'rgba(5,12,28,0.75)',
      border: '1px solid rgba(0,212,255,0.15)',
      borderRadius: 8,
      padding: '6px 10px',
      fontSize: 9,
      fontFamily: 'monospace',
      color: '#475569',
      lineHeight: 1.7,
    }}>
      🖱 Drag — Rotate &nbsp;|&nbsp; Scroll — Zoom &nbsp;|&nbsp; Click agent — Track
    </div>
  );
}
