const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");

const PORT = Number(process.env.PORT || 3000);
const MODEL = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
const limits = new Map();

function send(res, status, data) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff"
  });
  res.end(JSON.stringify(data));
}

function allowed(ip) {
  const now = Date.now();
  const old = limits.get(ip) || { start: now, count: 0 };
  if (now - old.start > 60_000) {
    old.start = now;
    old.count = 0;
  }
  old.count++;
  limits.set(ip, old);
  return old.count <= 25;
}

async function readBody(req) {
  let raw = "";
  for await (const chunk of req) {
    raw += chunk;
    if (raw.length > 6000) throw new Error("Request too large");
  }
  return JSON.parse(raw || "{}");
}

function extractText(result) {
  // The SDK exposes output_text as a helper, but the raw REST response
  // contains generated text inside model_output steps.
  if (typeof result.output_text === "string" && result.output_text.trim()) {
    return result.output_text.trim();
  }
  const parts = [];
  for (const step of Array.isArray(result.steps) ? result.steps : []) {
    if (step?.type !== "model_output" || !Array.isArray(step.content)) continue;
    for (const item of step.content) {
      if (item?.type === "text" && typeof item.text === "string" && item.text.trim()) {
        parts.push(item.text.trim());
      }
    }
  }
  return parts.join("\n").trim();
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost");

  if (req.method === "GET" && url.pathname === "/health") {
    return send(res, 200, { ok: true, aiConfigured: Boolean(process.env.GEMINI_API_KEY) });
  }

  if (req.method === "POST" && url.pathname === "/api/attack") {
    const ip = req.headers["x-forwarded-for"]?.split(",")[0]?.trim() || req.socket.remoteAddress || "unknown";
    if (!allowed(ip + ":attack")) return send(res, 429, { error: "Attack design limit reached. Use the built-in planner for this shot." });
    if (!process.env.GEMINI_API_KEY) return send(res, 503, { error: "Cloud AI is not configured." });
    try {
      const data = await readBody(req);
      const role = String(data.role || "Tactician").slice(0, 40);
      const personality = String(data.personality || "creative strategist").slice(0, 80);
      const context = String(data.context || "Design a distinctive curved attack path.").slice(0, 400);
      const prompt = [
        "You are an expert trajectory designer for a math-bot arena.",
        "Design the actual complete route, not a formula preset. Imagine the line as a sequence of intentional waypoints between shooter and target.",
        "Return 6 to 9 intermediate waypoints in order. Each waypoint is [u,v] in a local coordinate frame: u is progress from shooter (0) to target (1), v is sideways offset measured in fractions of shooter-target distance. u may range from -0.15 to 1.15 and v from -0.9 to 0.9.",
        "You may deliberately move backward in u, cross the centerline, make several bends, form broad loops, weave, feint, or create asymmetric shapes. Make the route coherent and purposeful, not random noise. The first and last endpoints are supplied by the game and must not be included.",
        "The role must strongly shape the geometry: Strategist = planned layered route with controlled feints; Duelist = bold committed sweeps; Orbit = orbital loops and graceful returns; Trickster = deceptive reversals and asymmetric crossings; Defender = compact guarded route with counter-bends; Pursuer = forward-driving route with committed changes of direction.",
        "Think through the route as an attack plan: choose where it bends, why it bends, and how its shape expresses the role. Avoid simply making a single S-curve every time.",
        "Return ONLY valid JSON: {\"waypoints\":[[u1,v1],[u2,v2],[u3,v3],[u4,v4],[u5,v5],[u6,v6]],\"shape\":\"short descriptive label\"}. Use numeric values only. Do not include markdown.",
        "Context: " + context,
        "Role: " + role + ". Personality: " + personality + "."
      ].join("\n");
      const upstream = await fetch("https://generativelanguage.googleapis.com/v1beta/interactions", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": process.env.GEMINI_API_KEY },
        body: JSON.stringify({ model: MODEL, input: prompt, store: false, generation_config: { thinking_level: "low", max_output_tokens: 180 } }),
        signal: AbortSignal.timeout(12000)
      });
      const result = await upstream.json().catch(() => ({}));
      if (!upstream.ok) return send(res, upstream.status === 429 ? 429 : 502, { error: result.error?.message || "Attack designer unavailable." });
      const raw = extractText(result).replace(/```json|\`\`\`/g, "").trim();
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed.waypoints) || parsed.waypoints.length < 4 || parsed.waypoints.length > 9) throw new Error("Invalid waypoint design");
      const waypoints = parsed.waypoints.map(point => {
        if (!Array.isArray(point) || point.length !== 2 || !point.every(Number.isFinite)) throw new Error("Invalid waypoint");
        return [Math.max(-0.15, Math.min(1.15, point[0])), Math.max(-0.9, Math.min(0.9, point[1]))];
      });
      return send(res, 200, { waypoints, shape: String(parsed.shape || "AI-designed route").slice(0, 32) });
    } catch (error) {
      console.error("AI attack design error:", error.message);
      return send(res, 502, { error: "AI curve design failed; using the local trajectory planner." });
    }
  }

  if (req.method === "POST" && url.pathname === "/api/chat") {
    const ip = req.headers["x-forwarded-for"]?.split(",")[0]?.trim() || req.socket.remoteAddress || "unknown";
    if (!allowed(ip)) return send(res, 429, { error: "Too many requests. Try again in a minute." });
    if (!process.env.GEMINI_API_KEY) return send(res, 503, { error: "Cloud AI is not configured on the server yet." });

    try {
      const data = await readBody(req);
      const name = String(data.name || "Arena bot").slice(0, 32);
      const role = String(data.role || "Competitor").slice(0, 40);
      const personality = String(data.personality || "adaptive tactician").slice(0, 80);
      const team = String(data.team || "unknown").slice(0, 16);
      const context = String(data.context || "The match is underway.").slice(0, 500);

      const prompt = [
        "You write dialogue for one character in a competitive abstract math-bot arena.",
        "Stay in character. React specifically to the situation; sound natural, distinct, and clever.",
        "Do not describe code or claim to control the game. Speak naturally in a conversational line of about 18 to 30 words.",
        "If the context includes an opponent's recent line, answer that opponent directly: refer to what they said, challenge it, tease them, or explain your counter-plan. Do not ignore their message.",
        "If there is no opponent line, make a specific comment about the current event. Avoid generic repeated phrases.",
        "Do not talk about long range, short range, closing in, keeping distance, distance, radius, units, or ask for space. Never use filler like please.",
        "Do not narrate basic movement or describe the opponent merely approaching. Talk about strategy, the opponent's actual words, a specific attack, a clever counter, a hit, a miss, or a collision.",
        "Make every turn's line vivid and original. Describe the actual geometry of the attack in imaginative language: sweeping arcs, layered waves, elegant loops, sharp feints, flowing S-curves, or other purposeful shapes when relevant.",
        "Let the character's role shape its voice and tactical choices. Strategists sound deliberate and precise; Duelists bold and decisive; Orbit characters graceful and circular; Tricksters surprising and playful; Defenders controlled and protective; Pursuers energetic and relentless.",
        "Avoid repeating the same metaphor or opening. Be genuinely creative, but keep the line coherent and connected to the generated attack equation.",
        "Vary sentence structure and vocabulary. Do not reuse stock openings such as I see your pattern, changing the angle, or let's see.",
        "Never reply with raw numbers, coordinates, distances, scores, statistics, or IDs. Numerical details are context only. Always produce a natural spoken sentence.",
        "Character: " + name + ". Role: " + role + ". Personality: " + personality + ". Team: " + team + ".",
        "Current situation: " + context
      ].join("\n");

      const upstream = await fetch("https://generativelanguage.googleapis.com/v1beta/interactions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": process.env.GEMINI_API_KEY
        },
        body: JSON.stringify({
          model: MODEL,
          input: prompt,
          store: false,
          generation_config: { thinking_level: "low", max_output_tokens: 512 }
        }),
        signal: AbortSignal.timeout(18_000)
      });

      const result = await upstream.json().catch(() => ({}));
      if (!upstream.ok) {
        const message = result.error?.message || "AI provider request failed";
        console.error("Gemini API error " + upstream.status + ": " + message.slice(0, 240));
        return send(res, upstream.status === 429 ? 429 : 502, { error: message.slice(0, 240) });
      }

      const rawText = extractText(result).replace(/^[\"']|[\"']$/g, "").slice(0, 300);
      const text = /^[0-9\s.,:%+-]+$/.test(rawText) ? "" : rawText;
      if (!text) {
        const stepTypes = (Array.isArray(result.steps) ? result.steps : []).map(s => s?.type || "unknown");
        console.error("Gemini returned no text. Response status: " + String(result.status || "unknown") + "; steps: " + stepTypes.join(","));
        return send(res, 502, { error: "Gemini responded, but its response contained no text. Status: " + String(result.status || "unknown") + "; steps: " + (stepTypes.join(",") || "none") });
      }
      return send(res, 200, { text });
    } catch (error) {
      const message = error.message === "Request too large" ? error.message : "Cloud AI timed out or could not be reached.";
      console.error("Cloud AI server error:", error.message);
      return send(res, 500, { error: message });
    }
  }

  if (req.method === "GET" && (url.pathname === "/" || url.pathname === "/index.html")) {
    res.writeHead(200, {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-cache",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "strict-origin-when-cross-origin"
    });
    return fs.createReadStream(path.join(__dirname, "index.html")).pipe(res);
  }

  send(res, 404, { error: "Not found" });
});

server.listen(PORT, "0.0.0.0", () => {
  console.log("Math Bot Arena cloud server listening on " + PORT);
});
