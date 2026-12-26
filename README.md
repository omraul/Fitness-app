# Next Stop

**[Your full name]** · Roll No. **[roll number]** · MAI-594 Introduction to Vibe Coding · AY 2026–27

> **For people in a new job with a long commute who keep restarting health plans: say how the day is going, and the plan reroutes to fit it.**

- **Live app:** https://fitness-app-omraul.vercel.app
- **Report:** [REPORT.md](REPORT.md)

## What it does

A day is a line with at most four stops. When the day goes wrong, send one messy message, voice note or photo ("late ho gaya, abhi train mein hoon"). The AI shrinks, moves or drops stops. Nothing missed is carried over. If it sees a pattern, it asks before remembering it.

**Current status:** the live app runs in demo mode, with fixed rules instead of AI, because the Gemini key is not set on the host. Voice and photos are off until it is.

To see it quickly, open the app and choose **Try the sample evening**.

## Deploy (about 5 minutes)

1. Create an API key in [Google AI Studio](https://aistudio.google.com).
2. In [Vercel](https://vercel.com), sign in with GitHub, choose **Add New → Project** and import this repository. Leave the build settings as they are.
3. Under **Environment Variables**, add `GEMINI_API_KEY` with your key. Optional: `GEMINI_MODEL` (default `gemini-flash-latest`).
4. Deploy, then open the link in a private window. If you see "Demo mode", the key is missing: add it and redeploy.

**On Netlify instead:** choose **Add new project → Import an existing project → GitHub**, pick this repository, add `GEMINI_API_KEY` under environment variables and deploy. `netlify.toml` holds the settings.

If you turn on billing for the key, set a low spending limit.

## Run it locally

Needs Node 20.12 or later. There is nothing to install.

```
cp .env.example .env     # add your key; without one the app runs in demo mode
npm run dev              # http://localhost:3000
npm test                 # planning rules, safety checks, endpoint
npm run test:ai -- https://your-app.vercel.app   # table of live AI results
```

## How the code fits together

| File | Job |
|---|---|
| `lib/core.js` | The limits on the AI, red-flag checks, and demo-mode rules. Used by browser and server. |
| `api/plan.js` | Calls Gemini. The only place the key is used. |
| `netlify/functions/plan.mjs` | Lets the same endpoint run on Netlify. |
| `app.js`, `index.html`, `style.css` | The interface. |
| `sample.js` | A made-up person's three weeks. |

## Safety and privacy

Not medical advice. Obvious red flags are caught by fixed rules before any AI call. Plans are stored only in the browser, but messages, photos and voice notes go to Google's Gemini API, so use made-up details.

## Credits

- [Overpass](https://github.com/RedHatOfficial/Overpass) typeface, SIL Open Font License 1.1 (`fonts/LICENSE-overpass.txt`)
- Google Gemini API
- Built with Claude Code
