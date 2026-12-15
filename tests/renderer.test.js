const assert = require('node:assert/strict');
const renderer = require('../public/answer-renderer.js');

const sample = String.raw`### 1. إحداثيات \*\*النقاط\*\*

- \*\*A:\*\* $x_A = 2\text{ m}$

\---

$$
\sum M_O = -100 + 0 + 30 - 263.92
$$

النتيجة: \(M_O=-333.92\,N\cdot m\)`;

const normalized = renderer.normalizeEscapedMarkdown(sample);
assert.match(normalized, /\*\*النقاط\*\*/);
assert.match(normalized, /^---$/m);
assert.match(normalized, /\\sum M_O/);
assert.match(normalized, /\\\(/);

const protectedMath = renderer.protectMath(normalized);
assert.ok(protectedMath.expressions.length >= 3, 'should protect display and inline math');
assert.ok(!protectedMath.protectedText.includes('\\sum M_O'), 'math is hidden from Markdown parser');

// Exercise the safe no-CDN fallback and verify common formatting is rendered.
const fallbackHtml = renderer.renderMarkdown(sample, {});
assert.match(fallbackHtml, /<h3>/);
assert.match(fallbackHtml, /<strong>النقاط<\/strong>/);
assert.match(fallbackHtml, /<hr>/);
assert.match(fallbackHtml, /\\sum M_O/);
assert.match(fallbackHtml, /M_O=-333\.92/);

// Raw HTML from an AI response must be escaped in fallback mode.
const hostile = renderer.renderMarkdown('<img src=x onerror=alert(1)>', {});
assert.ok(!hostile.includes('<img'));
assert.ok(hostile.includes('&lt;img'));

// Verify the Markdown path calls the sanitizer and restores protected LaTeX afterward.
let sanitizerCalled = false;
let markdownInput = '';
const mockedHtml = renderer.renderMarkdown(String.raw`**bold** and \(x=2\)`, {
  marked: { parse(value) { markdownInput = value; return `<p>${value}</p>`; } },
  DOMPurify: { sanitize(value) { sanitizerCalled = true; return value; } }
});
assert.ok(sanitizerCalled);
assert.ok(!markdownInput.includes('\\(x=2\\)'));
assert.ok(mockedHtml.includes('\\(x=2\\)'));

let mathOptions;
const rendered = renderer.renderMath({}, (_element, options) => { mathOptions = options; });
assert.equal(rendered, true);
assert.ok(mathOptions.delimiters.some((item) => item.left === '\\[' && item.display));

console.log('Answer renderer tests passed.');
