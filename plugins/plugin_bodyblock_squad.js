/**
 * ============================================================================
 * Plugin 4: SquadBodyBlockPlugin — 肉盾物理卡位护主 + 共享集火黑板 + 破防先手排序
 * ============================================================================
 */
(function (globalScope) {
  'use strict';

  function buildSquadBlackboard(team, state, adapter = {}) {
    const Core = typeof window !== 'undefined' ? window.OmniTacticsCore : require('../core/omniTacticsCore_v5.js');
    const topo = Core.createTopology(adapter);
    const allies = state.units.filter((u) => u.hp > 0 && u.team === team);
    const enemies = state.units.filter((u) => u.hp > 0 && u.team !== team && u.visible !== false);
    const focusWeights = new Map();

    const ranked = enemies.map((e) => {
      let teamDmg = 0;
      for (const a of allies) {
        if (topo.distance(a.pos, e.pos) <= (a.moveRange ?? 3) + (a.attackRangeMax ?? 1) + 1) teamDmg += (a.atk ?? 50);
      }
      const score = (e.priority ?? 1.0) * (teamDmg >= e.hp ? 1.48 : 1.0) * (1 + (1 - Math.min(1, e.hp / (e.maxHp || 100))) * 0.65);
      return { id: e.id, score };
    }).sort((a, b) => b.score - a.score);

    if (ranked[0]) focusWeights.set(ranked[0].id, 1.32);
    if (ranked[1]) focusWeights.set(ranked[1].id, 1.12);
    return { team, focusWeights, primaryTargetId: ranked[0]?.id || null };
  }

  function planTeamActivationOrder(team, state, getLegalActionsForUnit, adapter = {}) {
    const Core = typeof window !== 'undefined' ? window.OmniTacticsCore : require('../core/omniTacticsCore_v5.js');
    const blackboard = buildSquadBlackboard(team, state, adapter);
    const ready = state.units.filter((u) => u.hp > 0 && u.team === team && u.canAct !== false);
    const roleOrder = { CONTROLLER: 1, SUPPORT: 2, TANK: 3, BOSS_MASTER: 4, BRUISER: 5, SKIRMISHER: 6, GRUNT: 7 };

    const ordered = ready.map((u) => {
      const acts = typeof getLegalActionsForUnit === 'function' ? (getLegalActionsForUnit(u, state) || []) : [];
      const hasLethal = acts.some((a) => (a.predicted?.targets || []).some((t) => t.willKill && (t.hitChance ?? 1) >= 0.75));
      const hasDebuff = acts.some((a) => (a.predicted?.targets || []).some((t) =>
        (t.applyStatuses || []).some((st) => ['VULNERABLE', 'DISABLE', 'ROOT'].includes(Core.normalizeTag(st, adapter.semanticAliases)))
      ));
      return { unitId: u.id, rank: hasLethal ? 0 : (hasDebuff ? 1 : (roleOrder[u.archetype] || 5)) };
    }).sort((a, b) => a.rank - b.rank);

    return { blackboard, activationOrder: ordered.map((o) => o.unitId) };
  }

  function createSquadBodyBlockPlugin() {
    return {
      name: 'squad_bodyblock',

      onPrepare(ctx) {
        if (ctx.diffKey === 'HARD' || ctx.diffKey === 'MASTER') {
          if (!ctx.options.blackboard) {
            ctx.blackboard = buildSquadBlackboard(ctx.actor.team, ctx.state, ctx.adapter);
          }
        }
      },

      scoreAction(act, ctx) {
        if (ctx.diffKey === 'EASY' || ctx.profile.wBodyBlock <= 0.15) return 0;
        const { actor, field, topo, adapter, state } = ctx;
        const vips = field.allies.filter((a) =>
          (a.hp / (a.maxHp || 100) < 0.62) || (a.priority || 1.0) >= 1.20 || a.archetype === 'SUPPORT' || a.archetype === 'CONTROLLER'
        );
        if (vips.length === 0 || field.enemies.length === 0) return 0;

        const endPos = act.endPos || actor.pos;
        const actorTough = actor.hp * (1 + (actor.def || 0) / 80);
        let best = 0;

        for (const vip of vips) {
          const vipTough = vip.hp * (1 + (vip.def || 0) / 80);
          if (actorTough < vipTough * 0.85 && actor.archetype !== 'TANK') continue;
          const urgency = (vip.priority || 1.0) * (1.25 - ctx.utils.clamp01(vip.hp / (vip.maxHp || 100)) * 0.5);
          const dVip = topo.distance(endPos, vip.pos);

          for (const e of field.enemies) {
            if (e.canAct === false) continue;
            const dEV = topo.distance(e.pos, vip.pos);
            if (dEV > (e.moveRange ?? 3) + (e.attackRangeMax ?? 1) + 2) continue;

            if (typeof adapter.checkPathBlocked === 'function' && adapter.checkPathBlocked(e.pos, vip.pos, endPos, state)) {
              best = Math.max(best, 1.05 * urgency);
              continue;
            }
            const dEM = topo.distance(e.pos, endPos);
            let val = 0;
            if ((dEM + dVip) <= (dEV + 1) && dEM < dEV && dVip <= 2) val += 0.58 * urgency;
            if (dEM === 1 && dVip <= dEV) val += 0.34 * urgency;
            if (val > best) best = val;
          }
        }
        return best * ctx.profile.wBodyBlock;
      }
    };
  }

  const API = { createSquadBodyBlockPlugin, buildSquadBlackboard, planTeamActivationOrder };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else globalScope.OmniSquadPlugin = API;
})(typeof window !== 'undefined' ? window : globalThis);
