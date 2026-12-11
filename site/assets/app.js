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
    const perms = encodeURIComponent(String(cfg.permissions || '2261696763784276'));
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
    document.querySelectorAll('[data-i18n-alt]').forEach((el) => {
      el.setAttribute('alt', t(el.getAttribute('data-i18n-alt')));
    });

    const toggle = document.getElementById('lang-toggle');
    if (toggle) {
      toggle.textContent = currentLang === 'vi' ? '🌐 VI → EN' : '🌐 EN → VI';
    }

    renderCommands();
    // The dashboard re-renders its own dynamic text on this
    document.dispatchEvent(new CustomEvent('duke:lang', { detail: currentLang }));
  }

  // Shared with dashboard.js
  window.DUKE_T = t;
  window.DUKE_LANG = () => currentLang;

  let activeFilter = 'all';

  function renderCommands() {
    const listEl = document.getElementById('cmd-list');
    if (!listEl || !Array.isArray(window.DUKE_COMMANDS)) return;

    const searchEl = document.getElementById('cmd-search');
    const q = (searchEl ? searchEl.value : '').trim().toLowerCase();

    const filtered = window.DUKE_COMMANDS.filter((c) => {
      if (activeFilter !== 'all' && c.cat !== activeFilter) return false;
      if (!q) return true;
      const desc = (c[currentLang] || c.en).toLowerCase();
      return c.name.toLowerCase().includes(q) || desc.includes(q);
    });

    listEl.innerHTML = '';
    if (!filtered.length) {
      const empty = document.createElement('div');
      empty.className = 'card';
      empty.textContent = t('commands.empty');
      listEl.appendChild(empty);
      return;
    }

    filtered.forEach((cmd) => {
      const item = document.createElement('article');
      item.className = 'cmd-item';

      const main = document.createElement('div');
      main.className = 'cmd-main';

      const title = document.createElement('h3');
      const code = document.createElement('code');
      code.textContent = cmd.name;
      title.appendChild(code);

      const desc = document.createElement('p');
      desc.textContent = cmd[currentLang] || cmd.en;

      main.append(title, desc);

      const badges = document.createElement('div');
      badges.className = 'cmd-badges';

      const catBadge = document.createElement('span');
      catBadge.className = 'perm-badge';
      catBadge.textContent = t(`filter.${cmd.cat}`);

      const permBadge = document.createElement('span');
      permBadge.className = `perm-badge ${cmd.perm === 'everyone' ? '' : 'admin'}`;
      permBadge.textContent = t(`perm.${cmd.perm}`);

      badges.append(catBadge, permBadge);
      item.append(main, badges);
      listEl.appendChild(item);
    });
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
      menuBtn.addEventListener('click', () => navLinks.classList.toggle('open'));
    }

    const searchEl = document.getElementById('cmd-search');
    if (searchEl) {
      searchEl.addEventListener('input', renderCommands);
    }

    document.querySelectorAll('[data-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeFilter = btn.getAttribute('data-filter');
        document.querySelectorAll('[data-filter]').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        renderCommands();
      });
    });

    applyTranslations();
    stickOnScroll();
  });

  // Stickers on the home page get slapped on as they scroll into view.
  // The .js-anim class hides them first, so without JS everything stays visible.
  function stickOnScroll() {
    const items = document.querySelectorAll('.feature-icon, .step');
    if (!items.length || !('IntersectionObserver' in window)) return;
    document.documentElement.classList.add('js-anim');
    const io = new IntersectionObserver((entries) => {
      entries.forEach((e) => {
        if (!e.isIntersecting) return;
        e.target.classList.add('stuck');
        io.unobserve(e.target);
      });
    }, { threshold: 0.4 });
    items.forEach((el, i) => {
      el.style.setProperty('--delay', `${(i % 4) * 90}ms`);
      io.observe(el);
    });
  }
})();
