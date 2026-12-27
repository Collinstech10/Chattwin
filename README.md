# ChatTwin

ChatTwin turns an exported WhatsApp conversation into a **clearly labelled AI chat simulation**. It analyses a participant's broad communication patterns and lets you chat with a simulation.

## Features
- Import a WhatsApp `.zip` export (the ZIP should contain the `.txt` chat export).
- Parse participants and messages in the browser.
- Build a lightweight communication profile: average message length, frequent words, emoji habits and sample phrases.
- Chat UI with demo fallback replies.
- Optional Gemini-powered replies through a server-side Vercel function.
- Responsive dark interface.

## Run locally
```bash
npm install
npm run dev
```

## Enable Gemini on Vercel
Add `GEMINI_API_KEY` as a server-side environment variable in Vercel, then redeploy. Never put the key in a `VITE_*` variable or commit it to Git.

## Deploy
Import this repository into Vercel. The `api/chat.ts` function is deployed as a serverless endpoint.

## Privacy and responsible use
- Import only conversations you have permission to use.
- The app labels generated replies as an AI simulation; it is not the actual person.
- The first version parses the ZIP locally in the browser. Messages are sent to the configured AI provider only when the user sends a message and Gemini is enabled.
- Do not use the app to deceive, impersonate, harass, or manipulate anyone.
- This MVP does not yet provide account authentication, encrypted cloud sync, or permanent deletion controls. Avoid uploading sensitive conversations until those features are implemented.

## Current limitations
WhatsApp export formats vary by locale and device. This MVP supports common date/time lines such as `12/27/26, 10:45 PM - Name: message`. Grouped media is ignored.
