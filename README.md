# LazyStudy

**Study smarter, even at the last minute.** LazyStudy turns your own material (notes, PDFs, Word files, photos of the textbook) into essential notes, a timed study plan, a mock test and flashcards with spaced repetition. Free, open source, account optional.

Live: https://jxvk-comet.github.io/LazyStudy/

## What it does

- **Notes**: the key points of your material, with the terms to memorize highlighted, plus a "must know" list.
- **Plan**: 25-minute focus blocks with breaks, recall and a mock test, sized to the time you have. Each block has a built-in timer.
- **Quiz**: multiple choice, true/false and open questions, matched to the test format you describe. Score, mistakes review and "retry mistakes".
- **Flashcards**: index-card style, with spaced repetition (cards come back after 1, 3, 7, 14 and 30 days). The Review tab collects due cards from every set.
- **Library**: every set is saved on the device, grouped by subject, with test dates and countdowns.
- **Sharing**: export a set as a `.lazystudy.json` file and send it to a classmate, who imports it from the Library.
- Italian and English interface, light and dark theme, installable as an app (PWA), works offline once loaded.

## Bradi

Bradi is LazyStudy's sloth: dry humour, lazy on the surface, sharp underneath. He shows up across the app and lives in the **Bradi** tab of every set, where you can ask him about your material or let him quiz you. Without AI he searches your notes; with AI he answers properly.

## How material is read

Everything is read in the browser: PDF (via pdf.js), DOCX (via mammoth), TXT and Markdown. Nothing is uploaded unless you pick an online AI.

## AI options (Settings → "Who's Bradi's brain?")

1. **On this phone**: a small open model (Qwen3 via [WebLLM](https://github.com/mlc-ai/web-llm)) runs fully on the device with WebGPU. Free, private, works offline after a one-time download (0.5–2.3 GB). Chrome on Android works.
2. **Google Gemini**: your own free key from Google AI Studio. Best quality, also reads photos and scanned PDFs.
3. **Pollinations**: your own key from [enter.pollinations.ai](https://enter.pollinations.ai) (open-source project with free credits).
4. **No AI**: a heuristic generator extracts headings, definitions, dates and keywords.
5. **Server key**: run the Node server with `GEMINI_API_KEY` and every visitor gets AI automatically.

Keys you paste stay on your device and are sent only to that provider.

## Accounts and sync (Supabase)

Signing in is optional. With an account, sets and progress sync across devices through Supabase (table `study_sets`, protected by row-level security: each user only sees their own rows). Sign-in methods: email + password, email magic link, Google, Discord.

One-time setup in the Supabase dashboard (project `LazyStudy`):

- Authentication → URL Configuration: set **Site URL** to `https://jxvk-comet.github.io/LazyStudy/` and add it to **Redirect URLs**.
- Authentication → Sign In / Providers: enable **Google** and **Discord** with their OAuth client ID and secret (callback URL shown on that page).

## Run locally

Requirements: Node.js 22+.

```bash
git clone https://github.com/jxvk-comet/LazyStudy.git
cd LazyStudy
npm install
cp .env.example .env   # optional: add GEMINI_API_KEY
npm run dev
```

Open http://localhost:5173.

## Deploy

- **GitHub Pages** (static, no server): pushing to `main` runs `.github/workflows/pages.yml`. Visitors can use local mode or their own Gemini key.
- **Render / any Node host**: `npm install && npm run build && npm start`. The included `render.yaml` sets this up. Add `GEMINI_API_KEY` as a secret to enable AI for everyone. The server listens on `PORT` (default 8787).

The build uses a relative base path, so the same `dist/` works at `/` and at `/LazyStudy/`.

## Project structure

```
src/main.jsx          app shell, navigation, routes
src/screens/          Today, Library, Create, SetView, Players (quiz + flashcards), Settings
src/lib/extract.js    PDF / DOCX / image reading in the browser
src/lib/local.js      offline generator (no AI)
src/lib/prompt.js     Gemini prompt, call and result normalization (shared with the server)
src/lib/ai.js         AI providers (server, Gemini, Pollinations, on-device WebLLM) and Bradi's chat
src/lib/cloud.js      Supabase auth and sync
src/Bradi.jsx         the mascot
src/lib/store.js      local storage, spaced repetition, import/export
server/index.js       optional Express server: /api/health, /api/generate, /api/chat
```

## Limitations

- Data lives in the browser's storage: clearing site data deletes it. Use Settings → Export everything for a backup.
- The app can't know the real test questions. It prioritizes the format and hints you provide.

## License

MIT, see [LICENSE](LICENSE).
