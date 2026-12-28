/* Shared helpers for every page. No libraries, no external requests. */
(function () {
  var C = window.ENC_CONFIG;
  var cache = {};

  /* ---------- data loading ---------- */
  // Never throws. Resolves to { ok, data, empty, error }.
  function load(path) {
    if (cache[path]) return cache[path];
    var url = C.DATA_DIR + '/' + path;
    cache[path] = fetch(url, { cache: 'no-cache' })
      .then(function (r) {
        if (!r.ok) return { ok: false, data: null, empty: true, error: 'HTTP ' + r.status };
        return r.text().then(function (t) {
          if (!t || !t.trim()) return { ok: false, data: null, empty: true, error: 'empty file' };
          try {
            var d = JSON.parse(t.replace(/\{\{(\d{4}-\d{2}-\d{2})\|([^|{}]*)\|([^|{}]*)\}\}/g, whenText));
            var empty = d == null || (Array.isArray(d) && d.length === 0) || (typeof d === 'object' && !Array.isArray(d) && Object.keys(d).length === 0);
            return { ok: !empty, data: d, empty: empty, error: empty ? 'no rows' : null };
          } catch (e) {
            return { ok: false, data: null, empty: true, error: 'not valid JSON' };
          }
        });
      })
      .catch(function () { return { ok: false, data: null, empty: true, error: 'not reachable' }; });
    return cache[path];
  }

  // Data text may hold {{2027-01-04|wording before that day|wording from that day on}}.
  function whenText(m, day, before, after) { return todayUTC() < parseDate(day) ? before : after; }

  function arr(res) { return res && res.ok && Array.isArray(res.data) ? res.data : []; }

  /* ---------- picks ---------- */
  function picksFrom(companies) {
    var fromStatus = companies.filter(function (c) { return c.status === 'pick'; });
    var ids = fromStatus.length ? fromStatus.map(function (c) { return c.id; }) : C.PICKS.slice();
    // Order by default weighted score when we have scores.
    var byId = {};
    companies.forEach(function (c) { byId[c.id] = c; });
    ids.sort(function (a, b) {
      var sa = byId[a] ? score(byId[a].scores) : -1;
      var sb = byId[b] ? score(byId[b].scores) : -1;
      return sb - sa;
    });
    return ids;
  }

  /* ---------- scoring ---------- */
  function defaultWeights() {
    var w = {};
    C.CRITERIA.forEach(function (c) { w[c.key] = c.weight; });
    return w;
  }
  function num(v) { var n = Number(v); return isFinite(n) ? n : 0; }
  // Weighted score = sum over criteria of (score / max) x weight.
  function score(scores, weights) {
    weights = weights || defaultWeights();
    scores = scores || {};
    var t = 0;
    C.CRITERIA.forEach(function (c) { t += Math.min(1, Math.max(0, num(scores[c.key]) / c.max)) * num(weights[c.key]); });
    return t;
  }
  function segments(scores, weights) {
    weights = weights || defaultWeights();
    scores = scores || {};
    return C.CRITERIA.map(function (c) {
      return { key: c.key, label: c.label, raw: num(scores[c.key]), max: c.max, value: Math.min(1, Math.max(0, num(scores[c.key]) / c.max)) * num(weights[c.key]) };
    });
  }
  function band(s) { return s >= 80 ? 'Shortlist band' : s >= 65 ? 'Watch band' : 'Drop band'; }

  /* ---------- DOM helpers ---------- */
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }
  function isExternal(url) {
    if (!url) return false;
    try { return new URL(url, location.href).origin !== location.origin; } catch (e) { return false; }
  }
  function safeUrl(url) {
    if (!url) return '';
    var s = String(url).trim();
    if (/^(javascript|data|vbscript):/i.test(s)) return '';
    return s;
  }
  // Internal page link that keeps ?sample=1.
  function page(path) {
    if (!C.SAMPLE) return path;
    var hashAt = path.indexOf('#');
    var hash = hashAt >= 0 ? path.slice(hashAt) : '';
    var base = hashAt >= 0 ? path.slice(0, hashAt) : path;
    return base + (base.indexOf('?') >= 0 ? '&' : '?') + 'sample=1' + hash;
  }
  // Source link. External: normal link with rel="noopener", no target.
  function src(url, text, cls) {
    var u = safeUrl(url);
    if (!u) return '<span class="muted">no source link</span>';
    var label = text || hostOf(u) || 'source';
    var rel = isExternal(u) ? ' rel="noopener"' : '';
    return '<a class="src' + (cls ? ' ' + cls : '') + '" href="' + esc(u) + '"' + rel + '>' + esc(label) + '</a>';
  }
  function hostOf(url) {
    try { return new URL(url, location.href).hostname.replace(/^www\./, ''); } catch (e) { return ''; }
  }

  /* ---------- dates ---------- */
  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function parseDate(s) {
    if (!s) return null;
    var m = /^(\d{4})-(\d{2})(?:-(\d{2}))?/.exec(String(s));
    if (!m) return null;
    return new Date(Date.UTC(+m[1], +m[2] - 1, m[3] ? +m[3] : 1));
  }
  function fmtDate(s) {
    var d = parseDate(s);
    if (!d) return s ? esc(s) : 'no date';
    return MONTHS[d.getUTCMonth()] + ' ' + d.getUTCDate() + ', ' + d.getUTCFullYear();
  }
  // Newest first by publish date; undated items last.
  function byNewest(a, b) { return String(b.date || '').localeCompare(String(a.date || '')); }
  function todayUTC() {
    if (C.ON) return parseDate(C.ON);
    var n = new Date();
    return new Date(Date.UTC(n.getFullYear(), n.getMonth(), n.getDate()));
  }
  function daysAgo(s) {
    var d = parseDate(s);
    if (!d) return null;
    return Math.round((todayUTC() - d) / 86400000);
  }
  // New = added or dated after the research was finished.
  function isNew(x) {
    x = x || {};
    return [x.added || x.first_seen, x.date].some(function (d) { return d && parseDate(d) > parseDate(C.RESEARCHED); });
  }
  function newTag(x) { return isNew(x) ? ' <span class="tag tag-new">New</span>' : ''; }
  function maxDate(list) {
    var best = null;
    list.forEach(function (s) { var d = parseDate(s); if (d && (!best || d > best.d)) best = { d: d, s: s }; });
    return best ? best.s : null;
  }

  /* ---------- states ---------- */
  function notLoaded(what) {
    return '<div class="state"><strong>Not loaded yet.</strong> <span class="muted">' + esc(what) + ' has not been added to <code>' + esc(C.DATA_DIR) + '/</code> yet.</span></div>';
  }

  /* ---------- labels ---------- */
  var REASONS = {
    current_customer: 'Already an Encord customer',
    does_not_train_own_models: 'Does not train its own models',
    rival_lock_in: 'Locked in with a rival',
    mature_in_house: 'Mature in-house tooling',
    no_live_signal: 'No live signal',
    outside_patch: 'Outside the patch',
    other: 'Other'
  };
  var ROLES = { champion: 'Champion', evaluator: 'Evaluator', signer: 'Signer', blocker: 'Blocker' };
  var STATUS = { pick: 'Pick', shortlist: 'Shortlist', watch: 'Watch' };

  /* ---------- small score bar ---------- */
  function stackBar(scores, weights, opts) {
    opts = opts || {};
    var segs = segments(scores, weights);
    var html = '<span class="sbar' + (opts.big ? ' sbar-big' : '') + '" role="img" aria-label="' +
      esc(segs.map(function (s) { return s.label + ' ' + s.raw + ' of ' + s.max; }).join(', ')) + '">';
    segs.forEach(function (s) {
      html += '<span class="seg seg-' + s.key + '" style="width:' + s.value.toFixed(2) + '%" title="' + esc(s.label + ': ' + s.raw + '/' + s.max) + '"></span>';
    });
    return html + '</span>';
  }
  function legend() {
    return '<div class="legend">' + C.CRITERIA.map(function (c) {
      return '<span><i class="sw seg-' + c.key + '"></i>' + esc(c.label) + '</span>';
    }).join('') + '</div>';
  }

  // Short label for tight spaces: drop a trailing "(...)" and turn a leading "A... & B..." into "A&B".
  function shortName(n) {
    return String(n || '').replace(/\s*\(.*\)$/, '').replace(/^([A-Z])\w*\s*&\s*([A-Z])\w*\s+/, '$1&$2 ');
  }

  /* ---------- signal types: one name and one colour each, used on every page ---------- */
  var SIG = { job: 'Job posting', launch: 'Launch', funding: 'Funding', people: 'People move', news: 'News', paper: 'Paper', partnership: 'Partnership', event: 'Event', quote: 'Quote', social: 'Social post' };
  function sigType(t) {
    t = String(t || '').toLowerCase();
    if (!t) return '';
    if (SIG[t]) return t;
    if (/job|role/.test(t)) return 'job';
    if (/people|hire|hiring|leader|exec/.test(t)) return 'people';
    if (/partner/.test(t)) return 'partnership';
    if (/fund|raise|invest/.test(t)) return 'funding';
    if (/launch|product|release/.test(t)) return 'launch';
    if (/paper|research/.test(t)) return 'paper';
    if (/event|talk|conference/.test(t)) return 'event';
    if (/quote|interview/.test(t)) return 'quote';
    if (/social|post|tweet/.test(t)) return 'social';
    return /news|press/.test(t) ? 'news' : '';
  }
  // Type of a top signal: its own "type" first, then a guess from the url and text, else ''.
  function topSignalType(s) {
    s = s || {};
    if (s.type) return sigType(s.type);
    if (/greenhouse\.io|ashbyhq\.com|lever\.co|myworkdayjobs|simplify\.jobs|\/jobs?\/|\/\/careers\./i.test(s.url || '') || /^hiring\b/i.test(s.text || '')) return 'job';
    if (/^(closed|raised)\b.*\$|series [a-f]\b/i.test(s.text || '')) return 'funding';
    if (/\b(released|launched|launches)\b/i.test(s.text || '')) return 'launch';
    return '';
  }
  function sigTag(type) {
    var k = sigType(type);
    return '<span class="sig-tag' + (k ? ' sig-' + k : '') + '">' + esc(k ? SIG[k] : type || 'Signal') + '</span>';
  }

  /* ---------- page chrome ---------- */
  function setFooterDate(s) {
    var el = document.getElementById('last-checked');
    if (el) el.textContent = s ? fmtDate(s) : 'not loaded yet';
  }
  function markNav() {
    var here = document.body.getAttribute('data-page');
    document.querySelectorAll('.nav a').forEach(function (a) {
      if (a.getAttribute('data-page') === here) a.setAttribute('aria-current', 'page');
      if (C.SAMPLE) a.setAttribute('href', page(a.getAttribute('href')));
    });
    var brand = document.querySelector('.brand');
    if (brand && C.SAMPLE) brand.setAttribute('href', page(brand.getAttribute('href')));
    if (C.SAMPLE) {
      var b = document.createElement('div');
      b.className = 'sample-banner';
      b.textContent = 'Sample data (fake companies). Remove ?sample=1 for the real files.';
      document.body.insertBefore(b, document.body.firstChild);
    }
  }
  // Footer date: newest account "last_checked", else newest signal "added".
  function initFooter() {
    if (window.ENC.ownFooter) return;
    load('companies.json').then(function (res) {
      var picks = picksFrom(arr(res));
      return Promise.all(picks.map(function (s) { return load('accounts/' + s + '.json'); })).then(function (accs) {
        var dates = accs.filter(function (a) { return a.ok; }).map(function (a) { return a.data.last_checked; });
        var d = maxDate(dates);
        if (d) return setFooterDate(d);
        return Promise.all(picks.map(function (s) { return load('signals/' + s + '.json'); })).then(function (sigs) {
          var added = [];
          sigs.forEach(function (r) { arr(r).forEach(function (x) { added.push(x.added); }); });
          setFooterDate(maxDate(added));
        });
      });
    });
  }

  document.addEventListener('DOMContentLoaded', function () { markNav(); initFooter(); });

  window.ENC = {
    C: C, load: load, arr: arr, picksFrom: picksFrom,
    defaultWeights: defaultWeights, score: score, segments: segments, band: band,
    esc: esc, src: src, page: page, isExternal: isExternal, hostOf: hostOf, safeUrl: safeUrl,
    parseDate: parseDate, fmtDate: fmtDate, daysAgo: daysAgo, isNew: isNew, newTag: newTag, maxDate: maxDate, todayUTC: todayUTC,
    notLoaded: notLoaded, REASONS: REASONS, ROLES: ROLES, STATUS: STATUS,
    stackBar: stackBar, legend: legend, shortName: shortName, byNewest: byNewest, SIG: SIG, sigType: sigType, topSignalType: topSignalType, sigTag: sigTag, setFooterDate: setFooterDate
  };
})();
