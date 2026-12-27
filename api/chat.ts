import type { VercelRequest, VercelResponse } from "@vercel/node";

type TrainingMessage = { speaker: "twin" | "conversation partner"; text: string };
type HistoryMessage = { role: "user" | "assistant"; text: string };

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });
  const key = process.env.GEMINI_API_KEY;
  if (!key) return res.status(503).json({ error: "AI is not configured" });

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
      "You are ChatTwin, generating a clearly labelled AI simulation inspired by the communication patterns in an imported conversation. You are NOT the real person and must never claim to be them.",
      "Your task is to respond as naturally as possible to the latest message, using the supplied conversation excerpts as evidence of how the simulated participant actually communicates.",
      "Study the examples for conversational rhythm, vocabulary, spelling, slang, punctuation, capitalization, emoji use, humour, warmth, teasing, affection, directness, typical response length, and how they react in different situations. Use these patterns consistently without mechanically copying a random old message.",
      "Understand the conversation partner's preceding message as context. Respond to what was actually said, not just with a generic greeting or catchphrase. Keep the reply close to the person's usual message length. If they usually send very short texts, do not produce paragraphs.",
      "Do not force frequent words, emojis, pet names, or slang into every reply. Do not repeat the same stock response. Do not invent memories, events, opinions, promises, or personal facts that are not supported by the conversation. If you do not know something, respond naturally without pretending to know.",
      "Return only the message the simulated participant would send. No labels, explanations, quotation marks, or role-play narration.",
      "SIMULATED PARTICIPANT: " + profile.name,
      "STYLE SUMMARY (secondary evidence only): " + JSON.stringify({ style: profile.style, frequentWords: profile.words, emojis: profile.emoji, averageWords: profile.avgWords }),
      "IMPORTED CONVERSATION EXCERPTS IN CHRONOLOGICAL ORDER (primary evidence): " + JSON.stringify(samples),
      "RECENT SIMULATION EXCHANGE: " + JSON.stringify(recent),
      "LATEST MESSAGE TO ANSWER: " + message
    ].join("\n\n");

    const response = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=" + encodeURIComponent(key),
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0.9, maxOutputTokens: 120 }
        })
      }
    );

    if (!response.ok) return res.status(502).json({ error: "AI provider request failed" });
    const data = await response.json();
    const reply = data.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text || "").join("").trim();
    if (!reply) return res.status(502).json({ error: "AI returned an empty reply" });
    return res.status(200).json({ reply });
  } catch {
    return res.status(500).json({ error: "Unable to generate reply" });
  }
}
