# JobHunter

JobHunter is a job-search agent for the [Grok Build Hackathon Vienna](https://www.cursoraustria.com/). It searches public job boards, ranks the listings against a profile you type in, and drafts an application from that profile only.

It competes for the overall prize: an agent that finishes a useful job. It is not a Mazed voice agent, an onchain agent, or a shared coding workspace.

## What it does

1. You pick nearby or remote, a place and radius, and what you are looking for.
2. It collects public listings through Apify (Indeed, LinkedIn, karriere.at, willhaben, AMS, and a remote-jobs actor).
3. It keeps listings inside the radius, scores them against your profile, and shows them on a map.
4. Hidden jobs adds sample employers around Vienna that have no posted listing. Those places are samples, not a live maps crawl.
5. If you have no CV, you write what you know and it composes a CV from those sentences only. Nothing is invented.
6. Approve saves a draft adapted to that job. Send copies the letter and opens your mail app when the listing has an email, or the job page when it does not. The job board's own submit button is still on that site.

## Run it

```bash
npm install
cp .env.example .env.local
npm run dev
```

Open http://localhost:3000. The form starts on Vienna.

`.env.local` is not committed. Copy the names from `.env.example`:

- `APIFY_TOKEN` runs the live job search. Without it, sample listings are shown.
- `XAI_API_KEY` is optional. Without it, scoring and letters use the built-in heuristic.
- `DEMO_MODE=true` skips live scraping and uses the saved Vienna samples.

## Demo

Search nearby in Vienna with the default profile. Open a listing, approve it, and send. Send files the application on this device and hands you the letter. It does not submit inside Indeed, LinkedIn, or AMS. On an AMS page, the employer's own apply link is the "Hier Bewerben" button.
