# Kutana Backend — Person A (Backend + USSD/SMS)

This is a working scaffold covering everything on your list:
- Data model + ranking engine
- Africa's Talking USSD integration (signup, discovery, RSVP)
- SMS confirmations + organizer broadcast
- Check-in via SMS keyword

It's already been tested end-to-end (signup → ranked matching → RSVP → SMS →
check-in → broadcast, plus a full 7-step USSD session). You should be able to
`npm install && npm start` and go straight to wiring up Africa's Talking.

## 1. Install & run

```bash
cd kutana-backend
npm install
cp .env.example .env      # fill in AT_USERNAME and AT_API_KEY once you have them
npm start
```

Without `.env` filled in, SMS sends run in **mock mode** — they just log to the
console instead of actually sending. This means you can build and test your
entire flow before you even touch the Africa's Talking dashboard.

## 1.5 Supabase setup (real database)

This project now persists to Supabase (Postgres) instead of an in-memory
store — both the web frontend and the USSD/SMS flows go through this same
Express backend, which reads/writes to Supabase. This keeps things simple:
you don't need to deal with Row Level Security policies or expose Supabase
directly to the frontend.

1. Create a project at https://supabase.com if you don't have one.
2. Go to the **SQL Editor** in your Supabase dashboard, paste the contents of
   `schema.sql` (included in this project), and run it. This creates the
   `users`, `events`, and `rsvps` tables and seeds the sample events.
3. Go to **Project Settings > API** and grab:
   - **Project URL** → `SUPABASE_URL`
   - **service_role key** (not the `anon` key) → `SUPABASE_SERVICE_ROLE_KEY`
4. Put both in your `.env` file.

⚠️ **The service_role key bypasses all security rules and has full database
access.** That's fine here because it's only ever used server-side, inside
this backend — never send it to a browser/frontend. If you ever want the
React app to talk to Supabase directly (skipping this backend), you'd use
the `anon` key instead, plus Row Level Security policies — not needed for
how this project is structured.

**Important — I couldn't test this against a live Supabase project.** My
environment's network access is locked to a fixed allowlist that doesn't
include `supabase.co`, so this code is written correctly against Supabase's
documented client API and checked for syntax/logic errors, but you'll be
running the actual first live connection. If something doesn't work,
the most likely causes are: wrong key type (anon vs service_role), schema.sql
not run yet, or a typo in `SUPABASE_URL`. Test with:
```bash
curl http://localhost:3000/api/events
```
This should return your seeded events as JSON if the Supabase connection is
working.

## 2. Project structure

```
kutana-backend/
  server.js          # entrypoint, mounts all routes
  db.js               # Supabase-backed data access (users, events, rsvps)
  schema.sql           # run this in Supabase's SQL editor to create tables + seed events
  ranking.js           # the scoring/matching logic ("AI-powered matching")
  sms.js               # AT SMS wrapper (sendSms, broadcastSms) — mock-safe
  routes/
    api.js             # web app endpoints: signup, events, rsvp, checkin, broadcast
    ussd.js             # USSD callback — this is the whole USSD menu tree
    smsInbound.js       # handles inbound "CHECKIN <code>" and "CANCEL <id>" SMS
  .env.example
```

**Why Supabase instead of in-memory?** Persistent, real Postgres, and both your
web frontend and USSD/SMS flows share the exact same data — a web signup is
immediately visible to a USSD lookup and vice versa. All `db.js` functions are
now `async` (they weren't before), so anywhere they're called, they need
`await` — already handled in the routes included here.

## 3. API endpoints (for Person B's web app to call)

| Method | Path | Body / Query | Purpose |
|---|---|---|---|
| POST | `/api/signup` | `{ phone, name, interests[], age_range, area, looking_for }` | create/update a user profile |
| GET | `/api/events?phone=...` | — | ranked top-3 events for that user (or unranked list if no profile yet) |
| POST | `/api/rsvp` | `{ phone, event_id }` | RSVP + sends SMS confirmation |
| POST | `/api/checkin` | `{ phone, code }` | web fallback for check-in (normally done via SMS at the venue) |
| POST | `/api/broadcast` | `{ event_id, message }` | organizer sends SMS to everyone RSVP'd |

Quick test:
```bash
curl -X POST http://localhost:3000/api/signup -H "Content-Type: application/json" \
  -d '{"phone":"+254700000001","interests":["music","food"],"age_range":"25-30","area":"Kilimani","looking_for":"casual"}'

curl "http://localhost:3000/api/events?phone=%2B254700000001"
```

## 4. Africa's Talking Setup Checklist

⚠️ **Critical — read this before your demo:** Africa's Talking's sandbox
environment **never delivers SMS or USSD to a real phone** — everything goes
to their web-based **Simulator** (https://simulator.africastalking.com)
instead. This is true even when your API call succeeds perfectly. Don't plan
your live demo around a judge's phone buzzing; plan it around the Simulator
browser window.

- Create a sandbox account at africastalking.com if you don't have one.
- Get sandbox API key + username.
- Register a USSD channel (sandbox provides a test shortcode automatically).
- Set your callback URL — use ngrok during dev/demo and paste the ngrok URL
  into the AT dashboard as your USSD callback.
- **Register a test phone number in the Simulator** (simulator.africastalking.com)
  — this is the "phone" your app will actually talk to in sandbox mode.
- Test SMS sending early — verify hours before your demo, not minutes before.
- **Have the Simulator tab open, logged in, and sitting on the right screen**
  (SMS inbox for the SMS parts, USSD dialer for the USSD parts) before you
  start your pitch — switching/logging in live wastes precious demo seconds.

### Suggested live demo flow, given this constraint
1. Web app: sign up → ranked events → RSVP.
2. Switch to the **Simulator tab** → show the confirmation SMS arriving in
   the inbox. Say something like: "This is Africa's Talking's own sandbox
   simulator — in production, this becomes a real SMS to the user's phone."
3. Switch to the Simulator's **USSD dialer** → dial your shortcode → walk
   through the same signup/ranking/RSVP flow via USSD.
4. Organizer broadcast → show it landing in the Simulator inbox.
5. Check-in → text `CHECKIN <code>` from within the Simulator, show the
   auto-reply.

If you want real-phone delivery for the actual demo (not just dev/testing),
that requires a **live/production** Africa's Talking account with a
registered sender ID — a separate, slower approval process not worth
starting under hackathon time pressure unless you started it days ago.

⚠️ **ngrok URLs change every time you restart ngrok on the free tier.** Start
it once in the morning, leave the terminal open all day, and don't touch it
again until after your demo. If it dies, you'll need to update the callback
URL in the AT dashboard again.

## 5. Testing the USSD flow locally (before touching ngrok)

Africa's Talking POSTs `sessionId`, `phoneNumber`, `serviceCode`, and `text`
(the accumulated input, separated by `*`). You can simulate a full session
with curl — each line below is one "screen" in the flow:

```bash
P="phoneNumber=%2B254700000002&sessionId=sess1&serviceCode=*384*1%23"
curl -s -X POST http://localhost:3000/ussd -d "$P&text="            # dial in
curl -s -X POST http://localhost:3000/ussd -d "$P&text=1"           # find events
curl -s -X POST http://localhost:3000/ussd -d "$P&text=1*1"         # interest: music
curl -s -X POST http://localhost:3000/ussd -d "$P&text=1*1*2"       # age: 25-30
curl -s -X POST http://localhost:3000/ussd -d "$P&text=1*1*2*1"     # looking for: casual
curl -s -X POST http://localhost:3000/ussd -d "$P&text=1*1*2*1*1"   # pick event 1
curl -s -X POST http://localhost:3000/ussd -d "$P&text=1*1*2*1*1*1" # confirm RSVP
```

Responses starting with `CON` mean "continue session" (show another menu);
`END` means the session is over. This is the actual protocol AT expects — get
this right and the real USSD dial-in will just work.

## 6. Testing check-in

Once RSVP'd, simulate the attendee texting `CHECKIN <code>` at the venue
(the code is auto-generated per event, printed in the SMS confirmation and
visible in `GET /api/events`):

```bash
curl -X POST http://localhost:3000/sms/incoming -d "from=%2B254700000002&text=CHECKIN%20MEYZ"
```

## 7. Known gaps / things to double check before demo day

- **Phone number format**: AT expects international format (`+2547...`).
  Make sure your web signup form and USSD tests both use this format
  consistently, or matching between channels will silently fail (a user who
  signs up on web with a differently-formatted number won't be "found" via
  USSD).
- **Data now persists in Supabase**, not in memory — server restarts are safe,
  your data survives. (This replaces an earlier note that no longer applies.)
- **`req.app.locals` session state** in `ussd.js` (used to remember which
  events were ranked for a phone number mid-session) is simple and fine for a
  hackathon, but isn't safe for concurrent production traffic — not a concern
  for your demo.
- Wire the **frontend** to `GET /api/events?phone=...` and `POST /api/rsvp` —
  that's the full contract Person B needs.
- Add real events to `db.js` → `seedEvents()` well before the demo — swap the
  placeholder titles for real Nairobi venues/dates so the pitch feels concrete.
