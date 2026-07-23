const express = require("express");
const router = express.Router();
const db = require("../db");
const { rankEvents } = require("../ranking");
const { sendSms } = require("../sms");

const INTEREST_OPTIONS = { 1: "music", 2: "sports", 3: "food", 4: "outdoors", 5: "faith" };
const AGE_OPTIONS = { 1: "18-24", 2: "25-30", 3: "31-36", 4: "37+" };
const LOOKING_FOR_OPTIONS = { 1: "casual", 2: "serious", 3: "just_meeting_people" };

// Africa's Talking posts application/x-www-form-urlencoded by default.
// Make sure server.js has express.urlencoded({ extended: true }) mounted.

router.post("/", async (req, res) => {
  const { phoneNumber, text = "" } = req.body;
  const parts = text.split("*").filter((p) => p !== "");
  let response = "";

  try {
    if (parts.length === 0) {
      // Main menu
      response = "CON Welcome to Kutana\n1. Find events\n2. My RSVPs";
    } else if (parts[0] === "2") {
      // My RSVPs — quick read-only view
      response = await handleMyRsvps(phoneNumber);
    } else if (parts[0] === "1" && parts.length === 1) {
      response =
        "CON What are you into?\n1. Music\n2. Sports\n3. Food\n4. Outdoors\n5. Faith/Community";
    } else if (parts[0] === "1" && parts.length === 2) {
      response = "CON Your age range?\n1. 18-24\n2. 25-30\n3. 31-36\n4. 37+";
    } else if (parts[0] === "1" && parts.length === 3) {
      response =
        "CON Looking for?\n1. Casual dating\n2. Something serious\n3. Just meeting people";
    } else if (parts[0] === "1" && parts.length === 4) {
      // We have all signup answers — rank and show events
      const interests = [INTEREST_OPTIONS[parts[1]]].filter(Boolean);
      const age_range = AGE_OPTIONS[parts[2]];
      const looking_for = LOOKING_FOR_OPTIONS[parts[3]];

      const user = await db.upsertUser({
        phone: phoneNumber,
        interests,
        age_range,
        looking_for,
        channel: "ussd",
      });

      const allEvents = await db.getEvents();
      const top = rankEvents(user, allEvents, 3);

      // stash the ranked ids in a simple order the user can select 1/2/3 from
      req.app.locals.lastRanked = req.app.locals.lastRanked || {};
      req.app.locals.lastRanked[phoneNumber] = top;

      const lines = top.map(
        (e, i) => `${i + 1}. ${e.title} - ${e.area}, ${e.datetime}`
      );
      response = `CON Top matches for you:\n${lines.join("\n")}\n0. Back`;
    } else if (parts[0] === "1" && parts.length === 5) {
      const choice = parts[4];
      if (choice === "0") {
        response = "END Come back anytime — dial in again to see fresh matches.";
      } else {
        const top = (req.app.locals.lastRanked || {})[phoneNumber] || [];
        const event = top[Number(choice) - 1];
        if (!event) {
          response = "END Invalid choice. Please dial in again.";
        } else {
          req.app.locals.pendingEvent = req.app.locals.pendingEvent || {};
          req.app.locals.pendingEvent[phoneNumber] = event.id;
          response = `CON RSVP to ${event.title}?\n1. Yes\n2. No`;
        }
      }
    } else if (parts[0] === "1" && parts.length === 6) {
      const confirm = parts[5];
      const eventId = (req.app.locals.pendingEvent || {})[phoneNumber];
      const event = eventId ? await db.getEventById(eventId) : null;

      if (confirm === "1" && event) {
        await db.createRsvp({ phone: phoneNumber, event_id: event.id });
        response = `END You're in! Confirmation sent via SMS. Reply CANCEL <eventid> to cancel.`;
        // Fire SMS confirmation asynchronously — don't block the USSD response on it
        sendSms(
          phoneNumber,
          `Kutana: You're confirmed for "${event.title}" (${event.datetime}, ${event.area}). ` +
            `Check-in code at the venue: ${event.checkin_code}. See you there!`
        ).catch((e) => console.error("SMS send failed:", e.message));
      } else {
        response = "END No worries — dial in again anytime to see other events.";
      }
    } else {
      response = "END Something went wrong. Please try again.";
    }
  } catch (err) {
    console.error("[ussd.js] error:", err);
    response = "END Sorry, something went wrong. Please try again shortly.";
  }

  res.set("Content-Type", "text/plain");
  res.send(response);
});

async function handleMyRsvps(phoneNumber) {
  const allEvents = await db.getEvents();
  const matches = [];

  for (const e of allEvents) {
    const rsvps = await db.getRsvpsForEvent(e.id);
    const mine = rsvps.find((r) => r.phone === phoneNumber);
    if (mine) matches.push(e);
  }

  if (matches.length === 0) return "END You have no RSVPs yet. Dial in and choose option 1 to find events.";

  const lines = matches.map((e) => `- ${e.title} (${e.datetime})`);
  return `END Your RSVPs:\n${lines.join("\n")}`;
}

module.exports = router;
