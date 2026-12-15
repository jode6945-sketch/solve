# AI Mechanics Solver — Personal Vercel Edition (v4.1)

Arabic RTL web app for solving Engineering Mechanics / Statics questions from an uploaded image.

## Answer formatting (v4.1)

- AI answers are rendered with full Markdown support: headings, bold/italic text, lists, horizontal rules, tables, quotations, links, and code blocks.
- LaTeX is rendered with KaTeX, including `\(...\)`, `\[...\]`, `$$...$$`, and common equation environments.
- The renderer repairs common model formatting mistakes such as `\*\*bold\*\*` and a line containing `\---`.
- Markdown output is sanitized with DOMPurify before it is inserted into the page. Math delimiters are protected during Markdown parsing so Markdown does not remove LaTeX backslashes.
- Pinned browser libraries are loaded from jsDelivr. The app needs an internet connection to load those rendering libraries and to call Gemini/OpenRouter. If a CDN library fails to load, a safe basic Markdown fallback remains available; LaTeX may then appear as source notation.

## Included providers

- **Google Gemini** — uses `GEMINI_API_KEY` from Vercel when the optional key field is empty.
- **OpenRouter** — uses `OPENROUTER_API_KEY` from Vercel when the optional key field is empty.
- **Custom OpenAI-compatible Vision API** — accepts an HTTPS API base URL, model ID, and an optional key entered for that request. For example, providers that implement the OpenAI Chat Completions image-input format may work.

The API-key field in the browser is an override, not a storage location. When it is filled, it takes priority for that request only. It is not saved to localStorage, cookies, or a database. The app does not contain any hard-coded API keys.

## Security before deployment

1. **Rotate any API key that was previously pasted into a chat, issue, repository, or public page.** Do not reuse exposed keys.
2. Create a long, random `APP_PASSWORD`. The API refuses requests unless the matching Vercel environment variable is configured and the same password is supplied in the browser.
3. Add secrets only in Vercel → Project → Settings → Environment Variables. Never commit `.env` or real keys to GitHub.
4. Keep the GitHub repository private as an additional precaution. The app password is a basic shared-password gate, not a full user account system or brute-force-resistant identity provider. This is intended for personal use; do not publish it as a public service without adding proper authentication and rate limiting.

## Deploy from GitHub to Vercel

### 1. Add the project to GitHub

Create a new repository, then upload **the contents of this folder** (the `api` and `public` folders plus the root files) to the repository root. Do not upload real API keys or a `.env` file.

Or use the terminal from inside this project folder:

```bash
git init
git add .
git commit -m "Initial AI Mechanics Solver deployment"
git branch -M main
git remote add origin https://github.com/YOUR-USERNAME/YOUR-REPOSITORY.git
git push -u origin main
```

Replace the GitHub URL with your own repository URL.

### 2. Import into Vercel

1. Open <https://vercel.com/new> and sign in with GitHub.
2. Select the repository you just created.
3. Set **Framework Preset** to `Other`.
4. Leave Build Command and Output Directory empty / at their defaults.
5. Set Node.js version to 20.x or newer if Vercel asks.

### 3. Add Environment Variables before or after the first deployment

In Vercel → Project → Settings → Environment Variables, add these values:

| Name | Value |
|---|---|
| `APP_PASSWORD` | A long random password that only you know |
| `GEMINI_API_KEY` | Your newly created Gemini API key |
| `OPENROUTER_API_KEY` | Your newly created OpenRouter API key |

You may configure only one provider key if you do not use the other. Add variables for Production (and Preview/Development only if needed). Then open Deployments and redeploy so the function receives the new values.

### 4. Open the deployed website

- Enter the `APP_PASSWORD` you configured.
- Choose Gemini or OpenRouter.
- Leave **مفتاح API بديل** blank to use the corresponding key from Vercel.
- Or type a different API key in the optional field; it overrides the Vercel key for that request only.
- For another OpenAI-compatible vision provider, select the custom provider, enter its HTTPS API base URL, model ID, and API key.
- Upload a statics question image and press **حل المسألة الآن**.

## Check the project locally

Run the syntax and answer-renderer tests:

```bash
npm run check
```

## Local development

Install the Vercel CLI, then run:

```bash
npm install --global vercel
vercel login
vercel dev
```

For local secrets, create `.env.local` (ignored by Git) and add `APP_PASSWORD`, `GEMINI_API_KEY`, and/or `OPENROUTER_API_KEY`. Do not commit that file.

## Important limitations

- This app sends the selected image to the provider you choose. It is not offline.
- The model must support image input / vision. OpenRouter models and custom-provider models do not all support images.
- Model names, access, free quotas, and provider pricing can change. The model field is editable; check the provider's current model catalogue and account limits.
- Image compression runs in the browser and converts the image to JPEG, targeting a maximum of 2.8 MB.
- The server does not intentionally save API keys or images. Provider-side processing and retention are governed by the selected provider's terms.
- AI may misread arrows, dimensions, handwritten labels, supports, or force directions. Verify engineering calculations before relying on them.
- The app password is a simple access gate. Vercel serverless deployments do not share reliable in-memory rate-limit state by default; stronger public deployment requires proper authentication and a shared rate limiter.
