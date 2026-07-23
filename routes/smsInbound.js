const express = require("express");
const router = express.Router();
const db = require("../db");
const { sendSms } = require("../sms");

// Africa's Talking posts incoming SMS here (configure in the AT dashboard
// under SMS > Callback URLs > Incoming Messages). Fields include: from, to, text.
router.post("/", async (req, res) => {
  const { from, text = "" } = req.body;
  const trimmed = text.trim();
  const upper = trimmed.toUpperCase();

  try {
    if (upper.startsWith("CHECKIN")) {
      const code = trimmed.split(/\s+/)[1] || "";
      const result = await db.checkIn({ phone: from, code });
      if (result.ok) {
        await sendSms(from, `Checked in to "${result.event.title}"! Have a great time.`);
      } else if (result.reason === "invalid_code") {
        await sendSms(from, "That check-in code isn't valid. Double-check and try again.");
      } else {
        await sendSms(from, "We couldn't find an RSVP for you for this event.");
      }
    } else if (upper.startsWith("CANCEL")) {
      const eventId = trimmed.split(/\s+/)[1];
      await db.cancelRsvp({ phone: from, event_id: eventId });
      await sendSms(from, "Your RSVP has been cancelled. Dial in anytime to find something else.");
    }
    // Ignore anything else — AT just needs a 200 response either way.
  } catch (err) {
    console.error("[smsInbound.js] error:", err);
  }

  res.sendStatus(200);
});

module.exports = router;
