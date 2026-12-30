/**
 * Serene Sky & Meadow — Minimalist GitHub Profile SVG Generator
 * Clean, calm, anti-slop design: light sky-blue, white clouds, rolling meadow & solitary tree,
 * paired with GitHub-native dark cards, meadow-to-sky contribution heatmap, and classic streak widget.
 */
import fs from "node:fs";
import path from "node:path";
import https from "node:https";
import dns from "node:dns";
import { fileURLToPath } from "node:url";

dns.setDefaultResultOrder("ipv4first");

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const ASSETS_DIR = path.join(ROOT, "assets");
const ART_DIR = path.join(ASSETS_DIR, "art");
fs.mkdirSync(ASSETS_DIR, { recursive: true });

const config = JSON.parse(fs.readFileSync(path.join(ROOT, "profile.config.json"), "utf8"));
const USERNAME = config.username;
const TOKEN = process.env.GITHUB_TOKEN || process.env.GH_TOKEN || "";

const SANS = "'Segoe UI', -apple-system, BlinkMacSystemFont, 'Helvetica Neue', Arial, sans-serif";
const MONO = "'Cascadia Code', 'JetBrains Mono', 'Fira Code', ui-monospace, SFMono-Regular, Consolas, monospace";

const LANG_COLORS = {
  JavaScript: "#eab308",
  TypeScript: "#38bdf8",
  Python: "#60a5fa",
  PHP: "#818cf8",
  Dart: "#38bdf8",
  Vue: "#4ade80",
  CSS: "#7cc6fe",
  HTML: "#fb923c",
  Blade: "#f472b6",
  GDScript: "#76c268",
  Shell: "#94a3b8",
};

function requestText(urlStr, { method = "GET", headers = {}, body = null, timeoutMs = 12000 } = {}) {
  return new Promise((resolve, reject) => {
    const u = new URL(urlStr);
    const req = https.request(
      {
        hostname: u.hostname,
        port: u.port || 443,
        path: u.pathname + u.search,
        method,
        headers,
        family: 4,
        timeout: timeoutMs,
      },
      (res) => {
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          const nextUrl = new URL(res.headers.location, urlStr).toString();
          res.resume();
          requestText(nextUrl, { method, headers, body, timeoutMs }).then(resolve, reject);
          return;
        }
        const chunks = [];
        res.on("data", (c) => chunks.push(c));
        res.on("end", () => {
          resolve({
            ok: res.statusCode >= 200 && res.statusCode < 300,
            status: res.statusCode,
            text: Buffer.concat(chunks).toString("utf8"),
          });
        });
      }
    );
    req.on("timeout", () => req.destroy(new Error(`Request timeout (${timeoutMs}ms): ${urlStr}`)));
    req.on("error", reject);
    if (body) req.write(body);
    req.end();
  });
}

function esc(str = "") {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function readArtDataUri(filename) {
  const full = path.join(ART_DIR, filename);
  if (!fs.existsSync(full)) return "";
  const buf = fs.readFileSync(full);
  const ext = path.extname(filename).toLowerCase() === ".png" ? "png" : "jpeg";
  return `data:image/${ext};base64,${buf.toString("base64")}`;
}

function formatCompact(n) {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 10_000) return `${(n / 1_000).toFixed(1)}K`;
  return Number(n || 0).toLocaleString("en-US");
}

function relativeTime(isoStr) {
  if (!isoStr) return "recently";
  const diffMs = Date.now() - new Date(isoStr).getTime();
  const hours = Math.max(1, Math.floor(diffMs / 3_600_000));
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  const months = Math.floor(days / 30);
  if (months < 12) return `${months}mo ago`;
  return `${Math.floor(months / 12)}y ago`;
}

function wrapText(text, maxChars = 48, maxLines = 3) {
  const words = String(text || "").trim().split(/\s+/).filter(Boolean);
  const lines = [];
  let cur = "";
  for (const w of words) {
    const candidate = cur ? `${cur} ${w}` : w;
    if (candidate.length <= maxChars) {
      cur = candidate;
    } else {
      if (cur) lines.push(cur);
      cur = w;
      if (lines.length === maxLines - 1) break;
    }
  }
  if (cur && lines.length < maxLines) lines.push(cur);
  const usedWords = lines.join(" ").split(/\s+/).length;
  if (usedWords < words.length && lines.length > 0) {
    let last = lines[lines.length - 1];
    if (last.length > maxChars - 3) last = last.slice(0, maxChars - 3);
    lines[lines.length - 1] = `${last.replace(/[.,;:\s]+$/, "")}...`;
  }
  return lines;
}

function computeActivityStats(days) {
  if (!days.length) return { activeDays: 0, peakCount: 0 };
  let activeDays = 0;
  let peakCount = 0;
  for (const d of days) {
    if (d.count > 0 || d.level > 0) activeDays++;
    if (d.count > peakCount) peakCount = d.count;
  }
  return { activeDays, peakCount };
}

function parseContribHtml(html) {
  const totalMatch = html.match(/([\d,]+)\s+contributions?\s+in\s+the\s+last\s+year/i);
  const totalContributions = totalMatch ? Number(totalMatch[1].replace(/,/g, "")) : 305;

  const dayMap = new Map();
  const tdRe = /<td[^>]*class="ContributionCalendar-day"[^>]*>/g;
  let td;
  while ((td = tdRe.exec(html)) !== null) {
    const tag = td[0];
    const dateM = tag.match(/data-date="(\d{4}-\d{2}-\d{2})"/);
    const levelM = tag.match(/data-level="(\d)"/);
    const idM = tag.match(/id="([^"]+)"/);
    if (dateM) {
      dayMap.set(dateM[1], {
        date: dateM[1],
        level: levelM ? Number(levelM[1]) : 0,
        id: idM ? idM[1] : null,
        count: 0,
      });
    }
  }
  const tipRe = /<tool-tip[^>]*for="([^"]+)"[^>]*>([\s\S]*?)<\/tool-tip>/g;
  const countById = new Map();
  let tm;
  while ((tm = tipRe.exec(html)) !== null) {
    const cMatch = tm[2].match(/(\d+)\s+contribution/i);
    countById.set(tm[1], cMatch ? Number(cMatch[1]) : 0);
  }
  for (const d of dayMap.values()) {
    if (d.id && countById.has(d.id)) {
      d.count = countById.get(d.id);
    } else if (d.level > 0) {
      d.count = d.level * 2;
    }
  }

  const sortedDays = [...dayMap.values()].sort((a, b) => a.date.localeCompare(b.date));
  const weeks = [];
  let currentWeek = [];
  for (const d of sortedDays) {
    const dow = new Date(`${d.date}T00:00:00Z`).getUTCDay();
    if (dow === 0 && currentWeek.length > 0) {
      weeks.push(currentWeek);
      currentWeek = [];
    }
    currentWeek.push({ date: d.date, level: d.level, count: d.count });
  }
  if (currentWeek.length) weeks.push(currentWeek);

  return { totalContributions, weeks, days: sortedDays };
}

function loadFromSnapshot(snapshotPath) {
  const raw = JSON.parse(fs.readFileSync(snapshotPath, "utf8").replace(/^\uFEFF/, ""));
  const user = raw.user || {};
  const reposRaw = Array.isArray(raw.repos)
    ? raw.repos
    : Array.isArray(raw.repos?.value)
      ? raw.repos.value
      : [];
  const ownRepos = reposRaw.filter((r) => !r.fork);
  const totalStars = ownRepos.reduce((s, r) => s + (r.stargazers_count || 0), 0);

  const langBytes = new Map();
  if (raw.langTotals && typeof raw.langTotals === "object") {
    for (const [k, v] of Object.entries(raw.langTotals)) {
      if (Number(v) > 0) langBytes.set(k, Number(v));
    }
  }
  if (langBytes.size === 0) {
    for (const r of ownRepos) {
      if (r.language) langBytes.set(r.language, (langBytes.get(r.language) || 0) + (r.size || 10));
    }
  }

  const { totalContributions, weeks, days } = parseContribHtml(raw.contribHtml || "");
  return {
    totalStars,
    publicRepos: user.public_repos ?? ownRepos.length,
    followers: user.followers ?? 0,
    totalContributions,
    weeks,
    days,
    repos: ownRepos.map((r) => ({
      name: r.name,
      description: r.description,
      stars: r.stargazers_count || 0,
      url: r.html_url,
      updatedAt: r.updated_at,
      language: r.language || "Code",
    })),
    langBytes,
  };
}

async function fetchGitHubGraphQL() {
  const query = `
    query($login: String!) {
      user(login: $login) {
        followers { totalCount }
        repositories(first: 100, ownerAffiliations: OWNER, isFork: false, privacy: PUBLIC, orderBy: { field: UPDATED_AT, direction: DESC }) {
          totalCount
          nodes {
            name
            description
            stargazerCount
            url
            updatedAt
            primaryLanguage { name }
            languages(first: 8, orderBy: { field: SIZE, direction: DESC }) {
              edges {
                size
                node { name }
              }
            }
          }
        }
        contributionsCollection {
          contributionCalendar {
            totalContributions
            weeks {
              contributionDays {
                date
                contributionCount
                contributionLevel
              }
            }
          }
        }
      }
    }
  `;

  const res = await requestText("https://api.github.com/graphql", {
    method: "POST",
    headers: {
      Authorization: `bearer ${TOKEN}`,
      "Content-Type": "application/json",
      "User-Agent": "SyaefulEffendi-Profile",
    },
    body: JSON.stringify({ query, variables: { login: USERNAME } }),
  });

  if (!res.ok) throw new Error(`GraphQL HTTP ${res.status}`);
  const json = JSON.parse(res.text);
  if (json.errors || !json.data?.user) throw new Error("GraphQL invalid response");

  const u = json.data.user;
  const levelMap = { NONE: 0, FIRST_QUARTILE: 1, SECOND_QUARTILE: 2, THIRD_QUARTILE: 3, FOURTH_QUARTILE: 4 };
  const repos = u.repositories.nodes || [];
  const totalStars = repos.reduce((s, r) => s + (r.stargazerCount || 0), 0);

  const langBytes = new Map();
  for (const r of repos) {
    for (const edge of r.languages?.edges || []) {
      langBytes.set(edge.node.name, (langBytes.get(edge.node.name) || 0) + edge.size);
    }
  }

  const weeks = (u.contributionsCollection?.contributionCalendar?.weeks || []).map((w) =>
    w.contributionDays.map((d) => ({
      date: d.date,
      count: d.contributionCount,
      level: levelMap[d.contributionLevel] ?? (d.contributionCount > 0 ? 1 : 0),
    }))
  );

  return {
    totalStars,
    publicRepos: u.repositories.totalCount,
    followers: u.followers.totalCount,
    totalContributions: u.contributionsCollection.contributionCalendar.totalContributions,
    weeks,
    days: weeks.flat(),
    repos: repos.map((r) => ({
      name: r.name,
      description: r.description,
      stars: r.stargazerCount,
      url: r.url,
      updatedAt: r.updatedAt,
      language: r.primaryLanguage?.name || "Code",
    })),
    langBytes,
  };
}

async function fetchGitHubPublic() {
  const headers = { "User-Agent": "SyaefulEffendi-Profile", Accept: "application/vnd.github+json" };
  const [userRes, reposRes, contribRes] = await Promise.all([
    requestText(`https://api.github.com/users/${USERNAME}`, { headers, timeoutMs: 8000 }),
    requestText(`https://api.github.com/users/${USERNAME}/repos?per_page=100&sort=updated`, { headers, timeoutMs: 8000 }),
    requestText(`https://github.com/users/${USERNAME}/contributions`, { headers: { "User-Agent": "SyaefulEffendi-Profile" }, timeoutMs: 8000 }),
  ]);

  if (!userRes.ok) throw new Error(`REST user HTTP ${userRes.status}`);
  const user = JSON.parse(userRes.text);
  const reposRaw = reposRes.ok ? JSON.parse(reposRes.text) : [];
  const ownRepos = reposRaw.filter((r) => !r.fork);
  const totalStars = ownRepos.reduce((s, r) => s + (r.stargazers_count || 0), 0);

  const langBytes = new Map();
  const sampleRepos = ownRepos.filter((r) => r.language && r.name !== USERNAME).slice(0, 12);
  const langResults = await Promise.all(
    sampleRepos.map(async (r) => {
      try {
        const lr = await requestText(r.languages_url, { headers, timeoutMs: 8000 });
        return lr.ok ? JSON.parse(lr.text) : null;
      } catch {
        return null;
      }
    })
  );
  let hasByteData = false;
  for (const obj of langResults) {
    if (!obj) continue;
    for (const [k, v] of Object.entries(obj)) {
      if (typeof v === "number" && v > 0) {
        langBytes.set(k, (langBytes.get(k) || 0) + v);
        hasByteData = true;
      }
    }
  }
  if (!hasByteData) {
    for (const r of ownRepos) {
      if (r.language) langBytes.set(r.language, (langBytes.get(r.language) || 0) + (r.size || 10));
    }
  }

  const { totalContributions, weeks, days } = parseContribHtml(contribRes.ok ? contribRes.text : "");
  return {
    totalStars,
    publicRepos: user.public_repos ?? ownRepos.length,
    followers: user.followers ?? 0,
    totalContributions,
    weeks,
    days,
    repos: ownRepos.map((r) => ({
      name: r.name,
      description: r.description,
      stars: r.stargazers_count || 0,
      url: r.html_url,
      updatedAt: r.updated_at,
      language: r.language || "Code",
    })),
    langBytes,
  };
}

async function fetchProfileData() {
  const snapshotPath = path.join(ROOT, "data", "github-snapshot.json");
  if (process.argv.includes("--snapshot") && fs.existsSync(snapshotPath)) {
    return loadFromSnapshot(snapshotPath);
  }
  if (TOKEN) {
    try {
      return await fetchGitHubGraphQL();
    } catch (err) {
      console.warn("GraphQL failed, trying public REST:", err.message);
    }
  }
  try {
    return await fetchGitHubPublic();
  } catch (err) {
    if (fs.existsSync(snapshotPath)) {
      console.warn(`Live fetch failed (${err.message}); using snapshot.`);
      return loadFromSnapshot(snapshotPath);
    }
    throw err;
  }
}

function getTopLanguages(langBytes, limit = 5) {
  const entries = [...langBytes.entries()]
    .filter(([name, size]) => size > 0 && name !== "HTML")
    .sort((a, b) => b[1] - a[1]);
  const top = entries.slice(0, limit);
  const sum = top.reduce((s, [, v]) => s + v, 0) || 1;
  return top.map(([name, size]) => ({
    name,
    color: LANG_COLORS[name] || "#7cc6fe",
    percent: Math.max(1, Math.round((size / sum) * 100)),
  }));
}

// ---------------------------------------------------------------------------
// 1. HERO SVG (1200 x 520) — Serene Light-Blue Sky, White Clouds, Meadow & Solitary Tree
// ---------------------------------------------------------------------------
function buildHeroSvg(data) {
  const heroArt = readArtDataUri("hero-meadow.jpg");
  const stats = [
    { label: "Stars", value: formatCompact(data.totalStars) },
    { label: "Contributions", value: formatCompact(data.totalContributions) },
    { label: "Repositories", value: formatCompact(data.publicRepos) },
    { label: "Followers", value: formatCompact(data.followers) },
  ];

  // Calm frosted-white daylight glass stat cards on bottom-left (above meadow hills, clear of the tree!)
  const statsSvg = stats
    .map((s, i) => {
      const x = 52 + i * 126;
      return `
        <g transform="translate(${x}, 272)">
          <rect width="114" height="72" rx="12" fill="rgba(255, 255, 255, 0.78)" stroke="rgba(255, 255, 255, 0.94)" stroke-width="1"/>
          <text x="16" y="34" font-family="${SANS}" font-size="22" font-weight="800" fill="#0f172a">${esc(s.value)}</text>
          <text x="16" y="55" font-family="${SANS}" font-size="11.5" font-weight="600" fill="#475569">${esc(s.label)}</text>
        </g>`;
    })
    .join("");

  // Gentle organic drifting breeze pollen / sunlit leaves from the solitary tree
  const motes = [
    { x: 860, y: 245, r: 2.3, dur: "14s", delay: "0s", col: "#ffffff" },
    { x: 920, y: 195, r: 2.0, dur: "17s", delay: "3.5s", col: "#f0fdf4" },
    { x: 810, y: 285, r: 2.2, dur: "15s", delay: "7s", col: "#ffffff" },
    { x: 960, y: 270, r: 1.8, dur: "19s", delay: "10.5s", col: "#fefce8" },
  ];
  const motesSvg = motes
    .map(
      (m) =>
        `<circle cx="${m.x}" cy="${m.y}" r="${m.r}" fill="${m.col}" class="breeze" style="animation-duration:${m.dur};animation-delay:${m.delay}"/>`
    )
    .join("");

  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="520" viewBox="0 0 1200 520" role="img" aria-label="Moh. Syaeful Effendi — Full-Stack &amp; AI Developer">
  <defs>
    <clipPath id="heroClip">
      <rect x="1" y="1" width="1198" height="518" rx="18"/>
    </clipPath>
    <radialGradient id="textReadability" cx="26%" cy="32%" r="48%">
      <stop offset="0%" stop-color="#f0f9ff" stop-opacity="0.48"/>
      <stop offset="65%" stop-color="#e0f2fe" stop-opacity="0.18"/>
      <stop offset="100%" stop-color="#e0f2fe" stop-opacity="0"/>
    </radialGradient>
    <style>
      @keyframes gentleBreeze {
        0% { transform: translate(0px, 0px); opacity: 0; }
        18% { opacity: 0.65; }
        78% { opacity: 0.45; }
        100% { transform: translate(-240px, 38px); opacity: 0; }
      }
      .breeze { animation: gentleBreeze 16s ease-in-out infinite; }
    </style>
  </defs>

  <g clip-path="url(#heroClip)">
    <rect width="1200" height="520" fill="#a8d8f5"/>
    ${heroArt ? `<image href="${heroArt}" x="0" y="0" width="1200" height="520" preserveAspectRatio="xMidYMid slice"/>` : ""}

    <!-- Whisper-soft airy haze strictly behind upper-left typography so ink is effortlessly readable -->
    <rect x="0" y="0" width="760" height="390" fill="url(#textReadability)"/>

    <!-- Subtle drifting breeze motes near the solitary tree -->
    ${motesSvg}

    <!-- Clean Editorial Left Typography -->
    <text x="52" y="80" font-family="${SANS}" font-size="14" font-weight="600" letter-spacing="0.3" fill="#1e4976">${esc(config.eyebrow)}</text>
    <text x="52" y="134" font-family="${SANS}" font-size="44" font-weight="800" letter-spacing="-0.8" fill="#0f172a">${esc(config.displayName)}</text>
    <text x="52" y="168" font-family="${SANS}" font-size="15.5" font-weight="500" fill="#1e293b">${esc(config.subtitle)}</text>

    <!-- Minimal Leaf-Green Accent Quote -->
    <rect x="52" y="196" width="3" height="36" rx="1.5" fill="#4f9a53"/>
    <text x="66" y="211" font-family="${SANS}" font-size="14" font-weight="500" fill="#1e293b">${esc(config.quote)}</text>
    <text x="66" y="230" font-family="${MONO}" font-size="11.5" fill="#334155">github.com/${esc(USERNAME)}</text>

    <!-- 4 Frosted Daylight Stat Cards -->
    ${statsSvg}
  </g>

  <rect x="1" y="1" width="1198" height="518" rx="18" fill="none" stroke="#30363d" stroke-opacity="0.55" stroke-width="1.2"/>
</svg>`;
}

// ---------------------------------------------------------------------------
// 2. QUIET NATIVE SOCIAL PILLS (GitHub Dark Harmony, Zero Neon)
// ---------------------------------------------------------------------------
function socialIconPath(id, color) {
  switch (id) {
    case "website":
      return `<circle cx="19" cy="19" r="6.8" fill="none" stroke="${color}" stroke-width="1.5"/>
              <ellipse cx="19" cy="19" rx="3.1" ry="6.8" fill="none" stroke="${color}" stroke-width="1.2"/>
              <line x1="12.2" y1="19" x2="25.8" y2="19" stroke="${color}" stroke-width="1.2"/>`;
    case "linkedin":
      return `<rect x="12" y="12" width="14" height="14" rx="2.8" fill="none" stroke="${color}" stroke-width="1.5"/>
              <circle cx="15.8" cy="15.6" r="1" fill="${color}"/>
              <line x1="15.8" y1="18" x2="15.8" y2="22.8" stroke="${color}" stroke-width="1.6" stroke-linecap="round"/>
              <path d="M19 22.8v-4.6m0 1.3c0.5-0.9 1.4-1.4 2.3-1.4 1.3 0 2 0.8 2 2.2v2.5" fill="none" stroke="${color}" stroke-width="1.5" stroke-linecap="round"/>`;
    case "email":
      return `<rect x="11.5" y="13" width="15" height="12" rx="2.2" fill="none" stroke="${color}" stroke-width="1.5"/>
              <path d="M12.6 14.3l6.4 4.8 6.4-4.8" fill="none" stroke="${color}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>`;
    case "instagram":
      return `<rect x="12" y="12" width="14" height="14" rx="4" fill="none" stroke="${color}" stroke-width="1.5"/>
              <circle cx="19" cy="19" r="3.1" fill="none" stroke="${color}" stroke-width="1.5"/>
              <circle cx="22.9" cy="15.1" r="0.95" fill="${color}"/>`;
    case "tiktok":
      return `<path d="M20.4 12.2v8.4a3 3 0 1 1-2.3-2.9" fill="none" stroke="${color}" stroke-width="1.6" stroke-linecap="round"/>
              <path d="M20.4 13.7c1 1.6 2.4 2.5 4.1 2.7" fill="none" stroke="${color}" stroke-width="1.6" stroke-linecap="round"/>`;
    default:
      return `<circle cx="19" cy="19" r="5" fill="${color}"/>`;
  }
}

function buildSocialSvg(s) {
  const width = Math.max(108, Math.round(s.label.length * 8.1 + 48));
  const bg = s.highlight ? "#132232" : "#121820";
  const border = s.highlight ? "#4b8cb8" : "#26303d";

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="38" viewBox="0 0 ${width} 38" role="img" aria-label="${esc(s.label)}">
  <rect x="0.75" y="0.75" width="${width - 1.5}" height="36.5" rx="10" fill="${bg}" stroke="${border}" stroke-width="1.1"/>
  ${socialIconPath(s.id, s.accent)}
  <text x="34" y="23.5" font-family="${SANS}" font-size="13" font-weight="600" fill="${s.highlight ? "#e0f2fe" : "#d8e1eb"}">${esc(s.label)}</text>
</svg>`;
}

// ---------------------------------------------------------------------------
// 3. TOP LANGUAGES + MEADOW-TO-SKY CONTRIBUTION ACTIVITY (1200 x 304)
// ---------------------------------------------------------------------------
function buildBentoActivitySvg(data) {
  const topLangs = getTopLanguages(data.langBytes, 5);
  const actStats = computeActivityStats(data.days);

  // Left Card: Clean horizontal language bars (calm, editorial, scannable)
  const langRowsSvg = topLangs
    .map((lang, i) => {
      const y = 66 + i * 44;
      const trackW = 384;
      const fillW = Math.max(10, Math.round((trackW * lang.percent) / 100));
      return `
        <g transform="translate(24, ${y})">
          <circle cx="5" cy="7" r="4" fill="${lang.color}"/>
          <text x="18" y="11" font-family="${SANS}" font-size="13" font-weight="600" fill="#e6edf3">${esc(lang.name)}</text>
          <text x="${trackW}" y="11" text-anchor="end" font-family="${MONO}" font-size="12.5" font-weight="600" fill="#94a3b8">${lang.percent}%</text>
          <rect x="0" y="21" width="${trackW}" height="7" rx="3.5" fill="#1a222d"/>
          <rect x="0" y="21" width="${fillW}" height="7" rx="3.5" fill="${lang.color}"/>
        </g>`;
    })
    .join("");

  // Right Card: 53-week Meadow Green -> Clear Sky Blue Contribution Heatmap
  const weeks = data.weeks.slice(-53);
  const cellColors = ["#17202b", "#234f3d", "#3f8752", "#75c267", "#7cc6fe"];
  const pitch = 13.05;
  const cellSize = 10.1;
  const gridLeft = 28;
  const gridTop = 84;

  const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  let lastMonth = -1;
  let lastLabelX = -100;
  const monthLabelsSvg = weeks
    .map((w, wi) => {
      if (!w.length) return "";
      const m = new Date(`${w[0].date}T00:00:00Z`).getUTCMonth();
      const nextWeekMonth = weeks[wi + 1]?.[0]
        ? new Date(`${weeks[wi + 1][0].date}T00:00:00Z`).getUTCMonth()
        : m;
      const x = gridLeft + wi * pitch;
      if (wi === 0 && nextWeekMonth !== m) {
        lastMonth = m;
        return "";
      }
      if (m !== lastMonth && wi < weeks.length - 1 && x - lastLabelX >= 36) {
        lastMonth = m;
        lastLabelX = x;
        return `<text x="${x.toFixed(1)}" y="72" font-family="${MONO}" font-size="10.5" fill="#7d8590">${monthNames[m]}</text>`;
      }
      return "";
    })
    .join("");

  const cellsSvg = [];
  weeks.forEach((week, wi) => {
    week.forEach((day) => {
      const dow = new Date(`${day.date}T00:00:00Z`).getUTCDay();
      const x = (gridLeft + wi * pitch).toFixed(1);
      const y = (gridTop + dow * pitch).toFixed(1);
      const lvl = Math.min(4, Math.max(0, day.level || 0));
      const fill = cellColors[lvl];
      const cls =
        lvl >= 2
          ? ` class="meadow-breathe" style="animation-delay:${((wi * 0.17 + dow * 0.41) % 4.6).toFixed(2)}s"`
          : "";
      cellsSvg.push(
        `<rect x="${x}" y="${y}" width="${cellSize}" height="${cellSize}" rx="2.6" fill="${fill}"${cls}/>`
      );
    });
  });

  // Clean 30-Day Activity Sparkline
  const last30 = data.days.slice(-30);
  const sparkX = 28;
  const sparkY = 202;
  const sparkW = 692;
  const sparkH = 54;
  const maxVal = Math.max(4, ...last30.map((d) => Math.max(d.count || 0, d.level * 2)));
  const pts = last30.map((d, i) => {
    const val = Math.max(d.count || 0, d.level * 2);
    const px = sparkX + (i / Math.max(1, last30.length - 1)) * sparkW;
    const py = sparkY + sparkH - (val / maxVal) * (sparkH - 8) - 3;
    return [px, py];
  });
  let linePath = "";
  if (pts.length > 1) {
    linePath = `M ${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
    for (let i = 1; i < pts.length; i++) {
      const prev = pts[i - 1];
      const cur = pts[i];
      const midX = ((prev[0] + cur[0]) / 2).toFixed(1);
      linePath += ` C ${midX} ${prev[1].toFixed(1)}, ${midX} ${cur[1].toFixed(1)}, ${cur[0].toFixed(1)} ${cur[1].toFixed(1)}`;
    }
  }
  const areaPath =
    pts.length > 1
      ? `${linePath} L ${(sparkX + sparkW).toFixed(1)} ${(sparkY + sparkH).toFixed(1)} L ${sparkX} ${(sparkY + sparkH).toFixed(1)} Z`
      : "";

  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="304" viewBox="0 0 1200 304" role="img" aria-label="Top Languages and Contribution Activity">
  <defs>
    <linearGradient id="waveLine" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#76c268"/>
      <stop offset="100%" stop-color="#7cc6fe"/>
    </linearGradient>
    <linearGradient id="waveFill" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#7cc6fe" stop-opacity="0.22"/>
      <stop offset="100%" stop-color="#76c268" stop-opacity="0"/>
    </linearGradient>
    <style>
      @keyframes meadowBreathe {
        0%, 100% { opacity: 0.82; }
        50% { opacity: 1; }
      }
      .meadow-breathe { animation: meadowBreathe 4.8s ease-in-out infinite; }
    </style>
  </defs>

  <!-- LEFT CARD: Top Languages -->
  <g>
    <rect x="0.75" y="0.75" width="430.5" height="302.5" rx="16" fill="#0d1117" stroke="#26303d" stroke-width="1.2"/>
    <text x="24" y="36" font-family="${SANS}" font-size="16" font-weight="700" fill="#f0f6fc">Top Languages</text>
    <text x="408" y="35" text-anchor="end" font-family="${SANS}" font-size="11.5" fill="#7d8590">Across public repos</text>
    ${langRowsSvg}
  </g>

  <!-- RIGHT CARD: Contribution Activity -->
  <g transform="translate(450, 0)">
    <rect x="0.75" y="0.75" width="748.5" height="302.5" rx="16" fill="#0d1117" stroke="#26303d" stroke-width="1.2"/>
    <text x="28" y="34" font-family="${SANS}" font-size="16" font-weight="700" fill="#f0f6fc">Contribution Activity</text>
    <text x="28" y="52" font-family="${SANS}" font-size="12" fill="#7cc6fe">${formatCompact(data.totalContributions)} contributions in the last year</text>

    <!-- Legend -->
    <g transform="translate(566, 22)">
      <text x="0" y="12" font-family="${SANS}" font-size="11" fill="#7d8590">Less</text>
      <rect x="32" y="3" width="10" height="10" rx="2.5" fill="#17202b"/>
      <rect x="46" y="3" width="10" height="10" rx="2.5" fill="#234f3d"/>
      <rect x="60" y="3" width="10" height="10" rx="2.5" fill="#3f8752"/>
      <rect x="74" y="3" width="10" height="10" rx="2.5" fill="#75c267"/>
      <rect x="88" y="3" width="10" height="10" rx="2.5" fill="#7cc6fe"/>
      <text x="106" y="12" font-family="${SANS}" font-size="11" fill="#7d8590">More</text>
    </g>

    <!-- Heatmap -->
    ${monthLabelsSvg}
    ${cellsSvg.join("")}

    <!-- Subtle 30-Day Activity Curve -->
    <line x1="28" y1="190" x2="720" y2="190" stroke="#1e2733" stroke-width="1"/>
    ${areaPath ? `<path d="${areaPath}" fill="url(#waveFill)"/>` : ""}
    ${linePath ? `<path d="${linePath}" fill="none" stroke="url(#waveLine)" stroke-width="2" stroke-linecap="round"/>` : ""}

    <text x="28" y="282" font-family="${SANS}" font-size="11.5" fill="#7d8590">Last 30 days · Peak <tspan fill="#e6edf3" font-weight="600">${actStats.peakCount} commits/day</tspan></text>
    <text x="720" y="282" text-anchor="end" font-family="${SANS}" font-size="11.5" fill="#7d8590"><tspan fill="#76c268" font-weight="600">${actStats.activeDays}</tspan> active days this year</text>
  </g>
</svg>`;
}

// ---------------------------------------------------------------------------
// 4. CLEAN EDITORIAL CLICKABLE PROJECT CARDS (388 x 176 each)
// ---------------------------------------------------------------------------
function buildProjectCardSvg(projCfg, repoData) {
  const title = repoData?.name || projCfg.repo;
  const desc = projCfg.customDescription || repoData?.description || "";
  const lang = repoData?.language || "Code";
  const langCol = LANG_COLORS[lang] || projCfg.accent || "#7cc6fe";
  const stars = repoData?.stars ?? 0;
  const updated = relativeTime(repoData?.updatedAt);
  const accent = projCfg.accent || "#7cc6fe";

  const lines = wrapText(desc, 47, 3);
  const descSvg = lines
    .map(
      (line, i) =>
        `<text x="24" y="${74 + i * 20}" font-family="${SANS}" font-size="13" fill="#94a3b8">${esc(line)}</text>`
    )
    .join("");

  return `<svg xmlns="http://www.w3.org/2000/svg" width="388" height="176" viewBox="0 0 388 176" role="img" aria-label="Project: ${esc(title)}">
  <rect x="0.75" y="0.75" width="386.5" height="174.5" rx="16" fill="#0d1117" stroke="#26303d" stroke-width="1.2"/>
  <rect x="24" y="20" width="28" height="3" rx="1.5" fill="${accent}"/>

  <text x="24" y="48" font-family="${SANS}" font-size="17" font-weight="700" fill="#f0f6fc">${esc(title)}</text>
  <text x="364" y="47" text-anchor="end" font-family="${SANS}" font-size="15" fill="#7d8590">↗</text>

  ${descSvg}

  <line x1="24" y1="134" x2="364" y2="134" stroke="#1e2733" stroke-width="1"/>
  <circle cx="30" cy="154" r="4.5" fill="${langCol}"/>
  <text x="42" y="158" font-family="${SANS}" font-size="12" font-weight="600" fill="#cbd5e1">${esc(lang)}</text>
  <text x="148" y="158" font-family="${MONO}" font-size="11.5" fill="#94a3b8">★ ${stars}</text>
  <text x="364" y="158" text-anchor="end" font-family="${SANS}" font-size="11.5" fill="#7d8590">Updated ${esc(updated)}</text>
</svg>`;
}

// ---------------------------------------------------------------------------
// 5. CLEAN ABOUT & TECH STACK CARD (1200 x 244)
// ---------------------------------------------------------------------------
function buildArsenalSvg() {
  const colW = 368;
  const gap = 24;

  const colsSvg = config.arsenal
    .map((group, gi) => {
      const gx = 24 + gi * (colW + gap);
      const chipsSvg = group.items
        .map((item, ii) => {
          const col = ii % 4;
          const row = Math.floor(ii / 4);
          const chipW = 86;
          const chipH = 28;
          const cx = col * (chipW + 8);
          const cy = 32 + row * (chipH + 8);
          return `
            <g transform="translate(${cx}, ${cy})">
              <rect width="${chipW}" height="${chipH}" rx="7" fill="#151b24" stroke="#26303d" stroke-width="1"/>
              <text x="${chipW / 2}" y="18.5" text-anchor="middle" font-family="${SANS}" font-size="11.5" font-weight="500" fill="#cbd5e1">${esc(item)}</text>
            </g>`;
        })
        .join("");

      return `
        <g transform="translate(${gx}, 126)">
          <circle cx="5" cy="10" r="3.8" fill="${group.accent}"/>
          <text x="17" y="14.5" font-family="${SANS}" font-size="13.5" font-weight="700" fill="#e6edf3">${esc(group.title)}</text>
          ${chipsSvg}
        </g>`;
    })
    .join("");

  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="244" viewBox="0 0 1200 244" role="img" aria-label="About Moh. Syaeful Effendi and Tech Stack">
  <rect x="0.75" y="0.75" width="1198.5" height="242.5" rx="16" fill="#0d1117" stroke="#26303d" stroke-width="1.2"/>

  <text x="24" y="36" font-family="${SANS}" font-size="16" font-weight="700" fill="#f0f6fc">About</text>
  <text x="24" y="64" font-family="${SANS}" font-size="13.5" fill="#cbd5e1">${esc(config.aboutLines[0])}</text>
  <text x="24" y="88" font-family="${SANS}" font-size="13.5" fill="#94a3b8">${esc(config.aboutLines[1])}</text>

  <line x1="24" y1="108" x2="1176" y2="108" stroke="#1e2733" stroke-width="1"/>
  ${colsSvg}
</svg>`;
}

// ---------------------------------------------------------------------------
// 6. README.md COMPOSER (Includes Restored Classic GitHub Streak Widget!)
// ---------------------------------------------------------------------------
function buildReadme(data) {
  const repoMap = new Map(data.repos.map((r) => [r.name.toLowerCase(), r]));

  const socialLinks = config.socials
    .map(
      (s) =>
        `  <a href="${s.url}" target="_blank" rel="noopener noreferrer"><img src="./assets/social-${s.id}.svg" alt="${s.label}" height="38" /></a>`
    )
    .join("\n");

  const projectLinks = config.featuredProjects
    .map((p, i) => {
      const repo = repoMap.get(p.repo.toLowerCase());
      const href = p.liveUrl || repo?.url || `https://github.com/${USERNAME}/${p.repo}`;
      return `<a href="${href}" target="_blank" rel="noopener noreferrer"><img src="./assets/project-${i + 1}.svg" alt="${p.repo}" width="32.4%" /></a>`;
    })
    .join("&nbsp;");

  const streakUrl = `https://streak-stats.demolab.com?user=${USERNAME}&theme=dark&background=0D1117&border=26303D&stroke=26303D&ring=7CC6FE&fire=7EC472&currStreakNum=F0F6FC&sideNums=F0F6FC&currStreakLabel=7CC6FE&sideLabels=94A3B8&dates=8B949E&border_radius=14`;

  return `<!-- Auto-generated by scripts/generate.mjs — Sky & Meadow Edition -->
<div align="center">
  <img src="./assets/hero.svg" alt="Moh. Syaeful Effendi — Full-Stack &amp; AI Developer" width="100%" />
</div>

<div align="center">
${socialLinks}
</div>

<div align="center">
  <img src="./assets/bento-activity.svg" alt="Top Languages &amp; Contribution Activity" width="100%" />
</div>

<div align="center">
  <img src="${streakUrl}" alt="GitHub Streak" />
</div>

<div align="center">
${projectLinks}
</div>

<div align="center">
  <img src="./assets/arsenal.svg" alt="About &amp; Tech Stack" width="100%" />
</div>

<p align="center">
  <sub>Auto-synced daily via GitHub Actions</sub>
</p>
`;
}

async function main() {
  const data = await fetchProfileData();
  console.log(
    `Synced @${USERNAME}: ${data.totalContributions} contributions, ${data.publicRepos} repos, ${data.totalStars} stars, ${data.followers} followers.`
  );

  fs.writeFileSync(path.join(ASSETS_DIR, "hero.svg"), buildHeroSvg(data), "utf8");
  for (const s of config.socials) {
    fs.writeFileSync(path.join(ASSETS_DIR, `social-${s.id}.svg`), buildSocialSvg(s), "utf8");
  }
  fs.writeFileSync(path.join(ASSETS_DIR, "bento-activity.svg"), buildBentoActivitySvg(data), "utf8");

  const repoMap = new Map(data.repos.map((r) => [r.name.toLowerCase(), r]));
  config.featuredProjects.forEach((p, i) => {
    const repoData = repoMap.get(p.repo.toLowerCase());
    fs.writeFileSync(path.join(ASSETS_DIR, `project-${i + 1}.svg`), buildProjectCardSvg(p, repoData), "utf8");
  });

  fs.writeFileSync(path.join(ASSETS_DIR, "arsenal.svg"), buildArsenalSvg(), "utf8");
  fs.writeFileSync(path.join(ROOT, "README.md"), buildReadme(data), "utf8");

  console.log("Generated serene Sky & Meadow SVGs and README.md!");
}

main().catch((err) => {
  console.error("Failed to generate profile:", err);
  process.exit(1);
});
