# Personal-Website

Welcome to the official website of Rainier Pearson Saputra, a space where I share my work, ideas, and personal journey.

## Usage

Check out this site live at: [Live Site](https://rainier-ps.pages.dev/)!

## CV

- The hero **CV** button opens the public resume at `/resume/`.
- The terminal also opens the public resume at `~/cv`. Run `open cv` or `cat cv`.
- The public resume shows only the latest published CV: `https://rainier-ps.pages.dev/resume/`
- Security response headers (including clickjacking protection) live in `_headers` for Cloudflare Pages.
- The CV editor is hidden at `/cv/`. It is not linked from the site, has `noindex`, and is blocked in `robots.txt`.
- The editor stores drafts in `localStorage` under `rainier-cv-editor-v3`. Drafts stay local until you publish.
- CV content lives in `data/cv-data.js`. The default headshot lives in `data/photo-default.js`.
- Publishing:
  - Owner login protects publishing. Open `/cv/`, click Login, enter the admin password.
  - Database schema is versioned in `migrations/`. Apply it before first use:
    - Preview: `npx wrangler d1 migrations apply rainier-cv-preview --remote`
    - Local: `npx wrangler d1 migrations apply rainier-cv-preview --local`
    - Production: `npx wrangler d1 migrations apply rainier-cv-production --remote` (only after approval)
  - Run tests with `npm test`.
  1. Open `/cv/` in a browser.
  2. Edit the CV. Changes autosave locally.
  3. Click **Publish** and confirm. The current CV is sent to the backend and stored in D1.
  4. The public resume updates to the new version.
- Export (PDF, Word, etc.) remains separate from Publish and is unchanged.
- The old PDF `files/Rainier-Pearson-Saputra-CV.pdf` is kept as a fallback.
- If you rename the editor folder, update the path in `robots.txt` and `docs/architecture.md`.
