/**
 * ============================================================================
 * Plugin 1: HTKEconomyPlugin — 单目标精准「省招算法 (HTK 跃迁)」+ 溢伤/CD 惜招
 *
 * 解决痛点：
 *   - 估算每个目标靠常态可复读攻击还需要挨几招才死（Hits-To-Kill, HTK）。
 *   - 只有当高耗蓝/长CD绝学真正把击杀回合数压缩（ΔHTK <= -1，如3招变2招或直接收割）时才重奖；
 *   - 若交了大招后剩余血量仍要补同样多的平砍（ΔHTK == 0），果断扣分省招留给下一回合或破防后！
 *   - 对残血目标交大招造成的【溢伤浪费 (Overkill)】与【冷却机会成本】自动惩罚。
 * ============================================================================
 */
(function (globalScope) {
  'use strict';

  function createHTKEconomyPlugin(config = {}) {
    const stepBonus = config.htkStepBonus ?? 0.7531;
    const wastePenaltyWeight = config.wastePenaltyWeight ?? 0.65;
    const overkillPenaltyWeight = config.overkillPenaltyWeight ?? 0.45;

    return {
      name: 'htk_economy',

      // 回合前：为每个敌人估算“常态攻击基准伤害（0 CD / 低消耗可复读招式）”
      onPrepare(ctx) {
        const baselineByTarget = new Map();
        const defaultAtk = Math.max(15, (ctx.actor.atk || 50) * 0.9);

        for (const act of ctx.legalActions) {
          const isRepeatable = (act.cooldownCost || 0) === 0 && (act.resourceCost || 0) <= Math.max(5, (ctx.actor.maxResource || 100) * 0.08);
          if (!isRepeatable) continue;
          for (const t of (act.predicted?.targets || [])) {
            const tid = t.interceptedBy || t.unitId;
            const d = (t.damage || 0) + (t.hazardDamage || 0);
            if (d > (baselineByTarget.get(tid) || 0)) baselineByTarget.set(tid, d);
          }
        }
        ctx.pluginData.baselineByTarget = baselineByTarget;
        ctx.pluginData.defaultBaseline = defaultAtk;
      },

      scoreAction(act, ctx) {
        const targets = act.predicted?.targets || [];
        if (targets.length === 0) return 0;

        const cdCost = act.cooldownCost || 0;
        const resCost = act.resourceCost || 0;
        const resRatioCost = resCost / Math.max(1, ctx.actor.maxResource || 100);
        const isExpensive = cdCost > 0 || resRatioCost >= 0.15;

        let delta = 0;

        for (const t of targets) {
          const tid = t.interceptedBy || t.unitId;
          const target = ctx.state.units.find((u) => u.id === tid);
          if (!target || target.hp <= 0 || target.team === ctx.actor.team) continue;

          const pHit = typeof t.hitChance === 'number' ? ctx.utils.clamp01(t.hitChance) : 1.0;
          const rawDmg = (t.damage || 0) + (t.hazardDamage || 0);
          if (rawDmg <= 0) continue;

          const baseDmg = Math.max(
            10,
            t.baselineDamage || ctx.pluginData.baselineByTarget.get(tid) || (ctx.pluginData.defaultBaseline - (target.def || 0) * 0.35)
          );

          // 算清“用平砍需要几招” vs “用这招之后再接平砍总共需要几招”
          const htkBaseline = Math.ceil(target.hp / baseDmg);
          const hpAfter = Math.max(0, target.hp - rawDmg);
          const htkWithAction = hpAfter === 0 ? 1 : (1 + Math.ceil(hpAfter / baseDmg));
          const savedHits = htkBaseline - htkWithAction; // >0 代表真实省下了整整几个回合！

          if (savedHits > 0) {
            // 真正压缩了击杀步数（3招压成2招、2招压成1招稳杀）-> 大幅奖励
            delta += Math.min(savedHits, 2) * stepBonus * pHit * (target.priority ?? 1.0);
          } else if (isExpensive && hpAfter > 0 && !(t.applyStatuses && t.applyStatuses.length > 0)) {
            // 纯伤害大招打完居然【一招都没省下来】（ΔHTK <= 0）-> 惜招扣分！
            const opportunityCost = (cdCost * 0.16 + resRatioCost * 0.85) * wastePenaltyWeight;
            delta -= opportunityCost;
          }

          // 杀鸡用牛刀检测（溢伤浪费）：例如敌人剩 35 血，平砍能稳杀，却交 3 回合 CD 的 120 伤大招
          if (isExpensive && hpAfter === 0 && baseDmg >= target.hp) {
            const overkillRatio = Math.max(0, (rawDmg - target.hp) / Math.max(1, rawDmg));
            const cdWaste = cdCost * 0.18 + resRatioCost * 0.7;
            delta -= (overkillRatio * overkillPenaltyWeight + cdWaste);
          }
        }

        return delta;
      }
    };
  }

  const API = { createHTKEconomyPlugin };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else globalScope.OmniHTKPlugin = API;
})(typeof window !== 'undefined' ? window : globalThis);
