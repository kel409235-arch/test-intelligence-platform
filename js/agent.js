/*
 * agent.js —— 显式操作引擎
 * 不再做自然语言对话：用户点哪个模块的哪个按钮，就执行哪个动作。
 * 所有"通过/分数"仍由 gates.js 依数据计算，界面不自行宣称。
 */
(function (global) {
  'use strict';
  var S = global.Store, G = global.Gates, R = global.Report;

  function lines(arr) { return arr.join('\n'); }

  function gateText(moduleId, label) {
    var p = S.currentProject();
    if (!p) return { ok: false, text: '还没有项目。', kind: 'error' };
    var checks = G.checksForModule(moduleId, p);
    var result = S.recordGate(moduleId, checks, G.summarize(checks));
    var out = ['【' + label + ' · 门禁结果】'];
    checks.forEach(function (c) { out.push((c.code === 0 ? ' ✅ ' : ' ❌ ') + c.script + '：' + c.msg); });
    out.push('', result.ok ? '结论：本模块门禁通过。' : '结论：本模块未通过，修正上列标红项后重新检查。');
    if (moduleId === 'requirement' && result.ok) deriveRequirements(p, out);
    var sc = G.scoreFor(moduleId, p);
    if (sc) out.push('', scoreText(label, sc));
    return { ok: result.ok, text: lines(out), kind: result.ok ? 'gate' : 'error' };
  }

  function scoreText(label, sc) {
    var out = ['📊 ' + label + '评分卡：' + sc.total + ' / 100（' + sc.grade + '级）'];
    sc.dims.forEach(function (d) { out.push('   · ' + d.name + ' ' + d.score + '/' + d.max + ' —— ' + d.detail); });
    out.push('   ▶ ' + sc.rule);
    return lines(out);
  }

  // P0-2：按需求派生 AAA 可复现用例（Arrange/Act/Assert），杜绝"按需求操作/结果与需求一致"套话
  function deriveAAA(r) {
    var name = String(r.name || '该功能').trim();
    var code = r.code || '';
    var isApi = /接口|API|查询|提交|返回/.test(name);
    var isData = /数据|统计|报表|导出|同步/.test(name);
    var pre = '【Arrange】\n' +
      '1. 测试环境已部署 ' + code + ' 对应版本，服务/页面可正常访问\n' +
      '2. 已用具备「' + name + '」权限的测试账号登录，会话有效\n' +
      '3. 已准备「' + name + '」所需的基础数据（含至少 1 条正常数据与 1 条边界/异常数据）';
    var steps = '【Act】\n' +
      '1. 进入「' + name + '」功能页面/入口，确认页面加载完成（' + (isApi ? '或调用对应接口' : '无 JS 报错') + '）\n' +
      (isData
        ? '2. 按「' + name + '」业务规则录入/筛选测试数据，触发数据处理\n3. 提交并等待处理完成，记录处理耗时\n4. 打开结果页/导出文件核对处理产物'
        : isApi
          ? '2. 构造合法请求参数，调用「' + name + '」接口，记录响应状态码与响应体\n3. 构造非法/边界参数再次调用，记录响应\n4. 检查服务端日志有无异常堆栈'
          : '2. 在「' + name + '」界面执行一次完整主流程操作（新增/编辑/查询/提交按实际业务选择）\n3. 提交后刷新页面/重新进入，确认数据落库\n4. 执行一次边界值或异常输入操作，观察系统反应');
    var expected = '【Assert】\n' +
      '1. 主流程操作成功，页面/接口返回符合「' + name + '」的需求定义，数据正确落库且刷新后仍在\n' +
      '2. 边界/异常输入被正确校验，给出明确提示，不产生脏数据、不崩溃\n' +
      '3. ' + (isApi ? '接口返回码正确、响应字段齐全；' : '') + '无未捕获异常，控制台/服务端日志无 ERROR 级别报错';
    return { pre: pre, steps: steps, expected: expected };
  }

  function deriveRequirements(p, out) {
    if (p.requirements.length || !p.artifacts.modules) return;
    var added = 0;
    p.artifacts.modules.split('\n').map(function (x) { return x.trim(); }).filter(Boolean).forEach(function (l) {
      var ab = (l.match(/\(([A-Z]{2,4})\)/) || [])[1] || p.abbrev;
      var nm = l.replace(/\([A-Z]{2,4}\)/, '').replace(/^[-•\d.、\s]+/, '').trim() || l;
      S.addReq({ name: nm, code: 'REQ_' + ab + '_001', priority: 'P1' });
      added++;
    });
    if (added) {
      out.push('', '已按模块拆分自动派生 ' + added + ' 条需求清单（REQ_）。');
      S.log('需求分析通过，派生需求清单 ' + added + ' 条', 'stage');
    }
  }

  // ---------------- 需求分析 ----------------
  function parseSource(p, payload) {
    var src = S.currentSource();
    var content = (src && src.content || '').trim();
    if (!content && payload && payload.text) content = payload.text.trim();
    if (!content) {
      if (src && src.type === 'link') return { ok: false, kind: 'error', text: '当前选中的是网页链接，但未获取到正文。浏览器跨域限制通常无法直接抓取，请把页面正文粘贴到该来源里再解析。' };
      if (src && src.type === 'image') return { ok: false, kind: 'error', text: '当前选中的是图片来源但没有可用文字。请在来源卡片里点「录入文字」补充识别内容，或换一个文本来源。' };
      return { ok: false, kind: 'error', text: '没有可解析的内容。请先在【需求来源】导入文档/图片/链接，或粘贴需求正文。' };
    }
    p.artifacts.parseText = content;
    S.save();
    S.log('解析需求源：' + (src ? src.name : '手工输入'), 'stage');
    var r = gateText('requirement', '需求分析');
    r.text = '已从需求源「' + (src ? src.name : '手工输入') + '」读取 ' + content.length + ' 字。\n\n' + r.text;
    return r;
  }

  function setModules(p, payload) {
    var text = (payload && payload.text || '').trim();
    if (!text) return { ok: false, kind: 'error', text: '请填写模块拆分结果，每行一个模块，格式：商品管理(PRO)' };
    p.artifacts.modules = text; S.save();
    return gateText('requirement', '需求分析');
  }

  function setP0(p, payload) {
    var text = (payload && payload.text || '').trim();
    if (!text) { p.artifacts.p0Questions = ''; S.save(); return gateText('requirement', '需求分析'); }
    p.artifacts.p0Questions = text; S.save();
    return gateText('requirement', '需求分析');
  }

  // ---------------- 手工用例 ----------------
  // 三类设计场景（异常输入 / 边界值 / 越权）的 AAA 模板：步骤与预期均可复现，非占位套话
  var SCENE_TPL = {
    '异常输入': {
      flow: '异常流', method: '错误推测', category: '异常',
      steps: function (n) {
        return '【Act · 异常输入】\n' +
          '1. 打开「' + n + '」入口，在关键输入字段依次填入：空值、超过字段上限 2 倍的长字符串、特殊字符 <script>alert(1)</script>、非法类型（数字字段填字母）\n' +
          '2. 每种异常值分别提交，逐条记录校验提示与服务端响应状态码\n' +
          '3. 提交后重新查询数据列表，确认有无脏数据写入\n' +
          '4. 查看浏览器控制台与服务端日志有无异常堆栈';
      },
      expected: function (n) {
        return '【Assert】\n' +
          '1. 每类异常输入均被前端或服务端校验拦截，给出字段级明确提示\n' +
          '2. 非法数据未落库、未污染已有数据；页面无崩溃、无 500 错误\n' +
          '3. 「' + n + '」相关控制台与服务端日志无未捕获异常';
      }
    },
    '边界值': {
      flow: '备选流', method: '边界值分析', category: '异常',
      steps: function (n) {
        return '【Act · 边界值分析】\n' +
          '1. 明确「' + n + '」关键字段的合法范围（长度/数值/数量上限）\n' +
          '2. 依次输入：最小值、最大值、最小值-1、最大值+1、空集合、上限+1 条记录\n' +
          '3. 逐一提交并记录接受/拒绝结果\n' +
          '4. 对接受的边界值核对落库数据是否与输入一致';
      },
      expected: function (n) {
        return '【Assert】\n' +
          '1. 最小/最大值被正确接受，数据完整无截断\n' +
          '2. 越界值（最小值-1、最大值+1、上限+1）被拒绝并提示允许范围\n' +
          '3. 空集合与临界场景按业务规则处理，无数值溢出、无崩溃';
      }
    },
    '越权': {
      flow: '异常流', method: '错误推测', category: '异常',
      steps: function (n) {
        return '【Act · 越权校验】\n' +
          '1. 用低权限账号 A 登录，记录「' + n + '」中仅账号 B 或管理员可见的资源 ID / 接口路径\n' +
          '2. 账号 A 直接访问上述资源 ID 与接口，尝试水平越权（同角色不同用户）\n' +
          '3. 抓包篡改请求中的用户 ID / 角色字段后重放，尝试垂直越权\n' +
          '4. 观察返回结果与审计日志';
      },
      expected: function (n) {
        return '【Assert】\n' +
          '1. 越权请求返回 403/404 或统一无权限提示，不泄露他人数据\n' +
          '2. 篡改用户 ID/角色无效，服务端执行二次鉴权\n' +
          '3. 审计日志记录越权尝试，无水平/垂直越权成功';
      }
    }
  };

  function scenePre(r, scene) {
    return '【Arrange】\n' +
      '1. 测试环境已部署 ' + (r.code || '该功能') + ' 对应版本，「' + r.name + '」入口可正常访问\n' +
      '2. 已用具备「' + r.name + '」权限的测试账号登录，会话有效\n' +
      '3. 已准备合法基础数据 1 条用于对照，并备好低权限账号用于越权校验（场景：' + scene + '）';
  }

  // 为单条需求补齐指定场景用例；includeNormal=true 时连主流程用例一起补
  function ensureScenes(p, r, includeNormal) {
    var added = 0, n = String(r.name || '该功能').trim();
    var scenes = includeNormal ? ['正常'].concat(S.SCENE_TYPES) : S.SCENE_TYPES.slice();
    scenes.forEach(function (scene) {
      if (p.cases.some(function (c) { return c.req === r.code && c.scene === scene; })) return;
      if (scene === '正常') {
        var aa = deriveAAA(r);
        S.addCase({ req: r.code, title: '验证 ' + n, pre: aa.pre, steps: aa.steps, expected: aa.expected,
          priority: r.priority, automatable: true, flow: '基本流', method: '场景法', scene: '正常' });
      } else {
        var tpl = SCENE_TPL[scene];
        S.addCase({ req: r.code, title: scene + ' · ' + n, pre: scenePre(r, scene),
          steps: tpl.steps(n), expected: tpl.expected(n), priority: r.priority,
          flow: tpl.flow, method: tpl.method, category: tpl.category,
          scene: scene, automatable: false, review: '未评审' });
      }
      added++;
    });
    return added;
  }

  function generateCases(p) {
    if (!p.requirements.length) return { ok: false, kind: 'error', text: '还没有需求清单。请先完成【需求分析】门禁，通过后会自动派生需求清单。' };
    var added = 0;
    p.requirements.forEach(function (r) { added += ensureScenes(p, r, true); });
    S.log('派生手工用例 ' + added + ' 条（含异常输入/边界值/越权场景）', 'stage');
    var r = gateText('manual', '手工用例');
    r.text = '新增 ' + added + ' 条用例（主流程 + 异常输入 + 边界值 + 越权，累计 ' + p.cases.length + ' 条；按需求+场景去重）。\n\n' + r.text;
    return r;
  }

  function genScenes(p) {
    if (!p.requirements.length) return { ok: false, kind: 'error', text: '还没有需求清单。请先完成【需求分析】门禁。' };
    var added = 0;
    p.requirements.forEach(function (r) { added += ensureScenes(p, r, false); });
    S.log('补场景用例 ' + added + ' 条', 'stage');
    var r = gateText('manual', '手工用例');
    r.text = '补齐 ' + added + ' 条场景用例（异常输入/边界值/越权，已有则不重复）。\n新用例需逐条评审后才能通过门禁。\n\n' + r.text;
    return r;
  }

  function reviewAll(p) {
    if (!p.cases.length) return { ok: false, kind: 'error', text: '还没有用例。请先点「生成用例」或手动新增。' };
    var n = 0;
    p.cases.forEach(function (c) { if (!c.review || c.review === '未评审') { c.review = '通过'; n++; } });
    S.save();
    var r = gateText('manual', '手工用例');
    r.text = '已将 ' + n + ' 条未评审用例批量改为「通过」。\n\n' + r.text;
    return r;
  }

  // P0-4：不再"登记类别名"，而是按类别生成带真实步骤/预期的安全用例
  function setSecurity(p, payload) {
    var tt = S.TEST_TYPES.find(function (t) { return t.id === p.testType; }) || S.TEST_TYPES[0];
    var need = tt.secNeed;
    var wanted = (payload && payload.cats && payload.cats.length) ? payload.cats.slice(0, need) : G.SEC_CATS.slice(0, need);
    var added = 0, skipped = 0;
    wanted.forEach(function (cat) {
      var tpl = G.SEC_CASE_TEMPLATES[cat];
      if (!tpl) return;
      var exist = p.cases.some(function (c) { return c.category === '安全' && c.securityCat === cat; });
      if (exist) { skipped++; return; }
      S.addCase({
        title: '安全测试 · ' + cat,
        req: '',
        pre: '【Arrange】\n1. 测试环境已部署待测版本，安全测试工具（代理抓包/浏览器）已就绪\n2. 已准备普通权限与高权限两个测试账号\n3. 已获得目标功能的授权测试范围',
        steps: tpl.steps,
        expected: tpl.expected,
        priority: 'P1', flow: '异常流', method: '错误推测',
        category: '安全', securityCat: cat,
        automatable: false, review: '未评审'
      });
      added++;
    });
    S.save();
    var r = gateText('manual', '手工用例');
    r.text = '按「' + tt.name + '」要求生成 ' + added + ' 条真实安全用例（' + skipped + ' 类已存在跳过）。\n' +
      '每类含可复现攻击步骤与校验预期；仅登记类别名不再计入安全覆盖。\n请在数据区逐条评审安全用例后重新检查门禁。\n\n' + r.text;
    return r;
  }

  // ---------------- 自动化 ----------------
  function recordAll(p) {
    var autos = p.cases.filter(function (c) { return c.automatable; });
    if (!autos.length) return { ok: false, kind: 'error', text: '没有可自动化用例。请到【手工用例】把至少一条用例标记为「可自动化」。' };
    autos.forEach(function (c) { c.recorded = true; });
    S.save();
    S.log('标记录制 ' + autos.length + ' 条可自动化用例', 'stage');
    var r = gateText('automation', '自动化用例');
    r.text = '已将 ' + autos.length + ' 条可自动化用例标记为已录制。\n真实浏览器回放请配合本地 web-automation skill 执行。\n\n' + r.text;
    return r;
  }

  // ---------------- 接口测试 ----------------
  function setApiList(p, payload) {
    var text = (payload && payload.text || '').trim();
    if (!text) return { ok: false, kind: 'error', text: '请填写接口清单，每行一个路径，如 /api/login' };
    p.artifacts.apiList = text; S.save();
    return { ok: true, kind: 'normal', text: '已登记接口清单（' + text.split('\n').filter(function (x) { return x.trim(); }).length + ' 个接口）。\n\n下一步：点「生成接口用例」派生正常/异常用例，再点「检查门禁」。' };
  }

  function generateApiCases(p) {
    if (!p.artifacts.apiList) return { ok: false, kind: 'error', text: '还没有接口清单。请先点「登记接口清单」。' };
    var added = 0;
    p.artifacts.apiList.split('\n').map(function (x) { return x.trim(); }).filter(Boolean).forEach(function (e) {
      if (p.apiCases.some(function (c) { return c.endpoint === e; })) return;
      S.addApiCase({ name: e + ' 正常请求', endpoint: e, method: /login|auth/i.test(e) ? 'POST' : 'GET', expected: '200，返回预期数据', category: '正常' });
      S.addApiCase({ name: e + ' 异常参数', endpoint: e, method: 'GET', expected: '400，参数校验失败', category: '异常' });
      added += 2;
    });
    S.log('派生接口用例 ' + added + ' 条', 'stage');
    var r = gateText('api', '接口测试');
    r.text = '新增 ' + added + ' 条接口用例（累计 ' + p.apiCases.length + ' 条）。\n\n' + r.text;
    return r;
  }

  // ---------------- 缺陷 ----------------
  function addDefect(p, payload) {
    var title = (payload && payload.title || '').trim();
    if (!title) return { ok: false, kind: 'error', text: '请填写缺陷标题。' };
    var d = S.addDefect({
      title: title, severity: (payload && payload.severity) || 'P1',
      owner: (payload && payload.owner) || '',
      env: (payload && payload.env || '').trim(),
      precondition: (payload && payload.precondition || '').trim(),
      steps: (payload && payload.steps || '').trim(),
      expected: (payload && payload.expected || '').trim(),
      actual: (payload && payload.actual || '').trim()
    });
    S.log('登记缺陷 ' + d.code, 'defect');
    return { ok: true, kind: 'normal', text: '已登记缺陷 ' + d.code + '（' + d.severity + '）。\n' +
      '请在【缺陷管理】数据区补全环境/复现步骤/预期/实际结果（门禁要求），并设置级别与状态；\n' +
      '未关闭 P0 阻断发版，且 P0 须在 24 小时内关闭（SLA）。' };
  }

  // ---------------- 日志分析 ----------------
  function parseLogText(p, payload) {
    var text = (payload && payload.text || '').trim();
    if (!text) return { ok: false, kind: 'error', text: '请粘贴日志文本，每行一条。' };
    p.artifacts.logText = text;
    var added = 0, skipped = 0;
    text.split('\n').forEach(function (line) {
      var s = line.trim(); if (!s) return;
      var level = 'INFO';
      var m = s.match(/\b(FATAL|ERROR|WARN|WARNING|INFO|DEBUG)\b/i);
      if (m) { var u = m[1].toUpperCase(); level = u === 'WARNING' ? 'WARN' : u; }
      var tm = s.match(/\d{4}[-/]\d{2}[-/]\d{2}[ T]\d{2}:\d{2}:\d{2}(?:\.\d+)?/);
      var src = '';
      var sm = s.match(/\[([^\]]{2,24})\]/); if (sm) src = sm[1];
      if (!S.LOG_LEVELS.includes(level)) level = 'INFO';
      // 去重键：去掉时间戳与级别关键字，只保留错误正文，避免相同错误因时间戳不同被当成两条
      var body = s.replace(/\d{4}[-/]\d{2}[-/]\d{2}[ T]\d{2}:\d{2}:\d{2}(?:\.\d+)?/g, '')
        .replace(/\b(FATAL|ERROR|WARN|WARNING|INFO|DEBUG)\b/ig, '').replace(/^[\s\[\]|:\-]+/, '').trim();
      var dup = p.logs.find(function (l) { return (l.body || l.message) === body || l.message === s; });
      if (dup) { dup.count = (dup.count || 1) + 1; skipped++; return; }
      S.addLog({ time: tm ? tm[0] : '', level: level, source: src, body: body, message: s.slice(0, 500), category: level === 'ERROR' || level === 'FATAL' || level === 'WARN' ? '未分类' : '—' });
      added++;
    });
    S.save();
    S.log('解析日志 ' + added + ' 条（重复 ' + skipped + ' 条）', 'stage');
    var r = gateText('loganalysis', '日志分析');
    r.text = '新增 ' + added + ' 条日志（重复 ' + skipped + ' 条合并计数，累计 ' + p.logs.length + ' 条）。\n识别级别用正则匹配 ERROR/WARN/INFO/DEBUG/FATAL 关键字。\n\n' + r.text;
    return r;
  }

  function categorizeLogs(p, payload) {
    var cat = (payload && payload.category || '功能').trim() || '功能';
    var errs = p.logs.filter(function (l) { return l.level === 'ERROR' || l.level === 'FATAL' || l.level === 'WARN'; });
    var n = 0;
    errs.forEach(function (l) { if (!l.category || l.category === '未分类') { l.category = cat; n++; } });
    S.save();
    var r = gateText('loganalysis', '日志分析');
    r.text = '已将 ' + n + ' 条未分类错误归为「' + cat + '」。\n\n' + r.text;
    return r;
  }

  // ---------------- Bug定位 ----------------
  function addDiagnose(p, payload) {
    var title = (payload && payload.title || '').trim();
    if (!title) return { ok: false, kind: 'error', text: '请填写定位标题。' };
    var d = S.addDiagnose({
      title: title, symptom: (payload && payload.symptom || '').trim(),
      impact: (payload && payload.impact || '').trim(),
      rootCause: (payload && payload.rootCause || '').trim(),
      causeType: (payload && payload.causeType || '代码逻辑').trim(),
      solution: (payload && payload.solution || '').trim(),
      severity: (payload && payload.severity || 'P1').trim(),
      defect: (payload && payload.defect || '').trim()
    });
    S.log('登记定位记录 ' + d.code, 'stage');
    return { ok: true, kind: 'normal', text: '已登记定位记录 ' + d.code + '。\n可在【Bug定位】数据区补充现象/根因/方案并切换状态；P0 需验证后才算闭环。' };
  }

  function deriveDiagnoses(p) {
    var errs = p.logs.filter(function (l) { return (l.level === 'ERROR' || l.level === 'FATAL') && (!l.category || l.category === '未分类'); });
    if (!errs.length) return { ok: false, kind: 'error', text: '没有未归类的 ERROR 日志。请先在【日志分析】导入并保留待归类错误，或手动登记定位记录。' };
    var added = 0;
    errs.slice(0, 10).forEach(function (l) {
      var title = l.message.slice(0, 40);
      if (p.diagnoses.some(function (d) { return d.title === title; })) return;
      S.addDiagnose({ title: title, symptom: l.message, severity: l.level === 'FATAL' ? 'P0' : 'P1', status: '待定位' });
      l.category = '功能'; added++;
    });
    S.save();
    var r = gateText('buglocate', 'Bug定位');
    r.text = '按 ' + added + ' 条高频错误派生定位草稿，并同步归类对应日志。\n请在数据区为每条补充根因与解决方案。\n\n' + r.text;
    return r;
  }

  // ---------------- 手工执行 ----------------
  function genManualRuns(p) {
    if (!p.cases.length) return { ok: false, kind: 'error', text: '还没有手工用例。请先到【手工用例】生成用例。' };
    var added = 0;
    p.cases.forEach(function (c) {
      if (p.manualRuns.some(function (r) { return r.caseCode === c.code; })) return;
      S.addManualRun({ caseCode: c.code, caseTitle: c.title, build: '' });
      added++;
    });
    S.save();
    var r = gateText('manualexec', '手工执行');
    r.text = '按手工用例派生 ' + added + ' 条执行任务（累计 ' + p.manualRuns.length + ' 条）。\n请在数据区逐条回填执行结果，或点「全部标记通过」。\n\n' + r.text;
    return r;
  }

  function passAllManualRuns(p) {
    if (!p.manualRuns.length) return { ok: false, kind: 'error', text: '还没有执行任务，请先点「生成执行任务」。' };
    var n = 0;
    p.manualRuns.forEach(function (r) { if (r.result === '未执行') { r.result = '通过'; r.time = S.now(); r.demo = true; n++; } });
    S.save();
    var r = gateText('manualexec', '手工执行');
    r.text = '已将 ' + n + ' 条未执行任务标记为通过（演示标记，不计入门禁/评分）。\n' +
      '要计入真实门禁，请在数据区逐条回填实际执行结果。\n\n' + r.text;
    return r;
  }

  // ---------------- 自动化执行 ----------------
  function genAutoRuns(p) {
    var autos = p.cases.filter(function (c) { return c.automatable && c.recorded; });
    if (!autos.length) {
      var marked = p.cases.filter(function (c) { return c.automatable; });
      if (!marked.length) return { ok: false, kind: 'error', text: '没有可自动化用例。请先到【自动化用例】把用例标记为「可自动化」。' };
      return { ok: false, kind: 'error', text: '可自动化用例尚未录制。请先到【自动化用例】点「全部标记录制」。' };
    }
    var added = 0;
    autos.forEach(function (c) {
      if (p.autoRuns.some(function (r) { return r.caseCode === c.code; })) return;
      S.addAutoRun({ caseCode: c.code, caseTitle: c.title, assertion: c.expected || '', env: p.testType || 'web' });
      added++;
    });
    S.save();
    var r = gateText('autoexec', '自动化执行');
    r.text = '按已录制的可自动化用例派生 ' + added + ' 条回放任务（累计 ' + p.autoRuns.length + ' 条）。\n请在数据区回填回放结果与断言；真实回放请配合本地 Playwright。\n\n' + r.text;
    return r;
  }

  function passAllAutoRuns(p) {
    if (!p.autoRuns.length) return { ok: false, kind: 'error', text: '还没有回放任务，请先点「生成执行任务」。' };
    var n = 0;
    p.autoRuns.forEach(function (r) { if (r.result === '未执行') { r.result = '通过'; r.time = S.now(); r.demo = true; n++; } });
    S.save();
    var r = gateText('autoexec', '自动化执行');
    r.text = '已将 ' + n + ' 条回放任务标记为通过（演示标记，不计入门禁/评分）。\n' +
      '要计入真实门禁，请在数据区逐条回填真实回放结果/断言。\n\n' + r.text;
    return r;
  }

  // ---------------- 回归验证 ----------------
  function genRegressions(p) {
    var closed = p.defects.filter(function (d) { return d.status === '关闭'; });
    if (!closed.length) return { ok: false, kind: 'error', text: '还没有已关闭缺陷。请先到【缺陷管理】修复并关闭缺陷，再生成回归任务。' };
    var added = 0;
    closed.forEach(function (d) {
      if (p.regressions.some(function (r) { return r.defect === d.code; })) return;
      S.addRegression({ defect: d.code, title: '回归验证：' + d.title, scope: '缺陷复测' });
      added++;
    });
    S.save();
    var r = gateText('regression', '回归验证');
    r.text = '按已关闭缺陷派生 ' + added + ' 条回归任务（累计 ' + p.regressions.length + ' 条）。\n请在数据区回填回归结果与回归范围。\n\n' + r.text;
    return r;
  }

  function passAllRegressions(p) {
    if (!p.regressions.length) return { ok: false, kind: 'error', text: '还没有回归任务，请先点「生成回归任务」。' };
    var n = 0;
    p.regressions.forEach(function (r) { if (r.result === '未执行') { r.result = '通过'; r.time = S.now(); r.demo = true; n++; } });
    S.save();
    var r = gateText('regression', '回归验证');
    r.text = '已将 ' + n + ' 条回归任务标记为通过（演示标记，不计入门禁/评分）。\n' +
      '要计入真实门禁，请在数据区逐条回填真实回归结果。\n\n' + r.text;
    return r;
  }

  // ---------------- 测试报告输出 ----------------
  function generateReport(p) {
    var r = R.build(p);
    r.markdown = R.toMarkdown(r);
    r.html = R.toHtml(r);
    p.reports.unshift(r);
    S.save();
    S.log('生成测试报告 ' + r.code, 'report');
    var top = [
      '【测试报告 · 已生成】',
      '报告编号：' + r.code,
      '生成时间：' + r.generatedAt + '　生成人：' + r.generatedBy,
      '报告版本：' + r.version + '　章节：' + r.sections.length + ' 个',
      '',
      '发版结论：' + (r.releaseReady ? '✅ 可发版' : '⛔ 不可发版'),
      '',
      '数据快照：需求 ' + r.stats.requirements + ' · 手工用例 ' + r.stats.cases + ' · 接口用例 ' + r.stats.apiCases +
      ' · 缺陷 ' + r.stats.defects + ' · 手工执行 ' + r.stats.manualRuns + ' · 自动化执行 ' + r.stats.autoRuns + ' · 回归 ' + r.stats.regressions,
      '',
      '下一步：点「预览最新报告」查看正文，或点「导出 Markdown / 导出 HTML」保存报告。'
    ];
    return { ok: true, kind: 'report', text: lines(top) };
  }

  function previewReport(p) {
    var r = (p.reports || [])[0];
    if (!r) return { ok: false, kind: 'error', text: '还没有测试报告，请先点「生成测试报告」。' };
    if (!r.markdown) r.markdown = R.toMarkdown(r);
    return { ok: true, kind: 'report', text: r.markdown, reportId: r.id };
  }

  function exportReport(p, fmt) {
    var r = (p.reports || [])[0];
    if (!r) return { ok: false, kind: 'error', text: '还没有测试报告，请先点「生成测试报告」。' };
    if (fmt === 'md') R.exportMarkdown(r, p);
    else R.exportHtml(r, p);
    return { ok: true, kind: 'normal', text: '已导出 ' + (fmt === 'md' ? 'Markdown（.md）' : 'HTML（.html，可用浏览器打印为 PDF）') + ' 报告：' + r.code + '。' };
  }

  // ---------------- 发版 / 总览 ----------------
  function releaseCheck(p) {
    var g = G.releaseGate(p);
    var out = ['【发版门禁 · 汇总】'];
    g.checks.forEach(function (c) { out.push((c.code === 0 ? ' ✅ ' : ' ❌ ') + c.script + '：' + c.msg); });
    out.push('', g.pass ? '结论：全部达标，可以发版。' : '结论：未达标，不能发版。请到对应模块修正标红项后重新检查。');
    return { ok: g.pass, kind: g.pass ? 'gate' : 'error', text: lines(out) };
  }

  function statusText(p) {
    if (!p) return '还没有项目。';
    var out = ['【' + p.name + ' · 平台总览】', ''];
    S.MODULES.forEach(function (m) {
      var st = p.modules[m.id] || { status: 'pending' };
      var ico = st.status === 'passed' ? '✅' : st.status === 'blocked' ? '⛔' : st.status === 'active' ? '🔵' : '⬜';
      var sc = G.scoreFor(m.id, p);
      out.push(ico + ' ' + m.icon + ' ' + m.name + '  [' + st.status + ']' + (sc ? '  评分 ' + sc.total + '(' + sc.grade + ')' : ''));
    });
    out.push('', '发版就绪：' + (p.releaseReady ? '是 ✅' : '否 ⛔'));
    out.push('需求源 ' + p.sources.length + ' · 需求 ' + p.requirements.length + ' · 手工用例 ' + p.cases.length + ' · 接口用例 ' + p.apiCases.length + ' · 缺陷 ' + p.defects.length);
    out.push('日志 ' + p.logs.length + ' · 定位记录 ' + p.diagnoses.length);
    out.push('手工执行 ' + (p.manualRuns || []).length + ' · 自动化执行 ' + (p.autoRuns || []).length + ' · 回归验证 ' + (p.regressions || []).length);
    out.push('测试报告 ' + (p.reports || []).length + ' 份');
    return lines(out);
  }

  // ---------------- 统一入口 ----------------
  function run(moduleId, action, payload) {
    var p = S.currentProject();
    if (!p) return { ok: false, kind: 'error', text: '还没有项目。请先创建一个项目。' };
    var def = S.moduleDef(moduleId);
    var label = def.name;
    var ref = null;

    switch (moduleId + ':' + action) {
      case 'requirement:parse':   ref = parseSource(p, payload); break;
      case 'requirement:split':   ref = setModules(p, payload); break;
      case 'requirement:p0':      ref = setP0(p, payload); break;
      case 'requirement:gate':    ref = gateText('requirement', label); break;

      case 'manual:generate':     ref = generateCases(p); break;
      case 'manual:scenes':       ref = genScenes(p); break;
      case 'manual:review':       ref = reviewAll(p); break;
      case 'manual:security':     ref = setSecurity(p, payload); break;
      case 'manual:gate':         ref = gateText('manual', label); break;
      case 'manual:score':        ref = { ok: true, kind: 'score', text: scoreText(label, G.manualScore(p)) }; break;

      case 'manualexec:generate': ref = genManualRuns(p); break;
      case 'manualexec:passall':  ref = passAllManualRuns(p); break;
      case 'manualexec:gate':     ref = gateText('manualexec', label); break;
      case 'manualexec:score':    ref = { ok: true, kind: 'score', text: scoreText(label, G.manualExecScore(p)) }; break;

      case 'automation:record':   ref = recordAll(p); break;
      case 'automation:gate':     ref = gateText('automation', label); break;
      case 'automation:score':    ref = { ok: true, kind: 'score', text: scoreText(label, G.automationScore(p)) }; break;

      case 'autoexec:generate':   ref = genAutoRuns(p); break;
      case 'autoexec:passall':    ref = passAllAutoRuns(p); break;
      case 'autoexec:gate':       ref = gateText('autoexec', label); break;
      case 'autoexec:score':      ref = { ok: true, kind: 'score', text: scoreText(label, G.autoExecScore(p)) }; break;

      case 'api:apilist':         ref = setApiList(p, payload); break;
      case 'api:generate':        ref = generateApiCases(p); break;
      case 'api:gate':            ref = gateText('api', label); break;
      case 'api:score':           ref = { ok: true, kind: 'score', text: scoreText(label, G.apiScore(p)) }; break;

      case 'defect:add':          ref = addDefect(p, payload); break;
      case 'defect:gate':         ref = gateText('defect', label); break;

      case 'loganalysis:importlog': ref = parseLogText(p, payload); break;
      case 'loganalysis:analyze':  ref = categorizeLogs(p, payload); break;
      case 'loganalysis:gate':     ref = gateText('loganalysis', label); break;
      case 'loganalysis:score':    ref = { ok: true, kind: 'score', text: scoreText(label, G.logScore(p)) }; break;

      case 'buglocate:add':        ref = addDiagnose(p, payload); break;
      case 'buglocate:fromlogs':   ref = deriveDiagnoses(p); break;
      case 'buglocate:gate':       ref = gateText('buglocate', label); break;
      case 'buglocate:score':      ref = { ok: true, kind: 'score', text: scoreText(label, G.diagnoseScore(p)) }; break;

      case 'regression:generate': ref = genRegressions(p); break;
      case 'regression:passall':  ref = passAllRegressions(p); break;
      case 'regression:gate':     ref = gateText('regression', label); break;
      case 'regression:score':    ref = { ok: true, kind: 'score', text: scoreText(label, G.regressionScore(p)) }; break;

      case 'release:release':     ref = releaseCheck(p); break;
      case 'release:status':      ref = { ok: true, kind: 'normal', text: statusText(p) }; break;

      case 'report:generate':     ref = generateReport(p); break;
      case 'report:preview':      ref = previewReport(p); break;
      case 'report:exportmd':     ref = exportReport(p, 'md'); break;
      case 'report:exporthtml':   ref = exportReport(p, 'html'); break;
      case 'report:gate':         ref = gateText('report', label); break;
      default: ref = { ok: false, kind: 'error', text: '未知操作：' + moduleId + ':' + action };
    }

    ref.kind = ref.kind || 'normal';
    S.pushOp(p, moduleId, (def.actions.find(function (a) { return a.key === action; }) || { label: action }).label, ref.ok, ref.text);
    return ref;
  }

  // 兼容旧调用（例如外部脚本仍以文本方式触发）
  function execute(text) {
    var t = String(text || '');
    if (/发版/.test(t)) return run('release', 'release').text;
    if (/进度|总览/.test(t)) return run('release', 'status').text;
    if (/帮助/.test(t)) return helpText();
    return helpText();
  }

  function helpText() {
    return lines([
      '测试智能平台 · 使用方式',
      '',
      '1. 顶部创建项目 → 在【需求来源】导入文档/图片/链接，或直接粘贴需求正文。',
      '2. 点左侧任选模块 → 点该模块的操作按钮执行，结果会显示在【执行结果】里。',
      '3. 每个模块的「检查门禁」由数据计算通过与否；多个模块有 100 分评分卡。',
      '',
      '• 需求分析：解析需求源 → 拆分模块 → 确认 P0 → 检查门禁（通过后派生需求清单）',
      '• 手工用例：生成用例（每条需求含主流程+异常输入+边界值+越权四类 AAA 用例）→ 补场景用例 → 一键评审 → 生成真实安全用例 → 检查门禁 → 评分卡',
      '• 手工执行：生成执行任务 → 逐条回填真实结果（一键通过仅演示、不计门禁）→ 检查门禁 → 评分卡',
      '• 自动化用例：把用例标为可自动化 → 全部标记录制 → 检查门禁 → 评分卡',
      '• 自动化执行：生成回放任务 → 回填真实结果/断言（一键通过仅演示）→ 检查门禁 → 评分卡',
      '• 接口测试：登记接口清单 → 生成接口用例 → 设置执行状态 → 检查门禁 → 评分卡',
      '• 缺陷管理：登记缺陷（环境/复现步骤/预期/实际）→ 改级别 P0-P4/状态 → 检查门禁（未关闭 P0=0、P0 24h SLA）',
      '• 日志分析：导入日志文本 → 归类错误 → 关联缺陷 → 检查门禁 → 评分卡',
      '• Bug定位：从错误日志派生或手动登记 → 补根因/方案 → 检查门禁 → 评分卡',
      '• 回归验证：从已关闭缺陷派生 → 回填回归结果/范围 → 检查门禁 → 评分卡',
      '• 发版门禁：汇总各模块（执行/回归有数据才纳入）+ 执行率 100% + 通过率 ≥80% + P0 归零',
      '• 测试报告：生成测试报告 → 预览最新报告 → 导出 Markdown / HTML → 检查门禁（数据须与当前一致）'
    ]);
  }

  global.Agent = { run: run, execute: execute, helpText: helpText };
})(window);
