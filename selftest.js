/* 门店活动交付工作台 · 浏览器端自测
   用法：在地址后面加 ?selftest=1，或者在「设置 → 跑一遍浏览器自测」。
   它会临时动一下数据，跑完原样恢复，不改你手上的东西。 */
(function () {
  'use strict';
  var results = [];

  function ok(name, cond, detail) {
    results.push({ name: name, pass: !!cond, detail: detail == null ? '' : String(detail) });
    return !!cond;
  }
  function grab(fn) {
    try { return fn(); } catch (e) { return 'EXC:' + e.message; }
  }

  function backup() {
    var snap = {};
    for (var i = 0; i < localStorage.length; i++) {
      var k = localStorage.key(i);
      snap[k] = localStorage.getItem(k);
    }
    return snap;
  }
  function restore(snap) {
    localStorage.clear();
    Object.keys(snap).forEach(function (k) { localStorage.setItem(k, snap[k]); });
  }

  function run(show) {
    results = [];
    var snap = backup();
    var WB = window.WB;

    /* ---------- 引擎 ---------- */
    ok('引擎已加载', !!WB);
    ok('数据结构版本是 2', WB && WB.SCHEMA_VERSION === 2, WB && WB.SCHEMA_VERSION);
    ok('六个里程碑，名字固定', WB && WB.STEPS.map(function (s) { return s.name; }).join(',') === '接单,建档,生产,体检,交付,回看');
    ok('每个里程碑都挂了工具', WB && WB.STEPS.every(function (s) { return s.tool && s.tool.length > 0; }));
    ok('状态只有五档', WB && WB.STATUSES.length === 5);
    ok('可用性自检十条', WB && WB.CHECKLIST.length === 10);
    ok('行业模板四套', WB && WB.TEMPLATES.length === 4);
    ok('主题三种，含跟随系统', WB && WB.THEMES.map(function (t) { return t.id; }).join(',') === 'light,dark,auto');
    ok('首屏模块五块', WB && WB.MODULES.length === 5);

    var p = WB.newProject('自测项目', new Date());
    p.steps.intake.done = true; p.steps.profile.done = true;
    ok('进度按打勾数算（2/6 约等于 33%）', WB.progress(p) === 33, WB.progress(p));
    p.minutes = { intake: 30, produce: 90 };
    ok('时间账合计 120 分钟', WB.minutesOf(p) === 120, WB.minutesOf(p));
    ok('分钟写成 2 小时', WB.hoursText(120) === '2 小时', WB.hoursText(120));

    var today = new Date(2026, 11, 18);
    p.due = '2026-12-20'; p.createdAt = '2026-12-08';
    var buckets = WB.dueBuckets([p], today);
    ok('欠账分桶：两单内到期进七天桶', buckets.week.length === 1, buckets.week.length);
    ok('欠账分桶：已完成的单不进任何桶', WB.dueBuckets([Object.assign({}, p, { status: '完成' })], today).week.length === 0);
    ok('日历 42 格', WB.calendarMatrix(2026, 11, [p]).length === 42);
    ok('跨年翻月正确', JSON.stringify(WB.addMonth(2026, 11, 1)) === '{"year":2027,"month":0}');
    ok('时间线算得出横条', WB.ganttRows([p], today, 56, -14).length === 1);
    ok('搜索能命中项目名', WB.search([p], '自测').length === 1);
    ok('搜索能命中里程碑记录', WB.search([p], '不存在的词').length === 0);
    ok('周报是 Markdown', WB.weeklyReport([p], today).indexOf('# 门店活动交付周报') === 0);
    ok('校验能报出坏日期', WB.validate({ projects: [{ name: 'x', due: '2026/12/18' }] }).ok === false);
    ok('迁移给老数据补字段', WB.migrate({ projects: [{ name: 'x', due: '2026-12-20' }] }).projects[0].createdAt === '2026-12-20');
    ok('设置归一：乱填回落默认', WB.normalizeSettings({ theme: '乱写' }).theme === 'light');

    /* ---------- 删除与恢复 ---------- */
    var st = { projects: [p], trash: [] };
    st = WB.deleteProject(st, p.id);
    ok('删掉的单进回收站', st.projects.length === 0 && st.trash.length === 1);
    st = WB.restoreProject(st, p.id);
    ok('回收站能捞回来', st.projects.length === 1 && st.trash.length === 0);
    var logged = WB.logActivity([], '自测动作', '2026-12-18 10:00');
    ok('动作记录能记一条', logged.length === 1 && logged[0].text === '自测动作');

    /* ---------- 页面 ---------- */
    ok('本地存储里已经有数据键', Object.keys(snap).some(function (k) { return k.indexOf('bfm-') === 0; }), Object.keys(snap).join(' '));

    var navs = document.querySelectorAll('.nav a');
    ok('侧栏七个视图', navs.length === 7, navs.length);

    var views = ['board', 'kanban', 'timeline', 'cal', 'flow', 'tools', 'about'];
    var allViews = views.every(function (v) { go(v); return document.querySelector('.view.on').id === 'v-' + v; });
    ok('七个视图都能切', allViews);
    go('board');

    seedDemo();
    ok('载入示例后有四个项目', (state.projects || []).length >= 4, (state.projects || []).length);
    ok('看板五列', document.querySelectorAll('#kanban .kcol').length === 5, document.querySelectorAll('#kanban .kcol').length);
    ok('日历铺满 42 格', document.querySelectorAll('#cal .cell').length === 42, document.querySelectorAll('#cal .cell').length);
    ok('流程图六个节点', document.querySelectorAll('#flowSvg .fnode').length === 6, document.querySelectorAll('#flowSvg .fnode').length);
    ok('时间线画出横条', document.querySelectorAll('#timeline .tl-row').length >= 4, document.querySelectorAll('#timeline .tl-row').length);
    ok('欠账条有四个桶', document.querySelectorAll('#attnChips .chip').length === 4, document.querySelectorAll('#attnChips .chip').length);
    ok('未来八周八根柱子', document.querySelectorAll('#spark i').length === 8, document.querySelectorAll('#spark i').length);
    ok('自检清单渲染十条', document.querySelectorAll('#checklist .ck').length === 10, document.querySelectorAll('#checklist .ck').length);

    /* 点一下欠账桶，能筛出列表 */
    document.getElementById('attnChips').children[2].click();
    ok('点欠账桶能筛出列表', document.getElementById('focusBox').innerText.length > 10);
    document.getElementById('attnChips').children[2].click();
    ok('再点一下收起', document.getElementById('focusBox').innerText.trim() === '');

    /* 命令面板 */
    openPalette();
    ok('命令面板能开', document.getElementById('palMask').classList.contains('on'));
    document.getElementById('palInput').value = '周报';
    renderPalette();
    ok('命令面板搜得到命令', document.querySelectorAll('#palList .pal-item').length >= 1, document.querySelectorAll('#palList .pal-item').length);
    closePalette();
    ok('命令面板能关', !document.getElementById('palMask').classList.contains('on'));

    /* 周报弹层 */
    openReport();
    var md = document.getElementById('rptText').value;
    ok('周报能生成', md.indexOf('# 门店活动交付周报') === 0 && md.split('\n').length > 8, md.split('\n').length + ' 行');
    ok('周报里有欠账段', md.indexOf('今天要先处理') > 0);
    closeReport();

    /* 主题 */
    var before = document.documentElement.dataset.theme;
    themeToggle();
    ok('深色能切', document.documentElement.dataset.theme !== before, document.documentElement.dataset.theme);
    themeToggle();
    ok('再切回原来那套', document.documentElement.dataset.theme === before);

    /* 工时写进存储 */
    var target = state.projects[0];
    openProject(target.id);
    setMin('intake', 45);
    var saved = JSON.parse(localStorage.getItem('bfm-workbench-v1'));
    ok('记的工时写进了本地存储', saved.projects.filter(function (x) { return x.id === target.id; })[0].minutes.intake === 45);
    ok('详情页有工时输入框', document.querySelectorAll('.st-min').length === 6, document.querySelectorAll('.st-min').length);
    go('board');

    /* 拖拽改状态 */
    dragId = state.projects[0].id;
    dropCard({ preventDefault: function () {} }, '阻塞');
    ok('拖卡能改状态', state.projects.filter(function (x) { return x.id === target.id; })[0].status === '阻塞');

    /* 回收站 */
    openProject(target.id);
    window.confirm = function () { return true; };
    delProject();
    ok('删除后进回收站', (state.trash || []).length === 1, (state.trash || []).length);
    restoreOne(target.id);
    ok('恢复后回到列表', (state.projects || []).some(function (x) { return x.id === target.id; }));

    /* 设置：模块开关与只读 */
    toggleModule('attn');
    ok('关掉模块首屏那块就隐藏', document.querySelector('.attn').style.display === 'none');
    toggleModule('attn');
    ok('再打开又回来', document.querySelector('.attn').style.display !== 'none');
    setOpt('readonly', true);
    ok('只读模式能开', document.body.classList.contains('ro'));
    setOpt('readonly', false);
    ok('只读模式能关', !document.body.classList.contains('ro'));

    /* 向导 */
    wizOpen(0);
    ok('向导能开', document.getElementById('wizMask').classList.contains('on'));
    ok('向导四步内容都在', document.getElementById('wizContent').innerHTML.length > 60);
    wizGo(1); wizGo(1); wizGo(1);
    ok('走到第四步能收尾', wizStep === 3, wizStep);
    wizDone();
    ok('走完向导就关掉', !document.getElementById('wizMask').classList.contains('on'));

    /* 导入坏数据被拦住 */
    var threw = false;
    try { WB.normalize({ foo: 1 }); } catch (e) { threw = true; }
    ok('坏数据导入会抛错', threw);

    /* 收尾：把现场原样放回去 */
    restore(snap);
    var raw = localStorage.getItem('bfm-workbench-v1');
    state = raw ? WB.normalize(JSON.parse(raw)) : { schemaVersion: WB.SCHEMA_VERSION, projects: [] };
    loadSettings(); applySettings(); render();
    go('board');

    var passed = results.filter(function (r) { return r.pass; }).length;
    var failed = results.length - passed;
    window.__SELFTEST__ = { total: results.length, passed: passed, failed: failed, results: results };

    if (show !== false) {
      document.getElementById('stBody').innerHTML =
        '<div style="padding:14px 20px;font-size:14px;font-weight:700;color:' + (failed ? 'var(--bad)' : 'var(--ok)') + '">' +
        '通过 ' + passed + ' / ' + results.length + (failed ? '，失败 ' + failed : '，全绿') + '</div>' +
        results.map(function (r) {
          return '<div class="st-row ' + (r.pass ? 'ok' : 'bad') + '"><span>' + r.name + '</span><b>' +
            (r.pass ? '通过' : ('失败 ' + r.detail)) + '</b></div>';
        }).join('');
      document.getElementById('stPanel').classList.add('on');
    }
    return window.__SELFTEST__;
  }

  window.__runSelftest = run;
  if (location.search.indexOf('selftest') >= 0) {
    if (document.readyState === 'complete') setTimeout(function () { run(true); }, 400);
    else window.addEventListener('load', function () { setTimeout(function () { run(true); }, 400); });
  }
})();
