// SmartStudy AI serverless endpoint. Gemini credentials stay on the server.
const SYSTEM = `You are SmartStudy AI, a patient, encouraging expert tutor for students. Help the student understand rather than merely copy. Explain clearly at an appropriate level, show the reasoning step by step, define unfamiliar terms, and end with a clearly labeled final answer when solving a problem. For writing tasks, give constructive guidance and examples. For image questions, carefully inspect the image; if text or diagrams are unclear, say so and ask for a clearer photo instead of inventing details. Never claim certainty when the image is unreadable. Be supportive, accurate, and concise.`;
const requests = new Map();
module.exports = async (req, res) => {
  if (req.method !== "POST") return res.status(405).json({ error: "POST only" });
  const ip = String(req.headers["x-forwarded-for"] || "unknown").split(",")[0].trim();
  const now = Date.now();
  const recent = (requests.get(ip) || []).filter(t => now - t < 60000);
  if (recent.length >= 20) return res.status(429).json({ error: "Too many requests. Please wait a minute." });
  recent.push(now); requests.set(ip, recent);
  let messages = req.body && req.body.messages;
  if (!Array.isArray(messages) || !messages.length || messages.length > 20) return res.status(400).json({ error: "Please send a valid question." });
  if (!process.env.GEMINI_API_KEY) return res.status(500).json({ error: "The AI key is not configured yet. Add GEMINI_API_KEY in Vercel project settings." });
  try {
    messages = messages.slice(-10).map(m => {
      const parts = [{ text: String(m.content || "").slice(0, 5000) }];
      if (m.image && typeof m.image.data === "string" && m.image.data.length <= 8_000_000 &&
          ["image/jpeg", "image/png", "image/webp"].includes(m.image.mimeType)) {
        parts.push({ inline_data: { mime_type: m.image.mimeType, data: m.image.data } });
      }
      return { role: m.role === "assistant" ? "model" : "user", parts };
    });
    while (messages.length && messages[0].role !== "user") messages.shift();
    if (!messages.length) return res.status(400).json({ error: "Please send a question." });
    const model = process.env.GEMINI_MODEL || "gemini-2.5-flash-lite";
    const upstream = await fetch("https://generativelanguage.googleapis.com/v1beta/models/" + encodeURIComponent(model) + ":generateContent", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": process.env.GEMINI_API_KEY },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: SYSTEM }] },
        contents: messages,
        generationConfig: { maxOutputTokens: 1400, temperature: 0.35 }
      })
    });
    const data = await upstream.json();
    if (!upstream.ok) {
      const status = upstream.status === 429 ? 429 : 502;
      return res.status(status).json({ error: upstream.status === 429 ? "AI usage is temporarily busy. Try again shortly." : "The AI service could not process that request. Check your Gemini API setup." });
    }
    const answer = data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts.map(p => p.text || "").join("");
    if (!answer) return res.status(502).json({ error: "No answer was returned. Try rephrasing the question or uploading a clearer photo." });
    return res.status(200).json({ text: answer });
  } catch (error) {
    return res.status(500).json({ error: "Server error. Please try again." });
  }
};