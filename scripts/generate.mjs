/**
 * Modular Interactive Sky, Clouds & Meadow — GitHub Profile SVG Generator (Option 2)
 * Preserves the continuous watercolor sky -> clouds -> meadow & solitary tree aesthetic across
 * modular clickable bands so EVERY section works natively on GitHub:
 * - Top Band (`band-sky.svg`): Sky & clouds hero, stats, Top Languages & Contribution Activity (links to Website)
 * - Middle Band: Real live `streak-stats.demolab.com` card in matching daylight sky-cloud gradient (100% realtime & clickable!)
 * - Projects Row (`project-1/2/3.svg`): 3 individually clickable watercolor-cloud frosted cards
 * - Bottom Band (`band-meadow.svg`): Full unobstructed solitary tree & sunlit meadow with About & Tech Stack on left
 * - Social Bar (`social-*.svg`): 5 individually clickable daylight sky-glass pills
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
  JavaScript: "#ca8a04",
  TypeScript: "#0284c7",
  Python: "#2563eb",
  PHP: "#4f46e5",
  Dart: "#0891b2",
  Vue: "#15803d",
  CSS: "#0369a1",
  HTML: "#ea580c",
  Blade: "#db2777",
  GDScript: "#268c48",
  Shell: "#475569",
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

function wrapText(text, maxChars = 46, maxLines = 3) {
  const words = String(text || "").trim().split(/\s+/).filter(Boolean);
  const lines = [];
  let cur = "";
  let overflowed = false;
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    const candidate = cur ? `${cur} ${w}` : w;
    if (candidate.length <= maxChars) {
      cur = candidate;
    } else {
      if (lines.length === maxLines - 1) {
        overflowed = true;
        break;
      }
      if (cur) lines.push(cur);
      cur = w;
    }
  }
  if (cur && lines.length < maxLines) lines.push(cur);
  if (overflowed && lines.length > 0) {
    let last = lines[lines.length - 1];
    if (last.length > maxChars - 3) last = last.slice(0, maxChars - 3);
    lines[lines.length - 1] = `${last.replace(/[.,;:\s]+$/, "")}...`;
  }
  return lines;
}

function parseContribHtml(html) {
  const totalMatch = html.match(/([\d,]+)\s+contributions?\s+in\s+(?:the\s+last\s+year|\d{4})/i);
  const totalContributions = totalMatch ? Number(totalMatch[1].replace(/,/g, "")) : 0;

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

  const lastYear = parseContribHtml(raw.contribHtml || "");
  return {
    totalStars,
    publicRepos: user.public_repos ?? ownRepos.length,
    followers: user.followers ?? 0,
    lastYearContributions: lastYear.totalContributions,
    weeks: lastYear.weeks,
    days: lastYear.days,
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
  if (json.errors || !json.data?.user) throw new Error(`GraphQL error: ${JSON.stringify(json.errors)}`);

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
    lastYearContributions: u.contributionsCollection.contributionCalendar.totalContributions,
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

  const lastYear = parseContribHtml(contribRes.ok ? contribRes.text : "");
  return {
    totalStars,
    publicRepos: user.public_repos ?? ownRepos.length,
    followers: user.followers ?? 0,
    lastYearContributions: lastYear.totalContributions,
    weeks: lastYear.weeks,
    days: lastYear.days,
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
    color: LANG_COLORS[name] || "#0284c7",
    percent: Math.max(1, Math.round((size / sum) * 100)),
  }));
}

// ---------------------------------------------------------------------------
// BAND 1: UPPER SKY & CLOUDS (1200 x 636)
// Hero Header + 4 Stat Cards + Top Languages + Contribution Activity
// ---------------------------------------------------------------------------
function buildBandSkySvg(data) {
  const art = readArtDataUri("band-sky.jpg");
  const topLangs = getTopLanguages(data.langBytes, 5);
  const activeDaysYear = data.days.filter((d) => d.count > 0 || d.level > 0).length;
  const peakCount = Math.max(0, ...data.days.map((d) => d.count || 0));

  const heroStats = [
    { label: "Stars", value: formatCompact(data.totalStars) },
    { label: "Last Year", value: formatCompact(data.lastYearContributions) },
    { label: "Repositories", value: formatCompact(data.publicRepos) },
    { label: "Followers", value: formatCompact(data.followers) },
  ];
  const heroStatsSvg = heroStats
    .map((s, i) => {
      const x = 44 + i * 134;
      return `
        <g transform="translate(${x}, 224)" filter="url(#glassShadow)">
          <rect width="122" height="70" rx="14" fill="rgba(255, 255, 255, 0.80)" stroke="rgba(255, 255, 255, 0.96)" stroke-width="1.1"/>
          <text x="16" y="33" font-family="${SANS}" font-size="22" font-weight="800" fill="#0f172a">${esc(s.value)}</text>
          <text x="16" y="54" font-family="${SANS}" font-size="11.5" font-weight="600" fill="#475569">${esc(s.label)}</text>
        </g>`;
    })
    .join("");

  const langRowsSvg = topLangs
    .map((lang, i) => {
      const y = 64 + i * 42;
      const trackW = 354;
      const fillW = Math.max(10, Math.round((trackW * lang.percent) / 100));
      return `
        <g transform="translate(22, ${y})">
          <circle cx="5" cy="7" r="4" fill="${lang.color}"/>
          <text x="18" y="11" font-family="${SANS}" font-size="13" font-weight="600" fill="#0f172a">${esc(lang.name)}</text>
          <text x="${trackW}" y="11" text-anchor="end" font-family="${MONO}" font-size="12.5" font-weight="600" fill="#475569">${lang.percent}%</text>
          <rect x="0" y="20" width="${trackW}" height="7" rx="3.5" fill="#d9e6f0"/>
          <rect x="0" y="20" width="${fillW}" height="7" rx="3.5" fill="${lang.color}"/>
        </g>`;
    })
    .join("");

  // 53-week Meadow-to-Sky Contribution Heatmap
  const weeks = data.weeks.slice(-53);
  const cellColors = ["#e1ecf4", "#b4ebc1", "#62be73", "#268c48", "#0284c7"];
  const pitch = 12.15;
  const cellSize = 9.4;
  const gridLeft = 22;
  const gridTop = 82;

  const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  let lastMonth = -1;
  let lastLabelX = -100;
  const monthLabelsSvg = weeks
    .map((w, wi) => {
      if (!w.length) return "";
      const m = new Date(`${w[0].date}T00:00:00Z`).getUTCMonth();
      const nextM = weeks[wi + 1]?.[0] ? new Date(`${weeks[wi + 1][0].date}T00:00:00Z`).getUTCMonth() : m;
      const x = gridLeft + wi * pitch;
      if (wi === 0 && nextM !== m) {
        lastMonth = m;
        return "";
      }
      if (m !== lastMonth && wi < weeks.length - 1 && x - lastLabelX >= 34) {
        lastMonth = m;
        lastLabelX = x;
        return `<text x="${x.toFixed(1)}" y="71" font-family="${MONO}" font-size="10" fill="#64748b">${monthNames[m]}</text>`;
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
        `<rect x="${x}" y="${y}" width="${cellSize}" height="${cellSize}" rx="2.4" fill="${fill}"${cls}/>`
      );
    });
  });

  // 30-day sparkline
  const last30 = data.days.slice(-30);
  const sparkX = 22;
  const sparkY = 188;
  const sparkW = 644;
  const sparkH = 52;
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

  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="636" viewBox="0 0 1200 636" role="img" aria-label="Moh. Syaeful Effendi — Profile Overview &amp; Activity">
  <defs>
    <clipPath id="skyClip">
      <rect x="1" y="1" width="1198" height="634" rx="18"/>
    </clipPath>
    <radialGradient id="heroSkyVeil" cx="24%" cy="18%" r="48%">
      <stop offset="0%" stop-color="#f0f9ff" stop-opacity="0.45"/>
      <stop offset="70%" stop-color="#e0f2fe" stop-opacity="0.16"/>
      <stop offset="100%" stop-color="#e0f2fe" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="waveLine" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#268c48"/>
      <stop offset="100%" stop-color="#0284c7"/>
    </linearGradient>
    <linearGradient id="waveFill" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#0284c7" stop-opacity="0.18"/>
      <stop offset="100%" stop-color="#268c48" stop-opacity="0"/>
    </linearGradient>
    <filter id="glassShadow" x="-8%" y="-8%" width="116%" height="122%">
      <feDropShadow dx="0" dy="5" stdDeviation="7" flood-color="#0f2942" flood-opacity="0.09"/>
    </filter>
    <style>
      @keyframes meadowBreathe {
        0%, 100% { opacity: 0.84; }
        50% { opacity: 1; }
      }
      .meadow-breathe { animation: meadowBreathe 4.8s ease-in-out infinite; }
    </style>
  </defs>

  <g clip-path="url(#skyClip)">
    <rect width="1200" height="636" fill="#a8d8f5"/>
    ${art ? `<image href="${art}" x="0" y="0" width="1200" height="636" preserveAspectRatio="xMidYMid slice"/>` : ""}
    <rect x="0" y="0" width="840" height="320" fill="url(#heroSkyVeil)"/>

    <!-- Hero Typography -->
    <text x="44" y="68" font-family="${SANS}" font-size="14" font-weight="600" letter-spacing="0.2" fill="#163f66">${esc(config.eyebrow)}</text>
    <text x="44" y="120" font-family="${SANS}" font-size="44" font-weight="800" letter-spacing="-0.8" fill="#0f172a">${esc(config.displayName)}</text>
    <text x="44" y="152" font-family="${SANS}" font-size="15.5" font-weight="500" fill="#1e293b">${esc(config.subtitle)}</text>

    <rect x="44" y="172" width="3" height="34" rx="1.5" fill="#2e8b4e"/>
    <text x="58" y="186" font-family="${SANS}" font-size="13.8" font-weight="500" fill="#1e293b">${esc(config.quote)}</text>
    <text x="58" y="204" font-family="${MONO}" font-size="11.5" fill="#334155">github.com/${esc(USERNAME)}</text>

    ${heroStatsSvg}

    <!-- Left Card: Top Languages -->
    <g transform="translate(44, 316)" filter="url(#glassShadow)">
      <rect width="398" height="286" rx="16" fill="rgba(255, 255, 255, 0.80)" stroke="rgba(255, 255, 255, 0.96)" stroke-width="1.1"/>
      <text x="22" y="35" font-family="${SANS}" font-size="16" font-weight="700" fill="#0f172a">Top Languages</text>
      <text x="376" y="34" text-anchor="end" font-family="${SANS}" font-size="11.5" fill="#64748b">Across public repos</text>
      ${langRowsSvg}
    </g>

    <!-- Right Card: Contribution Activity -->
    <g transform="translate(462, 316)" filter="url(#glassShadow)">
      <rect width="694" height="286" rx="16" fill="rgba(255, 255, 255, 0.82)" stroke="rgba(255, 255, 255, 0.96)" stroke-width="1.1"/>
      <text x="22" y="33" font-family="${SANS}" font-size="16" font-weight="700" fill="#0f172a">Contribution Activity</text>
      <text x="22" y="51" font-family="${SANS}" font-size="12" font-weight="600" fill="#0369a1">${formatCompact(data.lastYearContributions)} contributions in the last year</text>

      <g transform="translate(522, 21)">
        <text x="0" y="12" font-family="${SANS}" font-size="11" fill="#64748b">Less</text>
        <rect x="32" y="3" width="10" height="10" rx="2.4" fill="#e1ecf4"/>
        <rect x="46" y="3" width="10" height="10" rx="2.4" fill="#b4ebc1"/>
        <rect x="60" y="3" width="10" height="10" rx="2.4" fill="#62be73"/>
        <rect x="74" y="3" width="10" height="10" rx="2.4" fill="#268c48"/>
        <rect x="88" y="3" width="10" height="10" rx="2.4" fill="#0284c7"/>
        <text x="106" y="12" font-family="${SANS}" font-size="11" fill="#64748b">More</text>
      </g>

      ${monthLabelsSvg}
      ${cellsSvg.join("")}

      <line x1="22" y1="180" x2="672" y2="180" stroke="#d9e6f0" stroke-width="1"/>
      ${areaPath ? `<path d="${areaPath}" fill="url(#waveFill)"/>` : ""}
      ${linePath ? `<path d="${linePath}" fill="none" stroke="url(#waveLine)" stroke-width="2" stroke-linecap="round"/>` : ""}

      <text x="22" y="266" font-family="${SANS}" font-size="11.5" fill="#475569">Last 30 days · Peak <tspan fill="#0f172a" font-weight="700">${peakCount} commits/day</tspan></text>
      <text x="672" y="266" text-anchor="end" font-family="${SANS}" font-size="11.5" fill="#475569"><tspan fill="#268c48" font-weight="700">${activeDaysYear}</tspan> active days this year</text>
    </g>
  </g>

  <rect x="1" y="1" width="1198" height="634" rx="18" fill="none" stroke="#9ec5e0" stroke-opacity="0.55" stroke-width="1.2"/>
</svg>`;
}

// ---------------------------------------------------------------------------
// BAND 3: 3 INDIVIDUALLY CLICKABLE WATERCOLOR-CLOUD PROJECT CARDS (388 x 186 each)
// ---------------------------------------------------------------------------
function buildProjectCardSvg(projCfg, repoData, idx) {
  const art = readArtDataUri(`band-cloud-${idx + 1}.jpg`);
  const title = repoData?.name || projCfg.repo;
  const desc = projCfg.customDescription || repoData?.description || "";
  const lang = repoData?.language || "Code";
  const langCol = LANG_COLORS[lang] || "#0284c7";
  const stars = repoData?.stars ?? 0;
  const updated = relativeTime(repoData?.updatedAt);
  const accent = idx === 0 ? "#0284c7" : idx === 1 ? "#268c48" : "#0891b2";
  const lines = wrapText(desc, 46, 3);

  return `<svg xmlns="http://www.w3.org/2000/svg" width="388" height="186" viewBox="0 0 388 186" role="img" aria-label="Project: ${esc(title)}">
  <defs>
    <clipPath id="pClip${idx}">
      <rect x="1" y="1" width="386" height="184" rx="16"/>
    </clipPath>
  </defs>

  <g clip-path="url(#pClip${idx})">
    <rect width="388" height="186" fill="#eaf4fc"/>
    ${art ? `<image href="${art}" x="0" y="0" width="388" height="186" preserveAspectRatio="xMidYMid slice"/>` : ""}
    <!-- Frosted daylight cloud veil so dark ink reads crisply -->
    <rect width="388" height="186" fill="rgba(255, 255, 255, 0.74)"/>

    <rect x="24" y="20" width="30" height="3.5" rx="1.75" fill="${accent}"/>
    <text x="24" y="48" font-family="${SANS}" font-size="17" font-weight="800" fill="#0f172a">${esc(title)}</text>
    <text x="364" y="47" text-anchor="end" font-family="${SANS}" font-size="15" font-weight="700" fill="${accent}">↗</text>

    ${lines
      .map(
        (line, li) =>
          `<text x="24" y="${74 + li * 20}" font-family="${SANS}" font-size="13" fill="#334155">${esc(line)}</text>`
      )
      .join("")}

    <line x1="24" y1="142" x2="364" y2="142" stroke="#cbd5e1" stroke-width="1"/>
    <circle cx="30" cy="163" r="4.5" fill="${langCol}"/>
    <text x="42" y="167" font-family="${SANS}" font-size="12" font-weight="700" fill="#0f172a">${esc(lang)}</text>
    <text x="148" y="167" font-family="${MONO}" font-size="11.8" fill="#475569">★ ${stars}</text>
    <text x="364" y="167" text-anchor="end" font-family="${SANS}" font-size="11.5" fill="#475569">${esc(projCfg.liveUrl ? "Live Demo" : `Updated ${updated}`)}</text>
  </g>

  <rect x="1" y="1" width="386" height="184" rx="16" fill="none" stroke="#b6d4ea" stroke-opacity="0.75" stroke-width="1.2"/>
</svg>`;
}

// ---------------------------------------------------------------------------
// BAND 4: ROLLING MEADOW & FULL UNOBSTRUCTED SOLITARY TREE (1200 x 500)
// Left: Frosted Glass About & Tech Stack | Right: Full Solitary Tree & Meadow!
// ---------------------------------------------------------------------------
function buildBandMeadowSvg() {
  const art = readArtDataUri("band-meadow.jpg");
  const aboutLines1 = wrapText(config.aboutLines[0], 78, 2);
  const aboutLines2 = wrapText(config.aboutLines[1], 78, 2);
  const allAbout = [...aboutLines1, ...aboutLines2].slice(0, 4);

  const aboutSvg = allAbout
    .map(
      (line, i) =>
        `<text x="24" y="${58 + i * 19}" font-family="${SANS}" font-size="12.8" fill="${i < 2 ? "#1e293b" : "#475569"}">${esc(line)}</text>`
    )
    .join("");

  // Dynamic auto-width pill layout inside Left Frosted Card (inner width = 548px)
  let groupY = 160;
  const stackSvg = config.arsenal
    .map((group, gi) => {
      const dotCol = gi === 0 ? "#0284c7" : gi === 1 ? "#268c48" : "#0891b2";
      const startY = groupY;
      let px = 24;
      let py = startY + 20;
      const pills = [];
      for (const item of group.items) {
        const pw = Math.max(54, Math.round(item.length * 7.2 + 22));
        if (px + pw > 572) {
          px = 24;
          py += 32;
        }
        pills.push(`
          <g transform="translate(${px}, ${py})">
            <rect width="${pw}" height="26" rx="7" fill="rgba(241, 247, 252, 0.94)" stroke="#cbd5e1" stroke-width="0.9"/>
            <text x="${pw / 2}" y="17" text-anchor="middle" font-family="${SANS}" font-size="11.5" font-weight="600" fill="#1e293b">${esc(item)}</text>
          </g>`);
        px += pw + 7;
      }
      groupY = py + 44;
      return `
        <g>
          <circle cx="29" cy="${startY + 6}" r="3.8" fill="${dotCol}"/>
          <text x="41" y="${startY + 10}" font-family="${SANS}" font-size="13" font-weight="700" fill="#0f172a">${esc(group.title)}</text>
          ${pills.join("")}
        </g>`;
    })
    .join("");

  // Gentle organic drifting breeze motes from the right solitary tree
  const motes = [
    { x: 860, y: 170, r: 2.3, dur: "15s", delay: "0s" },
    { x: 960, y: 240, r: 2.0, dur: "18s", delay: "3.5s" },
    { x: 780, y: 290, r: 2.2, dur: "16s", delay: "7s" },
    { x: 1020, y: 140, r: 1.9, dur: "20s", delay: "10s" },
  ];
  const motesSvg = motes
    .map(
      (m) =>
        `<circle cx="${m.x}" cy="${m.y}" r="${m.r}" fill="#ffffff" class="breeze" style="animation-duration:${m.dur};animation-delay:${m.delay}"/>`
    )
    .join("");

  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="536" viewBox="0 0 1200 536" role="img" aria-label="About Moh. Syaeful Effendi &amp; Tech Stack">
  <defs>
    <clipPath id="meadowClip">
      <rect x="1" y="1" width="1198" height="534" rx="18"/>
    </clipPath>
    <filter id="meadowShadow" x="-8%" y="-8%" width="116%" height="122%">
      <feDropShadow dx="0" dy="6" stdDeviation="8" flood-color="#0f2942" flood-opacity="0.11"/>
    </filter>
    <style>
      @keyframes gentleBreeze {
        0% { transform: translate(0px, 0px); opacity: 0; }
        18% { opacity: 0.72; }
        78% { opacity: 0.48; }
        100% { transform: translate(-220px, 38px); opacity: 0; }
      }
      .breeze { animation: gentleBreeze 16s ease-in-out infinite; }
    </style>
  </defs>

  <g clip-path="url(#meadowClip)">
    <rect width="1200" height="536" fill="#a8d8a0"/>
    ${art ? `<image href="${art}" x="0" y="0" width="1200" height="536" preserveAspectRatio="xMidYMid slice"/>` : ""}
    ${motesSvg}

    <!-- Left Frosted Glass Card (leaves ENTIRE right half wide open for the full solitary tree & wildflowers!) -->
    <g transform="translate(38, 54)" filter="url(#meadowShadow)">
      <rect width="596" height="428" rx="18" fill="rgba(255, 255, 255, 0.82)" stroke="rgba(255, 255, 255, 0.96)" stroke-width="1.1"/>
      <text x="24" y="34" font-family="${SANS}" font-size="16" font-weight="800" fill="#0f172a">About &amp; Tech Stack</text>
      ${aboutSvg}
      <line x1="24" y1="142" x2="572" y2="142" stroke="#d9e6f0" stroke-width="1"/>
      ${stackSvg}
    </g>
  </g>

  <rect x="1" y="1" width="1198" height="534" rx="18" fill="none" stroke="#9ac89a" stroke-opacity="0.50" stroke-width="1.2"/>
</svg>`;
}

// ---------------------------------------------------------------------------
// DAYLIGHT SKY-CLOUD SOCIAL PILLS (Individually Clickable!)
// ---------------------------------------------------------------------------
function socialIconPath(id, color) {
  switch (id) {
    case "website":
      return `<circle cx="19" cy="19" r="6.8" fill="none" stroke="${color}" stroke-width="1.6"/>
              <ellipse cx="19" cy="19" rx="3.1" ry="6.8" fill="none" stroke="${color}" stroke-width="1.25"/>
              <line x1="12.2" y1="19" x2="25.8" y2="19" stroke="${color}" stroke-width="1.25"/>`;
    case "linkedin":
      return `<rect x="12" y="12" width="14" height="14" rx="2.8" fill="none" stroke="${color}" stroke-width="1.6"/>
              <circle cx="15.8" cy="15.6" r="1" fill="${color}"/>
              <line x1="15.8" y1="18" x2="15.8" y2="22.8" stroke="${color}" stroke-width="1.6" stroke-linecap="round"/>
              <path d="M19 22.8v-4.6m0 1.3c0.5-0.9 1.4-1.4 2.3-1.4 1.3 0 2 0.8 2 2.2v2.5" fill="none" stroke="${color}" stroke-width="1.6" stroke-linecap="round"/>`;
    case "email":
      return `<rect x="11.5" y="13" width="15" height="12" rx="2.2" fill="none" stroke="${color}" stroke-width="1.6"/>
              <path d="M12.6 14.3l6.4 4.8 6.4-4.8" fill="none" stroke="${color}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>`;
    case "instagram":
      return `<rect x="12" y="12" width="14" height="14" rx="4" fill="none" stroke="${color}" stroke-width="1.6"/>
              <circle cx="19" cy="19" r="3.1" fill="none" stroke="${color}" stroke-width="1.6"/>
              <circle cx="22.9" cy="15.1" r="0.95" fill="${color}"/>`;
    case "tiktok":
      return `<path d="M20.4 12.2v8.4a3 3 0 1 1-2.3-2.9" fill="none" stroke="${color}" stroke-width="1.65" stroke-linecap="round"/>
              <path d="M20.4 13.7c1 1.6 2.4 2.5 4.1 2.7" fill="none" stroke="${color}" stroke-width="1.65" stroke-linecap="round"/>`;
    default:
      return `<circle cx="19" cy="19" r="5" fill="${color}"/>`;
  }
}

function buildSocialSvg(s) {
  const width = Math.max(108, Math.round(s.label.length * 8.1 + 48));
  const iconCol = s.id === "email" || s.id === "tiktok" ? "#268c48" : "#0284c7";
  const bg = s.highlight ? "#dff0fc" : "#eff7fd";
  const border = s.highlight ? "#63b3e6" : "#c0d9ec";

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="38" viewBox="0 0 ${width} 38" role="img" aria-label="${esc(s.label)}">
  <rect x="0.75" y="0.75" width="${width - 1.5}" height="36.5" rx="10" fill="${bg}" stroke="${border}" stroke-width="1.2"/>
  ${socialIconPath(s.id, iconCol)}
  <text x="34" y="23.5" font-family="${SANS}" font-size="13" font-weight="600" fill="#0f172a">${esc(s.label)}</text>
</svg>`;
}

// ---------------------------------------------------------------------------
// README.md COMPOSER — Every Band & Card Clickable + Realtime Classic Streak!
// ---------------------------------------------------------------------------
function buildReadme(data) {
  const repoMap = new Map(data.repos.map((r) => [r.name.toLowerCase(), r]));
  const websiteUrl = config.socials.find((s) => s.id === "website")?.url || `https://github.com/${USERNAME}`;

  // Daylight sky-to-cloud styled REALTIME classic streak card!
  const streakUrl = `https://streak-stats.demolab.com?user=${USERNAME}&background=45,DCEFFA,F7FBFF&border=B6D4EA&stroke=CBD5E1&ring=0EA5E9&fire=268C48&currStreakNum=0F172A&sideNums=0F172A&currStreakLabel=0284C7&sideLabels=334155&dates=64748B&border_radius=16`;

  const projectLinks = config.featuredProjects
    .map((p, i) => {
      const repo = repoMap.get(p.repo.toLowerCase());
      const href = p.liveUrl || repo?.url || `https://github.com/${USERNAME}/${p.repo}`;
      return `<a href="${href}" target="_blank" rel="noopener noreferrer"><img src="./assets/project-${i + 1}.svg" alt="${p.repo}" width="32.4%" /></a>`;
    })
    .join("&nbsp;");

  const socialLinks = config.socials
    .map(
      (s) =>
        `  <a href="${s.url}" target="_blank" rel="noopener noreferrer"><img src="./assets/social-${s.id}.svg" alt="${s.label}" height="38" /></a>`
    )
    .join("\n");

  return `<!-- Auto-generated by scripts/generate.mjs — Modular Interactive Sky & Meadow Edition -->
<div align="center">
  <a href="${websiteUrl}" target="_blank" rel="noopener noreferrer">
    <img src="./assets/band-sky.svg" alt="Moh. Syaeful Effendi — Full-Stack &amp; AI Developer" width="100%" />
  </a>
</div>

<div align="center">
  <a href="${streakUrl}" target="_blank" rel="noopener noreferrer">
    <img src="${streakUrl}" alt="GitHub Streak (Live Realtime)" width="66%" />
  </a>
</div>

<div align="center">
${projectLinks}
</div>

<div align="center">
  <a href="https://github.com/${USERNAME}?tab=repositories" target="_blank" rel="noopener noreferrer">
    <img src="./assets/band-meadow.svg" alt="About &amp; Tech Stack" width="100%" />
  </a>
</div>

<div align="center">
${socialLinks}
</div>

<p align="center">
  <sub>Streak updates in real time · Activity &amp; languages auto-synced every 3 hours via GitHub Actions</sub>
</p>
`;
}

async function main() {
  const data = await fetchProfileData();
  console.log(
    `Synced @${USERNAME}: ${data.lastYearContributions} last year, ${data.publicRepos} repos, ${data.totalStars} stars.`
  );

  fs.writeFileSync(path.join(ASSETS_DIR, "band-sky.svg"), buildBandSkySvg(data), "utf8");
  const repoMap = new Map(data.repos.map((r) => [r.name.toLowerCase(), r]));
  config.featuredProjects.forEach((p, i) => {
    const repoData = repoMap.get(p.repo.toLowerCase());
    fs.writeFileSync(path.join(ASSETS_DIR, `project-${i + 1}.svg`), buildProjectCardSvg(p, repoData, i), "utf8");
  });
  fs.writeFileSync(path.join(ASSETS_DIR, "band-meadow.svg"), buildBandMeadowSvg(), "utf8");
  for (const s of config.socials) {
    fs.writeFileSync(path.join(ASSETS_DIR, `social-${s.id}.svg`), buildSocialSvg(s), "utf8");
  }
  fs.writeFileSync(path.join(ROOT, "README.md"), buildReadme(data), "utf8");

  console.log("Generated Option 2 modular interactive Sky & Meadow SVGs and README.md!");
}

main().catch((err) => {
  console.error("Failed to generate profile:", err);
  process.exit(1);
});
