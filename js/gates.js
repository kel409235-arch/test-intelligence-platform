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
    var cats = p.artifacts && p.artifacts.securityCats || [];
    var tt = S.TEST_TYPES.find(function (t) { return t.id === p.testType; }) || S.TEST_TYPES[0];
    var need = tt.secNeed;
    if (cats.length >= need) out.push(ok('check_security.py', '安全用例覆盖 ' + cats.length + '/' + SEC_CATS.length + ' 类（' + tt.name + '需 ' + need + ' 类）'));
    else out.push(fail('check_security.py', '安全用例覆盖 ' + cats.length + '/' + SEC_CATS.length + '（' + tt.name + '至少 ' + need + ' 类）'));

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
    var p0 = (p.defects || []).filter(function (d) { return d.severity === 'P0' && d.status !== '关闭'; });
    if (p0.length) return [fail('check_defects.py', '未关闭 P0 缺陷 ' + p0.length + ' 个')];
    return [ok('check_defects.py', '未关闭 P0 = 0')];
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

  // 执行追踪（发版用）
  function executionChecks(p) {
    var out = [], cases = p.cases || [];
    if (!cases.length) return [fail('check_execution.py', '没有用例')];
    var ex = cases.filter(function (c) { return c.execution !== '未执行'; });
    if (ex.length < cases.length) out.push(fail('check_execution.py', '执行率 ' + ex.length + '/' + cases.length + '（需100%）'));
    else out.push(ok('check_execution.py', '执行率 100%'));
    var pass = cases.filter(function (c) { return c.execution === '通过'; }).length;
    var rate = Math.round(pass / cases.length * 100);
    if (rate < 80) out.push(fail('check_execution.py', '通过率 ' + rate + '%（需≥80%）'));
    else out.push(ok('check_execution.py', '通过率 ' + rate + '%'));
    var bad = cases.filter(function (c) { return c.execution === '失败' || c.execution === '阻塞'; });
    var noDef = bad.filter(function (c) { return !c.defect; });
    if (noDef.length) out.push(fail('check_execution.py', noDef.length + ' 条异常用例未关联缺陷'));
    else if (bad.length) out.push(ok('check_execution.py', bad.length + ' 条异常用例均已关联缺陷'));
    return out;
  }

  function checksForModule(id, p) {
    switch (id) {
      case 'requirement': return reqChecks(p);
      case 'manual': return manualChecks(p);
      case 'automation': return automationChecks(p);
      case 'api': return apiChecks(p);
      case 'defect': return defectChecks(p);
      case 'loganalysis': return logChecks(p);
      case 'buglocate': return diagnoseChecks(p);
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
    var pass = cases.filter(function (c) { return c.review === '通过'; }).length;
    var quality = cases.length ? Math.round(pass / cases.length * 30) : 0;
    var flows = S.FLOW_TYPES.filter(function (f) { return cases.some(function (c) { return c.flow === f; }); });
    var flow = flows.length * 5;
    var methods = Array.from(new Set(cases.map(function (c) { return c.method; }).filter(Boolean)));
    var method = Math.min(10, Math.round(methods.length / S.TEST_METHODS.length * 10));
    var total = coverage + quality + flow + method;
    return {
      total: total, grade: grade(total), rule: gradeRule(total),
      dims: [
        { name: '需求覆盖', score: coverage, max: 45, detail: covered + '/' + reqs.length + ' 条需求有用例' },
        { name: '用例质量', score: quality, max: 30, detail: '评审通过 ' + pass + '/' + cases.length },
        { name: '三种流程覆盖', score: flow, max: 15, detail: flows.join('、') || '未覆盖' },
        { name: '方法覆盖', score: method, max: 10, detail: methods.length + '/' + S.TEST_METHODS.length + ' 种方法' }
      ]
    };
  }

  // 自动化评分卡：可自动化覆盖30 + 录制完成25 + 回放通过30 + 断言完整15
  function automationScore(p) {
    var cases = p.cases || [], autos = cases.filter(function (c) { return c.automatable; });
    var coverage = cases.length ? Math.round(autos.length / cases.length * 30) : 0;
    var rec = autos.filter(function (c) { return c.recorded; }).length;
    var record = autos.length ? Math.round(rec / autos.length * 25) : 0;
    var pass = autos.filter(function (c) { return c.execution === '通过'; }).length;
    var replay = autos.length ? Math.round(pass / autos.length * 30) : 0;
    var asserted = autos.filter(function (c) { return c.expected && c.expected.trim(); }).length;
    var assertion = autos.length ? Math.round(asserted / autos.length * 15) : 0;
    var total = coverage + record + replay + assertion;
    return {
      total: total, grade: grade(total), rule: gradeRule(total),
      dims: [
        { name: '可自动化覆盖', score: coverage, max: 30, detail: autos.length + '/' + cases.length + ' 条标记可自动化' },
        { name: '录制完成', score: record, max: 25, detail: rec + '/' + autos.length + ' 条已录制' },
        { name: '回放通过', score: replay, max: 30, detail: pass + '/' + autos.length + ' 条通过' },
        { name: '断言完整', score: assertion, max: 15, detail: asserted + '/' + autos.length + ' 条有预期结果' }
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

  function scoreFor(moduleId, p) {
    if (moduleId === 'manual') return manualScore(p);
    if (moduleId === 'automation') return automationScore(p);
    if (moduleId === 'api') return apiScore(p);
    if (moduleId === 'loganalysis') return logScore(p);
    if (moduleId === 'buglocate') return diagnoseScore(p);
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
    SEC_CATS: SEC_CATS,
    checksForModule: checksForModule, releaseGate: releaseGate,
    manualScore: manualScore, automationScore: automationScore, apiScore: apiScore,
    logScore: logScore, diagnoseScore: diagnoseScore,
    scoreFor: scoreFor, grade: grade, summarize: summarize, summarizeDim: summarizeDim
  };
})(window);
