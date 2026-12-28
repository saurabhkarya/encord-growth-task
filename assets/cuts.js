/* Cuts: grouped by reason type, with counts and a search box. */
(function () {
  var E = window.ENC, esc = E.esc;
  var ORDER = Object.keys(E.REASONS);

  E.load('cuts.json').then(function (res) {
    var cuts = E.arr(res);
    var groups = document.getElementById('groups');
    var summary = document.getElementById('summary');
    var q = document.getElementById('q');
    if (!cuts.length) {
      groups.innerHTML = E.notLoaded('cuts.json');
      q.disabled = true;
      return;
    }

    function render() {
      var term = q.value.trim().toLowerCase();
      var list = cuts.filter(function (c) {
        if (!term) return true;
        return [c.name, c.lane, c.reason, E.REASONS[c.reason_type] || c.reason_type].join(' ').toLowerCase().indexOf(term) >= 0;
      });
      var by = {};
      list.forEach(function (c) {
        var k = E.REASONS[c.reason_type] ? c.reason_type : 'other';
        (by[k] = by[k] || []).push(c);
      });
      var keys = ORDER.filter(function (k) { return by[k]; }).sort(function (a, b) { return by[b].length - by[a].length; });

      summary.innerHTML = '<div class="card method" style="padding:0">' +
        '<div class="step"><div class="n num">' + list.length + '</div><div class="l">' + (term ? 'matching' : 'accounts cut') + '</div></div>' +
        keys.map(function (k) {
          return '<div class="step"><div class="n num">' + by[k].length + '</div><div class="l">' + esc(E.REASONS[k]) + '</div></div>';
        }).join('') + '</div>';

      if (!list.length) { groups.innerHTML = '<div class="state" style="margin-top:20px">No cut matches “' + esc(q.value) + '”.</div>'; return; }
      groups.innerHTML = keys.map(function (k) {
        var items = by[k].slice().sort(function (a, b) { return String(a.name).localeCompare(String(b.name)); });
        return '<section class="group"><div class="group-head"><h3>' + esc(E.REASONS[k]) + '</h3><span class="c">' + items.length + '</span></div>' +
          '<div class="card rows">' + items.map(function (c) {
            var other = k === 'other';
            return '<div class="rowline' + (other ? ' other' : '') + '"><span class="name">' + esc(c.name) + '</span><span class="lane">' + esc(c.lane || '') + '</span>' +
              '<span class="reason">' + esc(c.reason || '') + '</span>' +
              '<span class="right">' + E.src(c.source_url) + (c.source_date ? ' · ' + E.fmtDate(c.source_date) : '') + '</span></div>';
          }).join('') + '</div></section>';
      }).join('');
    }
    q.addEventListener('input', render);
    render();
  });
})();
