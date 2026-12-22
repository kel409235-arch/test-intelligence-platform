/*
 * gates.js —— 门禁引擎 + 三套评分卡
 * 所有"通过"和"分数"都由数据计算，界面不自行宣称。
 */
(function (global) {
  'use strict';
  var S = global.Store;
  function ok(s, m) { return { script: s, code: 0, msg: m }; }
  function fail(s, m) { return { script: s, code: 1, msg: m }; }

  var SEC_CATS = ['SQL注入', 'XSS', 'CSRF', '越权访问', '认证绕过', '文件上传', '敏感信息', '接口滥用', '会话安全', '参数篡改'];

  // 每类安全场景的真实用例模板（步骤/预期必须是可执行的，而非仅登记类别名）
  var SEC_CASE_TEMPLATES = {
    'SQL注入': { steps: '1. 在登录/查询入参填入 \' OR \'1\'=\'1 --\n2. 提交请求\n3. 观察返回与后端日志', expected: '参数被参数化过滤，不返回非授权数据，无数据库语法错误日志' },
    'XSS': { steps: '1. 在输入框填入 <script>alert(1)</script>\n2. 提交并在列表/详情页查看渲染\n3. 刷新后再次查看', expected: '脚本被转义为纯文本，不弹窗，存储后再次渲染仍不执行' },
    'CSRF': { steps: '1. 登录态下抓取一个写操作请求\n2. 在第三方页面伪造该请求并携带浏览器自动 Cookie 发起\n3. 检查服务端状态是否变更', expected: '请求因缺少有效 CSRF Token 被拒绝（403），服务端状态未变更' },
    '越权访问': { steps: '1. 用低权限账号 A 登录\n2. 直接请求仅账号 B 可见的资源 ID / 管理端接口\n3. 观察返回', expected: '返回 403/404，不泄露 B 的数据，审计日志记录越权尝试' },
    '认证绕过': { steps: '1. 清除会话 Cookie 与 Token\n2. 直接访问需登录页面与接口\n3. 尝试伪造/重放过期 Token', expected: '全部跳转登录或返回 401，过期/伪造 Token 被拒' },
    '文件上传': { steps: '1. 上传改名为 .jpg 的 .jsp/.php 木马内容\n2. 上传超大文件与空文件\n3. 访问上传后的文件 URL', expected: '按白名单校验真实文件类型并拒绝，文件不可执行，大小超限被拦' },
    '敏感信息': { steps: '1. 检查页面源码、接口响应、错误堆栈、日志\n2. 检查密码/身份证/手机号是否明文回显\n3. 检查备份文件与 .git 是否可访问', expected: '敏感字段脱敏展示，错误信息不暴露堆栈，无敏感文件泄露' },
    '接口滥用': { steps: '1. 对写接口短时间内高频调用\n2. 绕过前端直接构造批量请求\n3. 调用未鉴权的内部接口', expected: '触发限流/验证码，服务端参数校验生效，内部接口鉴权拦截' },
    '会话安全': { steps: '1. 登录后登出，再用旧会话请求接口\n2. 检查 Cookie 的 HttpOnly/Secure/SameSite 属性\n3. 长时间不操作后再访问', expected: '登出后会话立即失效，Cookie 属性齐全，超时自动登出' },
    '参数篡改': { steps: '1. 抓包修改金额、用户ID、订单状态等关键参数\n2. 重放请求\n3. 检查服务端是否采信前端参数', expected: '服务端二次校验并拒绝非法值，不产生越权或金额异常' }
  };

  // 判断用例是否"可执行"：必须有非空步骤与预期，且不是占位套话
  function isExecutable(c) {
    var s = (c.steps || '').trim(), e = (c.expected || '').trim();
    if (!s || !e) return false;
    if (/结果与需求一致|按需求操作|进入功能页/.test(s + e)) return false;
    return s.length >= 6 && e.length >= 6;
  }

  // 场景覆盖统计：每条需求是否都有异常输入/边界值/越权三类可执行用例
  function sceneCoverage(p) {
    var reqs = p.requirements || [], cases = p.cases || [];
    var cov = { total: reqs.length, covered: {}, reqs: [] };
    (S.SCENE_TYPES || []).forEach(function (s) { cov.covered[s] = 0; });
    reqs.forEach(function (r) {
      var row = { code: r.code, name: r.name, scenes: {} };
      (S.SCENE_TYPES || []).forEach(function (s) {
        var has = cases.some(function (c) {
          return c.req === r.code && c.scene === s && isExecutable(c);
        });
        row.scenes[s] = has;
        if (has) cov.covered[s]++;
      });
      cov.reqs.push(row);
    });
    return cov;
  }

  // P0 缺陷 SLA：创建超过 24 小时仍未关闭即违约
  function p0SlaBreach(p) {
    var now = Date.now();
    return (p.defects || []).filter(function (d) {
      if (d.severity !== 'P0' || d.status === '关闭') return false;
      var t = Date.parse(String(d.createdAt || '').replace(' ', 'T'));
      return !isNaN(t) && (now - t) > 24 * 3600 * 1000;
    });
  }

  // ========== 模块门禁 ==========

  // 需求分析（阶段①②③）
  function reqChecks(p) {
    var out = [], a = p.artifacts || {};
    if (!a.parseText || !a.parseText.trim()) {
      var hint = (p.sources || []).length ? '请先在【需求来源】选中一条来源，再点「解析需求源」' : '请先导入需求源（文档/图片/链接/粘贴文本）';
      out.push(fail('check_parse.py', '解析内容为空：' + hint));
    } else out.push(ok('check_parse.py', '解析内容已就绪（' + a.parseText.trim().length + ' 字）'));

    var mods = a.modules || '';
    var lines = mods.split('\n').map(function (x) { return x.trim(); }).filter(Boolean);
    if (!lines.length) out.push(fail('check_split.py', '模块拆分结果为空'));
    else {
      var abbrs = lines.map(function (l) { var m = l.match(/\(([A-Z]{2,4})\)/); return m ? m[1] : null; });
      var filled = abbrs.filter(Boolean);
      if (filled.length < lines.length) out.push(fail('check_split.py', '有模块未登记功能缩写'));
      else {
        var dup = filled.filter(function (x, i) { return filled.indexOf(x) !== i; });
        if (dup.length) out.push(fail('check_split.py', '缩写重复：' + Array.from(new Set(dup)).join(',')));
        else out.push(ok('check_split.py', '已识别 ' + lines.length + ' 个模块，缩写唯一'));
      }
    }
    var qs = a.p0Questions || '';
    if (!qs.trim()) out.push(ok('validate_spec.py', '无待确认 P0 疑问'));
    else {
      var ql = qs.split('\n').map(function (x) { return x.trim(); }).filter(Boolean);
      var un = ql.filter(function (l) { return !(/[|｜]/.test(l) || /[√✓]/.test(l)); });
      if (un.length) out.push(fail('validate_spec.py', un.length + ' 条 P0 疑问未确认'));
      else out.push(ok('validate_spec.py', 'P0 疑问全部确认'));
    }
    return out;
  }

  // 手工用例（阶段④⑤）
  function manualChecks(p) {
    var out = [], reqs = p.requirements || [], cases = p.cases || [];
    if (!reqs.length) out.push(fail('check_coverage.py', '还没有需求清单'));
    else {
      var covered = reqs.filter(function (r) { return cases.some(function (c) { return c.req === r.code; }); });
      if (covered.length < reqs.length) out.push(fail('check_coverage.py', '需求覆盖 ' + covered.length + '/' + reqs.length));
      else out.push(ok('check_coverage.py', '需求覆盖 ' + covered.length + '/' + reqs.length));
    }
    // P0-4：安全覆盖只认真实用例（category='安全' 且步骤/预期可执行且是可识别类别），不再认"登记类别名"
    var tt = S.TEST_TYPES.find(function (t) { return t.id === p.testType; }) || S.TEST_TYPES[0];
    var need = tt.secNeed;
    var secCases = cases.filter(function (c) {
      return c.category === '安全' && SEC_CATS.indexOf(c.securityCat) >= 0 && isExecutable(c);
    });
    var secCovered = Array.from(new Set(secCases.map(function (c) { return c.securityCat; })));
    if (secCovered.length >= need) out.push(ok('check_security.py', '真实安全用例覆盖 ' + secCovered.length + '/' + SEC_CATS.length + ' 类（' + tt.name + '需 ' + need + ' 类）'));
    else out.push(fail('check_security.py', '真实安全用例覆盖 ' + secCovered.length + '/' + need + '（' + tt.name + '至少 ' + need + ' 类可复现步骤/预期的安全用例；仅登记类别名不算）'));

    // 场景覆盖：每条需求须有异常输入/边界值/越权三类可复现用例（按场景而非套话判定）
    var cov = sceneCoverage(p);
    if (!cov.total) out.push(fail('check_scenario.py', '还没有需求清单，无法校验场景覆盖'));
    else (S.SCENE_TYPES || []).forEach(function (s) {
      var miss = cov.reqs.filter(function (r) { return !r.scenes[s]; });
      if (miss.length) out.push(fail('check_scenario.py', s + ' 覆盖 ' + (cov.total - miss.length) + '/' + cov.total + '（缺：' + miss.map(function (r) { return r.code; }).join('、') + '）'));
      else out.push(ok('check_scenario.py', s + ' 覆盖 ' + cov.total + '/' + cov.total + ' 100%'));
    });

    // P0-2：用例必须 AAA 可复现——禁止"进入功能页/按需求操作/结果与需求一致"套话
    var placeholder = cases.filter(function (c) { return !isExecutable(c); });
    if (!cases.length) out.push(fail('check_case_quality.py', '没有用例'));
    else if (placeholder.length) out.push(fail('check_case_quality.py', placeholder.length + '/' + cases.length + ' 条用例步骤/预期不可复现（占位套话或为空），请按 AAA 补全'));
    else out.push(ok('check_case_quality.py', '全部 ' + cases.length + ' 条用例有可复现步骤与预期'));

    if (!cases.length) out.push(fail('update_review.py', '没有用例可评审'));
    else {
      var un = cases.filter(function (c) { return !c.review || c.review === '未评审'; });
      if (un.length) out.push(fail('update_review.py', un.length + '/' + cases.length + ' 条未评审'));
      else {
        var pass = cases.filter(function (c) { return c.review === '通过'; }).length;
        out.push(ok('update_review.py', '评审完成，通过率 ' + Math.round(pass / cases.length * 100) + '%'));
      }
    }
    return out;
  }

  // 自动化用例（阶段⑥）
  function automationChecks(p) {
    var out = [], autos = (p.cases || []).filter(function (c) { return c.automatable; });
    if (!autos.length) out.push(fail('run_cases.py', '没有可自动化用例'));
    else {
      var rec = autos.filter(function (c) { return c.recorded; });
      if (rec.length < autos.length) out.push(fail('apply_results.py', '已录制 ' + rec.length + '/' + autos.length));
      else out.push(ok('apply_results.py', '可自动化用例 ' + rec.length + '/' + autos.length + ' 已录制回放'));
    }
    return out;
  }

  // 接口测试
  function apiChecks(p) {
    var out = [], list = (p.artifacts && p.artifacts.apiList || '').split('\n').map(function (x) { return x.trim(); }).filter(Boolean);
    var cases = p.apiCases || [];
    if (!list.length) out.push(fail('check_api.py', '还没有接口清单'));
    else {
      var covered = list.filter(function (e) { return cases.some(function (c) { return c.endpoint && e.indexOf(c.endpoint) >= 0; }); });
      if (covered.length < list.length) out.push(fail('check_api.py', '接口覆盖 ' + covered.length + '/' + list.length));
      else out.push(ok('check_api.py', '接口覆盖 ' + covered.length + '/' + list.length));
    }
    if (!cases.length) out.push(fail('check_api.py', '没有接口用例'));
    else {
      var ex = cases.filter(function (c) { return c.execution !== '未执行'; });
      if (ex.length < cases.length) out.push(fail('check_api.py', '接口用例执行 ' + ex.length + '/' + cases.length));
      else {
        var pass = cases.filter(function (c) { return c.execution === '通过'; }).length;
        if (pass / cases.length < 0.8) out.push(fail('check_api.py', '接口通过率 ' + Math.round(pass / cases.length * 100) + '%（需≥80%）'));
        else out.push(ok('check_api.py', '接口通过率 ' + Math.round(pass / cases.length * 100) + '%'));
      }
    }
    return out;
  }

  // 缺陷管理
  function defectChecks(p) {
    var out = [], defects = p.defects || [];
    var p0 = defects.filter(function (d) { return d.severity === 'P0' && d.status !== '关闭'; });
    if (p0.length) out.push(fail('check_defects.py', '未关闭 P0 缺陷 ' + p0.length + ' 个'));
    else out.push(ok('check_defects.py', '未关闭 P0 = 0'));

    // 每条缺陷必须有可复现信息（环境/步骤/预期/实际），否则开发无法修
    var incomplete = defects.filter(function (d) {
      return !(d.env && d.env.trim()) || !(d.steps && d.steps.trim()) ||
             !(d.expected && d.expected.trim()) || !(d.actual && d.actual.trim());
    });
    if (!defects.length) out.push(ok('check_defect_quality.py', '暂无缺陷'));
    else if (incomplete.length) out.push(fail('check_defect_quality.py', incomplete.length + '/' + defects.length + ' 条缺陷缺环境/复现步骤/预期或实际结果'));
    else out.push(ok('check_defect_quality.py', '全部 ' + defects.length + ' 条缺陷含完整复现信息'));

    // P0 SLA：24 小时内必须关闭
    var breach = p0SlaBreach(p);
    if (breach.length) out.push(fail('check_defect_sla.py', breach.length + ' 个 P0 超过 24 小时未关闭（SLA 违约）'));
    else out.push(ok('check_defect_sla.py', 'P0 24 小时 SLA 无违约'));
    return out;
  }

  // 日志分析
  function logChecks(p) {
    var out = [], logs = p.logs || [];
    if (!logs.length) out.push(fail('check_logs.py', '还没有日志条目，请先导入日志文本'));
    else {
      out.push(ok('check_logs.py', '已解析 ' + logs.length + ' 条日志'));
      var errs = logs.filter(function (l) { return l.level === 'ERROR' || l.level === 'FATAL'; });
      var uncat = errs.filter(function (l) { return !l.category || l.category === '未分类'; });
      if (uncat.length) out.push(fail('check_logs.py', uncat.length + '/' + errs.length + ' 条 ERROR 未归类'));
      else if (errs.length) {
        var noDef = errs.filter(function (l) { return !l.defect; });
        if (noDef.length) out.push(fail('check_logs.py', noDef.length + ' 条 ERROR 未关联缺陷'));
        else out.push(ok('check_logs.py', 'ERROR ' + errs.length + ' 条已归类并关联缺陷'));
      } else out.push(ok('check_logs.py', '无 ERROR 级别日志'));
    }
    return out;
  }

  // Bug定位
  function diagnoseChecks(p) {
    var out = [], ds = p.diagnoses || [];
    if (!ds.length) out.push(fail('check_diagnose.py', '还没有定位记录'));
    else {
      var noCause = ds.filter(function (d) { return !d.rootCause || !d.rootCause.trim(); });
      if (noCause.length) out.push(fail('check_diagnose.py', noCause.length + '/' + ds.length + ' 条缺根因分析'));
      else out.push(ok('check_diagnose.py', '全部 ' + ds.length + ' 条已填写根因'));
      var noSol = ds.filter(function (d) { return !d.solution || !d.solution.trim(); });
      if (noSol.length) out.push(fail('check_diagnose.py', noSol.length + ' 条缺解决方案'));
      else out.push(ok('check_diagnose.py', '全部已填写解决方案'));
      var p0 = ds.filter(function (d) { return d.severity === 'P0' && d.status !== '已验证'; });
      if (p0.length) out.push(fail('check_diagnose.py', p0.length + ' 条 P0 定位未验证'));
      else out.push(ok('check_diagnose.py', 'P0 定位均已验证'));
    }
    return out;
  }

  // 执行追踪（发版用）——唯一真相源：执行记录（manualRuns + autoRuns），不认 cases[].execution
  function executionChecks(p) {
    var out = [], cases = p.cases || [];
    if (!cases.length) return [fail('check_execution.py', '没有用例')];
    // 真实执行记录：排除演示标记的数据（一键通过灌水）
    var real = (p.manualRuns || []).concat(p.autoRuns || []).filter(function (r) { return !r.demo; });
    var coveredCodes = Array.from(new Set(real.map(function (r) { return r.caseCode; }).filter(Boolean)));
    // 需要执行的用例：全部手工用例（可自动化用例的手工执行也在 manualRuns 中）
    var uncovered = cases.filter(function (c) { return coveredCodes.indexOf(c.code) < 0; });
    if (uncovered.length) out.push(fail('check_execution.py', '执行覆盖 ' + coveredCodes.length + '/' + cases.length + '（' + uncovered.length + ' 条用例无真实执行记录）'));
    else out.push(ok('check_execution.py', '执行覆盖 ' + coveredCodes.length + '/' + cases.length + ' 100%'));
    var done = real.filter(function (r) { return r.result !== '未执行'; });
    if (done.length < real.length) out.push(fail('check_execution.py', '执行率 ' + done.length + '/' + real.length + '（需100%，演示数据已排除）'));
    else out.push(ok('check_execution.py', '执行率 100%（' + real.length + ' 条真实记录）'));
    var pass = real.filter(function (r) { return r.result === '通过'; }).length;
    var rate = real.length ? Math.round(pass / real.length * 100) : 0;
    if (rate < 80) out.push(fail('check_execution.py', '通过率 ' + rate + '%（需≥80%）'));
    else out.push(ok('check_execution.py', '通过率 ' + rate + '%'));
    var bad = real.filter(function (r) { return r.result === '失败' || r.result === '阻塞'; });
    var noDef = bad.filter(function (r) { return !r.defect; });
    if (noDef.length) out.push(fail('check_execution.py', noDef.length + ' 条异常执行未关联缺陷'));
    else if (bad.length) out.push(ok('check_execution.py', bad.length + ' 条异常执行均已关联缺陷'));
    return out;
  }

  // 手工执行：派发任务、回填结果、异常关联缺陷
  function manualExecChecks(p) {
    var out = [], allRuns = p.manualRuns || [];
    var runs = allRuns.filter(function (r) { return !r.demo; }); // 演示数据不计入门禁
    if (!runs.length) {
      var cases = p.cases || [];
      if (!cases.length) out.push(fail('check_manual_exec.py', '还没有手工用例与执行任务，请先到【手工用例】生成用例'));
      else out.push(fail('check_manual_exec.py', '还没有执行任务，请点「生成执行任务」'));
      return out;
    }
    var done = runs.filter(function (r) { return r.result !== '未执行'; });
    if (done.length < runs.length) out.push(fail('check_manual_exec.py', '执行率 ' + done.length + '/' + runs.length + '（需100%）'));
    else out.push(ok('check_manual_exec.py', '执行率 100%（' + runs.length + ' 条）'));
    var pass = runs.filter(function (r) { return r.result === '通过'; }).length;
    var rate = Math.round(pass / runs.length * 100);
    if (rate < 80) out.push(fail('check_manual_exec.py', '通过率 ' + rate + '%（需≥80%）'));
    else out.push(ok('check_manual_exec.py', '通过率 ' + rate + '%'));
    var bad = runs.filter(function (r) { return r.result === '失败' || r.result === '阻塞'; });
    var noDef = bad.filter(function (r) { return !r.defect; });
    if (noDef.length) out.push(fail('check_manual_exec.py', noDef.length + ' 条异常未关联缺陷'));
    else if (bad.length) out.push(ok('check_manual_exec.py', bad.length + ' 条异常均已关联缺陷'));
    return out;
  }

  // 自动化执行：回放任务、通过与断言、失败关联缺陷
  function autoExecChecks(p) {
    var out = [], allRuns = p.autoRuns || [];
    var runs = allRuns.filter(function (r) { return !r.demo; }); // 演示数据不计入门禁
    if (!runs.length) {
      var autos = (p.cases || []).filter(function (c) { return c.automatable; });
      if (!autos.length) out.push(fail('check_autoexec.py', '没有可自动化用例，请先到【自动化用例】标记'));
      else out.push(fail('check_autoexec.py', '还没有回放任务，请点「生成执行任务」'));
      return out;
    }
    var done = runs.filter(function (r) { return r.result !== '未执行'; });
    if (done.length < runs.length) out.push(fail('check_autoexec.py', '回放执行率 ' + done.length + '/' + runs.length + '（需100%）'));
    else out.push(ok('check_autoexec.py', '回放执行率 100%（' + runs.length + ' 条）'));
    var pass = runs.filter(function (r) { return r.result === '通过'; }).length;
    var rate = Math.round(pass / runs.length * 100);
    if (rate < 80) out.push(fail('check_autoexec.py', '回放通过率 ' + rate + '%（需≥80%）'));
    else out.push(ok('check_autoexec.py', '回放通过率 ' + rate + '%'));
    var noAssert = runs.filter(function (r) { return !r.assertion; });
    if (noAssert.length) out.push(fail('check_autoexec.py', noAssert.length + ' 条缺断言结果'));
    else out.push(ok('check_autoexec.py', '全部记录断言结果'));
    var bad = runs.filter(function (r) { return r.result === '失败' || r.result === '阻塞'; });
    var noDef = bad.filter(function (r) { return !r.defect; });
    if (noDef.length) out.push(fail('check_autoexec.py', noDef.length + ' 条失败未关联缺陷'));
    else if (bad.length) out.push(ok('check_autoexec.py', bad.length + ' 条失败均已关联缺陷'));
    return out;
  }

  // 回归验证：已关闭缺陷须有回归、回归须完成且无失败
  function regressionChecks(p) {
    var out = [], regs = (p.regressions || []).filter(function (r) { return !r.demo; }), defects = p.defects || [];
    var closed = defects.filter(function (d) { return d.status === '关闭'; });
    if (!regs.length) {
      if (!closed.length) out.push(fail('check_regression.py', '还没有已关闭缺陷可回归，请先到【缺陷管理】修复并关闭缺陷'));
      else out.push(fail('check_regression.py', '还没有回归任务，请点「生成回归任务」'));
      return out;
    }
    var covered = closed.filter(function (d) { return regs.some(function (r) { return r.defect === d.code; }); });
    if (closed.length && covered.length < closed.length) out.push(fail('check_regression.py', '已关闭缺陷回归覆盖 ' + covered.length + '/' + closed.length));
    else out.push(ok('check_regression.py', '已关闭缺陷回归覆盖 ' + covered.length + '/' + closed.length));
    var done = regs.filter(function (r) { return r.result !== '未执行'; });
    if (done.length < regs.length) out.push(fail('check_regression.py', '回归完成率 ' + done.length + '/' + regs.length + '（需100%）'));
    else out.push(ok('check_regression.py', '回归完成率 100%（' + regs.length + ' 条）'));
    var failed = regs.filter(function (r) { return r.result === '失败'; });
    if (failed.length) out.push(fail('check_regression.py', failed.length + ' 条回归失败，需重开缺陷'));
    else out.push(ok('check_regression.py', '无失败回归'));
    return out;
  }

  // 测试报告：须已生成报告，且报告数据快照与当前项目数据一致
  function reportChecks(p) {
    var out = [], reports = p.reports || [];
    if (!reports.length) {
      out.push(fail('check_report.py', '还没有测试报告，请点「生成测试报告」'));
      return out;
    }
    out.push(ok('check_report.py', '已生成 ' + reports.length + ' 份报告（最新 ' + (reports[0].code || '—') + '）'));
    // 数据一致性：报告快照的关键计数与当前项目是否一致
    var snap = reports[0].stats;
    if (snap && global.Report) {
      var cur = global.Report.stats(p);
      var keys = ['requirements', 'cases', 'apiCases', 'defects', 'logs', 'diagnoses', 'manualRuns', 'autoRuns', 'regressions'];
      var changed = keys.filter(function (k) { return Number(snap[k]) !== Number(cur[k]); });
      if (changed.length) out.push(fail('check_report.py', '报告数据已过期（' + changed.join('/') + ' 有变化），请重新生成测试报告'));
      else out.push(ok('check_report.py', '报告数据与当前项目一致'));
    } else if (snap) {
      out.push(ok('check_report.py', '报告数据快照已就绪'));
    }
    // 章节完整性
    var secs = reports[0].sections || [];
    if (secs.length >= 8) out.push(ok('check_report.py', '报告含 ' + secs.length + ' 个章节'));
    else out.push(fail('check_report.py', '报告章节不完整，请重新生成'));
    return out;
  }

  function checksForModule(id, p) {
    switch (id) {
      case 'requirement': return reqChecks(p);
      case 'manual': return manualChecks(p);
      case 'manualexec': return manualExecChecks(p);
      case 'automation': return automationChecks(p);
      case 'autoexec': return autoExecChecks(p);
      case 'api': return apiChecks(p);
      case 'defect': return defectChecks(p);
      case 'loganalysis': return logChecks(p);
      case 'buglocate': return diagnoseChecks(p);
      case 'regression': return regressionChecks(p);
      case 'report': return reportChecks(p);
      case 'release': return releaseGate(p).checks;
      default: return [];
    }
  }

  // 发版门禁：汇总核心模块
  function releaseGate(p) {
    var checks = [];
    // 实时重算各模块门禁，不依赖缓存状态：新增 P0/改数据后发版结论立即回退
    ['requirement', 'manual', 'automation', 'api', 'defect'].forEach(function (id) {
      var cs = checksForModule(id, p);
      var pass = cs.every(function (c) { return c.code === 0; });
      var name = S.moduleDef(id).name;
      checks.push(pass ? ok('module:' + name, '已通过') : fail('module:' + name, pass ? '' : summarize(cs)));
    });
    // 日志分析 / Bug定位：有数据才纳入发版判定，避免无日志的项目被误阻断
    if ((p.logs || []).length) {
      var lc = logChecks(p), lp = lc.every(function (c) { return c.code === 0; });
      checks.push(lp ? ok('module:日志分析', '已通过') : fail('module:日志分析', summarize(lc)));
    }
    if ((p.diagnoses || []).length) {
      var dc = diagnoseChecks(p), dp = dc.every(function (c) { return c.code === 0; });
      checks.push(dp ? ok('module:Bug定位', '已通过') : fail('module:Bug定位', summarize(dc)));
    }
    // 执行与回归模块：有数据才纳入发版判定
    if ((p.manualRuns || []).length) {
      var mc = manualExecChecks(p), mp = mc.every(function (c) { return c.code === 0; });
      checks.push(mp ? ok('module:手工执行', '已通过') : fail('module:手工执行', summarize(mc)));
    }
    if ((p.autoRuns || []).length) {
      var ac = autoExecChecks(p), ap = ac.every(function (c) { return c.code === 0; });
      checks.push(ap ? ok('module:自动化执行', '已通过') : fail('module:自动化执行', summarize(ac)));
    }
    if ((p.regressions || []).length) {
      var rc = regressionChecks(p), rp = rc.every(function (c) { return c.code === 0; });
      checks.push(rp ? ok('module:回归验证', '已通过') : fail('module:回归验证', summarize(rc)));
    }
    executionChecks(p).forEach(function (c) { checks.push(c); });
    var pass = checks.every(function (c) { return c.code === 0; });
    // 状态必须双向同步：曾经可发版，后来新增未关闭 P0/模块回退，都要即时撤销就绪标记
    if (p.releaseReady !== pass) { p.releaseReady = pass; S.save(); }
    return { pass: pass, checks: checks };
  }

  // ========== 评分卡 ==========

  function grade(score) {
    if (score >= 90) return 'A';
    if (score >= 75) return 'B';
    if (score >= 60) return 'C';
    return 'D';
  }
  function gradeRule(score) {
    if (score >= 90) return '可以进入自动化录制';
    if (score >= 75) return '不可以：完成全部改进项并重新评审，达到 A 后才可以';
    if (score >= 60) return '不可以：补充用例后重新评审';
    return '不可以：重新设计';
  }

  // 手工用例评分卡（对齐手册：需求覆盖45 + 用例质量30 + 流程覆盖15 + 方法覆盖10）
  function manualScore(p) {
    var reqs = p.requirements || [], cases = p.cases || [];
    var covered = reqs.filter(function (r) { return cases.some(function (c) { return c.req === r.code; }); }).length;
    var coverage = reqs.length ? Math.round(covered / reqs.length * 45) : 0;
    var pass = cases.filter(function (c) { return c.review === '通过' && isExecutable(c); }).length;
    var quality = cases.length ? Math.round(pass / cases.length * 30) : 0;
    var flows = S.FLOW_TYPES.filter(function (f) { return cases.some(function (c) { return c.flow === f; }); });
    var flow = flows.length * 5;
    var methods = Array.from(new Set(cases.map(function (c) { return c.method; }).filter(Boolean)));
    var methodScore = Math.min(6, Math.round(methods.length / S.TEST_METHODS.length * 6));
    // 场景覆盖 4 分：异常输入/边界值/越权三类，按需求覆盖率计
    var cov = sceneCoverage(p);
    var sceneRate = cov.total ? (cov.covered['异常输入'] + cov.covered['边界值'] + cov.covered['越权']) / (cov.total * 3) : 0;
    var sceneScore = Math.round(sceneRate * 4);
    var method = methodScore + sceneScore;
    var total = coverage + quality + flow + method;
    var sceneText = cov.total
      ? S.SCENE_TYPES.map(function (s) { return s + ' ' + cov.covered[s] + '/' + cov.total; }).join('、')
      : '无需求';
    return {
      total: total, grade: grade(total), rule: gradeRule(total),
      dims: [
        { name: '需求覆盖', score: coverage, max: 45, detail: covered + '/' + reqs.length + ' 条需求有用例' },
        { name: '用例质量', score: quality, max: 30, detail: '评审通过且步骤可复现 ' + pass + '/' + cases.length },
        { name: '三种流程覆盖', score: flow, max: 15, detail: flows.join('、') || '未覆盖' },
        { name: '方法与场景覆盖', score: method, max: 10, detail: '方法 ' + methods.length + '/' + S.TEST_METHODS.length + ' 种 · ' + sceneText }
      ]
    };
  }

  // 自动化评分卡：可自动化覆盖30 + 录制完成25 + 回放通过30 + 断言完整15
  function automationScore(p) {
    var cases = p.cases || [], autos = cases.filter(function (c) { return c.automatable; });
    var coverage = cases.length ? Math.round(autos.length / cases.length * 30) : 0;
    var rec = autos.filter(function (c) { return c.recorded; }).length;
    var record = autos.length ? Math.round(rec / autos.length * 25) : 0;
    // P1：回放通过口径改为 autoRuns[].result（唯一真相源），不再读 cases[].execution
    var realRuns = (p.autoRuns || []).filter(function (r) { return !r.demo; });
    var pass = realRuns.filter(function (r) { return r.result === '通过'; }).length;
    var replay = autos.length ? Math.min(30, Math.round(pass / autos.length * 30)) : 0;
    var asserted = realRuns.filter(function (r) { return r.assertion && r.assertion.trim(); }).length;
    var assertion = autos.length ? Math.min(15, Math.round(asserted / autos.length * 15)) : 0;
    var total = coverage + record + replay + assertion;
    return {
      total: total, grade: grade(total), rule: gradeRule(total),
      dims: [
        { name: '可自动化覆盖', score: coverage, max: 30, detail: autos.length + '/' + cases.length + ' 条标记可自动化' },
        { name: '录制完成', score: record, max: 25, detail: rec + '/' + autos.length + ' 条已录制' },
        { name: '回放通过', score: replay, max: 30, detail: pass + '/' + autos.length + ' 条回放通过（取自真实执行记录）' },
        { name: '断言完整', score: assertion, max: 15, detail: asserted + '/' + autos.length + ' 条有断言结果' }
      ]
    };
  }

  // 接口测试评分卡：接口覆盖40 + 执行通过30 + 异常场景20 + 参数校验10
  function apiScore(p) {
    var list = (p.artifacts && p.artifacts.apiList || '').split('\n').map(function (x) { return x.trim(); }).filter(Boolean);
    var cases = p.apiCases || [];
    var covered = list.filter(function (e) { return cases.some(function (c) { return c.endpoint && e.indexOf(c.endpoint) >= 0; }); }).length;
    var coverage = list.length ? Math.round(covered / list.length * 40) : 0;
    var pass = cases.filter(function (c) { return c.execution === '通过'; }).length;
    var execution = cases.length ? Math.round(pass / cases.length * 30) : 0;
    var abnormal = cases.filter(function (c) { return c.category === '异常'; }).length;
    var abScore = cases.length ? Math.min(20, Math.round(abnormal / cases.length * 40)) : 0;
    var checked = cases.filter(function (c) { return c.params && c.params.trim(); }).length;
    var param = cases.length ? Math.round(checked / cases.length * 10) : 0;
    var total = coverage + execution + abScore + param;
    return {
      total: total, grade: grade(total), rule: gradeRule(total),
      dims: [
        { name: '接口覆盖', score: coverage, max: 40, detail: covered + '/' + list.length + ' 个接口有用例' },
        { name: '执行通过', score: execution, max: 30, detail: pass + '/' + cases.length + ' 条通过' },
        { name: '异常场景', score: abScore, max: 20, detail: abnormal + '/' + cases.length + ' 条异常场景' },
        { name: '参数校验', score: param, max: 10, detail: checked + '/' + cases.length + ' 条填了参数' }
      ]
    };
  }

  // 日志分析评分卡：解析覆盖30 + 错误归类25 + 根因关联25 + 缺陷闭环20
  function logScore(p) {
    var logs = p.logs || [];
    var errs = logs.filter(function (l) { return l.level === 'ERROR' || l.level === 'FATAL'; });
    var parsed = logs.length ? Math.min(30, logs.length * 3) : 0;
    var cat = errs.filter(function (l) { return l.category && l.category !== '未分类'; }).length;
    var catScore = errs.length ? Math.round(cat / errs.length * 25) : 25;
    var rooted = errs.filter(function (l) { return l.rootCause && l.rootCause.trim(); }).length;
    var rootScore = errs.length ? Math.round(rooted / errs.length * 25) : 25;
    var linked = errs.filter(function (l) { return l.defect; }).length;
    var linkScore = errs.length ? Math.round(linked / errs.length * 20) : 20;
    var total = parsed + catScore + rootScore + linkScore;
    return {
      total: total, grade: grade(total), rule: gradeRule(total),
      dims: [
        { name: '解析覆盖', score: parsed, max: 30, detail: logs.length + ' 条日志已解析' },
        { name: '错误归类', score: catScore, max: 25, detail: cat + '/' + errs.length + ' 条 ERROR 已归类' },
        { name: '根因关联', score: rootScore, max: 25, detail: rooted + '/' + errs.length + ' 条有根因' },
        { name: '缺陷闭环', score: linkScore, max: 20, detail: linked + '/' + errs.length + ' 条关联缺陷' }
      ]
    };
  }

  // Bug定位评分卡：现象描述25 + 根因分析30 + 解决方案25 + 验证闭环20
  function diagnoseScore(p) {
    var ds = p.diagnoses || [];
    var sym = ds.filter(function (d) { return d.symptom && d.symptom.trim(); }).length;
    var symScore = ds.length ? Math.round(sym / ds.length * 25) : 0;
    var root = ds.filter(function (d) { return d.rootCause && d.rootCause.trim(); }).length;
    var rootScore = ds.length ? Math.round(root / ds.length * 30) : 0;
    var sol = ds.filter(function (d) { return d.solution && d.solution.trim(); }).length;
    var solScore = ds.length ? Math.round(sol / ds.length * 25) : 0;
    var verified = ds.filter(function (d) { return d.status === '已验证'; }).length;
    var verScore = ds.length ? Math.round(verified / ds.length * 20) : 0;
    var total = symScore + rootScore + solScore + verScore;
    return {
      total: total, grade: grade(total), rule: gradeRule(total),
      dims: [
        { name: '现象描述', score: symScore, max: 25, detail: sym + '/' + ds.length + ' 条有现象' },
        { name: '根因分析', score: rootScore, max: 30, detail: root + '/' + ds.length + ' 条有根因' },
        { name: '解决方案', score: solScore, max: 25, detail: sol + '/' + ds.length + ' 条有方案' },
        { name: '验证闭环', score: verScore, max: 20, detail: verified + '/' + ds.length + ' 条已验证' }
      ]
    };
  }

  // 手工执行评分卡：执行覆盖40 + 通过率30 + 缺陷关联20 + 记录完整10
  function manualExecScore(p) {
    var runs = p.manualRuns || [], cases = p.cases || [];
    var coverage = cases.length ? Math.min(40, Math.round(runs.length / cases.length * 40)) : 0;
    var pass = runs.filter(function (r) { return r.result === '通过'; }).length;
    var passScore = runs.length ? Math.round(pass / runs.length * 30) : 0;
    var bad = runs.filter(function (r) { return r.result === '失败' || r.result === '阻塞'; });
    var linked = bad.filter(function (r) { return r.defect; }).length;
    var linkScore = bad.length ? Math.round(linked / bad.length * 20) : 20;
    var recorded = runs.filter(function (r) { return r.result !== '未执行'; }).length;
    var recScore = runs.length ? Math.round(recorded / runs.length * 10) : 0;
    var total = coverage + passScore + linkScore + recScore;
    return {
      total: total, grade: grade(total), rule: gradeRule(total),
      dims: [
        { name: '执行覆盖', score: coverage, max: 40, detail: runs.length + '/' + cases.length + ' 条用例已派发' },
        { name: '通过率', score: passScore, max: 30, detail: pass + '/' + runs.length + ' 条通过' },
        { name: '缺陷关联', score: linkScore, max: 20, detail: linked + '/' + bad.length + ' 条异常关联缺陷' },
        { name: '记录完整', score: recScore, max: 10, detail: recorded + '/' + runs.length + ' 条已回填' }
      ]
    };
  }

  // 自动化执行评分卡：执行覆盖35 + 通过率30 + 断言结果20 + 失败关联15
  function autoExecScore(p) {
    var runs = p.autoRuns || [], autos = (p.cases || []).filter(function (c) { return c.automatable; });
    var coverage = autos.length ? Math.min(35, Math.round(runs.length / autos.length * 35)) : 0;
    var pass = runs.filter(function (r) { return r.result === '通过'; }).length;
    var passScore = runs.length ? Math.round(pass / runs.length * 30) : 0;
    var asserted = runs.filter(function (r) { return r.assertion; }).length;
    var assertScore = runs.length ? Math.round(asserted / runs.length * 20) : 0;
    var bad = runs.filter(function (r) { return r.result === '失败' || r.result === '阻塞'; });
    var linked = bad.filter(function (r) { return r.defect; }).length;
    var linkScore = bad.length ? Math.round(linked / bad.length * 15) : 15;
    var total = coverage + passScore + assertScore + linkScore;
    return {
      total: total, grade: grade(total), rule: gradeRule(total),
      dims: [
        { name: '执行覆盖', score: coverage, max: 35, detail: runs.length + '/' + autos.length + ' 条可自动化用例已派发' },
        { name: '通过率', score: passScore, max: 30, detail: pass + '/' + runs.length + ' 条回放通过' },
        { name: '断言结果', score: assertScore, max: 20, detail: asserted + '/' + runs.length + ' 条记录断言' },
        { name: '失败关联', score: linkScore, max: 15, detail: linked + '/' + bad.length + ' 条失败关联缺陷' }
      ]
    };
  }

  // 回归验证评分卡：缺陷覆盖35 + 回归通过30 + 完成率20 + 范围明确15
  function regressionScore(p) {
    var regs = p.regressions || [], closed = (p.defects || []).filter(function (d) { return d.status === '关闭'; });
    var covered = closed.filter(function (d) { return regs.some(function (r) { return r.defect === d.code; }); }).length;
    var coverage = closed.length ? Math.round(covered / closed.length * 35) : (regs.length ? 35 : 0);
    var pass = regs.filter(function (r) { return r.result === '通过'; }).length;
    var passScore = regs.length ? Math.round(pass / regs.length * 30) : 0;
    var done = regs.filter(function (r) { return r.result !== '未执行'; }).length;
    var doneScore = regs.length ? Math.round(done / regs.length * 20) : 0;
    var scoped = regs.filter(function (r) { return r.scope && r.scope.trim(); }).length;
    var scopeScore = regs.length ? Math.round(scoped / regs.length * 15) : 0;
    var total = coverage + passScore + doneScore + scopeScore;
    return {
      total: total, grade: grade(total), rule: gradeRule(total),
      dims: [
        { name: '缺陷覆盖', score: coverage, max: 35, detail: covered + '/' + closed.length + ' 条已关闭缺陷已回归' },
        { name: '回归通过', score: passScore, max: 30, detail: pass + '/' + regs.length + ' 条通过' },
        { name: '完成率', score: doneScore, max: 20, detail: done + '/' + regs.length + ' 条已执行' },
        { name: '范围明确', score: scopeScore, max: 15, detail: scoped + '/' + regs.length + ' 条标注范围' }
      ]
    };
  }

  function scoreFor(moduleId, p) {
    if (moduleId === 'manual') return manualScore(p);
    if (moduleId === 'manualexec') return manualExecScore(p);
    if (moduleId === 'automation') return automationScore(p);
    if (moduleId === 'autoexec') return autoExecScore(p);
    if (moduleId === 'api') return apiScore(p);
    if (moduleId === 'loganalysis') return logScore(p);
    if (moduleId === 'buglocate') return diagnoseScore(p);
    if (moduleId === 'regression') return regressionScore(p);
    return null;
  }

  function summarize(checks) {
    var failed = checks.filter(function (c) { return c.code !== 0; });
    if (!failed.length) return '全部通过';
    return failed.map(function (c) { return c.msg; }).join('；');
  }
  function summarizeDim(sc) {
    return sc.dims.map(function (d) { return d.name + ' ' + d.score + '/' + d.max; }).join(' · ');
  }

  global.Gates = {
    SEC_CATS: SEC_CATS, SEC_CASE_TEMPLATES: SEC_CASE_TEMPLATES,
    isExecutable: isExecutable, p0SlaBreach: p0SlaBreach, sceneCoverage: sceneCoverage,
    checksForModule: checksForModule, releaseGate: releaseGate,
    manualScore: manualScore, automationScore: automationScore, apiScore: apiScore,
    logScore: logScore, diagnoseScore: diagnoseScore,
    manualExecScore: manualExecScore, autoExecScore: autoExecScore, regressionScore: regressionScore,
    scoreFor: scoreFor, grade: grade, summarize: summarize, summarizeDim: summarizeDim
  };
})(window);
