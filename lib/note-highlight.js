'use strict';

const { noteLanguage } = require('./notebook');

let highlighter;
async function highlightNote(language, text) {
  if (noteLanguage(language) === 'plain' || typeof text !== 'string' || text.length > 24_000) return null;
  highlighter ||= import('lowlight').then(({ all, createLowlight }) => createLowlight(
    Object.fromEntries(Object.keys(require('./note-languages')).filter(name => name !== 'plain').map(name => [name, all[name]]))
  ));
  const engine = await highlighter;
  return engine.highlight(language, text).children;
}

module.exports = { highlightNote };
