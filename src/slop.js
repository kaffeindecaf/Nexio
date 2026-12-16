'use strict';
// made by ur local weird furry tech dude — coded by kaffein
/* =====================================================================
   slop — the cat in the corner. He wanders along the bottom of the page,
   naps when you stop touching the browser, dances when he feels like it,
   and now and then says something for a few seconds.

   Talk to him: click to pet, double-click to make him dance, right-click
   for the rest, or use "slop: …" in the command palette.
   ===================================================================== */

// [file in assets/slop, frames, ms per frame]
const SLOP_POSES = {
  smoke: ['smoke.png', 1, 0],
  smug: ['smug.png', 1, 0],
  happy: ['happy.png', 1, 0],
  shy: ['shy.png', 1, 0],
  sleep: ['sleep.png', 1, 0],
  wiggle: ['wiggle.png', 15, 300],
  meow: ['meow.png', 10, 120],
  sad: ['sad.png', 19, 400],
  peek: ['peek.png', 7, 140],
  // sticker faces (captions and backgrounds cut away)
  blep: ['blep.png', 1, 0],
  cheeky: ['cheeky.png', 1, 0],
  concerned: ['concerned.png', 1, 0],
  damn: ['damn.png', 1, 0],
  deadpan: ['deadpan.png', 1, 0],
  disgust: ['disgust.png', 1, 0],
  door: ['door.png', 1, 0],
  goggles: ['goggles.png', 1, 0],
  goodmorning: ['goodmorning.png', 1, 0],
  goodnight: ['goodnight.png', 1, 0],
  hello: ['hello.png', 1, 0],
  hellyeah: ['hellyeah.png', 1, 0],
  huh: ['huh.png', 1, 0],
  laptop: ['laptop.png', 1, 0],
  nervous: ['nervous.png', 1, 0],
  no: ['no.png', 1, 0],
  nuhuh: ['nuhuh.png', 1, 0],
  puff: ['puff.png', 1, 0],
  scream: ['scream.png', 1, 0],
  sorry: ['sorry.png', 1, 0],
  stern: ['stern.png', 1, 0],
  unsure: ['unsure.png', 1, 0],
  wtf: ['wtf.png', 1, 0],
  yes: ['yes.png', 1, 0],
  // animated stickers
  blink: ['blink.png', 16, 105],
  dizzy: ['dizzy.png', 21, 123],
  sniff: ['sniff.png', 19, 200],
  squint: ['squint.png', 3, 160],
  stare: ['stare.png', 22, 130],
  wag: ['wag.png', 18, 246]
};
// moods other code asks for, mapped onto the poses we have
const SLOP_MOOD_POSE = {
  happy: 'hellyeah', smug: 'yes', guard: 'stern', focus: 'laptop', curious: 'huh', puzzled: 'unsure',
  worried: 'concerned', sleepy: 'goodnight', scared: 'nervous', angry: 'no', gross: 'disgust', shocked: 'wtf'
};

// What slop does when the browser tells him something. `say` gets the detail main.js sent
// (host, count, file name) and returns a line, or nothing for a silent reaction.
// `badge` picks the little animated icon (CSS: #slop[data-reaction=...]).
const SLOP_REACTIONS = {
  cookie: { text: 'Cookie accepted', icon: 'cookie', pose: 'blep', priority: 1, sound: 'crunch', notes: [240, 155] },
  fed: { text: 'slop ate a saved cookie', icon: 'cookie', pose: 'hellyeah', priority: 1, sound: 'crunch', notes: [295, 175],
    say: () => slopPick(['nom nom nom', 'cookie :3', 'mmm. more.', 'best day ever']) },
  // you answered a cookie banner. he wants the cookies. all of them.
  'cookies-accepted': { text: 'Cookies accepted', icon: 'cookie', badge: 'cookie', pose: 'blep', priority: 3, sound: 'crunch', notes: [392, 523, 659], ms: 2600, feed: true,
    say: d => slopPick([`cookies from ${d.host}! nom`, 'ALL the cookies? for me?? :3', 'yum. accept-all is my love language', 'crunchy. tastes like tracking. still eating it']) },
  'cookies-custom': { text: 'Some cookies accepted', icon: 'cookie', badge: 'cookie', pose: 'unsure', priority: 3, sound: 'crunch', notes: [330, 392], ms: 2400,
    say: () => slopPick(['only SOME cookies? …i’ll take what i can get', 'a cookie sampler. fine.', 'you could have clicked accept all. just saying.']) },
  'cookies-rejected': { text: 'Cookies rejected', icon: 'cookie', badge: 'crumb', pose: 'sad', priority: 3, notes: [330, 262, 196], ms: 3200,
    say: () => slopPick(['nooo my cookies :(', 'you rejected the cookies. i saw that.', 'not even one cookie?', 'fine. no cookies. i’m not crying. you’re crying.']) },
  ads: { text: 'Ad or tracker blocked', icon: 'shield', pose: 'smug', priority: 2, notes: [185, 136] },
  'ads-page': { text: 'Lots of ads blocked', icon: 'shield', badge: 'ads', pose: 'yes', priority: 3, notes: [185, 220, 277], ms: 2600,
    say: d => d.count >= 100 ? `${d.count} ads on ${d.host || 'this page'}. who builds these sites??` : `${d.count} ads blocked on ${d.host || 'this page'}. you’re welcome` },
  'ads-total': { text: 'Ad blocking milestone', icon: 'shieldcheck', badge: 'ads', pose: 'wiggle', priority: 4, sound: 'pickup', notes: [392, 494, 587, 784], ms: 4500,
    say: d => `${Number(d.count).toLocaleString()} ads and trackers blocked so far. i’m kind of a big deal` },
  vault: { text: 'Password vault encrypted', icon: 'lock', pose: 'smug', priority: 3, notes: [335, 450] },
  // the malware and phishing lists caught something. these always get through, even when he naps.
  malware: { text: 'Malware site blocked', icon: 'alert', badge: 'threat', pose: 'no', priority: 9, sound: 'damage', notes: [196, 147, 110], ms: 4500, urgent: true,
    say: d => slopPick([`nope. ${d.host} serves malware. blocked it.`, `not on my watch. ${d.host} is on the malware list.`, 'that site bites. i bit first.']) },
  phishing: { text: 'Phishing site blocked', icon: 'alert', badge: 'threat', pose: 'stern', priority: 9, notes: [196, 147, 110], ms: 4500, urgent: true,
    say: d => slopPick([`${d.host} is a fake login page. don’t type anything there.`, 'phishing. i took the bait so you didn’t have to.', 'that page wants your password. it’s a trap.']) },
  'threat-part': { text: 'Dangerous page part blocked', icon: 'alert', badge: 'threat', pose: 'wtf', priority: 8, notes: [220, 165], ms: 3200, urgent: true,
    say: d => `this page tried to load something from ${d.host}. that’s a ${d.kind} site. blocked.` },
  'threat-download': { text: 'Dangerous download blocked', icon: 'alert', badge: 'threat', pose: 'scream', priority: 9, notes: [196, 147, 110], ms: 4500, urgent: true,
    say: d => `i stopped ${d.name ? `“${d.name}”` : 'that download'}. it came from a known ${d.kind} site.` },
  // things the renderer notices itself
  risky: { text: 'Program downloaded', icon: 'download', badge: 'risky', pose: 'nervous', priority: 4, notes: [262, 247], ms: 3200,
    say: d => slopPick([`an ${d.ext}? you trust them?`, `${d.name}. scan it before you run it, okay?`, 'downloading programs from the internet. brave.']) },
  downloaded: { text: 'Download finished', icon: 'download', pose: 'yes', priority: 1, sound: 'pickup', notes: [392, 523], ms: 1800 },
  crash: { text: 'Page crashed', icon: 'alert', pose: 'dizzy', priority: 4, notes: [262, 196], ms: 3500,
    say: () => slopPick(['the page fell over. wasn’t me.', 'it crashed. have you tried reloading', 'rip tab']) },
  cert: { text: 'Insecure connection', icon: 'alert', badge: 'threat', pose: 'concerned', priority: 5, notes: [262, 220], ms: 3500,
    say: () => slopPick(['the certificate on this site is wrong. careful.', 'this connection isn’t private. i don’t like it.']) },
  insecure: { text: 'Opened over plain http', icon: 'unlock', pose: 'nervous', priority: 3, notes: [262, 220], ms: 3000,
    say: () => 'plain http. anyone on this wifi can read along.' }
};
const SLOP_FACTS = [
  'a response marked no-cache can still be stored. the cache just has to check with the server before reusing it.',
  'lost commits after a reset? git reflog remembers where HEAD was.',
  'Ctrl+U shows the page source as the server sent it. DevTools shows what scripts turned it into.',
  'Furtrack lets people tag fursuit photos by character, maker and con.',
  'Furality runs its con inside VRChat and spins up copies of the venue when it fills up.'
];
const SLOP_CONS = [
  ['Midwest FurFest', 'Rosemont, Illinois', '2026-12-03', '2026-12-06'],
  ['Anthro Northwest', 'Seattle, Washington', '2027-01-07', '2027-01-10'],
  ['Further Confusion', 'San Jose, California', '2027-01-14', '2027-01-18'],
  ['Furality Flower Festival', 'VRChat', '2027-01-22', '2027-01-24'],
  ['FurSquared', 'Milwaukee, Wisconsin', '2027-02-04', '2027-02-07'],
  ['Scotiacon', 'Glasgow, Scotland', '2027-02-05', '2027-02-08'],
  ['Anthrocon', 'Pittsburgh, Pennsylvania', '2027-07-01', '2027-07-04'],
  ['Eurofurence', 'Hamburg, Germany', '2027-08-18', '2027-08-22']
];
// said once per dev server, at most every ten minutes
const SLOP_DEV_LINES = [
  'localhost again. did you save the file?',
  'it works on my machine. ship the machine.',
  'port 3000 is basically your home address at this point.',
  'check the console before you check stack overflow.',
  'hot reload is just reload with more confidence.'
];
const SLOP_DEV_TIPS = {
  beginner: [
    'Open DevTools and pick Console. Errors there often name the file and line to check first.',
    'In DevTools, use the element picker and click something on the page to see which CSS rules style it.',
    'Open the Network tab and reload. Each row is a request the page made, and its status tells you whether it worked.',
    'Run git status to see which files you changed before you commit.'
  ],
  intermediate: NX_DEV_TIPS,
  advanced: [
    'Use the Performance panel’s Bottom-up view and sort by self time to find expensive code.',
    'Use a DOM subtree breakpoint to catch the code that replaces a node.',
    'Compare heap snapshots after repeating the same interaction. Inspect retaining paths for objects that survive.',
    'Use git bisect run with a deterministic check to find the first bad commit.'
  ]
};
const SLOP_PYTHON_LESSONS = [
  'Try print("Hello, world!"). print() shows what you give it. The quotes mark the text and aren’t printed.',
  'Try name = "Slop", then print(name) on the next line. A variable gives a value a name you can use again.',
  'Try print(2 + 3) and print("2" + "3"). Numbers add to 5. Strings join to make "23".',
  'A line starting with # is a comment. Python skips it, so use it to explain why a line is there.',
  'Try print(f"Hi, {name}!"). The f before the quotes lets Python insert the value inside the braces.',
  'Try name = input("Your name? "). input() waits for you to type and returns text, even when you type digits.',
  'Try int("7") + 1. int() converts text to a whole number. int("cat") raises ValueError because there’s no number to convert.',
  'One equals sign assigns a value. Two compare values. Try print(3 == 3), which prints True.',
  'Write if score >= 10: and indent print("You win!") under it. Python uses indentation to tell which lines belong to the if.',
  'Put else: at the same indentation as if. Its indented block runs when the condition is false.',
  'Try foods = ["tuna", "rice"]. foods[0] is "tuna". The first position is zero, and foods[-1] is the last item.',
  'Try foods.append("apple"), then print(len(foods)). append() changes the list. len() counts its items.',
  'Try for food in foods: with print(food) indented underneath. The loop gives food the next item each time.',
  'Try for n in range(3): with print(n) underneath. You’ll see 0, 1, 2. range() stops before its end.',
  'Use for i, food in enumerate(foods, start=1): when you want each item and a number to show next to it.',
  'A while loop repeats while its condition is true. If you count up with n < 3, remember to change n inside the loop.',
  'Try cat = {"name": "Slop"}. cat["name"] finds the value for that key. cat.get("age", 0) uses 0 when the key is missing.',
  'Try sorted([3, 1, 2]). sorted() gives you a new list. If you call .sort() on a list, it changes that list and returns None.',
  'Use def double(n): with return n * 2 indented below. double(4) gives you 8, which you can print or save in a variable.',
  'print() shows a value to the reader. return hands a value back to the caller. A function without a return value gives you None.',
  'Try scores = [2, 4, 6]. sum(scores) adds them, min(scores) finds the smallest, and max(scores) finds the largest.',
  'Try [n * 2 for n in range(3)]. This builds [0, 2, 4]. It’s a shorter form of a loop that appends each result to a list.',
  'If you write other = foods, both names point to the same list. Use foods.copy() for a separate list of the same items.',
  'Read a traceback from the bottom. Start with the error type, then find the last line number that points to your own code.',
  'Try a small project. Ask for three scores, store the numbers in a list, and print their total and highest score.'
];

function slopPythonStep() {
  const step = S.settings.slopPythonStep;
  return Number.isInteger(step) && step > 0 ? Math.min(step, SLOP_PYTHON_LESSONS.length) : 0;
}

function slopSayPythonLesson() {
  const step = slopPythonStep();
  if (!slop.el || !S.settings.slopPython || active?.incognito || active?.google || step >= SLOP_PYTHON_LESSONS.length) return false;
  slopWake(true);
  const duration = Math.max(SLOP_BUBBLE_MS, 12000);
  nxSlopSay(`Python ${step + 1}/${SLOP_PYTHON_LESSONS.length} · ${SLOP_PYTHON_LESSONS[step]}`, duration);
  slopPose('smug', duration);
  S.settings.slopPythonStep = step + 1;
  saveSettings();
  return true;
}
const SLOP_WAKE_LINES = [
  'mrrp?', 'oh you’re back', '…five more minutes', 'i wasn’t asleep',
  'did i miss anything?', 'i had a dream about a very large mouse', 'oh. it’s my shift again.',
  'i was resting my eyes. all two of them.', 'stretch first, crimes later.',
  'i need a minute. my paws are still booting.', 'where’d the warm spot go?'
];
const SLOP_PET_LINES = [
  'mrrp', 'meow', ':3', 'purr', 'hehe', 'behind the ears, please', 'that was nice.',
  'one more?', 'i was going to do something, but this is better',
  'you got the exact spot.', 'i approve of this use of the mouse.',
  'okay, now the other ear.', 'this is my happy face. it’s subtle.'
];
const SLOP_CHATTER = [
  ['deadpan', 'i live here now.'],
  ['blep', 'quick question. do you have snacks?'],
  ['stare', 'i forgot how to blink for a second.'],
  ['cheeky', 'i saw you open that tab.'],
  ['blink', 'did you hear that? might’ve been me.'],
  ['sniff', 'something smells like cookies.'],
  ['smug', 'i’m guarding the bottom of the window.'],
  ['shy', 'oh, hi. i thought you were busy.'],
  ['wag', 'i need to be on the other side of the screen immediately.'],
  ['yes', 'mrrp. that’s my expert opinion.'],
  ['blink', 'i blinked. did the page load yet?'],
  ['blink', 'just checking that both my eyes still work.'],
  ['dizzy', 'i chased my tail and somehow lost.'],
  ['dizzy', 'i spun around too fast. give me a second.'],
  ['huh', 'where does a tab go when you close it?'],
  ['huh', 'why is the mouse the only pet that gets a cursor?'],
  ['huh', 'if you open a new window, do i get a roommate?'],
  ['no', 'i will not be taking questions about the missing cookies.'],
  ['no', 'no, the keyboard is my bed now.'],
  ['no', 'i refuse to sit in the middle. corners are better.'],
  ['squint', 'i’m squinting at the fine print for you.'],
  ['squint', 'is that a crumb or a pixel?'],
  ['squint', 'hold still. there’s a speck on your screen.'],
  ['meow', 'testing, testing. meow.'],
  ['meow', 'chirp. sorry, wrong animal.'],
  ['meow', 'mrrp. i forgot what i was going to say.'],
  ['meow', 'hello? this is the cat speaking.'],
  ['deadpan', 'i put one paw in front of the other. it worked.'],
  ['cheeky', 'i picked this corner myself. good choice, huh?'],
  ['blep', 'i was told there would be snacks.'],
  ['stare', 'a loading bar is just a really skinny progress nap.'],
  ['wag', 'i took the long way around the toolbar. worth it.'],
  ['shy', 'i practiced saying hello. anyway, hi.'],
  ['smug', 'you type faster than i can judge. i’ll catch up.'],
  ['huh', 'do bookmarks feel left out if you never open them?'],
  ['cheeky', 'i’m saving this particular crumb for later.'],
  ['blink', 'relax your shoulders. i tried it and fell off the desk.'],
  ['deadpan', 'all my useful ideas arrive during naps.'],
  ['happy', 'somewhere out there, a box is waiting to be sat in.'],
  ['no', 'i checked the calendar. zero appointments for cats.'],
  ['squint', 'i thought i saw a bird. it was the cursor again.'],
  ['meow', 'today’s vocal warm-up: mrrp, meow, mrrp.'],
  ['yes', 'take a sip of water. i’ll supervise my own bowl.'],
  ['cheeky', 'if you hear typing while you’re away, it’s research.'],
  ['wag', 'i did one lap of the window. surely that’s a workout.'],
  ['blep', 'i almost caught a comma. slippery little thing.'],
  ['happy', 'i found a warm corner. you can have half.'],
  ['stare', 'there better be a chair on the other side of this screen.'],
  ['huh', 'how do you keep track of the tab that was just here?'],
  ['smug', 'i can sit through an entire update without moving.'],
  ['dizzy', 'i followed the cursor in a circle. you win this round.'],
  ['shy', 'i brought you a pixel. please pretend it’s a gift.'],
  ['deadpan', 'i’m on break until the next time i feel like standing.'],
  ['meow', 'mrrp. that’s the sound of one cat voting yes.']
];
const SLOP_FREQUENT_POSES = ['blink', 'dizzy', 'huh', 'no', 'squint', 'meow'];
const SLOP_OCCASIONAL_POSES = ['happy', 'shy', 'wag', 'blep', 'cheeky', 'yes', 'goggles', 'smoke'];
// said once, the first time you open the browser with slop turned on
const SLOP_INTRO = [
  ['hi — i’m slop, nexio’s mascot', 'happy'],
  ['i keep you safe while you browse', 'smug'],
  ['i help encrypt your traffic', 'smug'],
  ['i eat advertisement cookies — yum', 'happy'],
  ['…and i say mean stuff about you :3', 'smug']
];
const SLOP_MOODS = [
  ['smug', /\b(password|privacy|security|encryption|phishing)\b/i],
  ['worried', /\b(crash|crashes|failed|failure|lost|panic|overheating|sad|upset|heartbreak)\b/i],
  ['sleepy', /\b(sleep|sleepy|tired|nap|bedtime|insomnia|lofi)\b/i],
  ['happy', /\b(cat|cats|furry|furries|fursuit|art|game|games|meme|music)\b/i],
  ['puzzled', /\b(error|broken|bug|fix|confused)\b/i],
  ['focus', /\b(code|coding|debug|compiler|javascript|python|rust|linux|git|electron)\b/i]
];

const SLOP_SIZE = 112;              // px on screen (the sprites are drawn at 2x)
const SLOP_STEP_PX = 70;            // walking speed, px per second
const SLOP_NAP_AFTER = 6 * 60e3;    // no input for this long and he falls asleep
const SLOP_CHATTER_MIN = 14000;
const SLOP_CHATTER_MAX = 35000;
const SLOP_BUBBLE_MS = 5000;
const SLOP_HOME = 150;             // px from the right edge: clear of the new tab's Customize button

const slopReducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const slop = {
  el: null, x: 0, dir: -1, pose: 'deadpan', busyUntil: 0, asleep: false, held: false,
  timers: {}, frame: 0, spriteAnimation: null, spriteLoops: true, reducedMotion: false, treats: 0, audio: null,
  recentChatter: [], weatherCity: '', weatherNext: 0, con: 0, devLine: 0, lastDev: 0, siteLine: {}
};
const slopStill = () => slopReducedMotion.matches || +S.settings.animSpeed === 0;
const slopPick = list => list[Math.floor(Math.random() * list.length)];
function slopLater(name, ms, fn) { clearTimeout(slop.timers[name]); slop.timers[name] = setTimeout(fn, ms); }
function slopClearTimers() { Object.values(slop.timers).forEach(clearTimeout); slop.timers = {}; cancelAnimationFrame(slop.frame); }

/* ------------------------------------------------------------ sound */
const SLOP_SOUNDS = {
  meow: ['meow.ogg', 'chirp.ogg'],
  crunch: ['crunch.ogg', 'crunch-2.ogg'],
  damage: ['damage.ogg'],
  purr: ['purr.ogg'],
  pickup: ['pickup.ogg']
};
let slopSample = null;
let slopLastSound = -Infinity;
let slopSoundPriority = 0;
function nxStopSlopSound() {
  clearTimeout(slop.timers.bite);
  slopSample?.pause();
  slopSample = null;
  slopLastSound = -Infinity;
  slop.audio?.close().catch(() => {});
  slop.audio = null;
}
function nxSlopPlay(cue, notes, priority = 0) {
  if (!S.settings?.slopSound || !slop.el || document.hidden) return;
  const now = performance.now();
  if (now - slopLastSound < 450 && priority <= slopSoundPriority) return;
  slopLastSound = now;
  slopSoundPriority = priority;
  if (!cue) return nxSlopWoof(notes);
  const sample = slopSample ||= new Audio();
  const src = new URL('assets/slop/sounds/' + slopPick(SLOP_SOUNDS[cue]), document.baseURI).href;
  sample.src = src;
  sample.volume = cue === 'damage' ? .4 : .3;
  sample.play().catch(error => {
    if (error.name !== 'AbortError' && slopSample === sample && sample.src === src) nxSlopWoof(notes);
  });
}

function nxUnlockSlopSound() {
  if (!S.settings?.slop || !S.settings.slopSound) return;
  slop.audio ||= new AudioContext();
  if (slop.audio.state === 'suspended') slop.audio.resume().catch(() => {});
}
function nxSlopWoof(notes) {
  if (!S.settings.slopSound || slop.audio?.state !== 'running') return;
  notes.forEach((pitch, i) => {
    const at = slop.audio.currentTime + i * 0.083;
    const voice = slop.audio.createOscillator();
    const gain = slop.audio.createGain();
    voice.type = 'triangle';
    voice.frequency.setValueAtTime(pitch, at);
    voice.frequency.exponentialRampToValueAtTime(pitch * .57, at + .095);
    gain.gain.setValueAtTime(.001, at);
    gain.gain.exponentialRampToValueAtTime(.08, at + .012);
    gain.gain.exponentialRampToValueAtTime(.001, at + .1);
    voice.connect(gain).connect(slop.audio.destination);
    voice.start(at);
    voice.stop(at + .11);
  });
}

/* ------------------------------------------------------------ drawing */
function slopRange() {
  const box = $('#content');
  return Math.max(0, (box ? box.clientWidth : 800) - SLOP_SIZE - 36);
}
// x is measured from the right edge, so growing x means walking left
function slopPlace() {
  if (!slop.el) return;
  const box = $('#content');
  slop.x = Math.max(0, Math.min(slop.x, slopRange()));
  slop.y = Math.max(0, Math.min(slop.y || 0, box.clientHeight - SLOP_SIZE - 12));
  slop.el.style.setProperty('--x', -slop.x + 'px');
  slop.el.style.setProperty('--y', -slop.y + 'px');
  slop.el.dataset.dir = slop.dir > 0 ? 'left' : 'right';
  slop.el.dataset.side = slop.x > slopRange() / 2 ? 'left' : 'right'; // which way the speech bubble opens
}
function slopDrawPose() {
  const [file, frames, frameMs] = SLOP_POSES[slop.pose];
  const sprite = $('.slop-sprite', slop.el);
  slop.spriteAnimation?.cancel();
  slop.spriteAnimation = null;
  slop.reducedMotion = slopStill();
  sprite.style.backgroundImage = `url('assets/slop/${file}')`;
  sprite.style.backgroundSize = `${frames * SLOP_SIZE}px ${SLOP_SIZE}px`;
  sprite.classList.toggle('anim', frames > 1 && !slop.reducedMotion);
  if (frames <= 1 || slop.reducedMotion) return;
  // Hold each cell in place for one frame interval, including the last cell.
  const keyframes = Array.from({ length: frames + 1 }, (_, index) => ({
    offset: index / frames,
    backgroundPosition: `${-Math.min(index, frames - 1) * SLOP_SIZE}px 0px`,
    easing: 'steps(1, end)'
  }));
  slop.spriteAnimation = sprite.animate(keyframes, {
    duration: frames * frameMs,
    iterations: slop.spriteLoops ? Infinity : 1,
    fill: 'forwards'
  });
}
// Show a pose for ms milliseconds before returning to idle (0 = stay).
function slopPose(pose, ms = 0, loops = true) {
  if (!Object.hasOwn(SLOP_POSES, pose) || !slop.el) return;
  slop.pose = pose;
  slop.spriteLoops = loops;
  slopDrawPose();
  slop.el.dataset.pose = pose;
  slop.busyUntil = ms ? Date.now() + ms : 0;
  clearTimeout(slop.timers.pose);
  if (ms) slopLater('pose', ms, () => { if (!slop.asleep) slopRest(); });
}
function slopRest() { slopPose('deadpan'); }

/* ------------------------------------------------------------ talking */
function nxSlopSay(text, ms = SLOP_BUBBLE_MS) {
  if (!slop.el) return;
  const b = $('.slop-bubble', slop.el);
  b.textContent = text;
  b.hidden = false;
  b.classList.remove('out');
  $('.slop-status', slop.el).textContent = text;
  const hide = () => {
    if (b.matches(':hover')) return slopLater('bubble', 1500, hide); // let people finish reading
    b.classList.add('out');
    slopLater('bubble', dur(220) + 20, () => { b.hidden = true; });
  };
  slopLater('bubble', ms, hide);
}
function nxSlopUpcomingCons(now = new Date()) {
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  return SLOP_CONS.filter(([, , , end]) => Date.parse(end) >= today);
}
function slopChatterLine() {
  const roll = Math.random();
  const cons = nxSlopUpcomingCons();
  if (roll < .05 && cons.length) {
    const [name, place, start, end] = cons[slop.con++ % cons.length];
    const dates = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeZone: 'UTC' });
    return ['yes', `${name} runs ${dates.formatRange(new Date(start), new Date(end))} in ${place}.`];
  }
  if (roll < .25) {
    const lines = [...SLOP_FACTS, ...SLOP_DEV_TIPS[nxDevExperience()]];
    return ['smug', slopPick(lines.filter(line => !slop.recentChatter.includes(line)))];
  }
  return slopPick(SLOP_CHATTER.filter(([, line]) => !slop.recentChatter.includes(line)));
}
function slopTalk() {
  const [pose, line] = slopChatterLine();
  slop.recentChatter.push(line);
  if (slop.recentChatter.length > 8) slop.recentChatter.shift();
  nxSlopSay(line);
  slopPose(pose, SLOP_BUBBLE_MS);
}

function slopWeatherAllowed() {
  return slop.el && !S.win?.incognito && !active?.incognito && !active?.google &&
    !(S.settings.vpn?.enabled && S.settings.vpn.mode === 'tor');
}

async function slopSayWeather(automatic = false) {
  if (!slopWeatherAllowed() || !slop.weatherCity) return;
  const city = slop.weatherCity, tab = active;
  slop.weatherNext = Date.now() + 35 * 60_000;
  const data = await api.slopWeather(city).catch(() => null);
  if (!slopWeatherAllowed() || city !== slop.weatherCity || tab !== active) return;
  if (!data || data.error) {
    if (!automatic) toast(data?.error || 'Weather is unavailable right now.', 'err');
    return;
  }
  if (automatic && (document.hidden || slop.asleep || !$('.slop-bubble', slop.el).hidden)) return;
  const conditions = data.conditions ? ` and ${data.conditions}` : '';
  const line = `${data.place} has ${data.temperature}°C${conditions}.`;
  const remark = data.conditions === 'rain' ? ' the window seat is mine.' :
    data.conditions === 'snow' ? ' my paws are staying indoors.' :
    data.temperature >= 24 ? ' i call dibs on the fan.' : ' sounds like nap weather.';
  slopWake(true);
  nxSlopSay(line + remark + ' (Open-Meteo)', 8500);
  slopPose('happy', 8500);
}

async function slopChooseWeather() {
  if (!slopWeatherAllowed()) return;
  const fields = await modal('Slop’s weather', [{
    label: 'City and country to share with Open-Meteo', placeholder: 'City, country', value: slop.weatherCity
  }], 'Show weather');
  if (!fields || !slopWeatherAllowed()) return;
  const [city] = fields;
  if (city.length < 2 || city.length > 80) return toast('Enter a city name under 81 characters.', 'err');
  if (city !== slop.weatherCity) await api.slopWeather(null).catch(() => null);
  if (!slopWeatherAllowed()) return;
  slop.weatherCity = city;
  await slopSayWeather();
}

function slopStopWeather() {
  slop.weatherCity = '';
  slop.weatherNext = 0;
  void api.slopWeather(null).catch(() => null);
}
function slopScheduleChatter() {
  if (S.settings.slopFacts === false) {
    clearTimeout(slop.timers.chatter);
    delete slop.timers.chatter;
    return;
  }
  if (slop.timers.chatter) return;
  slopLater('chatter', SLOP_CHATTER_MIN + Math.random() * (SLOP_CHATTER_MAX - SLOP_CHATTER_MIN), () => {
    delete slop.timers.chatter;
    if (!slop.el) return;
    const quiet = document.hidden || slop.asleep || active?.incognito || active?.google || $('#onb') ||
      $('.dev-egg[open]') || !$('.slop-bubble', slop.el).hidden || Date.now() < slop.busyUntil;
    if (!quiet && !(document.hasFocus() && slopSayPythonLesson())) {
      if (slopHungry() && Math.random() < .45) slopBeg();
      else if (slopWeatherAllowed() && slop.weatherCity && Date.now() >= slop.weatherNext) void slopSayWeather(true);
      else slopTalk();
    }
    slopScheduleChatter();
  });
}

/* ------------------------------------------------------------ moving around */
function slopWalkTo(target, then) {
  cancelAnimationFrame(slop.frame);
  target = Math.max(0, Math.min(target, slopRange()));
  const done = () => { slop.busyUntil = 0; then ? then() : slopRest(); };
  if (Math.abs(target - slop.x) < 8) return done();
  slop.dir = target > slop.x ? 1 : -1;
  if (slopStill()) { slop.x = target; slopPlace(); return done(); }
  slopPose('happy');
  slop.busyUntil = Infinity;
  const from = slop.x;
  const span = target - from;
  const ms = Math.max(440, Math.min(1300, Math.abs(span) * 3.6));
  // easeOutBack: he springs a touch past the spot, then settles back — bouncy, not linear
  const back = p => { const c1 = 1.70158, c3 = c1 + 1, q = p - 1; return 1 + c3 * q * q * q + c1 * q * q; };
  const t0 = performance.now();
  const step = now => {
    const p = Math.min(1, (now - t0) / ms);
    slop.x = from + span * back(p);
    slopPlace();
    if (p < 1 && slop.el) slop.frame = requestAnimationFrame(step);
    else { slop.x = target; slopPlace(); done(); }
  };
  slop.frame = requestAnimationFrame(step);
}
function slopWander() {
  slopLater('wander', 7000 + Math.random() * 11000, () => {
    if (slop.el && !slop.asleep && !document.hidden && Date.now() > slop.busyUntil) {
      const roll = Math.random();
      if (roll < .30 && !slop.placed) slopWalkTo(slop.x + (Math.random() < .5 ? -1 : 1) * (80 + Math.random() * 260));
      else if (roll < .78) slopPose(slopPick(SLOP_FREQUENT_POSES), 3000);
      else if (roll < .83) slopPose('wiggle', 4500);
      else if (roll < .86) { slopPose('sniff', 19 * 200); if (slopHungry()) nxSlopSay('i smell cookies…', 2600); }
      else if (roll < .87) slopPose('peek', 980, false);
      else if (roll < .98) {
        const pose = slopPick(SLOP_OCCASIONAL_POSES);
        const [, frames, frameMs] = SLOP_POSES[pose];
        slopPose(pose, Math.max(2800, frames * frameMs));
      } else slopRest();
    }
    if (slop.el) slopWander();
  });
}

/* ------------------------------------------------------------ naps */
function slopNap() {
  if (!slop.el || slop.asleep) return;
  cancelAnimationFrame(slop.frame);
  slop.asleep = true;
  slop.el.dataset.asleep = '';
  slopPose('sleep');
  $('.slop-bubble', slop.el).hidden = true;
}
function slopWake(quietly) {
  if (!slop.asleep) return;
  slop.asleep = false;
  slop.held = false;
  delete slop.el.dataset.asleep;
  slopPose('meow', 1200, false);
  if (!quietly && Math.random() < .5) nxSlopSay(slopPick(SLOP_WAKE_LINES), 2500);
}
function slopNoticeInput() {
  if (!slop.el) return;
  if (slop.asleep && !slop.held) slopWake();
  slopLater('nap', SLOP_NAP_AFTER, slopNap);
}
['pointerdown', 'keydown', 'wheel'].forEach(ev => document.addEventListener(ev, slopNoticeInput, { passive: true, capture: true }));
let slopMoveSeen = 0;
document.addEventListener('pointermove', () => { const n = Date.now(); if (n - slopMoveSeen > 1000) { slopMoveSeen = n; slopNoticeInput(); } }, { passive: true });
document.addEventListener('visibilitychange', nxSlopMaybeIntro);
document.addEventListener('pointerdown', nxUnlockSlopSound, { passive: true });

/* ------------------------------------------------------------ things you can ask him to do */
function nxSlopDance() {
  if (!slop.el) return;
  slopWake(true);
  cancelAnimationFrame(slop.frame);
  slopPose('wiggle', 4500);
  nxSlopWoof([330, 392, 494]);
}
function nxSlopPet() {
  if (!slop.el) return;
  slopWake(true);
  cancelAnimationFrame(slop.frame);
  if (slop.treats) { slop.treats--; slopFeed(); return nxReactSlop('fed'); }
  slopPose('meow', 1200, false);
  nxSlopPlay('meow', [392, 523]);
  nxSlopSay(slopPick(SLOP_PET_LINES), 1800);
  const heart = document.createElement('i');
  heart.className = 'slop-heart';
  slop.el.append(heart);
  setTimeout(() => heart.remove(), 1200);
}
function nxSlopCommand(what) {
  if (!slop.el) return toast('Turn on slop in Settings → Appearance first');
  const run = {
    dance: nxSlopDance,
    pet: nxSlopPet,
    treat: nxSlopEatCookie,
    cookie: nxSlopEatCookie,
    nap: () => { slopNap(); slop.held = true; },
    wake: () => { slopWake(); nxSlopPlay('purr', [330, 392]); },
    sit: () => { slopWake(true); cancelAnimationFrame(slop.frame); slopPose('deadpan', 20000); },
    come: () => {
      slopWake(true);
      slop.placed = false;
      slop.y = 0;
      slopPlace();
      slopWalkTo(SLOP_HOME, () => slopPose('happy', 2500));
    }
  }[what];
  if (run) run();
}
function slopMenu(e) {
  e.preventDefault();
  showMenu(null, [
    { icon: 'music', label: 'Dance', run: () => nxSlopCommand('dance') },
    { icon: 'smile', label: 'Pet', run: () => nxSlopCommand('pet') },
    { icon: 'smile', label: 'Say something', run: () => { slopWake(true); slopTalk(); } },
    ...(slopWeatherAllowed() ? [
      ...(slop.weatherCity ? [{ icon: 'sun', label: 'Tell me the weather', run: () => slopSayWeather() }] : []),
      { icon: 'globe', label: slop.weatherCity ? 'Change weather city…' : 'Set weather city…', run: slopChooseWeather },
      ...(slop.weatherCity ? [{ icon: 'x', label: 'Turn weather off', run: slopStopWeather }] : [])
    ] : []),
    { icon: 'cookie', label: slopHungry() ? 'Give a cookie (he’s hungry)' : 'Give a cookie', run: () => nxSlopCommand('cookie') },
    { icon: 'pin', label: 'Come here', run: () => nxSlopCommand('come') },
    slop.asleep ? { icon: 'sun', label: 'Wake up', run: () => nxSlopCommand('wake') } : { icon: 'moon', label: 'Take a nap', run: () => nxSlopCommand('nap') },
    { icon: 'pin', label: 'Sit still', run: () => nxSlopCommand('sit') },
    ...(S.settings.slopPython && !active?.incognito && !active?.google && slopPythonStep() < SLOP_PYTHON_LESSONS.length
      ? [{ icon: 'code', label: 'Next Python lesson', run: slopSayPythonLesson }] : []),
    '-',
    { icon: 'settings', label: 'slop settings', run: () => openPage('settings', 'slop') }
  ], { at: { x: e.clientX, y: e.clientY } });
}

/* ------------------------------------------------------------ first-run intro */
// A short one-time tutorial the first time the browser opens with slop turned on.
/* ------------------------------------------------------------ hello */
// When he shows up: a greeting that fits the time of day.
function slopGreet() {
  if (!slop.el || slop.asleep || document.hidden || $('#onb') || Date.now() < slop.busyUntil) return;
  const h = new Date().getHours();
  const [pose, lines] = h >= 5 && h < 11 ? ['goodmorning', ['good morning :3', 'morning. coffee first?', 'rise and shine']]
    : h >= 23 || h < 5 ? ['goodnight', ['it’s late. go to sleep.', 'goodnight? no? okay.', 'night owl mode']]
      : ['hello', ['hello!!!', 'hi :3', 'oh, you’re here']];
  slopPose(pose, 3000);
  nxSlopSay(slopPick(lines), 3000);
}

function nxSlopIntro() {
  if (!slop.el) return;
  slopClearTimers();
  slopWake(true);
  cancelAnimationFrame(slop.frame);
  const run = i => {
    if (!slop.el) return;
    if (i >= SLOP_INTRO.length) {           // done — hand back to his usual behaviour
      slop.busyUntil = 0; slopRest(); slopWander(); slopScheduleChatter(); slopNoticeInput();
      return;
    }
    const [line, pose] = SLOP_INTRO[i];
    slop.busyUntil = Date.now() + 3200;     // keep wander/tips from barging in
    slopPose(pose, 0);
    nxSlopSay(line, 2800);
    nxSlopWoof(i % 2 ? [392, 523] : [330, 440]);
    slopLater('intro', 3000, () => run(i + 1));
  };
  slop.busyUntil = Infinity;
  slopWalkTo(SLOP_HOME, () => run(0));       // springs into the middle, then talks
}
function nxSlopMaybeIntro() {
  if (!slop.el || !S.settings?.slop || S.settings.slopIntroSeen) return;
  if ($('#onb') || $('#first-run-tour') || document.hidden) return;  // not during setup/tour or when hidden — retried later
  S.settings.slopIntroSeen = true;
  saveSettings();
  slopLater('introStart', 800, () => { if (slop.el && !$('#onb') && !$('#first-run-tour')) nxSlopIntro(); });
}

/* ------------------------------------------------------------ the pet itself */
function slopWirePet(el) {
  const pet = $('.slop-pet', el);
  let pointer = null, dragged = false, clickTimer;
  pet.onpointerdown = e => {
    if (e.button !== 0 || !e.isPrimary || pointer) return;
    dragged = false;
    pointer = { id: e.pointerId, x: e.clientX, y: e.clientY, scale: el.getBoundingClientRect().width / el.offsetWidth || 1 };
    pet.setPointerCapture(e.pointerId);
  };
  pet.onpointermove = e => {
    if (pointer?.id !== e.pointerId) return;
    const dx = (e.clientX - pointer.x) / pointer.scale;
    const dy = (e.clientY - pointer.y) / pointer.scale;
    if (!dragged) {
      if (Math.hypot(dx, dy) < 5) return;
      clearTimeout(clickTimer);
      clearTimeout(slop.timers.introStart);
      clearTimeout(slop.timers.intro);
      cancelAnimationFrame(slop.frame);
      slop.busyUntil = Date.now();
      slop.placed = true;
      dragged = true;
      pointer.startX = slop.x;
      pointer.startY = slop.y;
      slopWake(true);
      slopRest();
      el.dataset.dragging = '';
    }
    slop.x = pointer.startX - dx;
    slop.y = pointer.startY - dy;
    slopPlace();
  };
  const drop = e => {
    if (pointer?.id !== e.pointerId) return;
    pointer = null;
    delete el.dataset.dragging;
    if (dragged) {
      slopWander();
      slopScheduleChatter();
      slopNoticeInput();
    }
  };
  pet.onpointerup = pet.onpointercancel = pet.onlostpointercapture = drop;
  pet.onclick = e => {
    if (dragged && e.detail) return;
    nxUnlockSlopSound();
    clearTimeout(clickTimer);
    if (e.detail > 1) return;
    clickTimer = setTimeout(() => { if (slop.el === el) nxSlopPet(); }, e.detail ? 260 : 0);
  };
  pet.ondblclick = () => { if (!dragged) { clearTimeout(clickTimer); nxSlopDance(); } };
  pet.oncontextmenu = slopMenu;
}

function nxSyncSlop() {
  if ((!S.settings?.slop || !S.settings.slopSound) && (slopSample || slop.audio || slop.timers.bite)) nxStopSlopSound();
  if (!S.settings?.slop) {
    slopClearTimers();
    slop.spriteAnimation?.cancel();
    slop.spriteAnimation = null;
    slop.el?.remove();
    slop.el = null;
    slop.treats = 0;
    slop.asleep = false;
    return;
  }
  if (!slop.el) {
    const el = document.createElement('div');
    el.id = 'slop';
    el.style.setProperty('--size', SLOP_SIZE + 'px');
    el.innerHTML = `<div class="slop-bubble" hidden></div>
      <span class="slop-action" aria-hidden="true"></span><span class="slop-zzz" aria-hidden="true"><i>z</i><i>z</i><i>z</i></span>
      <button type="button" class="slop-pet" title="Drag slop to move him. Click to pet, double-click to dance, right-click for more." aria-label="slop. Press Enter to pet him. Open the context menu for more.">
        <span class="slop-sprite"></span>
      </button>
      <span class="slop-status" role="status"></span>`;
    slopWirePet(el);
    $('#content').append(el);
    slop.el = el;
    el.classList.add('slop-enter');
    setTimeout(() => el.classList.remove('slop-enter'), 650);
    slop.x = SLOP_HOME;
    slop.y = 0;
    slop.placed = false;
    slopPlace();
    slopRest();
    slopWander();
    slopNoticeInput();
    if (S.settings.slopIntroSeen) slopLater('greet', 900, slopGreet);
  }
  if (slop.reducedMotion !== slopStill()) slopDrawPose();
  slopScheduleChatter();
  nxSlopMaybeIntro();
}
addEventListener('resize', slopPlace);

/* ------------------------------------------------------------ reacting to the browser */
function nxReactSlop(kind, detail) {
  if (!slop.el) return;
  if (kind === 'treat') { slop.treats = Math.min(12, slop.treats + 1); return; }
  const reaction = Object.hasOwn(SLOP_REACTIONS, kind) && SLOP_REACTIONS[kind];
  if (!reaction || document.hidden) return;
  const d = detail && typeof detail === 'object' ? detail : {};
  // ads get blocked all day; don't wake him up for it. Malware and cookies are worth waking up for.
  if (slop.asleep && !reaction.urgent && kind !== 'fed' && !kind.startsWith('cookies-')) return;
  const current = SLOP_REACTIONS[slop.el.dataset.reactionKind];
  if (kind !== 'fed' && current?.priority > reaction.priority) return;
  if (slop.asleep) slopWake(true);
  if (reaction.feed) slopFeed();
  const badge = $('.slop-action', slop.el);
  badge.innerHTML = reaction.icon === 'cookie'
    ? '<img class="slop-cookie" src="assets/slop/cookie.png" alt="">'
    : icon(reaction.icon);
  $('.slop-status', slop.el).textContent = reaction.text;
  slop.el.dataset.reaction = reaction.badge || kind;
  slop.el.dataset.reactionKind = kind;
  const ms = reaction.ms || 1600;
  // something important beats whatever he was doing (walking, a tip, a dance)
  if (Date.now() > slop.busyUntil || kind === 'fed' || reaction.priority >= 3) { cancelAnimationFrame(slop.frame); slopPose(reaction.pose, ms); }
  const line = reaction.say && reaction.say(d);
  if (line) nxSlopSay(line, Math.max(SLOP_BUBBLE_MS, ms));
  const malware = d.kind === 'malware' && reaction.urgent;
  const cue = malware ? 'damage' : reaction.sound;
  clearTimeout(slop.timers.bite);
  if (cue === 'crunch' && !slopStill()) slopLater('bite', 530, () => nxSlopPlay(cue, reaction.notes, reaction.priority));
  else nxSlopPlay(cue, reaction.notes, reaction.priority);
  slopLater('reaction', Math.max(1550, Math.min(ms, 3000)), () => {
    delete slop.el.dataset.reaction;
    delete slop.el.dataset.reactionKind;
  });
}

/* ------------------------------------------------------------ cookies (he wants them) */
// Every cookie he gets resets the clock. A while without one and he starts asking.
const SLOP_HUNGRY_AFTER = 12 * 60e3;
const SLOP_BEG_LINES = [
  'can i have a cookie', 'i want a cookie.', 'cookie? cookie. cookie!!', 'it’s been ages since my last cookie',
  'accept the cookies next time. for me. please.', 'right-click me. there’s a cookie button. just saying.',
  'i would do crimes for a cookie', 'one (1) cookie, please'
];
slop.lastCookie = Date.now();
function slopFeed() { slop.lastCookie = Date.now(); }
const slopHungry = () => Date.now() - slop.lastCookie > SLOP_HUNGRY_AFTER;
function slopBeg() {
  if (!slop.el || slop.asleep) return;
  cancelAnimationFrame(slop.frame);
  slopPose(slopPick(['blep', 'concerned', 'sniff', 'sorry']), 4200);
  nxSlopSay(slopPick(SLOP_BEG_LINES), 4200);
  nxSlopWoof([392, 440]);
}
function nxSlopEatCookie() {
  if (!slop.el) return;
  slopWake(true);
  cancelAnimationFrame(slop.frame);
  slopFeed();
  nxReactSlop('fed');
}
// other modules use this to show a mood for a while
function nxSlopMood(_pet, mood, ms = 5000) {
  if (!slop.el || slop.asleep) return;
  cancelAnimationFrame(slop.frame);
  slopPose(SLOP_MOOD_POSE[mood] || 'shy', ms);
}
function nxSlopSearch(query, resolved) {
  if (!slop.el || !query.trim() || active?.incognito || active?.google) return;
  const searchPrefix = (ENGINES[S.settings.searchEngine] || ENGINES.google).url.split('%s')[0];
  if (resolved && (!resolved.startsWith(searchPrefix) || /^\w+:\/\//.test(query))) return;
  nxSlopMood(null, SLOP_MOODS.find(([, pattern]) => pattern.test(query))?.[0] || 'curious', 5000);
}
// Called on every navigation of the active tab: slop comments on the kind of site you opened.
// Each kind at most once per tab and once per SLOP_SITES[].every minutes, and never more than
// one remark every 45 seconds overall.
const slopSiteSaid = {};
let slopLastSite = 0;
function nxSlopNoticeAi(tab) {
  if (!slop.el || !tab || tab.internal || tab.incognito || tab.google || document.hidden || slop.asleep) return;
  const url = URL.parse(tab.url);
  if (!url) return;
  if (nxSlopNoticeDev(tab, url)) return;
  if (url.protocol === 'http:' && tab.slopHttpHost !== url.hostname && S.settings.httpsOnly !== false) {
    tab.slopHttpHost = url.hostname;               // you clicked "open insecure version"
    return nxReactSlop('insecure', { host: url.hostname });
  }
  const site = typeof slopSiteFor === 'function' && slopSiteFor(url.hostname, url.protocol);
  if (!site) return;
  const now = Date.now();
  if ((tab.slopSites ||= new Set()).has(site.id) || now - (slopSiteSaid[site.id] || 0) < site.every * 60e3 || now - slopLastSite < 45e3) return;
  if (now < slop.busyUntil && slop.el.dataset.reaction) return;   // he's busy with something that matters more
  tab.slopSites.add(site.id);
  slopSiteSaid[site.id] = slopLastSite = now;
  const n = (slop.siteLine[site.id] = (slop.siteLine[site.id] || 0) + 1);
  nxSlopSay(site.lines[n % site.lines.length]);
  cancelAnimationFrame(slop.frame);
  slopPose(site.pose, SLOP_BUBBLE_MS);
  if (site.id === 'music') nxSlopWoof([330, 392, 494]);
}
function nxSlopNoticeDev(tab, url) {
  if (!/^(localhost|127\.0\.0\.1|\[::1\])$/.test(url.hostname) && !url.hostname.endsWith('.localhost')) return false;
  if (tab.slopDevHost === url.host || Date.now() - slop.lastDev < 10 * 60_000) return true;
  tab.slopDevHost = url.host;
  slop.lastDev = Date.now();
  nxSlopSay(SLOP_DEV_LINES[slop.devLine++ % SLOP_DEV_LINES.length]);
  cancelAnimationFrame(slop.frame);
  slopPose(slopPick(['goggles', 'laptop']), 6000);
  return true;
}

api.on('slop:reaction', nxReactSlop);

// downloads: programs make him nervous, everything else is a small win
const SLOP_PROGRAM = /\.(exe|msi|bat|cmd|com|scr|ps1|vbs|jar|hta|lnk|reg|dll|appimage|sh|run|deb|rpm|apk|dmg|pkg)$/i;
const nxOnDownloadSlop = onDownload;
onDownload = function (d) {
  const before = S.downloads.find(o => o.id === d.id && o.started === d.started);
  nxOnDownloadSlop(d);
  if (!slop.el || !d || d.privateSession || d.google) return;
  const name = String(d.name || '');
  if (!before && SLOP_PROGRAM.test(name)) nxReactSlop('risky', { name, ext: '.' + name.split('.').pop().toLowerCase() });
  else if (d.state === 'completed' && before?.state !== 'completed' && !SLOP_PROGRAM.test(name)) nxReactSlop('downloaded', { name });
};
// a crashed tab or a broken certificate on the page you're looking at
const nxRenderErrorSlop = renderError;
renderError = function (t) {
  nxRenderErrorSlop(t);
  const e = t?.error;
  if (!slop.el || !e || t !== active || t.incognito || t.slopErrorSeen === e.url + e.code) return;
  t.slopErrorSeen = e.url + e.code;
  if (e.code === 'CRASH') nxReactSlop('crash');
  else if (/CERT|SSL/i.test(e.desc || '')) nxReactSlop('cert', { host: hostOf(e.url) });
};
slopReducedMotion.addEventListener('change', () => { if (slop.el) slopDrawPose(); });

/* ------------------------------------------------------------ command palette */
const nxPaletteSlop = paletteCommands;
paletteCommands = function () {
  const list = nxPaletteSlop();
  if (!slop.el) return list;
  const c = (label, ic, what) => ({ label, ico: icon(ic), k: '', run: () => nxSlopCommand(what) });
  return [...list, c('slop: dance', 'music', 'dance'), c('slop: pet', 'smile', 'pet'),
    c('slop: give a cookie', 'cookie', 'cookie'),
    slop.asleep ? c('slop: wake up', 'sun', 'wake') : c('slop: take a nap', 'moon', 'nap'),
    c('slop: come here', 'pin', 'come'), c('slop: sit still', 'pin', 'sit')];
};
