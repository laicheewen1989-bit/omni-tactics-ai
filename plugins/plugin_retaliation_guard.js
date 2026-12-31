/**
 * ============================================================================
 * Plugin 2: RetaliationGuardPlugin — 即时反击换血 + 援护替挡博弈
 *
 * 适用：武侠战棋、火焰纹章、天地劫、梦幻模拟战、机战等存在【出手即挨反击】或【护卫替挡】机制的游戏。
 * 宿主只需在 act.predicted 中提供：
 *   - retaliationDmg: 本次出招后立即承受的反击伤害（若斩杀/远程白嫖/点穴则为 0）
 *   - targets[i].interceptedBy: 若敌方肉盾触发援护替挡，填入替挡者的 unitId
 * ============================================================================
 */
(function (globalScope) {
  'use strict';

  function createRetaliationGuardPlugin(config = {}) {
    const selfKillPenalty = config.selfKillPenalty ?? 2.40;
    const tradeWeight = config.tradeWeight ?? 1.25;
    const freePokeBonus = config.freePokeBonus ?? 0.28;

    return {
      name: 'retaliation_guard',

      scoreAction(act, ctx) {
        const pred = act.predicted || {};
        const targets = pred.targets || [];
        const hasEnemyHit = targets.some((t) => {
          const tu = ctx.state.units.find((u) => u.id === (t.interceptedBy || t.unitId));
          return tu && tu.team !== ctx.actor.team && ((t.damage || 0) > 0 || (t.applyStatuses || []).length > 0);
        });
        if (!hasEnemyHit) return 0;

        const retDmg = pred.retaliationDmg || 0;
        let delta = 0;

        if (retDmg > 0) {
          // 1) 即时自杀红线：出手就会被对方反击当场打死（除非换掉极高价值 Boss）
          if (retDmg >= ctx.actor.hp) {
            const killedHighValue = targets.some((t) => t.willKill && (ctx.state.units.find((u) => u.id === t.unitId)?.priority ?? 1.0) >= 1.5);
            delta -= killedHighValue ? selfKillPenalty * 0.45 : selfKillPenalty;
          } else {
            // 2) 即时换血比评估：按自身最大血量比例扣减，残血时对反击极度敏感
            const hpRatio = ctx.utils.clamp01(ctx.actor.hp / (ctx.actor.maxHp || 100));
            const retRatio = ctx.utils.clamp01(retDmg / Math.max(1, ctx.actor.maxHp || 100));
            delta -= retRatio * tradeWeight * (1.0 + (1 - hpRatio) * 1.15) * (ctx.profile.wRisk / 1.1);
          }
        } else {
          // 3) 无伤白嫖奖励：远程射程外点杀、点穴封反击、或直接一刀秒杀免吃反击
          delta += freePokeBonus;
        }

        // 4) 敌方护卫替挡惩罚：本来想切后排脆皮，但被高防铁壁援护拦下且打不动，轻微扣分鼓励先破防/点穴护卫
        for (const t of targets) {
          if (t.interceptedBy && t.interceptedBy !== t.unitId) {
            const guardUnit = ctx.state.units.find((u) => u.id === t.interceptedBy);
            if (guardUnit && (t.damage || 0) < guardUnit.maxHp * 0.22 && !t.willKill) {
              delta -= 0.24;
            }
          }
        }

        return delta;
      }
    };
  }

  const API = { createRetaliationGuardPlugin };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else globalScope.OmniRetaliationPlugin = API;
})(typeof window !== 'undefined' ? window : globalThis);
