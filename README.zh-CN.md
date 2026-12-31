<div align="center">

# ⚔️ OmniTacticsAI v5.0 — 万用战棋 AI 微内核与插件引擎

**零依赖 · 控制反转（IoC）· 拓扑无关 · 纯大脑四档难度分级 · 即插即用插件总线**

[![License: MIT](https://img.shields.io/badge/License-MIT-emerald.svg)](LICENSE)
[![Zero Dependencies](https://img.shields.io/badge/零依赖-Pure%20JS-blue.svg)](#快速上手)
[![Live Demo](https://img.shields.io/badge/在线试玩-实测场%20%2B%20插件实验室-f59e0b.svg)](./index.html)

[English README](./README.md) · [🎮 在线中英双语实测场](./index.html?lang=zh) · [🤖 给 Cursor/Claude/Gemini 的一键接入指令](./AI_HANDOFF_PROMPT.zh-CN.txt) · [🤝 贡献指南](./CONTRIBUTING.zh-CN.md)

</div>

---

## 为什么做 OmniTacticsAI？

市面上的开源战棋 AI 通常有两个死穴：
1. **规则强耦合，换一款游戏就翻车**：内核自己乱写寻路和出招，遇到“高墙 vs 可翻越矮障碍”、“角色被定身”、“轻功占整次行动”或“六角格”立刻出现越墙攻击、定身乱跑的 Bug。
2. **纯 1-Ply 效用或行为树太死板**：技能一多规则爆炸；单回合贪心 AI 爱扎进 3 人包围圈送人头、面对残血乱交 3 回合 CD 大招、残血硬撞反击怪暴毙。

**OmniTacticsAI v5.0 采用「控制反转（IoC）+ 极简微内核 + 插件总线」架构彻底解决：**
- **规则 100% 归宿主**：寻路、高墙/矮障碍、视线 LOS、定身、轻功耗行动、伤害公式全由原游戏枚举为 `legalActions`，结构上 **100% 杜绝非法动作**（内置 `validateContract()` 自检）。
- **智商 100% 归内核**：高墙/集火人数热力图 + 2-Ply 反打与下回合势能推演 + **简单 / 普通 / 困难 / 宗师**四档纯大脑难度（同数值同武学，零数值作弊）。
- **按需插拔，零多余冗余**：传统单行动明牌战棋（武侠/火纹/天地劫/机战）只挂实战 5 插件，绝不引入多余的多段 AP 或战争迷雾代码；需要时 `.use()` 一行挂载即可。

---

## 🧩 微内核与 6 大可插拔插件

| 模块 | 文件 | 核心战术能力 |
| :--- | :--- | :--- |
| **极简微内核** | `core/omniTacticsCore_v5.js` | 方格 `(x,y)` / 六角格 `(q,r)` 拓扑无关、高墙与集火人数热力图、2-Ply 反打推演、0 伤害轻功/走位跨回合势能、四档难度与动态看破玩家习惯 |
| **✂️ HTK 精准省招** | `plugins/plugin_htk_economy.js` | 单目标精准计算平砍还需几招（HTK）：`ΔHTK = 0` 时拒交长 CD 大招；能把 3 招压成 2 招时果断爆发；严惩残血交大招的溢伤浪费 |
| **🛡️ 即时反击与援护** | `plugins/plugin_retaliation_guard.js` | 评估出手即挨的即时反击伤害（`retaliationDmg`）与肉盾护卫替挡（`interceptedBy`），拒绝残血自杀换血，优先远程无伤白嫖 |
| **🎲 概率稳杀 / 赌命** | `plugins/plugin_stochastic_risk.js` | 顺风厌恶方差（优先 95% 稳健收招）；残血绝境自动翻转风险偏好，敢赌高暴击上限翻盘 |
| **🏰 肉盾护主 & 小队** | `plugins/plugin_bodyblock_squad.js` | 共享集火黑板、破防先手→爆发收割出手排序、坦克主动堵死窄口拦截冲向残血医者的刺客 |
| **🎭 商业体验导演** | `plugins/plugin_fun_director.js` | 限制无限纯风筝恶心玩家；在简单/普通难度防止 3 个敌人同回合围殴秒杀新手，困难/宗师保持纯粹竞技 |
| **⚡ AP & 迷雾（可选）** | `plugins/plugin_optional_ap_fog.js` | 递归多步 AP 连招束搜索、元素反应（水+雷、油+火等）与战争迷雾幽灵记忆（`createBeliefTracker`） |

---

## 🚀 快速上手

### 1. 直接试玩与录屏
双击打开根目录下的 **`index.html`**（支持顶部 **`🌐 EN / 中文`** 一键无缝切换中英文，并根据浏览器语言自动匹配），内置两大模式：
- **⚔️ 同武学多难度实战竞技场**：亲自操控红方挑战简单/普通/困难/宗师 AI，支持公平 3v3 镜像 + 3 种不对等游击/卡口/反游击测试，实时公开伤害公式、高墙视线与 Top-3 大脑拆解，支持一键导出 WebM 视频。
- **🔌 插件实时开关实验室**：勾选/取消任意插件，肉眼观察 AI 从“乱交大招送死”瞬间进化为“精准省招 + 无伤白嫖”。

### 2. Node.js 接入与自动化测试
```bash
npm test
```
```javascript
const Omni = require('./index.js');
const engine = Omni.createWuxiaTacticsEngine();
const decision = engine.decideAction(unit.id, state, legalActions, adapter, {
  difficulty: 'NORMAL' // 'EASY' | 'NORMAL' | 'HARD' | 'MASTER'
});
```

### 3. 一键让编程 AI（Cursor / Claude / Gemini）帮你接入
直接把本仓库连同 [`AI_HANDOFF_PROMPT.zh-CN.txt`](./AI_HANDOFF_PROMPT.zh-CN.txt) 发给你的编程 AI，即可在保留原游戏全部规则的前提下完成接入（或无损转译至 Unity C# / Godot GDScript）。

---

## 📄 开源协议
采用商业友好的 [MIT License](./LICENSE)，欢迎 Star ⭐、Fork 与提交 Unity / Godot 移植 PR！
