/**
 * mockEngine.js — Self-contained browser-side battlefield simulation
 * Runs without any backend — pure JavaScript agent simulation.
 *
 * Produces identical state shape to the real FastAPI backend so the
 * frontend components work transparently with either data source.
 */

// ── Actions ─────────────────────────────────────────────────────────────────
const ACTION_NAMES = [
  'Move Up','Move Down','Move Left','Move Right',
  'Attack','Defend','Communicate','Heal'
];

// ── Role stats ───────────────────────────────────────────────────────────────
const ROLE_STATS = {
  leader:  { hp: 120, atk: 1.2, vision: 5 },
  scout:   { hp: 80,  atk: 0.8, vision: 6 },
  soldier: { hp: 100, atk: 1.5, vision: 4 },
  medic:   { hp: 90,  atk: 0.5, vision: 4 },
};

// Role Q-value biases (which actions each role prefers)
const ROLE_BIAS = {
  leader:  [0.1,0.1,0.1,0.1, 0.5,0.2,0.9,0.1],
  soldier: [0.2,0.2,0.1,0.2, 1.0,0.3,0.1,0.1],
  scout:   [0.6,0.6,0.6,0.6, 0.4,0.1,0.3,0.1],
  medic:   [0.2,0.2,0.2,0.2, 0.1,0.2,0.3,1.0],
};

// ── Helpers ───────────────────────────────────────────────────────────────────
const rng  = () => Math.random();
const ri   = (a,b) => Math.floor(rng()*(b-a+1))+a;
const dist = (a,b) => Math.abs(a.row-b.row)+Math.abs(a.col-b.col);
const clamp= (v,lo,hi) => Math.min(hi,Math.max(lo,v));

// ── Main Class ────────────────────────────────────────────────────────────────
export class MockBattlefield {
  constructor(cfg = {}) {
    this.gridSize        = cfg.gridSize        || 20;
    this.numObstacles    = cfg.numObstacles    || 35;
    this.numObjectives   = cfg.numObjectives   || 3;
    this.numBlueAgents   = cfg.numBlueAgents   || 5;
    this.numRedAgents    = cfg.numRedAgents    || 5;
    this.episode         = 1;
    this.stepsDone       = 0;
    this._init();
  }

  // ── Initialise ─────────────────────────────────────────────────────────────
  _init() {
    this.step    = 0;
    this.rewards = { blue: 0, red: 0 };
    this.kills   = { blue: 0, red: 0 };
    this.epsilon = { blue: 1.0, red: 1.0 };
    this.bufSz   = { blue: 0,   red: 0   };
    this.avgLoss = { blue: 0.045, red: 0.05 };
    this.combatLog = [];   // [{row,col,step,team}]
    this.dangerZones = [];

    // Build grid
    this.grid = Array.from({length:this.gridSize}, () =>
      Array.from({length:this.gridSize}, () => ({type:0, danger:0}))
    );

    this._placeObstacles();
    this._placeObjectives();
    this._spawnAgents();
  }

  _placeObstacles() {
    let placed = 0, tries = 0;
    while (placed < this.numObstacles && tries < this.numObstacles*10) {
      const r = ri(2, this.gridSize-3), c = ri(2, this.gridSize-3);
      if (this.grid[r][c].type === 0) {
        this.grid[r][c].type = 1;
        placed++;
      }
      tries++;
    }
  }

  _placeObjectives() {
    const positions = [
      { row: 4,                          col: this.gridSize - 5 },
      { row: this.gridSize - 5,          col: this.gridSize - 5 },
      { row: Math.floor(this.gridSize/2),col: Math.floor(this.gridSize/2) },
      { row: 4,                          col: 4 },
      { row: this.gridSize - 5,          col: 4 },
    ];
    this.objectives = positions.slice(0, this.numObjectives).map((pos, i) => {
      // Find nearest passable cell
      let { row, col } = pos;
      for (let d=0; d<5; d++) {
        if (this._pass(row,col)) break;
        row = clamp(row+1, 0, this.gridSize-1);
      }
      this.grid[row][col] = { type: 2, danger: 0 };
      return { id: i, row, col, captured_by: null, capture_progress: 0 };
    });
  }

  _spawnAgents() {
    const blueRoles = ['leader','soldier','soldier','soldier','medic'].slice(0, this.numBlueAgents);
    const redRoles  = ['leader','soldier','soldier','soldier','medic'].slice(0, this.numRedAgents);
    this.agents = [];
    let id = 1;
    blueRoles.forEach((role,i) => this.agents.push(this._mkAgent(id++, 3+i*3, 2,                 'blue', role)));
    redRoles .forEach((role,i) => this.agents.push(this._mkAgent(id++, 3+i*3, this.gridSize-3,   'red',  role)));
  }

  _mkAgent(id, row, col, team, role) {
    const s = ROLE_STATS[role];
    return {
      id, row, col, team, role,
      alive: true,
      health: s.hp, maxHealth: s.hp,
      ammo: 30, shield: false,
      kills: 0, totalReward: 0, currentReward: 0,
      stepsSurvived: 0,
      isLeader: role === 'leader',
      leaderId: null, followers: role === 'leader' ? [] : [],
      xai: this._mkXai(role),
    };
  }

  // ── XAI generation ──────────────────────────────────────────────────────────
  _mkXai(role = 'soldier', epsilonVal = 1.0) {
    const bias = ROLE_BIAS[role] || ROLE_BIAS.soldier;
    const q    = bias.map(b => b + (rng()-0.5)*0.5);
    const maxQ = Math.max(...q);
    const expQ = q.map(v => Math.exp(v - maxQ));
    const sum  = expQ.reduce((a,b) => a+b, 0);
    const prob = expQ.map(v => v/sum);
    const chosen = q.indexOf(maxQ);
    const conf   = prob[chosen];

    const q_breakdown = q.map((v,i) => ({
      action: i,
      name:   ACTION_NAMES[i],
      q:      +v.toFixed(3),
      chosen: i === chosen,
      color:  i===chosen ? '#00d4ff' : v<0 ? '#475569' : '#60a5fa',
    })).sort((a,b) => b.q - a.q);

    const top_rejected = q_breakdown
      .filter(a => !a.chosen)
      .slice(0,3)
      .map(a => ({
        name:   a.name,
        q:      a.q,
        margin: +(maxQ - a.q).toFixed(3),
        note:   a.q < 0 ? 'Negative expected return' : a.margin < 0.1 ? 'Nearly tied — close call' : 'Lower Q-value',
      }));

    const confLabel = conf > 0.6 ? 'HIGH' : conf > 0.35 ? 'MEDIUM' : 'LOW';
    const confColor = conf > 0.6 ? '#22c55e' : conf > 0.35 ? '#f59e0b' : '#ef4444';

    const narratives = {
      leader:  `Leader directing team. ${ACTION_NAMES[chosen]} selected (confidence: ${confLabel}).`,
      soldier: `Soldier engaging. ${ACTION_NAMES[chosen]} maximises combat reward.`,
      scout:   `Scout maneuvering. ${ACTION_NAMES[chosen]} optimal for reconnaissance.`,
      medic:   `Medic supporting allies. ${ACTION_NAMES[chosen]} is best support action.`,
    };

    return {
      chosen_action: chosen,
      action_name:   ACTION_NAMES[chosen],
      q_values:      q.map(v => +v.toFixed(3)),
      q_breakdown,
      confidence:    +conf.toFixed(3),
      conf_label:    confLabel,
      conf_color:    confColor,
      top_rejected,
      epsilon:       +epsilonVal.toFixed(4),
      reason:        `Best Q-value ${maxQ.toFixed(3)} → ${ACTION_NAMES[chosen]}`,
      narrative:     narratives[role] || `Agent chose ${ACTION_NAMES[chosen]}.`,
    };
  }

  // ── Passability ─────────────────────────────────────────────────────────────
  _pass(r, c) {
    return r>=0 && r<this.gridSize && c>=0 && c<this.gridSize
      && this.grid[r][c].type !== 1;
  }

  _moveToward(agent, tr, tc) {
    const dr = tr - agent.row;
    const dc = tc - agent.col;
    const opts = [];
    if (dr > 0) opts.push([1,0]);
    if (dr < 0) opts.push([-1,0]);
    if (dc > 0) opts.push([0,1]);
    if (dc < 0) opts.push([0,-1]);
    // small random shuffle
    opts.sort(() => rng()-0.5);
    for (const [r,c] of opts) {
      const nr = agent.row+r, nc = agent.col+c;
      if (this._pass(nr,nc) && !this.agents.some(a => a.alive && a.id!==agent.id && a.row===nr && a.col===nc)) {
        agent.row = nr; agent.col = nc; return true;
      }
    }
    // fallback: any passable
    const all = [[-1,0],[1,0],[0,-1],[0,1]];
    all.sort(() => rng()-0.5);
    for (const [r,c] of all) {
      const nr = agent.row+r, nc = agent.col+c;
      if (this._pass(nr,nc)) { agent.row = nr; agent.col = nc; return true; }
    }
    return false;
  }

  // ── Main tick ───────────────────────────────────────────────────────────────
  tick() {
    this.step++;
    this.stepsDone++;

    // Epsilon annealing
    const decay = Math.exp(-this.stepsDone / 600);
    this.epsilon.blue = +(0.05 + 0.95*decay).toFixed(4);
    this.epsilon.red  = +(0.05 + 0.95*decay + 0.03).toFixed(4);

    // Loss decay
    this.avgLoss.blue = Math.max(0.0001, this.avgLoss.blue*0.997 + rng()*0.0004);
    this.avgLoss.red  = Math.max(0.0001, this.avgLoss.red *0.997 + rng()*0.0005);

    // Buffer grows
    this.bufSz.blue = Math.min(20000, this.bufSz.blue + 5 + ri(0,3));
    this.bufSz.red  = Math.min(20000, this.bufSz.red  + 5 + ri(0,3));

    // Decay existing danger
    for (let r=0; r<this.gridSize; r++)
      for (let c=0; c<this.gridSize; c++)
        this.grid[r][c].danger = Math.max(0, this.grid[r][c].danger - 0.08);
    this.dangerZones = this.dangerZones.filter(dz => dz.ttl-- > 0);

    // Occasional new danger zone
    if (rng() < 0.04) {
      const r = ri(2,this.gridSize-3), cc = ri(2,this.gridSize-3);
      const radius = ri(1,3), ttl = ri(6,14);
      this.dangerZones.push({ row:r, col:cc, radius, ttl });
      for (let dr=-radius; dr<=radius; dr++)
        for (let dc=-radius; dc<=radius; dc++) {
          const nr=r+dr, nc=cc+dc;
          if (nr>=0&&nr<this.gridSize&&nc>=0&&nc<this.gridSize) {
            const d = Math.sqrt(dr*dr+dc*dc);
            if (d<=radius)
              this.grid[nr][nc].danger = Math.min(1, this.grid[nr][nc].danger + (1-d/radius)*0.5);
          }
        }
    }

    const alive = this.agents.filter(a => a.alive);

    for (const agent of alive) {
      agent.shield = false;
      agent.stepsSurvived++;

      const enemies = alive.filter(a => a.team !== agent.team);
      const allies  = alive.filter(a => a.team === agent.team && a.id !== agent.id);
      const nearestEnemy = enemies.length ? enemies.reduce((b,e) => dist(agent,e)<dist(agent,b)?e:b) : null;
      const uncapped = this.objectives.filter(o => !o.captured_by);
      const nearestObj = uncapped.length ? uncapped.reduce((b,o) => dist(agent,o)<dist(agent,b)?o:b) : null;
      const woundedAlly = allies.filter(a => a.health < a.maxHealth*0.65).sort((a,b) => a.health-b.health)[0];

      let reward = -0.01;

      // ── Combat ─────────────────────────────────────────────────────────────
      if (nearestEnemy && dist(agent, nearestEnemy) <= 2 && agent.ammo > 0 && rng() > 0.15) {
        const dmg = Math.floor(12*(ROLE_STATS[agent.role].atk)*(0.8+rng()*0.4));
        nearestEnemy.health -= dmg;
        agent.ammo--;
        const midR = Math.round((agent.row+nearestEnemy.row)/2);
        const midC = Math.round((agent.col+nearestEnemy.col)/2);
        this.combatLog.push({ row:midR, col:midC, step:this.step, team:agent.team });
        if (this.combatLog.length > 60) this.combatLog.shift();
        // Explosion danger
        this.grid[midR]?.[midC] && (this.grid[midR][midC].danger = Math.min(1, this.grid[midR][midC].danger+0.4));

        if (nearestEnemy.health <= 0) {
          nearestEnemy.alive = false; nearestEnemy.health = 0;
          agent.kills++; this.kills[agent.team]++;
          reward = 2.0;
        } else reward = 0.5;

      // ── Heal ───────────────────────────────────────────────────────────────
      } else if (agent.role === 'medic' && woundedAlly && dist(agent,woundedAlly) <= 2) {
        const heal = Math.min(20, woundedAlly.maxHealth - woundedAlly.health);
        woundedAlly.health += heal;
        reward = 0.3;
      // ── Move to objective ──────────────────────────────────────────────────
      } else if (nearestObj && dist(agent,nearestObj) > 0) {
        this._moveToward(agent, nearestObj.row, nearestObj.col);
        reward = 0.05;
      // ── Chase enemy ────────────────────────────────────────────────────────
      } else if (nearestEnemy && dist(agent,nearestEnemy) > 2) {
        this._moveToward(agent, nearestEnemy.row, nearestEnemy.col);
        reward = 0.02;
      // ── Medic: move to wounded ─────────────────────────────────────────────
      } else if (agent.role === 'medic' && woundedAlly) {
        this._moveToward(agent, woundedAlly.row, woundedAlly.col);
      // ── Follower swarm: follow leader ──────────────────────────────────────
      } else {
        const leader = alive.find(a => a.team===agent.team && a.role==='leader');
        if (leader && dist(agent,leader) > 2) {
          this._moveToward(agent, leader.row, leader.col);
        } else {
          const dirs=[[-1,0],[1,0],[0,-1],[0,1]];
          const [dr,dc] = dirs[Math.floor(rng()*4)];
          if (this._pass(agent.row+dr, agent.col+dc)) { agent.row+=dr; agent.col+=dc; }
        }
      }

      // Danger penalty
      reward -= (this.grid[agent.row]?.[agent.col]?.danger || 0) * 0.25;

      // Objective bonus
      for (const obj of this.objectives) {
        if (!obj.captured_by && Math.abs(agent.row-obj.row)<=1 && Math.abs(agent.col-obj.col)<=1)
          reward += 0.15;
      }

      agent.currentReward  = +reward.toFixed(3);
      agent.totalReward   += reward;
      this.rewards[agent.team] += reward;

      // Update XAI
      agent.xai = this._mkXai(agent.role, this.epsilon[agent.team]);
    }

    // Objective capture
    for (const obj of this.objectives) {
      if (obj.captured_by) continue;
      const near = alive.filter(a => Math.abs(a.row-obj.row)<=1 && Math.abs(a.col-obj.col)<=1);
      if (near.length) {
        obj.capture_progress = Math.min(1, obj.capture_progress + 0.08);
        if (obj.capture_progress >= 1) obj.captured_by = near[0].team;
      } else {
        obj.capture_progress = Math.max(0, obj.capture_progress - 0.04);
      }
    }

    // Termination check
    const blueAlive = alive.filter(a=>a.team==='blue').length;
    const redAlive  = alive.filter(a=>a.team==='red').length;
    if (redAlive  === 0) return 'BLUE_WIN';
    if (blueAlive === 0) return 'RED_WIN';
    if (this.objectives.every(o=>o.captured_by)) return 'OBJECTIVES_CAPTURED';
    if (this.step >= 500) return 'TIMEOUT';
    return null;
  }

  // ── Serialise to state shape ─────────────────────────────────────────────────
  getState(terminated = null) {
    const alive = this.agents.filter(a => a.alive);
    const blueLeader = this.agents.find(a=>a.team==='blue'&&a.role==='leader'&&a.alive);
    const redLeader  = this.agents.find(a=>a.team==='red' &&a.role==='leader'&&a.alive);
    const blueAlive  = alive.filter(a=>a.team==='blue');
    const redAlive   = alive.filter(a=>a.team==='red');

    return {
      step:       this.step,
      episode:    this.episode,
      running:    true,
      paused:     false,
      mode:       'training',
      terminated,
      env: {
        grid_size:   this.gridSize,
        step:        this.step,
        grid:        this.grid.map(row => row.map(c => ({type:c.type, danger:+c.danger.toFixed(2)}))),
        objectives:  this.objectives.map(o => ({...o})),
        danger_zones: [...this.dangerZones],
      },
      agents: this.agents.map(a => ({
        id:             a.id,
        row:            a.row,
        col:            a.col,
        team:           a.team,
        role:           a.role,
        alive:          a.alive,
        health:         a.health,
        max_health:     a.maxHealth,
        ammo:           a.ammo,
        shield:         a.shield,
        kills:          a.kills,
        total_reward:   +a.totalReward.toFixed(2),
        current_reward: a.currentReward || 0,
        steps_survived: a.stepsSurvived || 0,
        is_leader:      a.isLeader,
        leader_id:      a.leaderId,
        followers:      a.followers || [],
        xai:            a.xai,
      })),
      metrics: {
        blue_alive:           blueAlive.length,
        red_alive:            redAlive.length,
        blue_reward:          +this.rewards.blue.toFixed(2),
        red_reward:           +this.rewards.red.toFixed(2),
        avg_loss:             +this.avgLoss.blue.toFixed(5),
        blue_kills:           this.kills.blue,
        red_kills:            this.kills.red,
        objectives_captured:  this.objectives.filter(o=>o.captured_by).length,
      },
      blue_dqn: {
        epsilon:      this.epsilon.blue,
        steps_done:   this.stepsDone,
        buffer_size:  this.bufSz.blue,
        avg_loss_50:  +this.avgLoss.blue.toFixed(5),
      },
      red_dqn: {
        epsilon:      this.epsilon.red,
        steps_done:   this.stepsDone,
        buffer_size:  this.bufSz.red,
        avg_loss_50:  +this.avgLoss.red.toFixed(5),
      },
      blue_swarm: {
        team:      'blue',
        leader_id: blueLeader?.id || null,
        formation: 'wedge',
        offsets:   {},
      },
      red_swarm: {
        team:      'red',
        leader_id: redLeader?.id || null,
        formation: 'spread',
        offsets:   {},
      },
      xai: alive.slice(0,4).map(a => ({
        agent_id:      a.id,
        role:          a.role,
        action_name:   a.xai?.action_name,
        confidence:    a.xai?.confidence,
        conf_label:    a.xai?.conf_label,
        conf_color:    a.xai?.conf_color,
        narrative:     a.xai?.narrative,
        q_breakdown:   a.xai?.q_breakdown,
        top_rejected:  a.xai?.top_rejected,
        epsilon:       a.xai?.epsilon,
        q_values:      a.xai?.q_values,
        chosen_action: a.xai?.chosen_action,
      })),
      combat_history: [...this.combatLog],
    };
  }

  reset(cfg = {}) {
    if (cfg.gridSize)       this.gridSize      = cfg.gridSize;
    if (cfg.numObstacles)   this.numObstacles  = cfg.numObstacles;
    if (cfg.numObjectives)  this.numObjectives = cfg.numObjectives;
    if (cfg.numBlueAgents)  this.numBlueAgents = cfg.numBlueAgents;
    if (cfg.numRedAgents)   this.numRedAgents  = cfg.numRedAgents;
    this.episode++;
    this._init();
  }
}
