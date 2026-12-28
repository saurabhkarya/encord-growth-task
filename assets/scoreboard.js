/* Scoreboard: live weights, re-rank with motion, filters, evidence rows, state in the URL. */
(function () {
  var E = window.ENC, C = E.C, esc = E.esc;
  var KEYS = C.CRITERIA.map(function (c) { return c.key; });
  var params = new URLSearchParams(location.search);

  var state = {
    weights: readWeights(params.get('w')),
    pocket: params.get('pocket') || '',
    wopen: params.get('weights') === 'open',
    open: params.get('open') ? params.get('open').split(',') : []
  };
  var companies = [], picks = [], rows = {}, prevRank = {}, board, moveTimer;

  function readWeights(s) {
    var d = E.defaultWeights();
    if (!s) return d;
    var parts = s.split(/[-,.]/).map(Number);
    if (parts.length !== KEYS.length || parts.some(function (n) { return !isFinite(n) || n < 0; })) return d;
    var sum = parts.reduce(function (a, b) { return a + b; }, 0);
    if (sum <= 0) return d;
    var w = {};
    KEYS.forEach(function (k, i) { w[k] = parts[i]; });
    return sum === 100 ? w : toHundred(w);
  }

  // Scale any set of weights to whole numbers that add to exactly 100 (largest remainder).
  function toHundred(w, fixedKey) {
    var keys = KEYS.filter(function (k) { return k !== fixedKey; });
    var target = 100 - (fixedKey ? w[fixedKey] : 0);
    var sum = keys.reduce(function (a, k) { return a + w[k]; }, 0);
    var raw = keys.map(function (k) { return sum > 0 ? w[k] / sum * target : target / keys.length; });
    var floor = raw.map(Math.floor);
    var left = target - floor.reduce(function (a, b) { return a + b; }, 0);
    raw.map(function (r, i) { return { i: i, f: r - floor[i] }; })
      .sort(function (a, b) { return b.f - a.f; })
      .slice(0, left).forEach(function (x) { floor[x.i] += 1; });
    var out = {};
    if (fixedKey) out[fixedKey] = w[fixedKey];
    keys.forEach(function (k, i) { out[k] = floor[i]; });
    return out;
  }

  function setWeight(key, val) {
    val = Math.max(0, Math.min(100, Math.round(val)));
    var w = Object.assign({}, state.weights);
    w[key] = val;
    state.weights = toHundred(w, key);
  }

  function total(w) { return KEYS.reduce(function (a, k) { return a + w[k]; }, 0); }

  /* ---------- URL ---------- */
  function writeUrl() {
    var p = new URLSearchParams();
    if (C.SAMPLE) p.set('sample', '1');
    var d = E.defaultWeights();
    if (KEYS.some(function (k) { return d[k] !== state.weights[k]; })) p.set('w', KEYS.map(function (k) { return state.weights[k]; }).join('-'));
    if (state.pocket) p.set('pocket', state.pocket);
    if (state.wopen) p.set('weights', 'open');
    if (state.open.length) p.set('open', state.open.join(','));
    var qs = p.toString();
    history.replaceState(null, '', location.pathname + (qs ? '?' + qs : ''));
  }

  /* ---------- weights panel ---------- */
  function renderWeights() {
    var el = document.getElementById('weights');
    el.innerHTML = '<div class="wgrid">' + C.CRITERIA.map(function (c) {
      return '<div class="slider"><label class="top" for="w-' + c.key + '"><span><i class="sw seg-' + c.key + '"></i>' + esc(c.label) +
        '</span><span class="w num" id="wv-' + c.key + '">' + state.weights[c.key] + '</span></label>' +
        '<input type="range" min="0" max="100" step="1" id="w-' + c.key + '" data-key="' + c.key + '" value="' + state.weights[c.key] + '" aria-describedby="wtotal"></div>';
    }).join('') + '</div>' +
      '<div class="total" id="wtotal"><span>Total</span><b class="num" id="wsum">100</b></div>' +
      '<div class="presets"><button type="button" id="reset">Reset weights</button>' +
      C.PRESETS.map(function (p) { return '<button type="button" data-preset="' + p.id + '">' + esc(p.label) + '</button>'; }).join('') + '</div>' +
      '';
    var tg = document.getElementById('wtoggle');
    function setOpen(o) { state.wopen = o; el.hidden = !o; tg.setAttribute('aria-expanded', String(o)); }
    setOpen(state.wopen);
    tg.addEventListener('click', function () { setOpen(el.hidden); writeUrl(); });
    el.addEventListener('input', function (e) {
      var k = e.target.getAttribute('data-key');
      if (!k) return;
      setWeight(k, +e.target.value);
      syncWeights(k);
      update(true);
    });
    el.addEventListener('click', function (e) {
      var b = e.target.closest('button');
      if (!b) return;
      if (b.id === 'reset') state.weights = E.defaultWeights();
      var pid = b.getAttribute('data-preset');
      if (pid) C.PRESETS.forEach(function (p) { if (p.id === pid) state.weights = Object.assign({}, p.weights); });
      syncWeights();
      update(true);
    });
    syncWeights();
  }

  function syncWeights(activeKey) {
    KEYS.forEach(function (k) {
      var inp = document.getElementById('w-' + k);
      if (k !== activeKey) inp.value = state.weights[k];
      document.getElementById('wv-' + k).textContent = state.weights[k];
    });
    document.getElementById('wsum').textContent = total(state.weights);
    document.getElementById('wline').innerHTML = C.CRITERIA.map(function (c) { return '<span title="' + esc(c.label) + '"><i class="sw seg-' + c.key + '"></i>' + state.weights[c.key] + '</span>'; }).join('');
    var d = E.defaultWeights();
    var isDefault = KEYS.every(function (k) { return d[k] === state.weights[k]; });
    document.getElementById('reset').setAttribute('aria-pressed', String(isDefault));
    C.PRESETS.forEach(function (p) {
      var b = document.querySelector('[data-preset="' + p.id + '"]');
      b.setAttribute('aria-pressed', String(KEYS.every(function (k) { return p.weights[k] === state.weights[k]; })));
    });
  }

  /* ---------- filters ---------- */
  function renderFilters() {
    var pockets = [], count = {};
    companies.forEach(function (c) {
      var k = c.pocket || 'Other';
      if (!count[k]) { count[k] = 0; pockets.push(k); }
      count[k]++;
    });
    var order = ['Boston', 'New York', 'New Jersey & Philadelphia', 'Hartford', 'Pittsburgh', 'DC, Virginia & Maryland', 'Southeast', 'Central & other'];
    pockets.sort(function (x, y) { var i = order.indexOf(x), j = order.indexOf(y); return (i < 0 ? 99 : i) - (j < 0 ? 99 : j) || x.localeCompare(y); });
    if (state.pocket && pockets.indexOf(state.pocket) < 0) state.pocket = '';
    var el = document.getElementById('filters');
    el.innerHTML = '<button type="button" data-pocket="" aria-pressed="' + (!state.pocket) + '">All <span class="cn num">' + companies.length + '</span></button>' +
      pockets.map(function (k) {
        return '<button type="button" data-pocket="' + esc(k) + '" aria-pressed="' + (state.pocket === k) + '">' + esc(k) + ' <span class="cn num">' + count[k] + '</span></button>';
      }).join('');
    el.addEventListener('click', function (e) {
      var b = e.target.closest('[data-pocket]'); if (!b) return;
      state.pocket = b.getAttribute('data-pocket');
      el.querySelectorAll('[data-pocket]').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); });
      update(false);
    });
  }

  /* ---------- rows ---------- */
  function buildRow(c) {
    var row = document.createElement('div');
    row.className = 'sb-row' + (picks.indexOf(c.id) >= 0 ? ' is-pick' : '');
    row.id = 'row-' + c.id;
    row.setAttribute('role', 'listitem');
    var sig = c.top_signal || {};
    var isPick = picks.indexOf(c.id) >= 0;
    row.innerHTML =
      '<button type="button" class="sb-sum" aria-expanded="false" aria-controls="det-' + esc(c.id) + '">' +
        '<span class="sb-rank"><span class="r num"></span><span class="move" aria-hidden="true"></span></span>' +
        '<span class="sb-name"><b>' + esc(c.name) + '</b> ' + (verified[c.id] ? '<span class="live" title="Checked live">✓</span> ' : '') + (isPick ? '<span class="tag tag-pick pick-inline">Pick</span>' : '') + (c.challenger ? '<span class="tag tag-challenger">Challenger</span> ' : '') + '<span class="tag tag-judgement jc-tag" hidden>Judgement call</span>' +
          '<span class="meta" title="' + esc(c.hq || '') + '"><b class="pk">' + esc(c.pocket || '') + '</b>' + (c.lane ? '<span class="tag tag-lane">' + esc(c.lane) + '</span>' : '') + '<span class="hq">' + esc(c.hq || '') + '</span></span></span>' +
        '<span class="sb-status">' + (c.status ? '<span class="tag tag-' + esc(c.status) + '">' + esc(E.STATUS[c.status] || c.status) + '</span>' : '') + '</span>' +
        '<span class="sb-score num"></span>' +
        '<span class="sb-bar"></span>' +
        '<span class="sb-caret" aria-hidden="true">›</span>' +
      '</button>' +
      '<div class="sb-detail" id="det-' + esc(c.id) + '">' +
        (c.one_line ? '<p style="margin:0 0 12px">' + esc(c.one_line) + '</p>' : '') +
        (c.challenger && (c.challenger_reason || typeof c.challenger === 'string') ? '<p style="margin:0 0 12px"><b>Why not picked:</b> ' + esc(c.challenger_reason || c.challenger) + '</p>' : '') +
        '<div class="ev">' + C.CRITERIA.map(function (cr) {
          var ev = (c.evidence || {})[cr.key];
          return '<span class="k"><i class="seg-' + cr.key + '"></i>' + esc(cr.label) + '</span>' +
            '<span class="s">' + esc((c.scores || {})[cr.key] != null ? c.scores[cr.key] : '–') + '/' + cr.max + '</span>' +
            '<span class="e">' + (ev ? esc(ev) : '<span class="muted">no evidence line</span>') + '</span>';
        }).join('') + '</div>' +
        '<div class="detail-foot">' +
          '<span><b>Top signal</b> · ' + E.fmtDate(sig.date) + ' · ' + esc(sig.text || 'none recorded') + (sig.url ? ' · ' + E.src(sig.url) : '') + '</span>' +
          (c.lookalike_story && c.lookalike_story.name ? '<span><b>Proof to point to</b> · ' + E.src(c.lookalike_story.url, c.lookalike_story.name) + '</span>' : '') +
          (isPick ? '<span><a href="' + E.page('account.html?a=' + encodeURIComponent(c.id)) + '"><b>Open account page →</b></a></span>' : '') +
        '</div>' +
      '</div>';
    row.querySelector('.sb-sum').addEventListener('click', function () {
      var open = row.classList.toggle('open');
      this.setAttribute('aria-expanded', String(open));
      var i = state.open.indexOf(c.id);
      if (open && i < 0) state.open.push(c.id);
      if (!open && i >= 0) state.open.splice(i, 1);
      writeUrl();
    });
    if (state.open.indexOf(c.id) >= 0) { row.classList.add('open'); row.querySelector('.sb-sum').setAttribute('aria-expanded', 'true'); }
    return row;
  }

  function visible(c) {
    if (state.pocket && (c.pocket || 'Other') !== state.pocket) return false;
    return true;
  }

  function update(animate) {
    // Rank on all companies so rank numbers stay stable when filtering.
    var ranked = companies.map(function (c) { return { c: c, s: E.score(c.scores, state.weights) }; })
      .sort(function (a, b) {
        if (b.s !== a.s) return b.s - a.s;
        var dn = (b.c.scores || {}).why_now - (a.c.scores || {}).why_now;
        if (dn) return dn;
        return ((b.c.scores || {}).reach || 0) - ((a.c.scores || {}).reach || 0);
      });

    // FLIP: record old positions.
    var first = {};
    if (animate) ranked.forEach(function (x) { var r = rows[x.c.id]; if (r.parentNode) first[x.c.id] = r.getBoundingClientRect().top; });

    // A pick that an unpicked company outscores is a judgement call: say so on the row.
    var best = {};
    ranked.forEach(function (x, i) { best[x.c.id] = i; });
    var firstOther = ranked.filter(function (x) { return picks.indexOf(x.c.id) < 0; })[0];
    picks.forEach(function (id) {
      var t = rows[id] && rows[id].querySelector('.jc-tag');
      if (t) t.hidden = !(firstOther && best[firstOther.c.id] < best[id]);
    });

    var shown = 0, moved = false;
    ranked.forEach(function (x, i) {
      var r = rows[x.c.id];
      var rank = i + 1;
      r.querySelector('.r').textContent = rank;
      r.querySelector('.sb-score').textContent = x.s.toFixed(1);
      r.querySelector('.sb-bar').innerHTML = E.stackBar(x.c.scores, state.weights);
      var mv = r.querySelector('.move');
      var before = prevRank[x.c.id];
      if (animate && before && before !== rank) {
        moved = true;
        var d = before - rank;
        mv.textContent = (d > 0 ? '▲' : '▼') + Math.abs(d);
        mv.className = 'move show ' + (d > 0 ? 'up' : 'down');
        r.setAttribute('data-moved', '1');
      }
      prevRank[x.c.id] = rank;
      if (visible(x.c)) { board.appendChild(r); shown++; }
      else if (r.parentNode) r.parentNode.removeChild(r);
    });

    if (animate) {
      ranked.forEach(function (x) {
        var r = rows[x.c.id];
        if (!r.parentNode || first[x.c.id] == null) return;
        var dy = first[x.c.id] - r.getBoundingClientRect().top;
        if (!dy) return;
        r.style.transition = 'none';
        r.style.transform = 'translateY(' + dy + 'px)';
        r.style.zIndex = '2';
        r.getBoundingClientRect();
        r.style.transition = 'transform .45s cubic-bezier(.2,.7,.2,1)';
        r.style.transform = '';
        setTimeout(function () { r.style.zIndex = ''; }, 460);
      });
      if (moved) {
        clearTimeout(moveTimer);
        moveTimer = setTimeout(function () {
          board.querySelectorAll('.move.show').forEach(function (m) { m.classList.remove('show'); });
        }, 1800);
      }
    }

    if (!shown) {
      if (!board.querySelector('.state')) board.insertAdjacentHTML('beforeend', '<div class="state" style="margin:12px">No company matches these filters.</div>');
    } else {
      var st = board.querySelector('.state'); if (st) st.remove();
    }
    writeUrl();
  }

  /* ---------- boot ---------- */
  var verified = {};
  Promise.all([E.load('companies.json'), E.load('notes.json')]).then(function (all) {
    var res = all[0], notes = all[1].ok ? all[1].data : {};
    (Array.isArray(notes.verified_ids) ? notes.verified_ids : []).forEach(function (id) { verified[id] = true; });
    document.getElementById('legend').innerHTML = E.legend();
    renderWeights();
    var wrap = document.getElementById('board');
    companies = E.arr(res).filter(function (c) { return c && c.id; });
    if (!companies.length) {
      wrap.innerHTML = E.notLoaded('companies.json');
      return;
    }
    picks = E.picksFrom(companies);
    wrap.innerHTML = '<div class="card sb-table"><div class="sb-row-head" aria-hidden="true"><span>Rank</span><span>Company</span><span>Status</span><span>Score</span><span>Sub-scores</span><span></span></div><div id="rows" role="list"></div></div>';
    board = document.getElementById('rows');
    companies.forEach(function (c) { rows[c.id] = buildRow(c); });
    renderFilters();
    update(false);
    // Deep link to a row: ?focus=<id>
    var focus = params.get('focus');
    if (focus && rows[focus]) {
      var r = rows[focus];
      if (!r.classList.contains('open')) r.querySelector('.sb-sum').click();
      r.scrollIntoView({ block: 'center' });
      r.classList.add('flash');
    }
  });
})();
