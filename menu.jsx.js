(function (global) {
  'use strict';

  var SVG_NS = 'http://www.w3.org/2000/svg';
  var PAD = 6;

  function h(tag, attrs, kids) {
    var n = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      if (attrs[k] != null) n.setAttribute(k, attrs[k]);
    });
    (kids || []).forEach(function (c) {
      if (c != null) n.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
    });
    return n;
  }
  function svg(tag, attrs) {
    var n = document.createElementNS(SVG_NS, tag);
    Object.keys(attrs || {}).forEach(function (k) { n.setAttribute(k, attrs[k]); });
    return n;
  }
  function iconEl(cls, markup) {
    var s = h('span', { class: cls, 'aria-hidden': 'true' });
    if (markup) s.innerHTML = markup;
    return s;
  }
  function toArray(v) {
    return Array.isArray(v) ? v : v >= 0 ? [v] : [];
  }
  function resolve(target) {
    return typeof target === 'string' ? document.querySelector(target) : target;
  }
  function urlMatches(href) {
    try {
      var u = new URL(href, location.href);
      if (u.origin !== location.origin || u.pathname !== location.pathname) return false;
      return !u.hash || u.hash === location.hash;
    } catch (e) {
      return false;
    }
  }

  function mount(target, options) {
    var container = resolve(target);
    if (!container) throw new Error('BranchedMenu.mount: container not found');

    var o = Object.assign(
      {
        items: [],
        defaultOpen: 0,
        defaultActive: '',
        onSelect: null,
        onToggle: null,
        rowHeight: 36,
        indent: 50,
        trunk: 18,
        radius: 10,
        label: 'Main menu'
      },
      options
    );

    var rowH = o.rowHeight;
    var r = Math.min(o.radius, rowH / 2 - 2);
    var endX = o.indent - 8;
    var rowY = function (k) { return PAD + k * rowH + rowH / 2; };
    var branchD = function (k) {
      return 'M ' + o.trunk + ' ' + (rowY(k) - r) + ' A ' + r + ' ' + r + ' 0 0 0 ' + (o.trunk + r) + ' ' + rowY(k) + ' H ' + endX;
    };
    var reachD = function (k) {
      return 'M ' + o.trunk + ' 0 V ' + (rowY(k) - r) + ' A ' + r + ' ' + r + ' 0 0 0 ' + (o.trunk + r) + ' ' + rowY(k) + ' H ' + endX;
    };
    var reachLen = function (k) { return rowY(k) - r + (Math.PI * r) / 2 + (endX - o.trunk - r); };

    var nav = h('nav', { class: 'branched-menu', 'aria-label': o.label });
    nav.style.setProperty('--bm-row', rowH + 'px');
    nav.style.setProperty('--bm-indent', o.indent + 'px');
    nav.style.setProperty('--bm-trunk', o.trunk + 'px');

    var openSet = new Set(toArray(o.defaultOpen));
    var active = '';
    var sections = []; // { head, sec, kids: [{ data, el, reach, len }], hasKids }

    function setActive(value, silent) {
      active = value;
      sections.forEach(function (s) {
        if (!s.hasKids) {
          if (s.leafValue === value) s.head.setAttribute('data-active', '');
          else s.head.removeAttribute('data-active');
          if (s.leafValue === value) s.head.setAttribute('aria-current', 'page');
          else s.head.removeAttribute('aria-current');
        }
        s.kids.forEach(function (k) {
          var on = k.data.value === value;
          if (on) { k.el.setAttribute('data-active', ''); k.el.setAttribute('aria-current', 'page'); }
          else { k.el.removeAttribute('data-active'); k.el.removeAttribute('aria-current'); }
          k.reach.style.strokeDashoffset = on ? 0 : k.len;
        });
      });
    }

    function setOpen(i, isOpen, silent) {
      var s = sections[i];
      if (!s || !s.hasKids) return;
      if (isOpen) openSet.add(i); else openSet['delete'](i);
      if (isOpen) s.sec.setAttribute('data-open', ''); else s.sec.removeAttribute('data-open');
      s.head.setAttribute('aria-expanded', String(isOpen));
      s.kids.forEach(function (k) { k.el.tabIndex = isOpen ? 0 : -1; });
      if (!silent && o.onToggle) o.onToggle(i, isOpen, o.items[i]);
    }

    function selectValue(value, item) {
      setActive(value);
      if (o.onSelect) o.onSelect(value, item);
    }

    o.items.forEach(function (item, i) {
      var kids = item.children || [];
      var hasKids = kids.length > 0;
      var isNode = Boolean(item.circle);
      var sec = h('div', { class: 'branched-menu__section' });

      var head = h(hasKids ? 'button' : 'a', {
        class: 'branched-menu__head' + (isNode ? ' branched-menu__head--node' : '')
      });
      if (hasKids) head.setAttribute('type', 'button');
      else head.setAttribute('href', item.href || '#' + (item.value || item.label));
      if (isNode) {
        head.appendChild(iconEl('branched-menu__node', item.icon));
        head.appendChild(h('span', {}, [item.label]));
      } else {
        head.appendChild(document.createTextNode(item.label));
      }
      sec.appendChild(head);

      var entry = { head: head, sec: sec, kids: [], hasKids: hasKids, leafValue: item.value || item.label };
      sections.push(entry);

      if (hasKids) {
        var bodyH = PAD * 2 + kids.length * rowH;
        var body = h('div', { class: 'branched-menu__body' });
        var fold = h('div', { class: 'branched-menu__fold' });
        var tree = h('div', { class: 'branched-menu__tree' });
        tree.style.height = bodyH + 'px';

        var lines = svg('svg', { class: 'branched-menu__lines', width: o.indent, height: bodyH, 'aria-hidden': 'true' });
        lines.appendChild(svg('path', { class: 'branched-menu__base', d: 'M ' + o.trunk + ' 0 V ' + (rowY(kids.length - 1) - r) }));
        kids.forEach(function (_, k) { lines.appendChild(svg('path', { class: 'branched-menu__base', d: branchD(k) })); });
        var reaches = kids.map(function (_, k) {
          var p = svg('path', { class: 'branched-menu__reach', d: reachD(k) });
          p.style.strokeDasharray = reachLen(k);
          p.style.strokeDashoffset = reachLen(k);
          lines.appendChild(p);
          return p;
        });
        tree.appendChild(lines);

        kids.forEach(function (kid, k) {
          var a = h('a', { class: 'branched-menu__item', href: kid.href || '#' + kid.value });
          if (kid.icon) a.appendChild(iconEl('branched-menu__icon', kid.icon));
          a.appendChild(h('span', { class: 'branched-menu__label' }, [kid.label]));
          a.addEventListener('click', function () { selectValue(kid.value, kid); });
          tree.appendChild(a);
          entry.kids.push({ data: kid, el: a, reach: reaches[k], len: reachLen(k) });
        });

        fold.appendChild(tree);
        body.appendChild(fold);
        sec.appendChild(body);
        head.addEventListener('click', function () { setOpen(i, !openSet.has(i)); });
      } else {
        head.addEventListener('click', function () { selectValue(entry.leafValue, item); });
      }
      nav.appendChild(sec);
    });

    container.appendChild(nav);

    // Apply initial open state without firing callbacks, then pick the active item.
    sections.forEach(function (s, i) { setOpen(i, openSet.has(i), true); });

    function detect() {
      var hash = location.hash.slice(1);
      var found = '';
      sections.forEach(function (s) {
        s.kids.forEach(function (k) {
          if (found) return;
          if (k.data.href ? urlMatches(k.data.href) : hash === k.data.value) found = k.data.value;
        });
      });
      return found;
    }
    var first = '';
    sections.some(function (s, i) {
      if (s.hasKids && openSet.has(i)) { first = s.kids[0].data.value; return true; }
      return false;
    });
    setActive(o.defaultActive || detect() || first);

    function onHash() {
      var v = detect();
      if (v && v !== active) setActive(v);
    }
    global.addEventListener('hashchange', onHash);

    return {
      el: nav,
      getActive: function () { return active; },
      select: function (value) { setActive(value); },
      toggle: function (i, force) { setOpen(i, force == null ? !openSet.has(i) : force); },
      destroy: function () {
        global.removeEventListener('hashchange', onHash);
        nav.remove();
      }
    };
  }

  /* Wires the mobile off-canvas behaviour: toggle button, scrim, Escape, close on link tap. */
  function sidebar(options) {
    var aside = resolve(options.sidebar);
    var button = resolve(options.button);
    if (!aside || !button) throw new Error('BranchedMenu.sidebar: sidebar or button not found');
    var query = global.matchMedia('(max-width: 800px)');

    var scrim = h('div', { class: 'branched-sidebar__scrim' });
    document.body.appendChild(scrim);

    function set(isOpen) {
      if (isOpen) { aside.setAttribute('data-open', ''); scrim.setAttribute('data-open', ''); }
      else { aside.removeAttribute('data-open'); scrim.removeAttribute('data-open'); }
      button.setAttribute('aria-expanded', String(isOpen));
    }
    set(false);

    button.addEventListener('click', function () { set(!aside.hasAttribute('data-open')); });
    scrim.addEventListener('click', function () { set(false); });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && aside.hasAttribute('data-open')) { set(false); button.focus(); }
    });
    aside.addEventListener('click', function (e) {
      if (query.matches && e.target.closest && e.target.closest('.branched-menu__item')) set(false);
    });
    query.addEventListener('change', function () { set(false); });

    return { open: function () { set(true); }, close: function () { set(false); } };
  }

  var api = { mount: mount, sidebar: sidebar };
  global.BranchedMenu = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : this);

var pcQuery = window.matchMedia('(min-width: 801px)');
var menuBtn = document.getElementById('menu-toggle');
if (menuBtn) {
  menuBtn.setAttribute('aria-expanded', 'true');
  menuBtn.addEventListener('click', function () {
    if (!pcQuery.matches) return;
    var collapsed = document.body.classList.toggle('sidebar-collapsed');
    menuBtn.setAttribute('aria-expanded', String(!collapsed));
  });
}
//This is the javascript for the menu subject to change


  var allDropdowns = document.querySelectorAll('.dropdown');

  function setOpen(dropdown, isOpen) {
    dropdown.classList.toggle('fd-open', isOpen);
    dropdown.querySelector('.dropdown-btn').setAttribute('aria-expanded', isOpen);
  }

  allDropdowns.forEach(function (dropdown) {
    var button  = dropdown.querySelector('.dropdown-btn');
    var label   = dropdown.querySelector('.label');
    var options = dropdown.querySelectorAll('.dropdown-menu a');

    // 1. Button opens or closes this menu, and closes all the others
    button.addEventListener('click', function (event) {
      event.stopPropagation();

      allDropdowns.forEach(function (other) {
        if (other !== dropdown) setOpen(other, false);
      });

      setOpen(dropdown, !dropdown.classList.contains('fd-open'));
    });

    // 2. Choosing an option updates the label and closes the menu
    options.forEach(function (option) {
      option.addEventListener('click', function (event) {
        event.preventDefault();
        label.textContent = option.textContent;
        setOpen(dropdown, false);
      });
    });
  });

  // 3. Click anywhere else closes every menu
  document.addEventListener('click', function () {
    allDropdowns.forEach(function (dropdown) {
      setOpen(dropdown, false);
    });
  });

  // 4. Escape closes every menu
  document.addEventListener('keydown', function (event) {
    if (event.key === 'Escape') {
      allDropdowns.forEach(function (dropdown) {
        setOpen(dropdown, false);
      });
    }
  });




var rates = { TTD: 1, USD: 0.1472, EUR: 0.135, GBP: 0.112, CAD: 0.205, JMD: 23.5 };
var baseTotals = { income: 0, expenses: 0, balance: 0 };

function applyCurrency(code) {
  document.querySelectorAll('.stat .code').forEach(function (el) {
    el.textContent = code;
    el.classList.remove('swap'); void el.offsetWidth; el.classList.add('swap');
  });
  document.querySelectorAll('.stat .amount').forEach(function (el) {
    var value = baseTotals[el.dataset.key] * rates[code];
    el.textContent = value.toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    });
    el.classList.remove('pulse'); void el.offsetWidth; el.classList.add('pulse');
  });
}


/* add here */


/* This is the cash table*/
var expenseCategories = ['Housing', 'Groceries', 'Transport', 'Utilities', 'Dining out', 'Health', 'Entertainment', 'Other'];
var incomeCategories = ['Salary', 'Side income', 'Other income'];
var colors = ['#4fd1c5', '#fb923c', '#a5b4fc', '#facc15', '#f472b6', '#a3e635', '#38bdf8', '#94a3b8'];

var currencyCode = 'TTD';
var entries = [];
var rows = [];
var totalSpent = 0;
var pinned = null;
var hovered = null;

var svgNS = 'http://www.w3.org/2000/svg';
var centerX = 70;
var centerY = 55;
var radius = 36;
var thickness = 12;
var circumference = 2 * Math.PI * radius;

var ring = document.getElementById('spend-ring');
var slices = [];
var leaders;


try {
  var savedEntries = JSON.parse(localStorage.getItem('px-entries'));
  entries = Array.isArray(savedEntries) ? savedEntries.filter(function (entry) {
    return entry && typeof entry.date === 'string' && entry.amount > 0 && !entry.example;
  }) : [];
  entries.forEach(function (entry) {
    if (!(entry.sheet > 0)) entry.sheet = 1;
    if (entry.done === undefined) entry.done = true;
  });
} catch (e) {
  entries = [];
}

function saveEntries() {
  var real = entries.filter(function (entry) { return !entry.example; });
  try { localStorage.setItem('px-entries', JSON.stringify(real)); } catch (e) {}
}

function convert(amount) {
  return amount * rates[currencyCode];
}

function formatMoney(amount, decimals) {
  return convert(amount).toLocaleString('en-US', {
    minimumFractionDigits: decimals || 0,
    maximumFractionDigits: decimals || 0
  });
}

function formatPercent(percent) {
  if (percent > 0 && percent < 1) return '<1%';
  return Math.round(percent) + '%';
}

function escapeText(text) {
  var div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML.replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function currentMonth() {
  var now = new Date();
  return now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0');
}


var exampleMonth = '';

function addExampleEntries() {
  exampleMonth = activeMonth;
  var day = activeMonth === currentMonth() ? new Date().getDate() : 28;
  function add(plannedDay, description, category, type, amount) {
    var d = Math.min(plannedDay, day);
    entries.push({
      date: activeMonth + '-' + String(d).padStart(2, '0'),
      description: description,
      category: category,
      type: type,
      amount: amount,
      example: true
    });
  }
  add(1, 'Salary', 'Salary', 'income', 9500);
  add(12, 'Freelance project', 'Side income', 'income', 900);
  add(1, 'Rent', 'Housing', 'expense', 3200);
  add(8, 'Electricity and water', 'Utilities', 'expense', 410);
  add(9, 'Internet and phone', 'Utilities', 'expense', 260);
  add(3, 'Groceries', 'Groceries', 'expense', 295);
  add(7, 'Groceries', 'Groceries', 'expense', 295);
  add(11, 'Groceries', 'Groceries', 'expense', 295);
  add(14, 'Groceries', 'Groceries', 'expense', 295);
  add(5, 'Fuel', 'Transport', 'expense', 240);
  add(10, 'Taxi', 'Transport', 'expense', 280);
  add(6, 'Lunch out', 'Dining out', 'expense', 140);
  add(13, 'Dinner out', 'Dining out', 'expense', 240);
  add(9, 'Pharmacy', 'Health', 'expense', 180);
  add(12, 'Streaming and cinema', 'Entertainment', 'expense', 290);
}

function getTotals() {
  var income = 0;
  var expenses = 0;
  var byCategory = {};
  entries.forEach(function (entry) {
    if (entry.date.slice(0, 7) !== activeMonth) return;
    if (!entry.example && entry.sheet !== activeSheet) return;
    if (entry.type === 'income') {
      income += entry.amount;
    } else {
      expenses += entry.amount;
      byCategory[entry.category] = (byCategory[entry.category] || 0) + entry.amount;
    }
  });
  return { income: income, expenses: expenses, byCategory: byCategory };
}


if (ring) {
  var track = document.createElementNS(svgNS, 'circle');
  track.setAttribute('class', 'spend-track');
  track.setAttribute('cx', centerX);
  track.setAttribute('cy', centerY);
  track.setAttribute('r', radius);
  ring.appendChild(track);

  expenseCategories.forEach(function (name, i) {
    var slice = document.createElementNS(svgNS, 'circle');
    slice.setAttribute('class', 'spend-slice');
    slice.setAttribute('cx', centerX);
    slice.setAttribute('cy', centerY);
    slice.setAttribute('r', radius);
    slice.setAttribute('transform', 'rotate(-90 ' + centerX + ' ' + centerY + ')');
    slice.setAttribute('data-category', i);
    slice.style.stroke = colors[i];
    slice.style.strokeDasharray = '0 ' + circumference;
    slice.style.strokeDashoffset = '0';
    ring.appendChild(slice);
    slices.push(slice);
  });

  leaders = document.createElementNS(svgNS, 'g');
  ring.appendChild(leaders);
}


function spaceOut(labels) {
  var gap = 9.5;
  var top = 7;
  var bottom = 103;
  labels.sort(function (a, b) { return a.y - b.y; });
  for (var i = 0; i < labels.length; i++) {
    if (labels[i].y < top) labels[i].y = top;
    if (i > 0 && labels[i].y < labels[i - 1].y + gap) labels[i].y = labels[i - 1].y + gap;
  }
  var last = labels.length - 1;
  if (last >= 0 && labels[last].y > bottom) {
    labels[last].y = bottom;
    for (var j = last - 1; j >= 0; j--) {
      if (labels[j].y > labels[j + 1].y - gap) labels[j].y = labels[j + 1].y - gap;
    }
  }
}

function drawLeaders(items) {
  var edge = radius + thickness / 2 + 0.8;
  var left = [];
  var right = [];

  items.forEach(function (item) {
    item.y = centerY + item.sin * (edge + 4);
    if (item.side === 1) right.push(item); else left.push(item);
  });
  spaceOut(left);
  spaceOut(right);

  leaders.innerHTML = items.map(function (item) {
    var startX = centerX + item.cos * edge;
    var startY = centerY + item.sin * edge;
    var bendX = centerX + item.cos * (edge + 4);
    var bendY = centerY + item.sin * (edge + 4);
    var endX = centerX + item.side * (edge + 11);
    var textX = endX + item.side * 2.2;
    var anchor = item.side === 1 ? 'start' : 'end';
    var path = 'M' + startX + ' ' + startY + ' L' + bendX + ' ' + bendY + ' L' + endX + ' ' + item.y;

    return '<g class="leader" data-category="' + item.row.index + '">' +
      '<path d="' + path + '" style="stroke:' + colors[item.row.index] + '"></path>' +
      '<text x="' + textX + '" y="' + (item.y + 2.5) + '" text-anchor="' + anchor + '">' +
      formatPercent(item.row.amount / totalSpent * 100) + '</text></g>';
  }).join('');
}


function activeCategory() {
  var current = hovered !== null ? hovered : pinned;
  if (current === null) return null;
  var stillThere = rows.some(function (row) { return row.index === current; });
  return stillThere ? current : null;
}

function showActive() {
  var active = activeCategory();

  slices.forEach(function (slice, i) {
    slice.classList.toggle('active', active === i);
    slice.classList.toggle('faded', active !== null && active !== i);
  });

  document.querySelectorAll('.leader').forEach(function (leader) {
    var i = Number(leader.getAttribute('data-category'));
    leader.classList.toggle('faded', active !== null && active !== i);
  });

  document.querySelectorAll('.spend-row').forEach(function (row) {
    var i = Number(row.getAttribute('data-category'));
    row.classList.toggle('active', active === i);
    row.classList.toggle('faded', active !== null && active !== i);
  });

  var center = document.getElementById('spend-center');
  if (totalSpent === 0) {
    center.innerHTML = '<small>' + escapeText(periodLabel()) + '</small><b>None</b>';
  } else if (active === null) {
    center.innerHTML = '<small>Spent ' + currencyCode + '</small><b>' + formatMoney(totalSpent) + '</b>';
  } else {
    var row = rows.filter(function (r) { return r.index === active; })[0];
    center.innerHTML = '<small>' + escapeText(expenseCategories[active]) + '</small>' +
      '<b>' + formatPercent(row.amount / totalSpent * 100) + '</b>' +
      '<span>' + currencyCode + ' ' + formatMoney(row.amount) + '</span>';
  }
}

var lastDonutKey = '';

function periodLabel() {
  return activeMonth === currentMonth() ? 'This Month' : monthLabel(activeMonth);
}

function restartDonut() {
  slices.forEach(function (slice) {
    slice.style.transition = 'none';
    slice.style.strokeDasharray = '0 ' + circumference;
  });
  void ring.getBoundingClientRect();
  slices.forEach(function (slice) {
    slice.style.transition = '';
  });
}

function drawChart() {
  var totals = getTotals();
  totalSpent = totals.expenses;

  var donutKey = activeSheet + '|' + activeMonth;
  if (donutKey !== lastDonutKey) {
    lastDonutKey = donutKey;
    pinned = null;
    hovered = null;
    restartDonut();
  }

  rows = expenseCategories.map(function (name, i) {
    return { name: name, index: i, amount: totals.byCategory[name] || 0 };
  }).filter(function (row) {
    return row.amount > 0;
  }).sort(function (a, b) {
    return b.amount - a.amount;
  });

  slices.forEach(function (slice) {
    slice.style.strokeDasharray = '0 ' + circumference;
  });

  var used = 0;
  var items = [];
  rows.forEach(function (row) {
    var length = row.amount / totalSpent * circumference;
    var visible = rows.length > 1 ? Math.max(0, length - 1.2) : length;
    slices[row.index].style.strokeDasharray = visible + ' ' + (circumference - visible);
    slices[row.index].style.strokeDashoffset = String(-used);

    var middle = (used + length / 2) / circumference * 2 * Math.PI - Math.PI / 2;
    var cos = Math.cos(middle);
    items.push({ row: row, cos: cos, sin: Math.sin(middle), side: cos >= 0 ? 1 : -1 });
    used += length;
  });
  drawLeaders(items);

  var list = document.getElementById('spend-list');
  if (rows.length === 0) {
    list.innerHTML = '<div class="spend-empty">Nothing spent yet ' + (activeMonth === currentMonth() ? 'this month' : 'in ' + monthLabel(activeMonth)) + '.<br>' +
      '<button type="button" class="spend-link" id="spend-load">Load example data</button></div>';
  } else {
    list.innerHTML = rows.map(function (row) {
      return '<button type="button" class="spend-row" data-category="' + row.index + '">' +
        '<span class="spend-dot" style="background:' + colors[row.index] + '"></span>' +
        '<span class="spend-text">' +
        '<span class="spend-name">' + escapeText(row.name) + '</span>' +
        '<span class="spend-amount">' + formatMoney(row.amount) + '</span>' +
        '</span></button>';
    }).join('');
  }

  var hasExamples = entries.some(function (entry) { return entry.example; });
  document.getElementById('spend-note').hidden = !hasExamples;
  showActive();
}


/* This is the hold to save */
var flippers = [];
var activeSheet = 1;

function realEntries() {
  return entries.filter(function (entry) { return !entry.example; });
}

function entriesOf(sheet) {
  return realEntries().filter(function (entry) { return entry.sheet === sheet; });
}

function sheetCount() {
  var count = 0;
  realEntries().forEach(function (entry) {
    if (entry.sheet > count) count = entry.sheet;
  });
  return count;
}

function monthsOf(sheet) {
  var list = [];
  entriesOf(sheet).forEach(function (entry) {
    var key = entry.date.slice(0, 7);
    if (list.indexOf(key) === -1) list.push(key);
  });
  return list.sort();
}

function sheetMonth(sheet) {
  var list = monthsOf(sheet);
  return list.length ? list[list.length - 1] : currentMonth();
}

function shiftMonth(key, amount) {
  var parts = key.split('-');
  var d = new Date(Number(parts[0]), Number(parts[1]) - 1 + amount, 1);
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
}

function monthLabel(key) {
  var parts = key.split('-');
  return monthNames[Number(parts[1]) - 1] + ' ' + parts[0];
}

activeSheet = Math.max(1, sheetCount());
var activeMonth = currentMonth();
var monthsPerPage = 12;

function goToSheet(number) {
  activeSheet = number;
  activeMonth = sheetMonth(activeSheet);
  updateAll();
}

function renderMonthButtons() {
  var prev = document.getElementById('month-prev');
  var next = document.getElementById('month-next');
  if (!prev || !next) return;

  var months = monthsOf(activeSheet);
  prev.hidden = !months.some(function (key) { return key < activeMonth; });
  next.disabled = months.indexOf(activeMonth) === -1;
}

function entryFormReady() {
  var amountField = document.getElementById('entry-amount');
  var descriptionField = document.getElementById('entry-description');
  if (!amountField || !descriptionField) return false;
  return parseFloat(amountField.value) > 0 && descriptionField.value.trim() !== '';
}

function addEntryFromForm() {
  if (!entryFormReady()) return false;

  var result = true;
  var months = monthsOf(activeSheet);
  if (months.length >= monthsPerPage) {
    var following = shiftMonth(months[months.length - 1], 1);
    activeSheet = sheetCount() + 1;
    if (following > activeMonth) activeMonth = following;
    result = 'fresh';
  }

  var amount = parseFloat(document.getElementById('entry-amount').value);
  var description = document.getElementById('entry-description').value.trim();
  var parts = activeMonth.split('-');
  var lastDay = new Date(Number(parts[0]), Number(parts[1]), 0).getDate();
  var day = activeMonth + '-' + String(Math.min(new Date().getDate(), lastDay)).padStart(2, '0');

  entries.push({
    date: day,
    description: description,
    category: entryCategory,
    type: entryType.toLowerCase(),
    amount: Math.round(amount / rates[currencyCode] * 10000) / 10000,
    sheet: activeSheet,
    done: false
  });
  saveEntries();

  document.getElementById('entry-description').value = '';
  document.getElementById('entry-amount').value = '';
  return result;
}

function unsavedCount() {
  return realEntries().filter(function (entry) {
    return entry.sheet === activeSheet && entry.date.slice(0, 7) === activeMonth && !entry.done;
  }).length;
}

function finishCard() {
  var count = 0;
  realEntries().forEach(function (entry) {
    if (entry.sheet !== activeSheet) return;
    if (entry.date.slice(0, 7) !== activeMonth) return;
    if (entry.done) return;
    entry.done = true;
    count++;
  });
  if (count > 0) saveEntries();
  return count;
}

function updateHoldButtons() {
  var ready = unsavedCount() > 0;
  document.querySelectorAll('[data-hold-save]').forEach(function (button) {
    button.disabled = !ready;
  });
}


/* This is the cash flow and budgeting */
var monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function shortNumber(value) {
  if (value >= 1000) return (Math.round(value / 100) / 10) + 'k';
  return String(Math.round(value * 10) / 10);
}

function niceStep(max) {
  var power = Math.pow(10, Math.floor(Math.log10(max)));
  var fraction = max / power;
  var step = 10;
  if (fraction <= 1) step = 1;
  else if (fraction <= 1.5) step = 1.5;
  else if (fraction <= 2) step = 2;
  else if (fraction <= 2.5) step = 2.5;
  else if (fraction <= 5) step = 5;
  return step * power;
}

function getMonth(key, sheet) {
  var income = 0;
  var expenses = 0;
  var byCategory = {};
  entriesOf(sheet).forEach(function (entry) {
    if (!entry.done) return;
    if (entry.date.slice(0, 7) !== key) return;
    if (entry.type === 'income') {
      income += entry.amount;
    } else {
      expenses += entry.amount;
      byCategory[entry.category] = (byCategory[entry.category] || 0) + entry.amount;
    }
  });
  return { income: income, expenses: expenses, byCategory: byCategory };
}

function pageMonths() {
  var months = monthsOf(activeSheet);
  var first = months.length ? months[0] : activeMonth;
  var last = months.length ? months[months.length - 1] : activeMonth;
  if (activeMonth > last) last = activeMonth;

  var list = [];
  var key = first;
  while (key <= last && list.length < monthsPerPage) {
    list.push({ key: key, label: monthNames[Number(key.slice(5, 7)) - 1] });
    key = shiftMonth(key, 1);
  }
  return list;
}


function drawGroups(barsBox, stackBox, groups) {
  if (groups.length === 0) {
    barsBox.innerHTML = '<div class="spend-empty">Nothing to show yet.</div>';
    stackBox.innerHTML = '<div class="spend-empty">Nothing to show yet.</div>';
    return;
  }

  var rate = rates[currencyCode];
  var widest = 1;
  var tallest = 1;
  var anyActive = groups.some(function (group) { return group.active; });
  groups.forEach(function (group) {
    var total = 0;
    group.bars.forEach(function (bar) {
      if (bar.value > widest) widest = bar.value;
    });
    group.segs.forEach(function (seg) { total += seg.value; });
    if (total > tallest) tallest = total;
  });

  barsBox.innerHTML = groups.map(function (group, g) {
    return '<div class="flow-group' + (group.active ? ' active' : '') + '">' +
      '<div class="flow-top">' +
      '<span class="flow-name">' + escapeText(group.label) + '</span>' +
      '<span class="flow-amount' + (group.over ? ' over' : '') + '">' + group.note + '</span>' +
      '</div>' +
      group.bars.map(function (bar) {
        return '<div class="flow-bar"><span class="flow-fill" style="width:' + (bar.value / widest * 100) +
          '%;background:' + bar.color + ';animation-delay:' + (g * 70) + 'ms"></span></div>';
      }).join('') +
      '</div>';
  }).join('');

  barsBox.classList.toggle('has-active', anyActive);

  var step = niceStep(tallest * rate / 4);
  var count = Math.ceil(tallest * rate / step - 0.000001);
  var top = step * count;
  var ticks = '';
  var lines = '';
  for (var i = 0; i <= count; i++) {
    var place = i * step / top * 100;
    ticks += '<span style="bottom:' + place + '%">' + (i === 0 ? '0' : shortNumber(i * step)) + '</span>';
    if (i > 0) lines += '<div class="flow-line" style="bottom:' + place + '%"></div>';
  }

  var columns = groups.map(function (group, g) {
    return '<div class="flow-column' + (group.active ? ' active' : '') + '">' + group.segs.map(function (seg, s) {
      var height = seg.value * rate / top * 100;
      if (height <= 0) return '';
      var delay = g * 70 + (group.segs.length - 1 - s) * 150;
      return '<div class="flow-seg" style="height:' + height + '%;background:' + seg.color +
        ';color:' + seg.text + ';animation-delay:' + delay + 'ms">' +
        (height >= 6 ? formatMoney(seg.value) : '') + '</div>';
    }).join('') + '</div>';
  }).join('');

  var names = groups.map(function (group) {
    return '<span' + (group.active ? ' class="active"' : '') + '>' + escapeText(group.label) + '</span>';
  }).join('');
  var minWidth = 'min-width:' + (groups.length * 56) + 'px';

  stackBox.innerHTML = '<div class="flow-axis">' + ticks + '</div>' +
    '<div class="flow-scroll">' +
    '<div class="flow-plot' + (anyActive ? ' has-active' : '') + '" style="' + minWidth + '">' + lines + columns + '</div>' +
    '<div class="flow-names" style="' + minWidth + '">' + names + '</div>' +
    '</div>';
}


function drawSpentChart() {
  var totals = getMonth(activeMonth, activeSheet);
  var groups = [];

  expenseCategories.forEach(function (name) {
    var spent = totals.byCategory[name] || 0;
    if (spent === 0) return;

    groups.push({
      label: name,
      over: false,
      note: formatMoney(spent),
      bars: [{ value: spent, color: 'var(--accent-light)' }],
      segs: [{ value: spent, color: 'var(--accent-light)', text: '#0b0b0d' }]
    });
  });

  drawGroups(document.getElementById('flow-spent-bars'), document.getElementById('flow-spent-stack'), groups);
}

function drawCashChart() {
  var groups = pageMonths().map(function (month) {
    var totals = getMonth(month.key, activeSheet);
    var left = totals.income - totals.expenses;
    var group = {
      label: month.label,
      active: month.key === activeMonth,
      over: false,
      note: formatMoney(totals.income) + ' in / ' + formatMoney(totals.expenses) + ' out',
      bars: [
        { value: totals.income, color: 'var(--income)' },
        { value: totals.expenses, color: 'var(--expense)' }
      ],
      segs: []
    };
    if (left > 0) group.segs.push({ value: left, color: 'var(--income)', text: '#0b0b0d' });
    group.segs.push({ value: totals.expenses, color: 'var(--expense)', text: '#0b0b0d' });
    return group;
  });

  var hasData = groups.some(function (group) {
    return group.bars[0].value > 0 || group.bars[1].value > 0;
  });
  drawGroups(document.getElementById('flow-cash-bars'), document.getElementById('flow-cash-stack'), hasData ? groups : []);
}

function drawFlow() {
  if (!document.getElementById('flow-cash-bars')) return;

  document.getElementById('flow-currency').textContent = currencyCode;
  var monthText = document.getElementById('flow-month');
  if (monthText) monthText.textContent = monthLabel(activeMonth);
  drawSpentChart();
  drawCashChart();
}


/* Examples only live in the month they were loaded */
function dropOldExamples() {
  var hasExamples = entries.some(function (entry) { return entry.example; });
  if (!hasExamples) return;
  if (activeMonth === exampleMonth && currentMonth() === exampleMonth) return;

  entries = entries.filter(function (entry) { return !entry.example; });
  pinned = null;
  hovered = null;
}

/* Undo only reaches entries from the month and page you are viewing */
function lastUndoable() {
  for (var i = entries.length - 1; i >= 0; i--) {
    var entry = entries[i];
    if (entry.example) continue;
    if (entry.sheet !== activeSheet) continue;
    if (entry.date.slice(0, 7) !== activeMonth) continue;
    return i;
  }
  return -1;
}

function updateAll() {
  dropOldExamples();

  if (ring) {
    var totals = getTotals();
    baseTotals = {
      income: totals.income,
      expenses: totals.expenses,
      balance: totals.income - totals.expenses
    };
    applyCurrency(currencyCode);
    drawChart();

    var monthTitle = document.querySelector('.month');
    if (monthTitle) monthTitle.textContent = periodLabel();

    var undo = document.getElementById('entry-undo');
    var undoAt = lastUndoable();
    if (undo) {
      undo.hidden = undoAt === -1;
      if (undoAt !== -1) {
        var last = entries[undoAt];
        undo.textContent = 'Undo last entry: ' + last.description + ' (' + currencyCode + ' ' + formatMoney(last.amount, 2) + ')';
      }
    }
  }

  updateHoldButtons();
  flippers.forEach(function (flipper) { flipper.render(); });
  renderMonthButtons();
  drawFlow();
}


function categoryOf(event) {
  var target = event.target.closest('[data-category]');
  return target ? Number(target.getAttribute('data-category')) : null;
}

function watchCategories(element) {
  element.addEventListener('pointerover', function (event) {
    if (event.pointerType !== 'mouse') return;
    var category = categoryOf(event);
    if (category !== null) { hovered = category; showActive(); }
  });
  element.addEventListener('pointerleave', function (event) {
    if (event.pointerType !== 'mouse') return;
    hovered = null;
    showActive();
  });
  element.addEventListener('click', function (event) {
    var category = categoryOf(event);
    if (category === null) return;
    pinned = pinned === category ? null : category;
    showActive();
  });
}

if (ring) {
  watchCategories(document.getElementById('spend-list'));
  watchCategories(ring);

  document.getElementById('spend-list').addEventListener('click', function (event) {
    if (event.target.id === 'spend-load') {
      addExampleEntries();
      saveEntries();
      updateAll();
    }
  });

  document.getElementById('spend-clear').addEventListener('click', function () {
    entries = entries.filter(function (entry) { return !entry.example; });
    pinned = null;
    hovered = null;
    saveEntries();
    updateAll();
  });

  document.getElementById('entry-undo').addEventListener('click', function () {
    var undoAt = lastUndoable();
    if (undoAt !== -1) entries.splice(undoAt, 1);
    saveEntries();
    updateAll();
  });
}

var currencyMenu = document.querySelector('.dropdown');

if (currencyMenu) {
  currencyMenu.querySelectorAll('.dropdown-menu a').forEach(function (option) {
    option.addEventListener('click', function () {
      var code = option.textContent.trim();
      if (rates[code] === undefined) return;
      currencyCode = code;
      var amountLabel = document.getElementById('entry-amount-label');
      if (amountLabel) amountLabel.textContent = 'Amount (' + currencyCode + ')';
      pinned = null;
      hovered = null;
      updateAll();
    });
  });
}

var monthPrev = document.getElementById('month-prev');
var monthNext = document.getElementById('month-next');

if (monthPrev && monthNext) {
  monthNext.addEventListener('click', function () {
    if (monthNext.disabled) return;
    activeMonth = shiftMonth(activeMonth, 1);
    updateAll();
  });

  monthPrev.addEventListener('click', function () {
    var earlier = monthsOf(activeSheet).filter(function (key) { return key < activeMonth; });
    if (earlier.length === 0) return;
    activeMonth = earlier[earlier.length - 1];
    updateAll();
  });
}


var entryBox = document.getElementById('entry-box');
var settleTimer;
var entryType = 'Expense';
var entryCategory = expenseCategories[0];
var typeDropdown;
var categoryDropdown;

function closeDropdown(dropdown) {
  dropdown.classList.remove('fd-open');
  dropdown.querySelector('.dropdown-btn').setAttribute('aria-expanded', false);
}

function makeDropdown(box) {
  box.innerHTML = '<div class="dropdown">' +
    '<button type="button" class="dropdown-btn" aria-haspopup="true" aria-expanded="false">' +
    '<span class="label"></span> <span class="arrow">▼</span></button>' +
    '<div class="dropdown-menu"></div></div>';

  var dropdown = box.firstChild;
  dropdown.querySelector('.dropdown-btn').addEventListener('click', function (event) {
    event.stopPropagation();
    var opening = !dropdown.classList.contains('fd-open');
    document.querySelectorAll('.dropdown').forEach(closeDropdown);
    if (opening) {
      dropdown.classList.add('fd-open');
      dropdown.querySelector('.dropdown-btn').setAttribute('aria-expanded', true);
    }
  });
  return dropdown;
}

function fillDropdown(dropdown, names, chosen, onChoose) {
  var menu = dropdown.querySelector('.dropdown-menu');
  dropdown.querySelector('.label').textContent = chosen;
  menu.innerHTML = names.map(function (name) {
    return '<a href="#">' + escapeText(name) + '</a>';
  }).join('');

  menu.querySelectorAll('a').forEach(function (option) {
    option.addEventListener('click', function (event) {
      event.preventDefault();
      dropdown.querySelector('.label').textContent = option.textContent;
      closeDropdown(dropdown);
      onChoose(option.textContent);
    });
  });
}

function fillCategories() {
  var names = entryType === 'Income' ? incomeCategories : expenseCategories;
  entryCategory = names[0];
  fillDropdown(categoryDropdown, names, entryCategory, function (name) {
    entryCategory = name;
  });
}

if (entryBox) {
  var entryToggle = entryBox.querySelector('.entry-toggle');

  entryToggle.addEventListener('click', function () {
    var opening = !entryBox.classList.contains('fd-open');
    clearTimeout(settleTimer);
    entryBox.classList.remove('settled');
    entryBox.classList.toggle('fd-open', opening);
    entryToggle.setAttribute('aria-expanded', opening);
    if (opening) {
      settleTimer = setTimeout(function () {
        entryBox.classList.add('settled');
      }, 700);
    }
  });

  typeDropdown = makeDropdown(document.getElementById('entry-type'));
  categoryDropdown = makeDropdown(document.getElementById('entry-category'));

  fillDropdown(typeDropdown, ['Expense', 'Income'], entryType, function (name) {
    entryType = name;
    fillCategories();
  });
  fillCategories();
}

document.addEventListener('click', function (event) {
  document.querySelectorAll('.dropdown').forEach(function (dropdown) {
    if (!dropdown.contains(event.target)) closeDropdown(dropdown);
  });
}, true);

document.addEventListener('keydown', function (event) {
  if (event.key === 'Escape') document.querySelectorAll('.dropdown').forEach(closeDropdown);
});

var entryForm = document.getElementById('entry-form');

if (entryForm) {
  entryForm.addEventListener('submit', function (event) {
    event.preventDefault();
    var added = addEntryFromForm();
    if (!added) return;

    document.getElementById('entry-description').focus();
    updateAll();
    if (added === 'fresh') HoldButton.toast('Page full - started a fresh page');
  });
}

document.addEventListener('hold', function (event) {
  if (!event.target.hasAttribute('data-hold-save')) return;
  if (finishCard() === 0) return;

  updateAll();
  
});

['entry-amount', 'entry-description'].forEach(function (id) {
  var field = document.getElementById(id);
  if (field) field.addEventListener('input', updateHoldButtons);
});

updateAll();







(function () {
  var TAP_MS = 250;
  var HIT_PAD = 10;
  var linear = function (t) { return t; };
  var easeOut = function (t) { return 1 - Math.pow(1 - t, 3); };

  /* Toast */
  var toastEl = null;
  var toastTimer = 0;
  function toast(text) {
    if (!toastEl) {
      toastEl = document.createElement('div');
      toastEl.className = 'hb-toast';
      toastEl.setAttribute('role', 'status');
      toastEl.setAttribute('aria-live', 'polite');
      document.body.appendChild(toastEl);
    }
    toastEl.textContent = text || 'Saved!';
    clearTimeout(toastTimer);
    toastEl.setAttribute('data-show', 'true');
    toastTimer = setTimeout(function () {
      toastEl.setAttribute('data-show', 'false');
    }, 2200);
  }

  /* Button  */
  function labelPair(text, doneText) {
    var wrap = document.createElement('span');
    wrap.className = 'hold-button__label';
    var idle = document.createElement('span');
    idle.className = 'hold-button__idle';
    idle.textContent = text;
    var done = document.createElement('span');
    done.className = 'hold-button__done';
    done.textContent = doneText;
    wrap.appendChild(idle);
    wrap.appendChild(done);
    return wrap;
  }

  function init(btn) {
    if (btn.__holdButton) return;
    btn.__holdButton = true;

    var holdTime = Number(btn.dataset.holdTime) || 2000;
    var releaseTime = 200;
    var resetAfter = 1200;
    var doneLabel = btn.dataset.doneLabel || 'Saved';
    var toastText = btn.dataset.toast === undefined ? 'Saved!' : btn.dataset.toast;
    var text = btn.textContent.trim() || 'Hold to save';

    btn.type = 'button';
    btn.classList.add('hold-button');
    btn.setAttribute('data-phase', 'idle');
    btn.setAttribute('data-direction', btn.dataset.fillDirection === 'up' ? 'up' : 'right');
    btn.textContent = '';

    var pulse = document.createElement('span');
    pulse.className = 'hold-button__pulse';
    pulse.setAttribute('aria-hidden', 'true');

    var clip = document.createElement('span');
    clip.className = 'hold-button__clip';
    clip.setAttribute('aria-hidden', 'true');
    var fill = document.createElement('span');
    fill.className = 'hold-button__fill';
    fill.appendChild(labelPair(text, doneLabel));
    var crest = document.createElement('span');
    crest.className = 'hold-button__crest';
    crest.appendChild(labelPair(text, doneLabel));
    clip.appendChild(fill);
    clip.appendChild(crest);

    var hint = document.createElement('span');
    hint.className = 'hold-button__sr';
    hint.textContent = 'Press and hold for ' + Math.round(holdTime / 100) / 10 + ' seconds to confirm';
    var hintId = 'hb-hint-' + Math.random().toString(36).slice(2, 8);
    hint.id = hintId;
    btn.setAttribute('aria-describedby', hintId);

    btn.appendChild(pulse);
    btn.appendChild(labelPair(text, doneLabel));
    btn.appendChild(clip);
    btn.appendChild(hint);

    var phase = 'idle';
    var inputKind = null;
    var pointerId = null;
    var startTime = 0;
    var rect = null;
    var completeTimer = 0;
    var resetTimer = 0;
    var m = { raf: 0, p: 0, from: 0, to: 0, start: 0 };

    function go(next, kind) {
      phase = next;
      inputKind = kind || null;
      btn.setAttribute('data-phase', next);
    }
    function clearTimers() {
      clearTimeout(completeTimer);
      clearTimeout(resetTimer);
    }
    function drive(to, duration, ease) {
      cancelAnimationFrame(m.raf);
      m.from = m.p;
      m.to = to;
      m.start = performance.now();
      function step(now) {
        var t = duration > 0 ? Math.min(1, (now - m.start) / duration) : 1;
        m.p = m.from + (m.to - m.from) * ease(t);
        btn.style.setProperty('--hb-p', m.p.toFixed(4));
        if (t < 1) { m.raf = requestAnimationFrame(step); return; }
        m.raf = 0;
        if (m.to === 1) complete();
      }
      m.raf = requestAnimationFrame(step);
    }
    function complete() {
      if (phase !== 'holding') return;
      if (performance.now() - startTime < holdTime - 50) return;
      clearTimers();
      go('done', inputKind);
      btn.dispatchEvent(new CustomEvent('hold', { bubbles: true }));
      if (toastText !== 'off') toast(toastText);
      resetTimer = setTimeout(function () {
        go('idle');
        drive(0, releaseTime, easeOut);
      }, resetAfter);
    }
    function begin(kind) {
      if (btn.disabled || phase !== 'idle') return false;
      startTime = performance.now();
      rect = btn.getBoundingClientRect();
      go('holding', kind);
      drive(1, holdTime, linear);
      completeTimer = setTimeout(complete, holdTime + 100);
      return true;
    }
    function release(drifted) {
      if (phase !== 'holding') return;
      clearTimers();
      var held = performance.now() - startTime;
      go('idle');
      drive(0, releaseTime, easeOut);
      if (!drifted && held < TAP_MS) btn.dispatchEvent(new CustomEvent('tap', { bubbles: true }));
    }
    function endPointer(e, drifted) {
      if (e.pointerId !== pointerId) return;
      pointerId = null;
      try {
        if (btn.hasPointerCapture(e.pointerId)) btn.releasePointerCapture(e.pointerId);
      } catch (_) {}
      release(drifted);
    }

    btn.addEventListener('pointerdown', function (e) {
      if (e.button !== 0 || !e.isPrimary || pointerId !== null) return;
      if (!begin('pointer')) return;
      pointerId = e.pointerId;
      try { btn.setPointerCapture(e.pointerId); } catch (_) {}
    });
    btn.addEventListener('pointermove', function (e) {
      if (e.pointerId !== pointerId || !rect) return;
      var out = e.clientX < rect.left - HIT_PAD || e.clientX > rect.right + HIT_PAD ||
                e.clientY < rect.top - HIT_PAD || e.clientY > rect.bottom + HIT_PAD;
      if (out) endPointer(e, true);
    });
    btn.addEventListener('pointerup', function (e) { endPointer(e, false); });
    btn.addEventListener('pointercancel', function (e) { endPointer(e, true); });
    btn.addEventListener('lostpointercapture', function (e) { endPointer(e, true); });
    btn.addEventListener('pointerleave', function (e) {
      if (e.pointerType !== 'touch') endPointer(e, true);
    });
    btn.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        if (inputKind === 'key') release(true);
        return;
      }
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        if (!e.repeat) begin('key');
      }
    });
    btn.addEventListener('keyup', function (e) {
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        if (inputKind === 'key') release(false);
      }
    });
    btn.addEventListener('contextmenu', function (e) { e.preventDefault(); });

    window.addEventListener('blur', function () { release(true); });
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) release(true);
    });
  }

  function initAll(root) {
    (root || document).querySelectorAll('[data-hold-button]').forEach(init);
  }

  window.HoldButton = { init: init, initAll: initAll, toast: toast };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () { initAll(); });
  } else {
    initAll();
  }
})();



/* Section 1 */

document.querySelectorAll(".entry-flipper").forEach(function (flipper) {

    var label = flipper.querySelector(".current-entry");
    var prevButton = flipper.querySelector(".flip-prev");
    var nextButton = flipper.querySelector(".flip-next");

    function render() {
      var count = sheetCount();

      if (activeSheet > count + 1) activeSheet = count + 1;
      if (activeSheet < 1) activeSheet = 1;

      var items = entriesOf(activeSheet).length;
      label.textContent = "Current entry: " + activeSheet + (items ? " - " + items + (items === 1 ? " item" : " items") : " - fresh");
      prevButton.hidden = (activeSheet <= 1);
      nextButton.disabled = (activeSheet > count);
    }

    nextButton.addEventListener("click", function () {
      if (nextButton.disabled) return;
      goToSheet(activeSheet + 1);
    });

    prevButton.addEventListener("click", function () {
      if (activeSheet > 1) {
        goToSheet(activeSheet - 1);
      }
    });

    flippers.push({ render: render });

    render();

  });
  
/* Goals: money set aside from the year-end balance */

function getYearTotal() {
  var months = pageMonths();
  var total = 0;

  entries.forEach(function (entry) {
    if (!entry.done) return;
    if (entry.sheet !== activeSheet) return;

    var inPage = months.some(function (month) {
      return month.key === entry.date.slice(0, 7);
    });
    if (!inPage) return;

    if (entry.type === 'income') {
      total += entry.amount;
    } else {
      total -= entry.amount;
    }
  });

  return total;
}


var goals = [];

try {
  var savedGoals = JSON.parse(localStorage.getItem('px-goals'));
  goals = Array.isArray(savedGoals) ? savedGoals.filter(function (goal) {
    return goal && typeof goal.name === 'string' && goal.target > 0;
  }) : [];
  goals.forEach(function (goal) {
    if (!(goal.sheet > 0)) goal.sheet = 1;
    if (!(goal.saved >= 0)) goal.saved = 0;
  });
} catch (e) {
  goals = [];
}

function saveGoals() {
  try { localStorage.setItem('px-goals', JSON.stringify(goals)); } catch (e) {}
}

function sheetGoals() {
  return goals.filter(function (goal) {
    return goal.sheet === activeSheet;
  });
}

function goalsAllocated() {
  var total = 0;
  sheetGoals().forEach(function (goal) {
    total += goal.saved;
  });
  return total;
}

function availableBalance() {
  return getYearTotal() - goalsAllocated();
}

function toBase(value) {
  return Math.round(value / rates[currencyCode] * 10000) / 10000;
}


function drawYearTotal() {
  var el = document.querySelector('.year-amount');
  if (!el) return;

  var text = formatMoney(availableBalance(), 2);
  if (el.textContent === text) return;

  el.textContent = text;
  el.classList.remove('pulse'); void el.offsetWidth; el.classList.add('pulse');
}


function goalError(text) {
  var hint = document.getElementById('goal-hint');
  hint.textContent = text;
  hint.classList.add('goal-error');
}

function drawGoals() {
  var list = document.getElementById('goal-list');
  if (!list) return;

  document.getElementById('goal-target-label').textContent = 'Target (' + currencyCode + ')';

  var hint = document.getElementById('goal-hint');
  hint.classList.remove('goal-error');
  hint.textContent = 'Available to set aside: ' + currencyCode + ' ' + formatMoney(availableBalance(), 2);

  var items = sheetGoals();
  if (items.length === 0) {
    list.innerHTML = '<div class="spend-empty">No goals yet. Add one above and set money aside from your year-end balance.</div>';
    return;
  }

  list.innerHTML = items.map(function (goal) {
    var percent = Math.min(100, goal.saved / goal.target * 100);

    return '<div class="goal-row" data-id="' + goal.id + '">' +
      '<div class="flow-top">' +
      '<span class="flow-name">' + escapeText(goal.name) + '</span>' +
      '<span class="flow-amount">' + formatPercent(percent) + '</span>' +
      '</div>' +
      '<div class="flow-bar"><span class="flow-fill" style="width:' + percent + '%;background:var(--accent-light)"></span></div>' +
      '<p class="goal-meta">' + currencyCode + ' ' + formatMoney(goal.saved, 2) + ' of ' + formatMoney(goal.target, 2) + '</p>' +
      '<div class="goal-actions">' +
      '<input type="number" min="0" step="any" inputmode="decimal" placeholder="Amount" aria-label="Amount to add to ' + escapeText(goal.name) + '">' +
      '<button type="button" class="flip-button" data-act="add">Add</button>' +
      '<button type="button" class="flip-button" data-act="del">Delete</button>' +
      '</div></div>';
  }).join('');
}


function addToGoal(goal, row) {
  var amount = toBase(parseFloat(row.querySelector('input').value));
  if (!(amount > 0)) return false;

  if (goal.saved >= goal.target) {
    HoldButton.toast('Goal already reached');
    return false;
  }

  var room = goal.target - goal.saved;
  if (amount > room) amount = room;

  if (amount > availableBalance() + 0.0001) {
    HoldButton.toast('Not enough left in your year-end balance');
    return false;
  }

  goal.saved += amount;
  return true;
}

function deleteGoal(id) {
  goals = goals.filter(function (goal) {
    return goal.id !== id;
  });
}


var goalForm = document.getElementById('goal-form');

if (goalForm) {
  goalForm.addEventListener('submit', function (event) {
    event.preventDefault();

    var name = document.getElementById('goal-name').value.trim();
    var target = parseFloat(document.getElementById('goal-target').value);
    var start = toBase(parseFloat(document.getElementById('goal-start').value) || 0);

    if (!name || !(target > 0)) {
      goalError('Enter a name and a target above 0.');
      return;
    }
    if (start > toBase(target) + 0.0001) {
      goalError('Set aside no more than the target.');
      return;
    }
    if (start > availableBalance() + 0.0001) {
      goalError('Not enough left in your year-end balance.');
      return;
    }

    goals.unshift({
      id: Date.now(),
      name: name,
      target: toBase(target),
      saved: start,
      sheet: activeSheet
    });
    saveGoals();

    goalForm.reset();
    setGoalOpen(false);
    updateAll();
  });
}

var goalListBox = document.getElementById('goal-list');

if (goalListBox) {
  goalListBox.addEventListener('click', function (event) {
    var button = event.target.closest('button[data-act]');
    if (!button) return;

    var row = button.closest('.goal-row');
    var id = Number(row.getAttribute('data-id'));
    var goal = goals.filter(function (item) { return item.id === id; })[0];
    if (!goal) return;

    if (button.getAttribute('data-act') === 'del') {
      deleteGoal(id);
    } else if (!addToGoal(goal, row)) {
      return;
    }

    saveGoals();
    updateAll();
  });
}


/* Add a goal box opens and closes */
var goalBox = document.getElementById('goal-box');
var goalToggle = document.getElementById('goal-toggle');
var goalTimer;

function setGoalOpen(open) {
  if (!goalBox) return;

  clearTimeout(goalTimer);
  goalBox.classList.remove('settled');
  goalBox.classList.toggle('fd-open', open);
  goalToggle.setAttribute('aria-expanded', open);

  if (open) {
    goalTimer = setTimeout(function () {
      goalBox.classList.add('settled');
    }, 700);
  }
}

if (goalToggle) {
  goalToggle.addEventListener('click', function () {
    setGoalOpen(!goalBox.classList.contains('fd-open'));
  });
}


var updateMonthView = updateAll;

updateAll = function () {
  updateMonthView();
  drawYearTotal();
  drawGoals();
};

/* Draw everything once more now that the goals code is loaded */
updateAll();


/* This is the net worth page */

var netWorthSection = document.getElementById('net-worth');
var ringLength = 2 * Math.PI * 38;
var nwMonths = [];
var nwPicked = '';
var nwLastMonth = '';


function nwSum(list) {
  var total = 0;
  list.forEach(function (value) { total += value; });
  return total;
}

function nwEmpty(text) {
  return '<div class="spend-empty">' + text + '</div>';
}

function nwSetText(id, amount) {
  var el = document.getElementById(id);
  var text = formatMoney(amount, 2);
  if (el.textContent === text) return;

  el.textContent = text;
  el.classList.remove('pulse'); void el.offsetWidth; el.classList.add('pulse');
}

function nwIncomeOf(key, category) {
  var total = 0;
  entriesOf(activeSheet).forEach(function (entry) {
    if (!entry.done) return;
    if (entry.type !== 'income') return;
    if (entry.category !== category) return;
    if (entry.date.slice(0, 7) !== key) return;
    total += entry.amount;
  });
  return total;
}

/* One item for each month on this page, with running totals */
function nwGetMonths() {
  var runningIn = 0;
  var runningOut = 0;

  return pageMonths().map(function (month) {
    var data = getMonth(month.key, activeSheet);
    runningIn += data.income;
    runningOut += data.expenses;

    return {
      key: month.key,
      label: month.label,
      income: data.income,
      expenses: data.expenses,
      byCategory: data.byCategory,
      runningIn: runningIn,
      runningOut: runningOut,
      net: runningIn - runningOut
    };
  });
}

function nwList(name) {
  return nwMonths.map(function (month) { return month[name]; });
}


/* Stats and the goal ring */
function drawNetWorthStats(net, target, hasData) {
  nwSetText('nw-now', net);
  nwSetText('nw-left', Math.max(0, target - net));
  nwSetText('nw-goal', target);

  var note = document.getElementById('nw-note');
  if (!hasData) {
    note.textContent = 'Add entries in Income & Expense Tracking, then hold to save them.';
  } else if (target > 0) {
    note.textContent = 'Net worth is money in minus money out from saved entries. Your goal is the total of your savings goals.';
  } else {
    note.textContent = 'Add a savings goal in Cash Flow & Budgeting to set a net worth goal.';
  }
}

function restartNetWorthRing() {
  var ring = document.getElementById('nw-ring');
  ring.style.transition = 'none';
  ring.style.strokeDasharray = '0 ' + ringLength;
  void ring.getBoundingClientRect();
  ring.style.transition = '';
}

function drawNetWorthRing(net, target) {
  var percent = 0;
  if (target > 0) percent = Math.max(0, Math.min(100, net / target * 100));

  document.getElementById('nw-ring').style.strokeDasharray = (ringLength * percent / 100) + ' ' + ringLength;
  document.getElementById('nw-pct').textContent = target > 0 ? percent.toFixed(2) + '%' : '–';
  document.getElementById('nw-pct-sub').textContent = target > 0 ? 'of ' + formatMoney(target, 2) : 'No goal yet';
}

function drawNetWorthGoals() {
  var box = document.getElementById('nw-goals');
  var items = sheetGoals();

  if (items.length === 0) {
    box.innerHTML = nwEmpty('No goals yet. Add one in Cash Flow & Budgeting.');
    return;
  }

  box.innerHTML = items.map(function (goal) {
    var percent = Math.min(100, goal.saved / goal.target * 100);

    return '<div class="nw-goal">' +
      '<div class="flow-top">' +
      '<span class="flow-name">' + escapeText(goal.name) + '</span>' +
      '<span class="flow-amount">' + formatPercent(percent) + '</span>' +
      '</div>' +
      '<div class="flow-bar"><span class="flow-fill" style="width:' + percent + '%;background:var(--accent-light)"></span></div>' +
      '<p class="goal-meta">' + currencyCode + ' ' + formatMoney(goal.saved, 2) + ' of ' + formatMoney(goal.target, 2) + '</p>' +
      '</div>';
  }).join('');
}


/* Net worth bars */
function showNetWorthMonth(key) {
  document.querySelectorAll('#nw-bars .flow-column').forEach(function (column) {
    column.classList.toggle('active', column.getAttribute('data-key') === key);
  });
  document.querySelectorAll('#nw-bars .flow-names span').forEach(function (name) {
    name.classList.toggle('active', name.getAttribute('data-key') === key);
  });

  var info = document.getElementById('nw-info');
  var found = nwMonths.filter(function (month) { return month.key === key; })[0];

  if (!found) {
    info.textContent = 'Tap a bar to see the month';
    return;
  }
  info.textContent = monthLabel(key) + ': ' + currencyCode + ' ' + formatMoney(found.net, 2) +
    ' (' + formatMoney(found.income, 2) + ' in, ' + formatMoney(found.expenses, 2) + ' out)';
}

function drawNetWorthBars(hasData) {
  var box = document.getElementById('nw-bars');

  if (!hasData) {
    box.innerHTML = nwEmpty('Nothing saved yet.');
    showNetWorthMonth('');
    return;
  }

  var biggest = 1;
  nwMonths.forEach(function (month) {
    if (Math.abs(month.net) > biggest) biggest = Math.abs(month.net);
  });

  var minWidth = 'min-width:' + (nwMonths.length * 48) + 'px';

  var columns = nwMonths.map(function (month, i) {
    var height = Math.abs(month.net) / biggest * 100;
    if (month.net !== 0 && height < 2) height = 2;
    var color = month.net < 0 ? 'var(--expense)' : 'var(--accent-light)';

    return '<div class="flow-column" data-key="' + month.key + '">' +
      '<div class="flow-seg" style="height:' + height + '%;background:' + color + ';animation-delay:' + (i * 70) + 'ms"></div></div>';
  }).join('');

  var names = nwMonths.map(function (month) {
    return '<span data-key="' + month.key + '">' + escapeText(month.label) + '</span>';
  }).join('');

  box.innerHTML = '<div class="flow-scroll">' +
    '<div class="flow-plot has-active" style="' + minWidth + '">' + columns + '</div>' +
    '<div class="flow-names" style="' + minWidth + '">' + names + '</div>' +
    '</div>';

  var key = nwMonths[nwMonths.length - 1].key;
  nwMonths.forEach(function (month) {
    if (month.key === activeMonth) key = activeMonth;
  });
  nwMonths.forEach(function (month) {
    if (month.key === nwPicked) key = nwPicked;
  });
  showNetWorthMonth(key);
}


/* Money in vs money out line chart */
function drawNetWorthLine(hasData) {
  var box = document.getElementById('nw-line');

  if (!hasData) {
    box.innerHTML = nwEmpty('Nothing saved yet.');
    return;
  }

  var width = 600;
  var height = 180;
  var pad = 12;
  var count = nwMonths.length;
  var highest = 1;

  nwMonths.forEach(function (month) {
    if (month.runningIn > highest) highest = month.runningIn;
    if (month.runningOut > highest) highest = month.runningOut;
  });

  function xAt(i) {
    return count > 1 ? pad + i * (width - pad * 2) / (count - 1) : width / 2;
  }

  function yAt(value) {
    return height - pad - value / highest * (height - pad * 2);
  }

  function points(name) {
    return nwMonths.map(function (month, i) {
      return xAt(i).toFixed(1) + ',' + yAt(month[name]).toFixed(1);
    }).join(' ');
  }

  function dots(name, color, label) {
    return nwMonths.map(function (month, i) {
      return '<circle class="nw-dot" style="--i:' + i + '" cx="' + xAt(i).toFixed(1) + '" cy="' + yAt(month[name]).toFixed(1) +
        '" r="3.5" fill="' + color + '"><title>' + escapeText(month.label + ' ' + label + ': ' + formatMoney(month[name], 2)) + '</title></circle>';
    }).join('');
  }

  var area = 'M' + xAt(0) + ',' + (height - pad) + ' L' + points('runningIn').split(' ').join(' L') +
    ' L' + xAt(count - 1) + ',' + (height - pad) + ' Z';

  box.innerHTML = '<svg class="nw-svg" viewBox="0 0 ' + width + ' ' + height + '" role="img" aria-label="Money in versus money out">' +
    '<line class="nw-base" x1="' + pad + '" y1="' + (height - pad) + '" x2="' + (width - pad) + '" y2="' + (height - pad) + '"></line>' +
    '<path class="nw-area" d="' + area + '"></path>' +
    '<polyline class="nw-line" pathLength="1" stroke="var(--income)" points="' + points('runningIn') + '"></polyline>' +
    '<polyline class="nw-line" pathLength="1" stroke="var(--expense)" points="' + points('runningOut') + '"></polyline>' +
    dots('runningIn', 'var(--income)', 'money in') + dots('runningOut', 'var(--expense)', 'money out') +
    '</svg>' +
    '<div class="nw-range"><span>' + escapeText(monthLabel(nwMonths[0].key)) + '</span>' +
    '<span>' + escapeText(monthLabel(nwMonths[count - 1].key)) + '</span></div>';
}


/* Tables */
var nwRow = 0;

function nwCell(value) {
  return '<td>' + (value ? formatMoney(value, 2) : '–') + '</td>';
}

function nwGrowth(list) {
  if (list.length < 2) return '<td>–</td>';

  var change = list[list.length - 1] - list[0];
  var percent = '';
  if (list[0] !== 0) percent = ' ' + (change / Math.abs(list[0]) * 100).toFixed(1) + '%';

  return '<td class="' + (change < 0 ? 'nw-dn' : 'nw-up') + '">' +
    (change < 0 ? '▼ ' : '▲ ') + formatMoney(Math.abs(change), 2) + percent + '</td>';
}

function nwTableRow(label, list, last, style) {
  var html = '<tr class="' + (style || '') + '" style="--r:' + nwRow + '"><td>' + escapeText(label) + '</td>' +
    list.map(nwCell).join('') + last + '</tr>';
  nwRow++;
  return html;
}

function nwTableHead(lastName) {
  return '<thead><tr><th></th>' + nwMonths.map(function (month) {
    return '<th>' + escapeText(month.label) + '</th>';
  }).join('') + '<th>' + lastName + '</th></tr></thead>';
}

function drawNetWorthTables(hasData) {
  var first = document.getElementById('nw-table-1');
  var second = document.getElementById('nw-table-2');

  if (!hasData) {
    first.innerHTML = nwEmpty('Nothing saved yet.');
    second.innerHTML = nwEmpty('Nothing saved yet.');
    return;
  }

  nwRow = 0;
  first.innerHTML = '<table class="nw-table">' + nwTableHead('Growth') + '<tbody>' +
    nwTableRow('Money in (running)', nwList('runningIn'), nwGrowth(nwList('runningIn'))) +
    nwTableRow('Money out (running)', nwList('runningOut'), nwGrowth(nwList('runningOut'))) +
    nwTableRow('Net worth', nwList('net'), nwGrowth(nwList('net')), 'grp') +
    '</tbody></table>';

  nwRow = 0;
  var body = nwTableRow('Money in', nwList('income'), '<td>' + formatMoney(nwSum(nwList('income')), 2) + '</td>', 'grp');

  incomeCategories.forEach(function (name) {
    var list = nwMonths.map(function (month) { return nwIncomeOf(month.key, name); });
    if (nwSum(list) > 0) body += nwTableRow(name, list, '<td>' + formatMoney(nwSum(list), 2) + '</td>');
  });

  body += nwTableRow('Money out', nwList('expenses'), '<td>' + formatMoney(nwSum(nwList('expenses')), 2) + '</td>', 'grp');

  expenseCategories.forEach(function (name) {
    var list = nwMonths.map(function (month) { return month.byCategory[name] || 0; });
    if (nwSum(list) > 0) body += nwTableRow(name, list, '<td>' + formatMoney(nwSum(list), 2) + '</td>');
  });

  second.innerHTML = '<table class="nw-table">' + nwTableHead('Total') + '<tbody>' + body + '</tbody></table>';
}


function drawNetWorth(fresh) {
  if (!netWorthSection || netWorthSection.hidden) return;

  if (nwLastMonth !== activeMonth) {
    nwPicked = '';
    nwLastMonth = activeMonth;
  }

  nwMonths = nwGetMonths();

  var hasData = nwMonths.some(function (month) {
    return month.income > 0 || month.expenses > 0;
  });
  var net = nwMonths[nwMonths.length - 1].net;
  var target = 0;
  sheetGoals().forEach(function (goal) { target += goal.target; });

  if (fresh) restartNetWorthRing();

  drawNetWorthStats(net, target, hasData);
  drawNetWorthRing(net, target);
  drawNetWorthGoals();
  drawNetWorthBars(hasData);
  drawNetWorthLine(hasData);
  drawNetWorthTables(hasData);
}


if (netWorthSection) {
  document.getElementById('nw-bars').addEventListener('click', function (event) {
    var column = event.target.closest('.flow-column');
    if (!column) return;

    nwPicked = column.getAttribute('data-key');
    showNetWorthMonth(nwPicked);
  });

  /* Redraw with everything else, and replay when the page is opened */
  var updateBeforeNetWorth = updateAll;

  updateAll = function () {
    updateBeforeNetWorth();
    drawNetWorth(false);
  };

  window.addEventListener('hashchange', function () {
    setTimeout(function () { drawNetWorth(true); }, 0);
  });

  drawNetWorth(true);
}
