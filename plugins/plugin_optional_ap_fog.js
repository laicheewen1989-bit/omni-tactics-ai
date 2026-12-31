/**
 * ============================================================================
 * Optional Plugins: MultiStepAPPlugin & FogOfWarPlugin
 *
 * 注意：仅在你的游戏【确实拥有多段 AP 连招、元素地表或战争迷雾】时才挂载；
 *      传统单行动、明牌武侠战棋完全不需要引入此文件！
 * ============================================================================
 */
(function (globalScope) {
  'use strict';

  const ELEMENTAL_REACTIONS = [
    { primer: 'WET', trigger: 'LIGHTNING', bonus: 0.68 },
    { primer: 'WET', trigger: 'ICE', bonus: 0.72 },
    { primer: 'OILED', trigger: 'FIRE', bonus: 0.75 },
    { primer: 'POISON_CLOUD', trigger: 'FIRE', bonus: 0.80 }
  ];

  function createMultiStepAPPlugin(config = {}) {
    const maxDepth = config.maxDepth ?? 2;
    const apBeamWidth = config.apBeamWidth ?? 3;
    const stepDiscount = 0.9219;

    function searchChain(actorId, stateAfter, remAp, depth, ctx) {
      if (remAp <= 0 || depth <= 0 || typeof ctx.adapter.getFollowUpActions !== 'function') {
        return { score: 0, terminalState: stateAfter, plan: [] };
      }
      const actor = stateAfter.units.find((u) => u.id === actorId);
      if (!actor || actor.hp <= 0) return { score: 0, terminalState: stateAfter, plan: [] };
      const followUps = ctx.adapter.getFollowUpActions(actor, stateAfter, remAp) || [];
      if (followUps.length === 0) return { score: 0, terminalState: stateAfter, plan: [] };

      const scored = followUps.map((fa) => {
        let s = 0;
        for (const t of (fa.predicted?.targets || [])) {
          const tu = stateAfter.units.find((u) => u.id === t.unitId);
          if (!tu || tu.hp <= 0 || tu.team === actor.team) continue;
          s += ctx.utils.clamp01((t.damage || 0) / (tu.maxHp || 100)) * 1.4 + (t.willKill ? 1.8 : 0);
          if (fa.element) {
            const trig = ctx.utils.normalizeTag(fa.element, ctx.adapter.semanticAliases);
            for (const rx of ELEMENTAL_REACTIONS) {
              if (rx.trigger === trig && ctx.utils.unitHasSemantic(tu, rx.primer, ctx.adapter.semanticAliases)) s += rx.bonus;
            }
          }
        }
        return { act: fa, score: s };
      }).sort((a, b) => b.score - a.score).slice(0, apBeamWidth);

      let best = { score: 0, terminalState: stateAfter, plan: [] };
      for (const c of scored) {
        const nextSt = ctx.utils.simulateShadow(stateAfter, actorId, c.act, ctx.adapter);
        const nextAp = Math.max(0, c.act.remainingAp ?? (remAp - (c.act.apCost || 1)));
        const sub = searchChain(actorId, nextSt, nextAp, depth - 1, ctx);
        const total = c.score * stepDiscount + sub.score;
        if (total > best.score) {
          best = { score: total, terminalState: sub.terminalState, plan: [c.act.label || c.act.id, ...sub.plan] };
        }
      }
      return best;
    }

    return {
      name: 'multistep_ap_elemental',
      scoreAction(act, ctx) {
        let bonus = 0;
        if (act.element) {
          const trig = ctx.utils.normalizeTag(act.element, ctx.adapter.semanticAliases);
          for (const t of (act.predicted?.targets || [])) {
            const tu = ctx.state.units.find((u) => u.id === t.unitId);
            if (!tu || tu.team === ctx.actor.team) continue;
            const surf = ctx.topo.getTileMeta(tu.pos, ctx.state).surface;
            for (const rx of ELEMENTAL_REACTIONS) {
              if (rx.trigger === trig && (ctx.utils.unitHasSemantic(tu, rx.primer, ctx.adapter.semanticAliases) || (surf && ctx.utils.normalizeTag(surf) === rx.primer))) {
                bonus += rx.bonus;
              }
            }
          }
        }
        return bonus;
      },
      onLookahead(item, stateAfter, ctx) {
        if ((item.action.remainingAp || 0) <= 0) return null;
        const res = searchChain(ctx.actorId, stateAfter, item.action.remainingAp, maxDepth, ctx);
        return { delta: res.score, terminalState: res.terminalState, followUpPlan: res.plan };
      }
    };
  }

  function createBeliefTracker() {
    const memories = new Map();
    return {
      update(visibleUnits, myTeam) {
        const seen = new Set();
        for (const u of (visibleUnits || [])) {
          if (u.hp <= 0 || u.team === myTeam) continue;
          seen.add(u.id);
          memories.set(u.id, { id: u.id, team: u.team, pos: u.pos, atk: u.atk ?? 50, moveRange: u.moveRange ?? 3, attackRangeMax: u.attackRangeMax ?? 1, turnsAgo: 0 });
        }
        for (const [id, m] of memories.entries()) {
          if (!seen.has(id)) { m.turnsAgo++; if (m.turnsAgo > 5) memories.delete(id); }
        }
      },
      getUnseenMemories() { return Array.from(memories.values()).filter((m) => m.turnsAgo > 0); }
    };
  }

  function createFogOfWarPlugin() {
    return {
      name: 'fog_of_war',
      onBuildField(field, { actor, state, topo }) {
        for (const g of (state.unseenMemories || [])) {
          if (g.team === actor.team || !g.pos) continue;
          const conf = Math.exp(-0.3517 * Math.max(1, g.turnsAgo || 1));
          if (conf < 0.12) continue;
          const rad = (g.moveRange ?? 3) * Math.min(g.turnsAgo || 1, 2) + (g.attackRangeMax ?? 1);
          for (const pos of (state._candidatePositions || [])) {
            const d = topo.distance(g.pos, pos);
            if (d <= rad) {
              const k = topo.posKey(pos);
              field.threat.set(k, (field.threat.get(k) || 0) + (g.atk ?? 50) * conf * 0.85 * Math.max(0.35, 1 - d / (rad + 2)));
            }
          }
        }
      },
      scoreAction(act, ctx) {
        if (ctx.field.enemies.length > 0 || typeof ctx.adapter.getNewRevealCount !== 'function') return 0;
        const rev = ctx.adapter.getNewRevealCount(ctx.actor, act.endPos || ctx.actor.pos, ctx.state) || 0;
        return Math.min(rev, 12) / 12 * 0.72;
      }
    };
  }

  const API = { createMultiStepAPPlugin, createFogOfWarPlugin, createBeliefTracker };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else globalScope.OmniOptionalPlugins = API;
})(typeof window !== 'undefined' ? window : globalThis);
