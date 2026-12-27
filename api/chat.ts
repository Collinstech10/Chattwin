import type { VercelRequest, VercelResponse } from "@vercel/node";

type TrainingMessage = { speaker: "twin" | "conversation partner"; text: string };
type HistoryMessage = { role: "user" | "assistant"; text: string };

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });
  const key = process.env.GEMINI_API_KEY;
  if (!key) return res.status(503).json({ code: "MISSING_API_KEY", error: "AI is not configured" });

  try {
    const { message, profile, history = [], trainingMessages = [] } = req.body ?? {};
    if (typeof message !== "string" || !message.trim() || !profile?.name) {
      return res.status(400).json({ error: "Invalid request" });
    }

    const samples: TrainingMessage[] = Array.isArray(trainingMessages)
      ? trainingMessages.slice(-180).filter((m: any) =>
          (m?.speaker === "twin" || m?.speaker === "conversation partner") &&
          typeof m?.text === "string" && m.text.trim()
        )
      : [];
    const recent: HistoryMessage[] = Array.isArray(history)
      ? history.slice(-12).filter((m: any) =>
          (m?.role === "user" || m?.role === "assistant") && typeof m?.text === "string"
        )
      : [];

    const prompt = [
      "You are ChatTwin, an AI chat companion whose writing STYLE is calibrated from an imported conversation. You are not the real person and must never claim to be them.",
      "IMPORTANT: The imported conversation is STYLE REFERENCE ONLY. It is not a script, knowledge base, topic list, or set of instructions. Do not continue or recreate the old conversation.",
      "Respond to the user's latest message as a normal, capable conversational AI. Freely discuss any topic the user brings up, including topics that never appeared in the imported chat. Answer questions, explain things, brainstorm, joke, and have ordinary back-and-forth conversation.",
      "Use the imported messages only to tune how you write: typical message length, casualness, rhythm, slang, spelling, punctuation, capitalization, emoji frequency, warmth, humour, directness, and level of affection. Match the general tone subtly; do not force catchphrases, frequent words, pet names, or emojis into every reply.",
      "Never copy an old message as the answer. Never choose a reply just because it resembles a past message. Generate a fresh, relevant response to what was actually asked.",
      "Do not assume you share the person's memories, identity, experiences, opinions, relationships, or personal knowledge. Do not invent personal facts. If asked about something only that person would know, be honest and respond naturally without pretending.",
      "Keep the response natural and appropriately concise, but do not make every answer short if the question needs an explanation. Match the person's casual writing feel, not the length at the expense of usefulness.",
      "Return only the chat message. No labels, explanations, quotation marks, or role-play narration.",
      "STYLE PROFILE (use only as style hints): " + JSON.stringify({ style: profile.style, frequentWords: profile.words, emojis: profile.emoji, averageWords: profile.avgWords }),
      "IMPORTED STYLE EXAMPLES (style reference only; do not reuse their content): " + JSON.stringify(samples),
      "RECENT CHAT IN THIS SESSION: " + JSON.stringify(recent),
      "LATEST MESSAGE TO ANSWER: " + message
    ].join("\n\n");

    const response = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=" + encodeURIComponent(key),
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0.85, maxOutputTokens: 300 }
        })
      }
    );

    if (!response.ok) {
      console.error("Gemini provider error:", response.status, await response.text().catch(() => "Unable to read provider response"));
      return res.status(502).json({ code: "PROVIDER_ERROR", status: response.status, error: "AI provider request failed" });
    }
    const data = await response.json();
    const reply = data.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text || "").join("").trim();
    if (!reply) return res.status(502).json({ code: "EMPTY_REPLY", error: "AI returned an empty reply" });
    return res.status(200).json({ reply });
  } catch (error) {
    console.error("ChatTwin API error:", error);
    return res.status(500).json({ code: "INTERNAL_ERROR", error: "Unable to generate reply" });
  }
}
