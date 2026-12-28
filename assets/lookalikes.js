/* Lookalikes: each Encord story with three companies that have the same problem. */
(function () {
  var E = window.ENC, esc = E.esc;

  Promise.all([E.load('lookalikes.json'), E.load('companies.json')]).then(function (r) {
    var looks = E.arr(r[0]), companies = E.arr(r[1]);
    var byId = {};
    companies.forEach(function (c) { byId[c.id] = c; });
    var picks = E.picksFrom(companies);
    var root = document.getElementById('stories');
    if (!looks.length) { root.innerHTML = E.notLoaded('lookalikes.json'); return; }

    root.innerHTML = looks.map(function (L) {
      var s = L.story || {};
      var items = Array.isArray(L.lookalikes) ? L.lookalikes : [];
      return '<section class="card section">' +
        '<div class="story-head"><div><div class="mono muted">' + esc(s.vertical || '') + ' · Encord customer story</div>' +
        '<h3 style="font-size:19px;margin-top:4px">' + esc(s.name || 'Unnamed story') + '</h3>' +
        (s.proof_line ? '<div class="proofline">' + esc(s.proof_line) + '</div>' : '') + '</div>' +
        (s.url ? '<div>' + E.src(s.url, 'Read the story') + '</div>' : '') + '</div>' +
        '<div class="la">' + (items.length ? items.map(function (x) {
          var c = x.company_id && byId[x.company_id];
          var isPick = c && picks.indexOf(c.id) >= 0;
          var nameHtml = esc(x.name);
          if (c) nameHtml = '<a href="' + E.page(isPick ? 'account.html?a=' + encodeURIComponent(c.id) : 'scoreboard.html?focus=' + encodeURIComponent(c.id)) + '">' + nameHtml + '</a>';
          var sig = x.signal;
          return '<div><div class="nm">' + nameHtml + ' ' + (isPick ? '<span class="tag tag-pick">Pick</span>' : c ? '<span class="tag">Score ' + E.score(c.scores).toFixed(0) + '</span>' : '') + '</div>' +
            '<div class="hq">' + esc(x.hq || '') + '</div>' +
            '<div class="why">' + esc(x.why_similar || '') + '</div>' +
            '<div class="sig">' + (sig && sig.text ? '<b>Signal</b> · ' + E.fmtDate(sig.date) + '<br>' + esc(sig.text) + (sig.url ? '<br>' + E.src(sig.url) : '') : '<span class="muted">No dated signal yet</span>') + '</div></div>';
        }).join('') : '<div class="muted">No lookalikes listed yet.</div>') + '</div></section>';
    }).join('');
  });
})();
