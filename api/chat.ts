import type { VercelRequest, VercelResponse } from "@vercel/node";
export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });
  const key = process.env.GEMINI_API_KEY;
  if (!key) return res.status(503).json({ error: "AI is not configured" });
  try {
    const { message, profile, history = [] } = req.body ?? {};
    if (typeof message !== "string" || !message.trim() || !profile?.name) return res.status(400).json({ error: "Invalid request" });
    const prompt = [
      "You are generating a clearly labelled fictional AI chat simulation based on a communication profile. Never claim to be the real person or imply this is their live account. Do not invent private facts. Match only broad writing patterns, tone, message length and emoji habits.",
      "Person profile: " + JSON.stringify({ name: profile.name, style: profile.style, frequentWords: profile.words, emojis: profile.emoji, examples: profile.examples?.slice(0, 6) }),
      "Conversation context: " + JSON.stringify(history.slice(-8)),
      "Reply naturally and concisely to this message: " + message
    ].join("\n\n");
    const response = await fetch("https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=" + encodeURIComponent(key), {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig: { temperature: 0.85, maxOutputTokens: 180 } })
    });
    if (!response.ok) return res.status(502).json({ error: "AI provider request failed" });
    const data = await response.json();
    const reply = data.candidates?.[0]?.content?.parts?.map((p: {text?: string}) => p.text || "").join("").trim();
    if (!reply) return res.status(502).json({ error: "AI returned an empty reply" });
    return res.status(200).json({ reply });
  } catch { return res.status(500).json({ error: "Unable to generate reply" }); }
}