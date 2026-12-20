# LazyStudy

**Study smarter, even at the last minute.** LazyStudy is an open-source, mobile-first study coach. Upload study material, describe the exam format and any hints from classmates or teachers, then build notes, a timed study plan, practice questions and flashcards.

## Features

- Upload PDF, DOCX, TXT and Markdown files, or paste text.
- Describe the exam structure (open questions, multiple choice, oral exam, exercises, dates/timelines, etc.).
- Add classmate/teacher hints and priority topics. Hints are treated as unverified, not as confirmed facts.
- Set available time and current knowledge level.
- Generate study notes, key facts, a time-boxed plan, practice questions and flashcards.
- Italian and English interface; AI output supports Italian, English, Spanish, French, German and Portuguese.
- Responsive dark interface and installable PWA (Add to Home Screen).
- No account or database required.

## AI modes

### Local mode (no API key)
The app works without an AI key. It extracts document text and creates a basic outline, schedule and recall prompts. This fallback is useful for organizing material, but it is **not equivalent to an AI model**.

### Gemini mode (optional)
For genuinely intelligent summaries and exam-specific questions, set `GEMINI_API_KEY` on the server. Create a key in Google AI Studio. The default model is configurable through `GEMINI_MODEL`. Free-tier availability, quotas and model access depend on Google's current terms and may change. The key stays server-side and is never sent to the browser.

## Run locally

Requirements: Node.js 20+ and npm.

```bash
git clone https://github.com/jxvk-comet/LazyStudy.git
cd LazyStudy
npm install
cp .env.example .env
```

Add your Gemini API key to `.env` if you want AI mode, then run:

```bash
npm run dev
```

Open http://localhost:5173. Vite forwards API requests to the local Express server.

## Production

```bash
npm install
npm run build
npm start
```

The Express server serves the production build on port 8787 by default. Configure `PORT` if needed.

## Deploy on Render

The repository includes `render.yaml`. In Render, create a new Blueprint from this GitHub repository and follow the prompts. Add `GEMINI_API_KEY` as a secret environment variable in the service settings if you want AI mode. The service can also run without it in local fallback mode.

The free web-service tier may sleep after inactivity, so the first request after a pause can take longer. Check Render's current plan limits before publishing to a wider audience.

## Supported uploads

- PDF (text-based; scanned/image-only PDFs need OCR and are not yet supported)
- DOCX
- TXT
- MD

Maximum 15 MB per file, up to 12 files per request. PPTX is not supported in this version.

## Privacy and limitations

- Uploaded files are processed in server memory and are not intentionally saved to disk or stored in a database.
- When Gemini mode is enabled, extracted text is sent to Google's Gemini API for generation. Do not upload sensitive personal information.
- No authentication, saved sessions, persistent history or rate limiting in this initial release. Do not expose a public deployment to heavy traffic without adding abuse protection.
- The app does not know what will actually appear on a test. It can prioritize the format and hints you provide, but cannot guarantee questions or grades.
- Scanned PDFs and image OCR are not supported yet.
- In local mode, quiz prompts and notes are basic text-based extraction, not AI analysis.

## Roadmap

- OCR for scanned PDFs and photos.
- PPTX import.
- Interactive answer grading and adaptive difficulty.
- Voice-based oral exam practice.
- User accounts and opt-in saved study history.
- Rate limiting and abuse protection for public deployments.

## License

MIT — see [LICENSE](LICENSE).
