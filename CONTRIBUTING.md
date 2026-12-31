# Contributing to OmniTacticsAI

We welcome contributions of all kinds—especially engine ports, new tactical plugins, and benchmark maps!

## High-Impact Ways to Contribute
1. **Engine Ports**: Native C# (Unity), GDScript (Godot 4), TypeScript type definitions (`index.d.ts`), or Rust/WASM ports of `core/omniTacticsCore_v5.js`.
2. **New Tactical Plugins**: Follow the 4-hook plugin contract (`onPrepare`, `onBuildField`, `scoreAction`, `onLookahead`) without modifying the micro-kernel.
   - Ideas: Cover-Destruction Plugin, Overwatch / Reaction Fire Plugin, Morale & Retreat Plugin, Elevation / Knockback Cliff Plugin.
3. **Demo Scenarios**: Add new playable maps or asymmetric test puzzles to `index.html`.

## Running Tests Locally
```bash
npm test
```
Please ensure all tests pass and keep the core micro-kernel **zero-dependency** and **rule-agnostic (Inversion of Control)**.
