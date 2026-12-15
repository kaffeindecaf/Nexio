'use strict';

const NOTE_LANGUAGES = Object.freeze({
  plain: 'Plain text',
  python: 'Python',
  javascript: 'JavaScript',
  typescript: 'TypeScript',
  json: 'JSON',
  xml: 'HTML / XML',
  css: 'CSS',
  bash: 'Shell',
  c: 'C',
  cpp: 'C++',
  java: 'Java',
  rust: 'Rust',
  sql: 'SQL',
  markdown: 'Markdown',
  yaml: 'YAML'
});

if (typeof module !== 'undefined') module.exports = NOTE_LANGUAGES;
