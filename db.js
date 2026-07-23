require("dotenv").config();

// Supabase's realtime client requires a native WebSocket, which only exists
// built into Node 22+. We don't use realtime features at all (just plain
// database reads/writes), but createClient() still initializes it internally,
// so on Node <22 it crashes unless we polyfill WebSocket globally first.
if (typeof globalThis.WebSocket === "undefined") {
  globalThis.WebSocket = require("ws");
}

const { createClient } = require("@supabase/supabase-js");

if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
  throw new Error(
    "Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env. " +
    "Copy .env.example to .env and fill these in from your Supabase project settings (Project Settings > API)."
  );
}

// Service role key = full read/write access, bypasses Row Level Security.
// This is safe ONLY because it's used server-side (this backend), never
// shipped to the frontend/browser. Never expose this key in client code.
const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

function genCode() {
  return Math.random().toString(36).substring(2, 6).toUpperCase();
}

// ---- users ----

async function upsertUser({ phone, name, interests, age_range, area, looking_for, channel }) {
  // Fetch existing user first so we only overwrite fields that were actually passed in
  // (mirrors the old in-memory behavior of "keep old value if new one is missing").
  const { data: existing } = await supabase
    .from("users")
    .select("*")
    .eq("phone", phone)
    .maybeSingle();

  const payload = {
    phone,
    name: name ?? existing?.name ?? "",
    interests: interests ?? existing?.interests ?? [],
    age_range: age_range ?? existing?.age_range ?? "",
    area: area ?? existing?.area ?? "",
    looking_for: looking_for ?? existing?.looking_for ?? "",
    channel: channel ?? existing?.channel ?? "web",
  };

  const { data, error } = await supabase
    .from("users")
    .upsert(payload, { onConflict: "phone" })
    .select()
    .single();

  if (error) throw error;
  return data;
}

async function getUser(phone) {
  const { data, error } = await supabase
    .from("users")
    .select("*")
    .eq("phone", phone)
    .maybeSingle();

  if (error) throw error;
  return data;
}

// ---- events ----

async function getEvents() {
  const { data, error } = await supabase.from("events").select("*");
  if (error) throw error;
  return data;
}

async function getEventById(id) {
  const { data, error } = await supabase
    .from("events")
    .select("*")
    .eq("id", Number(id))
    .maybeSingle();

  if (error) throw error;
  return data;
}

// ---- rsvps ----

async function createRsvp({ phone, event_id }) {
  const { data, error } = await supabase
    .from("rsvps")
    .insert({ phone, event_id: Number(event_id), status: "confirmed", checkin_status: false })
    .select()
    .single();

  if (error) throw error;
  return data;
}

async function cancelRsvp({ phone, event_id }) {
  const { data, error } = await supabase
    .from("rsvps")
    .update({ status: "cancelled" })
    .eq("phone", phone)
    .eq("event_id", Number(event_id))
    .eq("status", "confirmed")
    .select()
    .maybeSingle();

  if (error) throw error;
  return data;
}

async function getRsvpsForEvent(event_id) {
  const { data, error } = await supabase
    .from("rsvps")
    .select("*")
    .eq("event_id", Number(event_id))
    .eq("status", "confirmed");

  if (error) throw error;
  return data;
}

async function checkIn({ phone, code }) {
  const { data: event, error: eventErr } = await supabase
    .from("events")
    .select("*")
    .eq("checkin_code", code.toUpperCase())
    .maybeSingle();

  if (eventErr) throw eventErr;
  if (!event) return { ok: false, reason: "invalid_code" };

  const { data: rsvp, error: rsvpErr } = await supabase
    .from("rsvps")
    .select("*")
    .eq("phone", phone)
    .eq("event_id", event.id)
    .eq("status", "confirmed")
    .maybeSingle();

  if (rsvpErr) throw rsvpErr;
  if (!rsvp) return { ok: false, reason: "no_rsvp" };

  const { error: updateErr } = await supabase
    .from("rsvps")
    .update({ checkin_status: true })
    .eq("id", rsvp.id);

  if (updateErr) throw updateErr;
  return { ok: true, event };
}

module.exports = {
  upsertUser,
  getUser,
  getEvents,
  getEventById,
  createRsvp,
  cancelRsvp,
  getRsvpsForEvent,
  checkIn,
};
