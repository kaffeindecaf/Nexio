'use strict';

// Extend this vocabulary to teach the graph new topics. Only these category
// scores are recorded. Raw page titles and path segments are never saved here.
const TOPIC_WORDS = {
  Studying: 'study studying learning learn course courses lecture classroom homework university quiz exam exams flashcards anki ankiweb khanacademy coursera edx quizlet moodle canvas school education textbook students mitocw',
  Development: 'developer development coding code programming docs github gitlab stackoverflow npm rust crates python javascript typescript vscode api framework compiler electron docker kubernetes mdn devdocs',
  Research: 'research paper papers journal scholar arxiv pubmed citation citations literature scholarly science thesis data dataset wikipedia encyclopedia',
  Design: 'design figma canva dribbble behance sketch typography fonts ux ui illustrator palette prototyping mockup icons',
  Writing: 'writing write editing author draft grammar grammarly dictionary thesaurus manuscript publishing words notion obsidian',
  Music: 'music spotify soundcloud bandcamp listening playlist album audio guitar piano lyrics song artist',
  Gaming: 'gaming games steam steamcommunity roblox twitch xbox playstation minecraft game guide esports',
  News: 'news headlines newspaper journalism politics world breaking election reuters bbc guardian',
  Finance: 'finance investing stocks markets bank banking budget portfolio money taxes trading earnings economics',
  Travel: 'travel flight flights hotel booking maps itinerary transport tourism destinations train holiday',
  Cooking: 'cooking food recipe recipes kitchen ingredients baking dinner meals meal nutrition',
  Art: 'art painting drawing illustration museum photography gallery creative artists sculpture',
  Work: 'work projects project slack teams trello asana linear jira calendar meeting office spreadsheet',
  Fitness: 'fitness training running cycling workout exercise gym sports yoga strength',
  Shopping: 'shop shopping amazon ebay etsy aliexpress cart checkout deals store price prices coupon',
  Video: 'youtube video videos netflix vimeo watch streaming movie movies series episode trailer',
  Social: 'reddit twitter facebook instagram tiktok discord mastodon bluesky forum community chat',
  AI: 'chatgpt openai claude anthropic gemini huggingface llm perplexity copilot prompt',
  Languages: 'duolingo linguee deepl translation translate language vocabulary conjugation grammar phonetics pronunciation bilingual',
  Outdoors: 'hiking trail trails camping climbing outdoor outdoors backpacking alltrails weather forecast avalanche nationalpark',
  Accessibility: 'accessibility wcag screenreader nvda jaws braille contrast a11y caption captions assistive',
  Hardware: 'hardware electronics circuit pcb components arduino raspberrypi firmware soldering ifixit repair'
};

const vocabulary = Object.entries(TOPIC_WORDS).map(([name, words]) => [name, new Set(words.split(' '))]);
const tokens = value => new Set(String(value || '').toLowerCase().match(/[a-z][a-z0-9]{2,30}/g) || []);

function topicSignals(host, title) {
  const hostTerms = tokens(host);
  const titleTerms = tokens(String(title || '').slice(0, 220));
  const result = {};
  for (const [name, words] of vocabulary) {
    let score = 0;
    for (const term of hostTerms) if (words.has(term)) score += 3;
    for (const term of titleTerms) if (words.has(term) && !hostTerms.has(term)) score++;
    if (score) result[name] = Math.min(score, 5);
  }
  return result;
}

function topicSimilarity(a, b) {
  const names = Object.keys(TOPIC_WORDS);
  let dot = 0, x = 0, y = 0;
  for (const name of names) {
    const aScore = a[name] || 0;
    const bScore = b[name] || 0;
    dot += aScore * bScore;
    x += aScore ** 2;
    y += bScore ** 2;
  }
  return x && y ? dot / Math.sqrt(x * y) : 0;
}

// The strongest topic a site clearly belongs to, or '' when nothing scores 2+.
function topTopic(topics) {
  let best = '', score = 1;
  for (const name of Object.keys(TOPIC_WORDS)) if ((topics?.[name] || 0) > score) { best = name; score = topics[name]; }
  return best;
}

module.exports = { TOPIC_WORDS, topicSignals, topicSimilarity, topTopic };
