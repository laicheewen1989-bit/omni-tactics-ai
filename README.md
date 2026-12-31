<div align="center">

# ⚔️ OmniTacticsAI v5.0

**Zero-Dependency, Rule-Agnostic Tactical AI Micro-Kernel + Plugin Bus for Turn-Based Strategy, SRPG & Wuxia Grid Games**

[![License: MIT](https://img.shields.io/badge/License-MIT-emerald.svg)](LICENSE)
[![Zero Dependencies](https://img.shields.io/badge/Dependencies-0-blue.svg)](#quick-start)
[![JS / Node / Browser](https://img.shields.io/badge/Runtime-Browser%20%7C%20Node.js-f59e0b.svg)](#quick-start)
[![IoC Architecture](https://img.shields.io/badge/Architecture-IoC%20Micro--Kernel-a778ff.svg)](#why-omnitacticsai)

[简体中文文档 (Chinese README)](./README.zh-CN.md) · [🎮 Live Bilingual Demo (EN / 中文)](./index.html?lang=en) · [🤖 60s AI Integration Prompt](./AI_HANDOFF_PROMPT.txt)

</div>

---

## Why OmniTacticsAI?

Most open-source tactical game AIs fail in real production for two reasons:
1. **Tightly coupled rules**: The AI hardcodes its own pathfinding or movement rules, immediately breaking when your game distinguishes **high walls vs. leapable low obstacles**, **rooted/immobilized units**, **hex grids**, or **mobility skills that consume a full turn**.
2. **Rigid 1-Ply behavior**: Behavior Trees explode as you add dozens of skills, while pure 1-Ply Utility AI dives into 3-on-1 death traps, wastes 3-turn cooldown ultimates on low-HP enemies, or commits suicide into counter-attack units.

**OmniTacticsAI v5.0 solves both with Inversion of Control (IoC) + a Pluggable Micro-Kernel:**
- **Your Game Owns the Rules**: The host enumerates `legalActions` using its own true pathfinding, LOS, wall, and AP/mana rules. Illegal wall-clips or rooted moves are **structurally impossible** (verified via `validateContract()`).
- **The Kernel Owns the Brain**: Spatial threat heatmaps + multi-attacker gang-up penalty + 2-Ply shadow lookahead + 4 pure-intelligence difficulty tiers (`EASY` / `NORMAL` / `HARD` / `MASTER`) with **zero stat cheating**.
- **Zero Bloat via Plugin Bus**: Only mount the plugins that match your game's mechanics. Classic single-action SRPGs never pay for AP-chain or Fog-of-War code.

---

## ✨ Core Micro-Kernel & Modular Plugins

| Module | File | What It Adds to Your AI |
| :--- | :--- | :--- |
| **Micro-Kernel** | `core/omniTacticsCore_v5.js` | Topology-agnostic (`x,y` square, `q,r` hex, node graph), threat & gang-up heatmaps, 2-Ply counter-risk lookahead, tempo evaluation for 0-damage positioning/mobility skills, 4 difficulty presets, adaptive player-habit countering |
| **✂️ HTK Economy** | `plugins/plugin_htk_economy.js` | Calculates exact **Hits-To-Kill (HTK)** per target. Saves long-CD ultimates when `ΔHTK = 0`, unleashes burst when compressing 3 hits → 2 hits, and penalizes overkill waste on low-HP foes |
| **🛡️ Retaliation & Guard** | `plugins/plugin_retaliation_guard.js` | Evaluates immediate counter-attack damage (`retaliationDmg`) & tank interception (`interceptedBy`); avoids suicidal melee trades and favors free ranged pokes or lethal finishers |
| **🎲 Stochastic Risk** | `plugins/plugin_stochastic_risk.js` | Variance-aware hit/crit math: plays **95% reliable kills** when ahead, automatically flips to **risk-seeking crit gambles** when cornered at low HP |
| **🏰 Squad & Body-Block** | `plugins/plugin_bodyblock_squad.js` | Shared focus-fire blackboard, debuff-before-burst activation ordering, and tank chokepoint body-blocking to shield vulnerable healers/VIPs |
| **🎭 Fun Director** | `plugins/plugin_fun_director.js` | Commercial-grade pacing: caps endless unfun kiting loops and softens 3-on-1 focus-fire on `EASY`/`NORMAL` while keeping `HARD`/`MASTER` ruthless |
| **⚡ AP & Fog (Optional)** | `plugins/plugin_optional_ap_fog.js` | Recursive multi-step AP combo beam search, elemental surface reactions (`WET+LIGHTNING`, `OILED+FIRE`), and Fog-of-War ghost ambush memory (`createBeliefTracker`) |

---

## 📊 Comparison vs. Common Tactical AI Approaches

| Approach | Legal-Rule Safety | Multi-Skill Scalability | 2-Ply Risk & Kiting | Cross-Engine Portability |
| :--- | :---: | :---: | :---: | :---: |
| **FSM / Behavior Trees** | Manual | Low (Rule explosion) | Poor | Medium |
| **Pure 1-Ply Utility AI** | Medium | High | Poor (Suicidal greed) | High |
| **Raw Minimax / MCTS** | High | Slow (Branching lag) | High | Low (Frame drops) |
| **OmniTacticsAI v5.0** | **100% Guaranteed (IoC)** | **High (Tag-driven)** | **High (< 5ms/turn)** | **Zero-dep JS (Easy C#/GDScript port)** |

---

## 🚀 Quick Start (60 Seconds)

### Option 1: Browser (No Build Step Required)
```html
<script src="./core/omniTacticsCore_v5.js"></script>
<script src="./plugins/plugin_htk_economy.js"></script>
<script src="./plugins/plugin_retaliation_guard.js"></script>
<script src="./plugins/plugin_stochastic_risk.js"></script>
<script src="./plugins/plugin_bodyblock_squad.js"></script>
<script src="./plugins/plugin_fun_director.js"></script>
<script src="./presets/wuxia_preset.js"></script>
<script>
  const engine = WuxiaTacticsPreset.createWuxiaTacticsEngine();
  const decision = engine.decideAction(actorId, state, legalActions, adapter, {
    difficulty: 'NORMAL' // 'EASY' | 'NORMAL' | 'HARD' | 'MASTER'
  });
  game.execute(decision.action.rawPayload);
</script>
```

### Option 2: Node.js / Bundlers
```javascript
const Omni = require('./index.js');

// Classic SRPG / Wuxia / Fire Emblem style (single-action, open board)
const engine = Omni.createClassicSRPGEngine();

// Or build your own custom stack:
const customXcomEngine = Omni.createEngine()
  .use(Omni.plugins.createStochasticRiskPlugin())
  .use(Omni.plugins.createMultiStepAPPlugin({ maxDepth: 3 }))
  .use(Omni.plugins.createFogOfWarPlugin());

const result = engine.decideAction('enemy_1', battleState, legalActions, adapter, {
  difficulty: 'HARD'
});
console.log(result.action, result.debugTop3);
```

### Option 3: Let Cursor / Claude / Gemini Integrate It For You
Copy [`AI_HANDOFF_PROMPT.txt`](./AI_HANDOFF_PROMPT.txt) along with this repo into your coding AI. It enforces the IoC contract so your existing walls, LOS, cooldowns, and damage formulas stay untouched.

---

## 🎮 Try the Live Interactive Demo

Enable **GitHub Pages** (`Settings → Pages → Branch: main / (root)`) or simply open **`index.html`** locally in any browser (auto-detects EN / 中文 with a 1-click **`🌐 EN / 中文`** header switcher):
- **Tab 1 — Playable Multi-Difficulty Tactical Arena**: Play against `EASY / NORMAL / HARD / MASTER` AI with **100% identical skills & stats**, real SPD turn order, high-wall LOS preview, live damage formulas, and 3 asymmetric guerrilla/chokepoint stress tests.
- **Tab 2 — Live Plugin Lab**: Toggle individual plugins on/off in real time to watch HTK skill-saving, counter-attack avoidance, and probability flips happen live.

## 🧪 Run Automated Tests
```bash
npm test
```

## 📄 License
[MIT](./LICENSE) — Free for commercial and indie games. Attribution & ⭐ Stars are hugely appreciated!
