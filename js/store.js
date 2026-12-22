/*
 * store.js —— 测试智能平台 · 本地数据层
 * 账号密码登录（本地演示级）+ 十二模块 + 需求源导入 + 项目包流转。
 * 注意：纯前端账号体系仅用于本机演示，不具备真实服务端安全性。
 */
(function (global) {
  'use strict';

  var KEY = 'test_intelligence_platform_v2';

  var MODULES = [
    { id: 'requirement', name: '需求分析', icon: '📄', color: '#6366f1', desc: '导入需求源后解析、拆分模块、确认 P0 疑问', gates: 'check_parse.py / check_split.py / validate_spec.py', score: null,
      actions: [
        { key: 'parse', label: '解析需求源', kind: 'primary', tip: '把当前选中的需求源内容写入解析产物' },
        { key: 'split', label: '拆分模块', kind: 'normal', tip: '登记模块与功能缩写，缩写须唯一' },
        { key: 'p0', label: '确认 P0 疑问', kind: 'normal', tip: '逐行填写疑问，用 | 后接负责人表示已确认' },
        { key: 'gate', label: '检查门禁', kind: 'gate', tip: '运行本模块门禁，通过后自动派生需求清单' }
      ] },
    { id: 'manual', name: '手工用例', icon: '📝', color: '#0ea5e9', desc: '按需求派生用例、评审并生成评分卡（A/B/C/D）', gates: 'check_coverage.py / check_security.py / update_review.py', score: 'manual',
      actions: [
        { key: 'generate', label: '生成用例', kind: 'primary', tip: '按需求清单派生手工用例（含异常输入/边界值/越权三类场景，已有则不重复）' },
        { key: 'scenes', label: '补场景用例', kind: 'normal', tip: '为缺少异常输入/边界值/越权场景的需求补生成 AAA 用例' },
        { key: 'review', label: '一键评审通过', kind: 'normal', tip: '把所有未评审用例批量改为通过' },
        { key: 'security', label: '生成安全用例', kind: 'normal', tip: '按测试类型要求，生成带真实步骤/预期的安全用例（登记类别名不算）' },
        { key: 'gate', label: '检查门禁', kind: 'gate', tip: '需求覆盖 / 场景覆盖 / 安全覆盖 / 评审完成' },
        { key: 'score', label: '查看评分卡', kind: 'normal', tip: '45/30/15/10 四维评分与 A/B/C/D 评级' }
      ] },
    { id: 'manualexec', name: '手工执行', icon: '✅', color: '#10b981', desc: '派发手工用例执行任务、回填结果与缺陷关联', gates: 'check_manual_exec.py', score: 'manualexec',
      actions: [
        { key: 'generate', label: '生成执行任务', kind: 'primary', tip: '按手工用例派生执行记录（已有则不重复）' },
        { key: 'passall', label: '全部标记通过', kind: 'normal', tip: '把所有未执行任务批量标为通过（演示用）' },
        { key: 'gate', label: '检查门禁', kind: 'gate', tip: '执行率 100% / 通过率 ≥80% / 异常关联缺陷' },
        { key: 'score', label: '查看评分卡', kind: 'normal', tip: '执行覆盖/通过率/缺陷关联/记录完整四维评分' }
      ] },
    { id: 'automation', name: '自动化用例', icon: '🤖', color: '#8b5cf6', desc: '标记可自动化用例、录制回放并评分', gates: 'run_cases.py / apply_results.py', score: 'automation',
      actions: [
        { key: 'record', label: '全部标记录制', kind: 'primary', tip: '把可自动化用例标记为已录制（真实回放用 web-automation skill）' },
        { key: 'gate', label: '检查门禁', kind: 'gate', tip: '可自动化用例是否全部录制' },
        { key: 'score', label: '查看评分卡', kind: 'normal', tip: '覆盖/录制/回放/断言四维评分' }
      ] },
    { id: 'autoexec', name: '自动化执行', icon: '⚡', color: '#f59e0b', desc: '回放自动化用例、记录执行结果与断言，追踪稳定性', gates: 'check_autoexec.py', score: 'autoexec',
      actions: [
        { key: 'generate', label: '生成执行任务', kind: 'primary', tip: '按可自动化且已录制的用例派生回放任务' },
        { key: 'passall', label: '全部标记通过', kind: 'normal', tip: '把所有回放任务批量标为通过（演示用）' },
        { key: 'gate', label: '检查门禁', kind: 'gate', tip: '回放执行率 100% / 通过率 ≥80% / 失败关联缺陷' },
        { key: 'score', label: '查看评分卡', kind: 'normal', tip: '执行覆盖/通过率/断言/稳定性四维评分' }
      ] },
    { id: 'api', name: '接口测试', icon: '🔌', color: '#14b8a6', desc: '登记接口清单、派生接口用例、执行与评分', gates: 'check_api.py', score: 'api',
      actions: [
        { key: 'apilist', label: '登记接口清单', kind: 'primary', tip: '每行一个接口路径，如 /api/login' },
        { key: 'generate', label: '生成接口用例', kind: 'normal', tip: '为每个接口派生正常+异常用例' },
        { key: 'gate', label: '检查门禁', kind: 'gate', tip: '接口覆盖率与通过率≥80%' },
        { key: 'score', label: '查看评分卡', kind: 'normal', tip: '接口覆盖/执行/异常/参数四维评分' }
      ] },
    { id: 'defect', name: '缺陷管理', icon: '🐞', color: '#f43f5e', desc: '登记缺陷、跟踪状态、未关闭 P0 归零', gates: 'check_defects.py', score: null,
      actions: [
        { key: 'add', label: '登记缺陷', kind: 'primary', tip: '新增缺陷并设置级别与负责人' },
        { key: 'gate', label: '检查门禁', kind: 'gate', tip: '未关闭 P0 必须为 0' }
      ] },
    { id: 'loganalysis', name: '日志分析', icon: '📊', color: '#0ea5e9', desc: '导入日志、解析级别、归类错误并统计高频问题', gates: 'check_logs.py', score: 'log',
      actions: [
        { key: 'importlog', label: '导入日志文本', kind: 'primary', tip: '粘贴运行日志，按行解析出 ERROR/WARN/INFO/DEBUG' },
        { key: 'analyze', label: '归类未分类错误', kind: 'normal', tip: '把未归类的 ERROR/WARN 批量归到功能/性能/安全/数据/环境' },
        { key: 'gate', label: '检查门禁', kind: 'gate', tip: '日志已解析、ERROR 已归类、错误已关联缺陷' },
        { key: 'score', label: '查看评分卡', kind: 'normal', tip: '解析/归类/根因/闭环四维评分' }
      ] },
    { id: 'buglocate', name: 'Bug定位', icon: '🎯', color: '#e11d48', desc: '记录根因分析、影响范围与解决方案并关联缺陷', gates: 'check_diagnose.py', score: 'diagnose',
      actions: [
        { key: 'add', label: '登记定位记录', kind: 'primary', tip: '记录现象、影响范围、根因、解决方案并关联缺陷' },
        { key: 'fromlogs', label: '从错误日志派生', kind: 'normal', tip: '按高频未归类错误生成定位草稿' },
        { key: 'gate', label: '检查门禁', kind: 'gate', tip: '每条定位都有根因与解决方案' },
        { key: 'score', label: '查看评分卡', kind: 'normal', tip: '现象/根因/方案/验证四维评分' }
      ] },
    { id: 'regression', name: '回归验证', icon: '🔁', color: '#6366f1', desc: '缺陷修复后回归验证，按范围复测并确认闭环', gates: 'check_regression.py', score: 'regression',
      actions: [
        { key: 'generate', label: '生成回归任务', kind: 'primary', tip: '按已关闭缺陷派生回归验证任务' },
        { key: 'passall', label: '全部标记通过', kind: 'normal', tip: '把所有回归任务批量标为通过（演示用）' },
        { key: 'gate', label: '检查门禁', kind: 'gate', tip: '回归完成率 100% / 无失败回归' },
        { key: 'score', label: '查看评分卡', kind: 'normal', tip: '回归覆盖/通过率/缺陷闭环/范围四维评分' }
      ] },
    { id: 'release', name: '发版门禁', icon: '🚦', color: '#f59e0b', desc: '汇总各模块门禁与执行率/通过率，判断能否发版', gates: 'check_execution.py + check_defects.py + ...', score: null,
      actions: [
        { key: 'release', label: '发版检查', kind: 'primary', tip: '汇总各模块门禁、执行率、通过率、P0' },
        { key: 'status', label: '平台总览', kind: 'normal', tip: '查看六模块状态与各产物数量' }
      ] },
    { id: 'report', name: '测试报告', icon: '📑', color: '#7c3aed', desc: '汇总各模块产物、评分与门禁，生成并导出测试报告', gates: 'check_report.py', score: null,
      actions: [
        { key: 'generate', label: '生成测试报告', kind: 'primary', tip: '按当前项目数据汇总生成一份新的测试报告' },
        { key: 'preview', label: '预览最新报告', kind: 'normal', tip: '查看最新生成报告的正文预览' },
        { key: 'exportmd', label: '导出 Markdown', kind: 'normal', tip: '把最新报告导出为 .md 文件' },
        { key: 'exporthtml', label: '导出 HTML', kind: 'normal', tip: '把最新报告导出为可打印的 .html 文件' },
        { key: 'gate', label: '检查门禁', kind: 'gate', tip: '检查报告是否已生成、数据是否与当前项目一致' }
      ] }
  ];

  var ROLES = [
    { id: 'lead', name: '项目负责人', duty: '建项目、分分工、看门禁、做发版判断', color: '#6366f1' },
    { id: 'analyst', name: '需求分析师', duty: '需求分析模块：导入/解析/拆分/理解', color: '#8b5cf6' },
    { id: 'designer', name: '测试设计', duty: '手工/自动化/接口用例设计与评分', color: '#0ea5e9' },
    { id: 'executor', name: '测试执行', duty: '执行用例、回填结果、提缺陷', color: '#f97316' },
    { id: 'dev', name: '开发', duty: '认领并修复缺陷，P0 优先', color: '#14b8a6' }
  ];

  var TEST_TYPES = [
    { id: 'web', name: 'Web 应用', icon: '🌐', secNeed: 9 },
    { id: 'app', name: '移动应用', icon: '📱', secNeed: 7 },
    { id: 'desktop', name: '桌面应用', icon: '💻', secNeed: 6 },
    { id: 'api', name: '接口服务', icon: '🔌', secNeed: 8 },
    { id: 'data', name: '数据平台', icon: '🗄️', secNeed: 6 }
  ];

  var SOURCE_TYPES = [
    { id: 'text', name: '粘贴文本', icon: '📋', tip: '直接粘贴需求正文，最可靠' },
    { id: 'file', name: '上传文档', icon: '📎', tip: 'txt / md / csv / json 直接解析；docx / pdf 需在线解析或转文本' },
    { id: 'image', name: '上传图片', icon: '🖼️', tip: '图片会预览，可尝试 OCR 识别或手动录入文字' },
    { id: 'link', name: '网页链接', icon: '🔗', tip: '登记 URL；浏览器限制通常无法直接抓取正文，请配合粘贴' }
  ];

  var MANUAL_DIMENSIONS = [
    { key: 'coverage', name: '需求覆盖', max: 45 },
    { key: 'quality', name: '用例质量', max: 30 },
    { key: 'flow', name: '三种流程覆盖', max: 15 },
    { key: 'method', name: '方法与场景覆盖', max: 10 }
  ];
  var FLOW_TYPES = ['基本流', '备选流', '异常流'];
  var TEST_METHODS = ['等价类划分', '边界值分析', '判定表', '因果图', '场景法', '正交试验', '错误推测'];
  // 用例设计必须关注的三类场景：异常输入 / 边界值 / 越权（用户约定，门禁按需求逐条校验）
  var SCENE_TYPES = ['异常输入', '边界值', '越权'];
  var CASE_SCENES = ['正常'].concat(SCENE_TYPES);

  // 日志分析
  var LOG_LEVELS = ['ERROR', 'WARN', 'INFO', 'DEBUG', 'FATAL'];
  var LOG_CATEGORIES = ['功能', '性能', '安全', '数据', '环境', '未分类'];
  // Bug定位
  var DIAGNOSE_STATUS = ['待定位', '定位中', '已定位', '已验证'];
  var DIAGNOSE_CAUSES = ['代码逻辑', '数据异常', '环境配置', '第三方依赖', '并发时序', '需求理解偏差', '其他'];
  // 缺陷分级（P0-P4，对齐 QA 手册）
  var DEFECT_SEVERITY = ['P0', 'P1', 'P2', 'P3', 'P4'];
  // 缺陷状态
  var DEFECT_STATUS = ['新建', '处理中', '待验证', '关闭', '已拒绝'];
  // 执行 / 回归
  var EXEC_RESULT = ['未执行', '通过', '失败', '阻塞'];
  var REGRESSION_SCOPE = ['冒烟回归', '全量回归', '定向回归', '缺陷复测'];

  function uid(prefix) { return (prefix || 'id') + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  function now() {
    var d = new Date();
    return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()) + ' ' + p2(d.getHours()) + ':' + p2(d.getMinutes());
  }
  function p2(n) { return n < 10 ? '0' + n : '' + n; }
  function p3(n) { return ('00' + n).slice(-3); }

  // 轻量哈希：仅避免明文存储，不是真实加密
  function hash(str) {
    var h = 5381, s = String(str);
    for (var i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
    return (h >>> 0).toString(16);
  }

  // P0-1 数据迁移：把旧版 cases[].execution 收敛到执行记录（唯一真相源），迁移后删除该字段
  function migrateExecution(p) {
    (p.cases || []).forEach(function (c) {
      // 场景字段兼容：旧用例无 scene 时按 flow 推断（异常流→异常输入），其余视为正常
      if (!c.scene) c.scene = c.flow === '异常流' ? '异常输入' : '正常';
      if (c.execution === undefined) return;
      var ex = c.execution;
      var auto = c.automatable && c.recorded;
      var runs = auto ? p.autoRuns : p.manualRuns;
      var num = runs.length + 1;
      var run = runs.find(function (r) { return r.caseCode === c.code; });
      var existed = !!run;
      if (!run) {
        run = auto
          ? { id: uid('arun'), code: 'AR_' + p.abbrev + '_' + p3(num), caseCode: c.code, caseTitle: c.title, result: '未执行', assertion: c.expected || '', defect: '', log: '', env: p.testType || 'web', time: '', migrated: true }
          : { id: uid('mrun'), code: 'MR_' + p.abbrev + '_' + p3(num), caseCode: c.code, caseTitle: c.title, result: '未执行', executor: '', build: '', defect: '', note: '', time: '', migrated: true };
        runs.push(run);
      }
      // 已有执行记录时以其为准（单一真相源），不用用例里的旧字段覆盖
      if (!existed && ex && ex !== '未执行') {
        run.result = ex;
        run.demo = true; // 来自旧版用例字段迁移，标记为演示数据，不计入真实门禁
        if (c.defect && !run.defect) run.defect = c.defect;
        if (!run.time) run.time = p.updatedAt || now();
      }
      delete c.execution;
    });
  }

  // P0-3 缺陷字段补全：旧缺陷补 createdAt 与复现信息，避免 SLA 判定误伤
  function migrateDefects(p) {
    (p.defects || []).forEach(function (d) {
      if (!d.createdAt) d.createdAt = p.createdAt || now();
      if (d.severity === 'P3' || d.severity === 'P4') d.severity = d.severity; // 已合法
      ['env', 'precondition', 'steps', 'expected', 'actual'].forEach(function (k) {
        if (d[k] === undefined) d[k] = '';
      });
    });
  }

  function emptyState() {
    return {
      version: 6, users: [], projects: [], accounts: [], currentAccountId: null,
      currentProjectId: null, currentModuleId: 'requirement', view: 'dashboard', activity: []
    };
  }

  function seedAccount(s) {
    s.accounts.push({
      id: uid('acc'), username: 'admin', password: hash('admin123'),
      displayName: '管理员', role: 'lead', createdAt: now()
    });
  }

  function normalize(s) {
    s.version = 7;
    if (!Array.isArray(s.accounts)) s.accounts = [];
    if (!s.accounts.length && !Array.isArray(s.users)) seedAccount(s);
    if (!s.accounts.length && Array.isArray(s.users) && s.users.length) {
      // 旧版用户迁移为首账号，默认密码 admin123
      s.users.forEach(function (u) {
        s.accounts.push({ id: u.id, username: 'u' + u.id.slice(-4), password: hash('admin123'), displayName: u.name, role: u.role, createdAt: now() });
      });
    } else if (!s.accounts.length) seedAccount(s);
    if (s.currentAccountId && !s.accounts.some(function (a) { return a.id === s.currentAccountId; })) s.currentAccountId = null;
    s.users = s.accounts; // 兼容旧引用
    if (!s.view) s.view = 'dashboard';

    (s.projects || []).forEach(function (p) {
      if (!Array.isArray(p.sources)) p.sources = [];
      if (!p.currentSourceId) p.currentSourceId = p.sources.length ? p.sources[0].id : null;
      if (!Array.isArray(p.ops)) p.ops = [];
      if (!p.testType) p.testType = 'web';
      p.artifacts = p.artifacts || {};
      if (p.artifacts.securityCats === undefined) p.artifacts.securityCats = [];
      if (p.artifacts.apiList === undefined) p.artifacts.apiList = '';
      if (!Array.isArray(p.requirements)) p.requirements = [];
      if (!Array.isArray(p.cases)) p.cases = [];
      if (!Array.isArray(p.apiCases)) p.apiCases = [];
      if (!Array.isArray(p.defects)) p.defects = [];
      if (!Array.isArray(p.logs)) p.logs = [];
      if (!Array.isArray(p.diagnoses)) p.diagnoses = [];
      if (!Array.isArray(p.manualRuns)) p.manualRuns = [];
      if (!Array.isArray(p.autoRuns)) p.autoRuns = [];
      if (!Array.isArray(p.regressions)) p.regressions = [];
      if (!Array.isArray(p.reports)) p.reports = [];
      if (p.artifacts.logText === undefined) p.artifacts.logText = '';
      if (!Array.isArray(p.members)) p.members = s.accounts.map(function (a) { return a.id; });
      p.modules = p.modules || {};
      MODULES.forEach(function (m) {
        if (!p.modules[m.id]) p.modules[m.id] = { status: 'pending', checks: [], detail: '', owner: null, updatedAt: '' };
      });
      // 数据迁移：执行真相收敛 + 缺陷字段补全（幂等，重复加载安全）
      migrateExecution(p);
      migrateDefects(p);
    });
  }

  function load() {
    try {
      var raw = global.localStorage.getItem(KEY);
      if (!raw) { var s = emptyState(); seedAccount(s); return s; }
      var st = JSON.parse(raw);
      if (!st || !Array.isArray(st.projects)) { var s2 = emptyState(); seedAccount(s2); return s2; }
      normalize(st);
      return st;
    } catch (e) { var s3 = emptyState(); seedAccount(s3); return s3; }
  }

  var state = load();

  function save() {
    try { global.localStorage.setItem(KEY, JSON.stringify(state)); }
    catch (e) { console.error('保存失败', e); }
  }

  function log(text, type) {
    state.activity.unshift({ id: uid('act'), time: now(), text: text, type: type || 'info', projectId: state.currentProjectId });
    if (state.activity.length > 200) state.activity.length = 200;
    save();
  }

  // ---- 账号 ----
  function register(username, password, displayName, role) {
    username = String(username || '').trim();
    password = String(password || '');
    displayName = String(displayName || username).trim();
    if (!/^[A-Za-z0-9_]{3,20}$/.test(username)) return { ok: false, msg: '账号需 3-20 位字母、数字或下划线' };
    if (password.length < 6) return { ok: false, msg: '密码至少 6 位' };
    if (state.accounts.some(function (a) { return a.username.toLowerCase() === username.toLowerCase(); })) return { ok: false, msg: '账号已存在' };
    var acc = { id: uid('acc'), username: username, password: hash(password), displayName: displayName || username, role: role || 'executor', createdAt: now() };
    state.accounts.push(acc);
    state.users = state.accounts;
    save();
    return { ok: true, account: acc };
  }
  function login(username, password) {
    var u = String(username || '').trim().toLowerCase(), pw = hash(password || '');
    var acc = state.accounts.find(function (a) { return a.username.toLowerCase() === u && a.password === pw; });
    if (!acc) return { ok: false, msg: '账号或密码不正确' };
    state.currentAccountId = acc.id;
    state.view = 'dashboard';
    state.currentModuleId = null;
    save();
    return { ok: true, account: acc };
  }
  function logout() { state.currentAccountId = null; state.view = 'dashboard'; state.currentModuleId = null; save(); }
  function currentUser() { return state.accounts.find(function (a) { return a.id === state.currentAccountId; }) || null; }
  function roleOf(user) { return ROLES.find(function (r) { return r.id === (user && user.role); }) || ROLES[0]; }
  function userName(id) { var u = state.accounts.find(function (x) { return x.id === id; }); return u ? u.displayName : ''; }
  function addMember(displayName, role) {
    var base = 'u' + Date.now().toString(36).slice(-6);
    var acc = { id: uid('acc'), username: base, password: hash('admin123'), displayName: displayName, role: role || 'executor', createdAt: now() };
    state.accounts.push(acc); state.users = state.accounts;
    var p = currentProject(); if (p) { p.members.push(acc.id); }
    save();
    return acc;
  }
  function removeUser(id) {
    state.accounts = state.accounts.filter(function (a) { return a.id !== id; });
    state.users = state.accounts;
    state.projects.forEach(function (p) { p.members = p.members.filter(function (m) { return m !== id; }); });
    if (state.currentAccountId === id) state.currentAccountId = null;
    save();
  }

  // ---- 项目 ----
  function createProject(name, abbrev, testType) {
    var mods = {};
    MODULES.forEach(function (m, i) {
      mods[m.id] = { status: i === 0 ? 'active' : 'pending', checks: [], detail: '', owner: null, updatedAt: i === 0 ? now() : '' };
    });
    var p = {
      id: uid('proj'), name: name, abbrev: abbrev || 'PRJ', testType: testType || 'web',
      createdAt: now(), updatedAt: now(), owner: state.currentAccountId,
      members: state.accounts.map(function (a) { return a.id; }),
      modules: mods, releaseReady: false,
      requirements: [], cases: [], apiCases: [], defects: [], logs: [], diagnoses: [],
      manualRuns: [], autoRuns: [], regressions: [], reports: [],
      artifacts: { parseText: '', modules: '', p0Questions: '', securityCats: [], apiList: '', logText: '' },
      sources: [], currentSourceId: null, ops: [], blockers: []
    };
    state.projects.push(p);
    state.currentProjectId = p.id;
    state.view = 'module';
    state.currentModuleId = 'requirement';
    var tt = TEST_TYPES.find(function (t) { return t.id === p.testType; });
    pushOp(p, 'system', '项目创建', true,
      '项目「' + name + '」已创建，测试类型：' + (tt ? tt.name : p.testType) + '。\n' +
      '请先在【需求来源】导入文档/图片/链接或粘贴需求正文，再点各模块的按钮执行。');
    log('创建项目「' + name + '」', 'project');
    save();
    return p;
  }
  function currentProject() { return state.projects.find(function (p) { return p.id === state.currentProjectId; }) || null; }
  function selectProject(id) {
    if (state.projects.some(function (p) { return p.id === id; })) { state.currentProjectId = id; save(); }
  }
  function removeProject(id) {
    state.projects = state.projects.filter(function (p) { return p.id !== id; });
    if (state.currentProjectId === id) { state.currentProjectId = state.projects.length ? state.projects[0].id : null; state.view = 'dashboard'; }
    save();
  }
  function setTestType(id) {
    var p = currentProject(); if (!p) return;
    if (TEST_TYPES.some(function (t) { return t.id === id; })) { p.testType = id; save(); }
  }
  function currentModule() { return MODULES.find(function (m) { return m.id === state.currentModuleId; }) || MODULES[0]; }
  function selectModule(id) {
    if (MODULES.some(function (m) { return m.id === id; })) { state.currentModuleId = id; state.view = 'module'; save(); }
  }
  function showDashboard() { state.view = 'dashboard'; save(); }
  function moduleDef(id) { return MODULES.find(function (m) { return m.id === id; }) || MODULES[0]; }

  // ---- 需求源 ----
  function addSource(data) {
    var p = currentProject(); if (!p) return null;
    var s = Object.assign({ id: uid('src'), name: '未命名来源', type: 'text', url: '', content: '', fileName: '', fileSize: 0, addedAt: now(), note: '' }, data);
    p.sources.unshift(s);
    if (!p.currentSourceId) p.currentSourceId = s.id;
    save(); return s;
  }
  function removeSource(id) {
    var p = currentProject(); if (!p) return;
    p.sources = p.sources.filter(function (s) { return s.id !== id; });
    if (p.currentSourceId === id) p.currentSourceId = p.sources.length ? p.sources[0].id : null;
    save();
  }
  function selectSource(id) {
    var p = currentProject(); if (!p) return;
    if (p.sources.some(function (s) { return s.id === id; })) { p.currentSourceId = id; save(); }
  }
  function currentSource() {
    var p = currentProject(); if (!p) return null;
    return p.sources.find(function (s) { return s.id === p.currentSourceId; }) || p.sources[0] || null;
  }

  // ---- 操作记录 ----
  function pushOp(p, moduleId, action, ok, text) {
    if (!p) return;
    if (!Array.isArray(p.ops)) p.ops = [];
    p.ops.unshift({ id: uid('op'), module: moduleId || 'system', action: action || '操作', ok: ok !== false, text: String(text || ''), time: now() });
    if (p.ops.length > 100) p.ops.length = 100;
    save();
  }
  function clearOps() { var p = currentProject(); if (p) { p.ops = []; save(); } }

  function recordGate(moduleId, checks, detail) {
    var p = currentProject();
    if (!p) return { ok: false, reason: '没有项目' };
    var m = p.modules[moduleId];
    var pass = checks.every(function (c) { return Number(c.code) === 0; });
    m.checks = checks.map(function (c) { return { script: c.script, code: Number(c.code) || 0, msg: c.msg }; });
    m.status = pass ? 'passed' : 'blocked';
    m.detail = detail || '';
    m.updatedAt = now(); p.updatedAt = now();
    save();
    return { ok: pass };
  }
  function setModuleOwner(moduleId, userId) { var p = currentProject(); if (!p) return; p.modules[moduleId].owner = userId; save(); }
  function addBlocker(moduleId, reason) {
    var p = currentProject(); if (!p) return;
    p.blockers.unshift({ id: uid('blk'), module: moduleId, reason: reason, status: 'open', time: now() });
    p.modules[moduleId].status = 'blocked'; save();
  }
  function resolveBlocker(id) {
    var p = currentProject(); if (!p) return;
    var b = p.blockers.find(function (x) { return x.id === id; });
    if (b) { b.status = 'resolved'; save(); }
  }

  // ---- 产物 CRUD ----
  function addReq(data) {
    var p = currentProject(); if (!p) return null;
    var used = p.requirements.map(function (r) { return r.code; });
    var n = p.requirements.length + 1;
    while (used.indexOf('REQ_' + p.abbrev + '_' + p3(n)) >= 0) n++;
    var r = Object.assign({ id: uid('req'), code: 'REQ_' + p.abbrev + '_' + p3(n), name: '', type: '功能', priority: 'P1', status: '待实现' }, data);
    p.requirements.push(r); save(); return r;
  }
  function addCase(data) {
    var p = currentProject(); if (!p) return null;
    var c = Object.assign({
      id: uid('tc'), code: 'TC_' + p.abbrev + '_' + p3(p.cases.length + 1),
      req: '', title: '', pre: '', steps: '', expected: '', priority: 'P1',
      flow: '基本流', method: '场景法', scene: '正常', automatable: false, recorded: false,
      review: '未评审', defect: ''
    }, data);
    p.cases.push(c); save(); return c;
  }
  function addApiCase(data) {
    var p = currentProject(); if (!p) return null;
    var c = Object.assign({
      id: uid('api'), code: 'API_' + p.abbrev + '_' + p3(p.apiCases.length + 1),
      name: '', endpoint: '', method: 'GET', headers: '', params: '', expected: '',
      category: '正常', execution: '未执行', actual: '', defect: ''
    }, data);
    p.apiCases.push(c); save(); return c;
  }
  function addDefect(data) {
    var p = currentProject(); if (!p) return null;
    var d = Object.assign({
      id: uid('def'), code: 'DEF_' + p.abbrev + '_' + p3(p.defects.length + 1),
      title: '', severity: 'P2', status: '新建', owner: '', linkedCase: '',
      env: '', precondition: '', steps: '', expected: '', actual: '',
      createdAt: now(), notes: ''
    }, data);
    p.defects.push(d); save(); return d;
  }
  function addLog(data) {
    var p = currentProject(); if (!p) return null;
    var l = Object.assign({
      id: uid('log'), code: 'LOG_' + p.abbrev + '_' + p3(p.logs.length + 1),
      time: '', level: 'INFO', source: '', message: '', category: '未分类', count: 1, defect: ''
    }, data);
    p.logs.push(l); save(); return l;
  }
  function addDiagnose(data) {
    var p = currentProject(); if (!p) return null;
    var d = Object.assign({
      id: uid('dia'), code: 'DIA_' + p.abbrev + '_' + p3(p.diagnoses.length + 1),
      title: '', symptom: '', impact: '', rootCause: '', causeType: '代码逻辑',
      solution: '', defect: '', status: '待定位', severity: 'P1'
    }, data);
    p.diagnoses.push(d); save(); return d;
  }
  function addManualRun(data) {
    var p = currentProject(); if (!p) return null;
    var r = Object.assign({
      id: uid('mrun'), code: 'MR_' + p.abbrev + '_' + p3(p.manualRuns.length + 1),
      caseCode: '', caseTitle: '', result: '未执行', executor: '', build: '', defect: '', note: '', time: '', demo: false
    }, data);
    p.manualRuns.push(r); save(); return r;
  }
  function addAutoRun(data) {
    var p = currentProject(); if (!p) return null;
    var r = Object.assign({
      id: uid('arun'), code: 'AR_' + p.abbrev + '_' + p3(p.autoRuns.length + 1),
      caseCode: '', caseTitle: '', result: '未执行', duration: '', defect: '', log: '', env: '', time: '', demo: false
    }, data);
    p.autoRuns.push(r); save(); return r;
  }
  function addRegression(data) {
    var p = currentProject(); if (!p) return null;
    var r = Object.assign({
      id: uid('reg'), code: 'REG_' + p.abbrev + '_' + p3(p.regressions.length + 1),
      defect: '', title: '', scope: '缺陷复测', result: '未执行', build: '', executor: '', note: '', time: '', demo: false
    }, data);
    p.regressions.push(r); save(); return r;
  }

  // ---- 导入导出 ----
  function exportBundle() {
    return JSON.stringify({ app: 'test-intelligence-platform', version: 7, exportedAt: now(), state: state }, null, 2);
  }
  function importBundle(json) {
    var obj = JSON.parse(json);
    if (!obj || (obj.app !== 'test-intelligence-platform' && obj.app !== 'qa-web-agent') || !obj.state || !Array.isArray(obj.state.projects)) {
      throw new Error('不是有效的测试智能平台项目包');
    }
    normalize(obj.state);
    obj.state.projects.forEach(function (p) {
      if (!state.projects.some(function (x) { return x.id === p.id; })) state.projects.push(p);
    });
    obj.state.accounts.forEach(function (a) {
      if (!state.accounts.some(function (x) { return x.id === a.id; })) state.accounts.push(a);
    });
    state.users = state.accounts;
    save(); return obj.state.projects.length;
  }
  function resetAll() { state = emptyState(); seedAccount(state); save(); }

  global.Store = {
    MODULES: MODULES, ROLES: ROLES, TEST_TYPES: TEST_TYPES, SOURCE_TYPES: SOURCE_TYPES,
    MANUAL_DIMENSIONS: MANUAL_DIMENSIONS, FLOW_TYPES: FLOW_TYPES, TEST_METHODS: TEST_METHODS,
    SCENE_TYPES: SCENE_TYPES, CASE_SCENES: CASE_SCENES,
    LOG_LEVELS: LOG_LEVELS, LOG_CATEGORIES: LOG_CATEGORIES,
    DIAGNOSE_STATUS: DIAGNOSE_STATUS, DIAGNOSE_CAUSES: DIAGNOSE_CAUSES,
    EXEC_RESULT: EXEC_RESULT, REGRESSION_SCOPE: REGRESSION_SCOPE,
    DEFECT_SEVERITY: DEFECT_SEVERITY, DEFECT_STATUS: DEFECT_STATUS,
    get state() { return state; },
    save: save, log: log, now: now, uid: uid, hash: hash,
    register: register, login: login, logout: logout, currentUser: currentUser, roleOf: roleOf, userName: userName,
    addMember: addMember, removeUser: removeUser,
    createProject: createProject, currentProject: currentProject, selectProject: selectProject, removeProject: removeProject,
    setTestType: setTestType, currentModule: currentModule, selectModule: selectModule, showDashboard: showDashboard, moduleDef: moduleDef,
    addSource: addSource, removeSource: removeSource, selectSource: selectSource, currentSource: currentSource,
    pushOp: pushOp, clearOps: clearOps,
    recordGate: recordGate, setModuleOwner: setModuleOwner, addBlocker: addBlocker, resolveBlocker: resolveBlocker,
    addReq: addReq, addCase: addCase, addApiCase: addApiCase, addDefect: addDefect,
    addLog: addLog, addDiagnose: addDiagnose,
    addManualRun: addManualRun, addAutoRun: addAutoRun, addRegression: addRegression,
    exportBundle: exportBundle, importBundle: importBundle, resetAll: resetAll
  };
})(window);
