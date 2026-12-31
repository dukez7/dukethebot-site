(function () {
  const STORAGE_KEY = 'duke_site_lang';
  const cfg = window.DUKE_SITE_CONFIG || {};
  const i18n = window.DUKE_I18N || {};

  function getLang() {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === 'vi' || saved === 'en') return saved;
    return 'en'; // English by default; Vietnamese only via the language button
  }

  let currentLang = getLang();

  function t(key) {
    return (i18n[currentLang] && i18n[currentLang][key]) || (i18n.en && i18n.en[key]) || key;
  }

  function showToast(message) {
    let toast = document.getElementById('duke-toast');
    if (!toast) {
      toast = document.createElement('div');
      toast.id = 'duke-toast';
      toast.className = 'toast';
      document.body.appendChild(toast);
    }
    toast.textContent = message;
    toast.classList.add('show');
    clearTimeout(toast._timer);
    toast._timer = setTimeout(() => toast.classList.remove('show'), 4500);
  }

  function buildInviteUrl() {
    const id = String(cfg.clientId || '').trim();
    if (!/^\d{17,20}$/.test(id)) return null;
    const perms = encodeURIComponent(String(cfg.permissions || '2543171807603796'));
    return `https://discord.com/oauth2/authorize?client_id=${id}&permissions=${perms}&scope=bot%20applications.commands`;
  }

  function wireLinks() {
    const inviteUrl = buildInviteUrl();
    document.querySelectorAll('[data-invite-link]').forEach((el) => {
      if (inviteUrl) {
        el.setAttribute('href', inviteUrl);
        el.setAttribute('target', '_blank');
        el.setAttribute('rel', 'noopener noreferrer');
      } else {
        el.setAttribute('href', '#setup');
        el.addEventListener('click', (e) => {
          e.preventDefault();
          showToast(t('toast.noClientId'));
        });
      }
    });

    if (cfg.repoUrl) {
      document.querySelectorAll('[data-repo-link]').forEach((el) => {
        el.setAttribute('href', cfg.repoUrl);
      });
    }
  }

  function applyTranslations() {
    document.documentElement.lang = currentLang;
    document.querySelectorAll('[data-i18n]').forEach((el) => {
      el.textContent = t(el.getAttribute('data-i18n'));
    });
    document.querySelectorAll('[data-i18n-placeholder]').forEach((el) => {
      el.setAttribute('placeholder', t(el.getAttribute('data-i18n-placeholder')));
    });
    document.querySelectorAll('[data-i18n-label]').forEach((el) => {
      el.setAttribute('aria-label', t(el.getAttribute('data-i18n-label')));
    });
    document.querySelectorAll('[data-i18n-alt]').forEach((el) => {
      el.setAttribute('alt', t(el.getAttribute('data-i18n-alt')));
    });

    const toggle = document.getElementById('lang-toggle');
    if (toggle) {
      toggle.textContent = currentLang === 'vi' ? 'English' : 'Tiếng Việt';
      toggle.lang = currentLang === 'vi' ? 'en' : 'vi';
    }

    renderCommands();
    // The dashboard re-renders its own dynamic text on this
    document.dispatchEvent(new CustomEvent('duke:lang', { detail: currentLang }));
  }

  // Shared with dashboard.js
  window.DUKE_T = t;
  window.DUKE_LANG = () => currentLang;

  let activeFilter = 'all';
  const CAT_EMOJI = { music: 'sing', moderation: 'salute', members: 'wave', utility: 'search', fun: 'laugh', other: 'think' };

  function renderCommands() {
    const listEl = document.getElementById('cmd-list');
    if (!listEl || !Array.isArray(window.DUKE_COMMANDS)) return;

    const searchEl = document.getElementById('cmd-search');
    const q = (searchEl ? searchEl.value : '').trim().toLowerCase();

    const matches = window.DUKE_COMMANDS.filter((c) => {
      if (activeFilter !== 'all' && c.cat !== activeFilter) return false;
      return !q || `${c.name} ${c[currentLang] || c.en}`.toLowerCase().includes(q);
    });

    listEl.replaceChildren();
    for (const [cat, emoji] of Object.entries(CAT_EMOJI)) {
      const cmds = matches.filter((c) => c.cat === cat);
      if (!cmds.length) continue;
      const group = document.createElement('section');
      group.className = 'cmd-group';
      const header = document.createElement('header');
      const title = document.createElement('h2');
      title.textContent = t(`filter.${cat}`);
      header.append(dukeImg(emoji), title);
      const perms = new Set(window.DUKE_COMMANDS.filter((c) => c.cat === cat).map((c) => c.perm));
      const sharedPerm = perms.size === 1;
      if (sharedPerm && cmds[0].perm !== 'everyone') header.append(permTag(cmds[0].perm));
      const list = document.createElement('dl');
      for (const cmd of cmds) {
        const row = document.createElement('div');
        const name = document.createElement('dt');
        const { base, args, subs } = splitName(cmd.name);
        name.textContent = base;
        if (args) name.append(' ', span('args', args));
        const desc = document.createElement('dd');
        desc.textContent = cmd[currentLang] || cmd.en;
        if (subs.length) {
          const list = span('subs', '');
          list.append(...subs.map((s) => span('', s)));
          desc.append(list);
        }
        if (!sharedPerm && cmd.perm !== 'everyone') desc.append(permTag(cmd.perm));
        row.append(name, desc);
        list.append(row);
      }
      group.append(header, list);
      listEl.append(group);
    }

    if (!matches.length) {
      const empty = document.createElement('div');
      empty.className = 'cmd-empty';
      const text = document.createElement('p');
      text.textContent = t('commands.empty');
      empty.append(dukeImg('dizzy'), text);
      listEl.append(empty);
    }
  }

  function span(className, text) {
    const el = document.createElement('span');
    el.className = className;
    el.textContent = text;
    return el;
  }

  function permTag(perm) {
    return span('perm', `${t('commands.needs')} ${t(`perm.${perm}`)}`);
  }

  // '/event create|send' -> base '/event', subs [create, send]; '/play <query>' -> args '<query>'
  function splitName(name) {
    const [, base, rest] = name.match(/^([^<[|]*?)(?:\s+([<[].*|\S*\|.*))?$/) || [null, name, ''];
    const isSubs = Boolean(rest) && /^[^<[]/.test(rest);
    return { base, args: isSubs ? '' : rest, subs: isSubs ? rest.split('|') : [] };
  }

  function dukeImg(name) {
    const img = document.createElement('img');
    img.src = `./assets/img/emoji/${name}.webp`;
    img.alt = '';
    return img;
  }

  document.addEventListener('DOMContentLoaded', () => {
    wireLinks();

    const toggle = document.getElementById('lang-toggle');
    if (toggle) {
      toggle.addEventListener('click', () => {
        currentLang = currentLang === 'vi' ? 'en' : 'vi';
        localStorage.setItem(STORAGE_KEY, currentLang);
        applyTranslations();
      });
    }

    const menuBtn = document.getElementById('menu-toggle');
    const navLinks = document.getElementById('nav-links');
    if (menuBtn && navLinks) {
      menuBtn.addEventListener('click', () => menuBtn.setAttribute('aria-expanded', String(navLinks.classList.toggle('open'))));
    }

    const searchEl = document.getElementById('cmd-search');
    if (searchEl) {
      searchEl.addEventListener('input', renderCommands);
    }

    document.querySelectorAll('[data-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeFilter = btn.getAttribute('data-filter');
        document.querySelectorAll('[data-filter]').forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
        renderCommands();
        const layout = document.querySelector('.cmd-layout');
        if (layout.getBoundingClientRect().top < 0) layout.scrollIntoView();
      });
    });

    applyTranslations();
  });
})();
