/* 门店活动交付工作台 · 领域逻辑 v3（浏览器与 node 测试共用，零依赖） */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.WB = api;
})(typeof self !== 'undefined' ? self : globalThis, function () {
  'use strict';

  const SCHEMA_VERSION = 2;

  const STEPS = [
    { key:'intake',  no:'1', name:'接单', desc:'值不值得接，边界在哪',        tool:'判断卡',      url:'https://github.com/BOB7880/banfeimao-shadow' },
    { key:'profile', no:'2', name:'建档', desc:'门店档案、老板原话',          tool:'记事员',      url:'https://github.com/BOB7880/banfeimao-notekeeper' },
    { key:'produce', no:'3', name:'生产', desc:'方案、私信、图文、短视频',    tool:'技能卡',      url:'' },
    { key:'check',   no:'4', name:'体检', desc:'五体检项、三档判定',          tool:'体检器',      url:'https://bob7880.github.io/banfeimao-store-check/' },
    { key:'deliver', no:'5', name:'交付', desc:'交付清单、证据、结束状态',    tool:'双三角',      url:'' },
    { key:'review',  no:'6', name:'回看', desc:'周提醒、季度账本',            tool:'记事员+半半', url:'' },
  ];
  const STATUSES = ['未开始','进行中','阻塞','部分交付','完成'];
  const BADGE = { '未开始':'b-idle','进行中':'b-info','阻塞':'b-bad','部分交付':'b-warn','完成':'b-ok' };

  /* 可用性自检清单：从「难用」拆成能点选的验收条目 */
  const CHECKLIST = [
    { id:'c1',  text:'打开就是空工作台，不用注册、不用登录' },
    { id:'c2',  text:'第一屏能回答：现在有几单，哪单卡住' },
    { id:'c3',  text:'六个里程碑缺一步就不算交付，能被看出来' },
    { id:'c4',  text:'每一步能记一句结论或证据，不用另开文档' },
    { id:'c5',  text:'交付物配得上能核对的凭据' },
    { id:'c6',  text:'状态改完，看板、日历、统计三处同时跟着变' },
    { id:'c7',  text:'今天要先处理的事，不用翻列表就知道' },
    { id:'c8',  text:'数据能导出，换台电脑接着用' },
    { id:'c9',  text:'示例数据是脱敏的，能直接给客户看' },
    { id:'c10', text:'刷新页面不丢东西，也不联网' },
  ];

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

  /* ---------- 时间账：只记实际花掉的分钟 ---------- */
  function stepMinutes(p, key) {
    const v = p && p.minutes && Number(p.minutes[key]);
    return Number.isFinite(v) && v > 0 ? Math.round(v) : 0;
  }
  function minutesOf(p) { return STEPS.reduce((a, s) => a + stepMinutes(p, s.key), 0); }
  function totalMinutes(projects) { return (projects || []).reduce((a, p) => a + minutesOf(p), 0); }
  function hoursText(min) {
    const m = Math.max(0, Math.round(Number(min) || 0));
    if (m < 60) return m + ' 分钟';
    const h = Math.floor(m / 60), r = m % 60;
    return r ? h + ' 小时 ' + r + ' 分钟' : h + ' 小时';
  }

  /* ---------- 欠账：今天要先处理的事 ---------- */
  function dueBuckets(projects, today) {
    const t = today || new Date();
    const out = { overdue: [], today: [], week: [], stuck: [] };
    (projects || []).forEach(p => {
      if (statusOf(p) === '阻塞') out.stuck.push(p);
      if (statusOf(p) === '完成') return;
      const d = daysLeft(p.due, t);
      if (d === null) return;
      if (d < 0) out.overdue.push(p);
      else if (d === 0) out.today.push(p);
      else if (d <= 7) out.week.push(p);
    });
    return out;
  }

  /* ---------- 未来 N 周的交付节奏（按截止日分桶） ---------- */
  function dueHistogram(projects, today, weeks) {
    const t = today || new Date();
    const n = Math.max(1, Math.min(26, weeks || 8));
    const out = [];
    for (let i = 0; i < n; i++) out.push({ week: i, label: i === 0 ? '本周' : '+' + i + '周', count: 0 });
    (projects || []).forEach(p => {
      const d = daysLeft(p.due, t);
      if (d === null || d < 0) return;
      const bucket = Math.floor(d / 7);
      if (bucket < n) out[bucket].count++;
    });
    return out;
  }

  /* ---------- 时间线：每单从建档日到截止日的一条横条 ---------- */
  function ganttRows(projects, today, days, fromOffset) {
    const t = today || new Date();
    const span = Math.max(1, days || 42) * 86400000;
    const base = new Date(ymd(t) + 'T00:00:00').getTime() + (fromOffset || 0) * 86400000;
    return (projects || []).filter(p => p && p.due).map(p => {
      const s = new Date((p.createdAt || ymd(t)) + 'T00:00:00').getTime();
      const e = new Date(p.due + 'T00:00:00').getTime() + 86400000;
      const l = Math.max(0, Math.min(1, (s - base) / span));
      const r = Math.max(0, Math.min(1, (e - base) / span));
      const dl = daysLeft(p.due, t);
      return {
        project: p,
        left: Math.round(l * 1000) / 10,
        width: Math.max(2, Math.round((r - l) * 1000) / 10),
        overdue: dl !== null && dl < 0,
        daysLeft: dl,
        // 起点落在窗口之外的（排到很远的将来）不画；已过期的贴在左边并标红
        offscreen: l >= 1,
      };
    }).filter(row => !row.offscreen);
  }

  /* ---------- 搜索：命令面板与筛选共用 ---------- */
  function search(projects, q) {
    const kw = String(q || '').trim().toLowerCase();
    if (!kw) return (projects || []).slice();
    return (projects || []).filter(p => {
      const notes = STEPS.map(s => (p.steps && p.steps[s.key] && p.steps[s.key].note) || '').join(' ');
      const dvs = (p.deliverables || []).map(d => (d.name || '') + ' ' + (d.evidence || '')).join(' ');
      return [p.name, p.note, p.next, notes, dvs, statusOf(p)].join(' ').toLowerCase().includes(kw);
    });
  }

  /* ---------- 周报：一键生成能直接粘的 Markdown ---------- */
  function weeklyReport(projects, today) {
    const t = today || new Date();
    const list = projects || [];
    const st = stats(list);
    const b = dueBuckets(list, t);
    const lines = [];
    lines.push('# 门店活动交付周报 · ' + ymd(t));
    lines.push('');
    lines.push('项目 ' + st.total + ' 个，进行中 ' + st.running + ' 个，已交付 ' + st.done + ' 个，平均进度 ' + st.avg + '%。实际投入 ' + hoursText(totalMinutes(list)) + '。');
    lines.push('');
    lines.push('## 今天要先处理');
    const push = (title, arr) => {
      if (!arr.length) return;
      lines.push('');
      lines.push('### ' + title + '（' + arr.length + '）');
      arr.forEach(p => {
        const dl = daysLeft(p.due, t);
        const tail = p.next ? '。下一步：' + p.next : '';
        const due = dl === null ? '' : (dl < 0 ? '，已超期 ' + Math.abs(dl) + ' 天' : (dl === 0 ? '，今天到期' : '，还有 ' + dl + ' 天'));
        lines.push('- ' + p.name + '（' + statusOf(p) + '，进度 ' + progress(p) + '%' + due + '）' + tail);
      });
    };
    push('超期', b.overdue);
    push('今天到期', b.today);
    push('七天内到期', b.week);
    push('卡住了', b.stuck);
    if (!b.overdue.length && !b.today.length && !b.week.length && !b.stuck.length) {
      lines.push('');
      lines.push('没有欠账。');
    }
    lines.push('');
    lines.push('## 每一单走到哪');
    list.forEach(p => {
      const done = doneSteps(p);
      const missing = STEPS.filter(s => !(p.steps && p.steps[s.key] && p.steps[s.key].done)).map(s => s.name);
      lines.push('- **' + p.name + '** ' + done + '/6（' + statusOf(p) + '）' +
        (missing.length ? '，还缺：' + missing.join(' ') : '，六格全绿') +
        '，投入 ' + hoursText(minutesOf(p)));
    });
    return lines.join('\n');
  }

  /* ---------- 校验与迁移：先定数据形状 ---------- */
  function validate(raw) {
    const errors = [], warnings = [];
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      errors.push('顶层不是对象');
      return { ok: false, errors, warnings };
    }
    if (!Array.isArray(raw.projects)) {
      errors.push('缺少 projects 数组');
      return { ok: false, errors, warnings };
    }
    raw.projects.forEach((p, i) => {
      const at = '第 ' + (i + 1) + ' 个项目';
      if (!p || typeof p !== 'object') { errors.push(at + '不是对象'); return; }
      if (typeof p.name !== 'string' || !p.name.trim()) warnings.push(at + '没有名字');
      if (p.status && !STATUSES.includes(p.status)) warnings.push(at + '的状态不认识：' + p.status);
      if (p.due && !/^\d{4}-\d{2}-\d{2}$/.test(String(p.due))) errors.push(at + '的截止日不是 YYYY-MM-DD');
      if (p.minutes && typeof p.minutes !== 'object') errors.push(at + '的 minutes 不是对象');
      if (p.minutes) Object.keys(p.minutes).forEach(k => {
        const v = Number(p.minutes[k]);
        if (!Number.isFinite(v) || v < 0) errors.push(at + '的 ' + k + ' 耗时不是正数');
      });
    });
    return { ok: errors.length === 0, errors, warnings };
  }

  /* 老数据（没有 schemaVersion）补字段后继续用，不丢东西 */
  function migrate(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('not an object');
    const out = Object.assign({}, raw);
    const v = Number(out.schemaVersion) || 1;
    if (v < 2) {
      if (Array.isArray(out.projects)) out.projects = out.projects.map(p => {
        const q = Object.assign({}, p);
        if (!q.createdAt) q.createdAt = q.due || '';
        if (!q.minutes || typeof q.minutes !== 'object') q.minutes = {};
        return q;
      });
      out.schemaVersion = 2;
    }
    out.schemaVersion = Math.max(v, SCHEMA_VERSION);
    return out;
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
    const src = migrate(raw);
    const arr = src.projects;
    if (!Array.isArray(arr)) throw new Error('no projects');
    const projects = arr.map(p => {
      const steps = {};
      STEPS.forEach(s => {
        const had = p && p.steps && p.steps[s.key];
        steps[s.key] = { done: !!(had && had.done), note: had && typeof had.note === 'string' ? had.note : '' };
      });
      const minutes = {};
      STEPS.forEach(s => {
        const v = p && p.minutes && Number(p.minutes[s.key]);
        if (Number.isFinite(v) && v > 0) minutes[s.key] = Math.round(v);
      });
      const deliverables = Array.isArray(p && p.deliverables)
        ? p.deliverables.map(d => ({ name: String((d && d.name) || ''), evidence: String((d && d.evidence) || '') }))
        : [{ name: '', evidence: '' }];
      const due = /^\d{4}-\d{2}-\d{2}$/.test(String(p && p.due || '')) ? p.due : '';
      const createdAt = /^\d{4}-\d{2}-\d{2}$/.test(String(p && p.createdAt || '')) ? p.createdAt : due;
      return {
        id: String((p && p.id) || uid()),
        name: String((p && p.name) || '未命名项目'),
        note: String((p && p.note) || ''),
        status: STATUSES.includes(p && p.status) ? p.status : '未开始',
        next: String((p && p.next) || ''),
        due, createdAt, minutes, steps, deliverables,
      };
    });
    return { schemaVersion: SCHEMA_VERSION, projects };
  }

  function newProject(name, today) {
    const day = ymd(today || new Date());
    const p = { id: uid(), name: name || '未命名项目', note: '', status: '未开始', next: '', due: '',
                createdAt: day, minutes: {}, steps: {}, deliverables: [{ name: '', evidence: '' }] };
    STEPS.forEach(s => { p.steps[s.key] = { done: false, note: '' }; });
    return p;
  }

  return {
    SCHEMA_VERSION, STEPS, STATUSES, BADGE, CHECKLIST,
    uid, esc, doneSteps, progress, statusOf, badgeOf, stats, stepCounts, groupByStatus,
    stepMinutes, minutesOf, totalMinutes, hoursText,
    dueBuckets, dueHistogram, ganttRows, search, weeklyReport,
    validate, migrate, normalize, newProject,
    calendarMatrix, ymd, addMonth, daysLeft,
  };
});
