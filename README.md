# LazyStudy

**Study smarter, even at the last minute.** LazyStudy is an open-source, mobile-first AI study coach. Upload study material, describe the exam format and any hints from classmates or teachers, then generate notes, a timed study plan, practice questions and flashcards.

## Features

- Upload PDF, DOCX, TXT and Markdown files, or paste text.
- Tell LazyStudy how the test is structured (open questions, multiple choice, oral exam, exercises, dates/timelines, etc.).
- Add classmate/teacher hints and priority topics. The AI uses these to tailor the plan and mock test, while treating unverified hints as unverified.
- Set available time and current knowledge level.
- Generate study notes, key facts, a time-boxed plan, practice questions and flashcards.
- Italian and English UI; notes can be generated in several languages.
- Dark, responsive interface.
- No account or database required.

## AI modes

### Local mode (default, no API key)
The app works without an API key. It extracts document text and creates a basic local outline, study schedule and recall prompts. This is a fallback, **not equivalent to an AI model**.

### Gemini mode (optional)
For genuinely intelligent summaries and exam-specific questions, set `GEMINI_API_KEY` in `.env`. Google AI Studio may offer free-tier quota depending on region, model and current limits. Usage limits and pricing can change. The API key stays on the server and is never sent to the browser.

## Requirements

- Node.js 20+
- npm

## Run locally

```bash
git clone https://github.com/YOUR_USERNAME/lazystudy.git
cd lazystudy
npm install
cp .env.example .env
```

Add your Gemini API key to `.env` if you want AI mode. Then:

```bash
npm run dev
```

Open http://localhost:5173.

## Production

```bash
npm run build
npm start
```

The Express server serves the production build on port 8787 by default. Configure `PORT` if needed.

## Supported uploads

- PDF (text-based; scanned/image-only PDFs need OCR and are not yet supported)
- DOCX
- TXT
- MD

Maximum 15 MB per file, up to 12 files per request. PPTX is not supported in this initial MVP.

## Deploy

Deploy as a Node.js web service (for example Render, Railway or a VPS) with build command `npm install && npm run build` and start command `npm start`. Set `GEMINI_API_KEY` as a server-side environment variable in the hosting dashboard. Do not commit `.env`.

## Privacy

Uploaded files are held in memory during the request and are not intentionally written to disk or stored in a database. When Gemini mode is enabled, extracted text is sent to Google's Gemini API for generation. Do not upload sensitive personal information unless you understand the provider's data terms. Add a privacy policy before making a public service for other users.

## Known limitations

- The no-key local mode is intentionally basic.
- Scanned PDFs and image OCR are not supported yet.
- The current quiz answer reveal is a reference answer, not an automatic grading engine.
- The app does not know what will actually appear on a test. It can prioritize the exam format and hints you provide, but cannot guarantee questions or grades.
- No authentication, saved sessions, persistent history, or rate limiting in this MVP.

## Roadmap

- OCR for scanned PDFs and photos.
- PPTX import.
- Interactive answer grading and adaptive difficulty.
- Voice-based oral exam practice.
- PWA install/offline shell.
- User accounts and saved study history (opt-in).
- More languages and accessibility improvements.

## License

MIT — see `LICENSE`.
