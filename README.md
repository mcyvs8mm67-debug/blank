# SmartStudy AI

A responsive AI homework tutor with subject selection, text questions, photo-based homework help, step-by-step explanations, and follow-up questions.

## Stack
- Static frontend: `index.html`
- Vercel serverless API: `api/chat.js`
- Gemini API called only from the server (the browser never receives the API key)

## Deploy on Vercel
1. Import this GitHub repository into your Vercel account.
2. In Vercel, open **Project → Settings → Environment Variables**.
3. Add `GEMINI_API_KEY` with a newly generated Gemini API key. Do not put the key in `index.html`, GitHub, or a chat message.
4. Optionally add `GEMINI_MODEL` with value `gemini-2.5-flash`. The API uses that model by default.
5. Redeploy the project after adding the environment variable.

The frontend calls the same-origin `/api/chat` endpoint. The endpoint accepts text and supported image uploads (JPEG, PNG, WEBP), applies basic request limits, and forwards them to Gemini using the server-side environment variable.

## Local preview
You need a serverless-function-compatible environment to test the API route. Deploy to Vercel for the simplest setup; opening `index.html` directly as a local file will not provide the `/api/chat` endpoint.

## Security
If an API key has ever been pasted into a chat, committed to a repository, or placed in browser code, revoke it and create a new key. Never commit secrets.
