# 参与贡献 OmniTacticsAI

欢迎各种形式的贡献——尤其欢迎跨引擎移植、新战术插件与测试地图！

## 最受欢迎的贡献方向
1. **跨引擎移植**：将 `core/omniTacticsCore_v5.js` 与核心插件移植为 Unity (C#)、Godot 4 (GDScript)、TypeScript 类型声明 (`index.d.ts`) 或 Rust/WASM 版本。
2. **新战术插件**：遵循 4 个标准生命周期钩子（`onPrepare`、`onBuildField`、`scoreAction`、`onLookahead`），无需改动微内核一行代码。
   - 推荐方向：可破坏掩体插件、警戒射击（Overwatch）插件、士气溃逃插件、高低差击退坠崖插件。
3. **新测试场景**：在双语实测场 `index.html` 中补充有趣的战术残局或非对称关卡。

## 本地运行自动化测试
```bash
npm test
```
提交 PR 前请确保所有回归测试通过，并始终坚持微内核**零外部依赖**与**控制反转（规则归宿主）**的设计原则。
