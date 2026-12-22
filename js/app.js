/*
 * app.js —— 测试智能平台 · 界面装配 v4
 * 登录 → 导航首页（模块总览）→ 模块工作区。
 */
(function (global) {
  'use strict';
  var S = global.Store, G = global.Gates, A = global.Agent, R = global.Report;
  var $ = function (id) { return document.getElementById(id); };

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function toast(msg) { var t = $('toast'); t.textContent = msg; t.classList.remove('hidden'); clearTimeout(t._timer); t._timer = setTimeout(function () { t.classList.add('hidden'); }, 2600); }
  function statusText(s) { return { passed: '通过', blocked: '未过', active: '进行中', pending: '待办' }[s] || s; }

  function loadScript(url) {
    return new Promise(function (resolve, reject) {
      var s = document.createElement('script'); s.src = url;
      var timer = setTimeout(function () { reject(new Error('加载超时')); }, 20000);
      s.onload = function () { clearTimeout(timer); resolve(); };
      s.onerror = function () { clearTimeout(timer); reject(new Error('加载失败（可能离线）')); };
      document.head.appendChild(s);
    });
  }

  // ================= 登录 / 注册 =================
  function initAuth() {
    S.ROLES.forEach(function (r) { var o = document.createElement('option'); o.value = r.id; o.textContent = r.name; $('regRole').appendChild(o); });
    if (S.currentUser()) { enterApp(); return; }
    $('login').classList.remove('hidden');
    $('goRegister').onclick = function () { $('loginForm').classList.add('hidden'); $('registerForm').classList.remove('hidden'); clearErr(); };
    $('goLogin').onclick = function () { $('registerForm').classList.add('hidden'); $('loginForm').classList.remove('hidden'); clearErr(); };
    $('lcDemo') && ($('lcDemo').onclick = fillDemo);
    var demo = document.querySelector('.lc-demo'); if (demo) demo.onclick = fillDemo;
    $('btnLogin').onclick = function () {
      clearErr();
      var r = S.login($('loginUser').value, $('loginPass').value);
      if (!r.ok) { showErr('loginErr', r.msg); return; }
      $('login').classList.add('hidden'); enterApp(); toast('欢迎回来，' + r.account.displayName);
    };
    $('btnRegister').onclick = function () {
      clearErr();
      var u = $('regUser').value, n = $('regName').value, pw = $('regPass').value, pw2 = $('regPass2').value;
      if (pw !== pw2) { showErr('regErr', '两次密码不一致'); return; }
      var r = S.register(u, pw, n, $('regRole').value);
      if (!r.ok) { showErr('regErr', r.msg); return; }
      var li = S.login(u, pw);
      $('login').classList.add('hidden'); enterApp(); toast('注册成功，欢迎 ' + li.account.displayName);
    };
    [$('loginUser'), $('loginPass')].forEach(function (el) { el.onkeydown = function (e) { if (e.key === 'Enter') $('btnLogin').click(); }; });
  }
  function fillDemo() { $('loginUser').value = 'admin'; $('loginPass').value = 'admin123'; }
  function showErr(id, msg) { var e = $(id); e.textContent = msg; e.classList.remove('hidden'); }
  function clearErr() { $('loginErr').classList.add('hidden'); $('regErr').classList.add('hidden'); }
  function doLogout() {
    S.logout(); $('app').classList.add('hidden'); $('login').classList.remove('hidden');
    $('loginForm').classList.remove('hidden'); $('registerForm').classList.add('hidden');
    $('loginUser').value = ''; $('loginPass').value = ''; clearErr();
  }

  function enterApp() { $('app').classList.remove('hidden'); refreshAll(); }

  // ================= 顶栏 + 用户 =================
  function refreshTopbar() {
    var ps = $('projectSelect'); ps.innerHTML = '';
    if (!S.state.projects.length) { var o0 = document.createElement('option'); o0.value = ''; o0.textContent = '暂无项目'; ps.appendChild(o0); }
    S.state.projects.forEach(function (p) { var o = document.createElement('option'); o.value = p.id; o.textContent = p.name + (p.releaseReady ? ' ✓' : ''); ps.appendChild(o); });
    ps.value = S.state.currentProjectId || '';
    var acc = S.currentUser();
    if (acc) {
      $('userName').textContent = acc.displayName;
      $('userRole').textContent = S.roleOf(acc).name;
      $('userAvatar').textContent = acc.displayName.slice(0, 1);
    }
    var p = S.currentProject(), tt = S.TEST_TYPES.find(function (t) { return t.id === (p && p.testType); });
    $('testTypeBadge').textContent = tt ? (tt.icon + ' ' + tt.name) : '未选类型';
    $('testTypeBadge').title = p ? '点击顶栏「新项目」或在工作台新建项目时选择测试类型' : '新建项目时选择';
  }

  // ================= 导航首页 =================
  function refreshDashboard() {
    var acc = S.currentUser(), p = S.currentProject();
    $('heroTitle').textContent = '你好，' + (acc ? acc.displayName : '用户') + ' 👋';
    $('heroSub').textContent = p
      ? '当前项目「' + p.name + '」· ' + S.MODULES.length + ' 个模块持续汇总产物与门禁状态，选择一个开始工作。'
      : '还没有项目。点「新建项目」创建第一个项目，选择测试类型后即可开始。';
    $('heroContinue').classList.toggle('hidden', !p);
    $('heroContinue').onclick = function () { if (p) { S.selectModule(S.state.currentModuleId || 'requirement'); refreshAll(); } };
    $('projectLabel').textContent = p ? (p.name + ' · ' + (S.TEST_TYPES.find(function (t) { return t.id === p.testType; }) || { name: '' }).name) : '暂无项目';

    // 完成度
    var passed = p ? S.MODULES.filter(function (m) { return p.modules[m.id] && p.modules[m.id].status === 'passed'; }).length : 0;
    $('heroPercent').textContent = Math.round(passed / S.MODULES.length * 100);

    // 统计卡
    var stats = [
      { icon: '📥', color: '#eef2ff', n: p ? p.sources.length : 0, l: '需求来源' },
      { icon: '📋', color: '#f5f3ff', n: p ? p.requirements.length : 0, l: '需求条目' },
      { icon: '📝', color: '#e0f2fe', n: p ? p.cases.length : 0, l: '手工用例' },
      { icon: '🔌', color: '#ccfbf1', n: p ? p.apiCases.length : 0, l: '接口用例' },
      { icon: '🐞', color: '#ffe4e6', n: p ? p.defects.length : 0, l: '缺陷' },
      { icon: '📊', color: '#e0f2fe', n: p ? p.logs.length : 0, l: '日志条目' },
      { icon: '🎯', color: '#ffe4e6', n: p ? p.diagnoses.length : 0, l: '定位记录' },
      { icon: '✅', color: '#dcfce7', n: p ? (p.manualRuns || []).length : 0, l: '手工执行' },
      { icon: '⚡', color: '#fef3c7', n: p ? (p.autoRuns || []).length : 0, l: '自动化执行' },
      { icon: '🔁', color: '#e0e7ff', n: p ? (p.regressions || []).length : 0, l: '回归验证' },
      { icon: '📑', color: '#f3e8ff', n: p ? (p.reports || []).length : 0, l: '测试报告' }
    ];
    $('dashStats').innerHTML = stats.map(function (s) {
      return '<div class="stat-card"><div class="stat-ico" style="background:' + s.color + '">' + s.icon + '</div><div><div class="stat-num">' + s.n + '</div><div class="stat-lbl">' + s.l + '</div></div></div>';
    }).join('');

    // 模块卡片
    var grid = $('moduleGrid'); grid.innerHTML = '';
    S.MODULES.forEach(function (m) {
      var st = p && p.modules[m.id] || { status: 'pending' }, sc = p ? G.scoreFor(m.id, p) : null;
      var d = document.createElement('div');
      d.className = 'mcard';
      d.style.setProperty('--mc', m.color);
      d.style.setProperty('--mcb', m.color + '18');
      d.innerHTML =
        '<div class="mcard-top"><div class="mcard-icon">' + m.icon + '</div><span class="badge ' + st.status + '">' + statusText(st.status) + '</span></div>' +
        '<h3>' + m.name + '</h3><p>' + m.desc + '</p>' +
        '<div class="mcard-foot"><span class="mcard-score">' + (sc ? '评分 <b>' + sc.total + '</b> (' + sc.grade + ')' : '门禁模块 · 无评分卡') + '</span>' +
        '<span class="mcard-go">进入 →</span></div>';
      d.onclick = function () { S.selectModule(m.id); refreshAll(); };
      grid.appendChild(d);
    });

    // 最近动态
    var box = $('recentOps'); box.innerHTML = '';
    if (!p || !p.ops.length) { box.innerHTML = '<div class="empty" style="padding:14px">暂无动态，进入任一模块点按钮执行后会出现在这里。</div>'; }
    else p.ops.slice(0, 6).forEach(function (op) {
      box.innerHTML += '<div class="ro-item"><span class="ro-dot ' + (op.ok ? '' : 'err') + '"></span>' +
        '<span class="ro-label">' + esc(op.action) + '</span><span class="ro-mod">' + esc(S.moduleDef(op.module).name) + '</span>' +
        '<span class="ro-time">' + esc(op.time) + '</span></div>';
    });
  }

  // ================= 模块导航 =================
  function refreshModules() {
    var p = S.currentProject(), box = $('moduleList'); box.innerHTML = '';
    $('navHome').classList.toggle('active', S.state.view === 'dashboard');
    // 模块始终可见：即便还没建项目，也把全部功能模块列出来（灰显 + 点击提示）
    S.MODULES.forEach(function (m) {
      var st = p && p.modules[m.id] ? p.modules[m.id] : { status: 'pending' };
      var sc = p ? G.scoreFor(m.id, p) : null;
      var d = document.createElement('div');
      d.className = 'module' + (p && S.state.view === 'module' && m.id === S.state.currentModuleId ? ' active' : '') + (p ? '' : ' disabled');
      d.innerHTML = '<div class="module-icon" style="background:' + m.color + '18">' + m.icon + '</div>' +
        '<div class="module-info"><div class="module-name">' + m.name +
        '<span class="module-status ' + st.status + '">' + statusText(st.status) + '</span></div>' +
        (sc ? '<div class="module-score">评分 ' + sc.total + ' (' + sc.grade + ')</div>' : '') + '</div>';
      d.onclick = function () {
        if (!p) { toast('请先新建一个项目，再进入功能模块'); return; }
        S.selectModule(m.id); refreshAll();
      };
      box.appendChild(d);
    });
    var badge = $('releaseBadge');
    badge.textContent = p ? (p.releaseReady ? '可发版' : '未就绪') : '未建项目';
    badge.className = 'badge' + (p && p.releaseReady ? ' ready' : '');
    $('statSrc').textContent = p ? p.sources.length : 0;
    $('statReq').textContent = p ? p.requirements.length : 0;
    $('statCase').textContent = p ? p.cases.length : 0;
  }

  function refreshModuleHead() {
    var p = S.currentProject(); if (!p) return;
    var m = S.currentModule(), st = p.modules[m.id];
    $('modIcon').textContent = m.icon;
    $('modIcon').style.background = m.color + '18';
    $('modTitle').textContent = m.name;
    $('modDesc').textContent = m.desc;
    $('modStatus').textContent = statusText(st.status);
    $('modStatus').className = 'badge ' + st.status;
    $('crumbModule').textContent = m.name;
  }

  // ================= 需求来源 =================
  var activeSourceTab = 'text';
  function refreshSourceTabs() {
    var box = $('sourceTabs'); box.innerHTML = '';
    S.SOURCE_TYPES.forEach(function (t) {
      var b = document.createElement('button');
      b.className = 'src-tab' + (t.id === activeSourceTab ? ' on' : '');
      b.title = t.tip;
      b.innerHTML = '<span class="ti">' + t.icon + '</span>' + t.name;
      b.onclick = function () { activeSourceTab = t.id; refreshSourceTabs(); refreshSourceForm(); };
      box.appendChild(b);
    });
  }

  function refreshSourceForm() {
    var box = $('sourceForm'), t = activeSourceTab;
    if (t === 'text') {
      box.innerHTML = '<div class="form-row"><input id="srcTextName" placeholder="来源名称，如：商品管理需求文档" style="flex:0 0 220px">' +
        '<textarea id="srcTextContent" placeholder="把需求正文粘贴到这里…"></textarea></div>' +
        '<div class="form-row" style="margin-top:8px"><button class="btn-mini" id="btnAddText" style="flex:0 0 auto;background:var(--brand);color:#fff;border-color:var(--brand)">＋ 添加为需求源</button></div>' +
        '<p class="form-note">最可靠的方式。粘贴后到【需求分析】点「解析需求源」即可。</p>';
      $('btnAddText').onclick = function () {
        var name = $('srcTextName').value.trim() || '粘贴文本', content = $('srcTextContent').value.trim();
        if (!content) { toast('请先粘贴需求正文'); return; }
        S.addSource({ name: name, type: 'text', content: content });
        $('srcTextName').value = ''; $('srcTextContent').value = '';
        toast('已添加需求源'); refreshAll();
      };
    } else if (t === 'file' || t === 'image') {
      var isImg = t === 'image';
      box.innerHTML = '<div class="form-row"><input id="srcFileName" placeholder="来源名称（可留空用文件名）" style="flex:0 0 220px">' +
        '<button class="btn-mini" id="btnPickFile" style="flex:0 0 auto">' + (isImg ? '🖼️ 选择图片' : '📎 选择文档') + '</button></div>' +
        '<p class="form-note">' + (isImg
          ? '支持 png/jpg/gif/webp。图片会先保存预览；可点来源卡片上的「识别文字」尝试 OCR（需联网），也可点「录入文字」手动补充。'
          : 'txt / md / csv / json 直接读取正文；docx / pdf 会尝试在线解析（需联网），失败时请转存为 txt 或用「粘贴文本」。') + '</p>';
      $('btnPickFile').onclick = function () {
        $('docInput').accept = isImg ? 'image/*' : '.txt,.md,.csv,.json,.docx,.pdf';
        $('docInput').dataset.mode = isImg ? 'image' : 'file';
        $('docInput').dataset.name = $('srcFileName').value.trim();
        $('docInput').click();
      };
    } else if (t === 'link') {
      box.innerHTML = '<div class="form-row"><input id="srcLinkUrl" placeholder="https://…" style="flex:1 1 300px">' +
        '<input id="srcLinkName" placeholder="来源名称（可留空）" style="flex:0 0 180px"></div>' +
        '<div class="form-row" style="margin-top:8px"><textarea id="srcLinkContent" placeholder="网页正文（可选）：浏览器通常无法直接抓取网页，粘贴正文后即可完整解析"></textarea></div>' +
        '<div class="form-row" style="margin-top:8px"><button class="btn-mini" id="btnAddLink" style="flex:0 0 auto;background:var(--brand);color:#fff;border-color:var(--brand)">＋ 添加链接来源</button>' +
        '<button class="btn-mini" id="btnTryFetch" style="flex:0 0 auto">尝试抓取正文</button></div>' +
        '<p class="form-note">链接会保存供追溯；浏览器跨域限制通常无法直接抓取正文，可点「尝试抓取正文」（失败就手动粘贴）。</p>';
      $('btnTryFetch').onclick = function () {
        var url = $('srcLinkUrl').value.trim();
        if (!/^https?:\/\//i.test(url)) { toast('请填写完整 http(s) 链接'); return; }
        toast('正在尝试抓取…');
        fetch(url).then(function (r) { return r.text(); }).then(function (html) {
          var text = html.replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ')
            .replace(/<[^>]+>/g, '\n').replace(/&nbsp;/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
          $('srcLinkContent').value = text.slice(0, 200000);
          toast('抓取成功，已填入正文（请检查）');
        }).catch(function () { toast('抓取失败（跨域限制），请手动粘贴正文'); });
      };
      $('btnAddLink').onclick = function () {
        var url = $('srcLinkUrl').value.trim();
        if (!/^https?:\/\//i.test(url)) { toast('请填写完整 http(s) 链接'); return; }
        S.addSource({ name: $('srcLinkName').value.trim() || url, type: 'link', url: url, content: $('srcLinkContent').value.trim() });
        $('srcLinkUrl').value = ''; $('srcLinkName').value = ''; $('srcLinkContent').value = '';
        toast('已添加链接来源'); refreshAll();
      };
    }
  }

  function refreshSources() {
    var p = S.currentProject(); if (!p) return;
    $('srcCount').textContent = p.sources.length;
    var box = $('sourceList'); box.innerHTML = '';
    if (!p.sources.length) { box.innerHTML = '<div class="empty" style="padding:14px">还没有需求源。用上方任一方式导入，或从项目包导入。</div>'; return; }
    p.sources.forEach(function (s) {
      var cur = s.id === p.currentSourceId;
      var d = document.createElement('div');
      d.className = 'source-card' + (cur ? ' cur' : '');
      var preview = s.content ? esc(s.content.slice(0, 90)) : (s.type === 'image' ? '（图片已上传，尚未录入文字）' : '（未获取到正文）');
      d.innerHTML = '<input type="radio" class="src-radio" name="src" ' + (cur ? 'checked' : '') + ' title="设为当前解析来源">' +
        (s.type === 'image' && s.dataUrl ? '<img class="src-thumb" src="' + s.dataUrl + '" alt="预览">' : '') +
        '<div class="src-main"><div class="src-name">' + esc(s.name) +
        '<span class="src-type ' + s.type + '">' + (S.SOURCE_TYPES.find(function (t) { return t.id === s.type; }) || { name: s.type }).name + '</span>' +
        (cur ? '<span class="pill active">当前</span>' : '') + '</div>' +
        '<div class="src-preview' + (s.content ? '' : ' empty') + '">' + preview + '</div>' +
        (s.url ? '<div class="src-preview">' + esc(s.url) + '</div>' : '') + '</div>' +
        '<div class="src-ops">' + (s.type === 'image' ? '<button class="mini-btn" data-ocr="' + s.id + '">识别文字</button>' : '') +
        '<button class="mini-btn" data-editsrc="' + s.id + '">录入文字</button>' +
        '<button class="mini-btn danger" data-delsrc="' + s.id + '">删</button></div>';
      box.appendChild(d);
    });
    box.querySelectorAll('.src-radio').forEach(function (r, i) { r.onchange = function () { S.selectSource(p.sources[i].id); refreshAll(); }; });
    box.querySelectorAll('[data-delsrc]').forEach(function (b) { b.onclick = function () { S.removeSource(b.dataset.delsrc); toast('已删除来源'); refreshAll(); }; });
    box.querySelectorAll('[data-editsrc]').forEach(function (b) {
      b.onclick = function () {
        var s = p.sources.find(function (x) { return x.id === b.dataset.editsrc; });
        modal('录入 / 编辑正文 · ' + s.name, [{ k: 'content', l: '需求正文（可直接粘贴 OCR 结果）', v: s.content, ta: true }], function (d) { s.content = d.content; S.save(); toast('正文已保存'); refreshAll(); });
      };
    });
    box.querySelectorAll('[data-ocr]').forEach(function (b) { b.onclick = function () { ocrImage(b.dataset.ocr); }; });
  }

  function ocrImage(id) {
    var p = S.currentProject(), s = p.sources.find(function (x) { return x.id === id; });
    if (!s || !s.dataUrl) { toast('该图片没有可用的预览数据'); return; }
    toast('正在加载 OCR 引擎（首次需下载语言包，请稍候）…');
    loadScript('https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js').then(function () {
      if (!global.Tesseract || !global.Tesseract.createWorker) throw new Error('OCR 引擎不可用');
      return global.Tesseract.createWorker('chi_sim+eng');
    }).then(function (worker) {
      return worker.recognize(s.dataUrl).then(function (r) { return worker.terminate().then(function () { return r; }); });
    }).then(function (r) {
      s.content = (r.data && r.data.text || '').trim();
      S.save(); toast(s.content ? '识别完成，请检查文字' : '未识别到文字，请手动录入'); refreshAll();
    }).catch(function (e) { toast('OCR 失败：' + e.message + '，请点「录入文字」手动补充'); });
  }

  function handleDocFiles(files, mode, nameOverride) {
    var p = S.currentProject(); if (!p) return;
    Array.prototype.forEach.call(files, function (f) {
      var name = nameOverride || f.name.replace(/\.[^.]+$/, '');
      if (mode === 'image') {
        var rd = new FileReader();
        rd.onload = function () { S.addSource({ name: name, type: 'image', fileName: f.name, fileSize: f.size, dataUrl: rd.result, content: '' }); toast('图片已导入，可点「识别文字」或「录入文字」'); refreshAll(); };
        rd.readAsDataURL(f); return;
      }
      var ext = (f.name.split('.').pop() || '').toLowerCase();
      if (['txt', 'md', 'csv', 'json'].indexOf(ext) >= 0) {
        var rd2 = new FileReader();
        rd2.onload = function () { S.addSource({ name: name, type: 'file', fileName: f.name, fileSize: f.size, content: String(rd2.result || '').slice(0, 500000) }); toast('文档已导入并读取正文'); refreshAll(); };
        rd2.readAsText(f); return;
      }
      if (ext === 'docx') {
        toast('正在解析 docx（需联网加载解析库）…');
        loadScript('https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js').then(function () {
          if (!global.JSZip) throw new Error('解析库不可用'); return global.JSZip.loadAsync(f);
        }).then(function (zip) { var file = zip.file('word/document.xml'); if (!file) throw new Error('不是有效的 docx'); return file.async('string'); })
          .then(function (xml) {
            var text = xml.replace(/<\/w:p>/g, '\n').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').trim();
            S.addSource({ name: name, type: 'file', fileName: f.name, fileSize: f.size, content: text.slice(0, 500000) }); toast('docx 已解析'); refreshAll();
          }).catch(function (e) { toast('docx 解析失败：' + e.message + '，请另存为 txt 或粘贴正文'); });
        return;
      }
      if (ext === 'pdf') {
        toast('正在解析 pdf（需联网加载解析库）…');
        loadScript('https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.min.js').then(function () {
          if (!global.pdfjsLib) throw new Error('解析库不可用');
          global.pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.worker.min.js';
          return f.arrayBuffer();
        }).then(function (buf) { return global.pdfjsLib.getDocument({ data: buf }).promise; })
          .then(function (pdf) {
            var jobs = [], out = [];
            for (var i = 1; i <= pdf.numPages; i++) jobs.push(pdf.getPage(i).then(function (page) { return page.getTextContent(); }).then(function (tc) { out.push(tc.items.map(function (x) { return x.str; }).join(' ')); }));
            return Promise.all(jobs).then(function () { return out.join('\n'); });
          }).then(function (text) { S.addSource({ name: name, type: 'file', fileName: f.name, fileSize: f.size, content: text.slice(0, 500000) }); toast('pdf 已解析'); refreshAll(); })
          .catch(function (e) { toast('pdf 解析失败：' + e.message + '，请另存为 txt 或粘贴正文'); });
        return;
      }
      toast('不支持的格式：' + ext + '。请用 txt/md/csv/json/docx/pdf 或图片');
    });
  }

  // ================= 操作按钮 =================
  function refreshActions() {
    var p = S.currentProject(), m = S.currentModule(), box = $('actionBar'); box.innerHTML = '';
    if (!p) return;
    m.actions.forEach(function (a) {
      var b = document.createElement('button');
      b.className = 'act-btn ' + (a.kind || 'normal'); b.textContent = a.label;
      b.onclick = function () { doAction(a.key, a.label); };
      box.appendChild(b);
    });
    var tip = document.createElement('span'); tip.className = 'act-tip'; tip.textContent = m.desc; box.appendChild(tip);
  }

  function doAction(key, label) {
    var p = S.currentProject(); if (!p) { toast('请先创建项目'); return; }
    var mid = S.currentModule().id, payload = null;
    if (key === 'parse') {
      if (!S.currentSource()) {
        modal('解析需求', [{ k: 'text', l: '没有需求源，请直接粘贴需求正文', v: '', ta: true }], function (d) { doRun(mid, key, label, d); }); return;
      }
    } else if (key === 'split') {
      modal('拆分模块', [{ k: 'text', l: '每行一个模块，格式：商品管理(PRO)', v: p.artifacts.modules || '商品管理(' + p.abbrev + ')\n订单(ORD)', ta: true }], function (d) { doRun(mid, key, label, d); }); return;
    } else if (key === 'p0') {
      modal('确认 P0 疑问', [{ k: 'text', l: '每行一条，用 | 后接负责人表示已确认；留空表示无疑问', v: p.artifacts.p0Questions || '', ta: true }], function (d) { doRun(mid, key, label, d); }); return;
    } else if (key === 'security') {
      var tt = S.TEST_TYPES.find(function (t) { return t.id === p.testType; }) || S.TEST_TYPES[0];
      modal('生成真实安全用例 · ' + tt.name + '（需 ' + tt.secNeed + ' 类）',
        [{ k: 'text', l: '安全类别（每行一类，留空取默认前 N 类）；将生成带可复现步骤/预期的用例', v: G.SEC_CATS.slice(0, tt.secNeed).join('\n'), ta: true }],
        function (d) {
          doRun(mid, key, label, { cats: d.text.split('\n').map(function (x) { return x.trim(); }).filter(Boolean) });
        }); return;
    } else if (key === 'apilist') {
      modal('登记接口清单', [{ k: 'text', l: '每行一个接口路径', v: p.artifacts.apiList || '/api/login\n/api/order', ta: true }], function (d) { doRun(mid, key, label, d); }); return;
    } else if (key === 'add' && mid === 'defect') {
      modal('登记缺陷', [
        { k: 'title', l: '缺陷标题', v: '' },
        { k: 'severity', l: '严重级别', v: 'P1', opts: S.DEFECT_SEVERITY },
        { k: 'env', l: '测试环境', v: '', ta: true },
        { k: 'steps', l: '复现步骤', v: '', ta: true },
        { k: 'expected', l: '预期结果', v: '', ta: true },
        { k: 'actual', l: '实际结果', v: '', ta: true },
        { k: 'owner', l: '负责人', v: '' }
      ], function (d) { doRun(mid, key, label, d); }); return;
    } else if (key === 'importlog') {
      modal('导入日志文本', [{ k: 'text', l: '每行一条日志，可含 ERROR/WARN/INFO/DEBUG 关键字与时间戳', v: p.artifacts.logText || '', ta: true }], function (d) { doRun(mid, key, label, d); }); return;
    } else if (key === 'analyze') {
      modal('归类未分类错误', [{ k: 'category', l: '归类到', v: '功能', opts: S.LOG_CATEGORIES.filter(function (c) { return c !== '未分类'; }) }], function (d) { doRun(mid, key, label, d); }); return;
    } else if (key === 'add' && mid === 'buglocate') {
      modal('登记定位记录', [
        { k: 'title', l: '定位标题', v: '' },
        { k: 'symptom', l: '故障现象', v: '', ta: true },
        { k: 'impact', l: '影响范围', v: '' },
        { k: 'rootCause', l: '根因分析', v: '', ta: true },
        { k: 'causeType', l: '根因类型', v: '代码逻辑', opts: S.DIAGNOSE_CAUSES },
        { k: 'solution', l: '解决方案', v: '', ta: true },
        { k: 'severity', l: '严重级别', v: 'P1', opts: S.DEFECT_SEVERITY },
        { k: 'defect', l: '关联缺陷编号', v: '' }
      ], function (d) { doRun(mid, key, label, d); }); return;
    }
    doRun(mid, key, label, payload);
  }
  function doRun(mid, key, label, payload) {
    var r = A.run(mid, key, payload);
    toast(label + (r.ok ? ' 完成' : ' 未通过'));
    refreshAll();
    var first = document.querySelector('#opsList .op-item');
    if (first) first.scrollIntoView({ block: 'nearest' });
  }

  // ================= 执行结果 =================
  function refreshOps() {
    var p = S.currentProject(), box = $('opsList'); box.innerHTML = '';
    if (!p || !p.ops.length) { box.innerHTML = '<div class="empty" style="padding:14px">还没有执行记录。点上方模块按钮开始。</div>'; return; }
    p.ops.forEach(function (op, i) {
      var cls = op.ok ? 'ok' : 'err'; if (op.kind === 'score') cls = 'score';
      var d = document.createElement('div');
      d.className = 'op-item ' + cls + (i === 0 ? ' open' : '');
      d.innerHTML = '<div class="op-head"><span class="op-dot"></span><span class="op-label">' + esc(op.action) + '</span>' +
        '<span class="op-mod">' + esc(S.moduleDef(op.module).name) + '</span><span class="op-time">' + esc(op.time) + '</span><span class="op-arrow">▾</span></div>' +
        '<div class="op-text">' + esc(op.text) + '</div>';
      d.querySelector('.op-head').onclick = function () { d.classList.toggle('open'); };
      box.appendChild(d);
    });
  }

  // ================= 评分卡 =================
  function refreshScore() {
    var p = S.currentProject(), m = S.currentModule(), panel = $('scorePanel');
    var sc = G.scoreFor(m.id, p);
    if (!sc) { panel.classList.add('hidden'); return; }
    panel.classList.remove('hidden');
    var html = '<div class="score-top"><div class="score-big">' + sc.total + '</div>' +
      '<div class="score-grade ' + sc.grade + '">' + sc.grade + '</div>' +
      '<div class="score-meta"><b>' + m.name + '评分卡（满分 100）</b><div>' + G.summarizeDim(sc) + '</div></div></div>';
    sc.dims.forEach(function (d) {
      var pct = d.max ? Math.round(d.score / d.max * 100) : 0;
      html += '<div class="score-dim"><span class="nm">' + d.name + '</span><span class="bar"><i style="width:' + pct + '%"></i></span>' +
        '<span class="val">' + d.score + '/' + d.max + '</span><span class="dt">' + esc(d.detail) + '</span></div>';
    });
    html += '<div class="score-rule' + (sc.grade !== 'A' ? ' bad' : '') + '">▶ ' + esc(sc.rule) + '</div>';
    panel.innerHTML = html;
  }

  // ================= 数据区 =================
  function refreshData() {
    var p = S.currentProject(), m = S.currentModule(), box = $('dataArea');
    if (m.id === 'requirement') renderRequirement(box, p);
    else if (m.id === 'manual') renderManual(box, p);
    else if (m.id === 'manualexec') renderManualExec(box, p);
    else if (m.id === 'automation') renderAutomation(box, p);
    else if (m.id === 'autoexec') renderAutoExec(box, p);
    else if (m.id === 'api') renderApi(box, p);
    else if (m.id === 'defect') renderDefect(box, p);
    else if (m.id === 'loganalysis') renderLog(box, p);
    else if (m.id === 'buglocate') renderDiagnose(box, p);
    else if (m.id === 'regression') renderRegression(box, p);
    else if (m.id === 'release') renderRelease(box, p);
    else if (m.id === 'report') renderReport(box, p);
  }

  function renderRequirement(box, p) {
    var a = p.artifacts || {};
    var html = '<div class="data-head"><h3>需求产物</h3><span class="pill ' + (p.modules.requirement.status === 'passed' ? 'passed' : 'pending') + '">' + statusText(p.modules.requirement.status) + '</span></div>';
    html += '<div class="item"><div class="code">① 解析内容（来自需求源）</div><div class="textarea-ro">' + (esc(a.parseText) || '（空，请先点「解析需求源」）') + '</div></div>';
    html += '<div class="item"><div class="code">② 模块拆分</div><div class="textarea-ro">' + (esc(a.modules) || '（空）') + '</div></div>';
    html += '<div class="item"><div class="code">③ P0 疑问</div><div class="textarea-ro">' + (esc(a.p0Questions) || '（无）') + '</div></div>';
    html += '<div class="data-head" style="margin-top:16px"><h3>需求清单 (' + p.requirements.length + ')</h3><button class="mini-btn" id="addReq">＋ 新增</button></div>';
    if (!p.requirements.length) html += '<div class="empty"><span class="big">📋</span>需求分析门禁通过后自动派生，或手动新增</div>';
    p.requirements.forEach(function (r) {
      html += '<div class="item"><div class="code">' + esc(r.code) + '</div><div class="title">' + esc(r.name) + '</div>' +
        '<div class="meta"><span class="pill ' + r.priority.toLowerCase() + '">' + esc(r.priority) + '</span><span>' + esc(r.type) + '</span>' +
        '<span style="flex:1"></span><button class="mini-btn danger" data-delreq="' + r.id + '">删</button></div></div>';
    });
    box.innerHTML = html;
    $('addReq').onclick = function () { modal('新增需求', [{ k: 'name', l: '需求名称', v: '' }, { k: 'type', l: '类型', v: '功能', opts: ['功能', '接口', '数据', '非功能'] }, { k: 'priority', l: '优先级', v: 'P1', opts: ['P0', 'P1', 'P2'] }], function (d) { S.addReq(d); refreshAll(); }); };
    box.querySelectorAll('[data-delreq]').forEach(function (b) { b.onclick = function () { p.requirements = p.requirements.filter(function (x) { return x.id !== b.dataset.delreq; }); S.save(); refreshAll(); }; });
  }

  function renderManual(box, p) {
    var html = '<div class="data-head"><h3>手工用例 (' + p.cases.length + ')</h3><button class="mini-btn" id="addCase">＋ 新增用例</button></div>';
    if (!p.cases.length) html += '<div class="empty"><span class="big">📝</span>点「生成用例」自动派生，或手动新增</div>';
    p.cases.forEach(function (c) {
      html += '<div class="item"><div class="code">' + esc(c.code) + ' · ' + esc(c.req || '-') + '</div><div class="title">' + esc(c.title) + '</div>' +
        '<div class="meta"><span class="pill ' + (c.review === '通过' ? 'passed' : 'pending') + '">' + esc(c.review) + '</span>' +
        '<span class="pill ' + (c.scene && c.scene !== '正常' ? 'blocked' : 'p2') + '">' + esc(c.scene || '正常') + '</span>' +
        '<span class="pill p2">' + esc(c.flow) + '</span><span>' + esc(c.method) + '</span>' +
        (c.automatable ? '<span class="pill active">可自动化</span>' : '') +
        '<span style="flex:1"></span><button class="mini-btn" data-edit="' + c.id + '">编辑</button>' +
        '<button class="mini-btn danger" data-delcase="' + c.id + '">删</button></div></div>';
    });
    box.innerHTML = html;
    $('addCase').onclick = function () { editCase(null); };
    box.querySelectorAll('[data-edit]').forEach(function (b) { b.onclick = function () { editCase(b.dataset.edit); }; });
    box.querySelectorAll('[data-delcase]').forEach(function (b) { b.onclick = function () { p.cases = p.cases.filter(function (x) { return x.id !== b.dataset.delcase; }); S.save(); refreshAll(); }; });
  }

  function editCase(id) {
    var p = S.currentProject(), c = id ? p.cases.find(function (x) { return x.id === id; }) : null;
    modal(c ? '编辑用例 ' + c.code : '新增用例', [
      { k: 'title', l: '用例标题', v: c ? c.title : '' },
      { k: 'req', l: '覆盖需求', v: c ? c.req : (p.requirements[0] ? p.requirements[0].code : '') },
      { k: 'pre', l: '前置条件', v: c ? c.pre : '', ta: true },
      { k: 'steps', l: '操作步骤', v: c ? c.steps : '', ta: true },
      { k: 'expected', l: '预期结果', v: c ? c.expected : '', ta: true },
      { k: 'flow', l: '流程类型', v: c ? c.flow : '基本流', opts: S.FLOW_TYPES },
      { k: 'method', l: '测试方法', v: c ? c.method : '场景法', opts: S.TEST_METHODS },
      { k: 'scene', l: '设计场景', v: c ? c.scene || '正常' : '正常', opts: S.CASE_SCENES },
      { k: 'priority', l: '优先级', v: c ? c.priority : 'P1', opts: S.DEFECT_SEVERITY },
      { k: 'review', l: '评审结论', v: c ? c.review : '未评审', opts: ['未评审', '通过', '需人工确认', '不合理'] },
      { k: 'category', l: '用例类别', v: c ? c.category : '正常', opts: ['正常', '异常', '安全'] },
      { k: 'securityCat', l: '安全类别(安全用例必填)', v: c ? c.securityCat || '' : '', opts: [''].concat(G.SEC_CATS) },
      { k: 'defect', l: '关联缺陷', v: c ? c.defect : '' },
      { k: 'automatable', l: '可自动化', v: c && c.automatable ? '是' : '否', opts: ['是', '否'] }
    ], function (d) {
      d.automatable = d.automatable === '是';
      delete d.execution; // P0-1：执行状态不再由用例编辑写入，唯一真相源是执行模块
      if (c) Object.assign(c, d); else S.addCase(d); refreshAll(); toast(c ? '已保存' : '已新增用例');
    });
  }

  function renderManualExec(box, p) {
    var runs = p.manualRuns || [];
    var done = runs.filter(function (r) { return r.result !== '未执行'; }).length;
    var pass = runs.filter(function (r) { return r.result === '通过'; }).length;
    var html = '<div class="data-head"><h3>手工执行任务 (' + runs.length + ')</h3><button class="mini-btn" id="addMRun">＋ 新增</button></div>';
    html += '<div class="log-summary"><span class="pill active">已派发 ' + runs.length + '</span>' +
      '<span class="pill passed">已回填 ' + done + '</span><span class="pill p2">通过 ' + pass + '</span></div>';
    if (!runs.length) html += '<div class="empty"><span class="big">✅</span>点「生成执行任务」按手工用例派发，或手工新增</div>';
    runs.forEach(function (r) {
      var cls = r.result === '通过' ? 'passed' : r.result === '失败' ? 'blocked' : r.result === '阻塞' ? 'p1' : 'pending';
      html += '<div class="item"><div class="code">' + esc(r.code) + ' · ' + esc(r.caseCode || '-') + '</div><div class="title">' + esc(r.caseTitle || '（未关联用例）') + '</div>' +
        '<div class="meta"><span class="pill ' + cls + '">' + esc(r.result) + '</span>' +
        (r.demo ? '<span class="pill pending" title="一键通过生成的演示数据，不计入门禁">演示</span>' : '') +
        (r.build ? '<span>版本 ' + esc(r.build) + '</span>' : '') +
        (r.defect ? '<span class="pill active">' + esc(r.defect) + '</span>' : '') +
        (r.time ? '<span>' + esc(r.time) + '</span>' : '') +
        '<span style="flex:1"></span><button class="mini-btn" data-editmrun="' + r.id + '">回填结果</button>' +
        '<button class="mini-btn danger" data-delmrun="' + r.id + '">删</button></div></div>';
    });
    box.innerHTML = html;
    $('addMRun').onclick = function () { editManualRun(null); };
    box.querySelectorAll('[data-editmrun]').forEach(function (b) { b.onclick = function () { editManualRun(b.dataset.editmrun); }; });
    box.querySelectorAll('[data-delmrun]').forEach(function (b) { b.onclick = function () { p.manualRuns = p.manualRuns.filter(function (x) { return x.id !== b.dataset.delmrun; }); S.save(); refreshAll(); }; });
  }
  function editManualRun(id) {
    var p = S.currentProject(), r = id ? p.manualRuns.find(function (x) { return x.id === id; }) : null;
    var caseOpts = [''].concat(p.cases.map(function (c) { return c.code; }));
    modal(r ? '回填执行结果 ' + r.code : '新增执行任务', [
      { k: 'caseCode', l: '关联用例编号', v: r ? r.caseCode : '', opts: caseOpts },
      { k: 'caseTitle', l: '用例标题', v: r ? r.caseTitle : '' },
      { k: 'result', l: '执行结果', v: r ? r.result : '未执行', opts: S.EXEC_RESULT },
      { k: 'build', l: '版本/构建号', v: r ? r.build : '' },
      { k: 'executor', l: '执行人', v: r ? r.executor : '' },
      { k: 'defect', l: '关联缺陷编号', v: r ? r.defect : '' },
      { k: 'note', l: '备注', v: r ? r.note : '', ta: true }
    ], function (d) {
      d.demo = false; // 真实回填清除演示标记，计入正式门禁
      if (r) { d.time = S.now(); Object.assign(r, d); }
      else { d.time = S.now(); S.addManualRun(d); }
      refreshAll(); toast(r ? '已保存' : '已新增');
    });
  }

  function renderAutomation(box, p) {
    var autos = p.cases.filter(function (c) { return c.automatable; });
    var html = '<div class="data-head"><h3>可自动化用例 (' + autos.length + ')</h3><button class="mini-btn" id="goManual">去手工用例标记</button></div>';
    if (!autos.length) html += '<div class="empty"><span class="big">🤖</span>在【手工用例】编辑用例，把「可自动化」设为是</div>';
    autos.forEach(function (c) {
      html += '<div class="item"><div class="code">' + esc(c.code) + '</div><div class="title">' + esc(c.title) + '</div>' +
        '<div class="meta"><span class="pill ' + (c.recorded ? 'passed' : 'pending') + '">' + (c.recorded ? '已录制' : '未录制') + '</span>' +
        (c.expected ? '<span class="pill p2">有断言</span>' : '<span class="pill blocked">无断言</span>') +
        '<span style="flex:1"></span><button class="mini-btn" data-rec="' + c.id + '">' + (c.recorded ? '取消录制' : '标记录制') + '</button>' +
        '<button class="mini-btn" data-goexec="' + c.id + '">去回填执行</button></div></div>';
    });
    box.innerHTML = html;
    $('goManual').onclick = function () { S.selectModule('manual'); refreshAll(); };
    box.querySelectorAll('[data-rec]').forEach(function (b) { b.onclick = function () { var c = p.cases.find(function (x) { return x.id === b.dataset.rec; }); c.recorded = !c.recorded; S.save(); refreshAll(); }; });
    // P0-1：执行结果只能在【自动化执行】模块回填，用例编辑不再提供执行状态入口
    box.querySelectorAll('[data-goexec]').forEach(function (b) { b.onclick = function () { S.selectModule('autoexec'); refreshAll(); }; });
  }

  function renderAutoExec(box, p) {
    var runs = p.autoRuns || [];
    var done = runs.filter(function (r) { return r.result !== '未执行'; }).length;
    var pass = runs.filter(function (r) { return r.result === '通过'; }).length;
    var html = '<div class="data-head"><h3>自动化回放任务 (' + runs.length + ')</h3><button class="mini-btn" id="addARun">＋ 新增</button></div>';
    html += '<div class="log-summary"><span class="pill active">已派发 ' + runs.length + '</span>' +
      '<span class="pill passed">已回放 ' + done + '</span><span class="pill p2">通过 ' + pass + '</span></div>';
    if (!runs.length) html += '<div class="empty"><span class="big">⚡</span>点「生成执行任务」按已录制用例派发，或手工新增</div>';
    runs.forEach(function (r) {
      var cls = r.result === '通过' ? 'passed' : r.result === '失败' ? 'blocked' : r.result === '阻塞' ? 'p1' : 'pending';
      html += '<div class="item"><div class="code">' + esc(r.code) + ' · ' + esc(r.caseCode || '-') + '</div><div class="title">' + esc(r.caseTitle || '（未关联用例）') + '</div>' +
        '<div class="meta"><span class="pill ' + cls + '">' + esc(r.result) + '</span>' +
        (r.demo ? '<span class="pill pending" title="一键通过生成的演示数据，不计入门禁">演示</span>' : '') +
        (r.assertion ? '<span class="pill p2">有断言</span>' : '<span class="pill pending">无断言</span>') +
        (r.duration ? '<span>' + esc(r.duration) + '</span>' : '') +
        (r.defect ? '<span class="pill active">' + esc(r.defect) + '</span>' : '') +
        '<span style="flex:1"></span><button class="mini-btn" data-editarun="' + r.id + '">回填结果</button>' +
        '<button class="mini-btn danger" data-delarun="' + r.id + '">删</button></div></div>';
    });
    box.innerHTML = html;
    $('addARun').onclick = function () { editAutoRun(null); };
    box.querySelectorAll('[data-editarun]').forEach(function (b) { b.onclick = function () { editAutoRun(b.dataset.editarun); }; });
    box.querySelectorAll('[data-delarun]').forEach(function (b) { b.onclick = function () { p.autoRuns = p.autoRuns.filter(function (x) { return x.id !== b.dataset.delarun; }); S.save(); refreshAll(); }; });
  }
  function editAutoRun(id) {
    var p = S.currentProject(), r = id ? p.autoRuns.find(function (x) { return x.id === id; }) : null;
    var caseOpts = [''].concat(p.cases.filter(function (c) { return c.automatable; }).map(function (c) { return c.code; }));
    modal(r ? '回填回放结果 ' + r.code : '新增回放任务', [
      { k: 'caseCode', l: '关联用例编号', v: r ? r.caseCode : '', opts: caseOpts },
      { k: 'caseTitle', l: '用例标题', v: r ? r.caseTitle : '' },
      { k: 'result', l: '回放结果', v: r ? r.result : '未执行', opts: S.EXEC_RESULT },
      { k: 'assertion', l: '断言结果', v: r ? r.assertion : '', ta: true },
      { k: 'duration', l: '耗时(ms)', v: r ? r.duration : '' },
      { k: 'env', l: '运行环境', v: r ? r.env : (p.testType || 'web') },
      { k: 'defect', l: '关联缺陷编号', v: r ? r.defect : '' },
      { k: 'log', l: '执行日志', v: r ? r.log : '', ta: true }
    ], function (d) {
      d.demo = false; // 真实回填清除演示标记
      if (r) { d.time = S.now(); Object.assign(r, d); }
      else { d.time = S.now(); S.addAutoRun(d); }
      refreshAll(); toast(r ? '已保存' : '已新增');
    });
  }

  function renderApi(box, p) {
    var html = '<div class="data-head"><h3>接口清单</h3><button class="mini-btn" id="addApiList">编辑清单</button></div>';
    html += '<div class="textarea-ro">' + (esc(p.artifacts.apiList) || '（空，请点「登记接口清单」）') + '</div>';
    html += '<div class="data-head" style="margin-top:16px"><h3>接口用例 (' + p.apiCases.length + ')</h3><button class="mini-btn" id="addApi">＋ 新增</button></div>';
    if (!p.apiCases.length) html += '<div class="empty"><span class="big">🔌</span>点「生成接口用例」派生，或手动新增</div>';
    p.apiCases.forEach(function (c) {
      html += '<div class="item"><div class="code">' + esc(c.code) + '</div><div class="title">' + esc(c.name) + '</div>' +
        '<div class="meta"><span class="pill active">' + esc(c.method) + '</span><span>' + esc(c.endpoint) + '</span>' +
        '<span class="pill ' + (c.category === '异常' ? 'blocked' : 'p2') + '">' + esc(c.category) + '</span>' +
        '<span class="pill ' + (c.execution === '通过' ? 'passed' : 'pending') + '">' + esc(c.execution) + '</span>' +
        '<span style="flex:1"></span><button class="mini-btn" data-editapi="' + c.id + '">编辑</button>' +
        '<button class="mini-btn danger" data-delapi="' + c.id + '">删</button></div></div>';
    });
    box.innerHTML = html;
    $('addApiList').onclick = function () { S.selectModule('api'); doAction('apilist', '登记接口清单'); };
    $('addApi').onclick = function () { editApi(null); };
    box.querySelectorAll('[data-editapi]').forEach(function (b) { b.onclick = function () { editApi(b.dataset.editapi); }; });
    box.querySelectorAll('[data-delapi]').forEach(function (b) { b.onclick = function () { p.apiCases = p.apiCases.filter(function (x) { return x.id !== b.dataset.delapi; }); S.save(); refreshAll(); }; });
  }
  function editApi(id) {
    var p = S.currentProject(), c = id ? p.apiCases.find(function (x) { return x.id === id; }) : null;
    modal(c ? '编辑接口用例 ' + c.code : '新增接口用例', [
      { k: 'name', l: '用例名称', v: c ? c.name : '' },
      { k: 'endpoint', l: '接口路径', v: c ? c.endpoint : '' },
      { k: 'method', l: '请求方法', v: c ? c.method : 'GET', opts: ['GET', 'POST', 'PUT', 'DELETE'] },
      { k: 'params', l: '请求参数', v: c ? c.params : '', ta: true },
      { k: 'expected', l: '预期结果', v: c ? c.expected : '', ta: true },
      { k: 'category', l: '场景类型', v: c ? c.category : '正常', opts: ['正常', '异常', '安全'] },
      { k: 'execution', l: '执行状态', v: c ? c.execution : '未执行', opts: ['未执行', '通过', '失败', '阻塞'] }
    ], function (d) { if (c) Object.assign(c, d); else S.addApiCase(d); refreshAll(); toast(c ? '已保存' : '已新增'); });
  }

  function renderDefect(box, p) {
    var html = '<div class="data-head"><h3>缺陷库 (' + p.defects.length + ')</h3><button class="mini-btn" id="addDef">＋ 新增</button></div>';
    if (!p.defects.length) html += '<div class="empty"><span class="big">🐞</span>点「登记缺陷」，或手动新增</div>';
    var slaBreach = G.p0SlaBreach(p).map(function (d) { return d.id; });
    p.defects.forEach(function (d) {
      var reproOk = !!(d.env && d.steps && d.expected && d.actual);
      html += '<div class="item"><div class="code">' + esc(d.code) + ' · ' + esc(d.createdAt || '') + '</div><div class="title">' + esc(d.title) + '</div>' +
        '<div class="meta"><span class="pill ' + d.severity.toLowerCase() + '">' + esc(d.severity) + '</span>' +
        '<span class="pill ' + (d.status === '关闭' ? 'passed' : 'blocked') + '">' + esc(d.status) + '</span>' +
        '<span class="pill ' + (reproOk ? 'passed' : 'blocked') + '">' + (reproOk ? '复现完整' : '缺复现信息') + '</span>' +
        (slaBreach.indexOf(d.id) >= 0 ? '<span class="pill blocked">SLA超24h</span>' : '') +
        '<span>' + esc(d.owner) + '</span><span style="flex:1"></span>' +
        '<button class="mini-btn" data-editdef="' + d.id + '">编辑</button><button class="mini-btn danger" data-deldef="' + d.id + '">删</button></div></div>';
    });
    box.innerHTML = html;
    $('addDef').onclick = function () { editDef(null); };
    box.querySelectorAll('[data-editdef]').forEach(function (b) { b.onclick = function () { editDef(b.dataset.editdef); }; });
    box.querySelectorAll('[data-deldef]').forEach(function (b) { b.onclick = function () { p.defects = p.defects.filter(function (x) { return x.id !== b.dataset.deldef; }); S.save(); refreshAll(); }; });
  }
  function editDef(id) {
    var p = S.currentProject(), d = id ? p.defects.find(function (x) { return x.id === id; }) : null;
    modal(d ? '编辑缺陷 ' + d.code : '新增缺陷', [
      { k: 'title', l: '缺陷标题', v: d ? d.title : '' },
      { k: 'severity', l: '严重级别', v: d ? d.severity : 'P1', opts: S.DEFECT_SEVERITY },
      { k: 'status', l: '状态', v: d ? d.status : '新建', opts: S.DEFECT_STATUS },
      { k: 'owner', l: '负责人', v: d ? d.owner : '' },
      { k: 'env', l: '测试环境', v: d ? d.env : '', ta: true },
      { k: 'precondition', l: '前置条件', v: d ? d.precondition : '', ta: true },
      { k: 'steps', l: '复现步骤', v: d ? d.steps : '', ta: true },
      { k: 'expected', l: '预期结果', v: d ? d.expected : '', ta: true },
      { k: 'actual', l: '实际结果', v: d ? d.actual : '', ta: true },
      { k: 'notes', l: '备注', v: d ? d.notes : '', ta: true }
    ], function (data) {
      if (d) Object.assign(d, data);
      else S.addDefect(data);
      refreshAll(); toast(d ? '已保存' : '已新增');
    });
  }

  function renderLog(box, p) {
    var logs = p.logs || [];
    var errs = logs.filter(function (l) { return l.level === 'ERROR' || l.level === 'FATAL'; });
    var levelCount = {};
    S.LOG_LEVELS.forEach(function (lv) { levelCount[lv] = logs.filter(function (l) { return l.level === lv; }).length; });
    var html = '<div class="data-head"><h3>日志概览 (' + logs.length + ')</h3><button class="mini-btn" id="addLog">＋ 手工添加</button></div>';
    html += '<div class="log-summary">' + S.LOG_LEVELS.map(function (lv) {
      var cls = lv === 'ERROR' || lv === 'FATAL' ? 'blocked' : lv === 'WARN' ? 'p1' : 'p2';
      return '<span class="pill ' + cls + '">' + lv + ' ' + levelCount[lv] + '</span>';
    }).join('') + '<span class="pill active">ERROR ' + errs.length + '</span></div>';
    if (!logs.length) html += '<div class="empty"><span class="big">📊</span>点「导入日志文本」解析，或手工添加</div>';
    logs.forEach(function (l) {
      var lc = l.level === 'ERROR' || l.level === 'FATAL' ? 'p0' : l.level === 'WARN' ? 'p1' : 'p2';
      html += '<div class="item"><div class="code">' + esc(l.code) + (l.count > 1 ? ' ×' + l.count : '') + (l.time ? ' · ' + esc(l.time) : '') + '</div>' +
        '<div class="title" style="font-weight:600;font-size:12px">' + esc(l.message) + '</div>' +
        '<div class="meta"><span class="pill ' + lc + '">' + esc(l.level) + '</span>' +
        (l.source ? '<span>' + esc(l.source) + '</span>' : '') +
        '<span class="pill ' + (l.category === '未分类' || l.category === '—' ? 'pending' : 'passed') + '">' + esc(l.category || '未分类') + '</span>' +
        (l.defect ? '<span class="pill active">' + esc(l.defect) + '</span>' : '') +
        '<span style="flex:1"></span><button class="mini-btn" data-editlog="' + l.id + '">编辑</button>' +
        '<button class="mini-btn danger" data-dellog="' + l.id + '">删</button></div></div>';
    });
    box.innerHTML = html;
    $('addLog').onclick = function () { editLog(null); };
    box.querySelectorAll('[data-editlog]').forEach(function (b) { b.onclick = function () { editLog(b.dataset.editlog); }; });
    box.querySelectorAll('[data-dellog]').forEach(function (b) { b.onclick = function () { p.logs = p.logs.filter(function (x) { return x.id !== b.dataset.dellog; }); S.save(); refreshAll(); }; });
  }
  function editLog(id) {
    var p = S.currentProject(), l = id ? p.logs.find(function (x) { return x.id === id; }) : null;
    modal(l ? '编辑日志 ' + l.code : '手工添加日志', [
      { k: 'message', l: '日志内容', v: l ? l.message : '', ta: true },
      { k: 'level', l: '级别', v: l ? l.level : 'ERROR', opts: S.LOG_LEVELS },
      { k: 'time', l: '时间', v: l ? l.time : '' },
      { k: 'source', l: '来源', v: l ? l.source : '' },
      { k: 'category', l: '归类', v: l ? l.category : '未分类', opts: S.LOG_CATEGORIES },
      { k: 'rootCause', l: '根因', v: l ? l.rootCause || '' : '', ta: true },
      { k: 'defect', l: '关联缺陷编号', v: l ? l.defect || '' : '' }
    ], function (d) { if (l) Object.assign(l, d); else S.addLog(d); refreshAll(); toast(l ? '已保存' : '已添加'); });
  }

  function renderDiagnose(box, p) {
    var ds = p.diagnoses || [];
    var html = '<div class="data-head"><h3>定位记录 (' + ds.length + ')</h3><button class="mini-btn" id="addDia">＋ 新增</button></div>';
    if (!ds.length) html += '<div class="empty"><span class="big">🎯</span>点「从错误日志派生」或「登记定位记录」开始</div>';
    ds.forEach(function (d) {
      var sc = d.status === '已验证' ? 'passed' : d.status === '已定位' ? 'active' : d.status === '定位中' ? 'p1' : 'pending';
      html += '<div class="item"><div class="code">' + esc(d.code) + ' · ' + esc(d.causeType || '') + '</div><div class="title">' + esc(d.title) + '</div>' +
        '<div class="meta"><span class="pill ' + sc + '">' + esc(d.status) + '</span>' +
        '<span class="pill ' + d.severity.toLowerCase() + '">' + esc(d.severity) + '</span>' +
        (d.defect ? '<span class="pill active">' + esc(d.defect) + '</span>' : '') +
        '<span style="flex:1"></span><button class="mini-btn" data-editdia="' + d.id + '">编辑</button>' +
        '<button class="mini-btn danger" data-deldia="' + d.id + '">删</button></div></div>';
    });
    box.innerHTML = html;
    $('addDia').onclick = function () { editDiagnose(null); };
    box.querySelectorAll('[data-editdia]').forEach(function (b) { b.onclick = function () { editDiagnose(b.dataset.editdia); }; });
    box.querySelectorAll('[data-deldia]').forEach(function (b) { b.onclick = function () { p.diagnoses = p.diagnoses.filter(function (x) { return x.id !== b.dataset.deldia; }); S.save(); refreshAll(); }; });
  }
  function editDiagnose(id) {
    var p = S.currentProject(), d = id ? p.diagnoses.find(function (x) { return x.id === id; }) : null;
    modal(d ? '编辑定位 ' + d.code : '新增定位记录', [
      { k: 'title', l: '定位标题', v: d ? d.title : '' },
      { k: 'symptom', l: '故障现象', v: d ? d.symptom : '', ta: true },
      { k: 'impact', l: '影响范围', v: d ? d.impact : '' },
      { k: 'rootCause', l: '根因分析', v: d ? d.rootCause : '', ta: true },
      { k: 'causeType', l: '根因类型', v: d ? d.causeType : '代码逻辑', opts: S.DIAGNOSE_CAUSES },
      { k: 'solution', l: '解决方案', v: d ? d.solution : '', ta: true },
      { k: 'severity', l: '严重级别', v: d ? d.severity : 'P1', opts: ['P0', 'P1', 'P2'] },
      { k: 'status', l: '状态', v: d ? d.status : '待定位', opts: S.DIAGNOSE_STATUS },
      { k: 'defect', l: '关联缺陷编号', v: d ? d.defect : '' }
    ], function (data) { if (d) Object.assign(d, data); else S.addDiagnose(data); refreshAll(); toast(d ? '已保存' : '已新增'); });
  }

  function renderRegression(box, p) {
    var regs = p.regressions || [];
    var done = regs.filter(function (r) { return r.result !== '未执行'; }).length;
    var pass = regs.filter(function (r) { return r.result === '通过'; }).length;
    var html = '<div class="data-head"><h3>回归验证任务 (' + regs.length + ')</h3><button class="mini-btn" id="addReg">＋ 新增</button></div>';
    html += '<div class="log-summary"><span class="pill active">已派发 ' + regs.length + '</span>' +
      '<span class="pill passed">已执行 ' + done + '</span><span class="pill p2">通过 ' + pass + '</span></div>';
    if (!regs.length) html += '<div class="empty"><span class="big">🔁</span>点「生成回归任务」按已关闭缺陷派发，或手工新增</div>';
    regs.forEach(function (r) {
      var cls = r.result === '通过' ? 'passed' : r.result === '失败' ? 'blocked' : 'pending';
      html += '<div class="item"><div class="code">' + esc(r.code) + (r.defect ? ' · ' + esc(r.defect) : '') + '</div><div class="title">' + esc(r.title || '（未命名回归）') + '</div>' +
        '<div class="meta"><span class="pill ' + cls + '">' + esc(r.result) + '</span>' +
        (r.demo ? '<span class="pill pending" title="一键通过生成的演示数据，不计入门禁">演示</span>' : '') +
        '<span class="pill p2">' + esc(r.scope || '缺陷复测') + '</span>' +
        (r.build ? '<span>版本 ' + esc(r.build) + '</span>' : '') +
        (r.executor ? '<span>' + esc(r.executor) + '</span>' : '') +
        (r.time ? '<span>' + esc(r.time) + '</span>' : '') +
        '<span style="flex:1"></span><button class="mini-btn" data-editreg="' + r.id + '">回填结果</button>' +
        '<button class="mini-btn danger" data-delreg="' + r.id + '">删</button></div></div>';
    });
    box.innerHTML = html;
    $('addReg').onclick = function () { editRegression(null); };
    box.querySelectorAll('[data-editreg]').forEach(function (b) { b.onclick = function () { editRegression(b.dataset.editreg); }; });
    box.querySelectorAll('[data-delreg]').forEach(function (b) { b.onclick = function () { p.regressions = p.regressions.filter(function (x) { return x.id !== b.dataset.delreg; }); S.save(); refreshAll(); }; });
  }
  function editRegression(id) {
    var p = S.currentProject(), r = id ? p.regressions.find(function (x) { return x.id === id; }) : null;
    var defectOpts = [''].concat(p.defects.map(function (d) { return d.code; }));
    modal(r ? '回填回归结果 ' + r.code : '新增回归验证', [
      { k: 'defect', l: '关联缺陷', v: r ? r.defect : '', opts: defectOpts },
      { k: 'title', l: '回归标题', v: r ? r.title : '' },
      { k: 'result', l: '回归结果', v: r ? r.result : '未执行', opts: ['未执行', '通过', '失败'] },
      { k: 'scope', l: '回归范围', v: r ? r.scope : '缺陷复测', opts: S.REGRESSION_SCOPE },
      { k: 'build', l: '版本/构建号', v: r ? r.build : '' },
      { k: 'executor', l: '验证人', v: r ? r.executor : '' },
      { k: 'note', l: '备注', v: r ? r.note : '', ta: true }
    ], function (d) {
      d.demo = false; // 真实回填清除演示标记
      if (r) { d.time = S.now(); Object.assign(r, d); }
      else { d.time = S.now(); S.addRegression(d); }
      refreshAll(); toast(r ? '已保存' : '已新增');
    });
  }

  function renderRelease(box, p) {
    var g = G.releaseGate(p);
    var html = '<div class="data-head"><h3>发版门禁汇总</h3><span class="pill ' + (g.pass ? 'passed' : 'blocked') + '">' + (g.pass ? '可发版' : '未达标') + '</span></div>';
    g.checks.forEach(function (c) {
      html += '<div class="item"><div class="meta" style="margin:0"><span class="pill ' + (c.code === 0 ? 'passed' : 'blocked') + '">' + (c.code === 0 ? '通过' : '未过') + '</span>' +
        '<b style="font-size:13px">' + esc(c.script) + '</b><span>' + esc(c.msg) + '</span></div></div>';
    });
    html += '<div class="score-rule' + (g.pass ? '' : ' bad') + '" style="margin-top:12px">▶ ' + (g.pass ? '全部达标，可以发版。' : '未达标，请到对应模块修正后重新检查。') + '</div>';
    box.innerHTML = html;
  }

  function renderReport(box, p) {
    var reports = p.reports || [];
    var html = '<div class="data-head"><h3>测试报告 (' + reports.length + ')</h3><button class="mini-btn" id="genReport">＋ 生成报告</button></div>';
    html += '<div class="log-summary"><span class="pill active">共 ' + reports.length + ' 份</span>' +
      '<span class="pill ' + (reports.length && reports[0].releaseReady ? 'passed' : 'blocked') + '">' +
      (reports.length && reports[0].releaseReady ? '最新：可发版' : '最新：不可发版') + '</span></div>';
    if (!reports.length) html += '<div class="empty"><span class="big">📑</span>还没有报告。点「生成测试报告」按当前项目数据汇总生成。</div>';
    reports.forEach(function (r, i) {
      html += '<div class="item"><div class="code">' + esc(r.code) + (i === 0 ? ' · 最新' : '') + '</div>' +
        '<div class="title">' + esc(r.title) + ' <span style="font-size:11px;color:var(--muted);font-weight:400">' + esc(r.version) + '</span></div>' +
        '<div class="meta"><span class="pill ' + (r.releaseReady ? 'passed' : 'blocked') + '">' + (r.releaseReady ? '可发版' : '不可发版') + '</span>' +
        '<span>' + esc(r.generatedAt) + '</span><span>' + esc(r.generatedBy) + '</span>' +
        '<span>' + esc(r.typeName) + '</span><span>' + (r.sections || []).length + ' 章节</span>' +
        '<span style="flex:1"></span>' +
        '<button class="mini-btn" data-rprev="' + r.id + '">预览</button>' +
        '<button class="mini-btn" data-rmd="' + r.id + '">MD</button>' +
        '<button class="mini-btn" data-rhtml="' + r.id + '">HTML</button>' +
        '<button class="mini-btn danger" data-rdel="' + r.id + '">删</button></div></div>';
    });
    box.innerHTML = html;
    $('genReport').onclick = function () { doAction('generate', '生成测试报告'); };
    box.querySelectorAll('[data-rprev]').forEach(function (b) { b.onclick = function () { showReportPreview(b.dataset.rprev); }; });
    box.querySelectorAll('[data-rmd]').forEach(function (b) { b.onclick = function () { var r = p.reports.find(function (x) { return x.id === b.dataset.rmd; }); if (r) { R.exportMarkdown(r, p); toast('已导出 Markdown'); } }; });
    box.querySelectorAll('[data-rhtml]').forEach(function (b) { b.onclick = function () { var r = p.reports.find(function (x) { return x.id === b.dataset.rhtml; }); if (r) { R.exportHtml(r, p); toast('已导出 HTML'); } }; });
    box.querySelectorAll('[data-rdel]').forEach(function (b) { b.onclick = function () { p.reports = p.reports.filter(function (x) { return x.id !== b.dataset.rdel; }); S.save(); refreshAll(); toast('已删除报告'); }; });
  }

  function showReportPreview(id) {
    var p = S.currentProject(); if (!p) return;
    var r = (p.reports || []).find(function (x) { return x.id === id; });
    if (!r) return;
    $('modalTitle').textContent = '报告预览 · ' + r.code;
    $('modal').querySelector('.modal-card').classList.add('wide');
    $('modalBody').innerHTML = R.toPreviewHtml(r);
    $('modalFoot').innerHTML = '<button class="btn-mini" id="modalCancel">关闭</button>' +
      '<button class="btn-mini" id="prevMd">导出 MD</button>' +
      '<button class="btn-mini" id="prevHtml" style="background:var(--brand);color:#fff;border-color:var(--brand)">导出 HTML</button>';
    $('modal').classList.remove('hidden');
    $('modalCancel').onclick = closeModal;
    $('prevMd').onclick = function () { R.exportMarkdown(r, p); toast('已导出 Markdown'); };
    $('prevHtml').onclick = function () { R.exportHtml(r, p); toast('已导出 HTML'); };
  }

  // ================= 弹窗 =================
  function modal(title, fields, onOk) {
    $('modal').querySelector('.modal-card').classList.remove('wide');
    $('modalTitle').textContent = title;
    var body = $('modalBody'); body.innerHTML = '';
    fields.forEach(function (f) {
      var label = document.createElement('label'); label.textContent = f.l; body.appendChild(label);
      var el;
      if (f.opts) { el = document.createElement('select'); f.opts.forEach(function (o) { var op = document.createElement('option'); op.value = o; op.textContent = o; if (o === f.v) op.selected = true; el.appendChild(op); }); }
      else if (f.ta) { el = document.createElement('textarea'); el.rows = 5; el.value = f.v || ''; }
      else { el = document.createElement('input'); el.value = f.v || ''; }
      el.dataset.k = f.k; body.appendChild(el);
    });
    $('modalFoot').innerHTML = '<button class="btn-mini" id="modalCancel">取消</button><button class="btn-mini" id="modalOk" style="background:var(--brand);color:#fff;border-color:var(--brand)">确定</button>';
    $('modal').classList.remove('hidden');
    $('modalCancel').onclick = closeModal;
    $('modalOk').onclick = function () { var d = {}; body.querySelectorAll('[data-k]').forEach(function (el) { d[el.dataset.k] = el.value.trim(); }); closeModal(); onOk(d); };
  }
  function closeModal() { $('modal').classList.add('hidden'); $('modal').querySelector('.modal-card').classList.remove('wide'); }

  function newProjectModal() {
    modal('新建项目', [
      { k: 'name', l: '项目名称', v: '' },
      { k: 'abbr', l: '功能缩写（2-4 位大写）', v: '' },
      { k: 'testType', l: '测试类型', v: 'web', opts: S.TEST_TYPES.map(function (t) { return t.id; }) }
    ], function (d) {
      if (!/^[A-Za-z]{2,4}$/.test(d.abbr)) { toast('缩写需 2-4 位字母'); return; }
      S.createProject(d.name, d.abbr.toUpperCase(), d.testType); refreshAll(); toast('项目已创建，请先导入需求源');
    });
    // 把测试类型下拉改成中文名显示
    var sel = $('modalBody').querySelector('[data-k="testType"]');
    if (sel) Array.prototype.forEach.call(sel.options, function (op) { var t = S.TEST_TYPES.find(function (x) { return x.id === op.value; }); if (t) op.textContent = t.icon + ' ' + t.name; });
  }

  function doExport() {
    var blob = new Blob([S.exportBundle()], { type: 'application/json' }), a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = '测试智能平台项目包_' + S.now().replace(/[ :]/g, '-') + '.json'; a.click();
    URL.revokeObjectURL(a.href); toast('项目包已导出');
  }

  // ================= 事件 =================
  function bind() {
    $('navHome').onclick = function () { S.showDashboard(); refreshAll(); };
    $('brandHome').onclick = function () { S.showDashboard(); refreshAll(); };
    $('crumbHome').onclick = function () { S.showDashboard(); refreshAll(); };
    $('heroNewProject').onclick = newProjectModal;
    $('btnNewProject').onclick = newProjectModal;
    $('btnToggleSource').onclick = function () { var b = $('sourceBody'), hide = !b.classList.contains('hidden'); b.classList.toggle('hidden', hide); this.textContent = hide ? '展开' : '收起'; };
    $('btnClearOps').onclick = function () { S.clearOps(); refreshAll(); toast('执行结果已清空'); };
    $('btnHelp').onclick = function () {
      $('modalTitle').textContent = '使用说明';
      $('modalBody').innerHTML = '<div class="textarea-ro" style="max-height:none;white-space:pre-wrap">' + esc(A.helpText()) + '</div>';
      $('modalFoot').innerHTML = '<button class="btn-mini" id="modalCancel">关闭</button>';
      $('modal').classList.remove('hidden'); $('modalCancel').onclick = closeModal;
    };
    $('userChip').onclick = function (e) { e.stopPropagation(); $('userMenu').classList.toggle('open'); };
    document.addEventListener('click', function () { $('userMenu').classList.remove('open'); });
    $('btnLogout').onclick = doLogout;
    $('btnSwitchProject').onclick = function () { S.showDashboard(); refreshAll(); toast('在工作台切换或新建项目'); };
    $('btnManageMember').onclick = function () {
      $('modalTitle').textContent = '成员管理';
      var body = $('modalBody');
      body.innerHTML = '<div class="textarea-ro" style="max-height:none">' +
        S.state.accounts.map(function (a) { return '• ' + esc(a.displayName) + '（' + esc(a.username) + ' · ' + S.roleOf(a).name + '）'; }).join('\n') + '</div>' +
        '<label>新增成员显示名</label><input id="newMemberName" placeholder="姓名">' +
        '<label>角色</label><select id="newMemberRole">' + S.ROLES.map(function (r) { return '<option value="' + r.id + '">' + r.name + '</option>'; }).join('') + '</select>' +
        '<p class="form-note">新成员默认密码 admin123，可在各自浏览器登录后修改（演示版）。</p>';
      $('modalFoot').innerHTML = '<button class="btn-mini" id="modalCancel">关闭</button><button class="btn-mini" id="memberOk" style="background:var(--brand);color:#fff;border-color:var(--brand)">添加</button>';
      $('modal').classList.remove('hidden');
      $('modalCancel').onclick = closeModal;
      $('memberOk').onclick = function () {
        var n = $('newMemberName').value.trim(); if (!n) { toast('请输入姓名'); return; }
        S.addMember(n, $('newMemberRole').value); closeModal(); refreshAll(); toast('已添加成员');
      };
    };
    $('projectSelect').onchange = function () { S.selectProject(this.value); S.showDashboard(); refreshAll(); };
    $('btnExport').onclick = doExport;
    $('btnImport').onclick = function () { $('fileInput').click(); };
    $('fileInput').onchange = function () {
      var f = this.files[0]; if (!f) return;
      var rd = new FileReader();
      rd.onload = function () { try { var n = S.importBundle(rd.result); refreshAll(); toast('导入成功，现有 ' + n + ' 个项目'); } catch (e) { toast('导入失败：' + e.message); } };
      rd.readAsText(f); this.value = '';
    };
    $('docInput').onchange = function () {
      var mode = this.dataset.mode || 'file', name = this.dataset.name || '';
      if (this.files.length) handleDocFiles(this.files, mode, name);
      this.value = '';
    };
    $('modalClose').onclick = closeModal;
    $('modal').onclick = function (e) { if (e.target === $('modal')) closeModal(); };
  }

  function refreshAll() {
    if (!S.currentUser()) return;
    refreshTopbar(); refreshModules();
    var dash = S.state.view === 'dashboard' || !S.currentProject();
    $('dashboardView').classList.toggle('hidden', !dash);
    $('moduleView').classList.toggle('hidden', dash);
    if (dash) refreshDashboard();
    else {
      refreshModuleHead(); refreshSourceTabs(); refreshSources(); refreshActions();
      refreshOps(); refreshScore(); refreshData();
    }
  }

  bind(); refreshSourceTabs(); refreshSourceForm(); initAuth();
})(window);
