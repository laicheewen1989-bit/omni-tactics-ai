/**
 * ============================================================================
 * Plugin 3: StochasticRiskPlugin — 稳定收招 vs 冒险赌命博弈插件
 *
 * 自动检测目标是否包含 hitChance / critChance / damageMin~Max：
 *   - 顺风局（riskAversion > 0）：严惩高方差与低命中赌博，优先 95% 稳健收招。
 *   - 绝境局（riskAversion < 0）：自动翻转风险偏好，奖励高暴击上限与翻盘赌命招。
 * ============================================================================
 */
(function (globalScope) {
  'use strict';

  function createStochasticRiskPlugin() {
    return {
      name: 'stochastic_risk',

      scoreAction(act, ctx) {
        if (ctx.diffKey === 'EASY') return 0; // 简单难度不做精细方差博弈
        const targets = act.predicted?.targets || [];
        let delta = 0;

        for (const t of targets) {
          const hasRng = (typeof t.hitChance === 'number' && t.hitChance < 0.999) ||
                         (typeof t.critChance === 'number' && t.critChance > 0) ||
                         (typeof t.damageMin === 'number' && typeof t.damageMax === 'number' && t.damageMax > t.damageMin);
          if (!hasRng) continue;

          const target = ctx.state.units.find((u) => u.id === (t.interceptedBy || t.unitId));
          if (!target || target.hp <= 0 || target.team === ctx.actor.team) continue;

          const pHit = typeof t.hitChance === 'number' ? ctx.utils.clamp01(t.hitChance) : 1.0;
          const pCrit = typeof t.critChance === 'number' ? ctx.utils.clamp01(t.critChance) : 0.0;
          const critMult = t.critMult || 1.5;
          const base = (typeof t.damageMin === 'number' && typeof t.damageMax === 'number')
            ? (t.damageMin + t.damageMax) / 2 : (t.damage || 0);
          const haz = t.hazardDamage || 0;
          const dNorm = base + haz;
          const dCrit = base * critMult + haz;

          // 补算核心未计入的暴击期望增量与暴击斩杀概率
          const critExtraDmg = pHit * pCrit * (dCrit - dNorm);
          if (critExtraDmg > 0) {
            delta += ctx.utils.clamp01(critExtraDmg / (target.maxHp || 100)) * 1.38 * ctx.profile.wDamage;
          }
          if (dNorm < target.hp && dCrit >= target.hp && pCrit > 0) {
            delta += (pHit * pCrit) * ctx.profile.wKill * (target.priority ?? 1.0);
          }

          // 二阶矩方差风险调整
          const mean = pHit * ((1 - pCrit) * dNorm + pCrit * dCrit);
          const m2 = pHit * ((1 - pCrit) * dNorm * dNorm + pCrit * dCrit * dCrit);
          const std = Math.sqrt(Math.max(0, m2 - mean * mean));
          const normStd = ctx.utils.clamp01(std / Math.max(1, target.maxHp || 100));

          delta -= ctx.profile.riskAversion * normStd * 0.58;
          if (ctx.profile.riskAversion > 0 && pHit < 0.65) {
            delta -= (0.65 - pHit) * 0.48; // 顺风拒绝无脑低命中赌博
          }
        }
        return delta;
      }
    };
  }

  const API = { createStochasticRiskPlugin };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else globalScope.OmniStochasticPlugin = API;
})(typeof window !== 'undefined' ? window : globalThis);
