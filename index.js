'use strict';

const Core = require('./core/omniTacticsCore_v5.js');
const HTK = require('./plugins/plugin_htk_economy.js');
const Retaliation = require('./plugins/plugin_retaliation_guard.js');
const Stochastic = require('./plugins/plugin_stochastic_risk.js');
const Squad = require('./plugins/plugin_bodyblock_squad.js');
const FunDirector = require('./plugins/plugin_fun_director.js');
const Optional = require('./plugins/plugin_optional_ap_fog.js');
const WuxiaPreset = require('./presets/wuxia_preset.js');

module.exports = {
  VERSION: Core.VERSION,
  createEngine: Core.createEngine,
  validateContract: Core.validateContract,
  createClassicSRPGEngine: WuxiaPreset.createWuxiaTacticsEngine,
  createWuxiaTacticsEngine: WuxiaPreset.createWuxiaTacticsEngine,
  DIFFICULTY_PRESETS: Core.DIFFICULTY_PRESETS,
  ARCHETYPES: Core.ARCHETYPES,
  SEMANTIC_ALIASES: Core.SEMANTIC_ALIASES,
  plugins: {
    createHTKEconomyPlugin: HTK.createHTKEconomyPlugin,
    createRetaliationGuardPlugin: Retaliation.createRetaliationGuardPlugin,
    createStochasticRiskPlugin: Stochastic.createStochasticRiskPlugin,
    createSquadBodyBlockPlugin: Squad.createSquadBodyBlockPlugin,
    createFunDirectorPlugin: FunDirector.createFunDirectorPlugin,
    createMultiStepAPPlugin: Optional.createMultiStepAPPlugin,
    createFogOfWarPlugin: Optional.createFogOfWarPlugin
  },
  utils: {
    buildSquadBlackboard: Squad.buildSquadBlackboard,
    planTeamActivationOrder: Squad.planTeamActivationOrder,
    createBeliefTracker: Optional.createBeliefTracker,
    createTopology: Core.createTopology
  }
};
