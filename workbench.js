/* 门店活动交付工作台 · 领域逻辑（浏览器与 node 测试共用） */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.WB = api;
})(typeof self !== 'undefined' ? self : globalThis, function () {
  'use strict';

  const STEPS = [
    { key:'intake',  no:'1', name:'接单', desc:'值不值得接，边界在哪',        tool:'判断卡',   url:'https://github.com/BOB7880/banfeimao-shadow' },
    { key:'profile', no:'2', name:'建档', desc:'门店档案、老板原话',          tool:'记事员',   url:'https://github.com/BOB7880/banfeimao-notekeeper' },
    { key:'produce', no:'3', name:'生产', desc:'方案、私信、图文、短视频',    tool:'技能卡',   url:'' },
    { key:'check',   no:'4', name:'体检', desc:'五体检项、三档判定',          tool:'体检器',   url:'https://bob7880.github.io/banfeimao-store-check/' },
    { key:'deliver', no:'5', name:'交付', desc:'交付清单、证据、结束状态',    tool:'双三角',   url:'' },
    { key:'review',  no:'6', name:'回看', desc:'周提醒、季度账本',            tool:'记事员+半半', url:'' },
  ];
  const STATUSES = ['未开始','进行中','阻塞','部分交付','完成'];
  const BADGE = { '未开始':'b-idle','进行中':'b-info','阻塞':'b-bad','部分交付':'b-warn','完成':'b-ok' };

  function uid() { return 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  function esc(s) { return (s == null ? '' : String(s)).replace(/[&<>"]/g, c => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;' }[c])); }

  function doneSteps(p) { return STEPS.filter(s => p && p.steps && p.steps[s.key] && p.steps[s.key].done).length; }
  function progress(p) { return Math.round(doneSteps(p) / STEPS.length * 100); }
  function statusOf(p) { return STATUSES.includes(p && p.status) ? p.status : '未开始'; }
  function badgeOf(p) { return BADGE[statusOf(p)]; }

  function stats(projects) {
    const list = projects || [];
    const done = list.filter(p => statusOf(p) === '完成').length;
    const running = list.filter(p => ['进行中','阻塞','部分交付'].includes(statusOf(p))).length;
    const avg = list.length ? Math.round(list.reduce((a, p) => a + progress(p), 0) / list.length) : 0;
    return { total: list.length, running, done, avg };
  }

  function stepCounts(projects) {
    const out = {};
    STEPS.forEach(s => { out[s.key] = (projects || []).filter(p => p.steps && p.steps[s.key] && p.steps[s.key].done).length; });
    return out;
  }

  function groupByStatus(projects) {
    const g = {}; STATUSES.forEach(s => g[s] = []);
    (projects || []).forEach(p => g[statusOf(p)].push(p));
    return g;
  }

  // 日历：给年月，返回 6 行 7 列的格子
  function calendarMatrix(year, month, projects) {
    const first = new Date(year, month, 1);
    const start = new Date(first); start.setDate(1 - first.getDay());
    const cells = [];
    for (let i = 0; i < 42; i++) {
      const d = new Date(start); d.setDate(start.getDate() + i);
      const key = ymd(d);
      cells.push({
        date: key, day: d.getDate(), inMonth: d.getMonth() === month,
        projects: (projects || []).filter(p => p && p.due === key),
      });
    }
    return cells;
  }
  function ymd(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function addMonth(year, month, delta) {
    const d = new Date(year, month + delta, 1);
    return { year: d.getFullYear(), month: d.getMonth() };
  }
  function daysLeft(due, today) {
    if (!due) return null;
    const t = today || new Date();
    const a = new Date(due + 'T00:00:00'), b = new Date(ymd(t) + 'T00:00:00');
    return Math.round((a - b) / 86400000);
  }

  function normalize(raw) {
    if (!raw || typeof raw !== 'object') throw new Error('not an object');
    const arr = raw.projects;
    if (!Array.isArray(arr)) throw new Error('no projects');
    const projects = arr.map(p => {
      const steps = {};
      STEPS.forEach(s => {
        const had = p && p.steps && p.steps[s.key];
        steps[s.key] = { done: !!(had && had.done), note: had && typeof had.note === 'string' ? had.note : '' };
      });
      const deliverables = Array.isArray(p && p.deliverables)
        ? p.deliverables.map(d => ({ name: String((d && d.name) || ''), evidence: String((d && d.evidence) || '') }))
        : [{ name: '', evidence: '' }];
      return {
        id: String((p && p.id) || uid()),
        name: String((p && p.name) || '未命名项目'),
        note: String((p && p.note) || ''),
        status: STATUSES.includes(p && p.status) ? p.status : '未开始',
        next: String((p && p.next) || ''),
        due: /^\d{4}-\d{2}-\d{2}$/.test(String(p && p.due || '')) ? p.due : '',
        steps, deliverables,
      };
    });
    return { projects };
  }

  function newProject(name) {
    const p = { id: uid(), name: name || '未命名项目', note: '', status: '未开始', next: '', due: '', steps: {}, deliverables: [{ name: '', evidence: '' }] };
    STEPS.forEach(s => { p.steps[s.key] = { done: false, note: '' }; });
    return p;
  }

  return { STEPS, STATUSES, BADGE, uid, esc, doneSteps, progress, statusOf, badgeOf, stats, stepCounts,
           groupByStatus, calendarMatrix, ymd, addMonth, daysLeft, normalize, newProject };
});
