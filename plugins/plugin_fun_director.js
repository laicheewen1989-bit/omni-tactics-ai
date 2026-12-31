/**
 * ============================================================================
 * Plugin 5: FunDirectorPlugin — 商业级体验导演（防止无限恶心风筝 & 普通难度防集火秒人）
 *
 * 商业战棋的秘密：AI 不仅要聪明，还要让玩家打得爽！
 *   - 防无限风筝：若连续多回合零伤害纯拉扯，强制降低纯逃跑欲望、鼓励接战对决。
 *   - 仁慈反集火（仅 EASY/NORMAL）：若某玩家角色本回合已被 2+ 次集火且濒死，轻微抑制第 3 刀过度围殴。
 *   - HARD / MASTER 保持纯粹冷血竞技，不给玩家暗中放水。
 * ============================================================================
 */
(function (globalScope) {
  'use strict';

  function createFunDirectorPlugin(config = {}) {
    const maxKiteTurns = config.maxConsecutiveKiteTurns ?? 2;
    const mercyMaxFocus = config.normalMercyMaxFocus ?? 2;

    return {
      name: 'fun_director',

      scoreAction(act, ctx) {
        let delta = 0;
        const targets = act.predicted?.targets || [];
        const hasDamage = targets.some((t) => (t.damage || 0) > 0);

        // 1) 防无限纯拉扯恶心玩家（全难度通用：超过 maxKiteTurns 回合不交手则推动正面交锋）
        if (!hasDamage && (ctx.state.stagnationTurns || 0) >= maxKiteTurns) {
          delta -= 0.42;
        }

        // 2) 普通 / 简单难度的仁慈反集火保护（避免新手一回合被三个敌人连刀秒掉主角）
        if ((ctx.diffKey === 'EASY' || ctx.diffKey === 'NORMAL') && ctx.state.focusedHitsThisRound) {
          for (const t of targets) {
            const hits = ctx.state.focusedHitsThisRound[t.unitId] || 0;
            if (hits >= mercyMaxFocus) {
              delta -= (ctx.diffKey === 'EASY' ? 0.95 : 0.48);
            }
          }
        }
        return delta;
      }
    };
  }

  const API = { createFunDirectorPlugin };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else globalScope.OmniFunDirectorPlugin = API;
})(typeof window !== 'undefined' ? window : globalThis);
