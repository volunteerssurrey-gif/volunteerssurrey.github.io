/* Surrey Youth Volunteer Directory – loads listings from a published Google Sheet (CSV) */
const CONFIG = {
  // Google Sheets: File > Share > Publish to web > "Listings" tab > CSV, then paste the link here
  CSV_URL: "https://docs.google.com/spreadsheets/d/e/2PACX-1vQRPVFGzmMMZ2JjN5_W-28pGqy1HONWqXbXeAEG3eGwuF-rzq9G254dMiiiDXh8HlZ-sT48gDL_jOLJ/pub?gid=1937047553&single=true&output=csv",
  FALLBACK_URL: "listings.json",
  SUBMIT_FORM_URL: "Phttps://docs.google.com/spreadsheets/d/e/2PACX-1vQRPVFGzmMMZ2JjN5_W-28pGqy1HONWqXbXeAEG3eGwuF-rzq9G254dMiiiDXh8HlZ-sT48gDL_jOLJ/pub?gid=1937047553&single=true&output=csv",
  REPORT_FORM_URL: "https://docs.google.com/forms/d/e/1FAIpQLSfWF3zBL6BLub5dGadwfgE9ncMvb2bYxJquUQHjZ75ZtlBTLw/viewform?usp=header",
  AGES: [13, 14, 15, 16, 17, 18]
};

const $ = (id) => document.getElementById(id);
let ALL = [];

/* ---------- CSV parsing (handles quotes, commas, line breaks in cells) ---------- */
function parseCSV(text) {
  const rows = []; let row = [], cell = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') q = false;
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === ",") { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(cell); rows.push(row); row = []; cell = "";
    } else cell += c;
  }
  if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
  const head = (rows.shift() || []).map((h) => h.trim());
  return rows.filter((r) => r.some((v) => v.trim())).map((r) =>
    Object.fromEntries(head.map((h, i) => [h, (r[i] || "").trim()])));
}

/* ---------- Data loading ---------- */
async function loadListings() {
  const tries = [];
  if (!CONFIG.CSV_URL.startsWith("PASTE")) {
    tries.push(async () => parseCSV(await (await fetchOk(CONFIG.CSV_URL)).text()));
  }
  tries.push(async () => (await fetchOk(CONFIG.FALLBACK_URL)).json());
  for (const t of tries) { try { return await t(); } catch (e) { console.warn("Data source failed:", e); } }
  throw new Error("No data source available");
}
async function fetchOk(url) {
  const r = await fetch(url, { cache: "no-cache" });
  if (!r.ok) throw new Error(url + " " + r.status);
  return r;
}
function clean(rows) {
  return rows.map((r) => ({
    ...r,
    min_age: parseInt(r.min_age, 10) || 13,
    featured: /^yes$/i.test(r.featured || ""),
    remote: /^yes$/i.test(r.remote_option || "")
  })).filter((r) => /^active$/i.test(r.status || "") && r.organization && r.role_title);
}

/* ---------- Helpers ---------- */
function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}
function safeUrl(u) { try { const x = new URL(u); return /^https?:$/.test(x.protocol) ? x.href : null; } catch { return null; } }
function fmtDate(s) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s || "");
  const d = m ? new Date(+m[1], +m[2] - 1, +m[3]) : new Date(s);
  return isNaN(d) ? "" : d.toLocaleDateString("en-CA", { year: "numeric", month: "short", day: "numeric" });
}
function fillSelect(sel, values) {
  [...new Set(values.filter(Boolean))].sort().forEach((v) => sel.append(new Option(v, v)));
}

/* ---------- Rendering ---------- */
function card(r) {
  const a = el("article", "card" + (r.featured ? " featured" : ""));
  const badges = el("div", "badges");
  if (r.featured) badges.append(el("span", "badge star", "★ Featured"));
  if (r.category) badges.append(el("span", "badge", r.category));
  badges.append(el("span", "badge age", "Ages " + r.min_age + "+"));
  if (r.remote) badges.append(el("span", "badge", "Remote option"));
  a.append(badges, el("h3", "", r.role_title), el("p", "org", r.organization));
  if (r.description) a.append(el("p", "", r.description));
  const meta = [r.neighbourhood && "📍 " + r.neighbourhood, r.time_commitment && "⏱ " + r.time_commitment, r.schedule && "🗓 " + r.schedule].filter(Boolean);
  if (meta.length) a.append(el("p", "meta", meta.join(" · ")));
  if (r.requirements) a.append(el("p", "meta", "Requirements: " + r.requirements));
  if (r.transit_note) a.append(el("p", "meta", "🚌 " + r.transit_note));
  const v = fmtDate(r.last_verified);
  if (v) a.append(el("p", "verified", "Last verified " + v));
  const url = safeUrl(r.application_url);
  if (url) {
    const b = el("a", "btn btn-green", "Apply on their site");
    b.href = url; b.target = "_blank"; b.rel = "noopener noreferrer";
    b.setAttribute("aria-label", "Apply for " + r.role_title + " at " + r.organization + " (opens in a new tab)");
    a.append(b);
  } else if (r.contact_email && /^[^\s@]+@[^\s@]+$/.test(r.contact_email)) {
    const b = el("a", "btn btn-green", "Email the organization"); b.href = "mailto:" + r.contact_email; a.append(b);
  }
  return a;
}

function render() {
  const q = $("q").value.toLowerCase().trim(), cat = $("cat").value, hood = $("hood").value,
    age = $("age").value, time = $("time").value, remote = $("remote").checked;
  const out = ALL.filter((r) =>
    (!q || [r.organization, r.role_title, r.description, r.category, r.neighbourhood].join(" ").toLowerCase().includes(q)) &&
    (cat === "All" || r.category === cat) &&
    (hood === "All" || r.neighbourhood === hood) &&
    (time === "All" || r.time_commitment === time) &&
    (age === "Any" || r.min_age <= +age) &&
    (!remote || r.remote));
  out.sort((a, b) => b.featured - a.featured || (b.last_verified || "").localeCompare(a.last_verified || ""));
  const grid = $("grid"); grid.replaceChildren(...out.map(card));
  $("count").textContent = out.length === 1 ? "1 opportunity" : out.length + " opportunities";
  $("empty").hidden = out.length > 0 || !ALL.length;
}

/* ---------- Init ---------- */
function applyLinks() {
  const map = { submit: CONFIG.SUBMIT_FORM_URL, report: CONFIG.REPORT_FORM_URL };
  document.querySelectorAll("[data-link]").forEach((a) => {
    const u = safeUrl(map[a.dataset.link]);
    if (u) { a.href = u; a.target = "_blank"; a.rel = "noopener noreferrer"; }
  });
}
async function init() {
  applyLinks();
  if (!$("grid")) return;
  CONFIG.AGES.forEach((a) => $("age").append(new Option(a + " years old", a)));
  try {
    ALL = clean(await loadListings());
    fillSelect($("cat"), ALL.map((r) => r.category));
    fillSelect($("hood"), ALL.map((r) => r.neighbourhood));
    fillSelect($("time"), ALL.map((r) => r.time_commitment));
    $("loading").hidden = true;
    if (!ALL.length) { $("count").textContent = "No opportunities yet"; $("none").hidden = false; }
    render();
  } catch (e) {
    $("loading").hidden = true; $("error").hidden = false;
  }
}
["q", "cat", "hood", "age", "time", "remote"].forEach((id) => {
  const n = $(id); if (n) n.addEventListener(id === "q" ? "input" : "change", render);
});
const reset = $("reset");
if (reset) reset.addEventListener("click", () => { $("filters").reset(); render(); });
init();
