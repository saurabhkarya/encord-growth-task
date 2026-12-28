/* Events: January to June 2027, one row per event, Encord and account statuses as marks. */
(function () {
  var E = window.ENC, T = window.TRACK, esc = E.esc;
  var FROM = Date.UTC(2027, 0, 1), TO = Date.UTC(2027, 6, 1);
  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun'];

  function overlapScore(ev) {
    var s = T.STRONG[(ev.encord || {}).status] || 0;
    (ev.accounts || []).forEach(function (a) { s += T.STRONG[a.status] || 0; });
    return s;
  }

  Promise.all([E.load('events.json'), E.load('companies.json')]).then(function (r) {
    var events = E.arr(r[0]), companies = E.arr(r[1]), byId = {};
    companies.forEach(function (c) { byId[c.id] = c; });
    var picks = E.picksFrom(companies);
    var idx = T.acctIdx(picks);
    function nameOf(id) { return byId[id] ? byId[id].name : id; }
    function shortName(id) { var c = byId[id] || {}; return c.short_name || E.shortName(nameOf(id)); }

    document.getElementById('ev-legend').innerHTML = '<div class="legend">' +
      '<span class="mark lvl-3">booth, hosting, speaking, exhibiting</span><span class="mark lvl-2">attended before</span><span class="mark lvl-1">likely</span><span class="mark lvl-0">unknown</span></div>';

    var root = document.getElementById('events');
    if (!events.length) { root.innerHTML = E.notLoaded('events.json'); return; }

    // Date order; an event the data marks lead:true goes first.
    events.sort(function (a, b) { return (b.lead === true ? 1 : 0) - (a.lead === true ? 1 : 0) || String(a.start).localeCompare(String(b.start)); });
    var hasFlag = events.some(function (e) { return e.strongest_overlap === true; });
    var scores = events.map(overlapScore).slice().sort(function (a, b) { return b - a; });
    var cut = scores[Math.min(2, scores.length - 1)];
    function strong(ev) { return hasFlag ? ev.strongest_overlap === true : overlapScore(ev) >= cut && overlapScore(ev) > 0; }

    var axis = '<div class="ev-axis" aria-hidden="true"><span></span><div class="ev-months">' + MONTHS.map(function (m) { return '<span>' + m + '</span>'; }).join('') + '</div></div>';
    var today = E.todayUTC();

    root.innerHTML = '<div class="card ev-card">' + axis + events.map(function (ev) {
      var s = E.parseDate(ev.start), e = E.parseDate(ev.end || ev.start) || s;
      var inWindow = s && s >= FROM && s < TO;
      var left = s ? Math.max(0, (s - FROM) / (TO - FROM) * 100) : 0;
      var width = s ? Math.max(1.2, ((e - s) / 86400000 + 1) / ((TO - FROM) / 86400000) * 100) : 0;
      var dates = E.fmtDate(ev.start).replace(/, \d{4}$/, '') + (ev.end && ev.end !== ev.start ? ' to ' + E.fmtDate(ev.end).replace(/, \d{4}$/, '') : '');
      var accs = {};
      (ev.accounts || []).forEach(function (a) { accs[a.slug] = a; });
      var notes = [];
      if (ev.encord && ev.encord.note) notes.push('<li><b>Encord</b>: ' + esc(ev.encord.note) + (ev.encord.source_url ? ' ' + E.src(ev.encord.source_url) : '') + '</li>');
      picks.forEach(function (p) {
        var a = accs[p]; if (!a) return;
        var bits = [a.who, a.note].filter(Boolean).map(esc).join('. ');
        if (bits || (a.source_url && a.status !== 'unknown')) notes.push('<li><b>' + esc(shortName(p)) + '</b> (' + esc(a.status) + '): ' + bits + (a.source_url ? ' ' + E.src(a.source_url) : '') + '</li>');
      });
      var past = e && e < today;
      return '<div class="ev-row' + (strong(ev) ? ' strong' : '') + (past ? ' past' : '') + '">' +
        '<div class="ev-info"><div class="ev-date mono">' + dates + '</div>' +
          '<div class="ev-name">' + (ev.url ? '<a href="' + esc(E.safeUrl(ev.url)) + '"' + (E.isExternal(ev.url) ? ' rel="noopener"' : '') + '>' + esc(ev.name) + '</a>' : esc(ev.name)) +
          (strong(ev) ? ' <span class="tag tag-pick">Strong overlap</span>' : '') + (past ? ' <span class="tag">Past</span>' : '') + '</div>' +
          '<div class="ev-city muted">' + esc(ev.city || '') + '</div>' +
          (ev.format ? '<div><span class="tag ' + (/exist/i.test(ev.format) ? 'tag-existing' : '') + '">' + esc(ev.format) + '</span></div>' : '') +
          (ev.owner ? '<div class="ev-owner"><span class="eyebrow">Owner</span> ' + esc(ev.owner) + '</div>' : '') + '</div>' +
        '<div class="ev-main">' +
          '<div class="ev-track">' + MONTHS.map(function () { return '<span></span>'; }).join('') +
            (inWindow ? '<i class="ev-bar" style="left:' + left.toFixed(2) + '%;width:' + width.toFixed(2) + '%"></i>' : '<em class="muted">outside Jan to Jun</em>') + '</div>' +
          '<div class="ev-marks">' + T.statusMark('Encord', (ev.encord || {}).status, 'enc') +
            picks.map(function (p) { return T.statusMark(shortName(p), (accs[p] || {}).status, 'a acc-mark-' + idx[p]); }).join('') + '</div>' +
          (past && ev.outcome ? '<div class="ev-why"><b>What happened:</b> ' + esc(ev.outcome) + (ev.outcome_url ? ' ' + E.src(ev.outcome_url) : '') + ' <span class="tag tag-new">New</span></div>' : '') +
          (ev.why_it_matters ? '<div class="ev-why">' + esc(ev.why_it_matters) + '</div>' : '') +
          (ev.action ? '<div class="ev-why"><b>Action:</b> ' + esc(ev.action) + '</div>' : '') +
          (notes.length ? '<details class="ev-notes"><summary>Sources and notes</summary><ul>' + notes.join('') + '</ul></details>' : '') +
        '</div></div>';
    }).join('') + '</div><p class="muted jmeta">Checked ' + E.fmtDate(E.maxDate(events.map(function (e) { return e.checked; }))) + '</p>';
  });
})();
