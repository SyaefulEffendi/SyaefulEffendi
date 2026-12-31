/**
 * Full-Canvas Sky, White Clouds, Meadow & Solitary Tree — Unified GitHub Profile SVG Generator
 * Renders the ENTIRE profile dashboard (Hero, Stats, Top Languages, Contribution Activity,
 * Classic Streak Ring Card, Featured Projects, and About/Tech Stack) as clean frosted glass
 * floating over ONE continuous watercolor sky-to-meadow background canvas.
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

// High-contrast daylight semantic colors for light frosted glass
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

function formatShortDate(isoDate, includeYear = false) {
  if (!isoDate) return "";
  const d = new Date(`${isoDate.slice(0, 10)}T00:00:00Z`);
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const base = `${months[d.getUTCMonth()]} ${d.getUTCDate()}`;
  return includeYear ? `${base}, ${d.getUTCFullYear()}` : base;
}

function formatRange(startIso, endIso) {
  if (!startIso || !endIso) return "—";
  if (startIso === endIso) return formatShortDate(startIso);
  const sy = startIso.slice(0, 4);
  const ey = endIso.slice(0, 4);
  const curY = String(new Date().getUTCFullYear());
  if (sy !== ey) return `${formatShortDate(startIso, true)} - ${formatShortDate(endIso, true)}`;
  if (sy !== curY) return `${formatShortDate(startIso)} - ${formatShortDate(endIso)}, ${sy}`;
  return `${formatShortDate(startIso)} - ${formatShortDate(endIso)}`;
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

function wrapText(text, maxChars = 76, maxLines = 2) {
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

function computeStreaksFromDays(allDays) {
  if (!allDays.length) {
    return {
      current: 0,
      currentRange: "—",
      longest: 0,
      longestRange: "—",
      activeDays: 0,
      peakCount: 0,
    };
  }
  // Deduplicate by date keeping max count/level
  const byDate = new Map();
  for (const d of allDays) {
    const prev = byDate.get(d.date);
    if (!prev || d.count > prev.count || d.level > prev.level) {
      byDate.set(d.date, d);
    }
  }
  const sorted = [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));

  let longest = 0;
  let longestStart = null;
  let longestEnd = null;
  let run = 0;
  let runStart = null;

  for (const d of sorted) {
    const active = d.count > 0 || d.level > 0;
    if (active) {
      if (run === 0) runStart = d.date;
      run++;
      if (run >= longest) {
        longest = run;
        longestStart = runStart;
        longestEnd = d.date;
      }
    } else {
      run = 0;
      runStart = null;
    }
  }

  // Current streak (allow today UTC to be 0 if yesterday was active)
  const todayUtc = new Date().toISOString().slice(0, 10);
  const upToToday = sorted.filter((d) => d.date <= todayUtc);
  let idx = upToToday.length - 1;
  if (idx >= 0 && !(upToToday[idx].count > 0 || upToToday[idx].level > 0)) {
    idx--;
  }
  let current = 0;
  let curEnd = idx >= 0 ? upToToday[idx].date : null;
  let curStart = curEnd;
  while (idx >= 0 && (upToToday[idx].count > 0 || upToToday[idx].level > 0)) {
    current++;
    curStart = upToToday[idx].date;
    idx--;
  }

  return {
    current,
    currentRange: current > 0 ? formatRange(curStart, curEnd) : "No active streak",
    longest,
    longestRange: longest > 0 ? formatRange(longestStart, longestEnd) : "—",
  };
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
  let allTimeContributions = lastYear.totalContributions;
  let allDays = [...lastYear.days];

  const yearlyHtmls = Array.isArray(raw.yearlyContribHtml)
    ? raw.yearlyContribHtml
    : Array.isArray(raw.yearlyContribHtml?.value)
      ? raw.yearlyContribHtml.value
      : [];
  if (yearlyHtmls.length > 0) {
    let sumY = 0;
    const mergedDays = [];
    for (const yh of yearlyHtmls) {
      const parsed = parseContribHtml(yh || "");
      sumY += parsed.totalContributions;
      mergedDays.push(...parsed.days);
    }
    if (sumY > 0) allTimeContributions = sumY;
    if (mergedDays.length > 0) allDays = mergedDays;
  }

  return {
    createdAt: user.created_at || "2024-02-16T00:00:00Z",
    totalStars,
    publicRepos: user.public_repos ?? ownRepos.length,
    followers: user.followers ?? 0,
    lastYearContributions: lastYear.totalContributions,
    allTimeContributions,
    weeks: lastYear.weeks,
    days: lastYear.days,
    allDays,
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
  const curYear = new Date().getUTCFullYear();
  const years = [];
  for (let y = 2024; y <= curYear; y++) years.push(y);

  const yearlyFields = years
    .map(
      (y) => `
      y${y}: contributionsCollection(from: "${y}-01-01T00:00:00Z", to: "${y}-12-31T23:59:59Z") {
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
      }`
    )
    .join("\n");

  const query = `
    query($login: String!) {
      user(login: $login) {
        createdAt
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
        ${yearlyFields}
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

  const mapWeeks = (cal) =>
    (cal?.weeks || []).map((w) =>
      w.contributionDays.map((d) => ({
        date: d.date,
        count: d.contributionCount,
        level: levelMap[d.contributionLevel] ?? (d.contributionCount > 0 ? 1 : 0),
      }))
    );

  const lastYearWeeks = mapWeeks(u.contributionsCollection?.contributionCalendar);
  const lastYearDays = lastYearWeeks.flat();

  let allTimeContributions = 0;
  const allDays = [];
  for (const y of years) {
    const cal = u[`y${y}`]?.contributionCalendar;
    if (cal) {
      allTimeContributions += cal.totalContributions || 0;
      allDays.push(...mapWeeks(cal).flat());
    }
  }
  if (allTimeContributions === 0) {
    allTimeContributions = u.contributionsCollection.contributionCalendar.totalContributions;
  }

  return {
    createdAt: u.createdAt || "2024-02-16T00:00:00Z",
    totalStars,
    publicRepos: u.repositories.totalCount,
    followers: u.followers.totalCount,
    lastYearContributions: u.contributionsCollection.contributionCalendar.totalContributions,
    allTimeContributions,
    weeks: lastYearWeeks,
    days: lastYearDays,
    allDays: allDays.length ? allDays : lastYearDays,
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
    createdAt: user.created_at || "2024-02-16T00:00:00Z",
    totalStars,
    publicRepos: user.public_repos ?? ownRepos.length,
    followers: user.followers ?? 0,
    lastYearContributions: lastYear.totalContributions,
    allTimeContributions: lastYear.totalContributions,
    weeks: lastYear.weeks,
    days: lastYear.days,
    allDays: lastYear.days,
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
// UNIFIED FULL-CANVAS SVG (1200 x 1600)
// Top: Light Sky-Blue & White Clouds -> Bottom: Rolling Green Meadow & Solitary Tree on Right
// ---------------------------------------------------------------------------
function buildUnifiedProfileSvg(data) {
  const canvasArt = readArtDataUri("canvas-meadow.jpg");
  const topLangs = getTopLanguages(data.langBytes, 5);
  const streaks = computeStreaksFromDays(data.allDays);
  const activeDaysYear = data.days.filter((d) => d.count > 0 || d.level > 0).length;
  const peakCount = Math.max(0, ...data.days.map((d) => d.count || 0));
  const memberSince = `${formatShortDate(data.createdAt, true)} - Present`;

  // 1. Hero 4 Frosted Daylight Stat Pills (y=234, x=48..582)
  const heroStats = [
    { label: "Stars", value: formatCompact(data.totalStars) },
    { label: "Last Year", value: formatCompact(data.lastYearContributions) },
    { label: "Repositories", value: formatCompact(data.publicRepos) },
    { label: "Followers", value: formatCompact(data.followers) },
  ];
  const heroStatsSvg = heroStats
    .map((s, i) => {
      const x = 48 + i * 134;
      return `
        <g transform="translate(${x}, 232)" filter="url(#glassShadow)">
          <rect width="122" height="72" rx="14" fill="rgba(255, 255, 255, 0.78)" stroke="rgba(255, 255, 255, 0.96)" stroke-width="1.1"/>
          <text x="16" y="34" font-family="${SANS}" font-size="22" font-weight="800" fill="#0f172a">${esc(s.value)}</text>
          <text x="16" y="55" font-family="${SANS}" font-size="11.5" font-weight="600" fill="#475569">${esc(s.label)}</text>
        </g>`;
    })
    .join("");

  // 2. Top Languages Card (x=48, y=332, w=398, h=296)
  const langRowsSvg = topLangs
    .map((lang, i) => {
      const y = 66 + i * 44;
      const trackW = 350;
      const fillW = Math.max(10, Math.round((trackW * lang.percent) / 100));
      return `
        <g transform="translate(24, ${y})">
          <circle cx="5" cy="7" r="4" fill="${lang.color}"/>
          <text x="18" y="11" font-family="${SANS}" font-size="13" font-weight="600" fill="#0f172a">${esc(lang.name)}</text>
          <text x="${trackW}" y="11" text-anchor="end" font-family="${MONO}" font-size="12.5" font-weight="600" fill="#475569">${lang.percent}%</text>
          <rect x="0" y="21" width="${trackW}" height="7" rx="3.5" fill="#d9e6f0"/>
          <rect x="0" y="21" width="${fillW}" height="7" rx="3.5" fill="${lang.color}"/>
        </g>`;
    })
    .join("");

  // 3. Contribution Activity Card (x=466, y=332, w=686, h=296)
  const weeks = data.weeks.slice(-53);
  const cellColors = ["#e1ecf4", "#b4ebc1", "#62be73", "#268c48", "#0284c7"];
  const pitch = 12.1;
  const cellSize = 9.4;
  const gridLeft = 22;
  const gridTop = 84;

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
        return `<text x="${x.toFixed(1)}" y="73" font-family="${MONO}" font-size="10" fill="#64748b">${monthNames[m]}</text>`;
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

  // 30-day smooth curve inside Contribution Card
  const last30 = data.days.slice(-30);
  const sparkX = 22;
  const sparkY = 194;
  const sparkW = 640;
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

  // 4. Featured Projects Stacked Cleanly on LEFT (x=48..614, y=858..1254)
  // Leaves the ENTIRE RIGHT SIDE (x=635..1160) wide open for the solitary tree on the meadow!
  const repoMap = new Map(data.repos.map((r) => [r.name.toLowerCase(), r]));
  const projectsSvg = config.featuredProjects
    .map((p, idx) => {
      const repoData = repoMap.get(p.repo.toLowerCase());
      const title = repoData?.name || p.repo;
      const desc = p.customDescription || repoData?.description || "";
      const lang = repoData?.language || "Code";
      const langCol = LANG_COLORS[lang] || "#0284c7";
      const stars = repoData?.stars ?? 0;
      const updated = relativeTime(repoData?.updatedAt);
      const accent = idx === 0 ? "#0284c7" : idx === 1 ? "#268c48" : "#0891b2";
      const y = 858 + idx * 134;
      const lines = wrapText(desc, 78, 2);

      return `
        <g transform="translate(48, ${y})" filter="url(#glassShadow)">
          <rect width="568" height="120" rx="16" fill="rgba(255, 255, 255, 0.80)" stroke="rgba(255, 255, 255, 0.96)" stroke-width="1.1"/>
          <rect x="0" y="22" width="4" height="30" rx="2" fill="${accent}"/>
          <text x="22" y="34" font-family="${SANS}" font-size="16" font-weight="700" fill="#0f172a">${esc(title)}</text>

          <g transform="translate(546, 33)" text-anchor="end">
            <text x="0" y="0" font-family="${SANS}" font-size="11.5" fill="#64748b">Updated ${esc(updated)}</text>
          </g>

          ${lines
            .map(
              (line, li) =>
                `<text x="22" y="${58 + li * 19}" font-family="${SANS}" font-size="12.8" fill="#334155">${esc(line)}</text>`
            )
            .join("")}

          <circle cx="27" cy="100" r="4.2" fill="${langCol}"/>
          <text x="38" y="104" font-family="${SANS}" font-size="11.8" font-weight="600" fill="#1e293b">${esc(lang)}</text>
          <text x="132" y="104" font-family="${MONO}" font-size="11.5" fill="#475569">★ ${stars}</text>
          <text x="546" y="104" text-anchor="end" font-family="${MONO}" font-size="11" fill="#0369a1">${esc(p.liveUrl ? "Live Demo ↗" : "Repository ↗")}</text>
        </g>`;
    })
    .join("");

  // 5. About & Tech Stack floating over sunlit green meadow bottom (x=48, y=1364, w=1104, h=192)
  const colW = 342;
  const colGap = 15;
  const arsenalColsSvg = config.arsenal
    .map((group, gi) => {
      const gx = 24 + gi * (colW + colGap);
      const dotCol = gi === 0 ? "#0284c7" : gi === 1 ? "#268c48" : "#0891b2";
      const chipsSvg = group.items
        .map((item, ii) => {
          const col = ii % 4;
          const row = Math.floor(ii / 4);
          const chipW = 80;
          const chipH = 26;
          const cx = col * (chipW + 7);
          const cy = 26 + row * (chipH + 6);
          return `
            <g transform="translate(${cx}, ${cy})">
              <rect width="${chipW}" height="${chipH}" rx="7" fill="rgba(241, 247, 252, 0.92)" stroke="#cbd5e1" stroke-width="0.9"/>
              <text x="${chipW / 2}" y="17" text-anchor="middle" font-family="${SANS}" font-size="11" font-weight="600" fill="#1e293b">${esc(item)}</text>
            </g>`;
        })
        .join("");

      return `
        <g transform="translate(${gx}, 92)">
          <circle cx="5" cy="9" r="3.6" fill="${dotCol}"/>
          <text x="16" y="13" font-family="${SANS}" font-size="12.5" font-weight="700" fill="#0f172a">${esc(group.title)}</text>
          ${chipsSvg}
        </g>`;
    })
    .join("");

  // Gentle organic drifting breeze motes floating lazily from the solitary tree on the right
  const motes = [
    { x: 860, y: 1010, r: 2.3, dur: "15s", delay: "0s" },
    { x: 960, y: 1090, r: 2.0, dur: "18s", delay: "3.5s" },
    { x: 780, y: 1140, r: 2.2, dur: "16s", delay: "7s" },
    { x: 1020, y: 980, r: 1.9, dur: "20s", delay: "10s" },
    { x: 900, y: 1210, r: 2.1, dur: "17s", delay: "13s" },
  ];
  const motesSvg = motes
    .map(
      (m) =>
        `<circle cx="${m.x}" cy="${m.y}" r="${m.r}" fill="#ffffff" class="breeze" style="animation-duration:${m.dur};animation-delay:${m.delay}"/>`
    )
    .join("");

  // Classic Streak Ring arc: r=38 -> circumference = 238.76, leave a clean ~32px gap at top 12 o'clock for flame!
  // Start slightly right of 12 o'clock (-76deg) and sweep 332deg around to slightly left of 12 o'clock
  const streakRingPath = "M 345.2 31.1 A 38 38 0 1 1 326.8 31.1";

  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="1600" viewBox="0 0 1200 1600" role="img" aria-label="Moh. Syaeful Effendi — Full-Stack &amp; AI Developer">
  <defs>
    <clipPath id="canvasClip">
      <rect x="1" y="1" width="1198" height="1598" rx="20"/>
    </clipPath>
    <radialGradient id="heroSkyVeil" cx="24%" cy="10%" r="42%">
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
      <feDropShadow dx="0" dy="6" stdDeviation="8" flood-color="#0f2942" flood-opacity="0.10"/>
    </filter>
    <style>
      @keyframes meadowBreathe {
        0%, 100% { opacity: 0.84; }
        50% { opacity: 1; }
      }
      @keyframes gentleBreeze {
        0% { transform: translate(0px, 0px); opacity: 0; }
        18% { opacity: 0.72; }
        78% { opacity: 0.48; }
        100% { transform: translate(-240px, 42px); opacity: 0; }
      }
      .meadow-breathe { animation: meadowBreathe 4.8s ease-in-out infinite; }
      .breeze { animation: gentleBreeze 16s ease-in-out infinite; }
    </style>
  </defs>

  <g clip-path="url(#canvasClip)">
    <!-- FULL-PAGE CONTINUOUS SKY -> CLOUDS -> MEADOW & SOLITARY TREE WATERCOLOR BACKGROUND -->
    <rect width="1200" height="1600" fill="#a8d8f5"/>
    ${canvasArt ? `<image href="${canvasArt}" x="0" y="0" width="1200" height="1600" preserveAspectRatio="xMidYMid slice"/>` : ""}

    <!-- Subtle readability veil behind top-left sky typography -->
    <rect x="0" y="0" width="840" height="330" fill="url(#heroSkyVeil)"/>

    <!-- Peaceful drifting pollen/breeze near the solitary tree -->
    ${motesSvg}

    <!-- =================================================================== -->
    <!-- ROW 1: HERO HEADER & 4 LIVE STAT PILLS (Over open light-blue sky)   -->
    <!-- =================================================================== -->
    <text x="48" y="76" font-family="${SANS}" font-size="14" font-weight="600" letter-spacing="0.2" fill="#163f66">${esc(config.eyebrow)}</text>
    <text x="48" y="128" font-family="${SANS}" font-size="44" font-weight="800" letter-spacing="-0.8" fill="#0f172a">${esc(config.displayName)}</text>
    <text x="48" y="160" font-family="${SANS}" font-size="15.5" font-weight="500" fill="#1e293b">${esc(config.subtitle)}</text>

    <rect x="48" y="180" width="3" height="34" rx="1.5" fill="#2e8b4e"/>
    <text x="62" y="194" font-family="${SANS}" font-size="13.8" font-weight="500" fill="#1e293b">${esc(config.quote)}</text>
    <text x="62" y="212" font-family="${MONO}" font-size="11.5" fill="#334155">github.com/${esc(USERNAME)}</text>

    ${heroStatsSvg}

    <!-- =================================================================== -->
    <!-- ROW 2: TOP LANGUAGES + CONTRIBUTION ACTIVITY (Over mid sky/clouds)  -->
    <!-- =================================================================== -->
    <!-- Left Card: Top Languages -->
    <g transform="translate(48, 332)" filter="url(#glassShadow)">
      <rect width="398" height="296" rx="18" fill="rgba(255, 255, 255, 0.78)" stroke="rgba(255, 255, 255, 0.96)" stroke-width="1.1"/>
      <text x="24" y="36" font-family="${SANS}" font-size="16" font-weight="700" fill="#0f172a">Top Languages</text>
      <text x="374" y="35" text-anchor="end" font-family="${SANS}" font-size="11.5" fill="#64748b">Across public repos</text>
      ${langRowsSvg}
    </g>

    <!-- Right Card: Contribution Activity -->
    <g transform="translate(466, 332)" filter="url(#glassShadow)">
      <rect width="686" height="296" rx="18" fill="rgba(255, 255, 255, 0.80)" stroke="rgba(255, 255, 255, 0.96)" stroke-width="1.1"/>
      <text x="22" y="34" font-family="${SANS}" font-size="16" font-weight="700" fill="#0f172a">Contribution Activity</text>
      <text x="22" y="52" font-family="${SANS}" font-size="12" font-weight="600" fill="#0369a1">${formatCompact(data.lastYearContributions)} contributions in the last year</text>

      <!-- Legend -->
      <g transform="translate(514, 22)">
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

      <line x1="22" y1="184" x2="664" y2="184" stroke="#d9e6f0" stroke-width="1"/>
      ${areaPath ? `<path d="${areaPath}" fill="url(#waveFill)"/>` : ""}
      ${linePath ? `<path d="${linePath}" fill="none" stroke="url(#waveLine)" stroke-width="2" stroke-linecap="round"/>` : ""}

      <text x="22" y="274" font-family="${SANS}" font-size="11.5" fill="#475569">Last 30 days · Peak <tspan fill="#0f172a" font-weight="700">${peakCount} commits/day</tspan></text>
      <text x="664" y="274" text-anchor="end" font-family="${SANS}" font-size="11.5" fill="#475569"><tspan fill="#268c48" font-weight="700">${activeDaysYear}</tspan> active days this year</text>
    </g>

    <!-- =================================================================== -->
    <!-- ROW 3: CLASSIC STREAK CARD (Over white clouds, right open for peak) -->
    <!-- =================================================================== -->
    <g transform="translate(48, 654)" filter="url(#glassShadow)">
      <rect width="672" height="178" rx="18" fill="rgba(255, 255, 255, 0.80)" stroke="rgba(255, 255, 255, 0.96)" stroke-width="1.1"/>
      <line x1="224" y1="28" x2="224" y2="150" stroke="#cbd5e1" stroke-width="1.2"/>
      <line x1="448" y1="28" x2="448" y2="150" stroke="#cbd5e1" stroke-width="1.2"/>

      <!-- Column 1: Total Contributions -->
      <text x="112" y="80" text-anchor="middle" font-family="${SANS}" font-size="32" font-weight="800" fill="#0f172a">${formatCompact(data.allTimeContributions)}</text>
      <text x="112" y="114" text-anchor="middle" font-family="${SANS}" font-size="13.5" font-weight="600" fill="#334155">Total Contributions</text>
      <text x="112" y="138" text-anchor="middle" font-family="${SANS}" font-size="11.5" fill="#64748b">${esc(memberSince)}</text>

      <!-- Column 2: Current Streak (Classic Circular Ring + Flame at Top!) -->
      <path d="${streakRingPath}" fill="none" stroke="#0ea5e9" stroke-width="5.5" stroke-linecap="round"/>
      <!-- Flame icon cleanly seated at 12 o'clock gap -->
      <g transform="translate(323, 14) scale(1.08)">
        <path d="M12 2.2c.6 3.2-1.2 5.4-2.5 7.2-1.2 1.6-2.3 3.2-2.3 5.1 0 3.1 2.2 5.3 4.8 5.3 2.9 0 5.2-2.4 5.2-5.6 0-2.7-1.4-5.1-3-6.7-.1 1.3-.7 2.2-1.5 2.7.5-2.6.5-5.4-.7-8z" fill="#268c48"/>
        <path d="M12 11.4c-.9 1.2-1.6 2.2-1.6 3.5 0 1.4 1 2.5 2.1 2.5 1.3 0 2.3-1.1 2.3-2.6 0-1.3-.7-2.4-1.5-3.3-.2.8-.7 1.2-1.3 1.3.1-.5.1-1 0-1.4z" fill="#7dd3fc"/>
      </g>
      <text x="336" y="79" text-anchor="middle" font-family="${SANS}" font-size="30" font-weight="800" fill="#0f172a">${streaks.current}</text>
      <text x="336" y="132" text-anchor="middle" font-family="${SANS}" font-size="14" font-weight="700" fill="#0284c7">Current Streak</text>
      <text x="336" y="154" text-anchor="middle" font-family="${SANS}" font-size="11.5" fill="#64748b">${esc(streaks.currentRange)}</text>

      <!-- Column 3: Longest Streak -->
      <text x="560" y="80" text-anchor="middle" font-family="${SANS}" font-size="32" font-weight="800" fill="#0f172a">${streaks.longest}</text>
      <text x="560" y="114" text-anchor="middle" font-family="${SANS}" font-size="13.5" font-weight="600" fill="#334155">Longest Streak</text>
      <text x="560" y="138" text-anchor="middle" font-family="${SANS}" font-size="11.5" fill="#64748b">${esc(streaks.longestRange)}</text>
    </g>

    <!-- =================================================================== -->
    <!-- ROW 4: 3 FEATURED PROJECTS ON LEFT (Right wide open for the tree!)  -->
    <!-- =================================================================== -->
    ${projectsSvg}

    <!-- =================================================================== -->
    <!-- ROW 5: ABOUT & TECH STACK (Floating over sunlit meadow foreground)  -->
    <!-- =================================================================== -->
    <g transform="translate(48, 1364)" filter="url(#glassShadow)">
      <rect width="1104" height="192" rx="18" fill="rgba(255, 255, 255, 0.82)" stroke="rgba(255, 255, 255, 0.96)" stroke-width="1.1"/>
      <text x="24" y="32" font-family="${SANS}" font-size="15" font-weight="700" fill="#0f172a">About</text>
      <text x="82" y="32" font-family="${SANS}" font-size="13" fill="#1e293b">${esc(config.aboutLines[0])}</text>
      <text x="24" y="56" font-family="${SANS}" font-size="13" fill="#475569">${esc(config.aboutLines[1])}</text>
      <line x1="24" y1="74" x2="1080" y2="74" stroke="#d9e6f0" stroke-width="1"/>
      ${arsenalColsSvg}
    </g>
  </g>

  <!-- Crisp outer border framing the full watercolor canvas -->
  <rect x="1" y="1" width="1198" height="1598" rx="20" fill="none" stroke="#30363d" stroke-opacity="0.45" stroke-width="1.4"/>
</svg>`;
}

// ---------------------------------------------------------------------------
// CLICKABLE SOCIAL PILLS (Placed neatly below the full watercolor canvas)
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
// README.md COMPOSER (Full Canvas + Clickable Social & Project Links Bar)
// ---------------------------------------------------------------------------
function buildReadme(data) {
  const repoMap = new Map(data.repos.map((r) => [r.name.toLowerCase(), r]));

  const socialLinks = config.socials
    .map(
      (s) =>
        `  <a href="${s.url}" target="_blank" rel="noopener noreferrer"><img src="./assets/social-${s.id}.svg" alt="${s.label}" height="36" /></a>`
    )
    .join("\n");

  const projectQuickLinks = config.featuredProjects
    .map((p) => {
      const repo = repoMap.get(p.repo.toLowerCase());
      const href = p.liveUrl || repo?.url || `https://github.com/${USERNAME}/${p.repo}`;
      const label = p.liveUrl ? `${p.repo} (Live)` : p.repo;
      return `<a href="${href}" target="_blank" rel="noopener noreferrer">${label}</a>`;
    })
    .join(" &nbsp;·&nbsp; ");

  return `<!-- Auto-generated by scripts/generate.mjs — Full-Canvas Sky & Meadow Edition -->
<div align="center">
  <img src="./assets/profile.svg" alt="Moh. Syaeful Effendi — Full-Stack &amp; AI Developer" width="100%" />
</div>

<div align="center">
${socialLinks}
</div>

<p align="center">
  <sub>Featured: ${projectQuickLinks} &nbsp;·&nbsp; Auto-synced daily via GitHub Actions</sub>
</p>
`;
}

async function main() {
  const data = await fetchProfileData();
  const streaks = computeStreaksFromDays(data.allDays);
  console.log(
    `Synced @${USERNAME}: ${data.allTimeContributions} all-time (${data.lastYearContributions} last year), streak ${streaks.current}d / longest ${streaks.longest}d, ${data.publicRepos} repos, ${data.totalStars} stars.`
  );

  fs.writeFileSync(path.join(ASSETS_DIR, "profile.svg"), buildUnifiedProfileSvg(data), "utf8");
  for (const s of config.socials) {
    fs.writeFileSync(path.join(ASSETS_DIR, `social-${s.id}.svg`), buildSocialSvg(s), "utf8");
  }
  fs.writeFileSync(path.join(ROOT, "README.md"), buildReadme(data), "utf8");

  console.log("Generated unified full-canvas Sky & Meadow profile.svg and README.md!");
}

main().catch((err) => {
  console.error("Failed to generate profile:", err);
  process.exit(1);
});
