// Home page: room animation, Discord preview (demo.js holds the bot's real messages) and sticker packs.
(function () {
  const t = window.DUKE_T;
  const demo = window.DUKE_DEMO;
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

  function el(tag, cls, ...kids) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    node.append(...kids.filter((k) => k != null));
    return node;
  }

  function img(src, cls, alt = '') {
    const node = el('img', cls);
    node.src = src;
    node.alt = alt;
    return node;
  }

  /** Tabs with arrow keys; `show(index)` runs on every pick. */
  function wireTabs(buttons, show) {
    const pick = (i, focus) => {
      buttons.forEach((b, j) => {
        b.setAttribute('aria-selected', String(i === j));
        b.tabIndex = i === j ? 0 : -1;
      });
      if (focus) buttons[i].focus();
      show(i);
    };
    buttons.forEach((b, i) => {
      b.addEventListener('click', () => pick(i));
      b.addEventListener('keydown', (e) => {
        const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
        if (!step) return;
        e.preventDefault();
        pick((i + step + buttons.length) % buttons.length, true);
      });
    });
    return pick;
  }

  // ---------- Room animation ----------

  const video = document.getElementById('room-video');
  const pauseBtn = document.getElementById('room-pause');
  let playing = !calm;
  const labelPause = () => { pauseBtn.textContent = t(playing ? 'hero.pause' : 'hero.play'); };
  const syncVideo = (visible) => { if (playing && visible) video.play().catch(() => {}); else video.pause(); };
  pauseBtn.addEventListener('click', () => { playing = !playing; syncVideo(true); labelPause(); });
  new IntersectionObserver((entries) => syncVideo(entries[0].isIntersecting)).observe(video);

  // ---------- Discord preview ----------

  const SVG = {
    hash: '<path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" d="M10 3 8 21M16 3l-2 18M4 8.5h17M3 15.5h17"/>',
    lock: '<path fill="currentColor" d="M17 9V7A5 5 0 0 0 7 7v2a3 3 0 0 0-3 3v7a3 3 0 0 0 3 3h10a3 3 0 0 0 3-3v-7a3 3 0 0 0-3-3ZM9 7a3 3 0 0 1 6 0v2H9V7Z"/>',
    check: '<path fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" d="m4 13 5 5L20 7"/>',
    apps: '<g fill="currentColor"><circle cx="6" cy="7" r="4"/><circle cx="18" cy="7" r="4"/><circle cx="6" cy="18" r="4"/><circle cx="18" cy="18" r="4"/></g>',
    play: '<path fill="currentColor" d="M8 5.5v13a1 1 0 0 0 1.5.9l11-6.5a1 1 0 0 0 0-1.8l-11-6.5A1 1 0 0 0 8 5.5Z"/>',
  };
  function icon(name) {
    const node = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    node.setAttribute('viewBox', '0 0 24 24');
    node.setAttribute('aria-hidden', 'true');
    node.innerHTML = SVG[name]; // constants above, never page data
    return node;
  }

  const lang = () => window.DUKE_LANG();
  const guild = () => demo[lang()];
  const locale = () => (lang() === 'vi' ? 'vi-VN' : 'en-US');
  // Exported at a fixed moment; shifted so countdowns read as if the messages were sent just now
  const shift = Date.now() - demo.now;

  function clock(ms) {
    return new Date(ms).toLocaleTimeString(locale(), { hour: lang() === 'vi' ? '2-digit' : 'numeric', minute: '2-digit' });
  }

  function timestamp(seconds, style) {
    const ms = seconds * 1000 + shift;
    if (style === 'R') {
      const diff = (ms - Date.now()) / 1000;
      const [unit, size] = [['year', 31_536_000], ['month', 2_592_000], ['day', 86_400], ['hour', 3600], ['minute', 60], ['second', 1]]
        .find(([, s]) => Math.abs(diff) >= s * 0.99) ?? ['second', 1];
      return new Intl.RelativeTimeFormat(locale()).format(Math.round(diff / size), unit);
    }
    const date = new Date(ms).toLocaleDateString(locale(), { dateStyle: style === 'F' ? 'full' : 'long' });
    return `${date} ${t('dc.at')} ${clock(ms)}`;
  }

  function unicodeEmoji(char, cls = 'dc-emoji') {
    const code = [...char].map((c) => c.codePointAt(0)).filter((c) => c !== 0xfe0f).map((c) => c.toString(16)).join('-');
    return img(`./assets/img/twemoji/${code}.svg`, cls, char);
  }

  function dukeEmoji(name, cls = 'dc-emoji') {
    return img(`./assets/img/emoji/${name}.${name === 'loading_text' ? 'gif' : 'webp'}`, cls, `:duke_${name}:`);
  }

  function mention(text, color) {
    const node = el('span', 'dc-mention', `@${text}`);
    if (color) {
      node.style.color = color;
      node.style.background = `color-mix(in srgb, ${color} 14%, transparent)`;
    }
    return node;
  }

  const TOKEN = /<a?:duke_(?<duke>\w+):\d+>|<@&(?<role>\d+)>|<@(?<user>\d+)>|<t:(?<time>\d+):(?<style>\w)>|<(?<quiet>https?:[^>]+)>|(?<url>https?:\/\/[^\s<]+)|\*\*(?<bold>.+?)\*\*|\*(?<italic>.+?)\*|`(?<code>.+?)`|(?<emoji>\p{Extended_Pictographic}\uFE0F?)/gu;

  /** The part of Discord's markdown the bot uses. */
  function inline(text) {
    const out = [];
    let last = 0;
    for (const m of text.matchAll(TOKEN)) {
      out.push(text.slice(last, m.index));
      last = m.index + m[0].length;
      const g = m.groups;
      if (g.duke) out.push(dukeEmoji(g.duke));
      else if (g.role) out.push(mention(guild().roles[g.role].name, guild().roles[g.role].color));
      else if (g.user) out.push(mention(guild().users[g.user].name));
      else if (g.time) out.push(el('span', 'dc-stamp', timestamp(Number(g.time), g.style)));
      else if (g.quiet || g.url) out.push(el('span', 'dc-link', g.quiet || g.url));
      else if (g.bold) out.push(el('strong', '', ...inline(g.bold)));
      else if (g.italic) out.push(el('em', '', ...inline(g.italic)));
      else if (g.code) out.push(el('code', '', g.code));
      else out.push(unicodeEmoji(g.emoji));
    }
    out.push(text.slice(last));
    return out;
  }

  const lines = (text) => text.split('\n').map((l) => (l.startsWith('-# ')
    ? el('div', 'dc-sub', ...inline(l.slice(3)))
    : el('div', 'dc-line', ...inline(l))));

  function avatar(id, cls = 'dc-avatar') {
    if (id === 'bot') return img('./assets/img/logo-96.webp', cls);
    const user = guild().users[id];
    const node = el('span', `${cls} dc-letter`, user.name[0].toUpperCase());
    node.style.background = user.color;
    node.setAttribute('aria-hidden', 'true');
    return node;
  }

  const appBadge = () => el('span', 'dc-app', icon('check'), 'APP');

  function author(id) {
    const node = el('span', 'dc-name', id === 'bot' ? 'DukeTheBot' : guild().users[id].name);
    if (id !== 'bot') node.style.color = guild().users[id].color;
    return node;
  }

  function fields(list) {
    const box = el('div', 'dc-fields');
    list.forEach((f, i) => {
      const node = el('div', '', el('b', '', ...inline(f.name)), ...lines(f.value));
      if (f.inline) {
        // Discord puts up to three inline fields on a row, sharing 12 columns
        let start = i;
        while (start > 0 && list[start - 1].inline) start--;
        const col = (i - start) % 3;
        let size = col + 1;
        while (size < 3 && list[i - col + size]?.inline) size++;
        const span = 12 / size;
        node.style.gridColumn = `${col * span + 1} / ${(col + 1) * span + 1}`;
      } else node.style.gridColumn = '1 / 13';
      box.append(node);
    });
    return box;
  }

  function embed(e) {
    const node = el('div', `dc-embed${e.image ? ' has-image' : ''}`);
    node.style.setProperty('--c', `#${(e.color ?? 0).toString(16).padStart(6, '0')}`);
    if (e.author) node.append(el('div', 'dc-embed-author', ...inline(e.author.name)));
    if (e.title) node.append(el('div', `dc-embed-title${e.url ? ' dc-link' : ''}`, ...inline(e.title)));
    if (e.description) node.append(el('div', '', ...lines(e.description)));
    if (e.fields) node.append(fields(e.fields));
    if (e.thumbnail) {
      const person = e.thumbnail.url.match(/avatar-(\d+)$/)?.[1];
      node.append(el('div', 'dc-embed-thumb', person ? avatar(person, '') : img(e.thumbnail.url)));
    }
    if (e.image) node.append(el('div', 'dc-embed-image', img(e.image.url)));
    const foot = [e.footer?.text, e.timestamp && `${t('dc.today')} ${clock(Date.now())}`].filter(Boolean).join(' • ');
    if (foot) node.append(el('div', 'dc-embed-foot', e.footer?.icon_url ? img(e.footer.icon_url) : null, foot));
    return node;
  }

  function buttons(row) {
    const box = el('div', 'dc-buttons');
    for (const b of row.components) {
      box.append(el('span', `s${b.style}${b.disabled ? ' off' : ''}`, b.emoji ? unicodeEmoji(b.emoji.name, '') : null, b.label ?? null));
    }
    return box;
  }

  function media(m, clip) {
    const box = el('div', 'dc-media');
    box.style.cssText = `width:min(100%, ${m.w}px);aspect-ratio:${m.w}/${m.h}`;
    if (!clip) return (box.append(img(m.src)), box);
    const v = el('video');
    Object.assign(v, { src: m.src, poster: m.poster, preload: 'none', playsInline: true, muted: true, loop: true });
    const play = el('button', 'dc-play', icon('play'));
    play.type = 'button';
    play.setAttribute('aria-label', t('dc.play'));
    play.addEventListener('click', () => { play.remove(); v.controls = true; v.play().catch(() => {}); v.focus(); });
    box.append(v, play);
    return box;
  }

  function reference(m) {
    const ref = el('div', 'dc-ref');
    if (m.used) {
      ref.append(avatar(m.used.by), author(m.used.by), el('span', '', t('dc.used')), el('span', 'dc-cmd', icon('apps'), m.used.name));
    } else {
      ref.append(avatar(m.replyTo.from));
      if (m.replyTo.from === 'bot') ref.append(appBadge());
      ref.append(author(m.replyTo.from), el('span', 'dc-ref-text', m.replyTo.content ?? el('em', '', t('dc.attachment'))));
    }
    return ref;
  }

  function body(m) {
    const out = m.content ? lines(m.content) : [];
    const edited = m.edited && el('span', 'dc-edited', `(${t('dc.edited')})`);
    if (edited && out.length) out.at(-1).append(edited);
    if (m.image) out.push(media(m.image));
    if (m.video) out.push(media(m.video, true));
    for (const e of m.embeds ?? []) out.push(embed(e));
    for (const row of m.components ?? []) out.push(buttons(row));
    if (edited && !m.content) out.push(edited);
    if (m.reactions) {
      out.push(el('div', 'dc-reactions', ...m.reactions.map(([e, n]) => el('span', '', dukeEmoji(e.match(/duke_(\w+)/)[1], ''), String(n)))));
    }
    return out;
  }

  const LOADING_MS = 2400;
  let loadingTimer;

  function message(m, minutesAgo) {
    const head = el('div', '', author(m.from), m.from === 'bot' ? appBadge() : null, el('span', 'dc-time', clock(Date.now() - minutesAgo * 60_000)));
    const content = el('div', '');
    const node = el('div', 'dc-msg', m.used || m.replyTo ? reference(m) : null, avatar(m.from), head, content);
    if (m.loading && !calm) {
      // Auto repost answers with this emoji at once, then edits the same message into the video
      content.append(el('div', 'dc-line', dukeEmoji(m.loading.match(/duke_(\w+)/)[1], 'dc-emoji big')));
      loadingTimer = setTimeout(() => {
        content.replaceChildren(...body(m));
        toBottom();
      }, LOADING_MS);
    } else content.append(...body(m));
    return node;
  }

  const root = document.getElementById('dc');
  const side = el('div', 'dc-side');
  const head = el('div', 'dc-head');
  const log = el('div', 'dc-log');
  const input = el('div', 'dc-input');
  side.setAttribute('role', 'tablist');
  side.setAttribute('aria-orientation', 'vertical');
  log.id = 'dc-log';
  log.tabIndex = 0;
  log.setAttribute('role', 'tabpanel');
  input.setAttribute('aria-hidden', 'true');
  root.append(side, el('div', 'dc-main', head, log, input));
  const toBottom = () => { log.scrollTop = log.scrollHeight; };

  const KIND_ICON = { ticket: 'lock' };
  const sceneIcon = (s) => (s.kind === 'dm' ? img('./assets/img/logo-96.webp') : icon(KIND_ICON[s.kind] ?? 'hash'));
  let current = 0;

  function showScene(i) {
    current = i;
    const s = guild().scenes[i];
    clearTimeout(loadingTimer);
    head.replaceChildren(sceneIcon(s), s.name);
    input.textContent = `${t('dc.write')} ${s.kind === 'dm' ? '@' : '#'}${s.name}`;
    log.setAttribute('aria-label', s.name);
    log.replaceChildren(el('div', '', ...s.messages.map((m, j) => message(m, s.messages.length - 1 - j))));
    toBottom();
    document.querySelectorAll('[data-scene]').forEach((a) => { a.hidden = a.dataset.scene !== s.id; });
  }

  function buildSidebar() {
    const server = el('div', 'dc-server', guild().server);
    side.setAttribute('aria-label', guild().server);
    server.setAttribute('role', 'presentation');
    side.replaceChildren(server);
    let group;
    const tabs = guild().scenes.map((s) => {
      const kind = s.kind ?? 'text';
      if (kind !== group) {
        const label = el('div', 'dc-group', t(`dc.group.${kind}`));
        label.setAttribute('role', 'presentation');
        side.append(label);
        group = kind;
      }
      const b = el('button', 'dc-tab', sceneIcon(s), el('span', '', s.name));
      b.type = 'button';
      b.setAttribute('role', 'tab');
      b.setAttribute('aria-controls', 'dc-log');
      side.append(b);
      return b;
    });
    wireTabs(tabs, showScene)(current);
  }

  // ---------- Stickers ----------

  const PACKS = [
    ['s', 'wave laugh love think coffee celebrate angry confused ok sleep speechless surprised'],
    ['w', 'wave cocoa cozy snowball gift santa party love cold hit sick angry'],
    ['f', 'gg headshot ace clutch noob lag rush_b afk reload cover_me rage one_more'],
  ];
  const packTabs = [...document.querySelectorAll('.packs [role=tab]')];
  let pack = 0;
  const showPack = (i) => {
    pack = i;
    const [prefix, names] = PACKS[i];
    document.getElementById('sticker-grid').replaceChildren(...names.split(' ').map((n) => {
      const node = img(`./assets/img/stickers/${prefix}_${n}.webp`, '', `${t('stickers.alt')} ${n.replaceAll('_', ' ')}`);
      node.width = node.height = 320;
      node.loading = 'lazy';
      return node;
    }));
  };
  const pickPack = wireTabs(packTabs, showPack);

  document.addEventListener('duke:lang', () => {
    labelPause();
    buildSidebar();
    pickPack(pack);
  });
})();
