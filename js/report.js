/*
 * report.js —— 测试报告输出引擎
 * 汇总各模块产物、评分与门禁，生成可预览 / 导出（Markdown / HTML）的测试报告。
 * 所有结论均取自 Gates 的实时计算，报告本身不自行宣称通过。
 */
(function (global) {
  'use strict';
  var S = global.Store, G = global.Gates;

  function p3(n) { return ('00' + n).slice(-3); }
  function rate(done, total) { return total ? Math.round(done / total * 100) : 0; }
  function n(arr) { return (arr || []).length; }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function filter(arr, fn) { return (arr || []).filter(fn); }

  // ---------- 统计汇总 ----------
  function stats(p) {
    var reqs = p.requirements || [], cases = p.cases || [], apiCases = p.apiCases || [];
    var defects = p.defects || [], logs = p.logs || [], diagnoses = p.diagnoses || [];
    var mRuns = p.manualRuns || [], aRuns = p.autoRuns || [], regs = p.regressions || [];
    var autos = filter(cases, function (c) { return c.automatable; });
    var reviewed = filter(cases, function (c) { return c.review === '通过'; });
    var recorded = filter(autos, function (c) { return c.recorded; });
    var p0 = filter(defects, function (d) { return d.severity === 'P0'; });
    var p0open = filter(p0, function (d) { return d.status !== '关闭'; });
    var openDef = filter(defects, function (d) { return d.status !== '关闭'; });
    var errLogs = filter(logs, function (l) { return l.level === 'ERROR' || l.level === 'FATAL'; });
    var uncat = filter(errLogs, function (l) { return !l.category || l.category === '未分类'; });
    var verified = filter(diagnoses, function (d) { return d.status === '已验证'; });
    // 真实执行记录排除演示数据（一键通过灌水），避免报告虚报通过率
    var realM = filter(mRuns, function (r) { return !r.demo; });
    var realA = filter(aRuns, function (r) { return !r.demo; });
    var realR = filter(regs, function (r) { return !r.demo; });
    var demoCount = n(mRuns) + n(aRuns) + n(regs) - n(realM) - n(realA) - n(realR);
    var mDone = filter(realM, function (r) { return r.result && r.result !== '未执行'; });
    var mPass = filter(realM, function (r) { return r.result === '通过'; });
    var aDone = filter(realA, function (r) { return r.result && r.result !== '未执行'; });
    var aPass = filter(realA, function (r) { return r.result === '通过'; });
    var apiDone = filter(apiCases, function (c) { return c.execution && c.execution !== '未执行'; });
    var apiPass = filter(apiCases, function (c) { return c.execution === '通过'; });
    var rDone = filter(realR, function (r) { return r.result && r.result !== '未执行'; });
    var rPass = filter(realR, function (r) { return r.result === '通过'; });
    var rFail = filter(realR, function (r) { return r.result === '失败'; });
    return {
      requirements: n(reqs), cases: n(cases), apiCases: n(apiCases),
      reviewed: n(reviewed), autos: n(autos), recorded: n(recorded),
      defects: n(defects), p0: n(p0), p0open: n(p0open), openDef: n(openDef),
      logs: n(logs), errLogs: n(errLogs), uncat: n(uncat),
      diagnoses: n(diagnoses), verified: n(verified),
      manualRuns: n(mRuns), autoRuns: n(aRuns), regressions: n(regs), demoCount: demoCount,
      mDone: n(mDone), mPass: n(mPass), mRate: rate(n(mPass), n(realM)), mExecRate: rate(n(mDone), n(realM)),
      aDone: n(aDone), aPass: n(aPass), aRate: rate(n(aPass), n(realA)), aExecRate: rate(n(aDone), n(realA)),
      apiDone: n(apiDone), apiPass: n(apiPass), apiRate: rate(n(apiPass), n(apiCases)),
      rDone: n(rDone), rPass: n(rPass), rRate: rate(n(rPass), n(realR)), rFail: n(rFail),
      reviewRate: rate(n(reviewed), n(cases)), recordRate: rate(n(recorded), n(autos))
    };
  }

  // ---------- 构建报告 ----------
  function build(p) {
    var g = G.releaseGate(p); // 实时重算发版结论
    var st = stats(p);
    var tt = S.TEST_TYPES.find(function (t) { return t.id === p.testType; }) || S.TEST_TYPES[0];
    var user = S.currentUser() || {};
    var sections = [];

    // 一、测试概述
    sections.push({ title: '一、测试概述', lines: [
      '项目：' + p.name + '（' + p.abbrev + '）',
      '测试类型：' + tt.name,
      '需求条目：' + st.requirements + ' 条',
      '手工用例：' + st.cases + ' 条（评审通过 ' + st.reviewed + ' 条，通过率 ' + st.reviewRate + '%）',
      '可自动化用例：' + st.autos + ' 条（已录制 ' + st.recorded + ' 条，录制率 ' + st.recordRate + '%）',
      '接口用例：' + st.apiCases + ' 条',
      '缺陷：' + st.defects + ' 个（P0 ' + st.p0 + ' 个，未关闭 P0 ' + st.p0open + ' 个，未关闭合计 ' + st.openDef + ' 个）',
      '日志：' + st.logs + ' 条（ERROR/FATAL ' + st.errLogs + ' 条），定位记录 ' + st.diagnoses + ' 条'
    ] });

    // 二、需求与用例质量
    var covered = filter(p.requirements || [], function (r) {
      return (p.cases || []).some(function (c) { return c.req === r.code; });
    }).length;
    var ms = G.manualScore(p);
    var cov = G.sceneCoverage ? G.sceneCoverage(p) : null;
    var qualityLines = [
      '需求覆盖：' + covered + '/' + st.requirements + ' 条（' + rate(covered, st.requirements) + '%）',
      '手工用例评审：' + st.reviewed + '/' + st.cases + ' 条通过（' + st.reviewRate + '%）'
    ];
    if (cov && cov.total) {
      qualityLines.push('设计场景覆盖（异常输入/边界值/越权，须可复现）：');
      S.SCENE_TYPES.forEach(function (s) {
        qualityLines.push('  · ' + s + '：' + cov.covered[s] + '/' + cov.total + ' 条需求（' + rate(cov.covered[s], cov.total) + '%）');
      });
    }
    qualityLines.push('手工用例评分卡：' + ms.total + '/100（' + ms.grade + '级）—— ' + G.summarizeDim(ms));
    qualityLines.push(ms.rule);
    sections.push({ title: '二、需求与用例质量', lines: qualityLines });

    // 三、测试执行结果
    var execLines = [];
    execLines.push('手工执行：任务 ' + st.manualRuns + ' 条，已执行 ' + st.mDone + ' 条（' + st.mExecRate + '%），通过 ' + st.mPass + ' 条（通过率 ' + st.mRate + '%）');
    execLines.push('自动化回放：任务 ' + st.autoRuns + ' 条，已执行 ' + st.aDone + ' 条（' + st.aExecRate + '%），通过 ' + st.aPass + ' 条（通过率 ' + st.aRate + '%）');
    execLines.push('接口测试：用例 ' + st.apiCases + ' 条，已执行 ' + st.apiDone + ' 条，通过 ' + st.apiPass + ' 条（通过率 ' + st.apiRate + '%）');
    execLines.push('回归验证：任务 ' + st.regressions + ' 条，已执行 ' + st.rDone + ' 条，通过 ' + st.rPass + ' 条（通过率 ' + st.rRate + '%），失败 ' + st.rFail + ' 条');
    sections.push({ title: '三、测试执行结果', lines: execLines });

    // 四、缺陷统计
    var sev = {}, sta = {};
    (p.defects || []).forEach(function (d) {
      sev[d.severity || '未分级'] = (sev[d.severity || '未分级'] || 0) + 1;
      sta[d.status || '未知'] = (sta[d.status || '未知'] || 0) + 1;
    });
    var defLines = [
      '按级别：' + (Object.keys(sev).map(function (k) { return k + ' ' + sev[k] + ' 个'; }).join('，') || '暂无缺陷'),
      '按状态：' + (Object.keys(sta).map(function (k) { return k + ' ' + sta[k] + ' 个'; }).join('，') || '暂无缺陷')
    ];
    var p0List = filter(p.defects || [], function (d) { return d.severity === 'P0' && d.status !== '关闭'; });
    if (p0List.length) {
      defLines.push('未关闭 P0 清单：');
      p0List.forEach(function (d) { defLines.push('  · ' + d.code + ' ' + d.title + '（' + d.status + '）'); });
    } else defLines.push('未关闭 P0：0 个');
    sections.push({ title: '四、缺陷统计', lines: defLines });

    // 五、日志与定位分析
    var lv = {};
    (p.logs || []).forEach(function (l) { lv[l.level || 'INFO'] = (lv[l.level || 'INFO'] || 0) + (l.count || 1); });
    sections.push({ title: '五、日志与定位分析', lines: [
      '日志级别分布：' + (Object.keys(lv).map(function (k) { return k + ' ' + lv[k]; }).join('，') || '暂无日志'),
      'ERROR/FATAL 归类：' + (st.errLogs - st.uncat) + '/' + st.errLogs + ' 条已归类，' + st.uncat + ' 条未归类',
      '定位记录：' + st.diagnoses + ' 条，已验证闭环 ' + st.verified + ' 条',
      st.diagnoses ? '闭环率：' + rate(st.verified, st.diagnoses) + '%' : '闭环率：无定位记录'
    ] });

    // 六、门禁与发版结论
    var gateLines = [];
    S.MODULES.forEach(function (m) {
      if (m.id === 'report') return;
      var cs = G.checksForModule(m.id, p);
      if (!cs.length) return;
      var pass = cs.every(function (c) { return c.code === 0; });
      gateLines.push((pass ? '✅ ' : '⛔ ') + m.name + '：' + (pass ? '通过' : G.summarize(cs)));
    });
    gateLines.push('发版门禁：' + (g.pass ? '✅ 可发版' : '⛔ 不可发版'));
    sections.push({ title: '六、门禁与发版结论', lines: gateLines });

    // 七、评分卡汇总
    var scoreMap = {
      manual: '手工用例', manualexec: '手工执行', automation: '自动化用例', autoexec: '自动化执行',
      api: '接口测试', loganalysis: '日志分析', buglocate: 'Bug定位', regression: '回归验证'
    };
    var scoreLines = [];
    Object.keys(scoreMap).forEach(function (id) {
      var sc = G.scoreFor(id, p);
      if (sc) scoreLines.push(scoreMap[id] + '：' + sc.total + '/100（' + sc.grade + '级）—— ' + G.summarizeDim(sc));
    });
    if (!scoreLines.length) scoreLines.push('暂无评分卡数据');
    sections.push({ title: '七、评分卡汇总', lines: scoreLines });

    // 八、风险与改进建议
    var risks = [];
    if (st.p0open) risks.push('存在 ' + st.p0open + ' 个未关闭 P0 缺陷，必须修复并关闭后才能发版');
    if (cov && cov.total) {
      S.SCENE_TYPES.forEach(function (s) {
        if (cov.covered[s] < cov.total) risks.push('设计场景「' + s + '」仅覆盖 ' + cov.covered[s] + '/' + cov.total + ' 条需求，请补场景用例并评审');
      });
    }
    if (st.cases && st.reviewRate < 100) risks.push('手工用例评审通过率 ' + st.reviewRate + '%，建议补齐评审');
    if (st.autos && st.recordRate < 100) risks.push('可自动化用例录制率 ' + st.recordRate + '%');
    if (st.manualRuns && st.mRate < 80) risks.push('手工执行通过率 ' + st.mRate + '%（低于 80% 门槛）');
    if (st.autoRuns && st.aRate < 80) risks.push('自动化回放通过率 ' + st.aRate + '%（低于 80% 门槛）');
    if (st.apiCases && st.apiRate < 80) risks.push('接口用例通过率 ' + st.apiRate + '%（低于 80% 门槛）');
    if (st.rFail) risks.push(st.rFail + ' 条回归失败，需重开缺陷并复测');
    if (st.uncat) risks.push(st.uncat + ' 条 ERROR 日志未归类，需补充根因与缺陷关联');
    if (st.diagnoses && st.verified < st.diagnoses) risks.push((st.diagnoses - st.verified) + ' 条定位记录未验证闭环');
    if (!risks.length) risks.push('暂无明显风险，各模块门禁达标');
    sections.push({ title: '八、风险与改进建议', lines: risks });

    return {
      id: S.uid('rpt'),
      code: 'RPT_' + p.abbrev + '_' + p3(n(p.reports) + 1),
      title: p.name + ' 测试报告',
      generatedAt: S.now(),
      generatedBy: user.displayName || '系统',
      typeName: tt.name,
      version: 'v' + (n(p.reports) + 1),
      stats: st,
      releaseReady: g.pass,
      sections: sections
    };
  }

  // ---------- Markdown ----------
  function toMarkdown(r) {
    var out = [];
    out.push('# ' + r.title);
    out.push('');
    out.push('> 报告编号：' + r.code);
    out.push('> 测试类型：' + r.typeName);
    out.push('> 生成时间：' + r.generatedAt);
    out.push('> 生成人：' + r.generatedBy);
    out.push('> 报告版本：' + r.version);
    out.push('');
    r.sections.forEach(function (s) {
      out.push('## ' + s.title);
      out.push('');
      s.lines.forEach(function (l) { out.push(l); });
      out.push('');
    });
    out.push('---');
    out.push('*本报告由测试智能平台自动生成，所有数据来自当前项目产物与门禁实时计算。*');
    return out.join('\n');
  }

  // ---------- HTML 片段渲染 ----------
  function linesHtml(lines) {
    var out = [], inList = false;
    lines.forEach(function (raw) {
      var line = String(raw);
      if (/^\s+[·•]/.test(line) || /^-\s/.test(line)) {
        if (!inList) { out.push('<ul>'); inList = true; }
        out.push('<li>' + esc(line.replace(/^\s*[·•-]\s*/, '')) + '</li>');
      } else {
        if (inList) { out.push('</ul>'); inList = false; }
        out.push('<p>' + esc(line) + '</p>');
      }
    });
    if (inList) out.push('</ul>');
    return out.join('');
  }

  function sectionHtml(sections) {
    return sections.map(function (s) {
      return '<section class="rpt-sec"><h2>' + esc(s.title) + '</h2>' + linesHtml(s.lines) + '</section>';
    }).join('');
  }

  var REPORT_CSS = [
    '*{box-sizing:border-box}',
    'body{margin:0;background:#f6f8fc;color:#0f172a;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC","Microsoft YaHei",sans-serif;font-size:14px;line-height:1.75}',
    '.rpt{max-width:860px;margin:32px auto;background:#fff;border:1px solid #e8ecf3;border-radius:16px;padding:44px 52px;box-shadow:0 10px 30px rgba(15,23,42,.06)}',
    '.rpt-banner{background:linear-gradient(120deg,#312e81,#4f46e5 60%,#7c3aed);color:#fff;border-radius:14px;padding:26px 30px;margin-bottom:26px}',
    '.rpt-banner .kicker{font-size:10px;letter-spacing:2px;color:#c7d2fe;font-weight:700}',
    '.rpt-banner h1{margin:6px 0 4px;font-size:26px}',
    '.rpt-banner .sub{font-size:12px;color:#e0e7ff}',
    '.rpt-meta{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:26px;padding:12px 16px;background:#f8fafc;border:1px solid #e8ecf3;border-radius:10px}',
    '.rpt-meta span{font-size:12px;color:#334155;background:#fff;border:1px solid #e8ecf3;border-radius:8px;padding:4px 10px}',
    '.rpt-sec{margin-bottom:22px;padding-bottom:18px;border-bottom:1px dashed #e8ecf3}',
    '.rpt-sec:last-of-type{border-bottom:0}',
    '.rpt-sec h2{font-size:16px;margin:0 0 10px;padding-left:11px;border-left:4px solid #4f46e5;color:#1e1b4b}',
    '.rpt-sec p{margin:5px 0;font-size:13px;color:#334155}',
    '.rpt-sec ul{margin:6px 0;padding-left:22px}',
    '.rpt-sec li{font-size:13px;color:#334155;margin:3px 0}',
    '.rpt-verdict{display:inline-block;padding:7px 14px;border-radius:9px;font-weight:700;font-size:13px;margin-bottom:18px}',
    '.rpt-verdict.ok{background:#ecfdf5;color:#059669}',
    '.rpt-verdict.bad{background:#fff1f2;color:#e11d48}',
    '.rpt-foot{margin-top:28px;padding-top:14px;border-top:1px solid #e8ecf3;font-size:11px;color:#64748b;text-align:center}',
    '@media print{body{background:#fff}.rpt{margin:0;max-width:none;border:0;box-shadow:none;padding:0}.rpt-banner{-webkit-print-color-adjust:exact;print-color-adjust:exact}}'
  ].join('');

  function toHtml(r) {
    var verdict = '<div class="rpt-verdict ' + (r.releaseReady ? 'ok' : 'bad') + '">' +
      (r.releaseReady ? '✅ 发版结论：可发版' : '⛔ 发版结论：不可发版') + '</div>';
    return '<!DOCTYPE html><html lang="zh-CN"><head><meta charset="UTF-8">' +
      '<meta name="viewport" content="width=device-width, initial-scale=1.0">' +
      '<title>' + esc(r.title) + '</title><style>' + REPORT_CSS + '</style></head><body>' +
      '<div class="rpt">' +
      '<div class="rpt-banner"><div class="kicker">TEST REPORT · 测试智能平台</div>' +
      '<h1>' + esc(r.title) + '</h1><div class="sub">' + esc(r.typeName) + ' · ' + esc(r.code) + '</div></div>' +
      '<div class="rpt-meta"><span>报告编号：' + esc(r.code) + '</span><span>生成时间：' + esc(r.generatedAt) + '</span>' +
      '<span>生成人：' + esc(r.generatedBy) + '</span><span>版本：' + esc(r.version) + '</span></div>' +
      verdict + sectionHtml(r.sections) +
      '<div class="rpt-foot">本报告由测试智能平台自动生成 · 所有数据来自当前项目产物与门禁实时计算</div>' +
      '</div></body></html>';
  }

  // 弹窗预览用片段（轻量，复用报告样式类）
  function toPreviewHtml(r) {
    var verdict = '<div class="rpt-verdict ' + (r.releaseReady ? 'ok' : 'bad') + '" style="display:block;text-align:center">' +
      (r.releaseReady ? '✅ 发版结论：可发版' : '⛔ 发版结论：不可发版') + '</div>';
    return '<div class="report-preview">' +
      '<div class="rpt-sec" style="border-bottom:1px dashed var(--line);margin-bottom:14px;padding-bottom:12px">' +
      '<div style="font-size:10px;letter-spacing:2px;color:var(--muted);font-weight:700">TEST REPORT · 测试智能平台</div>' +
      '<h2 style="font-size:18px;margin:4px 0 6px">' + esc(r.title) + '</h2>' +
      '<div style="font-size:11px;color:var(--muted)">' + esc(r.typeName) + ' · ' + esc(r.code) + ' · ' + esc(r.generatedAt) + ' · ' + esc(r.generatedBy) + ' · ' + esc(r.version) + '</div></div>' +
      verdict + sectionHtml(r.sections) + '</div>';
  }

  // ---------- 下载 ----------
  function download(filename, text, mime) {
    var blob = new Blob([text], { type: mime || 'text/plain;charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
  }
  function safeName(s) { return String(s || '测试报告').replace(/[\\/:*?"<>|\s]+/g, '_'); }
  function exportMarkdown(r, p) { download(safeName(r.title) + '_' + r.code + '.md', toMarkdown(r), 'text/markdown;charset=utf-8'); }
  function exportHtml(r, p) { download(safeName(r.title) + '_' + r.code + '.html', toHtml(r), 'text/html;charset=utf-8'); }

  global.Report = {
    stats: stats, build: build,
    toMarkdown: toMarkdown, toHtml: toHtml, toPreviewHtml: toPreviewHtml,
    exportMarkdown: exportMarkdown, exportHtml: exportHtml, download: download
  };
})(window);
