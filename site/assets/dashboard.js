// Dashboard pages: talk to the bot's backend (DUKE_SITE_CONFIG.dashboardApi) with the login cookie.
// Server data (names of servers, channels, roles) is user-controlled: only ever set with textContent.
(function () {
  const cfg = window.DUKE_SITE_CONFIG || {};
  const API = String(cfg.dashboardApi || '').replace(/\/$/, '');
  const T = (key) => (window.DUKE_T ? window.DUKE_T(key) : key);
  const lang = () => (window.DUKE_LANG ? window.DUKE_LANG() : 'en');
  const $ = (id) => document.getElementById(id);

  const TEXT = 0;
  const CATEGORY = 4;
  const ANNOUNCEMENT = 5;

  class HttpError extends Error {
    constructor(status) {
      super(`HTTP ${status}`);
      this.status = status;
    }
  }

  async function api(path, method = 'GET', body) {
    const res = await fetch(`${API}${path}`, {
      method,
      credentials: 'include',
      headers: { 'X-Lang': lang(), ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (!res.ok) throw new HttpError(res.status);
    return res.status === 204 ? null : res.json();
  }

  /** Element with an i18n key: translated now, and again by app.js when the language changes. */
  function tEl(tag, key, cls) {
    const el = document.createElement(tag);
    el.setAttribute('data-i18n', key);
    el.textContent = T(key);
    if (cls) el.className = cls;
    return el;
  }

  function setKey(el, key) {
    el.setAttribute('data-i18n', key);
    el.textContent = T(key);
  }

  function showState(key) {
    const s = $('state');
    setKey(s, key);
    s.hidden = false;
  }

  const initials = (name) =>
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => [...w][0])
      .join('')
      .toUpperCase() || '?';

  // Discord ids are digits and image hashes are hex (a_ prefix when animated)
  const safeId = (id) => /^\d{5,25}$/.test(id);
  const safeHash = (h) => typeof h === 'string' && /^(a_)?[0-9a-f]{16,64}$/.test(h);

  function sticker(el, id, icon, name) {
    el.textContent = '';
    if (safeId(id) && safeHash(icon)) {
      const img = document.createElement('img');
      img.src = `https://cdn.discordapp.com/icons/${id}/${icon}.png?size=256`;
      img.alt = '';
      el.appendChild(img);
    } else {
      el.textContent = initials(name);
    }
  }

  function wireLogin() {
    document.querySelectorAll('[data-login]').forEach((a) => a.setAttribute('href', `${API}/auth/login`));
  }

  async function loadUser() {
    const me = await api('/api/me');
    $('who-name').textContent = me.username;
    const av = $('who-avatar');
    if (safeId(me.id) && safeHash(me.avatar)) av.src = `https://cdn.discordapp.com/avatars/${me.id}/${me.avatar}.png?size=64`;
    else av.src = '../assets/img/logo-96.webp';
    $('who').hidden = false;
    $('logout').hidden = false;
    $('logout').addEventListener('click', async () => {
      await api('/auth/logout', 'POST').catch(() => {});
      location.href = './';
    });
    return me;
  }

  function inviteUrl(guildId) {
    const q = new URLSearchParams({
      client_id: cfg.clientId,
      permissions: cfg.permissions || '2261696763784276',
      scope: 'bot applications.commands',
      guild_id: guildId,
      disable_guild_select: 'true',
    });
    return `https://discord.com/oauth2/authorize?${q}`;
  }

  // ---------- Server list (dashboard/index.html) ----------

  async function listPage() {
    wireLogin();
    if (new URLSearchParams(location.search).get('error') === 'login') $('login-error').hidden = false;
    try {
      await loadUser();
    } catch (e) {
      if (e.status === 401) return ($('landing').hidden = false);
      return showState('dash.loadFailed');
    }
    let guilds;
    try {
      guilds = await api('/api/guilds');
    } catch {
      return showState('dash.loadFailed');
    }
    const list = $('server-list');
    for (const g of guilds) {
      const item = document.createElement('div');
      item.className = `server${g.botPresent ? '' : ' nobot'}`;
      const stk = document.createElement('div');
      stk.className = 'stk';
      sticker(stk, g.id, g.icon, g.name);
      const h = document.createElement('h2');
      h.textContent = g.name;
      const a = tEl('a', g.botPresent ? 'dash.servers.configure' : 'dash.servers.invite', `btn btn-sm ${g.botPresent ? 'btn-primary' : 'btn-secondary'}`);
      if (g.botPresent) a.href = `./server.html?id=${encodeURIComponent(g.id)}`;
      else {
        a.href = inviteUrl(g.id);
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
      }
      item.append(stk, h, a);
      list.appendChild(item);
    }
    $('servers-empty').hidden = guilds.length > 0;
    $('servers').hidden = false;
  }

  // ---------- Server settings (dashboard/server.html) ----------

  let guildId;
  let data;

  function option(value, text, key) {
    const o = document.createElement('option');
    o.value = value;
    if (key) {
      o.setAttribute('data-i18n', key);
      o.textContent = T(key);
    } else o.textContent = text;
    return o;
  }

  /** Fills a channel <select>; channels the bot can't post in are listed last and marked. */
  function fillChannels(sel, types, selected, emptyKey, markNoPost = true) {
    sel.textContent = '';
    sel.appendChild(option('', null, emptyKey));
    const list = data.channels.filter((c) => types.includes(c.type));
    const ordered = markNoPost ? [...list.filter((c) => c.botCanSend), ...list.filter((c) => !c.botCanSend)] : list;
    for (const c of ordered) {
      // Discord hides the real name of channels the bot can't view
      const label = c.botCanView === false
        ? T('dash.hiddenChannel')
        : c.type === CATEGORY
          ? c.name
          : `#${c.name}${markNoPost && !c.botCanSend ? ` ${T('dash.noPost')}` : ''}`;
      sel.appendChild(option(c.id, label));
    }
    sel.value = selected && list.some((c) => c.id === selected) ? selected : '';
  }

  function fillRoles(sel, selected) {
    sel.textContent = '';
    sel.appendChild(option('', null, 'dash.pick'));
    for (const r of data.roles.filter((r) => !r.managed)) sel.appendChild(option(r.id, `@${r.name}`));
    sel.value = selected && data.roles.some((r) => r.id === selected) ? selected : '';
  }

  function setSwitch(id, on) {
    const box = $(`${id}-on`);
    box.checked = on;
    setKey(box.nextElementSibling, on ? 'dash.on' : 'dash.off');
    $(`${id}-body`).hidden = !on;
  }

  function dots() {
    const c = data.config;
    const on = { sc: c.enabled, as: c.antispam.enabled, welcome: !!c.welcome.channelId, goodbye: !!c.goodbye.channelId, up: !!c.updatesChannelId };
    for (const [id, v] of Object.entries(on)) $(`${id}-dot`).classList.toggle('on', v);
  }

  /** Warns under each turned-on section whose saved channel was deleted or lost the bot's permissions since it was set up. */
  function health() {
    const c = data.config;
    const checks = {
      sc: c.enabled ? [['dash.sc.channel', c.honeypotChannelId], ['dash.sc.log', c.logChannelId]] : [],
      welcome: [['dash.member.channel', c.welcome.channelId]],
      goodbye: [['dash.member.channel', c.goodbye.channelId]],
      up: [['dash.up.channel', c.updatesChannelId]],
    };
    for (const [id, channelIds] of Object.entries(checks)) {
      const box = $(`${id}-health`);
      box.textContent = '';
      for (const [labelKey, chId] of channelIds.filter(([, chId]) => chId)) {
        const ch = data.channels.find((x) => x.id === chId);
        if (ch && ch.botCanSend) continue;
        // Which field it is, and the name when Discord lets the bot see it
        const p = document.createElement('p');
        p.append(tEl('strong', labelKey), ch && ch.botCanView !== false ? ` (#${ch.name}): ` : ': ', tEl('span', ch ? 'dash.warn.cantPost' : 'dash.warn.gone'));
        box.appendChild(p);
      }
      box.hidden = !box.childElementCount;
    }
  }

  function render() {
    const c = data.config;
    fillChannels($('sc-channel'), [TEXT], c.honeypotChannelId, 'dash.pick');
    fillRoles($('sc-role'), c.adminRoleId);
    fillChannels($('sc-category'), [CATEGORY], c.ticketCategoryId, 'dash.pick', false);
    fillChannels($('sc-log'), [TEXT], c.logChannelId, 'dash.none');
    $('sc-timeout').value = c.timeoutMinutes;
    setSwitch('sc', c.enabled);

    $('as-max').value = c.antispam.maxMessages;
    $('as-interval').value = c.antispam.intervalSeconds;
    $('as-dup').value = c.antispam.duplicateLimit;
    setSwitch('as', c.antispam.enabled);

    for (const kind of ['welcome', 'goodbye']) {
      fillChannels($(`${kind}-channel`), [TEXT, ANNOUNCEMENT], c[kind].channelId, 'dash.pick');
      const ta = $(`${kind}-message`);
      ta.value = c[kind].message ?? '';
      ta.placeholder = data.defaults[kind];
      setSwitch(kind, !!c[kind].channelId);
      $(`${kind}-test`).hidden = !c[kind].channelId;
    }

    fillChannels($('up-channel'), [TEXT, ANNOUNCEMENT], c.updatesChannelId, 'dash.pick');
    setSwitch('up', !!c.updatesChannelId);
    document.querySelectorAll('input[name="lg"]').forEach((r) => (r.checked = r.value === c.language));
    dots();
    health();
  }

  /** Rebuilds channel option labels in the new language, keeping what is picked but not saved yet. */
  function relabel() {
    const keep = (id) => $(id).value;
    fillChannels($('sc-channel'), [TEXT], keep('sc-channel'), 'dash.pick');
    fillChannels($('sc-log'), [TEXT], keep('sc-log'), 'dash.none');
    for (const id of ['welcome-channel', 'goodbye-channel', 'up-channel']) fillChannels($(id), [TEXT, ANNOUNCEMENT], keep(id), 'dash.pick');
  }

  /** Shows the API's errors/warnings under a section, or "Saved". */
  function report(id, res) {
    for (const [box, list] of [[$(`${id}-err`), res.errors || []], [$(`${id}-warn`), res.warnings || []]]) {
      box.querySelectorAll('p').forEach((p) => p.remove());
      for (const text of list) {
        const p = document.createElement('p');
        p.textContent = text;
        box.appendChild(p);
      }
      box.hidden = list.length === 0;
    }
    const saved = $(`${id}-saved`);
    if (res.ok) setKey(saved, 'dash.saved');
    else saved.textContent = '';
  }

  const int = (id) => {
    const v = $(id).value.trim();
    return v === '' ? null : Number(v);
  };

  function onSave(id, run) {
    const btn = $(`${id}-save`);
    btn.addEventListener('click', async () => {
      btn.disabled = true;
      $(`${id}-saved`).textContent = '';
      try {
        const res = await run();
        if (res.ok && res.config) {
          data.config = res.config;
          dots();
          health();
        }
        report(id, res);
        if (id === 'welcome' || id === 'goodbye') $(`${id}-test`).hidden = !data.config[id].channelId;
      } catch (e) {
        if (e.status === 401) return (location.href = './');
        report(id, { ok: false, errors: [T(e.status === 403 ? 'dash.forbidden' : 'dash.loadFailed')] });
      } finally {
        btn.disabled = false;
      }
    });
  }

  function wireSettings() {
    const base = `/api/guilds/${encodeURIComponent(guildId)}`;
    for (const id of ['sc', 'as', 'welcome', 'goodbye', 'up']) {
      $(`${id}-on`).addEventListener('change', (e) => setSwitch(id, e.target.checked));
    }

    onSave('sc', () =>
      $('sc-on').checked
        ? api(`${base}/spamcatch`, 'PUT', {
            channelId: $('sc-channel').value,
            adminRoleId: $('sc-role').value,
            ticketCategoryId: $('sc-category').value,
            logChannelId: $('sc-log').value || null,
            timeoutMinutes: int('sc-timeout'),
          })
        : api(`${base}/spamcatch/disable`, 'POST'),
    );
    onSave('as', () =>
      api(`${base}/antispam`, 'PUT', {
        enabled: $('as-on').checked,
        maxMessages: int('as-max'),
        intervalSeconds: int('as-interval'),
        duplicateLimit: int('as-dup'),
      }),
    );
    for (const kind of ['welcome', 'goodbye']) {
      // Off keeps the text, like /setup
      onSave(kind, () =>
        api(`${base}/${kind}`, 'PUT', { channelId: $(`${kind}-on`).checked ? $(`${kind}-channel`).value : null, message: $(`${kind}-message`).value }),
      );
      $(`${kind}-test`).addEventListener('click', async () => {
        const res = await api(`${base}/test/${kind}`, 'POST').catch(() => ({ ok: false, errors: [T('dash.loadFailed')] }));
        report(kind, res);
        if (res.ok) $(`${kind}-saved`).textContent = `${T('dash.member.testSent')} ${res.channel}`;
      });
      let timer;
      const preview = () => {
        clearTimeout(timer);
        timer = setTimeout(async () => {
          const p = await api(`${base}/preview/${kind}`, 'POST', { message: $(`${kind}-message`).value }).catch(() => null);
          if (!p) return;
          $(`${kind}-ptitle`).textContent = p.title || '';
          $(`${kind}-pdesc`).textContent = p.description || '';
          const thumb = $(`${kind}-pthumb`);
          if (p.thumbnail && p.thumbnail.startsWith('https://cdn.discordapp.com/')) thumb.src = p.thumbnail;
          const ping = $(`${kind}-ping`);
          ping.hidden = kind !== 'welcome';
          ping.textContent = `@${$('who-name').textContent}`;
        }, 400);
      };
      $(`${kind}-message`).addEventListener('input', preview);
      preview();
    }
    onSave('up', () => api(`${base}/updates`, 'PUT', { channelId: $('up-on').checked ? $('up-channel').value : null }));
    onSave('lg', async () => {
      const picked = document.querySelector('input[name="lg"]:checked');
      const res = await api(`${base}/language`, 'PUT', { language: picked ? picked.value : null });
      if (res.ok) {
        // Default welcome/goodbye texts follow the bot language; only those change, so unsaved edits elsewhere stay
        const fresh = await api(base).catch(() => null);
        if (fresh) {
          data.defaults = fresh.defaults;
          for (const kind of ['welcome', 'goodbye']) {
            $(`${kind}-message`).placeholder = data.defaults[kind];
            $(`${kind}-message`).dispatchEvent(new Event('input'));
          }
        }
      }
      return res;
    });
  }

  async function serverPage() {
    guildId = new URLSearchParams(location.search).get('id') || '';
    if (!safeId(guildId)) return (location.href = './');
    try {
      await loadUser();
      data = await api(`/api/guilds/${encodeURIComponent(guildId)}`);
    } catch (e) {
      if (e.status === 401) return (location.href = './');
      return showState(e.status === 403 ? 'dash.forbidden' : e.status === 404 ? 'dash.notFound' : 'dash.loadFailed');
    }
    const g = ((await api('/api/guilds').catch(() => [])) || []).find((x) => x.id === guildId) || { name: '', icon: null };
    sticker($('g-icon'), guildId, g.icon, g.name || '?');
    $('g-name').textContent = g.name;
    if (g.name) document.title = `${g.name} · DukeTheBot`;
    render();
    wireSettings();
    $('settings').hidden = false;
    // Channel labels with "(the bot can't post here)" are built in JS, so rebuild them on a language switch
    document.addEventListener('duke:lang', relabel);
  }

  document.addEventListener('DOMContentLoaded', () => {
    if (!API) return showState('dash.loadFailed');
    if ($('settings')) serverPage();
    else listPage();
  });
})();
