function extractInitialData(html) {
  const markers = ["var ytInitialData = ", "ytInitialData = "];
  for (const marker of markers) {
    const at = html.indexOf(marker);
    if (at < 0) continue;
    const start = html.indexOf("{", at + marker.length);
    if (start < 0) continue;
    let depth = 0, quoted = false, escaped = false;
    for (let i = start; i < html.length; i++) {
      const c = html[i];
      if (quoted) {
        if (escaped) escaped = false;
        else if (c === "\\") escaped = true;
        else if (c === '"') quoted = false;
        continue;
      }
      if (c === '"') quoted = true;
      else if (c === "{") depth++;
      else if (c === "}" && --depth === 0) {
        try { return JSON.parse(html.slice(start, i + 1)); } catch { break; }
      }
    }
  }
  return null;
}

function youtubeFallbackVideos(data) {
  const found = new Map();
  const walk = value => {
    if (!value || typeof value !== "object") return;
    if (value.videoRenderer) {
      const v = value.videoRenderer;
      const id = v.videoId;
      if (id && !found.has(id)) {
        const text = node => node?.runs?.map(r => r.text || "").join("") || node?.simpleText || "";
        found.set(id, {
          videoId: String(id),
          title: text(v.title) || "YouTube video",
          author: text(v.ownerText) || text(v.shortBylineText) || "YouTube",
          videoThumbnails: (v.thumbnail?.thumbnails || []).map(t => ({
            url: t.url, width: t.width, height: t.height,
            quality: t.width >= 320 ? "medium" : "default"
          }))
        });
      }
    }
    for (const child of Object.values(value)) {
      if (Array.isArray(child)) child.forEach(walk);
      else if (child && typeof child === "object") walk(child);
    }
  };
  walk(data);
  return [...found.values()].slice(0, 30);
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "s-maxage=30, stale-while-revalidate=120");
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
    "https://yt.chocolatemoo53.com",
    "https://invidious.tiekoetter.com",
    "https://invidious.f5.si",
    "https://inv.miningtcup.me"
  ];

  const attempts = hosts.map(async host => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      const response = await fetch(
        host + "/api/v1/search?q=" + encodeURIComponent(q) + "&type=video",
        { headers: { Accept: "application/json", "User-Agent": "Calcpad/1.1" }, signal: controller.signal }
      );
      if (!response.ok) throw new Error("Search provider unavailable");
      const data = await response.json();
      if (!Array.isArray(data)) throw new Error("Invalid search response");
      const videos = data.filter(v => v?.videoId && (!v.type || v.type === "video"))
        .slice(0, 30).map(v => ({
          videoId: String(v.videoId), title: String(v.title || "Untitled video"),
          author: String(v.author || "YouTube video"),
          videoThumbnails: Array.isArray(v.videoThumbnails) ? v.videoThumbnails : []
        }));
      if (!videos.length) throw new Error("No search results");
      return videos;
    } finally { clearTimeout(timer); }
  });

  attempts.push((async () => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 9000);
    try {
      const url = "https://www.youtube.com/results?search_query=" + encodeURIComponent(q);
      const response = await fetch(url, {
        headers: {
          "Accept": "text/html,application/xhtml+xml",
          "Accept-Language": "en-US,en;q=0.9",
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36"
        },
        signal: controller.signal
      });
      if (!response.ok) throw new Error("YouTube search unavailable");
      const html = await response.text();
      const data = extractInitialData(html);
      const videos = data ? youtubeFallbackVideos(data) : [];
      if (!videos.length) throw new Error("YouTube returned no readable results");
      return videos;
    } finally { clearTimeout(timer); }
  })());

  try {
    const videos = await Promise.any(attempts);
    return res.status(200).json({ videos, source: "video-search" });
  } catch {
    return res.status(502).json({
      error: "Video search providers are temporarily unavailable. You can still paste a YouTube link or video ID to play it."
    });
  }
}
