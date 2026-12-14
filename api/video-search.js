export default async function handler(req, res) {
  res.setHeader("Cache-Control", "s-maxage=60, stale-while-revalidate=300");
  res.setHeader("Access-Control-Allow-Origin", "*");
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "Method not allowed" });
  }
  const q = String(req.query.q || "").trim().slice(0, 160);
  if (!q) return res.status(400).json({ error: "Enter a search query." });

  const hosts = [
    "https://inv.nadeko.net",
    "https://invidious.nerdvpn.de",
    "https://invidious.privacyredirect.com",
    "https://inv.tux.pizza",
    "https://invidious.f5.si"
  ];
  let lastError = "No search provider responded.";
  for (const host of hosts) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 7000);
    try {
      const response = await fetch(
        host + "/api/v1/search?q=" + encodeURIComponent(q) + "&type=video",
        { headers: { Accept: "application/json", "User-Agent": "Calcpad/1.0" }, signal: controller.signal }
      );
      if (!response.ok) throw new Error("Provider returned " + response.status);
      const data = await response.json();
      if (!Array.isArray(data)) throw new Error("Invalid provider response");
      const videos = data.filter(v => v && v.type === "video" && v.videoId).slice(0, 30);
      return res.status(200).json({ videos });
    } catch (error) {
      lastError = error && error.message ? error.message : "Search provider failed";
    } finally {
      clearTimeout(timer);
    }
  }
  return res.status(502).json({ error: "Video search providers are temporarily unavailable.", detail: lastError });
}
