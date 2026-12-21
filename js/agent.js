/*
 * agent.js —— 显式操作引擎
 * 不再做自然语言对话：用户点哪个模块的哪个按钮，就执行哪个动作。
 * 所有"通过/分数"仍由 gates.js 依数据计算，界面不自行宣称。
 */
(function (global) {
  'use strict';
  var S = global.Store, G = global.Gates;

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
  function generateCases(p) {
    if (!p.requirements.length) return { ok: false, kind: 'error', text: '还没有需求清单。请先完成【需求分析】门禁，通过后会自动派生需求清单。' };
    var added = 0;
    p.requirements.forEach(function (r) {
      if (!p.cases.some(function (c) { return c.req === r.code; })) {
        S.addCase({ req: r.code, title: '验证 ' + r.name, pre: '已登录，具备相应权限',
          steps: '1. 进入功能页\n2. 按需求操作\n3. 提交', expected: '结果与需求一致',
          priority: r.priority, automatable: true, flow: '基本流', method: '场景法' });
        added++;
      }
    });
    S.log('派生手工用例 ' + added + ' 条', 'stage');
    var r = gateText('manual', '手工用例');
    r.text = '新增 ' + added + ' 条手工用例（累计 ' + p.cases.length + ' 条，重复需求不重复生成）。\n\n' + r.text;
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

  function setSecurity(p, payload) {
    var cats = (payload && payload.cats) || G.SEC_CATS;
    p.artifacts.securityCats = cats.slice();
    S.save();
    var r = gateText('manual', '手工用例');
    r.text = '已登记 ' + cats.length + ' 类安全场景。\n\n' + r.text;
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
    var d = S.addDefect({ title: title, severity: (payload && payload.severity) || 'P1', owner: (payload && payload.owner) || '' });
    S.log('登记缺陷 ' + d.code, 'defect');
    return { ok: true, kind: 'normal', text: '已登记缺陷 ' + d.code + '（' + d.severity + '）。\n可在【缺陷管理】数据区改级别与状态；未关闭 P0 会阻断发版。' };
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
      case 'manual:review':       ref = reviewAll(p); break;
      case 'manual:security':     ref = setSecurity(p, payload); break;
      case 'manual:gate':         ref = gateText('manual', label); break;
      case 'manual:score':        ref = { ok: true, kind: 'score', text: scoreText(label, G.manualScore(p)) }; break;

      case 'automation:record':   ref = recordAll(p); break;
      case 'automation:gate':     ref = gateText('automation', label); break;
      case 'automation:score':    ref = { ok: true, kind: 'score', text: scoreText(label, G.automationScore(p)) }; break;

      case 'api:apilist':         ref = setApiList(p, payload); break;
      case 'api:generate':        ref = generateApiCases(p); break;
      case 'api:gate':            ref = gateText('api', label); break;
      case 'api:score':           ref = { ok: true, kind: 'score', text: scoreText(label, G.apiScore(p)) }; break;

      case 'defect:add':          ref = addDefect(p, payload); break;
      case 'defect:gate':         ref = gateText('defect', label); break;

      case 'release:release':     ref = releaseCheck(p); break;
      case 'release:status':      ref = { ok: true, kind: 'normal', text: statusText(p) }; break;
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
      '3. 每个模块的「检查门禁」由数据计算通过与否；三个模块有 100 分评分卡。',
      '',
      '• 需求分析：解析需求源 → 拆分模块 → 确认 P0 → 检查门禁（通过后派生需求清单）',
      '• 手工用例：生成用例 → 一键评审 → 登记安全类别 → 检查门禁 → 评分卡',
      '• 自动化用例：把用例标为可自动化 → 全部标记录制 → 检查门禁 → 评分卡',
      '• 接口测试：登记接口清单 → 生成接口用例 → 设置执行状态 → 检查门禁 → 评分卡',
      '• 缺陷管理：登记缺陷 → 改级别/状态 → 检查门禁（未关闭 P0 = 0）',
      '• 发版门禁：汇总前五模块 + 执行率 100% + 通过率 ≥80% + P0 归零'
    ]);
  }

  global.Agent = { run: run, execute: execute, helpText: helpText };
})(window);
