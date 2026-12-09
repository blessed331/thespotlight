# The Spotlight Trivia

Live, Kahoot-style trivia. The host shows a PIN and questions on the main screen; players join on their phones, tap A/B/C/D, and score up to 1,000 points per question for speed and accuracy. Players see only their own score. The leaderboard and podium are on the host screen.

**Scoring** (edit in `lib/server.js`): correct within 0.15s of the answers opening = 1,000. Then a straight line down to 100 points at the end of the timer. Wrong or no answer = 0. The timer defaults to 15 seconds and the host can change it. There is a 3 second "get ready" countdown before each question so every phone has it before the clock starts.

## Set up (no command line needed)

1. **Supabase** (free): create a project at supabase.com. Open *SQL Editor*, paste the whole of `supabase/schema.sql`, and run it.
2. In Supabase go to *Project Settings > API* and copy the **Project URL** and the **service_role** key (keep that one secret).
3. **GitHub**: upload everything in this folder to your repository (replace the old files).
4. **Vercel**: import the repository. Before deploying, add these Environment Variables:
   - `SUPABASE_URL` = the Project URL
   - `SUPABASE_SERVICE_ROLE_KEY` = the service_role key
   - `HOST_PASSWORD` = optional. If set, hosts must enter it to open a game.
5. Deploy. Open `/host` to run a game, and the home page is where players join.

## Question files

Upload a CSV or JSON from the host setup page (templates are linked there), or edit questions in the browser.

- CSV columns: `question, option_a, option_b, option_c, option_d, correct, note`
- `correct` can be a letter (`B`), a number 1 to 4, or the exact answer text. Leave C and D empty for a two-answer question.
- JSON: a list of `{ "question", "options": [...], "correct", "note" }`.

## Notes

- Hosts must keep the host tab open; it moves the game along. Refreshing it is fine on the same device.
- Phones check for updates about once a second. Games older than 3 days are deleted automatically.
