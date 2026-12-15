# Security notes

- Never commit real API keys, access passwords, `.env`, or `.env.local`.
- Rotate credentials that have been exposed in chats, screenshots, logs, or repositories.
- Provider keys stored as Vercel environment variables are read only by the server function.
- The optional browser key overrides the server key for one request and is not stored by this application.
- `APP_PASSWORD` is required for every solve request. Use a strong random value and keep the deployment private.
- The custom API URL accepts HTTPS hosts only and blocks obvious local hostnames. It is intended for trusted API providers; do not expose this custom endpoint as a public proxy.
- This project is a personal-use starter, not a security-audited authentication service.
