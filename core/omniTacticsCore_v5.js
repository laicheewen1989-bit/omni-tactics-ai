/**
 * ============================================================================
 * OmniTacticsCore v5.0 - 极简万用战棋 AI 微内核 + 插件总线（零依赖 · 控制反转）
 *
 * 设计铁律：
 *   1. 规则 100% 归宿主：内核绝不自行编造移动或出招，只评估宿主传入的 legalActions。
 *   2. 极简微内核：只保留「拓扑抽象 + 态势威胁图 + 基础语义效用 + 2-Ply 反打 + 四档难度 + 插件总线」。
 *   3. 按需插拔：通过 engine.use(plugin) 只加载符合本游戏规则的模块（省招/反击/概率/护主/体验导演/AP/迷雾）。
 * ============================================================================
 */
(function (globalScope) {
  'use strict';

  const VERSION = '5.0.0';

  const DIFFICULTY_PRESETS = {
    EASY:   { label: '简单', beamWidth: 4,  temperature: 0.48, lookahead: false, blunderRate: 0.25, riskScale: 0.55, tempoScale: 0.45, enableAdaptive: false },
    NORMAL: { label: '普通', beamWidth: 6,  temperature: 0.18, lookahead: true,  blunderRate: 0.08, riskScale: 0.90, tempoScale: 0.85, enableAdaptive: false },
    HARD:   { label: '困难', beamWidth: 8,  temperature: 0.07, lookahead: true,  blunderRate: 0.00, riskScale: 1.05, tempoScale: 1.00, enableAdaptive: true  },
    MASTER: { label: '宗师', beamWidth: 12, temperature: 0.02, lookahead: true,  blunderRate: 0.00, riskScale: 1.15, tempoScale: 1.12, enableAdaptive: true  }
  };

  const ARCHETYPES = {
    SKIRMISHER:  { wDamage: 1.0542, wKill: 1.904, wControl: 1.0513, wSupport: 0.90, wTempo: 0.80, wObjective: 1.15, wRisk: 1.45, wFlank: 1.35, wBodyBlock: 0.35, repeatPenalty: 0.18 },
    BRUISER:     { wDamage: 1.35,   wKill: 2.00,  wControl: 0.65,   wSupport: 0.60, wTempo: 0.55, wObjective: 0.95, wRisk: 0.60, wFlank: 0.85, wBodyBlock: 0.85, repeatPenalty: 0.12 },
    CONTROLLER:  { wDamage: 0.90,   wKill: 1.55,  wControl: 1.55,   wSupport: 1.15, wTempo: 0.78, wObjective: 1.10, wRisk: 1.60, wFlank: 1.05, wBodyBlock: 0.25, repeatPenalty: 0.22 },
    SUPPORT:     { wDamage: 0.55,   wKill: 1.25,  wControl: 0.95,   wSupport: 1.90, wTempo: 0.58, wObjective: 1.05, wRisk: 1.75, wFlank: 0.60, wBodyBlock: 0.10, repeatPenalty: 0.10 },
    TANK:        { wDamage: 0.85,   wKill: 1.45,  wControl: 1.25,   wSupport: 1.15, wTempo: 0.62, wObjective: 1.35, wRisk: 0.38, wFlank: 0.55, wBodyBlock: 1.45, repeatPenalty: 0.15 },
    BOSS_MASTER: { wDamage: 1.20,   wKill: 2.05,  wControl: 1.35,   wSupport: 1.15, wTempo: 0.88, wObjective: 1.25, wRisk: 1.30, wFlank: 1.30, wBodyBlock: 0.75, repeatPenalty: 0.20 },
    GRUNT:       { wDamage: 1.10,   wKill: 1.30,  wControl: 0.30,   wSupport: 0.30, wTempo: 0.20, wObjective: 0.60, wRisk: 0.30, wFlank: 0.50, wBodyBlock: 0.20, repeatPenalty: 0.05 }
  };

  const SEMANTIC_ALIASES = {
    acupoint: 'DISABLE', stunned: 'DISABLE', frozen: 'DISABLE', paralyzed: 'DISABLE', sleep: 'DISABLE',
    rooted: 'ROOT', immobilized: 'ROOT', snared: 'ROOT',
    sealed_qinggong: 'SEAL_MOBILITY', silenced_move: 'SEAL_MOBILITY', grounded: 'SEAL_MOBILITY',
    broken_guard: 'VULNERABLE', armor_break: 'VULNERABLE', exposed: 'VULNERABLE', marked: 'VULNERABLE',
    poisoned: 'DOT', poison: 'DOT', bleeding: 'DOT', burning: 'DOT', internal_injury: 'DOT',
    defending: 'GUARD', guarding: 'GUARD', shield: 'GUARD', counter_stance: 'COUNTER',
    evading: 'EVADE', evasion: 'EVADE', stealth: 'EVADE', qinggong: 'MOBILITY_SKILL',
    empowered: 'EMPOWER', charged: 'EMPOWER', focused: 'EMPOWER',
    break_guard: 'ANTI_GUARD', internal_damage: 'ANTI_GUARD', true_damage: 'ANTI_GUARD', pierce: 'ANTI_GUARD'
  };

  const SEMANTIC_VALUE = {
    DISABLE: 0.8233, ROOT: 0.5648, SEAL_MOBILITY: 0.4837, VULNERABLE: 0.5456,
    DOT: 0.4213, WEAKEN: 0.42, TAUNT: 0.50, SILENCE: 0.55
  };

  const clamp01 = (v) => Math.max(0, Math.min(1, v));
  const logistic = (x, mid = 0.5, k = 8) => 1 / (1 + Math.exp(-k * (x - mid)));

  function normalizeTag(tag, customAliases) {
    if (!tag) return '';
    const k = String(tag);
    return (customAliases && customAliases[k]) || SEMANTIC_ALIASES[k] || k.toUpperCase();
  }

  function unitHasSemantic(unit, sem, customAliases) {
    return Array.isArray(unit?.statuses) && unit.statuses.some((s) => normalizeTag(s, customAliases) === sem);
  }

  function listHasSemantic(list, sem, customAliases) {
    return Array.isArray(list) && list.some((s) => normalizeTag(s, customAliases) === sem);
  }

  function createTopology(adapter = {}) {
    const posKey = typeof adapter.posKey === 'function'
      ? adapter.posKey
      : (p) => (p == null ? '' : (p.id !== undefined ? String(p.id) : (p.q !== undefined ? `${p.q},${p.r}` : `${p.x},${p.y}`)));
    const distance = typeof adapter.distance === 'function'
      ? adapter.distance
      : (a, b) => {
          if (!a || !b) return 999;
          if (a.q !== undefined && b.q !== undefined) {
            return (Math.abs(a.q - b.q) + Math.abs(a.q + a.r - b.q - b.r) + Math.abs(a.r - b.r)) / 2;
          }
          return Math.abs((a.x || 0) - (b.x || 0)) + Math.abs((a.y || 0) - (b.y || 0));
        };
    const hasLOS = typeof adapter.hasLOS === 'function' ? adapter.hasLOS : () => true;
    const getTileMeta = typeof adapter.getTileMeta === 'function'
      ? adapter.getTileMeta
      : () => ({ cover: 0, terrainBonus: 0, hazard: 0, surface: null });
    return { posKey, distance, hasLOS, getTileMeta };
  }

  function detectStance(team, state) {
    const powerOf = (list) => list.reduce((s, u) => s + Math.max(0, u.hp) * (u.threatPower ?? u.atk ?? 50) * (1 + (u.def || 0) / 120), 0);
    const allies = state.units.filter((u) => u.hp > 0 && u.team === team);
    const enemies = state.units.filter((u) => u.hp > 0 && u.team !== team && u.visible !== false);
    const ratio = powerOf(allies) / Math.max(1, powerOf(enemies));
    if (ratio < 0.80 || allies.length < enemies.length) return { stance: 'GUERRILLA_KITE', label: '游击风筝', powerRatio: Number(ratio.toFixed(2)) };
    if (ratio > 1.22) return { stance: 'ANTI_GUERRILLA_PIN', label: '包抄反游击', powerRatio: Number(ratio.toFixed(2)) };
    return { stance: 'BALANCED', label: '均衡博弈', powerRatio: Number(ratio.toFixed(2)) };
  }

  function buildThreatField(actor, state, adapter, topo, plugins) {
    const aliases = adapter.semanticAliases;
    const threat = new Map();
    const threatCount = new Map();
    const enemies = state.units.filter((u) => u.hp > 0 && u.team !== actor.team && u.visible !== false);
    const allies = state.units.filter((u) => u.hp > 0 && u.team === actor.team && u.id !== actor.id);

    for (const e of enemies) {
      if (e.canAct === false || unitHasSemantic(e, 'DISABLE', aliases)) continue;
      if (typeof adapter.getUnitThreatCells === 'function') {
        const seen = new Set();
        for (const c of (adapter.getUnitThreatCells(e, state) || [])) {
          const k = topo.posKey(c.pos || c);
          threat.set(k, (threat.get(k) || 0) + (c.threat ?? e.threatPower ?? e.atk ?? 50));
          if (!seen.has(k)) { seen.add(k); threatCount.set(k, (threatCount.get(k) || 0) + 1); }
        }
        continue;
      }
      const rooted = e.canMove === false || unitHasSemantic(e, 'ROOT', aliases);
      const move = rooted ? 0 : (e.moveRange ?? 0);
      const atkR = e.attackRangeMax ?? 1;
      const pwr = (e.threatPower ?? e.atk ?? 50) * (0.5 + 0.5 * clamp01(e.hp / (e.maxHp || 100)));
      for (const pos of (state._candidatePositions || [])) {
        const d = topo.distance(e.pos, pos);
        if (d > move + atkR) continue;
        if (d > 1 && move === 0 && !topo.hasLOS(e.pos, pos, state)) continue;
        const k = topo.posKey(pos);
        threat.set(k, (threat.get(k) || 0) + pwr * (d <= atkR ? 1.0 : 0.78));
        threatCount.set(k, (threatCount.get(k) || 0) + 1);
      }
    }

    const field = { threat, threatCount, maxThreat: 1, enemies, allies };
    for (const pl of plugins) {
      if (typeof pl.onBuildField === 'function') pl.onBuildField(field, { actor, state, adapter, topo });
    }
    field.maxThreat = Math.max(1, ...field.threat.values(), actor.maxHp || 100);
    return field;
  }

  function simulateShadow(state, actorId, act, adapter) {
    if (typeof adapter.simulateAction === 'function') return adapter.simulateAction(state, actorId, act);
    const units = state.units.map((u) => ({ ...u, statuses: [...(u.statuses || [])] }));
    const actor = units.find((u) => u.id === actorId);
    if (act.endPos) actor.pos = act.endPos;
    if (act.resourceCost) actor.resource = Math.max(0, (actor.resource ?? 0) - act.resourceCost);
    if (typeof act.remainingAp === 'number') actor.ap = act.remainingAp;
    if (act.predicted?.resourceRestore) actor.resource = Math.min(actor.maxResource || 100, (actor.resource ?? 0) + act.predicted.resourceRestore);
    if (act.predicted?.retaliationDmg > 0) actor.hp = Math.max(0, actor.hp - act.predicted.retaliationDmg);
    for (const st of (act.predicted?.selfStatuses || [])) if (!actor.statuses.includes(st)) actor.statuses.push(st);
    for (const t of (act.predicted?.targets || [])) {
      const tu = units.find((u) => u.id === (t.interceptedBy || t.unitId));
      if (!tu || tu.hp <= 0) continue;
      const pHit = typeof t.hitChance === 'number' ? clamp01(t.hitChance) : 1.0;
      const dmg = Math.round(((t.damage || 0) + (t.hazardDamage || 0)) * pHit);
      if (dmg > 0) tu.hp = Math.max(0, tu.hp - dmg);
      if (t.heal > 0) tu.hp = Math.min(tu.maxHp || 100, tu.hp + t.heal);
      if (t.displaceTo && tu.hp > 0) tu.pos = t.displaceTo;
      if (tu.hp > 0 && pHit >= 0.45) {
        for (const st of (t.applyStatuses || [])) if (!tu.statuses.includes(st)) tu.statuses.push(st);
      }
    }
    return { ...state, units };
  }

  function validateContract(actorId, state, legalActions, adapter = {}) {
    const errors = [];
    const topo = createTopology(adapter);
    const actor = state.units.find((u) => u.id === actorId);
    if (!actor) return { ok: false, errors: [`找不到行动单位: ${actorId}`] };
    const rooted = actor.canMove === false || unitHasSemantic(actor, 'ROOT', adapter.semanticAliases);
    for (const act of (legalActions || [])) {
      if (!act.id) errors.push('存在缺少唯一 id 的候选动作');
      if (rooted && act.endPos && topo.posKey(act.endPos) !== topo.posKey(actor.pos)) {
        errors.push(`违规动作[${act.id}]：角色已定身，不应产生位移至 ${topo.posKey(act.endPos)}`);
      }
      if ((act.resourceCost || 0) > (actor.resource ?? Infinity)) errors.push(`违规动作[${act.id}]：资源消耗超限`);
      if ((act.apCost || 0) > (actor.ap ?? Infinity)) errors.push(`违规动作[${act.id}]：AP 消耗超限`);
    }
    return { ok: errors.length === 0, errors };
  }

  // ==================== 创建可插拔微内核引擎实例 ====================
  function createEngine() {
    const plugins = [];

    function use(plugin) {
      if (!plugin || !plugin.name) throw new Error('插件必须包含 name 字段');
      if (!plugins.some((p) => p.name === plugin.name)) plugins.push(plugin);
      return engine;
    }

    function remove(pluginName) {
      const i = plugins.findIndex((p) => p.name === pluginName);
      if (i >= 0) plugins.splice(i, 1);
      return engine;
    }

    function listPlugins() {
      return plugins.map((p) => p.name);
    }

    function decideAction(actorId, state, legalActions, adapter = {}, options = {}) {
      const actor = state.units.find((u) => u.id === actorId);
      if (!actor || actor.hp <= 0 || !Array.isArray(legalActions) || legalActions.length === 0) return null;

      const diffKey = typeof options.difficulty === 'string' ? options.difficulty.toUpperCase() : 'HARD';
      const diff = typeof options.difficulty === 'object'
        ? { ...DIFFICULTY_PRESETS.HARD, ...options.difficulty }
        : (DIFFICULTY_PRESETS[diffKey] || DIFFICULTY_PRESETS.HARD);

      const topo = createTopology(adapter);
      const posMap = new Map();
      for (const u of state.units) if (u.pos) posMap.set(topo.posKey(u.pos), u.pos);
      for (const a of legalActions) if (a.endPos) posMap.set(topo.posKey(a.endPos), a.endPos);
      const enrichedState = { ...state, _candidatePositions: Array.from(posMap.values()) };

      const stance = detectStance(actor.team, enrichedState);
      const baseArch = ARCHETYPES[actor.archetype] || ARCHETYPES.SKIRMISHER;
      const profile = {
        ...baseArch,
        ...(actor.archetypeOverride || {}),
        beamWidth: diff.beamWidth,
        temperature: diff.temperature,
        lookahead: diff.lookahead,
        blunderRate: diff.blunderRate,
        semanticBoost: {},
        riskAversion: stance.powerRatio < 0.72 || (actor.hp / (actor.maxHp || 100)) < 0.28 ? -0.45 : (stance.powerRatio > 1.15 ? 0.65 : 0.35)
      };
      profile.wRisk *= diff.riskScale;
      profile.wTempo *= diff.tempoScale;

      // 动态看破对手近期习惯（困难 / 宗师开启）
      if (diff.enableAdaptive && Array.isArray(state.opponentHistory) && state.opponentHistory.length > 0) {
        const recent = state.opponentHistory.slice(-4).map((t) => normalizeTag(t, adapter.semanticAliases));
        const cnt = (arr) => recent.filter((x) => arr.includes(x)).length;
        if (cnt(['GUARD', 'COUNTER', 'HEAL', 'TURTLE']) >= 2) {
          profile.semanticBoost.ANTI_GUARD = 1.45;
          profile.semanticBoost.VULNERABLE = 1.38;
        }
        if (cnt(['KITE', 'RETREAT', 'EVADE', 'RANGED', 'MOBILITY_SKILL']) >= 2) {
          profile.semanticBoost.ROOT = 1.50;
          profile.semanticBoost.SEAL_MOBILITY = 1.50;
          profile.wTempo *= 1.20;
        }
        if (cnt(['BURST', 'EMPOWER', 'ULTIMATE']) >= 2) {
          profile.wRisk *= 1.20;
          profile.semanticBoost.DISABLE = 1.35;
          profile.semanticBoost.EVADE = 1.35;
        }
      }

      // 僵局破冰递增
      const stag = Math.max(0, state.stagnationTurns || 0);
      if (stag >= 2) {
        const f = Math.min(0.65, (stag - 1) * 0.18);
        profile.wDamage *= (1 + f);
        profile.wTempo *= (1 + f * 1.3);
        profile.wRisk *= Math.max(0.45, 1 - f * 0.65);
      }

      // 构造共享上下文供所有插件读写
      const ctx = {
        actorId, actor, state: enrichedState, legalActions, adapter, topo, diff, diffKey,
        stance, profile, options, plugins,
        blackboard: options.blackboard || { focusWeights: new Map(), primaryTargetId: null },
        pluginData: {},
        utils: { clamp01, logistic, normalizeTag, unitHasSemantic, listHasSemantic, simulateShadow }
      };

      // 插件阶段 1：回合前准备（小队黑板、迷雾、全局状态初始化）
      for (const pl of plugins) if (typeof pl.onPrepare === 'function') pl.onPrepare(ctx);
      ctx.field = buildThreatField(actor, enrichedState, adapter, topo, plugins);

      // 核心单步粗排 + 插件评分叠加
      const scored = legalActions.map((act) => {
        const breakdown = { base: 0, tempo: 0, counterRisk: 0, plugins: {} };
        const endPos = act.endPos || actor.pos;
        const endKey = topo.posKey(endPos);
        const startKey = topo.posKey(actor.pos);
        const hpRatio = clamp01(actor.hp / (actor.maxHp || 100));
        const resMax = actor.maxResource || 100;
        const resRatio = clamp01((actor.resource ?? resMax) / resMax);
        const pred = act.predicted || {};

        let dmgScore = 0, killScore = 0, ctrlScore = 0, supScore = 0, objScore = 0;
        let isKill = false;

        for (const t of (pred.targets || [])) {
          const effectiveId = t.interceptedBy || t.unitId;
          const target = enrichedState.units.find((u) => u.id === effectiveId);
          if (!target || target.hp <= 0) continue;
          const isEnemy = target.team !== actor.team;
          const focusMult = isEnemy ? (ctx.blackboard?.focusWeights?.get(target.id) || 1.0) : 1.0;
          const prio = (target.priority ?? 1.0) * focusMult;

          if (isEnemy) {
            const pHit = typeof t.hitChance === 'number' ? clamp01(t.hitChance) : 1.0;
            const rawDmg = (t.damage || 0) + (t.hazardDamage || 0);
            const effDmg = rawDmg * pHit;
            if (effDmg > 0) {
              let ratio = clamp01(effDmg / (target.maxHp || 100));
              if (listHasSemantic(act.tags, 'ANTI_GUARD', adapter.semanticAliases) && profile.semanticBoost.ANTI_GUARD) {
                ratio *= profile.semanticBoost.ANTI_GUARD;
              }
              dmgScore += ratio * 1.38 * prio;
              if (t.willKill || rawDmg >= target.hp) {
                killScore += pHit * prio;
                if (pHit >= 0.72) isKill = true;
              }
              if ((t.flankMult || 1.0) > 1.15) dmgScore += 0.24 * profile.wFlank * pHit;
            }
            for (const st of (t.applyStatuses || [])) {
              const sem = normalizeTag(st, adapter.semanticAliases);
              if (unitHasSemantic(target, sem, adapter.semanticAliases)) continue;
              ctrlScore += (SEMANTIC_VALUE[sem] || 0.26) * pHit * (profile.semanticBoost[sem] || 1.0) * prio;
            }
          } else {
            if (t.heal > 0) {
              const miss = 1 - clamp01(target.hp / (target.maxHp || 100));
              supScore += logistic(miss, 0.35, 9) * clamp01(t.heal / (target.maxHp || 100)) * 2.3 * prio;
            }
            if (t.shield > 0) supScore += clamp01(t.shield / (target.maxHp || 100)) * 1.1 * prio;
            if ((t.cleanseCount || 0) > 0) supScore += 0.55 * t.cleanseCount * prio;
          }
        }

        const endThreat = (ctx.field.threat.get(endKey) || 0) / ctx.field.maxThreat;
        const startThreat = (ctx.field.threat.get(startKey) || 0) / ctx.field.maxThreat;
        const gangUp = ctx.field.threatCount.get(endKey) || 0;
        const buffDecay = Math.pow(0.4523, Math.max(0, actor.consecutiveSelfBuffs || 0));

        for (const selfSt of (pred.selfStatuses || [])) {
          const sem = normalizeTag(selfSt, adapter.semanticAliases);
          if (sem === 'EVADE') supScore += (0.22 + endThreat * 0.65) * (profile.semanticBoost.EVADE || 1.0) * buffDecay;
          else if (sem === 'GUARD' || sem === 'COUNTER') supScore += (endThreat > 0.05 ? endThreat * (1.15 - hpRatio * 0.45) : 0.02) * buffDecay;
          else if (sem === 'EMPOWER') supScore += 0.48 * buffDecay;
        }
        if (pred.resourceRestore > 0) supScore += logistic(1 - resRatio, 0.55, 7) * clamp01(pred.resourceRestore / resMax) * 1.35 * buffDecay;

        for (const obj of (state.objectives || [])) {
          if (!obj.pos) continue;
          const d0 = topo.distance(actor.pos, obj.pos), d1 = topo.distance(endPos, obj.pos);
          if (d1 === 0) objScore += 0.85 * (obj.weight ?? 1.0);
          else if (d1 < d0) objScore += (d0 - d1) * 0.18 * (obj.weight ?? 1.0);
        }

        const tile = topo.getTileMeta(endPos, enrichedState);
        const coverMit = clamp01(tile.cover || 0) * 0.45;
        const gangPen = gangUp >= 2 ? (gangUp - 1) * (gangUp - 1) * 0.32 : 0;
        const effRisk = endThreat * (1 - coverMit) * (1.0 + (1 - hpRatio) * 1.45) + gangPen + (tile.hazard || 0);
        const escapeBonus = (startThreat > endThreat && (hpRatio < 0.50 || stance.stance === 'GUERRILLA_KITE'))
          ? (startThreat - endThreat) * (stance.stance === 'GUERRILLA_KITE' ? 1.15 : 0.90) : 0;

        const resPen = isKill ? 0 : ((act.resourceCost || 0) / resMax) * (resRatio < 0.35 ? 0.50 : 0.12);
        const sortEps = ((endPos.y ?? endPos.r ?? 0) - (actor.pos?.y ?? actor.pos?.r ?? 0)) * 0.0011 -
                        ((endPos.x ?? endPos.q ?? 0) - (actor.pos?.x ?? actor.pos?.q ?? 0)) * 0.0007;

        let coarse =
          profile.wDamage * dmgScore + profile.wKill * killScore + profile.wControl * ctrlScore +
          profile.wSupport * supScore + profile.wObjective * objScore + escapeBonus +
          (tile.terrainBonus || 0) * 0.28 + sortEps - profile.wRisk * effRisk - resPen;

        breakdown.base = Number(coarse.toFixed(2));
        breakdown.isKill = isKill;

        // 插件阶段 2：单步动作评分扩展（HTK省招 / 即时反击 / 概率方差 / 肉盾护主 / 体验导演等）
        for (const pl of plugins) {
          if (typeof pl.scoreAction === 'function') {
            const delta = pl.scoreAction(act, ctx, breakdown) || 0;
            if (delta !== 0) {
              coarse += delta;
              breakdown.plugins[pl.name] = Number(delta.toFixed(2));
            }
          }
        }

        return { action: act, coarseScore: coarse, finalScore: coarse, breakdown, followUpPlan: [] };
      });

      scored.sort((a, b) => b.coarseScore - a.coarseScore);
      const beam = scored.slice(0, profile.beamWidth);

      // 第二轮：2-Ply 影子推演 + 插件前瞻钩子
      for (const item of beam) {
        const act = item.action;
        const repPen = (act.actionKey && act.actionKey === actor.lastActionKey && !item.breakdown.isKill) ? profile.repeatPenalty : 0;

        if (!profile.lookahead) {
          item.finalScore = item.coarseScore - repPen;
          continue;
        }

        let terminalState = simulateShadow(enrichedState, actorId, act, adapter);
        let pluginLookaheadDelta = 0;

        for (const pl of plugins) {
          if (typeof pl.onLookahead === 'function') {
            const res = pl.onLookahead(item, terminalState, ctx);
            if (res && typeof res.delta === 'number') {
              pluginLookaheadDelta += res.delta;
              item.breakdown.plugins[`${pl.name}_2ply`] = Number(res.delta.toFixed(2));
            }
            if (res && res.terminalState) terminalState = res.terminalState;
            if (res && Array.isArray(res.followUpPlan)) item.followUpPlan = res.followUpPlan;
          }
        }

        // 通用下回合先手势能
        const nextActor = terminalState.units.find((u) => u.id === actorId);
        let tempoVal = 0;
        if (nextActor && nextActor.hp > 0) {
          const nextEnemies = terminalState.units.filter((u) => u.hp > 0 && u.team !== actor.team && u.visible !== false);
          const rooted = nextActor.canMove === false || unitHasSemantic(nextActor, 'ROOT', adapter.semanticAliases);
          const reach = (rooted ? 0 : (nextActor.moveRange ?? 3)) + (nextActor.attackRangeMax ?? 1);
          for (const e of nextEnemies) {
            const d = topo.distance(nextActor.pos, e.pos);
            const prio = (e.priority ?? 1.0) * (ctx.blackboard?.focusWeights?.get(e.id) || 1.0);
            let pot = d <= reach ? (0.44 * prio + (d <= (nextActor.attackRangeMax ?? 1) ? 0.24 : 0)) : Math.max(0, 1 - (d - reach) / 10) * 0.22 * prio;
            if (d <= reach && (unitHasSemantic(e, 'VULNERABLE', adapter.semanticAliases) || unitHasSemantic(e, 'DISABLE', adapter.semanticAliases))) pot += 0.32;
            if (pot > tempoVal) tempoVal = pot;
          }
          tempoVal = Math.min(tempoVal, 0.7222 * 2);
        }

        // 2-Ply 反打风险
        let counterRisk = 2.5;
        if (nextActor && nextActor.hp > 0) {
          const nf = buildThreatField(nextActor, terminalState, adapter, topo, plugins);
          const nk = topo.posKey(nextActor.pos);
          let inc = nf.threat.get(nk) || 0;
          const atkCnt = nf.threatCount.get(nk) || 0;
          const nt = topo.getTileMeta(nextActor.pos, terminalState);
          inc *= (1 - clamp01(nt.cover || 0) * 0.40);
          if (unitHasSemantic(nextActor, 'EVADE', adapter.semanticAliases)) inc *= 0.65;
          if (unitHasSemantic(nextActor, 'GUARD', adapter.semanticAliases)) inc *= 0.72;
          counterRisk = clamp01(inc / Math.max(1, nextActor.maxHp || 100)) * 1.35 + (inc >= nextActor.hp ? 1.95 : 0) + (atkCnt >= 2 ? (atkCnt - 1) * 0.35 : 0);
        }

        const tempoC = profile.wTempo * tempoVal;
        const riskC = profile.wRisk * counterRisk * 0.6518;
        item.breakdown.tempo = Number(tempoC.toFixed(2));
        item.breakdown.counterRisk = Number(riskC.toFixed(2));
        item.finalScore = item.coarseScore + pluginLookaheadDelta + tempoC - riskC - repPen;
      }

      beam.sort((a, b) => b.finalScore - a.finalScore);

      // 采样决策（含难度温度与合法失误率）
      const rand = typeof (options.rng || adapter.rng) === 'function' ? (options.rng || adapter.rng) : Math.random;
      let picked = beam[0];
      if (profile.blunderRate > 0 && beam.length > 1 && rand() < profile.blunderRate) {
        picked = beam[1 + Math.floor(rand() * (Math.min(beam.length, 4) - 1))];
      } else if (beam.length > 1 && profile.temperature > 0.005) {
        const maxS = beam[0].finalScore;
        const ws = beam.map((c) => Math.exp((c.finalScore - maxS) / profile.temperature));
        let r = rand() * ws.reduce((a, b) => a + b, 0);
        for (let i = 0; i < beam.length; i++) { r -= ws[i]; if (r <= 0) { picked = beam[i]; break; } }
      }

      return {
        action: picked.action,
        score: Number(picked.finalScore.toFixed(3)),
        difficulty: diff.label,
        stance,
        activePlugins: listPlugins(),
        followUpPlan: picked.followUpPlan,
        focusTargetId: ctx.blackboard?.primaryTargetId || null,
        debugTop3: beam.slice(0, 3).map((b) => ({
          id: b.action.id,
          label: b.action.label || b.action.actionKey || b.action.id,
          score: Number(b.finalScore.toFixed(2)),
          breakdown: b.breakdown,
          followUpPlan: b.followUpPlan
        }))
      };
    }

    const engine = { VERSION, use, remove, listPlugins, decideAction, validateContract };
    return engine;
  }

  const API = {
    VERSION, createEngine, validateContract,
    DIFFICULTY_PRESETS, ARCHETYPES, SEMANTIC_ALIASES, SEMANTIC_VALUE,
    createTopology, normalizeTag, unitHasSemantic, listHasSemantic
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else globalScope.OmniTacticsCore = API;
})(typeof window !== 'undefined' ? window : globalThis);
