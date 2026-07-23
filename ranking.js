// Deterministic, explainable scoring — fast and demo-safe.
// Swap in an LLM call later ONLY for the reason text, and only pre-cached, never live on stage.

function parseAgeRange(str) {
  // "25-30" -> [25, 30]; handles "37+" as [37, 200]
  if (!str) return [0, 200];
  if (str.includes("+")) return [parseInt(str), 200];
  const [lo, hi] = str.split("-").map((n) => parseInt(n));
  return [lo, hi];
}

function ageRangesOverlap(a, b) {
  const [aLo, aHi] = parseAgeRange(a);
  const [bLo, bHi] = parseAgeRange(b);
  return aLo <= bHi && bLo <= aHi;
}

function overlappingTags(userInterests = [], eventTags = []) {
  const userSet = new Set(userInterests.map((s) => s.toLowerCase()));
  return eventTags.filter((t) => userSet.has(t.toLowerCase()));
}

function scoreEvent(user, event) {
  const tagMatches = overlappingTags(user.interests, event.tags);
  let score = 0;
  score += 3 * tagMatches.length;
  score += user.area && event.area && user.area.toLowerCase() === event.area.toLowerCase() ? 2 : 0;
  score += ageRangesOverlap(user.age_range, event.age_range) ? 2 : 0;
  // looking_for doesn't map to a hard event field yet — kept as a light +1 placeholder
  // (extend this once you tag events with a "vibe" field, e.g. casual / serious)
  score += user.looking_for ? 1 : 0;

  return { score, tagMatches };
}

function buildReason(user, event, tagMatches) {
  if (tagMatches.length > 0) {
    return `You're into ${tagMatches.join(" & ")} — this one's a fit.`;
  }
  if (user.area && event.area && user.area.toLowerCase() === event.area.toLowerCase()) {
    return `Happening right in ${event.area}, close to you.`;
  }
  if (ageRangesOverlap(user.age_range, event.age_range)) {
    return `Matches your age range and general vibe.`;
  }
  return `A popular pick this week.`;
}

// Returns top N events ranked for this user, each annotated with score + reason.
function rankEvents(user, allEvents, topN = 3) {
  const ranked = allEvents
    .map((event) => {
      const { score, tagMatches } = scoreEvent(user, event);
      return { ...event, match_score: score, match_reason: buildReason(user, event, tagMatches) };
    })
    .sort((a, b) => b.match_score - a.match_score);

  return ranked.slice(0, topN);
}

module.exports = { rankEvents };
