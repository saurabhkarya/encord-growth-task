/* Signals: heat tiles, recent news, and one combined X feed across every tracked company. */
(function () {
  var E = window.ENC, T = window.TRACK, esc = E.esc;
  function $(id) { return document.getElementById(id); }

  var X_MARK = '<svg class="x-mark" viewBox="0 0 24 24" aria-hidden="true"><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/></svg>';
  var ICON = {
    reply: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 10.5C2 6.4 5.4 3 9.5 3h5C18.6 3 22 6.4 22 10.5S18.6 18 14.5 18H12l-5 3.5V17.6C4 16.5 2 13.7 2 10.5z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>',
    repost: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4 3.5 7.5 7 11M3.5 7.5H16a4 4 0 0 1 4 4V13M17 20l3.5-3.5L17 13m3.5 3.5H8a4 4 0 0 1-4-4V11" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    like: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.5s-8-4.6-8-10.6A4.4 4.4 0 0 1 12 7a4.4 4.4 0 0 1 8 2.9c0 6-8 10.6-8 10.6z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>'
  };

  function compact(n) {
    n = Number(n) || 0;
    if (n >= 1e6) return (n / 1e6).toFixed(n >= 1e7 ? 0 : 1).replace(/\.0$/, '') + 'M';
    if (n >= 1e3) return (n / 1e3).toFixed(n >= 1e4 ? 0 : 1).replace(/\.0$/, '') + 'K';
    return String(n);
  }
  function ago(d) {
    var t = E.parseDate(d); if (!t) return '';
    var days = Math.floor((E.todayUTC() - t) / 86400000);
    if (days < 1) return 'today';
    if (days < 7) return days + 'd';
    return E.fmtDate(d).replace(/, \d{4}$/, '');
  }
  function initials(name) {
    var w = String(name || '?').replace(/[^A-Za-z0-9 ]/g, ' ').trim().split(/\s+/);
    return ((w[0] || '?')[0] + (w.length > 1 ? w[w.length - 1][0] : '')).toUpperCase();
  }

  E.load('companies.json').then(function (cr) {
    var companies = E.arr(cr), byId = {};
    companies.forEach(function (c) { byId[c.id] = c; });
    var picks = E.picksFrom(companies);
    var idx = T.acctIdx(picks);
    function nameOf(id) { return byId[id] ? byId[id].name : id; }
    function short(id) { var c = byId[id] || {}; return c.short_name || E.shortName(nameOf(id)); }
    function statusOf(id) { return picks.indexOf(id) >= 0 ? 'pick' : (byId[id] || {}).status || ''; }
    function chip(id) {
      var st = statusOf(id);
      return '<a class="co-chip' + (st === 'pick' || st === 'shortlist' ? ' st-' + st : '') + '" href="' + E.page('account.html?a=' + encodeURIComponent(id)) + '">' + esc(short(id)) + '</a>';
    }

    /* ---------- heat tiles ---------- */
    var heatP = E.load('heat.json');
    heatP.then(function (r) {
      var acc = r.ok && r.data && Array.isArray(r.data.accounts) ? r.data.accounts.slice() : [];
      if (!acc.length) { $('heat').innerHTML = '<h2>Heat</h2>' + E.notLoaded('heat.json'); return; }
      acc.sort(function (a, b) { return (Number(b.heat) || 0) - (Number(a.heat) || 0); });
      $('stamp').textContent = r.data.updated ? 'Updated ' + T.relTime(r.data.updated) : '';
      $('heat').innerHTML = '<h2>Heat</h2><div class="heat-tiles">' + acc.map(function (h, i) {
        var trend = (h.trend || []).slice().sort(function (a, b) { return String(a.date).localeCompare(String(b.date)); });
        var vals = trend.map(function (t) { return Number(t.heat); });
        var delta = vals.length ? Math.round(h.heat - vals[0]) : null;
        return '<a class="heat-tile' + (i === 0 ? ' hot' : '') + '" href="' + E.page('account.html?a=' + encodeURIComponent(h.slug)) + '">' +
          '<span class="ht-name">' + esc(short(h.slug)) + '</span>' +
          '<span class="ht-row"><span class="ht-n num">' + Math.round(Number(h.heat) || 0) + '</span>' +
            (delta ? '<span class="ht-d ' + (delta > 0 ? 'up' : 'down') + '">' + (delta > 0 ? '▲' : '▼') + Math.abs(delta) + '</span>' : '') + '</span>' +
          T.sparkline(vals, { w: 220, h: 40, min: 0, max: 100, cls: i === 0 ? 'spark-hot' : 'spark-' + (idx[h.slug] || 'mute'), label: nameOf(h.slug) + ' heat' }) +
          (h.newest && h.newest.title && E.parseDate(h.newest.date) ? '<span class="ht-new">' + esc(h.newest.title) + '</span>' : '') +
          '</a>';
      }).join('') + '</div>';
    });

    /* ---------- recent news ---------- */
    E.load('changes.json').then(function (r) {
      var items = r.ok && r.data && Array.isArray(r.data.items) ? r.data.items.slice() : [];
      items = items.filter(function (x) { return E.parseDate(x.date); }).sort(E.byNewest);
      if (!items.length) { $('news').innerHTML = E.notLoaded('changes.json'); return; }
      function li(x) {
        var t = x.url ? '<a href="' + esc(E.safeUrl(x.url)) + '"' + (E.isExternal(x.url) ? ' rel="noopener"' : '') + '>' + esc(x.title) + '</a>' : esc(x.title);
        return '<li><div class="nw-top"><span class="nw-d mono">' + E.fmtDate(x.date).replace(/, \d{4}$/, '') + '</span>' + chip(x.account) +
          (x.type ? E.sigTag(x.type) : '') + E.newTag(x) + '</div><div class="nw-t">' + t + '</div></li>';
      }
      $('news').innerHTML = '<ul class="news">' + items.slice(0, 10).map(li).join('') + '</ul>' +
        (items.length > 10 ? '<details class="closed"><summary>' + (items.length - 10) + ' more</summary><ul class="news">' + items.slice(10).map(li).join('') + '</ul></details>' : '');
    });

    /* ---------- one X feed: picks, shortlist and every heat account, merged from x/<slug>.json ---------- */
    var tracked = [];
    function add(id) { if (id && tracked.indexOf(id) < 0) tracked.push(id); }
    picks.forEach(add);
    companies.forEach(function (c) { if (c.status === 'shortlist') add(c.id); });
    heatP.then(function (hr) {
      if (hr.ok && hr.data && Array.isArray(hr.data.accounts)) hr.data.accounts.forEach(function (a) { add(a.slug); });
      return E.load('x/index.json');
    }).then(function (ix) {
      // x/index.json lists the slugs that have a feed file, so nothing missing is requested.
      tracked = Array.isArray(ix.data) ? tracked.filter(function (id) { return ix.data.indexOf(id) >= 0; }) : [];
      return Promise.all(tracked.map(function (id) { return E.load('x/' + id + '.json'); }));
    }).then(function (res) {
      var files = res.filter(function (x) { return x.ok && x.data; }).map(function (x) { return x.data; });
      var posts = [], checked = [];
      files.forEach(function (f) {
        if (f.checked) checked.push(String(f.checked));
        (Array.isArray(f.posts) ? f.posts : []).forEach(function (p) { posts.push(Object.assign({ _acct: f.account }, p)); });
      });
      var seen = {};
      posts = posts.filter(function (p) { var k = p.url || p.id; if (k && seen[k]) return false; if (k) seen[k] = 1; return true; })
        .sort(function (a, b) { return String(b.date).localeCompare(String(a.date)); });
      var head = '<div class="x-head">' + X_MARK + '<span class="x-sub">' + files.length + ' compan' + (files.length === 1 ? 'y' : 'ies') + '</span></div>';
      if (!files.length) { $('s-x').remove(); document.querySelector('.sig-cols').classList.add('solo'); return; }
      if (!posts.length) {
        $('xfeed').innerHTML = '<div class="x-feed">' + head + '<div class="x-empty">Feed not connected yet.' + (checked.length ? ' <span>Last try ' + T.relTime(checked.sort().pop()) + '.</span>' : '') + '</div></div>';
        return;
      }
      $('xfeed').innerHTML = '<div class="x-feed">' + head + '<ul class="x-list">' + posts.map(function (p) {
        var st = statusOf(p._acct);
        var hl = st === 'pick' || st === 'shortlist';
        var link = p.url ? esc(E.safeUrl(p.url)) : '';
        return '<li class="x-post' + (hl ? ' hl' : '') + '">' +
          '<span class="x-av" aria-hidden="true">' + esc(initials(p.author_name || p.author_handle)) + '</span>' +
          '<div class="x-body"><div class="x-meta"><b>' + esc(p.author_name || p.author_handle || '') + '</b>' +
            '<span class="x-h">@' + esc(p.author_handle || '') + ' · ' + (link ? '<a href="' + link + '" rel="noopener">' + ago(p.date) + '</a>' : ago(p.date)) + '</span></div>' +
          '<div class="x-chips">' + chip(p._acct) + (hl ? '<span class="x-st">' + (st === 'pick' ? 'Pick' : 'Shortlist') + '</span>' : '') +
            (p.is_buying_map ? '<span class="x-st bm">Buying map</span>' : '') + '</div>' +
          '<div class="x-text">' + T.highlight(p.text_short, p.matched_terms) + '</div>' +
          '<div class="x-actions">' +
            '<span title="Replies">' + ICON.reply + compact(p.replies) + '</span>' +
            '<span title="Reposts">' + ICON.repost + compact(p.reposts) + '</span>' +
            '<span title="Likes">' + ICON.like + compact(p.likes) + '</span>' +
            (link ? '<a href="' + link + '" rel="noopener" class="x-open" aria-label="Open on X">' + X_MARK + '</a>' : '') +
          '</div></div></li>';
      }).join('') + '</ul></div>';
    });
  });
})();
