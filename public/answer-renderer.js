/* Safely renders AI-generated Markdown and LaTeX in the answer panel. */
(function attachAnswerRenderer(root) {
  'use strict';

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, (char) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    })[char]);
  }

  function normalizeEscapedMarkdown(source) {
    return String(source ?? '')
      // Some models incorrectly escape Markdown emphasis/code markers.
      // Do not touch LaTeX commands such as \\sum, \\cos, \\theta, \\[ or \\(.
      .replace(/\\(\*{1,3}|_{1,2}|~~|`)/g, '$1')
      // Repair horizontal rules emitted as "\\---" on a line by themselves.
      .replace(/^(\s*)\\(-{3,})\s*$/gm, '$1$2')
      // Repair escaped Markdown headings, without modifying a LaTeX command.
      .replace(/^(\s*)\\(#{1,6})(?=\s)/gm, '$1$2');
  }

  function protectMath(source) {
    const expressions = [];
    // Protect display math, common LaTeX environments, and inline math before
    // Markdown parsing so Markdown does not consume backslashes or underscores.
    const mathPattern = /\\begin\{(equation\*?|align\*?|alignat\*?|gather\*?|CD)\}[\s\S]*?\\end\{\1\}|\$\$[\s\S]*?\$\$|\\\[[\s\S]*?\\\]|\\\([\s\S]*?\\\)|(?<!\\)\$(?!\s)(?:\\.|[^$\\])+\$/g;
    const protectedText = source.replace(mathPattern, (match) => {
      const token = `MATHPLACEHOLDER${expressions.length}TOKEN`;
      expressions.push({ token, value: match });
      return token;
    });
    return { protectedText, expressions };
  }

  function renderFallback(source) {
    // Safe fallback if a CDN is unavailable. It preserves content and handles
    // common Markdown formatting; LaTeX remains readable as plain text.
    const safe = escapeHtml(source);
    const lines = safe.split(/\r?\n/);
    const output = [];
    let listType = null;
    let inCode = false;
    let codeLines = [];

    function closeList() {
      if (listType) {
        output.push(listType === 'ol' ? '</ol>' : '</ul>');
        listType = null;
      }
    }

    function inline(text) {
      let value = text.replace(/`([^`]+)`/g, '<code>$1</code>');
      value = value.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
      value = value.replace(/\*(?!\s)(.+?)(?<!\s)\*/g, '<em>$1</em>');
      return value;
    }

    for (const line of lines) {
      if (/^\s*```/.test(line)) {
        closeList();
        if (inCode) {
          output.push(`<pre><code>${codeLines.join('\n')}</code></pre>`);
          codeLines = [];
        }
        inCode = !inCode;
        continue;
      }
      if (inCode) {
        codeLines.push(line);
        continue;
      }
      if (/^\s*---+\s*$/.test(line)) {
        closeList(); output.push('<hr>'); continue;
      }
      const heading = line.match(/^(#{1,6})\s+(.+)$/);
      const unordered = line.match(/^\s*[-*+]\s+(.+)$/);
      const ordered = line.match(/^\s*\d+[.)]\s+(.+)$/);
      if (heading) {
        closeList();
        const level = Math.min(heading[1].length, 6);
        output.push(`<h${level}>${inline(heading[2])}</h${level}>`);
      } else if (unordered || ordered) {
        const nextType = unordered ? 'ul' : 'ol';
        if (listType !== nextType) { closeList(); output.push(`<${nextType}>`); listType = nextType; }
        output.push(`<li>${inline((unordered || ordered)[1])}</li>`);
      } else if (line.trim()) {
        closeList(); output.push(`<p>${inline(line)}</p>`);
      } else {
        closeList();
      }
    }
    if (inCode) output.push(`<pre><code>${codeLines.join('\n')}</code></pre>`);
    closeList();
    return output.join('\n');
  }

  function renderMarkdown(markdown, libraries) {
    const libs = libraries || root;
    const normalized = normalizeEscapedMarkdown(markdown);
    const { protectedText, expressions } = protectMath(normalized);
    let html;

    if (libs && libs.marked && typeof libs.marked.parse === 'function'
        && libs.DOMPurify && typeof libs.DOMPurify.sanitize === 'function') {
      const parsed = libs.marked.parse(protectedText, { gfm: true, breaks: true });
      // Marked intentionally does not sanitize HTML. Always sanitize before inserting it.
      html = libs.DOMPurify.sanitize(parsed, { USE_PROFILES: { html: true } });
    } else {
      html = renderFallback(protectedText);
    }

    // Restore protected math as escaped HTML text. This preserves the literal
    // LaTeX while preventing a model response from injecting markup.
    for (const expression of expressions) {
      html = html.split(expression.token).join(escapeHtml(expression.value));
    }
    return html;
  }

  function renderMath(element, renderer) {
    const autoRender = renderer || (root && root.renderMathInElement);
    if (!element || typeof autoRender !== 'function') return false;
    try {
      autoRender(element, {
        delimiters: [
          { left: '$$', right: '$$', display: true },
          { left: '\\[', right: '\\]', display: true },
          { left: '\\(', right: '\\)', display: false },
          { left: '$', right: '$', display: false }
        ],
        throwOnError: false,
        ignoredTags: ['script', 'noscript', 'style', 'textarea', 'pre', 'code', 'option']
      });
      return true;
    } catch (error) {
      if (root && root.console && typeof root.console.warn === 'function') {
        root.console.warn('Math rendering failed; showing source notation instead.', error);
      }
      return false;
    }
  }

  const api = { normalizeEscapedMarkdown, protectMath, renderMarkdown, renderMath };
  if (root) root.AnswerRenderer = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
