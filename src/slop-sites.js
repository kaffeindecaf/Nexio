'use strict';
// made by ur local weird furry tech dude — coded by kaffein
/* =====================================================================
   Sites slop has opinions about. Loaded as a plain script before slop.js;
   tests load it with require().

   First match wins, so narrower hosts (music.youtube.com) come before
   broader ones (youtube.com).

   hosts: the site and its subdomains. patterns: tested against the hostname.
   pose: what he does while he says it. Each kind speaks at most once per
   tab and once every `every` minutes, so a long YouTube night doesn't turn
   into a lecture.
   ===================================================================== */
const SLOP_SITES = [
  {
    id: 'ai', pose: 'deadpan', every: 0.5, https: true,
    hosts: ['chatgpt.com', 'chat.openai.com', 'claude.ai', 'chat.deepseek.com', 'gemini.google.com', 'copilot.microsoft.com',
      'perplexity.ai', 'grok.com', 'poe.com', 'chat.mistral.ai', 'chat.qwen.ai'],
    lines: ['oh vibecoding again. :(', 'you could just search the facts up yourself bruh', 'googling one thing won’t hurt. probably.',
      'we have docs at home', 'read the error before you paste it in. just once.']
  },
  {
    id: 'music', pose: 'wiggle', every: 25,
    hosts: ['open.spotify.com', 'music.youtube.com', 'soundcloud.com', 'bandcamp.com', 'music.apple.com', 'tidal.com', 'deezer.com'],
    lines: ['ooh, music on {site}. turn it up.', 'is {site} taking requests? i know one song.', 'i have opinions about your playlist. good ones. mostly.']
  },
  {
    id: 'video', pose: 'stare', every: 20,
    hosts: ['youtube.com', 'twitch.tv', 'netflix.com', 'disneyplus.com', 'primevideo.com', 'crunchyroll.com', 'max.com', 'hulu.com', 'kick.com'],
    lines: ['one video on {site}. then back to work. right?', 'add it to watch later. you won’t.', 'what are we watching on {site}?', 'it’s 3am somewhere. keep going.']
  },
  {
    id: 'social', pose: 'unsure', every: 20,
    hosts: ['x.com', 'twitter.com', 'reddit.com', 'instagram.com', 'tiktok.com', 'facebook.com', 'threads.net', 'bsky.app', 'tumblr.com'],
    lines: ['doomscroll speedrun any% on {site}', 'touch grass. i’ll wait here.', 'the algorithm misses you too', 'five more minutes on {site}, huh']
  },
  {
    id: 'furry', pose: 'hellyeah', every: 30,
    hosts: ['furaffinity.net', 'furtrack.com', 'barq.app', 'furality.org', 'wikifur.com', 'furrynetwork.com', 'furry.engineer', 'weasyl.com', 'inkbunny.net'],
    lines: ['oh hey, my people :3', 'show me the art', 'i would look great in a fursuit. just saying.']
  },
  {
    id: 'code', pose: 'laptop', every: 30,
    hosts: ['github.com', 'gitlab.com', 'codeberg.org', 'stackoverflow.com', 'developer.mozilla.org', 'npmjs.com', 'docs.python.org', 'crates.io', 'learn.microsoft.com'],
    lines: ['reading up on {site}? proud of you.', 'the bug will have to answer to both of us.', 'star the repo. it costs nothing.',
      'i read the readme so you don’t have to. it says “todo”.']
  },
  {
    id: 'games', pose: 'goggles', every: 30,
    hosts: ['store.steampowered.com', 'steamcommunity.com', 'roblox.com', 'itch.io', 'epicgames.com', 'gog.com', 'minecraft.net'],
    lines: ['games? count me in', 'one more round. then sleep.', 'the backlog is not a to-do list, it’s a lifestyle']
  },
  {
    id: 'shopping', pose: 'concerned', every: 30,
    hosts: ['amazon.com', 'amazon.de', 'amazon.co.uk', 'amazon.fr', 'amazon.nl', 'ebay.com', 'aliexpress.com', 'temu.com', 'shein.com', 'etsy.com', 'bol.com'],
    patterns: [/(^|\.)amazon\.[a-z.]+$/, /(^|\.)ebay\.[a-z.]+$/],
    lines: ['do you NEED it though', 'add to cart, close tab, feel rich', 'buy me cookies instead']
  },
  {
    id: 'mail', pose: 'nervous', every: 45,
    hosts: ['mail.google.com', 'outlook.live.com', 'outlook.office.com', 'mail.proton.me', 'mail.yahoo.com', 'tuta.com'],
    lines: ['inbox zero is a myth', 'just mark it all as read. i won’t tell.', 'don’t click links in weird emails. i mean it.']
  },
  {
    id: 'money', pose: 'shy', every: 45,
    hosts: ['paypal.com', 'wise.com', 'revolut.com', 'bunq.com', 'ing.nl', 'ing.com', 'chase.com', 'bankofamerica.com', 'monzo.com'],
    patterns: [/(^|\.)[a-z0-9-]*bank[a-z0-9-]*\.[a-z.]+$/],
    lines: ['money stuff. i’ll look away.', 'check the address bar before you log in.']
  },
  {
    id: 'wiki', pose: 'huh', every: 30,
    hosts: ['wikipedia.org', 'wiktionary.org', 'fandom.com'],
    lines: ['wikipedia rabbit hole? see you in three hours.', 'click the first link. then the next one. you know the game.']
  },
  {
    id: 'news', pose: 'sorry', every: 45,
    hosts: ['bbc.com', 'bbc.co.uk', 'cnn.com', 'nytimes.com', 'theguardian.com', 'reuters.com', 'apnews.com', 'nos.nl', 'news.ycombinator.com'],
    lines: ['the news again. deep breaths.', 'read past the headline, okay?']
  },
  {
    id: 'cookies', pose: 'blep', every: 60,
    hosts: ['cookieclicker.com', 'orteil.dashnet.org', 'allrecipes.com', 'bbcgoodfood.com'],
    patterns: [/cookie/],
    lines: ['COOKIES', 'is this a cookie website. please say yes.', 'i can smell them through the screen']
  }
];

/** The SLOP_SITES entry for a hostname, or null. */
function slopSiteFor(hostname, protocol = 'https:') {
  const host = String(hostname || '').toLowerCase().replace(/^www\./, '');
  if (!host) return null;
  return SLOP_SITES.find(site => (!site.https || protocol === 'https:') &&
    (site.hosts.some(h => host === h || host.endsWith('.' + h)) || (site.patterns || []).some(re => re.test(host)))) || null;
}

const SLOP_SITE_NAMES = new Map([
  ['github.com', 'GitHub'], ['gitlab.com', 'GitLab'], ['codeberg.org', 'Codeberg'],
  ['stackoverflow.com', 'Stack Overflow'], ['developer.mozilla.org', 'MDN'], ['docs.python.org', 'Python Docs'],
  ['youtube.com', 'YouTube'], ['music.youtube.com', 'YouTube Music'], ['open.spotify.com', 'Spotify'],
  ['twitch.tv', 'Twitch'], ['netflix.com', 'Netflix'], ['soundcloud.com', 'SoundCloud'],
  ['reddit.com', 'Reddit'], ['bsky.app', 'Bluesky'], ['instagram.com', 'Instagram'], ['tiktok.com', 'TikTok'],
  ['wikipedia.org', 'Wikipedia'], ['store.steampowered.com', 'Steam'], ['roblox.com', 'Roblox'],
  ['chatgpt.com', 'ChatGPT'], ['chat.openai.com', 'ChatGPT'], ['claude.ai', 'Claude'], ['gemini.google.com', 'Gemini'],
  ['mail.google.com', 'Gmail'], ['mail.proton.me', 'Proton Mail']
]);

function slopSiteName(hostname) {
  const host = hostname.toLowerCase().replace(/^www\./, '');
  const parts = host.split('.');
  for (let i = 0; i < parts.length - 1; i++) {
    const name = SLOP_SITE_NAMES.get(parts.slice(i).join('.'));
    if (name) return name;
  }
  return host;
}

function slopSiteTemplates(value) {
  if (typeof value !== 'string') return [];
  return value.slice(0, 1000).split(/\r?\n/).map(line => line.trim()).filter(Boolean).slice(0, 12);
}

function slopFillTemplate(template, fields) {
  return template.replace(/\{(site|suggestion)\}/g, (token, key) => fields[key] ?? token).slice(0, 240);
}

function slopGoogleSearchUrl(input) {
  const url = URL.parse(input || '');
  if (!url || url.protocol !== 'https:' || url.port || url.pathname !== '/search' ||
      !/^(?:www\.)?google\.(?:com|de|fr|ca|co\.uk|com\.au)$/.test(url.hostname) || !url.searchParams.get('q')?.trim()) return null;
  return url;
}

// Executed inside the search tab. Read links from Google's spelling notice only.
function slopReadGoogleCorrection(doc, pageUrl) {
  const page = new URL(pageUrl);
  const normalize = value => String(value || '').normalize('NFC').replace(/\s+/g, ' ').replace(/[\p{Cc}\p{Cf}]/gu, '').trim();
  const original = normalize(page.searchParams.get('q')).toLowerCase();
  const links = [...doc.querySelectorAll('a#fprsl[href], #fprsl a[href], a.spell[href], a[href*="spell=1"]')];
  for (const originalLink of doc.querySelectorAll('a[href*="nfpr=1"]')) {
    const url = URL.parse(originalLink.href, page);
    if (url?.origin !== page.origin || url.pathname !== '/search' || url.searchParams.get('nfpr') !== '1' ||
        normalize(url.searchParams.get('q')).toLowerCase() !== original) continue;
    // The automatic correction can use a separate link beside “Search instead for”.
    const notice = originalLink.parentElement?.parentElement;
    if (notice) links.push(...notice.querySelectorAll('a[href]'));
  }
  for (const link of links) {
    const url = URL.parse(link.href, page);
    if (url?.origin !== page.origin || url.pathname !== '/search' || url.searchParams.get('nfpr') === '1') continue;
    const suggestion = normalize(url.searchParams.get('q'));
    if (suggestion && suggestion.toLowerCase() !== original) return suggestion.slice(0, 100);
  }
  return '';
}

if (typeof module !== 'undefined') module.exports = {
  SLOP_SITES, slopSiteFor, slopSiteName, slopSiteTemplates, slopFillTemplate, slopGoogleSearchUrl, slopReadGoogleCorrection
};
