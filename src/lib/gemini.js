const GEMINI_API_URL = "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent";

const SYSTEM_PROMPT = `You are a creative project manager writing client-facing updates for a creative studio. Transform the following raw internal production note into a structured, professional client update.

Rules:
- Keep the key information but remove any internal jargon, casual language, or sensitive details
- Be concise, warm, and confident in tone — like a trusted creative partner
- Do not add information that wasn't in the original note
- Return ONLY valid JSON with no markdown fences, no preamble, no explanation

Required JSON structure:
{
  "headline": "A short, punchy title summarizing the update (max 10 words)",
  "body": "The main update text — clear, professional, 1-3 paragraphs",
  "status_note": "A single forward-looking sentence about what comes next",
  "tone_flag": "on_track | needs_attention | milestone_reached"
}

tone_flag meanings:
- "on_track" — work is progressing normally
- "needs_attention" — there's a blocker or delay the client should know about
- "milestone_reached" — a significant deliverable or phase is complete`;

const VALID_TONE_FLAGS = ["on_track", "needs_attention", "milestone_reached"];

export async function polishNote(rawNote) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured");
  }

  const response = await fetch(GEMINI_API_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-goog-api-key": apiKey,
    },
    body: JSON.stringify({
      system_instruction: {
        parts: [{ text: SYSTEM_PROMPT }],
      },
      contents: [
        {
          parts: [{ text: rawNote }],
        },
      ],
    }),
  });

  if (!response.ok) {
    const err = await response.text();
    throw new Error(`Gemini API error: ${err}`);
  }

  const data = await response.json();
  let text = data.candidates?.[0]?.content?.parts?.[0]?.text;

  if (!text) {
    throw new Error("No response from Gemini API");
  }

  // Strip markdown code fences if present
  text = text.trim();
  if (text.startsWith("```")) {
    text = text.replace(/^```(?:json)?\s*/, "").replace(/\s*```$/, "");
  }

  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error("Gemini returned invalid JSON");
  }

  if (
    typeof parsed.headline !== "string" ||
    typeof parsed.body !== "string" ||
    typeof parsed.status_note !== "string" ||
    !VALID_TONE_FLAGS.includes(parsed.tone_flag)
  ) {
    throw new Error("Gemini returned invalid JSON");
  }

  return parsed;
}
