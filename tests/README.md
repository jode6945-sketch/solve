# Tests

Run the syntax and answer-renderer tests from the project root:

```bash
npm run check
```

The automated checks cover:

- JavaScript syntax in the API and browser renderer.
- Repair of escaped Markdown emphasis and horizontal rules.
- Preservation of LaTeX while Markdown is parsed.
- Safe fallback rendering and HTML escaping.
- Sanitizer invocation and KaTeX auto-render configuration.

A real Vercel deployment with valid provider credentials is still required for an end-to-end image-solve test. That deployment test is not claimed as completed here.
