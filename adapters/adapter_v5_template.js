/**
 * ============================================================================
 * OmniTacticsAI v5.0 Minimal Adapter Template (EN / 中文 Bilingual)
 *
 * Principle / 原则:
 *   Keep 100% of your game's movement, wall, LOS, root, and damage rules in the host.
 *   100% 保留原游戏的移动、高墙、视线、定身与伤害规则，仅通过本适配层喂入合法动作。
 * ============================================================================
 */
function runTacticalTurnV5(game, unit, difficulty = 'NORMAL') {
  const isNode = typeof module !== 'undefined' && module.exports;
  const Preset = isNode ? require('../presets/wuxia_preset.js') : window.WuxiaTacticsPreset;

  // Create once and reuse across turns / 创建一次引擎后全局复用
  game._omniV5 = game._omniV5 || Preset.createWuxiaTacticsEngine();

  // 1. Read-only battlefield snapshot / 打包只读战场快照
  const state = {
    units: game.getAliveUnits().map((u) => ({
      id: u.id, team: u.team,
      pos: { x: u.x, y: u.y },              // For hex grids use { q: u.q, r: u.r } / 六角格传 { q, r }
      hp: u.hp, maxHp: u.maxHp,
      resource: u.mp, maxResource: u.maxMp, // Mana / Qi / Energy / 内力或蓝量
      atk: u.atk, def: u.def,
      moveRange: u.moveRange,
      attackRangeMax: u.maxRange || 1,
      canMove: !u.isRooted,                 // Rooted/immobilized units -> false / 定身标 false
      canAct: !u.isStunned,                 // Stunned/disabled units -> false / 点穴晕眩标 false
      archetype: u.aiArchetype || 'SKIRMISHER', // SKIRMISHER|BRUISER|CONTROLLER|SUPPORT|TANK|BOSS_MASTER|GRUNT
      priority: u.isHealer ? 1.4 : 1.0,     // VIP/healer priority for body-blocking / 脆皮医者优先级
      statuses: u.statuses || [],           // e.g. ['rooted','broken_guard','poisoned','evading']
      lastActionKey: u.lastSkillId || null,
      consecutiveSelfBuffs: u.consecutiveBuffs || 0
    })),
    opponentHistory: game.recentPlayerHistory || [],         // Adaptive counter / 动态看破玩家习惯
    stagnationTurns: game.turnsWithoutDamage || 0,           // Anti-stall breaker / 僵局破冰计数
    focusedHitsThisRound: game.playerHitCountsThisRound || {} // Fun Director mercy / 体验导演防过度集火
  };

  // 2. Host enumerates 100% legal actions using its own rules / 由原游戏真实规则枚举合法动作
  const legalActions = game.enumerateLegalActions(unit).map((raw, i) => ({
    id: `act_${i}`,
    label: raw.displayName,
    actionKey: raw.skillId,
    endPos: { x: raw.endX, y: raw.endY },
    resourceCost: raw.mpCost || 0,
    cooldownCost: raw.cooldownTurns || 0,        // ★ For HTK cooldown economy / 供 HTK 省招插件计算冷却成本
    tags: raw.tags || [],
    predicted: {
      retaliationDmg: raw.expectedCounterDmg || 0, // ★ Immediate counter damage / 出手即挨的反击伤害
      targets: (raw.targets || []).map((t) => ({
        unitId: t.id,
        interceptedBy: t.guardedByUnitId || null,  // ★ Tank guard interception / 肉盾援护替挡者 ID
        damage: t.expectedDmg || 0,
        baselineDamage: t.basicAttackDmg || 0,     // ★ Basic attack baseline for HTK / 平砍基准伤害
        hitChance: t.hitChance,                    // ★ Optional [0..1] hit rate / 可选命中率
        critChance: t.critChance,                  // ★ Optional [0..1] crit rate / 可选暴击率
        critMult: t.critMult || 1.5,
        willKill: t.expectedDmg >= t.hp,
        flankMult: t.isBackstab ? 1.35 : 1.0,
        applyStatuses: t.applyStatuses || []
      })),
      selfStatuses: raw.selfStatuses || [],
      resourceRestore: raw.mpRestore || 0
    },
    rawPayload: raw                                // Returned verbatim / 原样透传返回给宿主执行
  }));

  // 3. Topology & true threat adapter / 宿主拓扑与真实威胁适配器
  const adapter = {
    distance: (a, b) => game.getRealPathDistance ? game.getRealPathDistance(a, b) : (Math.abs(a.x - b.x) + Math.abs(a.y - b.y)),
    hasLOS: (a, b) => game.hasLineOfSight ? game.hasLineOfSight(a, b) : true,
    getUnitThreatCells: (enemy) => game.getEnemyThreatTiles ? game.getEnemyThreatTiles(enemy.id) : [],
    checkPathBlocked: game.checkPathBlockedByTile ? (ePos, vPos, blkPos) => game.checkPathBlockedByTile(ePos, vPos, blkPos) : undefined
  };

  // 4. Optional contract check during development / 开发期合规自检
  const check = game._omniV5.validateContract(unit.id, state, legalActions, adapter);
  if (!check.ok) console.warn('[OmniTacticsAI Contract Warning]', check.errors);

  const dec = game._omniV5.decideAction(unit.id, state, legalActions, adapter, { difficulty });
  return dec ? dec.action.rawPayload : null;
}

if (typeof module !== 'undefined' && module.exports) module.exports = { runTacticalTurnV5, runWuxiaTurnV5: runTacticalTurnV5 };
