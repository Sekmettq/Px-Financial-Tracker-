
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

function onHash() {
  var v = detect() || firstValue;
  if (v && v !== active) setActive(v);
}