/**
 * Galaxy Purple & Luminous Sky-Blue Cloud — Cinematic GitHub Profile SVG Generator
 * Zero external dependencies (Node.js 20+ native fetch).
 * Works locally (public GitHub API + public contributions calendar) AND inside GitHub Actions (GraphQL API).
 */
import fs from "node:fs";
import path from "node:path";
import https from "node:https";
import dns from "node:dns";
import { fileURLToPath } from "node:url";

dns.setDefaultResultOrder("ipv4first");

function requestText(urlStr, { method = "GET", headers = {}, body = null, timeoutMs = 20000 } = {}) {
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
  JavaScript: "#facc15",
  TypeScript: "#38bdf8",
  Python: "#60a5fa",
  PHP: "#a78bfa",
  Dart: "#22d3ee",
  Vue: "#34d399",
  CSS: "#c084fc",
  HTML: "#fb923c",
  Blade: "#f472b6",
  GDScript: "#7dd3fc",
  Shell: "#94a3b8",
  Java: "#f59e0b",
};

const LANG_ABBR = {
  JavaScript: "JS",
  TypeScript: "TS",
  Python: "PY",
  PHP: "PHP",
  Dart: "DART",
  Vue: "VUE",
  CSS: "CSS",
  HTML: "HTML",
  Blade: "BLD",
  GDScript: "GD",
  Shell: "SH",
};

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
  if (!isoStr) return "Recently";
  const diffMs = Date.now() - new Date(isoStr).getTime();
  const hours = Math.max(1, Math.floor(diffMs / 3_600_000));
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  const months = Math.floor(days / 30);
  if (months < 12) return `${months}mo ago`;
  return `${Math.floor(months / 12)}y ago`;
}

function wrapText(text, maxChars = 36, maxLines = 3) {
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
  // Ellipsize last line if overflowed
  const usedWords = lines.join(" ").split(/\s+/).length;
  if (usedWords < words.length && lines.length > 0) {
    let last = lines[lines.length - 1];
    if (last.length > maxChars - 3) last = last.slice(0, maxChars - 3);
    lines[lines.length - 1] = `${last.replace(/[.,;:\s]+$/, "")}...`;
  }
  return lines;
}

function computeStreaks(days) {
  if (!days.length) return { current: 0, longest: 0, activeDays: 0, peakLevel: 0 };
  const sorted = [...days].sort((a, b) => a.date.localeCompare(b.date));
  let longest = 0;
  let run = 0;
  let activeDays = 0;
  let peakCount = 0;

  for (const d of sorted) {
    const active = d.count > 0 || d.level > 0;
    if (active) {
      activeDays++;
      run++;
      if (run > longest) longest = run;
    } else {
      run = 0;
    }
    if (d.count > peakCount) peakCount = d.count;
  }

  // Current streak: check from last day (allow today to still be 0 if yesterday was active)
  let current = 0;
  let idx = sorted.length - 1;
  if (idx >= 0 && !(sorted[idx].count > 0 || sorted[idx].level > 0)) {
    idx--;
  }
  while (idx >= 0 && (sorted[idx].count > 0 || sorted[idx].level > 0)) {
    current++;
    idx--;
  }
  return { current, longest, activeDays, peakCount };
}

async function fetchGitHubGraphQL() {
  const query = `
    query($login: String!) {
      user(login: $login) {
        name
        followers { totalCount }
        repositories(first: 100, ownerAffiliations: OWNER, isFork: false, privacy: PUBLIC, orderBy: { field: UPDATED_AT, direction: DESC }) {
          totalCount
          nodes {
            name
            description
            stargazerCount
            url
            updatedAt
            primaryLanguage { name color }
            languages(first: 8, orderBy: { field: SIZE, direction: DESC }) {
              edges {
                size
                node { name color }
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
      "User-Agent": "SyaefulEffendi-Galaxy-Profile",
    },
    body: JSON.stringify({ query, variables: { login: USERNAME } }),
  });

  if (!res.ok) throw new Error(`GraphQL HTTP ${res.status}`);
  const json = JSON.parse(res.text);
  if (json.errors || !json.data?.user) {
    throw new Error(`GraphQL error: ${JSON.stringify(json.errors || "no user")}`);
  }

  const u = json.data.user;
  const levelMap = { NONE: 0, FIRST_QUARTILE: 1, SECOND_QUARTILE: 2, THIRD_QUARTILE: 3, FOURTH_QUARTILE: 4 };
  const repos = u.repositories.nodes || [];
  const totalStars = repos.reduce((s, r) => s + (r.stargazerCount || 0), 0);

  const langBytes = new Map();
  for (const r of repos) {
    for (const edge of r.languages?.edges || []) {
      const name = edge.node.name;
      langBytes.set(name, (langBytes.get(name) || 0) + edge.size);
    }
  }

  const weeks = (u.contributionsCollection?.contributionCalendar?.weeks || []).map((w) =>
    w.contributionDays.map((d) => ({
      date: d.date,
      count: d.contributionCount,
      level: levelMap[d.contributionLevel] ?? (d.contributionCount > 0 ? 1 : 0),
    }))
  );
  const flatDays = weeks.flat();

  return {
    totalStars,
    publicRepos: u.repositories.totalCount,
    followers: u.followers.totalCount,
    totalContributions: u.contributionsCollection.contributionCalendar.totalContributions,
    weeks,
    days: flatDays,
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

function parseContribHtml(html) {
  const totalMatch = html.match(/([\d,]+)\s+contributions?\s+in\s+the\s+last\s+year/i);
  const totalContributions = totalMatch ? Number(totalMatch[1].replace(/,/g, "")) : 333;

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

async function fetchGitHubPublic() {
  const headers = { "User-Agent": "SyaefulEffendi-Galaxy-Profile", Accept: "application/vnd.github+json" };
  const [userRes, reposRes, contribRes] = await Promise.all([
    requestText(`https://api.github.com/users/${USERNAME}`, { headers, timeoutMs: 8000 }),
    requestText(`https://api.github.com/users/${USERNAME}/repos?per_page=100&sort=updated`, { headers, timeoutMs: 8000 }),
    requestText(`https://github.com/users/${USERNAME}/contributions`, { headers: { "User-Agent": "SyaefulEffendi-Galaxy-Profile" }, timeoutMs: 8000 }),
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
    console.log("Loading GitHub profile from local snapshot...");
    return loadFromSnapshot(snapshotPath);
  }
  if (TOKEN) {
    try {
      console.log("Fetching live GitHub profile via GraphQL API...");
      return await fetchGitHubGraphQL();
    } catch (err) {
      console.warn("GraphQL fetch failed, falling back to public API:", err.message);
    }
  }
  try {
    console.log("Fetching live GitHub profile via Public REST & Contributions Calendar...");
    return await fetchGitHubPublic();
  } catch (err) {
    if (fs.existsSync(snapshotPath)) {
      console.warn(`Live fetch failed (${err.message}); falling back to snapshot ${snapshotPath}`);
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
    abbr: LANG_ABBR[name] || name.slice(0, 3).toUpperCase(),
    color: LANG_COLORS[name] || "#7dd3fc",
    percent: Math.max(1, Math.round((size / sum) * 100)),
  }));
}

// ---------------------------------------------------------------------------
// 1. HERO SVG (1200 x 460) — Cinematic Galaxy Purple + Luminous Sky-Blue Clouds
// ---------------------------------------------------------------------------
function buildHeroSvg(data) {
  const heroBg = readArtDataUri("hero-bg.jpg");
  const thumb1 = readArtDataUri("thumb-1.jpg");
  const thumb2 = readArtDataUri("thumb-2.jpg");
  const thumb3 = readArtDataUri("thumb-3.jpg");

  const stats = [
    { label: "STARS", value: formatCompact(data.totalStars), color: "#7dd3fc" },
    { label: "CONTRIBUTIONS", value: formatCompact(data.totalContributions), color: "#c084fc" },
    { label: "REPOSITORIES", value: formatCompact(data.publicRepos), color: "#38bdf8" },
    { label: "FOLLOWERS", value: formatCompact(data.followers), color: "#e9d5ff" },
  ];

  // Build status pills
  let pillX = 42;
  const pillsSvg = config.statusPills
    .map((p, i) => {
      const w = Math.max(92, p.label.length * 8 + 42);
      const x = pillX;
      pillX += w + 10;
      return `
        <g transform="translate(${x}, 212)">
          <rect width="${w}" height="28" rx="14" fill="rgba(10, 12, 32, 0.78)" stroke="${p.color}" stroke-opacity="0.55" stroke-width="1"/>
          <circle cx="15" cy="14" r="4" fill="${p.color}" class="pulse-dot" style="animation-delay:${i * 0.55}s"/>
          <circle cx="15" cy="14" r="7" fill="${p.color}" opacity="0.22" class="pulse-ring" style="animation-delay:${i * 0.55}s"/>
          <text x="27" y="18.5" font-family="${SANS}" font-size="12.5" font-weight="600" fill="#e2e8f0">${esc(p.label)}</text>
        </g>`;
    })
    .join("");

  // Build 4 stat glass tiles
  const statsSvg = stats
    .map((s, i) => {
      const x = 42 + i * 126;
      return `
        <g transform="translate(${x}, 318)">
          <rect width="116" height="86" rx="14" fill="rgba(8, 10, 26, 0.78)" stroke="url(#tileBorder)" stroke-width="1"/>
          <rect x="1" y="1" width="114" height="28" rx="13" fill="url(#tileSheen)" opacity="0.45"/>
          <text x="16" y="42" font-family="${SANS}" font-size="25" font-weight="800" fill="${s.color}">${esc(s.value)}</text>
          <text x="16" y="65" font-family="${MONO}" font-size="10" font-weight="600" letter-spacing="0.9" fill="#94a3b8">${esc(s.label)}</text>
        </g>`;
    })
    .join("");

  // Build 3 right-side cosmic thumbnails
  const thumbs = [
    { uri: thumb1, label: "✦  GALAXY CLOUDS", y: 34, delay: "0s" },
    { uri: thumb2, label: "◈  FULL-STACK", y: 170, delay: "2.2s" },
    { uri: thumb3, label: "❖  AI & ML", y: 306, delay: "4.4s" },
  ];
  const thumbsSvg = thumbs
    .map(
      (t, idx) => `
      <g transform="translate(966, ${t.y})">
        <defs>
          <clipPath id="thumbClip${idx}">
            <rect width="194" height="120" rx="14"/>
          </clipPath>
        </defs>
        <rect width="194" height="120" rx="14" fill="#0b0d20"/>
        ${t.uri ? `<image href="${t.uri}" width="194" height="120" preserveAspectRatio="xMidYMid slice" clip-path="url(#thumbClip${idx})"/>` : ""}
        <g clip-path="url(#thumbClip${idx})">
          <rect x="0" y="74" width="194" height="46" fill="url(#thumbFade)"/>
          <rect x="-80" y="0" width="54" height="120" fill="url(#sheenGrad)" class="thumb-sheen" style="animation-delay:${t.delay}"/>
        </g>
        <rect width="194" height="120" rx="14" fill="none" stroke="url(#thumbBorder)" stroke-width="1.25"/>
        <rect x="10" y="90" width="116" height="20" rx="10" fill="rgba(7, 8, 22, 0.72)" stroke="rgba(125, 211, 252, 0.35)" stroke-width="0.8"/>
        <text x="20" y="103.5" font-family="${MONO}" font-size="9.5" font-weight="600" letter-spacing="0.6" fill="#e0f2fe">${esc(t.label)}</text>
      </g>`
    )
    .join("");

  // Twinkling animated star overlay points
  const stars = [
    [520, 48, 1.8, 0.2], [585, 92, 2.2, 1.1], [640, 42, 1.5, 2.3],
    [720, 60, 2.0, 0.7], [848, 52, 2.3, 1.6], [912, 88, 1.8, 2.8],
    [490, 145, 1.6, 1.9], [928, 182, 2.0, 0.5], [888, 232, 1.7, 2.1],
    [555, 220, 1.5, 3.0], [340, 34, 1.5, 1.4], [190, 28, 1.4, 2.6],
  ];
  const starsSvg = stars
    .map(
      ([cx, cy, r, d]) =>
        `<circle cx="${cx}" cy="${cy}" r="${r}" fill="#e0f2fe" class="twinkle" style="animation-delay:${d}s"/>`
    )
    .join("");

  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="460" viewBox="0 0 1200 460" role="img" aria-label="Moh. Syaeful Effendi — Cinematic Galaxy Profile">
  <defs>
    <clipPath id="heroClip">
      <rect x="1" y="1" width="1198" height="458" rx="22"/>
    </clipPath>
    <linearGradient id="heroBorder" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#a855f7" stop-opacity="0.72"/>
      <stop offset="48%" stop-color="#38bdf8" stop-opacity="0.78"/>
      <stop offset="100%" stop-color="#7c3aed" stop-opacity="0.58"/>
    </linearGradient>
    <linearGradient id="leftScrim" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#050412" stop-opacity="0.86"/>
      <stop offset="42%" stop-color="#09071d" stop-opacity="0.58"/>
      <stop offset="68%" stop-color="#09071d" stop-opacity="0.12"/>
      <stop offset="100%" stop-color="#050412" stop-opacity="0.24"/>
    </linearGradient>
    <linearGradient id="nameGrad" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#7dd3fc"/>
      <stop offset="52%" stop-color="#c084fc"/>
      <stop offset="100%" stop-color="#38bdf8"/>
    </linearGradient>
    <linearGradient id="quoteBar" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#38bdf8"/>
      <stop offset="100%" stop-color="#a855f7"/>
    </linearGradient>
    <linearGradient id="tileBorder" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#7dd3fc" stop-opacity="0.42"/>
      <stop offset="100%" stop-color="#a855f7" stop-opacity="0.32"/>
    </linearGradient>
    <linearGradient id="tileSheen" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#bae6fd" stop-opacity="0.16"/>
      <stop offset="100%" stop-color="#bae6fd" stop-opacity="0"/>
    </linearGradient>
    <linearGradient id="thumbBorder" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#7dd3fc" stop-opacity="0.65"/>
      <stop offset="100%" stop-color="#c084fc" stop-opacity="0.55"/>
    </linearGradient>
    <linearGradient id="thumbFade" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#060514" stop-opacity="0"/>
      <stop offset="100%" stop-color="#060514" stop-opacity="0.78"/>
    </linearGradient>
    <linearGradient id="sheenGrad" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#ffffff" stop-opacity="0"/>
      <stop offset="50%" stop-color="#bae6fd" stop-opacity="0.22"/>
      <stop offset="100%" stop-color="#ffffff" stop-opacity="0"/>
    </linearGradient>
    <linearGradient id="meteorGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#e0f2fe" stop-opacity="0"/>
      <stop offset="75%" stop-color="#7dd3fc" stop-opacity="0.85"/>
      <stop offset="100%" stop-color="#ffffff" stop-opacity="1"/>
    </linearGradient>
    <filter id="textGlow" x="-20%" y="-20%" width="140%" height="140%">
      <feGaussianBlur stdDeviation="4" result="blur"/>
      <feMerge>
        <feMergeNode in="blur"/>
        <feMergeNode in="SourceGraphic"/>
      </feMerge>
    </filter>
    <style>
      @keyframes twinkle {
        0%, 100% { opacity: 0.25; }
        50% { opacity: 1; }
      }
      @keyframes pulseDot {
        0%, 100% { opacity: 0.72; }
        50% { opacity: 1; }
      }
      @keyframes pulseRing {
        0%, 100% { opacity: 0.10; }
        50% { opacity: 0.42; }
      }
      @keyframes shoot1 {
        0% { transform: translate(-40px, -20px); opacity: 0; }
        6% { opacity: 1; }
        16% { transform: translate(230px, 105px); opacity: 0; }
        100% { transform: translate(230px, 105px); opacity: 0; }
      }
      @keyframes shoot2 {
        0%, 45% { transform: translate(-30px, -15px); opacity: 0; }
        51% { opacity: 0.9; }
        61% { transform: translate(190px, 85px); opacity: 0; }
        100% { transform: translate(190px, 85px); opacity: 0; }
      }
      @keyframes thumbSheen {
        0%, 72% { transform: translateX(-80px) skewX(-22deg); }
        100% { transform: translateX(300px) skewX(-22deg); }
      }
      .twinkle { animation: twinkle 3.6s ease-in-out infinite; }
      .pulse-dot { animation: pulseDot 2.4s ease-in-out infinite; }
      .pulse-ring { animation: pulseRing 2.4s ease-in-out infinite; }
      .meteor1 { animation: shoot1 7.5s linear infinite; }
      .meteor2 { animation: shoot2 10.5s linear infinite; }
      .thumb-sheen { animation: thumbSheen 6.6s ease-in-out infinite; }
    </style>
  </defs>

  <!-- Clipped Cosmic Scene -->
  <g clip-path="url(#heroClip)">
    <rect width="1200" height="460" fill="#070615"/>
    ${heroBg ? `<image href="${heroBg}" x="0" y="0" width="1200" height="460" preserveAspectRatio="xMidYMid slice"/>` : ""}
    <rect width="1200" height="460" fill="url(#leftScrim)"/>

    <!-- Animated Starlight & Shooting Stars -->
    ${starsSvg}
    <g transform="translate(520, 36)">
      <line x1="0" y1="0" x2="72" y2="33" stroke="url(#meteorGrad)" stroke-width="2" stroke-linecap="round" class="meteor1"/>
    </g>
    <g transform="translate(740, 22)">
      <line x1="0" y1="0" x2="58" y2="26" stroke="url(#meteorGrad)" stroke-width="1.6" stroke-linecap="round" class="meteor2"/>
    </g>

    <!-- Eyebrow Pill -->
    <g transform="translate(42, 34)">
      <rect width="346" height="28" rx="14" fill="rgba(12, 14, 38, 0.78)" stroke="rgba(125, 211, 252, 0.42)" stroke-width="1"/>
      <circle cx="16" cy="14" r="4" fill="#38bdf8" class="pulse-dot"/>
      <text x="28" y="18" font-family="${MONO}" font-size="10.5" font-weight="600" letter-spacing="1.0" fill="#bae6fd">${esc(config.eyebrow)}</text>
    </g>

    <!-- Display Name -->
    <text x="42" y="114" font-family="${SANS}" font-size="44" font-weight="800" letter-spacing="1.5" fill="#f8fafc">${esc(config.displayNameLine1)}</text>
    <text x="42" y="160" font-family="${SANS}" font-size="44" font-weight="800" letter-spacing="1.5" fill="url(#nameGrad)" filter="url(#textGlow)">${esc(config.displayNameLine2)}</text>

    <!-- Subtitle -->
    <text x="42" y="191" font-family="${SANS}" font-size="14.5" font-weight="500" fill="#cbd5e1">${esc(config.subtitle)}</text>

    <!-- Animated Status Pills -->
    ${pillsSvg}

    <!-- Quote -->
    <g transform="translate(42, 260)">
      <rect width="3.5" height="36" rx="2" fill="url(#quoteBar)"/>
      <text x="15" y="15" font-family="${SANS}" font-size="13.5" font-style="italic" fill="#e0f2fe">&quot;${esc(config.quote)}&quot;</text>
      <text x="15" y="33" font-family="${MONO}" font-size="10.5" fill="#94a3b8">github.com/${esc(USERNAME)}  ·  Open to Innovative Collaborations</text>
    </g>

    <!-- 4 Live Stat Bento Tiles -->
    ${statsSvg}

    <!-- Right-side 3 Cosmic Story Frames -->
    ${thumbsSvg}
  </g>

  <!-- Crisp Outer Galaxy Gradient Border -->
  <rect x="1" y="1" width="1198" height="458" rx="22" fill="none" stroke="url(#heroBorder)" stroke-width="1.5"/>
</svg>`;
}

// ---------------------------------------------------------------------------
// 2. CLICKABLE SOCIAL PILL SVGS (Matched to Galaxy Glass Theme)
// ---------------------------------------------------------------------------
function socialIconPath(id, color) {
  switch (id) {
    case "website":
      return `<circle cx="20" cy="21" r="7.5" fill="none" stroke="${color}" stroke-width="1.6"/>
              <ellipse cx="20" cy="21" rx="3.4" ry="7.5" fill="none" stroke="${color}" stroke-width="1.3"/>
              <line x1="12.5" y1="21" x2="27.5" y2="21" stroke="${color}" stroke-width="1.3"/>`;
    case "linkedin":
      return `<rect x="12.5" y="13.5" width="15" height="15" rx="3" fill="none" stroke="${color}" stroke-width="1.6"/>
              <circle cx="16.5" cy="17.2" r="1.1" fill="${color}"/>
              <line x1="16.5" y1="19.8" x2="16.5" y2="25" stroke="${color}" stroke-width="1.7" stroke-linecap="round"/>
              <path d="M20 25v-5.2m0 1.4c0.6-1 1.5-1.5 2.5-1.5 1.4 0 2.2 0.9 2.2 2.4V25" fill="none" stroke="${color}" stroke-width="1.6" stroke-linecap="round"/>`;
    case "email":
      return `<rect x="12" y="14.5" width="16" height="13" rx="2.5" fill="none" stroke="${color}" stroke-width="1.6"/>
              <path d="M13.2 16l6.8 5.2 6.8-5.2" fill="none" stroke="${color}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>`;
    case "instagram":
      return `<rect x="12.5" y="13.5" width="15" height="15" rx="4.2" fill="none" stroke="${color}" stroke-width="1.6"/>
              <circle cx="20" cy="21" r="3.4" fill="none" stroke="${color}" stroke-width="1.6"/>
              <circle cx="24.2" cy="16.8" r="1" fill="${color}"/>`;
    case "tiktok":
      return `<path d="M21.5 13.5v9.2a3.3 3.3 0 1 1-2.5-3.2" fill="none" stroke="${color}" stroke-width="1.7" stroke-linecap="round"/>
              <path d="M21.5 15.2c1.1 1.8 2.6 2.7 4.5 2.9" fill="none" stroke="${color}" stroke-width="1.7" stroke-linecap="round"/>`;
    default:
      return `<circle cx="20" cy="21" r="6" fill="${color}"/>`;
  }
}

function buildSocialSvg(s) {
  const width = Math.max(114, Math.round(s.label.length * 8.4 + 54));
  const bg = s.highlight ? "url(#pillBg)" : "#0b0d1f";
  const border = s.highlight ? "url(#pillBorderHi)" : "url(#pillBorder)";

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="42" viewBox="0 0 ${width} 42" role="img" aria-label="${esc(s.label)}">
  <defs>
    <linearGradient id="pillBg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#1e1348"/>
      <stop offset="100%" stop-color="#0d2240"/>
    </linearGradient>
    <linearGradient id="pillBorderHi" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#a855f7"/>
      <stop offset="100%" stop-color="#38bdf8"/>
    </linearGradient>
    <linearGradient id="pillBorder" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#7c3aed" stop-opacity="0.55"/>
      <stop offset="100%" stop-color="#38bdf8" stop-opacity="0.55"/>
    </linearGradient>
  </defs>
  <rect x="1" y="1" width="${width - 2}" height="40" rx="12" fill="${bg}" stroke="${border}" stroke-width="${s.highlight ? 1.5 : 1.1}"/>
  ${socialIconPath(s.id, s.accent)}
  <text x="36" y="25.5" font-family="${SANS}" font-size="13" font-weight="600" fill="${s.highlight ? "#f0f9ff" : "#e2e8f0"}">${esc(s.label)}</text>
</svg>`;
}

// ---------------------------------------------------------------------------
// 3. MIDDLE BENTO SVG (1200 x 342) — Top Languages + Animated Galaxy Contribution Matrix
// ---------------------------------------------------------------------------
function buildBentoActivitySvg(data) {
  const topLangs = getTopLanguages(data.langBytes, 5);
  const streaks = computeStreaks(data.days);

  // Left panel: 5 vertical language mini-cards (inspired by #2 Cinematic!)
  const langCardsSvg = topLangs
    .map((lang, i) => {
      const cardW = 80;
      const gap = 10;
      const x = 22 + i * (cardW + gap);
      const fillW = Math.max(8, Math.round(((cardW - 20) * lang.percent) / 100));
      return `
        <g transform="translate(${x}, 62)">
          <rect width="${cardW}" height="148" rx="14" fill="#101228" stroke="rgba(125, 211, 252, 0.20)" stroke-width="1"/>
          <rect x="1" y="1" width="${cardW - 2}" height="42" rx="13" fill="url(#cardTopGlow)" opacity="0.35"/>
          <rect x="20" y="18" width="40" height="40" rx="11" fill="${lang.color}" fill-opacity="0.14" stroke="${lang.color}" stroke-opacity="0.55" stroke-width="1.2"/>
          <text x="40" y="42.5" text-anchor="middle" font-family="${MONO}" font-size="${lang.abbr.length > 3 ? 11 : 13}" font-weight="800" fill="${lang.color}">${esc(lang.abbr)}</text>
          <text x="40" y="82" text-anchor="middle" font-family="${SANS}" font-size="${lang.name.length >= 9 ? 10.5 : 11.5}" font-weight="600" fill="#e2e8f0">${esc(lang.name.length > 11 ? lang.name.slice(0, 10) + "…" : lang.name)}</text>
          <text x="40" y="106" text-anchor="middle" font-family="${MONO}" font-size="15" font-weight="800" fill="#f8fafc">${lang.percent}%</text>
          <rect x="10" y="124" width="${cardW - 20}" height="5" rx="2.5" fill="#1b1f3b"/>
          <rect x="10" y="124" width="${fillW}" height="5" rx="2.5" fill="${lang.color}"/>
        </g>`;
    })
    .join("");

  // Bottom 3 live streak pills inside Left Card
  const streakItems = [
    { label: "CURRENT STREAK", val: `${streaks.current}d`, color: "#38bdf8" },
    { label: "LONGEST STREAK", val: `${streaks.longest}d`, color: "#c084fc" },
    { label: "ACTIVE DAYS", val: `${streaks.activeDays}d`, color: "#7dd3fc" },
  ];
  const streakCardsSvg = streakItems
    .map((st, i) => {
      const w = 138;
      const x = 22 + i * (w + 13);
      return `
        <g transform="translate(${x}, 228)">
          <rect width="${w}" height="88" rx="14" fill="#0f1126" stroke="${st.color}" stroke-opacity="0.32" stroke-width="1"/>
          <text x="16" y="38" font-family="${SANS}" font-size="24" font-weight="800" fill="${st.color}">${esc(st.val)}</text>
          <text x="16" y="64" font-family="${MONO}" font-size="9.5" font-weight="600" letter-spacing="0.6" fill="#94a3b8">${esc(st.label)}</text>
        </g>`;
    })
    .join("");

  // Right panel: 53-week Galaxy Purple & Luminous Sky-Blue Contribution Matrix
  const weeks = data.weeks.slice(-53);
  const cellColors = ["#151832", "#4c1d95", "#8b5cf6", "#38bdf8", "#bae6fd"];
  const pitch = 12.15;
  const cellSize = 9.4;
  const gridLeft = 24;
  const gridTop = 86;

  // Month labels (prevent collisions when week 0 is a partial trailing month)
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
      if (m !== lastMonth && wi < weeks.length - 1 && x - lastLabelX >= 34) {
        lastMonth = m;
        lastLabelX = x;
        return `<text x="${x.toFixed(1)}" y="74" font-family="${MONO}" font-size="10" fill="#7c8db5">${monthNames[m]}</text>`;
      }
      return "";
    })
    .join("");

  // Heatmap cells with animated stardust glow on high-level days
  const cellsSvg = [];
  weeks.forEach((week, wi) => {
    week.forEach((day) => {
      const dow = new Date(`${day.date}T00:00:00Z`).getUTCDay();
      const x = (gridLeft + wi * pitch).toFixed(1);
      const y = (gridTop + dow * pitch).toFixed(1);
      const lvl = Math.min(4, Math.max(0, day.level || 0));
      const fill = cellColors[lvl];
      const glow = lvl >= 3 ? ` filter="url(#cellGlow)"` : "";
      const cls =
        lvl >= 3
          ? ` class="cell-pulse" style="animation-delay:${((wi * 0.13 + dow * 0.37) % 3.2).toFixed(2)}s"`
          : "";
      cellsSvg.push(
        `<rect x="${x}" y="${y}" width="${cellSize}" height="${cellSize}" rx="2.8" fill="${fill}"${glow}${cls}/>`
      );
    });
  });

  // Mini 30-day Cosmic Pulse Velocity Sparkline at bottom of Right Card
  const last30 = data.days.slice(-30);
  const sparkX = 24;
  const sparkY = 216;
  const sparkW = 642;
  const sparkH = 66;
  const maxVal = Math.max(4, ...last30.map((d) => Math.max(d.count || 0, d.level * 2)));
  const pts = last30.map((d, i) => {
    const val = Math.max(d.count || 0, d.level * 2);
    const px = sparkX + (i / Math.max(1, last30.length - 1)) * sparkW;
    const py = sparkY + sparkH - (val / maxVal) * (sparkH - 10) - 4;
    return [px, py, val];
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
  const areaPath = pts.length > 1
    ? `${linePath} L ${(sparkX + sparkW).toFixed(1)} ${(sparkY + sparkH).toFixed(1)} L ${sparkX} ${(sparkY + sparkH).toFixed(1)} Z`
    : "";
  const peakDots = pts
    .filter(([, , v]) => v >= Math.max(3, maxVal * 0.45))
    .map(
      ([px, py], i) =>
        `<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="3.4" fill="#e0f2fe" stroke="#38bdf8" stroke-width="1.5" class="cell-pulse" style="animation-delay:${(i * 0.4).toFixed(1)}s"/>`
    )
    .join("");

  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="342" viewBox="0 0 1200 342" role="img" aria-label="Tech Stack &amp; Animated Galaxy Contribution Activity">
  <defs>
    <linearGradient id="bentoBorder" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#8b5cf6" stop-opacity="0.58"/>
      <stop offset="50%" stop-color="#38bdf8" stop-opacity="0.55"/>
      <stop offset="100%" stop-color="#a855f7" stop-opacity="0.42"/>
    </linearGradient>
    <radialGradient id="nebulaGlowLeft" cx="15%" cy="10%" r="65%">
      <stop offset="0%" stop-color="#7c3aed" stop-opacity="0.22"/>
      <stop offset="100%" stop-color="#7c3aed" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="nebulaGlowRight" cx="82%" cy="14%" r="62%">
      <stop offset="0%" stop-color="#38bdf8" stop-opacity="0.18"/>
      <stop offset="60%" stop-color="#7c3aed" stop-opacity="0.10"/>
      <stop offset="100%" stop-color="#7c3aed" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="cardTopGlow" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#7dd3fc" stop-opacity="0.18"/>
      <stop offset="100%" stop-color="#7dd3fc" stop-opacity="0"/>
    </linearGradient>
    <linearGradient id="cometSweepGrad" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#7c3aed" stop-opacity="0"/>
      <stop offset="42%" stop-color="#a855f7" stop-opacity="0.20"/>
      <stop offset="76%" stop-color="#38bdf8" stop-opacity="0.34"/>
      <stop offset="94%" stop-color="#bae6fd" stop-opacity="0.55"/>
      <stop offset="100%" stop-color="#ffffff" stop-opacity="0"/>
    </linearGradient>
    <linearGradient id="sparkLine" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#a855f7"/>
      <stop offset="50%" stop-color="#38bdf8"/>
      <stop offset="100%" stop-color="#bae6fd"/>
    </linearGradient>
    <linearGradient id="sparkArea" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#38bdf8" stop-opacity="0.32"/>
      <stop offset="65%" stop-color="#7c3aed" stop-opacity="0.12"/>
      <stop offset="100%" stop-color="#7c3aed" stop-opacity="0"/>
    </linearGradient>
    <filter id="cellGlow" x="-45%" y="-45%" width="190%" height="190%">
      <feGaussianBlur stdDeviation="2.2" result="blur"/>
      <feMerge>
        <feMergeNode in="blur"/>
        <feMergeNode in="SourceGraphic"/>
      </feMerge>
    </filter>
    <clipPath id="matrixClip">
      <rect x="20" y="82" width="650" height="94" rx="8"/>
    </clipPath>
    <style>
      @keyframes cellPulse {
        0%, 100% { opacity: 0.78; }
        50% { opacity: 1; }
      }
      @keyframes cometSweep {
        0% { transform: translateX(-110px); }
        100% { transform: translateX(730px); }
      }
      @keyframes starshipFly {
        0% { transform: translateX(-30px); opacity: 0; }
        8% { opacity: 1; }
        90% { opacity: 1; }
        100% { transform: translateX(658px); opacity: 0; }
      }
      .cell-pulse { animation: cellPulse 3.2s ease-in-out infinite; }
      .comet-sweep { animation: cometSweep 6.4s linear infinite; }
      .starship { animation: starshipFly 6.4s linear infinite; }
    </style>
  </defs>

  <!-- LEFT BENTO CARD: Tech Stack & Streaks -->
  <g>
    <rect x="1" y="1" width="484" height="340" rx="20" fill="#090a1a" stroke="url(#bentoBorder)" stroke-width="1.4"/>
    <rect x="1" y="1" width="484" height="340" rx="20" fill="url(#nebulaGlowLeft)"/>

    <!-- Header -->
    <rect x="22" y="20" width="24" height="24" rx="7" fill="rgba(168, 85, 247, 0.18)" stroke="rgba(192, 132, 252, 0.45)" stroke-width="1"/>
    <path d="M30 28l-3.5 4 3.5 4M38 28l3.5 4-3.5 4" fill="none" stroke="#c084fc" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>
    <text x="56" y="37" font-family="${SANS}" font-size="16" font-weight="700" fill="#f8fafc">Language Mastery</text>
    <rect x="386" y="21" width="78" height="22" rx="11" fill="rgba(56, 189, 248, 0.14)" stroke="rgba(56, 189, 248, 0.4)" stroke-width="0.9"/>
    <text x="425" y="35.5" text-anchor="middle" font-family="${MONO}" font-size="9.5" font-weight="700" fill="#7dd3fc">LIVE SYNC</text>

    ${langCardsSvg}
    ${streakCardsSvg}
  </g>

  <!-- RIGHT BENTO CARD: Animated Galaxy Contribution Activity -->
  <g transform="translate(506, 0)">
    <rect x="1" y="1" width="692" height="340" rx="20" fill="#090a1a" stroke="url(#bentoBorder)" stroke-width="1.4"/>
    <rect x="1" y="1" width="692" height="340" rx="20" fill="url(#nebulaGlowRight)"/>

    <!-- Header -->
    <rect x="22" y="20" width="24" height="24" rx="7" fill="rgba(56, 189, 248, 0.16)" stroke="rgba(125, 211, 252, 0.48)" stroke-width="1"/>
    <rect x="28" y="26" width="5" height="5" rx="1" fill="#a855f7"/>
    <rect x="35" y="26" width="5" height="5" rx="1" fill="#38bdf8"/>
    <rect x="28" y="33" width="5" height="5" rx="1" fill="#38bdf8"/>
    <rect x="35" y="33" width="5" height="5" rx="1" fill="#bae6fd"/>
    <text x="56" y="36" font-family="${SANS}" font-size="16" font-weight="700" fill="#f8fafc">Contribution Activity</text>
    <text x="56" y="53" font-family="${MONO}" font-size="11" fill="#7dd3fc">${formatCompact(data.totalContributions)} contributions in the last year</text>

    <!-- Galaxy Legend -->
    <g transform="translate(524, 24)">
      <text x="0" y="12" font-family="${MONO}" font-size="10" fill="#94a3b8">Less</text>
      <rect x="32" y="3" width="10" height="10" rx="2.5" fill="#151832"/>
      <rect x="46" y="3" width="10" height="10" rx="2.5" fill="#4c1d95"/>
      <rect x="60" y="3" width="10" height="10" rx="2.5" fill="#8b5cf6"/>
      <rect x="74" y="3" width="10" height="10" rx="2.5" fill="#38bdf8"/>
      <rect x="88" y="3" width="10" height="10" rx="2.5" fill="#bae6fd"/>
      <text x="106" y="12" font-family="${MONO}" font-size="10" fill="#94a3b8">More</text>
    </g>

    <!-- Month Labels & Matrix Container -->
    ${monthLabelsSvg}
    <rect x="18" y="80" width="656" height="98" rx="12" fill="rgba(14, 16, 38, 0.72)" stroke="rgba(139, 92, 246, 0.22)" stroke-width="1"/>

    <!-- Contribution Cells + Cosmic Beam Sweep -->
    <g clip-path="url(#matrixClip)">
      ${cellsSvg.join("")}
      <rect x="0" y="80" width="96" height="98" fill="url(#cometSweepGrad)" class="comet-sweep"/>
    </g>

    <!-- Animated Cosmic Comet Glider along top track -->
    <g transform="translate(22, 81)" class="starship">
      <line x1="-22" y1="0" x2="0" y2="0" stroke="#7dd3fc" stroke-width="2" stroke-linecap="round" opacity="0.7"/>
      <circle cx="0" cy="0" r="3" fill="#e0f2fe" filter="url(#cellGlow)"/>
    </g>

    <!-- 30-Day Cosmic Velocity Pulse Sparkline -->
    <g>
      <text x="24" y="204" font-family="${MONO}" font-size="10.5" font-weight="600" letter-spacing="0.8" fill="#94a3b8">30-DAY ACTIVITY WAVE</text>
      <text x="668" y="204" text-anchor="end" font-family="${MONO}" font-size="10.5" fill="#c084fc">Galaxy Nebula Spectrum</text>
      <rect x="18" y="212" width="656" height="76" rx="12" fill="rgba(14, 16, 38, 0.65)" stroke="rgba(56, 189, 248, 0.20)" stroke-width="1"/>
      <line x1="24" y1="238" x2="666" y2="238" stroke="#1e2248" stroke-dasharray="3 4" stroke-width="1"/>
      <line x1="24" y1="262" x2="666" y2="262" stroke="#1e2248" stroke-dasharray="3 4" stroke-width="1"/>
      ${areaPath ? `<path d="${areaPath}" fill="url(#sparkArea)"/>` : ""}
      ${linePath ? `<path d="${linePath}" fill="none" stroke="url(#sparkLine)" stroke-width="2.4" stroke-linecap="round"/>` : ""}
      ${peakDots}
      <text x="26" y="314" font-family="${MONO}" font-size="10.5" fill="#94a3b8">✦ Peak 30d Velocity: <tspan fill="#e0f2fe" font-weight="700">${streaks.peakCount} commits/day</tspan></text>
      <text x="668" y="314" text-anchor="end" font-family="${MONO}" font-size="10.5" fill="#7dd3fc">Auto-refreshed daily via GitHub Actions</text>
    </g>
  </g>
</svg>`;
}

// ---------------------------------------------------------------------------
// 4. CLICKABLE FEATURED PROJECT CARDS (388 x 214 each, 3-up Bento Row!)
// ---------------------------------------------------------------------------
function buildProjectCardSvg(projCfg, repoData, index) {
  const title = repoData?.name || projCfg.repo;
  const desc = projCfg.customDescription || repoData?.description || projCfg.fallbackDescription;
  const lang = repoData?.language || projCfg.ringLabel || "JavaScript";
  const langCol = LANG_COLORS[lang] || projCfg.accent || "#38bdf8";
  const stars = repoData?.stars ?? 0;
  const updated = relativeTime(repoData?.updatedAt);
  const accent = projCfg.accent || "#38bdf8";

  const lines = wrapText(desc, 35, 4);
  const descSvg = lines
    .map(
      (line, i) =>
        `<text x="22" y="${78 + i * 18}" font-family="${SANS}" font-size="12.2" fill="#cbd5e1">${esc(line)}</text>`
    )
    .join("");

  const r = 34;
  const circ = 2 * Math.PI * r;
  const pct = Math.min(100, Math.max(20, projCfg.ringPercent || 90));
  const dash = ((circ * pct) / 100).toFixed(1);
  const gap = (circ - Number(dash)).toFixed(1);
  const badgeW = Math.max(66, projCfg.badge.length * 6.8 + 18);

  return `<svg xmlns="http://www.w3.org/2000/svg" width="388" height="214" viewBox="0 0 388 214" role="img" aria-label="Featured Project: ${esc(title)}">
  <defs>
    <linearGradient id="pBorder${index}" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="${accent}" stop-opacity="0.62"/>
      <stop offset="100%" stop-color="#8b5cf6" stop-opacity="0.38"/>
    </linearGradient>
    <radialGradient id="pGlow${index}" cx="85%" cy="18%" r="65%">
      <stop offset="0%" stop-color="${accent}" stop-opacity="0.22"/>
      <stop offset="100%" stop-color="${accent}" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="ringGrad${index}" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="${accent}"/>
      <stop offset="100%" stop-color="#c084fc"/>
    </linearGradient>
    <filter id="ringGlow${index}" x="-35%" y="-35%" width="170%" height="170%">
      <feGaussianBlur stdDeviation="2.5" result="blur"/>
      <feMerge>
        <feMergeNode in="blur"/>
        <feMergeNode in="SourceGraphic"/>
      </feMerge>
    </filter>
    <style>
      @keyframes ringBreath {
        0%, 100% { opacity: 0.85; }
        50% { opacity: 1; }
      }
      .ring-anim { animation: ringBreath 3.5s ease-in-out infinite; animation-delay: ${index * 0.8}s; }
    </style>
  </defs>

  <rect x="1" y="1" width="386" height="212" rx="18" fill="#090a1a" stroke="url(#pBorder${index})" stroke-width="1.35"/>
  <rect x="1" y="1" width="386" height="212" rx="18" fill="url(#pGlow${index})"/>

  <!-- Top Row: Badge + Repo Name -->
  <rect x="22" y="18" width="${badgeW}" height="20" rx="10" fill="${accent}" fill-opacity="0.14" stroke="${accent}" stroke-opacity="0.45" stroke-width="0.9"/>
  <text x="${22 + badgeW / 2}" y="31.5" text-anchor="middle" font-family="${MONO}" font-size="9" font-weight="700" letter-spacing="0.7" fill="${accent}">${esc(projCfg.badge)}</text>
  <text x="22" y="56" font-family="${SANS}" font-size="18" font-weight="800" fill="#f8fafc">${esc(title)}</text>

  <!-- Wrapped Description -->
  ${descSvg}

  <!-- Iconic Circular Cosmic Ring (inspired by #2 Cinematic) -->
  <g transform="translate(322, 86)">
    <circle r="${r}" fill="rgba(13, 16, 38, 0.72)" stroke="#1b1f42" stroke-width="6"/>
    <circle r="${r}" fill="none" stroke="url(#ringGrad${index})" stroke-width="6" stroke-linecap="round"
            stroke-dasharray="${dash} ${gap}" transform="rotate(-90)" filter="url(#ringGlow${index})" class="ring-anim"/>
    <text y="-1" text-anchor="middle" font-family="${MONO}" font-size="14" font-weight="800" fill="#f8fafc">${pct}%</text>
    <text y="14" text-anchor="middle" font-family="${MONO}" font-size="9" font-weight="700" fill="${accent}">${esc(projCfg.ringLabel || lang.slice(0, 4).toUpperCase())}</text>
  </g>

  <!-- Divider & Footer Metadata -->
  <line x1="22" y1="158" x2="366" y2="158" stroke="rgba(148, 163, 184, 0.16)" stroke-width="1"/>
  <circle cx="29" cy="184" r="4.5" fill="${langCol}"/>
  <text x="41" y="188" font-family="${SANS}" font-size="12" font-weight="600" fill="#e2e8f0">${esc(lang)}</text>

  <text x="148" y="188" font-family="${MONO}" font-size="11.5" fill="#fbbf24">★ <tspan fill="#cbd5e1">${stars}</tspan></text>
  <text x="344" y="188" text-anchor="end" font-family="${MONO}" font-size="10.5" fill="#94a3b8">Updated ${esc(updated)}</text>
  <text x="366" y="188" text-anchor="end" font-family="${SANS}" font-size="14" font-weight="700" fill="${accent}">↗</text>
</svg>`;
}

// ---------------------------------------------------------------------------
// 5. ABOUT & FULL TECH ARSENAL BENTO (1200 x 272)
// ---------------------------------------------------------------------------
function buildArsenalSvg() {
  const colW = 370;
  const gap = 22;

  const colsSvg = config.arsenal
    .map((group, gi) => {
      const gx = 22 + gi * (colW + gap);
      // 2 rows of 4 crisp chips inside each column
      const chipsSvg = group.items
        .map((item, ii) => {
          const col = ii % 4;
          const row = Math.floor(ii / 4);
          const chipW = 81;
          const chipH = 30;
          const cx = 14 + col * (chipW + 6);
          const cy = 46 + row * (chipH + 8);
          return `
            <g transform="translate(${cx}, ${cy})">
              <rect width="${chipW}" height="${chipH}" rx="8" fill="#12142e" stroke="${group.accent}" stroke-opacity="0.30" stroke-width="0.9"/>
              <text x="${chipW / 2}" y="19.5" text-anchor="middle" font-family="${MONO}" font-size="10.5" font-weight="600" fill="#e2e8f0">${esc(item)}</text>
            </g>`;
        })
        .join("");

      return `
        <g transform="translate(${gx}, 116)">
          <rect width="${colW}" height="134" rx="15" fill="rgba(13, 15, 36, 0.78)" stroke="${group.accent}" stroke-opacity="0.30" stroke-width="1"/>
          <circle cx="22" cy="24" r="4" fill="${group.accent}"/>
          <text x="34" y="28.5" font-family="${SANS}" font-size="14" font-weight="700" fill="#f8fafc">${esc(group.title)}</text>
          ${chipsSvg}
        </g>`;
    })
    .join("");

  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="272" viewBox="0 0 1200 272" role="img" aria-label="About Moh. Syaeful Effendi and Tech Arsenal">
  <defs>
    <linearGradient id="arsBorder" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#a855f7" stop-opacity="0.52"/>
      <stop offset="50%" stop-color="#38bdf8" stop-opacity="0.52"/>
      <stop offset="100%" stop-color="#7c3aed" stop-opacity="0.45"/>
    </linearGradient>
    <radialGradient id="arsGlow" cx="50%" cy="0%" r="70%">
      <stop offset="0%" stop-color="#7c3aed" stop-opacity="0.16"/>
      <stop offset="65%" stop-color="#38bdf8" stop-opacity="0.06"/>
      <stop offset="100%" stop-color="#38bdf8" stop-opacity="0"/>
    </radialGradient>
  </defs>

  <rect x="1" y="1" width="1198" height="270" rx="20" fill="#090a1a" stroke="url(#arsBorder)" stroke-width="1.4"/>
  <rect x="1" y="1" width="1198" height="270" rx="20" fill="url(#arsGlow)"/>

  <!-- About Strip -->
  <g transform="translate(22, 20)">
    <rect width="1156" height="80" rx="14" fill="rgba(14, 16, 38, 0.74)" stroke="rgba(125, 211, 252, 0.22)" stroke-width="1"/>
    <rect x="16" y="14" width="76" height="20" rx="10" fill="rgba(168, 85, 247, 0.18)" stroke="rgba(192, 132, 252, 0.48)" stroke-width="0.9"/>
    <text x="54" y="27.5" text-anchor="middle" font-family="${MONO}" font-size="9.5" font-weight="700" letter-spacing="0.8" fill="#d8b4fe">✦ ABOUT</text>
    <text x="106" y="28.5" font-family="${SANS}" font-size="13.5" font-weight="600" fill="#f1f5f9">${esc(config.aboutLines[0])}</text>
    <text x="16" y="58" font-family="${SANS}" font-size="13" fill="#cbd5e1">${esc(config.aboutLines[1])}</text>
  </g>

  <!-- 3 Tech Arsenal Bento Columns -->
  ${colsSvg}
</svg>`;
}

// ---------------------------------------------------------------------------
// 6. COSMIC STATUS FOOTER (1200 x 52)
// ---------------------------------------------------------------------------
function buildFooterSvg() {
  const today = new Date().toISOString().slice(0, 10);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="52" viewBox="0 0 1200 52" role="img" aria-label="Galaxy Profile Status Footer">
  <defs>
    <linearGradient id="footBorder" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#7c3aed" stop-opacity="0.55"/>
      <stop offset="50%" stop-color="#38bdf8" stop-opacity="0.65"/>
      <stop offset="100%" stop-color="#a855f7" stop-opacity="0.55"/>
    </linearGradient>
    <style>
      @keyframes beacon { 0%, 100% { opacity: 0.4; } 50% { opacity: 1; } }
      .beacon { animation: beacon 2.4s ease-in-out infinite; }
    </style>
  </defs>
  <rect x="1" y="1" width="1198" height="50" rx="14" fill="#080918" stroke="url(#footBorder)" stroke-width="1.2"/>
  <circle cx="26" cy="26" r="4.5" fill="#38bdf8" class="beacon"/>
  <text x="42" y="30" font-family="${MONO}" font-size="11.5" font-weight="600" letter-spacing="0.7" fill="#e2e8f0">MOH. SYAEFUL EFFENDI  <tspan fill="#7dd3fc">·</tspan>  <tspan fill="#c084fc">GALAXY EDITION</tspan></text>
  <text x="1174" y="30" text-anchor="end" font-family="${MONO}" font-size="11" fill="#94a3b8">Auto-synced via GitHub Actions  ·  ${today}</text>
</svg>`;
}

// ---------------------------------------------------------------------------
// 7. README.md COMPOSER (Clean, zero clutter, clickable socials + project cards!)
// ---------------------------------------------------------------------------
function buildReadme(data) {
  const repoMap = new Map(data.repos.map((r) => [r.name.toLowerCase(), r]));

  const socialLinks = config.socials
    .map(
      (s) =>
        `  <a href="${s.url}" target="_blank" rel="noopener noreferrer"><img src="./assets/social-${s.id}.svg" alt="${s.label}" height="40" /></a>`
    )
    .join("\n");

  const projectLinks = config.featuredProjects
    .map((p, i) => {
      const repo = repoMap.get(p.repo.toLowerCase());
      const href = p.liveUrl || repo?.url || `https://github.com/${USERNAME}/${p.repo}`;
      return `<a href="${href}" target="_blank" rel="noopener noreferrer"><img src="./assets/project-${i + 1}.svg" alt="${p.repo}" width="32.4%" /></a>`;
    })
    .join("&nbsp;");

  return `<!-- Auto-generated by scripts/generate.mjs — Galaxy Dark Purple & Sky-Blue Cloud Edition -->
<div align="center">
  <img src="./assets/hero.svg" alt="Moh. Syaeful Effendi — Full-Stack & AI Developer" width="100%" />
</div>

<div align="center">
${socialLinks}
</div>

<div align="center">
  <img src="./assets/bento-activity.svg" alt="Language Mastery & Animated Galaxy Contribution Activity" width="100%" />
</div>

<div align="center">
${projectLinks}
</div>

<div align="center">
  <img src="./assets/arsenal.svg" alt="About & Tech Arsenal" width="100%" />
</div>

<div align="center">
  <img src="./assets/footer.svg" alt="Galaxy Profile Footer" width="100%" />
</div>
`;
}

// ---------------------------------------------------------------------------
// MAIN
// ---------------------------------------------------------------------------
async function main() {
  const data = await fetchProfileData();
  console.log(
    `Fetched live stats for @${USERNAME}: ${data.totalContributions} contributions, ${data.publicRepos} repos, ${data.totalStars} stars, ${data.followers} followers, ${data.days.length} calendar days.`
  );

  fs.writeFileSync(path.join(ASSETS_DIR, "hero.svg"), buildHeroSvg(data), "utf8");
  for (const s of config.socials) {
    fs.writeFileSync(path.join(ASSETS_DIR, `social-${s.id}.svg`), buildSocialSvg(s), "utf8");
  }
  fs.writeFileSync(path.join(ASSETS_DIR, "bento-activity.svg"), buildBentoActivitySvg(data), "utf8");

  const repoMap = new Map(data.repos.map((r) => [r.name.toLowerCase(), r]));
  config.featuredProjects.forEach((p, i) => {
    const repoData = repoMap.get(p.repo.toLowerCase());
    fs.writeFileSync(
      path.join(ASSETS_DIR, `project-${i + 1}.svg`),
      buildProjectCardSvg(p, repoData, i),
      "utf8"
    );
  });

  fs.writeFileSync(path.join(ASSETS_DIR, "arsenal.svg"), buildArsenalSvg(), "utf8");
  fs.writeFileSync(path.join(ASSETS_DIR, "footer.svg"), buildFooterSvg(), "utf8");
  fs.writeFileSync(path.join(ROOT, "README.md"), buildReadme(data), "utf8");

  console.log("Successfully generated all Galaxy animated SVGs & README.md!");
}

main().catch((err) => {
  console.error("Failed to generate profile:", err);
  process.exit(1);
});
