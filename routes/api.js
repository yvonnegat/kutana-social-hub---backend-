const express = require("express");
const router = express.Router();
const db = require("../db");
const { rankEvents } = require("../ranking");
const { sendSms, broadcastSms } = require("../sms");

// POST /api/signup  { phone, name, interests: [], age_range, area, looking_for }
router.post("/signup", async (req, res) => {
  const { phone, name, interests, age_range, area, looking_for } = req.body;
  if (!phone) return res.status(400).json({ error: "phone is required" });

  try {
    const user = await db.upsertUser({
      phone,
      name,
      interests,
      age_range,
      area,
      looking_for,
      channel: "web",
    });
    res.json({ user });
  } catch (err) {
    console.error("[api.js] signup error:", err.message);
    res.status(500).json({ error: err.message });
  }
});

// GET /api/events?phone=+2547...  -> ranked events for that user
router.get("/events", async (req, res) => {
  const { phone } = req.query;

  try {
    const user = phone ? await db.getUser(phone) : null;
    const allEvents = await db.getEvents();

    if (!user) {
      // No profile yet — just return events unranked
      return res.json({ events: allEvents });
    }

    const ranked = rankEvents(user, allEvents, 3);
    res.json({ events: ranked });
  } catch (err) {
    console.error("[api.js] events error:", err.message);
    res.status(500).json({ error: err.message });
  }
});

// POST /api/rsvp  { phone, event_id }
router.post("/rsvp", async (req, res) => {
  const { phone, event_id } = req.body;

  try {
    const event = await db.getEventById(event_id);
    if (!event) return res.status(404).json({ error: "event not found" });

    const rsvp = await db.createRsvp({ phone, event_id });

    // Fire-and-forget: don't block the RSVP response on the SMS send.
    // If AT is unreachable (or slow), the user still gets an instant RSVP confirmation.
    sendSms(
      phone,
      `Kutana: You're confirmed for "${event.title}" (${event.datetime}, ${event.area}). ` +
        `Check-in code at the venue: ${event.checkin_code}. See you there!`
    ).catch((e) => console.error("SMS send failed:", e.message));

    res.json({ rsvp, event });
  } catch (err) {
    console.error("[api.js] rsvp error:", err.message);
    res.status(500).json({ error: err.message });
  }
});

// POST /api/checkin  { phone, code }  (web fallback — normally done via SMS/USSD at the venue)
router.post("/checkin", async (req, res) => {
  const { phone, code } = req.body;

  try {
    const result = await db.checkIn({ phone, code });
    res.json(result);
  } catch (err) {
    console.error("[api.js] checkin error:", err.message);
    res.status(500).json({ error: err.message });
  }
});

// POST /api/broadcast  { event_id, message }  -- organizer tool
router.post("/broadcast", async (req, res) => {
  const { event_id, message } = req.body;

  try {
    const rsvps = await db.getRsvpsForEvent(event_id);
    const phones = rsvps.map((r) => r.phone);

    if (phones.length === 0) return res.json({ sent: 0 });

    await broadcastSms(phones, message);
    res.json({ sent: phones.length });
  } catch (err) {
    console.error("[api.js] broadcast error:", err.message);
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
