// Peer-Anchor Radar page logic. Everything renders from window.RADAR, which main.ts writes
// beside this page's folder; there is no network and no other data. The board can be searched,
// filtered (category, chain, TVL floor, watchlist), re-sorted, and every row opens a detail
// view with the model's working and the protocol's farm plan.

(function () {
  'use strict';
  var D = window.RADAR;
  if (!D) return;

  function el(id) { return document.getElementById(id); }
  function money(n) {
    if (n === null || n === undefined) return '—';
    if (n >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (n >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (n >= 1e3) return '$' + (n / 1e3).toFixed(1) + 'K';
    return '$' + Math.round(n);
  }
  function pct(x) {
    if (x === null || x === undefined) return '<span class="chains">n/a</span>';
    var cls = x >= 0 ? 'up' : 'down';
    return '<span class="' + cls + '">' + (x >= 0 ? '+' : '') + x.toFixed(1) + '%</span>';
  }
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function ageLabel(days) {
    if (days >= 730) return (days / 365.25).toFixed(1) + ' yrs';
    if (days >= 60) return Math.round(days / 30.4) + ' mo';
    return days + ' d';
  }

  // Header stats.
  el('model-version').textContent = D.model_version;
  el('as-of').textContent = D.as_of;
  el('stat-strip').innerHTML = [
    [D.board_size, 'protocols ranked'],
    [D.watchlist_size, 'watchlist covered in full'],
    [D.category_anchors, 'category anchors from peers'],
    [D.global_multiple.toFixed(2) + '×', 'global anchor (median cap/TVL, ' + D.global_peers + ' peers)'],
  ].map(function (s) { return '<span class="stat"><b>' + s[0] + '</b>' + s[1] + '</span>'; }).join('');

  // Filter options, in the order the data presents them.
  var cats = [], chains = [], seenC = {}, seenH = {};
  D.rows.forEach(function (r) {
    if (r.category && !seenC[r.category]) { seenC[r.category] = 1; cats.push(r.category); }
    r.chains.forEach(function (c) { if (!seenH[c]) { seenH[c] = 1; chains.push(c); } });
  });
  cats.sort(); chains.sort();
  el('f-category').innerHTML = '<option value="">All categories</option>' + cats.map(function (c) {
    return '<option>' + esc(c) + '</option>';
  }).join('');
  el('f-chain').innerHTML = '<option value="">All chains</option>' + chains.map(function (c) {
    return '<option>' + esc(c) + '</option>';
  }).join('');

  var bySlug = {};
  D.rows.forEach(function (r) { bySlug[r.slug] = r; });

  function currentRows() {
    var q = el('q').value.trim().toLowerCase();
    var cat = el('f-category').value;
    var chain = el('f-chain').value;
    var minTvl = Number(el('f-tvl').value);
    var watchOnly = el('f-watch').checked;
    var sort = el('f-sort').value;
    var out = D.rows.filter(function (r) {
      if (q && r.name.toLowerCase().indexOf(q) < 0 && r.slug.indexOf(q) < 0) return false;
      if (cat && r.category !== cat) return false;
      if (chain && r.chains.indexOf(chain) < 0) return false;
      if (r.tvl_usd < minTvl) return false;
      if (watchOnly && !r.on_watchlist) return false;
      return true;
    });
    var key = {
      rank: function (r) { return -r.implied_value_usd; },
      tvl: function (r) { return -r.tvl_usd; },
      change: function (r) { return -(r.change_7d === null ? -1e9 : r.change_7d); },
      age: function (r) { return -r.age_days; },
      multiple: function (r) { return -r.multiple; },
    }[sort];
    out.sort(function (a, b) { return key(a) - key(b) || a.rank - b.rank; });
    return out;
  }

  var selected = null;
  function render() {
    var rows = currentRows();
    el('count').textContent = rows.length + ' of ' + D.rows.length + ' shown';
    el('rows').innerHTML = rows.map(function (r) {
      return '<tr data-slug="' + esc(r.slug) + '"' + (r.slug === selected ? ' class="selected"' : '') + '>' +
        '<td class="num">' + r.rank + '</td>' +
        '<td><span class="name">' + esc(r.name) + '</span>' +
        (r.on_watchlist ? '<span class="tag watch">WATCHLIST</span>' : '') +
        '<span class="slug">' + esc(r.slug) + (r.category ? ' · ' + esc(r.category) : '') + '</span></td>' +
        '<td class="num value">' + money(r.implied_value_usd) + '</td>' +
        '<td class="num">' + money(r.tvl_usd) + '</td>' +
        '<td class="num">' + pct(r.change_7d) + '</td>' +
        '<td class="num">' + ageLabel(r.age_days) + '</td>' +
        '<td class="num">' + r.multiple.toFixed(2) + '×</td>' +
        '<td class="chains">' + esc(r.chains.slice(0, 3).join(', ')) + (r.chains.length > 3 ? ' +' + (r.chains.length - 3) : '') + '</td>' +
        '<td><button class="open" data-open="' + esc(r.slug) + '">Detail</button></td></tr>';
    }).join('');
  }

  function showDetail(slug) {
    var r = bySlug[slug];
    var box = el('detail');
    if (!r) { box.hidden = true; selected = null; return; }
    selected = slug;
    var cells = [
      ['Implied value', money(r.implied_value_usd), 'amber'],
      ['TVL', money(r.tvl_usd), ''],
      ['Anchor multiple', r.multiple.toFixed(2) + '×', ''],
      ['Momentum', r.momentum.toFixed(2) + '×', ''],
      ['Track record', r.age_factor.toFixed(2) + '× · ' + ageLabel(r.age_days), ''],
      ['Breadth', r.breadth_factor.toFixed(2) + '× · ' + r.chains.length + ' chain' + (r.chains.length === 1 ? '' : 's'), ''],
    ];
    box.innerHTML =
      '<h2>' + esc(r.name) + (r.on_watchlist ? '<span class="tag watch">WATCHLIST</span>' : '') + '</h2>' +
      '<p class="sub">Rank #' + r.rank + ' of ' + D.rows.length + ' · ' + esc(r.category || 'uncategorised') +
      ' · ' + esc(r.chains.join(', ')) + ' · records no token in the snapshot</p>' +
      '<div class="breakdown">' + cells.map(function (c) {
        return '<div class="cell"><div class="k">' + c[0] + '</div><div class="v ' + c[2] + '">' + c[1] + '</div></div>';
      }).join('') + '</div>' +
      '<p class="note">Implied = TVL × anchor × momentum × track record × breadth. Anchor: ' +
      esc(r.multiple_source) + '. Seven-day TVL change: ' + (r.change_7d === null ? 'not reported' : r.change_7d.toFixed(1) + '%') + '.</p>' +
      '<h3>Farm plan</h3><ol class="steps">' + r.steps.map(function (s) {
        return '<li>' + esc(s.text) + '.<span class="meta">Cost: <b>' + esc(s.cost) + '</b> · Time: <b>' + esc(s.time) + '</b></span></li>';
      }).join('') + '</ol>';
    box.hidden = false;
    render();
  }

  ['q', 'f-category', 'f-chain', 'f-tvl', 'f-sort', 'f-watch'].forEach(function (id) {
    el(id).addEventListener('input', render);
    el(id).addEventListener('change', render);
  });
  el('rows').addEventListener('click', function (ev) {
    var t = ev.target;
    var tr = t.closest ? t.closest('tr[data-slug]') : null;
    if (!tr) return;
    var slug = tr.getAttribute('data-slug');
    showDetail(slug);
    if (window.history && window.history.replaceState) {
      window.history.replaceState(null, '', '#' + slug);
    }
    el('detail').scrollIntoView({ block: 'start' });
  });

  el('live-rows').innerHTML = D.live.map(function (p) {
    var ratio = p.mcap_usd && p.tvl_usd ? (p.mcap_usd / p.tvl_usd).toFixed(2) + '×' : '—';
    return '<tr><td><span class="name">' + esc(p.name) + '</span></td><td>' + esc(p.symbol || '—') + '</td>' +
      '<td class="num">' + money(p.mcap_usd) + '</td><td class="num">' + money(p.tvl_usd) + '</td>' +
      '<td class="num">' + ratio + '</td><td class="chains">' + esc(p.category || '') + '</td></tr>';
  }).join('');

  render();
  var initial = window.location.hash.replace(/^#/, '');
  if (initial && bySlug[initial]) showDetail(initial);
})();
