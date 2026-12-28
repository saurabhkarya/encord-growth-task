/* Overview: tiles, judgement calls, Monday view, heat. Everything comes from data files. */
(function () {
  var E = window.ENC, T = window.TRACK, esc = E.esc;
  // How I would run the Monday check-in. Zeros until week 1; notes.json "monday" can replace them.
  var MONDAY = [
    'Target accounts that know us',
    'Target accounts in pipeline',
    'Pilots started',
    'Team deals that went upstairs',
    'New proof published'
  ];

  Promise.all([E.load('companies.json'), E.load('notes.json')]).then(function (r) {
    var notes = r[1].ok && r[1].data ? r[1].data : {};
    var verified = Array.isArray(notes.verified_ids) ? notes.verified_ids : [];
    var companies = E.arr(r[0]);
    var byId = {};
    companies.forEach(function (c) { byId[c.id] = c; });
    var picks = E.picksFrom(companies);
    var idx = T.acctIdx(picks);
    function nameOf(id) { return byId[id] ? byId[id].name : id; }
    function acctUrl(id) { return E.page('account.html?a=' + encodeURIComponent(id)); }

    /* ---------- since the research was finished: dated changes, newest first ---------- */
    Promise.all([E.load('updates.json'), E.load('events.json')].concat(picks.map(function (p) { return E.load('signals/' + p + '.json'); }))).then(function (u) {
      var since = E.fmtDate(E.C.RESEARCHED), today = E.todayUTC(), items = [], seen = {};
      function add(x) { var k = x.url || x.title; if (seen[k]) return; seen[k] = 1; items.push(x); }
      (u[0].ok && Array.isArray(u[0].data.items) ? u[0].data.items : []).forEach(add);
      u.slice(2).forEach(function (r, i) { E.arr(r).filter(E.isNew).forEach(function (x) { add(Object.assign({ account: picks[i] }, x)); }); });
      E.arr(u[1]).forEach(function (ev) {
        var end = E.parseDate(ev.end || ev.start);
        if (end && end < today && end > E.parseDate(E.C.RESEARCHED)) add({ date: ev.end || ev.start, title: ev.name + ' is over', detail: ev.outcome || '', type: 'event', url: ev.outcome_url || ev.url });
      });
      items = items.filter(function (x) { return !E.parseDate(x.date) || E.parseDate(x.date) <= today; }).sort(E.byNewest);
      document.getElementById('since').innerHTML = items.length ?
        '<h2>New since ' + since + '</h2><div class="card"><ul class="news since">' + items.map(function (x) {
          var t = x.url ? '<a href="' + esc(E.safeUrl(x.url)) + '"' + (E.isExternal(x.url) ? ' rel="noopener"' : '') + '>' + esc(x.title) + '</a>' : esc(x.title);
          return '<li><div class="nw-top"><span class="nw-d mono">' + (E.parseDate(x.date) ? E.fmtDate(x.date).replace(/, \d{4}$/, '') : 'Undated') + '</span>' +
            (x.account ? '<b>' + esc(nameOf(x.account)) + '</b>' : '') + (x.type ? E.sigTag(x.type) : '') + '</div><div class="nw-t">' + t + '</div>' +
            (x.detail ? '<div class="muted">' + esc(x.detail) + '</div>' : '') +
            (x.changes ? '<div><b>What it changes:</b> ' + esc(x.changes) + '</div>' : '') + '</li>';
        }).join('') + '</ul></div>' :
        '<p class="muted since-none">Researched up to ' + since + '. Anything that happens after that is added here and marked New.</p>';
    });

    Promise.all(picks.map(function (p) { return E.load('accounts/' + p + '.json'); })).then(function (ar) {
      var accts = {};
      ar.forEach(function (x, i) { if (x.ok && x.data) accts[picks[i]] = x.data; });

      /* ---------- tiles ---------- */
      var tiles = document.getElementById('tiles');
      if (!companies.length) {
        tiles.innerHTML = E.notLoaded('companies.json');
      } else {
        // Every card has the same slots, so the rows line up across cards. A slot no card uses is left out.
        var roleOf = function (id) { return (accts[id] || {}).portfolio_role || (byId[id] || {}).portfolio_role; };
        var planOf = function (id) { return T.planFields(accts[id] || {}, ['stage', 'next_action', 'owner']); };
        var hasRole = picks.some(roleOf), hasPlan = picks.some(function (id) { return planOf(id).length; });
        var slots = 9 + (hasRole ? 1 : 0) + (hasPlan ? 1 : 0);
        tiles.innerHTML = '<div class="tiles" style="--slots:' + slots + '">' + picks.map(function (id, i) {
          var c = byId[id];
          if (!c) return '<div class="card tile"><div class="rank">' + (i + 1) + '</div>' + E.notLoaded(id + ' in companies.json') + '</div>';
          var s = E.score(c.scores);
          var sig = c.top_signal || {};
          var role = roleOf(id), plan = planOf(id);
          var type = E.topSignalType(sig);
          return '<article class="card tile' + (i === 0 ? ' is-top' : '') + '" data-id="' + esc(c.id) + '">' +
            '<div class="rank" title="' + esc(c.pocket || c.lane || '') + '">' + String(i + 1).padStart(2, '0') + (c.pocket || c.lane ? ' · ' + esc(c.pocket || c.lane) : '') + '</div>' +
            '<h3><a href="' + acctUrl(c.id) + '">' + esc(c.name) + '</a></h3>' +
            (hasRole ? '<div class="portfolio">' + esc(role || '') + '</div>' : '') +
            '<div class="line">' + esc(c.one_line || '') + '</div>' +
            (hasPlan ? '<div' + (plan.length ? ' class="tile-plan"' : '') + '>' + plan.map(function (f) { return '<div><b>' + esc(f.label) + '</b>' + f.html + '</div>'; }).join('') + '</div>' : '') +
            '<div class="scorebox"><span class="big num">' + s.toFixed(0) + '</span><span class="of">/ 100 rubric</span>' + (verified.indexOf(c.id) >= 0 ? '<span class="live" title="Checked live">✓</span>' : '') + '</div>' +
            E.stackBar(c.scores, null, { big: true }) +
            '<div class="sig-label' + (type ? ' sig-' + type : '') + '"><span>Top signal' + (type ? ': ' + E.SIG[type] : '') + '</span><span class="sig-date">' + (sig.date ? E.fmtDate(sig.date).replace(/, \d{4}$/, '') : '') + '</span></div>' +
            '<div class="sig-text">' + esc(sig.text || 'none recorded') + '</div>' +
            '<div class="sig-src">' + (sig.url ? E.src(sig.url) : '') + '</div>' +
            '<a class="open" href="' + acctUrl(c.id) + '">Open account →</a>' +
            '</article>';
        }).join('') + '</div><div style="margin-top:12px">' + E.legend() + '</div>';
      }

      /* ---------- judgement calls: any pick that an unpicked company outscores ---------- */
      var jc = document.getElementById('calls');
      var explicit = Array.isArray(notes.judgement_calls) ? notes.judgement_calls : [];
      var others = companies.filter(function (c) { return picks.indexOf(c.id) < 0; })
        .map(function (c) { return { c: c, s: E.score(c.scores) }; });
      var rows = [];
      picks.forEach(function (p) {
        if (!byId[p]) return;
        var ps = E.score(byId[p].scores);
        var above = others.filter(function (x) { return x.s > ps; }).sort(function (a, b) { return b.s - a.s; });
        if (!above.length) return;
        var ex = explicit.filter(function (j) { return j.pick === p; })[0];
        var over = ex && ex.over && byId[ex.over] ? { c: byId[ex.over], s: E.score(byId[ex.over].scores) } : above[0];
        var shown = ex && ex.over && byId[ex.over] ? [over] : above.slice(0, 2);
        rows.push('<div class="call"><span class="vs"><a href="' + acctUrl(p) + '">' + esc(nameOf(p)) + '</a> <b class="num">' + ps.toFixed(0) + '</b> picked over ' +
          shown.map(function (o) { return '<a href="' + E.page('scoreboard.html?focus=' + encodeURIComponent(o.c.id)) + '">' + esc(E.shortName(o.c.name)) + '</a> <span class="num">' + o.s.toFixed(0) + '</span>'; }).join(', ') +
          (above.length > shown.length ? ' <span class="muted">and ' + (above.length - shown.length) + (above.length - shown.length === 1 ? ' other' : ' others') + '</span>' : '') + '</span>' +
          (ex && ex.reason ? '<span>' + esc(ex.reason) + '</span>' : '<span></span>') + '</div>');
      });
      jc.innerHTML = rows.length ? '<details class="section calls-box"><summary>Judgement calls <span class="num">' + rows.length + '</span></summary><div class="card calls">' + rows.join('') + '</div></details>' : '';

      /* ---------- Monday view ---------- */
      var mv = Array.isArray(notes.monday) && notes.monday.length ? notes.monday : MONDAY.map(function (l) { return { label: l, value: 0 }; });
      E.load('changes.json').then(function (cr) {
        var ch = cr.ok && cr.data && Array.isArray(cr.data.items) ? cr.data.items.slice() : [];
        ch = ch.filter(function (x) { return E.parseDate(x.date); }).sort(E.byNewest);
        document.getElementById('monday').innerHTML = '<div class="panel-dark"><h2><span class="dot-live" aria-hidden="true"></span>Monday view</h2>' +
          '<div class="pd-sub">Starts week 1</div>' +
          '<div class="monday">' + mv.map(function (m) {
            return '<div><div class="n num">' + esc(m.value != null ? m.value : 0) + '</div><div class="l">' + esc(m.label) + '</div></div>';
          }).join('') + '</div>' +
          '<div class="monday-cols"><div><h3>Next action per account</h3><ul>' + picks.map(function (p) {
            var na = T.planFields(accts[p], ['next_action'])[0];
            return '<li><span class="swatch acc-' + idx[p] + '"></span><a href="' + acctUrl(p) + '">' + esc(nameOf(p)) + '</a> · ' + (na ? na.html : '<span class="muted">set in week 1</span>') + '</li>';
          }).join('') + '</ul></div>' +
          '<div><h3>Newest signals</h3>' + (ch.length ? '<ul>' + ch.slice(0, 5).map(function (x) {
            var t = x.url ? '<a href="' + esc(E.safeUrl(x.url)) + '"' + (E.isExternal(x.url) ? ' rel="noopener"' : '') + '>' + esc(x.title) + '</a>' : esc(x.title);
            return '<li><span class="d">' + E.fmtDate(x.date).replace(/, \d{4}$/, '') + '</span>' + esc(nameOf(x.account)) + ' · ' + t + '</li>';
          }).join('') + '</ul>' : '<p class="muted">Not loaded yet.</p>') +
          '<p style="margin:10px 0 0"><a href="' + E.page('signals.html') + '">All signals →</a></p></div></div></div>';
      });

      /* ---------- signal strength (below the Monday view, not a headline) ---------- */
      E.load('heat.json').then(function (hr) {
        var acc = hr.ok && hr.data && Array.isArray(hr.data.accounts) ? hr.data.accounts : [];
        var el = document.getElementById('strength');
        if (!acc.length) { el.innerHTML = '<h2>Heat</h2>' + E.notLoaded('heat.json'); return; }
        el.innerHTML = '<h2>Heat</h2>' +
          '<div class="card strength">' + picks.map(function (p) {
            var h = acc.filter(function (x) { return x.slug === p; })[0];
            if (!h) return '<div><span class="swatch acc-' + idx[p] + '"></span>' + esc(nameOf(p)) + ' <span class="muted">not loaded yet</span></div>';
            var vals = (h.trend || []).slice().sort(function (a, b) { return String(a.date).localeCompare(String(b.date)); }).map(function (x) { return Number(x.heat); });
            return '<div><span class="swatch acc-' + idx[p] + '"></span><span class="sn">' + esc(nameOf(p)) + '</span><span class="hn num">' + Math.round(Number(h.heat) || 0) + '</span>' +
              T.sparkline(vals, { w: 110, h: 26, min: 0, max: 100, cls: 'spark-' + idx[p], label: nameOf(p) + ' heat, last 90 days' }) + '</div>';
          }).join('') + '<a class="muted" href="' + E.page('signals.html#s-heat') + '">Last 90 days →</a></div>';
      });
    });

  });
})();
