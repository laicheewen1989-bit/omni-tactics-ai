/**
 * ============================================================================
 * WuxiaTacticsPreset v5.0 — 一键装配武侠/经典明牌战棋引擎
 *
 * 只挂载与传统单行动、明牌战棋 100% 契合的 5 大实战插件，绝不引入 AP 连招或战争迷雾：
 *   1. htk_economy       (单目标精准省招 + 溢伤/CD 惜招)
 *   2. retaliation_guard (即时反击换血 + 援护替挡博弈)
 *   3. stochastic_risk   (顺风稳杀 vs 绝境冒险赌命)
 *   4. squad_bodyblock   (肉盾物理卡位护主 + 集火黑板与破防先手)
 *   5. fun_director      (防无限恶心风筝 + 普通难度反集火保护)
 * ============================================================================
 */
(function (globalScope) {
  'use strict';

  function createWuxiaTacticsEngine(options = {}) {
    const isNode = typeof module !== 'undefined' && module.exports;
    const Core   = isNode ? require('../core/omniTacticsCore_v5.js') : globalScope.OmniTacticsCore;
    const HTK    = isNode ? require('../plugins/plugin_htk_economy.js') : globalScope.OmniHTKPlugin;
    const Retal  = isNode ? require('../plugins/plugin_retaliation_guard.js') : globalScope.OmniRetaliationPlugin;
    const Stoch  = isNode ? require('../plugins/plugin_stochastic_risk.js') : globalScope.OmniStochasticPlugin;
    const Squad  = isNode ? require('../plugins/plugin_bodyblock_squad.js') : globalScope.OmniSquadPlugin;
    const FunDir = isNode ? require('../plugins/plugin_fun_director.js') : globalScope.OmniFunDirectorPlugin;

    const engine = Core.createEngine()
      .use(HTK.createHTKEconomyPlugin(options.htk))
      .use(Retal.createRetaliationGuardPlugin(options.retaliation))
      .use(Stoch.createStochasticRiskPlugin())
      .use(Squad.createSquadBodyBlockPlugin());

    if (options.enableFunDirector !== false) {
      engine.use(FunDir.createFunDirectorPlugin(options.funDirector));
    }
    return engine;
  }

  const API = { createWuxiaTacticsEngine };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else globalScope.WuxiaTacticsPreset = API;
})(typeof window !== 'undefined' ? window : globalThis);
