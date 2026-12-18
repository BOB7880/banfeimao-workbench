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

/* ---------- v3：时间账 / 欠账 / 时间线 / 周报 / 校验迁移 ---------- */

const D18 = new Date(2026, 11, 18);

test('时间账：每格记分钟，加起来是这一单的实际投入', () => {
  const p = WB.newProject('x', D18);
  p.minutes = { intake: 30, profile: 45, check: '15', produce: -5, deliver: 0 };
  assert.equal(WB.stepMinutes(p, 'intake'), 30);
  assert.equal(WB.stepMinutes(p, 'check'), 15);
  assert.equal(WB.stepMinutes(p, 'produce'), 0);
  assert.equal(WB.minutesOf(p), 90);
});

test('时间账：合计小时的中文写法', () => {
  assert.equal(WB.hoursText(0), '0 分钟');
  assert.equal(WB.hoursText(45), '45 分钟');
  assert.equal(WB.hoursText(60), '1 小时');
  assert.equal(WB.hoursText(135), '2 小时 15 分钟');
  const a = WB.newProject('a', D18); a.minutes = { intake: 30 };
  const b = WB.newProject('b', D18); b.minutes = { intake: 45 };
  assert.equal(WB.totalMinutes([a, b]), 75);
});

test('欠账：超期 / 今天 / 七天内 / 卡住，各归各桶', () => {
  const late = WB.newProject('超期', D18); late.due = '2026-12-16'; late.createdAt = '2026-12-10';
  const now  = WB.newProject('今天', D18); now.due = '2026-12-18'; now.createdAt = '2026-12-10';
  const soon = WB.newProject('近期', D18); soon.due = '2026-12-22'; soon.createdAt = '2026-12-10';
  const far  = WB.newProject('远期', D18); far.due = '2027-01-20'; far.createdAt = '2026-12-10';
  const stuck = WB.newProject('卡住', D18); stuck.status = '阻塞'; stuck.due = '2026-12-22'; stuck.createdAt = '2026-12-10';
  const done = WB.newProject('已完成', D18); done.status = '完成'; done.due = '2026-12-10'; done.createdAt = '2026-12-01';
  const b = WB.dueBuckets([late, now, soon, far, stuck, done], D18);
  assert.deepEqual(b.overdue.map(p => p.name), ['超期']);
  assert.deepEqual(b.today.map(p => p.name), ['今天']);
  assert.deepEqual(b.week.map(p => p.name), ['近期', '卡住']);
  assert.deepEqual(b.stuck.map(p => p.name), ['卡住']);
  assert.equal(b.overdue.length + b.today.length + b.week.length, 4);
});

test('欠账：没有截止日的项目不进任何桶', () => {
  const p = WB.newProject('无期限', D18);
  const b = WB.dueBuckets([p], D18);
  assert.equal(Object.values(b).every(a => a.length === 0), true);
});

test('交付节奏：未来八周按截止日分桶', () => {
  const mk = (name, due) => { const p = WB.newProject(name, D18); p.due = due; p.createdAt = '2026-12-10'; return p; };
  const h = WB.dueHistogram([mk('a', '2026-12-19'), mk('b', '2026-12-30'), mk('c', '2027-02-10'), mk('d', '2026-12-01')], D18, 8);
  assert.equal(h.length, 8);
  assert.equal(h[0].count, 1);
  assert.equal(h[1].count, 1);
  assert.equal(h[0].label, '本周');
  assert.equal(h[1].label, '+1周');
  assert.equal(h.reduce((a, x) => a + x.count, 0), 3);
});

test('时间线：横条的左边与宽度按天算', () => {
  const p = WB.newProject('x', D18); p.createdAt = '2026-12-18'; p.due = '2027-01-01';
  const rows = WB.ganttRows([p], D18, 42);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].left, 0);
  assert.equal(rows[0].width, 35.7);
  assert.equal(rows[0].overdue, false);
  assert.equal(rows[0].daysLeft, 14);
});

test('时间线：已经过期的项目标红，没有截止日的不画', () => {
  const late = WB.newProject('超期', D18); late.createdAt = '2026-12-05'; late.due = '2026-12-16';
  const none = WB.newProject('没有日期', D18);
  const rows = WB.ganttRows([late, none], D18, 42);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].overdue, true);
  assert.ok(rows[0].width >= 2);
});

test('搜索：项目名 / 下一步 / 里程碑记录 / 交付物都能搜到', () => {
  const a = WB.newProject('社区烘焙店', D18);
  a.next = '补上店在哪'; a.steps.check.note = '体检 63 分';
  a.deliverables = [{ name: '小红书图文', evidence: '已存' }];
  const b = WB.newProject('美甲店', D18); b.status = '阻塞';
  assert.equal(WB.search([a, b], '烘焙').length, 1);
  assert.equal(WB.search([a, b], '体检').length, 1);
  assert.equal(WB.search([a, b], '图文').length, 1);
  assert.equal(WB.search([a, b], '阻塞').length, 1);
  assert.equal(WB.search([a, b], '').length, 2);
  assert.equal(WB.search([a, b], '不存在的东西').length, 0);
});

test('周报：能直接粘的 Markdown，含欠账与每单进度', () => {
  const a = WB.newProject('社区烘焙店', D18);
  a.createdAt = '2026-12-05'; a.due = '2026-12-20'; a.status = '部分交付';
  a.next = '补上店在哪'; a.minutes = { intake: 30, produce: 90 };
  WB.STEPS.slice(0, 4).forEach(s => { a.steps[s.key].done = true; });
  const md = WB.weeklyReport([a], D18);
  assert.ok(md.startsWith('# 门店活动交付周报 · 2026-12-18'));
  assert.ok(md.includes('社区烘焙店'));
  assert.ok(md.includes('4/6'));
  assert.ok(md.includes('还缺：交付 回看'));
  assert.ok(md.includes('2 小时'));
  assert.ok(md.includes('七天内到期（1）'));
  assert.ok(md.includes('下一步：补上店在哪'));
});

test('周报：什么都没有的时候不编，写没有欠账', () => {
  const md = WB.weeklyReport([], D18);
  assert.ok(md.includes('没有欠账'));
  assert.ok(md.includes('项目 0 个'));
});

test('校验：坏数据给出具体错在哪', () => {
  const bad = WB.validate({ projects: [{ name: 'a', due: '2026/12/18' }] });
  assert.equal(bad.ok, false);
  assert.ok(bad.errors.join(' ').includes('YYYY-MM-DD'));
  const bad2 = WB.validate({ projects: [{ name: 'a', minutes: { intake: 'abc' } }] });
  assert.equal(bad2.ok, false);
  assert.equal(WB.validate(null).ok, false);
  assert.equal(WB.validate({ foo: 1 }).ok, false);
  const good = WB.validate({ projects: [{ name: 'a', due: '2026-12-18', minutes: { intake: 30 } }] });
  assert.equal(good.ok, true);
  const warn = WB.validate({ projects: [{ name: '', status: '乱写' }] });
  assert.equal(warn.ok, true);
  assert.equal(warn.warnings.length, 2);
});

test('迁移：老数据没有版本号也能读，补上建档日和工时', () => {
  const old = { projects: [{ id: 'p1', name: '老项目', status: '进行中', due: '2026-12-20', steps: { intake: { done: true, note: '值得接' } } }] };
  const s = WB.normalize(old);
  assert.equal(s.schemaVersion, WB.SCHEMA_VERSION);
  assert.equal(s.projects[0].createdAt, '2026-12-20');
  assert.deepEqual(s.projects[0].minutes, {});
  assert.equal(s.projects[0].steps.intake.done, true);
  assert.equal(WB.migrate({ projects: [] }).schemaVersion, 2);
});

test('迁移：新数据来回一遍不丢字段', () => {
  const p = WB.newProject('往返', D18);
  p.createdAt = '2026-12-01'; p.due = '2026-12-24'; p.minutes = { check: 25 }; p.next = '等确认';
  const back = WB.normalize(JSON.parse(JSON.stringify({ schemaVersion: 2, projects: [p] })));
  const q = back.projects[0];
  assert.equal(q.createdAt, '2026-12-01');
  assert.equal(q.due, '2026-12-24');
  assert.equal(q.minutes.check, 25);
  assert.equal(q.next, '等确认');
  assert.equal(WB.minutesOf(q), 25);
});

test('自检清单：十条，够一条条勾', () => {
  assert.equal(WB.CHECKLIST.length, 10);
  assert.equal(new Set(WB.CHECKLIST.map(c => c.id)).size, 10);
  WB.CHECKLIST.forEach(c => assert.ok(c.text.length > 8));
});

test('时间线：窗口可以往前开两周，今天的竖线落在 25%', () => {
  const p = WB.newProject('x', D18); p.createdAt = '2026-12-04'; p.due = '2027-01-01';
  const rows = WB.ganttRows([p], D18, 56, -14);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].left, 0);
  assert.equal(rows[0].width, 51.8);
  assert.equal(rows[0].daysLeft, 14);
});

/* ---------- v4：主题 / 模块 / 模板 / 回收站 / 动作记录 ---------- */

test('设置：默认值齐全，主题只有三种', () => {
  const d = WB.settingsDefault();
  assert.equal(d.onboarded, false);
  assert.equal(d.theme, 'light');
  assert.equal(d.density, 'cozy');
  assert.equal(d.readonly, false);
  assert.equal(WB.THEMES.length, 3);
  assert.equal(WB.MODULES.length, 5);
});

test('设置：乱填的主题和密度回落到默认，模块布尔值归一', () => {
  const s = WB.normalizeSettings({ theme: '乱写', density: 'x', industry: 'nope', modules: { attn: false, flow: 'whatever' }, onboarded: 1 });
  assert.equal(s.theme, 'light');
  assert.equal(s.density, 'cozy');
  assert.equal(s.industry, 'bakery');
  assert.equal(s.modules.attn, false);
  assert.equal(s.modules.flow, true);
  assert.equal(s.modules.list, true);
  assert.equal(s.onboarded, true);
  assert.equal(WB.normalizeSettings(null).theme, 'light');
  assert.equal(WB.normalizeSettings('x').modules.feed, true);
});

test('行业模板：四套，每套都给前三格一句话', () => {
  assert.equal(WB.TEMPLATES.length, 4);
  WB.TEMPLATES.forEach(t => {
    assert.ok(t.name && t.note);
    assert.ok(t.steps.intake && t.steps.profile && t.steps.produce);
  });
});

test('回收站：删掉的能捞回来，位置回到最前面', () => {
  const a = WB.newProject('甲', D18), b = WB.newProject('乙', D18);
  let state = { projects: [a, b], trash: [] };
  state = WB.deleteProject(state, a.id);
  assert.equal(state.projects.length, 1);
  assert.equal(state.trash.length, 1);
  assert.equal(state.trash[0].project.name, '甲');
  assert.equal(state.trash[0].deletedAt, WB.ymd(new Date()));
  state = WB.restoreProject(state, a.id);
  assert.equal(state.projects.length, 2);
  assert.equal(state.projects[0].name, '甲');
  assert.equal(state.trash.length, 0);
});

test('回收站：删不存在的项目不动数据，清空只清回收站', () => {
  const a = WB.newProject('甲', D18);
  const s1 = WB.deleteProject({ projects: [a], trash: [] }, '不存在');
  assert.equal(s1.projects.length, 1);
  let s2 = WB.deleteProject({ projects: [a], trash: [] }, a.id);
  s2 = WB.emptyTrash(s2);
  assert.equal(s2.trash.length, 0);
  assert.equal(s2.projects.length, 0);
  assert.equal(WB.restoreProject({ projects: [], trash: [] }, 'x').trash.length, 0);
});

test('动作记录：新的在前面，最多留三十条', () => {
  let list = [];
  for (let i = 0; i < 40; i++) list = WB.logActivity(list, '第 ' + i + ' 次', '2026-12-18 10:00');
  assert.equal(list.length, 30);
  assert.equal(list[0].text, '第 39 次');
  const one = WB.logActivity(null, '第一件事', '2026-12-18 10:00');
  assert.equal(one.length, 1);
  assert.equal(one[0].at, '2026-12-18 10:00');
});

test('导入导出：回收站与动作记录跟着数据走', () => {
  const a = WB.newProject('甲', D18); a.due = '2026-12-20';
  const raw = { projects: [a], trash: [{ project: { id: 'z', name: '删掉的单' }, deletedAt: '2026-12-01' }], activity: [{ text: '拖了卡片', at: '2026-12-18 09:10' }] };
  const s = WB.normalize(JSON.parse(JSON.stringify(raw)));
  assert.equal(s.projects.length, 1);
  assert.equal(s.trash.length, 1);
  assert.equal(s.trash[0].deletedAt, '2026-12-01');
  assert.equal(s.activity[0].text, '拖了卡片');
  assert.equal(WB.validate(s).ok, true);
});

test('动作记录：时间戳是本地时间，格式固定', () => {
  assert.match(WB.stamp(new Date(2026, 11, 18, 17, 43)), /^2026-12-18 17:43$/);
  const one = WB.logActivity([], '记一条');
  assert.match(one[0].at, /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/);
});
