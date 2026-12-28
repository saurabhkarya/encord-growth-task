/* Account page: one template, account.html?a=<slug>. */
(function () {
  var E = window.ENC, C = E.C, esc = E.esc;
  var slug = new URLSearchParams(location.search).get('a') || '';
  E.ownFooter = true; // this page sets the footer date from the account file

  function list(items, empty) {
    items = Array.isArray(items) ? items.filter(Boolean) : [];
    if (!items.length) return '<p class="muted">' + esc(empty || 'None listed yet.') + '</p>';
    return '<ul>' + items.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>';
  }
  // A named person counts as verified only with a check date in the last 6 months.
  function verifiedPerson(p) { var d = E.daysAgo(p.verified_date); return !!(p.name && d != null && d <= 183); }

  E.load('companies.json').then(function (cr) {
    var companies = E.arr(cr);
    var picks = E.picksFrom(companies);
    var byId = {};
    companies.forEach(function (c) { byId[c.id] = c; });
    if (!slug && picks.length) slug = picks[0];

    document.getElementById('switch').innerHTML = picks.map(function (id) {
      return '<a href="' + E.page('account.html?a=' + encodeURIComponent(id)) + '"' + (id === slug ? ' aria-current="page"' : '') + '>' + esc(byId[id] ? byId[id].name : id) + '</a>';
    }).join('');

    var root = document.getElementById('acct');
    if (!slug) { root.innerHTML = E.notLoaded('An account'); E.setFooterDate(null); return; }

    Promise.all([E.load('accounts/' + slug + '.json'), E.load('signals/' + slug + '.json')]).then(function (r) {
      var a = r[0].ok ? r[0].data : null;
      var sigs = E.arr(r[1]);
      var co = byId[slug];
      if (!a) {
        document.title = (co ? co.name : slug) + ' · Encord Growth';
        E.setFooterDate(E.maxDate(sigs.map(function (x) { return x.added; })));
        root.innerHTML = '<h1>' + esc(co ? co.name : slug) + '</h1>' + (co ? '<p class="muted" style="margin-top:6px">' + esc(co.one_line || '') + '</p>' : '') +
          '<div style="margin-top:16px">' + E.notLoaded('accounts/' + slug + '.json') + '</div>' +
          (sigs.length ? '<section class="section"><h2>Signals</h2><div class="card">' + timeline(sigs) + '</div></section>' : '');
        return;
      }
      document.title = a.name + ' · Encord Growth';
      E.setFooterDate(a.last_checked);
      var scores = a.scores || (co && co.scores) || {};
      var evidence = a.evidence || (co && co.evidence) || {};
      var s = E.score(scores);
      var rank = picks.indexOf(slug) + 1;
      var sites = Array.isArray(a.east_coast_sites) ? a.east_coast_sites : (a.east_coast_sites ? [a.east_coast_sites] : []);

      var T = window.TRACK;
      var html = '';
      // Header
      html += '<div class="acct-head"><div>' +
        '<div class="eyebrow">' + (rank ? 'Account ' + rank + ' of ' + picks.length : 'Account') + (co && co.lane ? ' · ' + esc(co.lane) : '') + '</div>' +
        '<h1 style="margin-top:6px">' + esc(a.name) + '</h1>' +
        '<div class="line">' + esc(a.one_line || '') + '</div>' +
        ((a.portfolio_role || (co && co.portfolio_role)) ? '<div class="portfolio">' + esc(a.portfolio_role || co.portfolio_role) + '</div>' : '') +
        '<div id="rival-alert"></div>' +
        '<div class="meta">' +
          '<span class="tag">Last checked · ' + E.fmtDate(a.last_checked) + '</span></div>' +
        '<dl class="kv sites">' + (a.hq ? '<dt>HQ</dt><dd>' + esc(a.hq) + '</dd>' : '') +
        (sites.length ? '<dt>East Coast sites</dt><dd><ul>' + sites.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul></dd>' : '') + '</dl>' +
        '</div>' +
        '<div class="card scorecard"><div class="eyebrow">Rubric score</div>' +
        '<div><span class="big num">' + s.toFixed(0) + '</span> <span class="of">/ 100</span></div>' +
        '<div style="margin:10px 0 6px">' + E.stackBar(scores, null, { big: true }) + '</div>' +
        '<div class="muted" style="font-size:12.5px">' + (rank ? 'Target account' : E.band(s)) + ' · ' +
        '<a href="' + E.page('scoreboard.html?focus=' + encodeURIComponent(slug)) + '">see on scoreboard</a></div></div></div>';

      // Internal-tool fields: each shows only when the account file has it.
      var top = T.planFields(a, ['stage', 'owner', 'next_action', 'deal_type', 'buyer_location']);
      if (top.length) html += '<section class="section"><div class="plan">' + top.map(function (f) {
        return '<div><span class="k">' + esc(f.label) + '</span><span class="v">' + f.html + '</span></div>';
      }).join('') + '</div></section>';

      var map = (Array.isArray(a.buying_map) ? a.buying_map : []).slice().sort(function (x, y) { return (x.order || 99) - (y.order || 99); });
      var steps = (Array.isArray(a.opening_steps) ? a.opening_steps : []).filter(function (x) { return x && x.action; });

      // Opening play (+ optional "joins existing" / "new" tag)
      var play = a.opening_play || a.first_move;
      var playTag = a.opening_play_type || a.first_move_type;
      html += '<section class="section"><div class="card firstmove"><h2>Opening play' + (playTag ? ' <span class="tag ' + (/exist/i.test(playTag) ? 'tag-existing' : '') + '">' + esc(playTag) + '</span>' : '') + '</h2>' + (steps.length ? stepList(steps, map) : '<p>' + esc(play || 'Not set yet.') + '</p>') + '</div></section>';

      var buys = T.planFields(a, ['first_purchase', 'expansion_path', 'delivery_check']);
      if (buys.length) html += '<section class="section"><div class="card buys"><h2>What they would buy</h2><dl class="kv">' + buys.map(function (f) {
        return '<dt>' + esc(f.label) + '</dt><dd>' + f.html + '</dd>';
      }).join('') + '</dl></div></section>';

      // Who to prioritise (buying map)
      html += '<section class="section"><h2>Who to prioritise</h2>' + (map.length ? '<div class="map">' + map.map(function (p, i) {
        var rt = E.ROLES[p.role_type] ? p.role_type : '';
        return '<div class="who" id="bm-' + i + '" data-i="' + i + '"><div class="ord"><span>' + (p.order || i + 1) + '</span>' +
          (rt ? '<span class="role role-' + rt + '">' + E.ROLES[rt] + '</span>' : '<span class="tag">' + esc(p.role_type || 'role') + '</span>') + '</div>' +
          '<div class="nm">' + (p.name ? esc(p.name) : '<span class="muted">Name not listed</span>') + ' ' +
            (verifiedPerson(p) ? '' : '<span class="tag tag-unverified">not verified</span>') + '</div>' +
          '<div class="ti">' + esc(p.title || '') + '</div>' +
          '<div class="why">' + esc(p.why || '') + '</div>' +
          '<div class="path-slot"></div>' +
          '<div class="ft">' + (p.source_url ? E.src(p.source_url) : '<span>no source</span>') +
            (p.verified_date ? '<span>checked ' + E.fmtDate(p.verified_date) + '</span>' : '') + '</div></div>';
      }).join('') + '</div>' : E.notLoaded('Who to prioritise')) + '</section>';

      // Tracking: heat, data jobs, rival row, next events (filled after render)
      html += '<section class="section grid grid-2"><div class="card"><h2>Heat</h2><div id="t-heat"><div class="muted">Loading</div></div></div>' +
        '<div class="card"><h2>Data jobs</h2><div id="t-jobs"><div class="muted">Loading</div></div></div></section>' +
        '<section class="section grid grid-2"><div class="card"><h2>Rival watch</h2><div id="t-rivals"></div></div>' +
        '<div class="card"><h2>Next events</h2><div id="t-events"></div></div></section>';

      // What they build
      html += '<section class="section grid grid-2">' +
        '<div class="card"><h2>What they build</h2><p>' + esc(a.what_they_build || 'Not listed yet.') + '</p></div>' +
        '<div class="card"><h2>Data they work with</h2><p>' + esc(a.data_they_work_with || 'Not listed yet.') + '</p></div></section>';

      // Their words beside Encord's proof
      var words = Array.isArray(a.their_words) ? a.their_words : [];
      var pr = a.encord_proof || {};
      html += '<section class="section grid grid-2">' +
        '<div class="card"><h2>In their words</h2>' + (words.length ? '<div class="words">' + words.map(function (w) {
          return '<div class="word"><div class="q' + (w.is_quote ? ' quote' : '') + '">' + esc(w.text) + '</div>' +
            '<div class="by">' + (w.is_quote ? '' : '<span class="tag">paraphrase</span> ') + esc([w.who, w.title].filter(Boolean).join(', ')) +
            (w.date ? ' · ' + E.fmtDate(w.date) : '') + (w.url ? ' · ' + E.src(w.url) : '') + '</div></div>';
        }).join('') + '</div>' : '<p class="muted">None listed yet.</p>') + '</div>' +
        '<div class="card proof"><h2>Encord’s proof to point to</h2>' + (pr.story ? '<div class="story">' + esc(pr.story) + '</div>' +
          (pr.numbers ? '<div class="numbers' + (String(pr.numbers).length > 70 ? ' long' : '') + '">' + esc(pr.numbers) + '</div>' : '') +
          (pr.why_it_transfers ? '<p>' + esc(pr.why_it_transfers) + '</p>' : '') +
          (pr.url ? E.src(pr.url) : '') : '<p class="muted">Not listed yet.</p>') + '</div></section>';

      // Why it fits + scores
      html += '<section class="section grid grid-2"><div class="card"><h2>Why it fits</h2>' + list(a.why_fit) + '</div>' +
        '<div class="card"><h2>Score evidence</h2><div class="ev">' + C.CRITERIA.map(function (c) {
          return '<span class="k"><i class="seg-' + c.key + '"></i>' + esc(c.label) + '</span><span class="s">' +
            esc(scores[c.key] != null ? scores[c.key] : '–') + '/' + c.max + '</span><span class="e">' + esc(evidence[c.key] || '') + '</span>';
        }).join('') + '</div></div></section>';

      // Risks + open questions
      html += '<section class="section grid grid-2"><div class="card"><h2>Risks</h2>' + list(a.risks) + '</div>' +
        '<div class="card"><h2>Open questions</h2>' + list(a.open_questions) + '</div></section>';

      // Signals
      html += '<section class="section"><h2>Signals · ' + sigs.length + '</h2><div class="card">' +
        (sigs.length ? timeline(sigs) : E.notLoaded('signals/' + slug + '.json')) +
        '</div></section>';

      root.innerHTML = html;
      tracking(slug, co ? co.name : a.name, picks, byId);
      paths(slug, map);
    });
  });

  function tracking(slug, name, picks, byId) {
    var T = window.TRACK;
    var idx = T.acctIdx(picks);
    var i = idx[slug] || 1;
    function nameOf(id) { return byId[id] ? byId[id].name : id; }
    E.load('heat.json').then(function (r) {
      var h = r.ok && Array.isArray(r.data.accounts) ? r.data.accounts.filter(function (x) { return x.slug === slug; })[0] : null;
      document.getElementById('t-heat').innerHTML = h ? T.heatBlock(h, name, i, { noName: true }) : E.notLoaded('heat.json');
    });
    E.load('jobs/' + slug + '.json').then(function (r) {
      document.getElementById('t-jobs').innerHTML = r.ok ? T.jobsBlock(r.data, name, i, { compact: true }) : E.notLoaded('jobs/' + slug + '.json');
    });
    E.load('rivals.json').then(function (r) {
      var rows = E.arr(r).filter(function (x) { return x.account === slug; });
      var high = rows.filter(function (x) { return String(x.risk).toLowerCase() === 'high'; });
      var ra = document.getElementById('rival-alert');
      if (ra && high.length) ra.innerHTML = high.map(function (x) {
        return '<div class="rival-alert"><span class="risk risk-high">Rival check: high</span><b>' + esc(x.rival) + '</b><span>' + esc(x.finding || '') + '</span>' +
          (x.date ? '<span class="muted">' + E.fmtDate(x.date) + '</span>' : '') + (x.url ? E.src(x.url) : '') + '<a href="#t-rivals">Rival watch</a></div>';
      }).join('');
      document.getElementById('t-rivals').innerHTML = rows.length ? T.rivalGrid(rows, [slug], nameOf, idx, 'rg-acct') : E.notLoaded('rivals.json');
      T.bindRivalGrid('rg-acct', rows, nameOf);
    });
    E.load('events.json').then(function (r) {
      var today = E.todayUTC();
      var evs = E.arr(r).filter(function (e) { var d = E.parseDate(e.end || e.start); return d && d >= today; })
        .sort(function (a, b) { return String(a.start).localeCompare(String(b.start)); });
      var el = document.getElementById('t-events');
      if (!evs.length) { el.innerHTML = E.notLoaded('events.json'); return; }
      // Events where this account has any sign first, then the rest, up to five.
      var mine = function (e) { var a = (e.accounts || []).filter(function (x) { return x.slug === slug; })[0]; return a ? a.status : 'unknown'; };
      var withSign = evs.filter(function (e) { return mine(e) !== 'unknown'; });
      var list = withSign.concat(evs.filter(function (e) { return mine(e) === 'unknown'; })).slice(0, 5)
        .sort(function (a, b) { return String(a.start).localeCompare(String(b.start)); });
      el.innerHTML = '<ul class="evlist">' + list.map(function (e) {
        return '<li><span class="mono muted">' + E.fmtDate(e.start).replace(/, \d{4}$/, '') + '</span><div><div>' + (e.url ? E.src(e.url, e.name) : esc(e.name)) + ' <span class="muted">' + esc(e.city || '') + '</span></div>' +
          '<div class="ev-marks">' + T.statusMark('Encord', (e.encord || {}).status) + T.statusMark((byId[slug] && byId[slug].short_name) || E.shortName(name), mine(e)) + '</div></div></li>';
      }).join('') + '</ul><p style="margin:8px 0 0"><a href="' + E.page('events.html') + '">All events →</a></p>';
    });
  }

  // Index of a step's target on the buying map: by name, or by title when the person is not named. -1 if absent.
  function rowOf(map, st) {
    var n = String(st.target || '').toLowerCase(), t = String(st.target_title || '').toLowerCase();
    for (var i = 0; i < map.length; i++) {
      if (n ? String(map[i].name || '').toLowerCase() === n : t && !map[i].name && String(map[i].title || '').toLowerCase() === t) return i;
    }
    return -1;
  }
  function stepList(steps, map) {
    return '<ol class="steps">' + steps.map(function (st, i) {
      var r = rowOf(map, st);
      // An unnamed seat shows its title without the bracketed detail.
      var who = st.target || String(st.target_title || '').replace(/\s*\(.*$/, '');
      return '<li><span class="st-n num">' + esc(st.n || i + 1) + '</span>' +
        '<div class="st-main"><div class="st-a">' + esc(st.action) + '</div>' +
          (st.outcome ? '<div class="st-o"><span class="st-k">Outcome</span>' + esc(st.outcome) + '</div>' : '') + '</div>' +
        '<div class="st-who">' + (who ? (r >= 0 ? '<a href="#bm-' + r + '">' + esc(who) + '</a>' : '<b>' + esc(who) + '</b>') : '') +
          (st.target && st.target_title ? '<span class="st-t">' + esc(st.target_title) + '</span>' : '') +
          (r >= 0 ? '<span class="st-path" data-row="' + r + '"></span>' : '') + '</div>' +
        '<div class="st-when"><b>' + esc(st.timing || '') + '</b><span>' + esc(st.channel || '') + '</span></div></li>';
    }).join('') + '</ol>';
  }

  // Route to each person on the buying map, from the optional paths.json. Nothing shows when it is missing.
  var STRENGTH = { direct: 3, 'one step': 2, 'two steps': 1, cold: 0 };
  function mark(x) {
    var lvl = STRENGTH[x.strength] != null ? STRENGTH[x.strength] : 0;
    return '<span class="pstr lvl-' + lvl + '" title="' + esc(x.strength || '') + '"><i></i><i></i><i></i></span><span class="pk">' + esc(x.strength || '') + '</span>';
  }
  // Named people match by name. Unnamed seats match when the seat title contains the route's own label or title.
  function routeFor(list, p) {
    var name = String(p.name || '').toLowerCase(), title = String(p.title || '').toLowerCase();
    return list.filter(function (x) {
      var who = String(x.person || '').toLowerCase();
      if (name) return who === name;
      var label = who.replace(/\s*\(not named\)$/, ''), t = String(x.title || '').toLowerCase();
      return (label && title.indexOf(label) >= 0) || (t && title.indexOf(t) >= 0);
    })[0];
  }
  function paths(slug, map) {
    E.load('paths.json').then(function (r) {
      var list = r.ok && r.data && Array.isArray(r.data[slug]) ? r.data[slug] : [];
      map.forEach(function (p, i) {
        var x = routeFor(list, p);
        if (!x) return;
        document.querySelector('.who[data-i="' + i + '"] .path-slot').innerHTML = '<div class="path">' + mark(x) +
          (x.channel ? '<span class="pch">' + esc(x.channel) + '</span>' : '') +
          '<span class="proute">' + esc(x.route || '') + (x.mutual_count != null ? ' · ' + esc(x.mutual_count) + ' mutual' : '') + '</span></div>';
        document.querySelectorAll('.st-path[data-row="' + i + '"]').forEach(function (el) { el.innerHTML = mark(x); });
      });
    });
  }

  function timeline(sigs) {
    var s = sigs.slice().sort(E.byNewest);
    function rows(list) { return '<ul class="tl">' + list.map(row).join('') + '</ul>'; }
    return rows(s.slice(0, 10)) + (s.length > 10 ? '<details class="closed"><summary>' + (s.length - 10) + ' more</summary>' + rows(s.slice(10)) + '</details>' : '');
    function row(x) {
      return '<li><span class="date">' + (E.parseDate(x.date) ? E.fmtDate(x.date) : 'Undated') + '</span><span class="dot"></span><div>' +
        '<div class="t">' + esc(x.title || '') + '</div>' + (x.detail ? '<div class="d">' + esc(x.detail) + '</div>' : '') +
        '<div class="m">' + E.sigTag(x.type) + E.newTag(x) + (x.verified === false ? '<span class="tag tag-unverified">not verified</span>' : '') +
        (x.url ? E.src(x.url, x.source || null) : '') + '</div></div></li>';
    }
  }
})();
