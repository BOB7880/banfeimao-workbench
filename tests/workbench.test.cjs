const test = require('node:test');
const assert = require('node:assert/strict');
const WB = require('../workbench.js');

test('六个里程碑，顺序固定', () => {
  assert.equal(WB.STEPS.length, 6);
  assert.deepEqual(WB.STEPS.map(s => s.name), ['接单','建档','生产','体检','交付','回看']);
});

test('新项目六格全空，进度 0', () => {
  const p = WB.newProject('测试门店');
  assert.equal(WB.progress(p), 0);
  assert.equal(WB.doneSteps(p), 0);
  assert.equal(WB.statusOf(p), '未开始');
});

test('进度按打勾数算', () => {
  const p = WB.newProject('x');
  p.steps.intake.done = true; p.steps.profile.done = true; p.steps.produce.done = true;
  assert.equal(WB.doneSteps(p), 3);
  assert.equal(WB.progress(p), 50);
});

test('统计：总数 / 进行中 / 已完成 / 平均进度', () => {
  const a = WB.newProject('a'); a.status = '完成'; WB.STEPS.forEach(s => a.steps[s.key].done = true);
  const b = WB.newProject('b'); b.status = '阻塞';
  const st = WB.stats([a, b]);
  assert.equal(st.total, 2);
  assert.equal(st.done, 1);
  assert.equal(st.running, 1);
  assert.equal(st.avg, 50);
});

test('看板分组：五列都能分', () => {
  const ps = WB.STATUSES.map(s => { const p = WB.newProject(s); p.status = s; return p; });
  const g = WB.groupByStatus(ps);
  WB.STATUSES.forEach(s => assert.equal(g[s].length, 1));
});

test('日历：42 格，能把项目按截止日放进去', () => {
  const p = WB.newProject('x'); p.due = '2026-12-20';
  const cells = WB.calendarMatrix(2026, 11, [p]);
  assert.equal(cells.length, 42);
  const hit = cells.find(c => c.date === '2026-12-20');
  assert.equal(hit.projects.length, 1);
  assert.equal(hit.day, 20);
});

test('日历翻月跨年', () => {
  assert.deepEqual(WB.addMonth(2026, 0, -1), { year: 2025, month: 11 });
  assert.deepEqual(WB.addMonth(2026, 11, 1), { year: 2027, month: 0 });
});

test('剩余天数：今天 0，明天 1，过去为负', () => {
  const today = new Date(2026, 11, 18);
  assert.equal(WB.daysLeft('2026-12-18', today), 0);
  assert.equal(WB.daysLeft('2026-12-19', today), 1);
  assert.equal(WB.daysLeft('2026-12-16', today), -2);
  assert.equal(WB.daysLeft('', today), null);
});

test('导入校验：坏数据要抛出，好数据要补齐字段', () => {
  assert.throws(() => WB.normalize(null));
  assert.throws(() => WB.normalize({ foo: 1 }));
  const s = WB.normalize({ projects: [{ name: 'a', status: '乱写', steps: { intake: { done: true } } }] });
  assert.equal(s.projects.length, 1);
  assert.equal(s.projects[0].status, '未开始');
  assert.equal(s.projects[0].steps.intake.done, true);
  assert.equal(s.projects[0].steps.check.done, false);
  assert.equal(s.projects[0].deliverables.length, 1);
});

test('每个里程碑都挂了工具名', () => {
  WB.STEPS.forEach(s => assert.ok(s.tool && s.tool.length > 0));
});
