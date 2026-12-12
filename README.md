# Qwik, powered by The Spotlight (v2)

Live multiplayer quiz. Hosts sign in, create a game, share a ticket link, then run the game from the main screen. Players claim a ticket, join with the PIN and their ticket code, and answer on their phones.

## Rounds
Three rounds by default (edit `lib/config.js`). Round 1 is everyone with a ticket who joined. Round 2 is the top 50% of Round 1's player count and Round 3 is the top 20%, so 50 players become 25 and then 10. Scores add up across rounds, ranked by score then lower total time. After Rounds 1 and 2 phones show a round title card with the player's rank and whether they qualified. In the final round players see only their score; the standings are on the host screen. Hosts assign questions to rounds in the editor.

## Set up
1. **Neon:** new database? Run all of `neon/schema.sql`. Already running v2? Run `neon/migrate-v3.sql` instead, which keeps your games and tickets.
2. **Vercel environment variables:** `DATABASE_URL` (your Neon connection string). Optional: `HOST_SIGNUP_CODE`, an invite code people must enter to create a host account. Remove the old `HOST_PASSWORD`, `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` if present.
3. Upload this folder to GitHub (replace the old files, and delete the old `supabase` folder if it is still there), then redeploy.
4. Open `/host`, create your account, then **Create game**.

## How a game runs
- **Before the game:** the host shares the ticket link (`/ticket/PIN`). Tickets are free and unlimited unless the host sets a limit. The host can close or reopen tickets, set or remove a limit, and lock the lobby.
- **Game day:** players open the join link, enter their ticket code, and wait in the lobby. The host starts the quiz. After each question the host moves on manually.
- Players see only their own score, answer time and total time. The leaderboard and podium are on the host screen only.

## Scoring (provisional)
Maximum 1,000 points, awarded in full within 0.15s of the answers opening. Wrong or no answer is 0. **The curve between 0.15s and the deadline is a placeholder** awaiting product-owner approval: change `score()` in `lib/server.js` only. Ties are ranked by lower total answer time.

## Not in this release
Organisations, white-label branding, platform admin, and WebSocket push (phones check for updates about every 1.5 seconds, enough for roughly 100 players; rehearse first).
