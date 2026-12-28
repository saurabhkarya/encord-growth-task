/* Signal tracking renderers shared by Overview, Signals, Account and Events pages. */
(function () {
  var E = window.ENC, esc = E.esc;

  function acctIdx(picks) {
    var m = {};
    picks.forEach(function (p, i) { m[p] = (i % 3) + 1; });
    return m;
  }
  function relTime(iso) {
    if (!iso) return 'not checked yet';
    var d = new Date(iso);
    if (isNaN(d)) return esc(iso);
    return E.fmtDate(d.toISOString().slice(0, 10));
  }
  // Highlight matched terms inside already-escaped text.
  function highlight(text, terms) {
    var out = esc(text || '');
    (terms || []).filter(Boolean).sort(function (a, b) { return b.length - a.length; }).forEach(function (t) {
      var re = new RegExp('(' + esc(t).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')', 'gi');
      out = out.replace(re, '<mark>$1</mark>');
    });
    return out;
  }
  // Turn bare URLs in plain text into links (text is escaped first).
  function linkify(text) {
    var parts = String(text || '').split(/(https?:\/\/[^\s),;]+)/g);
    return parts.map(function (p, i) { return i % 2 ? E.src(p) : esc(p); }).join('');
  }

  /* ---------- sparkline ---------- */
  function sparkline(values, opts) {
    opts = opts || {};
    var w = opts.w || 160, h = opts.h || 36, pad = 3;
    var vals = values.filter(function (v) { return isFinite(v); });
    if (vals.length < 2) return '';
    var min = opts.min != null ? opts.min : Math.min.apply(null, vals);
    var max = opts.max != null ? opts.max : Math.max.apply(null, vals);
    if (max === min) { max = min + 1; }
    var pts = vals.map(function (v, i) {
      var x = pad + i * (w - 2 * pad) / (vals.length - 1);
      var y = h - pad - (v - min) / (max - min) * (h - 2 * pad);
      return [x, y];
    });
    var line = pts.map(function (p, i) { return (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1); }).join(' ');
    var area = line + ' L' + pts[pts.length - 1][0].toFixed(1) + ' ' + (h - pad) + ' L' + pts[0][0].toFixed(1) + ' ' + (h - pad) + ' Z';
    var last = pts[pts.length - 1];
    var cls = opts.cls || 'spark-1';
    return '<svg class="spark ' + cls + '" viewBox="0 0 ' + w + ' ' + h + '" width="' + w + '" height="' + h + '" role="img" aria-label="' + esc(opts.label || 'trend') + '">' +
      (opts.area === false ? '' : '<path class="sa" d="' + area + '"/>') +
      '<path class="sl" d="' + line + '"/><circle class="sd" cx="' + last[0].toFixed(1) + '" cy="' + last[1].toFixed(1) + '" r="2.6"/></svg>';
  }

  /* ---------- heat ---------- */
  var PARTS = [['jobs', 'Jobs'], ['launches', 'Launches'], ['people', 'People'], ['social', 'Social'], ['news', 'News']];
  function heatBlock(h, name, idx, opts) {
    opts = opts || {};
    if (!h) return '<div class="state">Heat not loaded yet.</div>';
    var trend = Array.isArray(h.trend) ? h.trend.slice().sort(function (a, b) { return String(a.date).localeCompare(String(b.date)); }) : [];
    var vals = trend.map(function (t) { return Number(t.heat); });
    var first = vals.length ? vals[0] : null;
    var delta = first != null ? Math.round(h.heat - first) : null;
    var parts = h.parts || {};
    var ptotal = PARTS.reduce(function (a, p) { return a + (Number(parts[p[0]]) || 0); }, 0);
    var html = '<div class="heat">' +
      (opts.compact || opts.noName ? '' : '<div class="heat-name"><span class="swatch acc-' + idx + '"></span>' + esc(name) + '</div>') +
      '<div class="heat-row"><div><span class="heat-n num">' + Math.round(Number(h.heat) || 0) + '</span><span class="muted"> / 100</span>' +
      (delta != null ? '<div class="heat-d ' + (delta > 0 ? 'up' : delta < 0 ? 'down' : '') + '">' + (delta > 0 ? '+' : '') + delta + ' in ' + (trend.length ? daysSpan(trend) : 90) + ' days</div>' : '') + '</div>' +
      sparkline(vals, { w: opts.compact ? 120 : 150, h: 40, min: 0, max: 100, cls: 'spark-' + idx, label: name + ' heat, last 90 days' }) + '</div>';
    if (!opts.compact) {
      html += '<div class="parts">' + PARTS.map(function (p) {
        var v = Number(parts[p[0]]) || 0;
        return '<div class="part"><span class="pl">' + p[1] + '</span><span class="pbar"><i style="width:' + (ptotal ? (v / Math.max(ptotal, 1) * 100).toFixed(1) : 0) + '%" class="acc-' + idx + '"></i></span><span class="pv num">' + Math.round(v) + '</span></div>';
      }).join('') + '</div>';
    }
    if (h.newest && h.newest.title && E.parseDate(h.newest.date)) {
      html += '<div class="heat-new"><span class="muted">Newest · ' + E.fmtDate(h.newest.date) + '</span><br>' + esc(h.newest.title) + (h.newest.url ? ' ' + E.src(h.newest.url) : '') + '</div>';
    }
    return html + '</div>';
  }
  function daysSpan(trend) {
    var a = E.parseDate(trend[0].date), b = E.parseDate(trend[trend.length - 1].date);
    return a && b ? Math.round((b - a) / 86400000) : 90;
  }

  /* ---------- jobs ---------- */
  function jobsBlock(j, name, idx, opts) {
    opts = opts || {};
    if (!j) return '<div class="state">Job tracker not loaded yet.</div>';
    // Board checked by hand: say what was checked instead of showing a count.
    if (j.view === 'manual') return '<div class="jobs"><p>' + esc(j.view_note || '') + '</p><div class="muted jmeta">Checked ' + relTime(j.checked) + (j.board_url ? ' · ' + E.src(j.board_url, 'careers site') : '') + '</div></div>';
    var roles = Array.isArray(j.roles) ? j.roles : [];
    var open = roles.filter(function (r) { return !r.closed; });
    var dataOpen = open.filter(function (r) { return r.is_data_role; })
      .sort(function (a, b) { return (b.is_new ? 1 : 0) - (a.is_new ? 1 : 0) || E.byNewest(a, b); });
    var closed = roles.filter(function (r) { return r.closed; });
    var hist = Array.isArray(j.history) ? j.history.slice().sort(function (a, b) { return String(a.date).localeCompare(String(b.date)); }) : [];
    var html = '<div class="jobs">' +
      (opts.compact ? '' : '<div class="heat-name"><span class="swatch acc-' + idx + '"></span>' + esc(name) + '</div>') +
      '<div class="jstats"><div><span class="jn num">' + (j.open_roles_total != null ? j.open_roles_total : open.length) + '</span><span class="jl">open roles</span>' +
        sparkline(hist.map(function (x) { return Number(x.open_roles_total); }), { w: 110, h: 28, cls: 'spark-mute', area: false, label: 'open roles over time' }) + '</div>' +
      '<div><span class="jn num">' + dataOpen.length + '</span><span class="jl">data roles open</span>' +
        sparkline(hist.map(function (x) { return Number(x.data_roles_open); }), { w: 110, h: 28, min: 0, cls: 'spark-' + idx, area: false, label: 'data roles over time' }) + '</div></div>' +
      '<div class="muted jmeta">Checked ' + relTime(j.checked) + (j.board_url ? ' · ' + E.src(j.board_url, 'jobs board') : '') + '' + '</div>';
    var CAP = opts.cap || 6;
    function roleLi(r) {
      return '<li><div class="jt">' + (r.url ? '<a href="' + esc(E.safeUrl(r.url)) + '"' + (E.isExternal(r.url) ? ' rel="noopener"' : '') + '>' + esc(r.title) + '</a>' : esc(r.title)) +
        (r.is_new ? ' <span class="tag tag-new">new</span>' : '') + '</div>' +
        '<div class="jm">' + esc([r.team, r.location].filter(Boolean).join(' · ')) + ' · ' + (E.parseDate(r.date) ? 'posted ' + E.fmtDate(r.date) : 'undated') + '</div>' +
        ((r.matched_terms || []).length ? '<div class="terms">' + r.matched_terms.map(function (t) { return '<span class="term">' + esc(t) + '</span>'; }).join('') + '</div>' : '') + '</li>';
    }
    html += dataOpen.length ? '<ul class="jlist">' + dataOpen.slice(0, CAP).map(roleLi).join('') + '</ul>' +
      (dataOpen.length > CAP ? '<details class="closed"><summary>' + (dataOpen.length - CAP) + ' more data role' + (dataOpen.length - CAP > 1 ? 's' : '') + '</summary><ul class="jlist">' + dataOpen.slice(CAP).map(roleLi).join('') + '</ul></details>' : '')
      : '<p class="muted" style="margin:10px 0 0">No data roles open right now.</p>';
    if (closed.length) {
      html += '<details class="closed"><summary>' + closed.length + ' closed role' + (closed.length > 1 ? 's' : '') + '</summary><ul class="jlist">' + closed.map(function (r) {
        return '<li><div class="jt"><s>' + esc(r.title) + '</s></div><div class="jm">' + (E.parseDate(r.date) ? 'posted ' + E.fmtDate(r.date) : 'undated') + ' · last seen ' + E.fmtDate(r.last_seen) + '</div></li>';
      }).join('') + '</ul></details>';
    }
    return html + '</div>';
  }

  /* ---------- X feed ---------- */
  function xColumn(x, name, idx) {
    var head = '<div class="heat-name"><span class="swatch acc-' + idx + '"></span>' + esc(name) + '</div>';
    var posts = x && Array.isArray(x.posts) ? x.posts.slice() : [];
    var signedOut = x && x.status && /signed out/i.test(String(x.status));
    if (!x || signedOut || !posts.length) {
      return head + '<div class="state">Feed not connected yet.' + (x && x.checked ? ' <span class="muted">Last try ' + relTime(x.checked) + '.</span>' : '') + '</div>';
    }
    posts.sort(function (a, b) { return (b.is_buying_map ? 1 : 0) - (a.is_buying_map ? 1 : 0) || String(b.date).localeCompare(String(a.date)); });
    return head + '<ul class="xlist">' + posts.map(function (p) {
      return '<li><div class="xa"><b>' + esc(p.author_name || p.author_handle) + '</b> <span class="muted">@' + esc(p.author_handle || '') + '</span>' +
        (p.is_company ? ' <span class="tag">company</span>' : '') + (p.is_buying_map ? ' <span class="tag tag-map">on buying map</span>' : '') + '</div>' +
        '<div class="xt">' + highlight(p.text_short, p.matched_terms) + '</div>' +
        '<div class="xm">' + E.fmtDate(p.date) + (p.url ? ' · ' + E.src(p.url, 'open post') : '') + '</div></li>';
    }).join('') + '</ul><div class="muted jmeta">Checked ' + relTime(x.checked) + '</div>';
  }

  /* ---------- rivals ---------- */
  var RISK_ORDER = { high: 3, medium: 2, low: 1, 'none found': 0 };
  function rivalModel(rows) {
    var cols = [], cells = {};
    rows.forEach(function (r, i) {
      String(r.rival || '').split(/\s*,\s*/).filter(Boolean).forEach(function (name) {
        if (cols.indexOf(name) < 0) cols.push(name);
        var k = r.account + '||' + name;
        var prev = cells[k];
        if (!prev || (RISK_ORDER[r.risk] || 0) > (RISK_ORDER[prev.risk] || 0)) cells[k] = Object.assign({ _i: i }, r);
      });
    });
    // In-house first, then by how many accounts carry a real risk.
    cols.sort(function (a, b) {
      if (/in-house/i.test(a)) return -1;
      if (/in-house/i.test(b)) return 1;
      return 0;
    });
    return { cols: cols, cells: cells };
  }
  function rivalGrid(rows, accounts, nameOf, idx, gid) {
    if (!rows.length) return '<div class="state">Rival watch not loaded yet.</div>';
    var m = rivalModel(rows);
    if (accounts.length === 1) {
      var a1 = accounts[0];
      return '<table class="rgrid rgrid-v" id="' + gid + '"><tbody>' + m.cols.map(function (c) {
        var cell = m.cells[a1 + '||' + c];
        var r = cell ? String(cell.risk || 'none found') : null;
        return '<tr><th scope="row">' + esc(c) + '</th><td>' + (cell ? '<button type="button" class="risk risk-' + (r === 'none found' ? 'none' : esc(r)) + '" data-r="' + cell._i + '">' + (r === 'none found' ? 'none found' : esc(r)) + '</button>' : '<span class="muted">not checked</span>') + '</td></tr>';
      }).join('') + '</tbody></table><div class="rdetail" id="' + gid + '-d"></div>' +
        '<div class="muted jmeta">Checked ' + E.fmtDate(E.maxDate(rows.map(function (r) { return String(r.checked || '').slice(0, 10); }))) + '</div>';
    }
    var html = '<div class="rgrid-wrap"><table class="rgrid" id="' + gid + '"><thead><tr><th>Account</th>' + m.cols.map(function (c) { return '<th><span>' + esc(c) + '</span></th>'; }).join('') + '</tr></thead><tbody>';
    accounts.forEach(function (a) {
      html += '<tr><th scope="row"><span class="swatch acc-' + idx[a] + '"></span>' + esc(nameOf(a)) + '</th>' + m.cols.map(function (c) {
        var cell = m.cells[a + '||' + c];
        if (!cell) return '<td><span class="risk risk-na" title="not checked">·</span></td>';
        var r = String(cell.risk || 'none found');
        var cls = r === 'none found' ? 'none' : r;
        return '<td><button type="button" class="risk risk-' + esc(cls) + '" data-r="' + cell._i + '" aria-label="' + esc(nameOf(a) + ', ' + c + ': ' + r) + '">' + (r === 'none found' ? 'none' : esc(r)) + '</button></td>';
      }).join('') + '</tr>';
    });
    html += '</tbody></table></div><div class="rdetail" id="' + gid + '-d"></div>';
    var checked = E.maxDate(rows.map(function (r) { return String(r.checked || '').slice(0, 10); }));
    html += '<div class="muted jmeta">Checked ' + E.fmtDate(checked) + ' · <span class="risk risk-high">high</span> <span class="risk risk-medium">medium</span> <span class="risk risk-low">low</span> <span class="risk risk-none">none</span> found</div>';
    return html;
  }
  function bindRivalGrid(gid, rows, nameOf) {
    var t = document.getElementById(gid);
    if (!t) return;
    t.addEventListener('click', function (e) {
      var b = e.target.closest('[data-r]'); if (!b) return;
      t.querySelectorAll('[data-r]').forEach(function (x) { x.classList.toggle('sel', x === b); });
      var r = rows[+b.getAttribute('data-r')];
      document.getElementById(gid + '-d').innerHTML = '<b>' + esc(nameOf(r.account)) + ' · ' + esc(r.rival) + '</b> <span class="risk risk-' + (r.risk === 'none found' ? 'none' : esc(r.risk)) + '">' + esc(r.risk) + '</span>' +
        '<p style="margin:6px 0">' + esc(r.finding || '') + '</p><div class="muted" style="font-size:12.5px">' + (r.date ? 'Dated ' + E.fmtDate(r.date) + ' · ' : '') + (r.url ? E.src(r.url) : '') +
        (r.checked ? '<br>Checked: ' + linkify(r.checked) : '') + '</div>';
    });
  }

  /* ---------- events ---------- */
  var STRONG = { booth: 3, hosting: 3, speaking: 3, exhibiting: 3, 'attended before': 2, likely: 1, unknown: 0 };
  function statusMark(label, status, extra) {
    var s = String(status || 'unknown');
    var lvl = STRONG[s] != null ? STRONG[s] : 0;
    return '<span class="mark lvl-' + lvl + (extra ? ' ' + extra : '') + '" title="' + esc(label + ': ' + s) + '"><b>' + esc(label) + '</b> ' + esc(s) + '</span>';
  }

  /* ---------- changes ---------- */
  function changesStrip(ch, nameOf, idx, limit) {
    var items = ch && Array.isArray(ch.items) ? ch.items.slice() : [];
    if (!items.length) return '<div class="state">What changed: not loaded yet.</div>';
    items.sort(function (a, b) { return String(b.date).localeCompare(String(a.date)); });
    return '<div class="changes">' + items.slice(0, limit || 8).map(function (x) {
      var inner = '<span class="cd mono">' + E.fmtDate(x.date).replace(/, \d{4}$/, '') + '</span><span class="ca"><span class="swatch acc-' + (idx[x.account] || 1) + '"></span>' + esc(nameOf(x.account)) + '</span>' +
        '<span class="ct">' + esc(x.title) + '</span><span class="cy tag">' + esc(x.type || '') + '</span>';
      return x.url ? '<a class="chg" href="' + esc(E.safeUrl(x.url)) + '"' + (E.isExternal(x.url) ? ' rel="noopener"' : '') + '>' + inner + '</a>' : '<div class="chg">' + inner + '</div>';
    }).join('') + '</div><div class="muted jmeta">Updated ' + relTime(ch.updated) + '</div>';
  }


  /* ---------- internal-tool fields (optional account keys; absent = not shown) ---------- */
  var PLAN = [
    ['stage', 'Stage'], ['owner', 'Owner'], ['next_action', 'Next action'],
    ['buyer_location', 'Where the buyer sits'], ['deal_type', 'Deal type'],
    ['first_purchase', 'What they would buy first'], ['expansion_path', 'Expansion path'], ['delivery_check', 'Delivery check']
  ];
  function fmtVal(v) {
    if (v == null || v === '') return '';
    if (Array.isArray(v)) {
      var items = v.map(fmtVal).filter(Boolean);
      return items.length ? '<ol class="vlist">' + items.map(function (x) { return '<li>' + x + '</li>'; }).join('') + '</ol>' : '';
    }
    if (typeof v === 'object') {
      if (v.text || v.action) {
        var t = esc(v.text || v.action);
        if (v.date || v.by) t += ' <span class="muted">by ' + E.fmtDate(v.date || v.by) + '</span>';
        if (v.owner) t += ' <span class="muted">· ' + esc(v.owner) + '</span>';
        if (v.url) t += ' ' + E.src(v.url);
        return t;
      }
      var parts = Object.keys(v).filter(function (k) { return v[k] != null && v[k] !== ''; })
        .map(function (k) { return '<span class="muted">' + esc(k.replace(/_/g, ' ')) + ':</span> ' + fmtVal(v[k]); });
      return parts.join(' · ');
    }
    return esc(String(v));
  }
  function planFields(a, keys) {
    a = a || {};
    var src = Object.assign({}, a.plan || {}, a);
    if (src.owner == null && (src.owner_growth || src.owner_sales)) src.owner = [src.owner_growth && 'Growth: ' + src.owner_growth, src.owner_sales && 'Sales: ' + src.owner_sales].filter(Boolean).join(' · ');
    if (src.next_action != null && typeof src.next_action === 'string' && src.next_date) src.next_action = { text: src.next_action, date: src.next_date };
    return PLAN.filter(function (p) { return !keys || keys.indexOf(p[0]) >= 0; })
      .sort(function (x, y) { return keys ? keys.indexOf(x[0]) - keys.indexOf(y[0]) : 0; })
      .map(function (p) { return { key: p[0], label: p[1], html: fmtVal(src[p[0]]) }; })
      .filter(function (f) { return f.html; });
  }

  window.TRACK = {
    acctIdx: acctIdx, sparkline: sparkline, heatBlock: heatBlock, jobsBlock: jobsBlock, xColumn: xColumn,
    rivalGrid: rivalGrid, bindRivalGrid: bindRivalGrid, statusMark: statusMark, STRONG: STRONG,
    changesStrip: changesStrip, planFields: planFields, PLAN: PLAN, highlight: highlight, linkify: linkify, relTime: relTime
  };
})();
