# LazyStudy

**Study smarter, even at the last minute.** LazyStudy turns your own material (notes, PDFs, Word files, photos of the textbook) into essential notes, a timed study plan, a mock test and flashcards with spaced repetition. Free, open source, no account.

Live: https://jxvk-comet.github.io/LazyStudy/

## What it does

- **Notes**: the key points of your material, with the terms to memorize highlighted, plus a "must know" list.
- **Plan**: 25-minute focus blocks with breaks, recall and a mock test, sized to the time you have. Each block has a built-in timer.
- **Quiz**: multiple choice, true/false and open questions, matched to the test format you describe. Score, mistakes review and "retry mistakes".
- **Flashcards**: index-card style, with spaced repetition (cards come back after 1, 3, 7, 14 and 30 days). The Review tab collects due cards from every set.
- **Library**: every set is saved on the device, grouped by subject, with test dates and countdowns.
- **Sharing**: export a set as a `.lazystudy.json` file and send it to a classmate, who imports it from the Library.
- Italian and English interface, light and dark theme, installable as an app (PWA), works offline once loaded.

## How material is read

Everything is read in the browser: PDF (via pdf.js), DOCX (via mammoth), TXT and Markdown. Nothing is uploaded unless AI is on.

## AI modes

1. **Without AI**: LazyStudy extracts headings, key sentences, definitions, dates and keywords to build notes, cloze flashcards and quiz questions. Useful, but less precise than a model. Photos and scanned PDFs need AI.
2. **Your own Gemini key**: in Settings, paste a Google Gemini API key (free from Google AI Studio). It's stored only on the device and sent directly to Google.
3. **Server key**: when you run the Node server with `GEMINI_API_KEY`, every visitor gets AI automatically. The key stays on the server; requests are rate limited per IP.

With AI on, the text and images of your material are sent to Google's Gemini API. Don't upload sensitive personal data.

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
src/lib/store.js      local storage, spaced repetition, import/export
server/index.js       optional Express server: /api/health, /api/generate
```

## Limitations

- Data lives in the browser's storage: clearing site data deletes it. Use Settings → Export everything for a backup.
- No accounts or cloud sync yet.
- The app can't know the real test questions. It prioritizes the format and hints you provide.

## License

MIT, see [LICENSE](LICENSE).
