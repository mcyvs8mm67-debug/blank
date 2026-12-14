export default async function handler(req, res) {
  res.setHeader("Cache-Control", "s-maxage=30, stale-while-revalidate=120");
  res.setHeader("Access-Control-Allow-Origin", "*");
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "Method not allowed" });
  }

  const q = String(req.query.q || "").trim().slice(0, 160);
  if (!q) return res.status(400).json({ error: "Enter a search query." });

  // Use currently listed public Invidious instances and query them concurrently.
  // A single slow or empty instance must not block the whole search.
  const hosts = [
    "https://inv.nadeko.net",
    "https://invidious.nerdvpn.de",
    "https://yt.chocolatemoo53.com",
    "https://invidious.tiekoetter.com",
    "https://invidious.f5.si",
    "https://inv.miningtcup.me"
  ];

  const attempts = hosts.map(async host => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6500);
    try {
      const response = await fetch(
        host + "/api/v1/search?q=" + encodeURIComponent(q) + "&type=video",
        {
          headers: { Accept: "application/json", "User-Agent": "Calcpad/1.0" },
          signal: controller.signal
        }
      );
      if (!response.ok) throw new Error(host + " returned " + response.status);
      const data = await response.json();
      if (!Array.isArray(data)) throw new Error(host + " returned invalid data");
      const videos = data
        .filter(v => v && v.videoId && (!v.type || v.type === "video"))
        .slice(0, 30)
        .map(v => ({
          videoId: String(v.videoId),
          title: String(v.title || "Untitled video"),
          author: String(v.author || "YouTube video"),
          videoThumbnails: Array.isArray(v.videoThumbnails) ? v.videoThumbnails : []
        }));
      if (!videos.length) throw new Error(host + " returned no videos");
      return videos;
    } finally {
      clearTimeout(timer);
    }
  });

  try {
    // Resolve on the first provider that returns actual video results.
    const videos = await Promise.any(attempts);
    return res.status(200).json({ videos });
  } catch (error) {
    return res.status(502).json({
      error: "All public video-search providers are unavailable right now. Please try again shortly."
    });
  }
}
