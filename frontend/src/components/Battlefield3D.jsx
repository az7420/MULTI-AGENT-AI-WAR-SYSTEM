/**
 * Battlefield3D.jsx — Full 3D battlefield using React Three Fiber
 *
 * Features:
 *  • Stars / space background
 *  • Neon grid floor with glowing edges
 *  • Role-specific 3D agent meshes: Dodecahedron/Box/Cone/Cylinder
 *  • Spring-lerp smooth movement in 3D
 *  • Per-agent point lights + emissive glow
 *  • Billboard HP bars & labels above agents
 *  • Floating golden objective orbs with rotating rings
 *  • Red danger zone cylinders with flicker
 *  • Dashed formation lines (leader → followers)
 *  • Sparkle particle combat explosions
 *  • Bloom + Vignette post-processing
 *  • Orbit / zoom / pan camera controls
 *  • Click agent → camera smoothly tracks it
 *  • Auto-rotate in idle mode
 */

import React, {
  useRef, useState, useMemo, useEffect, Suspense, useCallback
} from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import {
  OrbitControls, Stars, Sparkles, Billboard,
  Text, Float, Line, Grid, Html
} from '@react-three/drei';
import { EffectComposer, Bloom, Vignette } from '@react-three/postprocessing';
import * as THREE from 'three';
import useSimStore from '../store/useSimStore.js';

// ── World constants ────────────────────────────────────────────────────────
const GRID = 20;
const HALF = GRID / 2;

// Grid (row, col) → Three.js world (x, y, z)
const w = (row, col, y = 0) => [col - HALF + 0.5, y, row - HALF + 0.5];
const wv = (row, col, y = 0) => new THREE.Vector3(col - HALF + 0.5, y, row - HALF + 0.5);

// Team colours
const TC = { blue: '#3b82f6', red: '#ef4444' };
const TE = { blue: '#1d4ed8', red: '#991b1b' };

// Role geometry lookup — created once
const GEO = {
  leader:  <dodecahedronGeometry args={[0.44]} />,
  soldier: <boxGeometry args={[0.56, 0.56, 0.56]} />,
  scout:   <coneGeometry args={[0.32, 0.78, 6]} />,
  medic:   <cylinderGeometry args={[0.26, 0.32, 0.68, 10]} />,
};

// ═══════════════════════════════════════════════════════════════════════════
// Root export — wraps the Canvas
// ═══════════════════════════════════════════════════════════════════════════
export default function Battlefield3D() {
  return (
    <div style={{ width: '100%', height: '100%', background: '#020408' }}>
      <Canvas
        camera={{ position: [0, 20, 16], fov: 48, near: 0.1, far: 500 }}
        gl={{
          antialias: true,
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.1,
        }}
        shadows
      >
        <Suspense fallback={null}>
          <BattleScene />
        </Suspense>

        <EffectComposer>
          <Bloom
            luminanceThreshold={0.18}
            luminanceSmoothing={0.9}
            intensity={1.6}
            mipmapBlur
          />
          <Vignette offset={0.4} darkness={0.65} />
        </EffectComposer>
      </Canvas>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════
// Main scene — reads Zustand store
// ═══════════════════════════════════════════════════════════════════════════
function BattleScene() {
  const simState   = useSimStore(s => s.simState);
  const showForm   = useSimStore(s => s.showFormations);
  const isRunning  = useSimStore(s => s.isRunning);

  const env     = simState?.env;
  const agents  = simState?.agents ?? [];
  const gs      = env?.grid_size ?? GRID;

  return (
    <>
      {/* ── Lighting ── */}
      <ambientLight intensity={0.06} color="#0a1628" />
      <directionalLight position={[10, 20, 5]}  intensity={0.25} color="#4488ff" castShadow />
      <directionalLight position={[-8, 12, -10]} intensity={0.15} color="#ff4422" />

      {/* ── Stars background ── */}
      <Stars radius={120} depth={60} count={4000} factor={3.5} saturation={0.4} fade speed={0.4} />

      {/* ── Ambient sparkles floating across scene ── */}
      <Sparkles
        count={80} scale={[gs, 10, gs]}
        size={0.5} speed={0.15}
        color="#00d4ff" opacity={0.25}
      />

      {/* ── Ground terrain ── */}
      <Terrain grid={env?.grid} gs={gs} />

      {/* ── Danger zones ── */}
      {env?.danger_zones?.map((dz, i) => (
        <DangerZone key={i} row={dz.row} col={dz.col} radius={dz.radius ?? 1} />
      ))}

      {/* ── Objectives ── */}
      {env?.objectives?.map(obj => (
        <ObjectiveMesh key={obj.id} obj={obj} />
      ))}

      {/* ── Formation lines ── */}
      {showForm && <FormationLines agents={agents} />}

      {/* ── Agents ── */}
      {agents.map(agent => (
        <AgentMesh key={agent.id} agent={agent} />
      ))}

      {/* ── Combat explosions ── */}
      <CombatFX combatLog={simState?.combat_history} step={simState?.step ?? 0} />

      {/* ── Camera controller ── */}
      <CameraController isRunning={isRunning} agents={agents} />
    </>
  );
}

// ═══════════════════════════════════════════════════════════════════════════
// Ground / Terrain
// ═══════════════════════════════════════════════════════════════════════════
function Terrain({ grid, gs }) {
  const G = gs || GRID;
  const obsMeshRef  = useRef();
  const dummy       = useMemo(() => new THREE.Object3D(), []);

  const obstacles = useMemo(() => {
    if (!grid) return [];
    const obs = [];
    for (let r = 0; r < grid.length; r++)
      for (let c = 0; c < (grid[r]?.length ?? 0); c++)
        if (grid[r][c]?.type === 1) obs.push([r, c]);
    return obs;
  }, [grid]);

  // Danger heat — colour cells
  const dangerCells = useMemo(() => {
    if (!grid) return [];
    const dc = [];
    for (let r = 0; r < grid.length; r++)
      for (let c = 0; c < (grid[r]?.length ?? 0); c++)
        if ((grid[r][c]?.danger ?? 0) > 0.25) dc.push([r, c, grid[r][c].danger]);
    return dc;
  }, [grid]);

  // Update obstacle InstancedMesh
  useEffect(() => {
    if (!obsMeshRef.current || !obstacles.length) return;
    const H = G / 2;
    obstacles.forEach(([r, c], i) => {
      dummy.position.set(c - H + 0.5, 0.65, r - H + 0.5);
      dummy.updateMatrix();
      obsMeshRef.current.setMatrixAt(i, dummy.matrix);
    });
    obsMeshRef.current.instanceMatrix.needsUpdate = true;
  }, [obstacles, G, dummy]);

  return (
    <group>
      {/* Main dark floor */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.05, 0]} receiveShadow>
        <planeGeometry args={[G, G]} />
        <meshStandardMaterial color="#040810" metalness={0.9} roughness={0.3} />
      </mesh>

      {/* Neon grid helper */}
      <Grid
        args={[G, G]}
        cellSize={1} cellThickness={0.5}
        cellColor="#0d2a4a" sectionColor="#0d2a4a"
        sectionSize={5} sectionThickness={1}
        fadeDistance={50} fadeStrength={1}
        position={[0, 0, 0]}
      />

      {/* Outer neon border */}
      <lineSegments position={[0, 0.01, 0]}>
        <edgesGeometry args={[new THREE.BoxGeometry(G, 0.01, G)]} />
        <lineBasicMaterial color="#00d4ff" />
      </lineSegments>

      {/* Corner pillars */}
      {[[-1, -1], [-1, 1], [1, -1], [1, 1]].map(([sx, sz], i) => (
        <mesh key={i} position={[sx * G / 2, 1.5, sz * G / 2]}>
          <boxGeometry args={[0.12, 3, 0.12]} />
          <meshStandardMaterial color="#00d4ff" emissive="#00d4ff" emissiveIntensity={2} />
        </mesh>
      ))}

      {/* Obstacles (InstancedMesh) */}
      {obstacles.length > 0 && (
        <instancedMesh ref={obsMeshRef} args={[null, null, obstacles.length]} castShadow>
          <boxGeometry args={[0.88, 1.3, 0.88]} />
          <meshStandardMaterial color="#060d1a" metalness={0.95} roughness={0.15}
            emissive="#020508" emissiveIntensity={0.5} />
        </instancedMesh>
      )}

      {/* Danger heat overlay decals */}
      {dangerCells.slice(0, 40).map(([r, c, d], i) => (
        <mesh key={i} position={[c - G / 2 + 0.5, 0.02, r - G / 2 + 0.5]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[0.9, 0.9]} />
          <meshBasicMaterial color="#ef4444" opacity={d * 0.35} transparent />
        </mesh>
      ))}
    </group>
  );
}

// ═══════════════════════════════════════════════════════════════════════════
// Objective — floating orb with rings
// ═══════════════════════════════════════════════════════════════════════════
function ObjectiveMesh({ obj }) {
  const ringA = useRef(), ringB = useRef();
  const G = GRID, H = HALF;

  const col = obj.captured_by === 'blue' ? '#3b82f6'
            : obj.captured_by === 'red'  ? '#ef4444' : '#f59e0b';

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    if (ringA.current) { ringA.current.rotation.y = t * 0.9;  ringA.current.rotation.x = Math.sin(t * 0.5) * 0.4; }
    if (ringB.current) { ringB.current.rotation.y = -t * 0.6; ringB.current.rotation.z = t * 0.3; }
  });

  return (
    <group position={w(obj.row, obj.col, 1.2)}>
      <Float speed={2.5} rotationIntensity={0.4} floatIntensity={0.6}>
        {/* Core orb */}
        <mesh castShadow>
          <sphereGeometry args={[0.32, 24, 24]} />
          <meshStandardMaterial color={col} emissive={col} emissiveIntensity={2}
            metalness={1} roughness={0} />
        </mesh>

        {/* Ring A */}
        <mesh ref={ringA}>
          <torusGeometry args={[0.55, 0.028, 8, 64]} />
          <meshBasicMaterial color={col} />
        </mesh>

        {/* Ring B */}
        <mesh ref={ringB} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.72, 0.016, 8, 64]} />
          <meshBasicMaterial color={col} opacity={0.6} transparent />
        </mesh>

        {/* Glow light */}
        <pointLight color={col} intensity={2.5} distance={5} />

        {/* Sparkles */}
        <Sparkles count={25} scale={1.6} size={0.6} speed={0.4} color={col} />
      </Float>

      {/* Ground capture ring */}
      {obj.capture_progress > 0 && (
        <mesh position={[0, -1, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.0, 0.8 * obj.capture_progress, 40]} />
          <meshBasicMaterial color={col} opacity={0.45} transparent side={THREE.DoubleSide} />
        </mesh>
      )}

      {/* Label */}
      <Billboard position={[0, 1.3, 0]}>
        <Text fontSize={0.22} color={col} anchorX="center" outlineWidth={0.03} outlineColor="#000">
          {`★ OBJ ${obj.id + 1}${obj.captured_by ? ` (${obj.captured_by.toUpperCase()})` : ''}`}
        </Text>
      </Billboard>
    </group>
  );
}

// ═══════════════════════════════════════════════════════════════════════════
// Agent Mesh — role-specific 3D shape with smooth movement
// ═══════════════════════════════════════════════════════════════════════════
function AgentMesh({ agent }) {
  const selectAgent    = useSimStore(s => s.selectAgent);
  const clearSelection = useSimStore(s => s.clearSelection);
  const selectedId     = useSimStore(s => s.selectedAgentId);
  const selected       = selectedId === agent.id;

  const groupRef = useRef();
  const bodyRef  = useRef();
  const lightRef = useRef();
  const [hovered, setHovered] = useState(false);

  const isBlue = agent.team === 'blue';
  const color  = isBlue ? TC.blue : TC.red;
  const emcol  = isBlue ? TE.blue : TE.red;
  const hp     = agent.max_health > 0 ? agent.health / agent.max_health : 0;

  // Target world position
  const targetPos = useMemo(
    () => wv(agent.row, agent.col, agent.alive ? 0.55 : -0.2),
    [agent.row, agent.col, agent.alive]
  );

  const curPos = useRef(targetPos.clone());

  useFrame(({ clock }, delta) => {
    if (!groupRef.current) return;

    // Smooth position lerp
    curPos.current.lerp(targetPos, 0.09);
    groupRef.current.position.copy(curPos.current);

    // Hover / selected vertical bob
    if (hovered || selected) {
      groupRef.current.position.y = curPos.current.y + Math.sin(clock.elapsedTime * 5) * 0.07;
    }

    // Body rotation
    if (bodyRef.current && agent.alive) {
      const spinSpeed = agent.role === 'scout' ? 2.5 : agent.is_leader ? 0.4 : 0.8;
      bodyRef.current.rotation.y += delta * spinSpeed;
    }

    // Scale pulse on selected
    if (bodyRef.current) {
      const ts = selected ? 1.3 + Math.sin(clock.elapsedTime * 6) * 0.07 : 1.0;
      bodyRef.current.scale.setScalar(
        THREE.MathUtils.lerp(bodyRef.current.scale.x, ts, 0.1)
      );
    }

    // Light intensity pulse
    if (lightRef.current) {
      lightRef.current.intensity = selected ? 3.5 + Math.sin(clock.elapsedTime * 6) * 0.5
        : hovered ? 2.5 : 1.2;
    }
  });

  // Dead agent → just a skull marker
  if (!agent.alive) {
    const [r, c] = [agent.row, agent.col];
    return (
      <group position={w(r, c, 0.02)}>
        <mesh rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[0.45, 16]} />
          <meshBasicMaterial color="#1a0a0a" opacity={0.7} transparent />
        </mesh>
        <Billboard>
          <Text fontSize={0.32} anchorX="center" color="#4b0000">💀</Text>
        </Billboard>
      </group>
    );
  }

  return (
    <group ref={groupRef}>
      {/* Ground shadow circle */}
      <mesh position={[0, -0.5, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.55, 20]} />
        <meshBasicMaterial color={color} opacity={0.12} transparent />
      </mesh>

      {/* Inner glow sphere */}
      <mesh>
        <sphereGeometry args={[0.35, 8, 8]} />
        <meshBasicMaterial color={color} opacity={0.08} transparent />
      </mesh>

      {/* Main body */}
      <mesh
        ref={bodyRef}
        castShadow
        onPointerEnter={e => { e.stopPropagation(); setHovered(true); document.body.style.cursor = 'pointer'; }}
        onPointerLeave={() => { setHovered(false); document.body.style.cursor = 'default'; }}
        onClick={e => { e.stopPropagation(); selected ? clearSelection() : selectAgent(agent.id); }}
      >
        {GEO[agent.role] ?? <sphereGeometry args={[0.38, 12, 12]} />}
        <meshStandardMaterial
          color={color}
          emissive={emcol}
          emissiveIntensity={selected ? 2.8 : hovered ? 2.0 : 1.0}
          metalness={0.7}
          roughness={0.2}
        />
      </mesh>

      {/* Leader crown spike */}
      {agent.is_leader && (
        <group position={[0, 0.7, 0]}>
          <mesh>
            <coneGeometry args={[0.11, 0.28, 3]} />
            <meshStandardMaterial color="#f59e0b" emissive="#f59e0b" emissiveIntensity={3} metalness={1} roughness={0} />
          </mesh>
          <pointLight color="#f59e0b" intensity={1.5} distance={2} />
        </group>
      )}

      {/* Shield effect */}
      {agent.shield && (
        <mesh>
          <sphereGeometry args={[0.65, 16, 16]} />
          <meshBasicMaterial color="#22c55e" opacity={0.12} transparent side={THREE.DoubleSide} />
        </mesh>
      )}

      {/* Point light for atmosphere */}
      <pointLight ref={lightRef} color={color} intensity={1.2} distance={3} />

      {/* HP bar (billboard, always faces camera) */}
      <Billboard position={[0, 0.9, 0]}>
        <HPBar3D hp={hp} />
      </Billboard>

      {/* Label on hover or select */}
      {(hovered || selected) && (
        <Billboard position={[0, 1.35, 0]}>
          <Text
            fontSize={0.2} color={color}
            anchorX="center" anchorY="middle"
            outlineWidth={0.03} outlineColor="#000010"
          >
            {`${agent.role.toUpperCase()} #${agent.id}`}
          </Text>
          {agent.xai?.action_name && (
            <Text
              fontSize={0.15} color="#94a3b8"
              anchorX="center" anchorY="middle"
              position={[0, -0.22, 0]}
            >
              {`→ ${agent.xai.action_name}`}
            </Text>
          )}
        </Billboard>
      )}

      {/* XAI popup (HTML overlay) on select */}
      {selected && (
        <Html position={[0.8, 1.5, 0]} distanceFactor={8} style={{ pointerEvents: 'none' }}>
          <div style={{
            background: 'rgba(5,12,28,0.92)',
            border: `1px solid ${color}55`,
            borderRadius: 10,
            padding: '8px 12px',
            minWidth: 160,
            boxShadow: `0 0 20px ${color}33`,
            backdropFilter: 'blur(12px)',
          }}>
            <div style={{ color, fontSize: 11, fontWeight: 'bold', fontFamily: 'monospace', marginBottom: 4 }}>
              {`${agent.role.toUpperCase()} #${agent.id} — ${agent.team.toUpperCase()}`}
            </div>
            <div style={{ color: '#94a3b8', fontSize: 10, fontFamily: 'monospace' }}>
              ❤ {agent.health}/{agent.max_health} &nbsp; ✦ {agent.kills} kills
            </div>
            {agent.xai?.action_name && (
              <div style={{ color: '#00d4ff', fontSize: 10, marginTop: 4, fontFamily: 'monospace' }}>
                → {agent.xai.action_name} ({Math.round((agent.xai.confidence ?? 0) * 100)}%)
              </div>
            )}
          </div>
        </Html>
      )}
    </group>
  );
}

// ── HP Bar ────────────────────────────────────────────────────────────────────
function HPBar3D({ hp }) {
  const W   = 0.8;
  const H   = 0.07;
  const fil = Math.max(0.01, W * hp);
  const col = hp > 0.55 ? '#22c55e' : hp > 0.28 ? '#f59e0b' : '#ef4444';

  return (
    <group>
      <mesh>
        <planeGeometry args={[W, H]} />
        <meshBasicMaterial color="#0a1624" />
      </mesh>
      <mesh position={[-(W - fil) / 2, 0, 0.001]}>
        <planeGeometry args={[fil, H * 0.75]} />
        <meshBasicMaterial color={col} />
      </mesh>
    </group>
  );
}

// ═══════════════════════════════════════════════════════════════════════════
// Formation Lines — leader → followers
// ═══════════════════════════════════════════════════════════════════════════
function FormationLines({ agents }) {
  const alive = agents.filter(a => a.alive);

  const lines = useMemo(() => {
    const res = [];
    for (const team of ['blue', 'red']) {
      const leader = alive.find(a => a.team === team && a.role === 'leader');
      if (!leader) continue;
      const followers = alive.filter(a => a.team === team && a.id !== leader.id);
      const lp = wv(leader.row, leader.col, 0.55);
      for (const f of followers) {
        res.push({
          pts: [lp.toArray(), wv(f.row, f.col, 0.55).toArray()],
          col: team === 'blue' ? '#1e40af' : '#7f1d1d',
        });
      }
    }
    return res;
  }, [agents]);

  return (
    <>
      {lines.map((l, i) => (
        <Line
          key={i}
          points={l.pts}
          color={l.col}
          lineWidth={1.2}
          dashed
          dashSize={0.25}
          gapSize={0.15}
        />
      ))}
    </>
  );
}

// ═══════════════════════════════════════════════════════════════════════════
// Danger Zone — pulsing red cylinder
// ═══════════════════════════════════════════════════════════════════════════
function DangerZone({ row, col, radius = 1 }) {
  const ref = useRef();
  useFrame(({ clock }) => {
    if (ref.current) {
      ref.current.material.opacity = 0.08 + Math.sin(clock.elapsedTime * 3.5) * 0.04;
    }
  });

  return (
    <group position={w(row, col, 0.8)}>
      <mesh ref={ref}>
        <cylinderGeometry args={[radius, radius, 1.6, 18, 1, true]} />
        <meshBasicMaterial color="#ef4444" opacity={0.12} transparent side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[0, -0.79, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[radius * 0.7, radius, 32]} />
        <meshBasicMaterial color="#ef4444" opacity={0.2} transparent />
      </mesh>
      <pointLight color="#ef4444" intensity={0.6} distance={radius * 2.5} />
    </group>
  );
}

// ═══════════════════════════════════════════════════════════════════════════
// Combat FX — Sparkle explosions at recent combat positions
// ═══════════════════════════════════════════════════════════════════════════
function CombatFX({ combatLog, step }) {
  const recent = useMemo(
    () => (combatLog ?? []).filter(e => step - e.step < 4),
    [combatLog, step]
  );

  return (
    <>
      {recent.map((evt, i) => (
        <group key={`${evt.step}_${i}`} position={w(evt.row, evt.col, 0.8)}>
          <Sparkles
            count={35}
            scale={2}
            size={1.2}
            speed={2}
            color={evt.team === 'blue' ? '#60a5fa' : '#f87171'}
          />
          <pointLight
            color={evt.team === 'blue' ? '#3b82f6' : '#ef4444'}
            intensity={4}
            distance={5}
          />
        </group>
      ))}
    </>
  );
}

// ═══════════════════════════════════════════════════════════════════════════
// Camera Controller — orbit + smooth track to selected agent
// ═══════════════════════════════════════════════════════════════════════════
function CameraController({ agents }) {
  const orbitRef   = useRef();
  const selectedId = useSimStore(s => s.selectedAgentId);
  const isRunning  = useSimStore(s => s.isRunning);

  const targetLook = useRef(new THREE.Vector3(0, 0, 0));

  useFrame((state, delta) => {
    if (!orbitRef.current) return;

    if (selectedId) {
      const agent = agents.find(a => a.id === selectedId && a.alive);
      if (agent) {
        targetLook.current.set(
          agent.col - HALF + 0.5,
          0.5,
          agent.row - HALF + 0.5
        );
      }
    } else {
      targetLook.current.set(0, 0, 0);
    }

    orbitRef.current.target.lerp(targetLook.current, 0.04);
    orbitRef.current.update();

    // Slow auto-rotate when idle
    if (!selectedId && !isRunning) {
      orbitRef.current.autoRotate = true;
      orbitRef.current.autoRotateSpeed = 0.3;
    } else {
      orbitRef.current.autoRotate = false;
    }
  });

  return (
    <OrbitControls
      ref={orbitRef}
      enablePan
      enableZoom
      enableRotate
      maxPolarAngle={Math.PI / 2.1}
      minDistance={5}
      maxDistance={45}
      zoomSpeed={1.2}
      rotateSpeed={0.6}
      panSpeed={0.8}
    />
  );
}
