// Writes site/assets/demo.js: the Discord preview on the home page, built by the bot's own message code.
// Run it again when the bot's messages change:  node tools/export-demo.js <path to the bot repo>
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');

const BOT = path.resolve(process.argv[2] ?? '../DukeTheBot');
const ASSETS = path.join(__dirname, '..', 'site', 'assets');
const OUT = path.join(ASSETS, 'demo.js');
const NOW = Date.UTC(2026, 11, 30, 13, 15);
Date.now = () => NOW;

const bot = (p) => path.join(BOT, 'src', p);
const stub = (p, exports) => {
  const id = require.resolve(bot(p));
  require.cache[id] = { id, filename: id, loaded: true, exports };
};

// Message builders the bot keeps private
const PRIVATE = {
  'music/player.js': ['nowPlayingEmbed'],
  'moderation/panel.js': ['buildPanel'],
  'moderation/tickets.js': ['createTicket'],
  'commands/giveaway.js': ['embed', 'joinRow'],
  'commands/reactionrole.js': ['panelEmbed'],
  'commands/removebg.js': ['cutAndReply'],
};
const compile = Module.prototype._compile;
Module.prototype._compile = function (code, file) {
  const rel = path.relative(path.join(BOT, 'src'), file).replace(/\\/g, '/');
  const names = PRIVATE[rel];
  return compile.call(this, names ? `${code}\n;module.exports.__private = { ${names.join(', ')} };` : code, file);
};

// Nothing here may touch the bot's data, logs or Discord
stub('jsonFile.js', { loadJson: (_, fallback) => fallback, saveJson() {} });
const fail = (...a) => { throw new Error(a.slice(1).map(String).join(' ')); };
stub('logger.js', { info() {}, warn: fail, error: fail, cleanup() {}, onLine() {} });
const HONEYPOT = '900000000000000001';
const ADMIN_ROLE = '800000000000000001';
stub('guildConfig.js', {
  get: (id) => ({ language: id, timeoutMinutes: 10080, purgeMinutes: 10, adminRoleId: ADMIN_ROLE, honeypotChannelId: HONEYPOT, ticketCategoryId: '1' }),
  update() {},
});

const priv = (p) => require(bot(p)).__private;
const { forGuild } = require(bot('i18n/index.js'));
const { controlRow, nextRow } = require(bot('music/controls.js'));
const { buildMessage } = require(bot('welcome.js'));
const { punishSpammer } = require(bot('moderation/punish.js'));
const { captionText } = require(bot('repostPhotos.js'));
const { logoFile } = require(bot('music/player.js'));
const removebgCommand = require(bot('commands/removebg.js'));

const USERS = {
  '100000000000000001': { name: 'Mai', color: '#e06c9f' },
  '100000000000000002': { name: 'Khoa', color: '#3ba272' },
  '100000000000000003': { name: 'Linh', color: '#d08a2e' },
  '100000000000000004': { name: 'An', color: '#7a86e8' },
  '100000000000000005': { name: 'free_nitro_99', color: '#80848e' },
};
const [MAI, KHOA, LINH, AN, SPAMMER] = Object.keys(USERS);
const GAMER_ROLE = '800000000000000002';
const MUSIC_ROLE = '800000000000000003';
const mention = (id) => ({ id, toString: () => `<@${id}>` });

const TEXT = {
  vi: {
    server: 'Nhà của Duke',
    channels: { music: 'nhạc', honeypot: 'spam-catch', sticker: 'làm-sticker', clips: 'clip', welcome: 'chào-mừng', roles: 'nhận-role', giveaway: 'giveaway' },
    song: 'Nhạc lofi học bài đêm đông', song2: 'Lofi chill cho đêm mất ngủ',
    scam: '@everyone Nitro miễn phí 3 tháng, nhận tại https://dlscord-nitro.example',
    explain: 'Mình bị hack tài khoản nên nó tự gửi link khắp nơi. Mình đã đổi mật khẩu và bật 2FA rồi.',
    photo: 'cắt giúp mình tấm này làm sticker với', clip: 'coi cái này nè', caption: 'Duke leo rank lúc 3 giờ sáng',
    rolesTitle: 'Chọn role của bạn', rolesText: 'Thả emoji bên dưới để nhận role. Bỏ emoji thì role bị gỡ.', gamer: 'Gamer', listener: 'Mê nhạc', admin: 'Admin',
    prizeDone: 'Nitro 1 tháng', prize: 'Skin tuỳ chọn 200k', hi: 'chào mọi người, mình mới vào',
  },
  en: {
    server: "Duke's Place",
    channels: { music: 'music', honeypot: 'spam-catch', sticker: 'sticker-lab', clips: 'clips', welcome: 'welcome', roles: 'get-roles', giveaway: 'giveaways' },
    song: 'Lofi for a snowy study night', song2: 'Lofi for when you can’t sleep',
    scam: '@everyone Free Nitro for 3 months, claim it at https://dlscord-nitro.example',
    explain: 'My account was hacked and it posted links everywhere. I changed my password and turned on 2FA.',
    photo: 'can someone cut this out for a sticker', clip: 'look at this one', caption: 'Duke climbing ranked at 3 a.m.',
    rolesTitle: 'Pick your roles', rolesText: 'React below to get a role. Remove the reaction to drop it.', gamer: 'Gamer', listener: 'Music fan', admin: 'Admin',
    prizeDone: '1 month of Nitro', prize: 'Any skin up to $10', hi: 'hi everyone, just joined',
  },
};

const MEDIA = 'https://media.invalid/'; // builders want absolute URLs; toJson turns them back into site paths
const LOCAL = './assets/img/demo/';
const toJson = (payload) => JSON.parse(JSON.stringify(payload, (k, v) => (k === 'files' || k === 'allowedMentions' ? undefined : v))
  .replaceAll('attachment://source.png', `${LOCAL}youtube.webp`)
  .replaceAll('attachment://duke.png', `${LOCAL}duke-music.webp`)
  .replaceAll(MEDIA, LOCAL));

async function scenes(lang) {
  const x = TEXT[lang];
  const guild = { id: lang, name: x.server, memberCount: 128 };
  const tr = forGuild(guild);
  const user = (id) => ({
    ...mention(id), bot: false, username: USERS[id].name, tag: USERS[id].name, createdTimestamp: NOW - 40 * 86_400_000,
    displayAvatarURL: () => `${MEDIA}avatar-${id}`,
  });

  // Music
  const track = { title: x.song, url: 'https://www.youtube.com/watch?v=duke', source: 'youtube', author: 'Duke Radio', duration: '42:10', thumbnail: `${MEDIA}cover.webp`, requestedBy: mention(MAI) };
  const queue = { guild, node: { volume: 40 }, tracks: { size: 2 } };
  if (logoFile(track)[0]?.name !== 'source.png') throw new Error('source logo changed');
  const nowPlaying = { embeds: [await priv('music/player.js').nowPlayingEmbed(queue, track)], components: [controlRow(false)] };

  // Spam Catch: the real punishment and ticket code, against fake Discord objects
  const dms = [];
  const ticket = [];
  const member = {
    ...mention(SPAMMER), guild, user: user(SPAMMER), moderatable: true, roles: { cache: new Map() }, permissions: { has: () => false },
    isCommunicationDisabled: () => false, timeout: async () => {}, send: async (p) => dms.push(p),
    communicationDisabledUntilTimestamp: NOW + 10080 * 60_000,
  };
  const none = { values: () => [], find: () => undefined };
  guild.channels = {
    cache: none, fetch: async () => null,
    create: async (o) => { ticket.name = o.name; return { name: o.name, send: async (p) => ticket.push(p) }; },
  };
  guild.roles = { everyone: { id: '1' } };
  guild.members = { fetch: async () => ({ ...member, isCommunicationDisabled: () => true }) };
  await punishSpammer(member, tr('reason.honeypot'), { content: x.scam, channelId: HONEYPOT, delete: async () => {} });
  await priv('moderation/tickets.js').createTicket({
    user: user(SPAMMER), client: { user: { id: '1' }, guilds: { fetch: async () => guild } }, fields: { getTextInputValue: () => x.explain },
    deferReply: async () => {}, editReply: async () => {},
  }, lang);

  // The real cut-out of the picture Linh posts, by the bot's own model
  const photo = fs.readFileSync(path.join(ASSETS, 'img', 'demo', 'photo.webp'));
  globalThis.fetch = async () => new Response(photo);
  let cut;
  await priv('commands/removebg.js').cutAndReply({ guild, deferReply: async () => {}, editReply: async (p) => { cut = p; } }, 'https://media.invalid/', true);
  if (!cut.files) throw new Error(cut);
  const { createCanvas, loadImage } = require(require.resolve('@napi-rs/canvas', { paths: [BOT] }));
  const png = await loadImage(cut.files[0].attachment);
  const canvas = createCanvas(png.width, png.height);
  canvas.getContext('2d').drawImage(png, 0, 0);
  fs.writeFileSync(path.join(ASSETS, 'img', 'demo', 'removebg.webp'), await canvas.encode('webp', 88));

  const link = 'https://vt.tiktok.com/ZSDukeRank/';
  const { embed, joinRow } = priv('commands/giveaway.js');
  const entrants = (n) => Array.from({ length: n }, () => LINH);
  const running = { prize: x.prize, endsAt: NOW + 120 * 60_000, winners: 1, hostId: MAI, entrants: entrants(42) };
  const done = { prize: x.prizeDone, entrants: entrants(57) };
  const roles = {
    panel: { title: x.rolesTitle, description: x.rolesText },
    roles: [{ emoji: '<:duke_gaming:1>', role: GAMER_ROLE }, { emoji: '<:duke_sing:1>', role: MUSIC_ROLE }],
  };

  const say = (from, content, more) => ({ from, content, ...more });
  const duke = (payload, more) => ({ from: 'bot', ...toJson(payload), ...more });
  const removebgName = removebgCommand[1].data.toJSON();

  return {
    server: x.server,
    users: USERS,
    roles: { [ADMIN_ROLE]: { name: x.admin, color: '#e67e22' }, [GAMER_ROLE]: { name: x.gamer, color: '#3ba272' }, [MUSIC_ROLE]: { name: x.listener, color: '#e06c9f' } },
    scenes: [
      { id: 'music', name: x.channels.music, messages: [
        duke({ content: tr('music.found', { title: x.song }), components: [] }, { used: { by: MAI, name: 'play' } }),
        duke(nowPlaying),
        duke({ content: tr('music.trackAdded', { title: x.song2 }), components: nextRow(queue, { id: '2' }, tr) }, { used: { by: KHOA, name: 'play' } }),
      ] },
      { id: 'honeypot', name: x.channels.honeypot, messages: [
        duke(priv('moderation/panel.js').buildPanel(guild, { timeoutMinutes: 10080, adminRoleId: ADMIN_ROLE })),
      ] },
      { id: 'sticker', name: x.channels.sticker, messages: [
        say(LINH, x.photo, { image: { src: `${LOCAL}photo.webp`, w: 300, h: 300 } }),
        duke(cut,
          { used: { by: LINH, name: lang === 'vi' ? removebgName.name_localizations.vi : removebgName.name }, image: { src: `${LOCAL}removebg.webp`, w: png.width, h: png.height } }),
      ] },
      { id: 'clips', name: x.channels.clips, messages: [
        say(KHOA, `${x.clip} ${link}`),
        duke({ content: captionText(x.caption, tr('repost.caption', { url: link })) },
          { replyTo: { from: KHOA, content: `${x.clip} ${link}` }, loading: '<a:duke_loading_text:1>', edited: true, video: { src: `${LOCAL}clip.mp4`, poster: `${LOCAL}clip.webp`, w: 197, h: 350 } }),
      ] },
      { id: 'welcome', name: x.channels.welcome, messages: [
        duke(buildMessage('welcome', { ...mention(AN), guild, displayName: 'An', displayAvatarURL: () => `${MEDIA}avatar-${AN}` }, null)),
        say(AN, x.hi),
      ] },
      { id: 'roles', name: x.channels.roles, messages: [
        duke({ embeds: [priv('commands/reactionrole.js').panelEmbed(roles, tr)] }, { reactions: [['<:duke_gaming:1>', 24], ['<:duke_sing:1>', 17]] }),
      ] },
      { id: 'giveaway', name: x.channels.giveaway, messages: [
        duke({ embeds: [embed(tr, done, `${tr('giveaway.winners', { list: `<@${LINH}>` })}\n${tr('giveaway.entrants', { count: 57 })}`)], components: [joinRow(tr, done, true)] }, { used: { by: MAI, name: 'giveaway start' }, edited: true }),
        duke({ content: tr('giveaway.congrats', { list: `<@${LINH}>`, prize: x.prizeDone }) }, { replyTo: { from: 'bot' } }),
        duke({ embeds: [embed(tr, running)], components: [joinRow(tr, running)] }, { used: { by: MAI, name: 'giveaway start' }, edited: true }),
      ] },
      { id: 'dm', kind: 'dm', name: 'DukeTheBot', messages: dms.map((p) => duke(p)) },
      { id: 'ticket', kind: 'ticket', name: ticket.name, messages: ticket.map((p) => duke(p)) },
    ],
  };
}

(async () => {
  // Uses the bot's emoji names; the site maps duke_* to its own images
  const names = Object.keys(require(bot('botEmoji.js')).KEYS).map((m) => `duke_${m}`);
  await require(bot('botEmoji.js')).setup({ application: { emojis: { fetch: async () => names.map((name) => ({ name, toString: () => `<:${name}:1>` })) } } });
  const data = { now: NOW, vi: await scenes('vi'), en: await scenes('en') };
  fs.writeFileSync(OUT, `// Generated by tools/export-demo.js from the bot's own code. Do not edit.\nwindow.DUKE_DEMO = ${JSON.stringify(data, null, 1)};\n`);
  console.log(`${OUT}: ${fs.statSync(OUT).size} bytes`);
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
