/**
 * ============================================================================
 * OmniTacticsAI v5.0 微内核 + 插件总线自动化回归测试
 * 运行：node tests/test_suite_v5.js
 * ============================================================================
 */
const assert = require('assert');
const Core = require('../core/omniTacticsCore_v5.js');
const Preset = require('../presets/wuxia_preset.js');
const Opt = require('../plugins/plugin_optional_ap_fog.js');

let passed = 0;
function test(name, fn) {
  try { fn(); console.log(`  [PASS] ${name}`); passed++; }
  catch (e) { console.error(`  [FAIL] ${name}\n    -> ${e.message}`); process.exitCode = 1; }
}

console.log(`\n=== OmniTacticsAI v${Core.VERSION} 微内核 + 插件自动化测试 ===\n`);

// 1. 单目标精准 HTK 省招：不省回合的大招拒绝乱交，省回合时立刻爆发
test('1. [HTK省招] 敌人170血：平砍60(3招) vs 绝学95(打完剩75仍需2平砍=3招)，应省下绝学用平砍', () => {
  const engine = Preset.createWuxiaTacticsEngine();
  const state = {
    units: [
      { id: 'g1', team: 'green', pos: { x: 1, y: 1 }, hp: 240, maxHp: 240, resource: 80, maxResource: 100, atk: 60, archetype: 'SKIRMISHER', statuses: [] },
      { id: 'r1', team: 'red', pos: { x: 2, y: 1 }, hp: 170, maxHp: 240, atk: 55, statuses: [] }
    ]
  };
  const acts = [
    { id: 'basic', label: '平砍60', endPos: { x: 1, y: 1 }, resourceCost: 0, cooldownCost: 0, predicted: { targets: [{ unitId: 'r1', damage: 60, baselineDamage: 60 }] } },
    { id: 'ult_no_save', label: '长CD绝学95(省招=0)', endPos: { x: 1, y: 1 }, resourceCost: 30, cooldownCost: 3, predicted: { targets: [{ unitId: 'r1', damage: 95, baselineDamage: 60 }] } }
  ];
  const dec = engine.decideAction('g1', state, acts, {}, { difficulty: 'MASTER', rng: () => 0.5 });
  assert.strictEqual(dec.action.id, 'basic');
});

test('2. [HTK省招] 敌人150血：平砍60(3招) vs 绝学95(剩55仅需1平砍=2招，ΔHTK=-1)，应果断交绝学压回合', () => {
  const engine = Preset.createWuxiaTacticsEngine();
  const state = {
    units: [
      { id: 'g1', team: 'green', pos: { x: 1, y: 1 }, hp: 240, maxHp: 240, resource: 80, maxResource: 100, atk: 60, archetype: 'SKIRMISHER', statuses: [] },
      { id: 'r1', team: 'red', pos: { x: 2, y: 1 }, hp: 150, maxHp: 240, atk: 55, statuses: [] }
    ]
  };
  const acts = [
    { id: 'basic', endPos: { x: 1, y: 1 }, resourceCost: 0, cooldownCost: 0, predicted: { targets: [{ unitId: 'r1', damage: 60, baselineDamage: 60 }] } },
    { id: 'ult_save1', endPos: { x: 1, y: 1 }, resourceCost: 25, cooldownCost: 2, predicted: { targets: [{ unitId: 'r1', damage: 95, baselineDamage: 60 }] } }
  ];
  const dec = engine.decideAction('g1', state, acts, {}, { difficulty: 'MASTER', rng: () => 0.5 });
  assert.strictEqual(dec.action.id, 'ult_save1');
});

test('3. [溢伤惜招] 敌人仅剩 45 血：平砍60可稳杀，拒绝交 3CD 绝学130伤杀鸡用牛刀', () => {
  const engine = Preset.createWuxiaTacticsEngine();
  const state = {
    units: [
      { id: 'g1', team: 'green', pos: { x: 1, y: 1 }, hp: 240, maxHp: 240, resource: 80, maxResource: 100, atk: 60, archetype: 'SKIRMISHER', statuses: [] },
      { id: 'r1', team: 'red', pos: { x: 2, y: 1 }, hp: 45, maxHp: 240, atk: 55, statuses: [] }
    ]
  };
  const acts = [
    { id: 'basic_kill', endPos: { x: 1, y: 1 }, resourceCost: 0, cooldownCost: 0, predicted: { targets: [{ unitId: 'r1', damage: 60, baselineDamage: 60, willKill: true }] } },
    { id: 'overkill_ult', endPos: { x: 1, y: 1 }, resourceCost: 35, cooldownCost: 3, predicted: { targets: [{ unitId: 'r1', damage: 130, baselineDamage: 60, willKill: true }] } }
  ];
  const dec = engine.decideAction('g1', state, acts, {}, { difficulty: 'MASTER', rng: () => 0.5 });
  assert.strictEqual(dec.action.id, 'basic_kill');
});

test('4. [即时反击博弈] 残血近战硬砍会吃80反击当场暴毙 -> 自动改选远程毒镖无伤白嫖', () => {
  const engine = Preset.createWuxiaTacticsEngine();
  const state = {
    units: [
      { id: 'g1', team: 'green', pos: { x: 1, y: 1 }, hp: 70, maxHp: 220, resource: 80, maxResource: 100, atk: 65, archetype: 'SKIRMISHER', statuses: [] },
      { id: 'r1', team: 'red', pos: { x: 2, y: 1 }, hp: 190, maxHp: 240, atk: 85, statuses: [] }
    ]
  };
  const acts = [
    { id: 'melee_suicide', endPos: { x: 1, y: 1 }, predicted: { retaliationDmg: 80, targets: [{ unitId: 'r1', damage: 85 }] } },
    { id: 'safe_dart', endPos: { x: 0, y: 1 }, resourceCost: 15, predicted: { retaliationDmg: 0, targets: [{ unitId: 'r1', damage: 55, applyStatuses: ['poisoned'] }] } }
  ];
  const dec = engine.decideAction('g1', state, acts, {}, { difficulty: 'MASTER', rng: () => 0.5 });
  assert.strictEqual(dec.action.id, 'safe_dart');
});

test('5. [概率博弈] 顺风95%稳杀胜过35%赌命；绝境自动翻转赌高暴击斩杀', () => {
  const engine = Preset.createWuxiaTacticsEngine();
  const winState = {
    units: [
      { id: 'g1', team: 'green', pos: { x: 1, y: 1 }, hp: 260, maxHp: 260, atk: 70, archetype: 'SKIRMISHER', statuses: [] },
      { id: 'g2', team: 'green', pos: { x: 0, y: 1 }, hp: 260, maxHp: 260, atk: 70, archetype: 'BRUISER', statuses: [] },
      { id: 'r1', team: 'red', pos: { x: 2, y: 1 }, hp: 80, maxHp: 220, atk: 60, statuses: [] }
    ]
  };
  const actsWin = [
    { id: 'steady', endPos: { x: 1, y: 1 }, predicted: { targets: [{ unitId: 'r1', damage: 85, hitChance: 0.95, critChance: 0.05 }] } },
    { id: 'gamble', endPos: { x: 1, y: 1 }, predicted: { targets: [{ unitId: 'r1', damage: 180, hitChance: 0.35, critChance: 0.50 }] } }
  ];
  assert.strictEqual(engine.decideAction('g1', winState, actsWin, {}, { difficulty: 'MASTER', rng: () => 0.5 }).action.id, 'steady');

  const despState = {
    units: [
      { id: 'g1', team: 'green', pos: { x: 1, y: 1 }, hp: 40, maxHp: 220, atk: 60, archetype: 'SKIRMISHER', statuses: [] },
      { id: 'r1', team: 'red', pos: { x: 2, y: 1 }, hp: 165, maxHp: 240, atk: 90, statuses: [] }
    ]
  };
  const actsDesp = [
    { id: 'chip', endPos: { x: 1, y: 1 }, predicted: { targets: [{ unitId: 'r1', damage: 55, hitChance: 0.98, critChance: 0 }] } },
    { id: 'allin', endPos: { x: 1, y: 1 }, predicted: { targets: [{ unitId: 'r1', damage: 115, hitChance: 0.72, critChance: 0.65, critMult: 1.6 }] } }
  ];
  assert.strictEqual(engine.decideAction('g1', despState, actsDesp, {}, { difficulty: 'MASTER', rng: () => 0.5 }).action.id, 'allin');
});

test('6. [体验导演] 普通难度下防止第3个敌人过度集火同一名残血玩家', () => {
  const engine = Preset.createWuxiaTacticsEngine();
  const state = {
    focusedHitsThisRound: { r1: 2, r2: 0 },
    units: [
      { id: 'g1', team: 'green', pos: { x: 1, y: 1 }, hp: 200, maxHp: 200, atk: 60, archetype: 'BRUISER', statuses: [] },
      { id: 'r1', team: 'red', pos: { x: 2, y: 1 }, hp: 120, maxHp: 200, atk: 60, statuses: [] },
      { id: 'r2', team: 'red', pos: { x: 1, y: 2 }, hp: 120, maxHp: 200, atk: 60, statuses: [] }
    ]
  };
  const acts = [
    { id: 'hit_r1', endPos: { x: 1, y: 1 }, predicted: { targets: [{ unitId: 'r1', damage: 60 }] } },
    { id: 'hit_r2', endPos: { x: 1, y: 1 }, predicted: { targets: [{ unitId: 'r2', damage: 60 }] } }
  ];
  assert.strictEqual(engine.decideAction('g1', state, acts, {}, { difficulty: 'NORMAL', rng: () => 0.5 }).action.id, 'hit_r2');
  });
test('7. [微内核隔离] 武侠预设不挂载 AP/迷雾插件，列表保持纯净', () => {
  const engine = Preset.createWuxiaTacticsEngine();
  const list = engine.listPlugins();
  assert.ok(list.includes('htk_economy') && list.includes('retaliation_guard') && list.includes('stochastic_risk'));
  assert.strictEqual(list.includes('multistep_ap_elemental'), false);
  assert.strictEqual(list.includes('fog_of_war'), false);
});

test('8. [可选插件即插即用] 遇到AP/迷雾游戏时动态 .use() 立即生效', () => {
  const engine = Core.createEngine().use(Opt.createMultiStepAPPlugin()).use(Opt.createFogOfWarPlugin());
  assert.ok(engine.listPlugins().includes('multistep_ap_elemental'));
  assert.ok(engine.listPlugins().includes('fog_of_war'));
});

console.log(`\n全部 v5.0 微内核 + 插件测试完成：${passed} / 8 项通过！\n`);
