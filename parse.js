// Kategóriák, színek és a "gyors bevitel" értelmező (diktált szövegből összeg + kategória + név)

const CATEGORIES = [
  ["Fahéj", "#B9764A"],
  ["Közlekedés", "#7A93A8"],
  ["Szórakozás", "#B27C93"],
  ["Eating Out", "#E3A16F"],
  ["Egészség", "#8DA48A"],
  ["Bori (Baba)", "#E8AEB3"],
  ["Bevásárlás", "#C9A45E"],
  ["Utazás", "#5F8C8A"],
  ["Ajándékok", "#C46A5E"],
  ["Önmagunk", "#9C89B8"],
  ["Lakhatás", "#8A6F5A"],
  ["Rezsi", "#D6C08E"],
  ["Autó", "#5E6B73"],
  ["Egyéb", "#A8A29A"],
];

// Kulcsszavak, amikből a kategóriát kitalálja (ékezet nélkül, kisbetűvel).
// Nyugodtan bővítsd a saját szavaiddal!
const ALIASES = {
  "Fahéj": ["fahej"],
  "Közlekedés": ["bkv", "busz", "villamos", "metro", "taxi", "berlet", "vonat", "mav", "volan", "hev"],
  "Szórakozás": ["mozi", "koncert", "szinhaz", "netflix", "spotify", "hbo", "buli", "muzeum"],
  "Eating Out": ["eating out", "etterem", "kavezo", "wolt", "foodora", "ebed", "vacsora", "reggeli", "pizza", "burger", "kave"],
  "Egészség": ["orvos", "gyogyszer", "patika", "gyogyszertar", "fogorvos", "vitamin", "labor"],
  "Bori (Baba)": ["bori", "baba", "pelenka", "tapszer", "babaruha"],
  "Bevásárlás": ["bevasarlas", "bolt", "spar", "tesco", "lidl", "aldi", "penny", "auchan", "cba", "dm", "rossmann", "piac"],
  "Utazás": ["szallas", "repulo", "repjegy", "nyaralas", "hotel", "airbnb"],
  "Ajándékok": ["ajandek", "szulinap", "szuletesnap"],
  "Önmagunk": ["fodrasz", "kozmetikus", "ruha", "cipo", "konyv", "edzes", "konditerem", "masszazs"],
  "Lakhatás": ["alberlet", "lakber", "kozos koltseg", "torleszto"],
  "Rezsi": ["villany", "gaz", "viz", "internet", "telefon", "futes", "csatorna"],
  "Autó": ["auto", "benzin", "tankolas", "parkolas", "autopalya", "matrica", "szerviz", "kgfb", "gumi"],
  "Egyéb": ["egyeb"],
};

const CAT_NAMES = CATEGORIES.map(c => c[0]);
const CAT_COLOR = Object.fromEntries(CATEGORIES);

function normChar(c) {
  const r = c.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  return r.length ? r[0] : c;
}
function normStr(s) { return Array.from(String(s || "")).map(normChar).join(""); }
function escapeRe(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }

// minta → kategória, a leghosszabb minta előre
const PATTERNS = (() => {
  const list = [];
  for (const name of CAT_NAMES) {
    list.push([normStr(name), name, true]);
    list.push([normStr(name).replace(/[()]/g, ""), name, true]);
    for (const a of ALIASES[name] || []) list.push([a, name, a === "bori" || a === "eating out"]);
  }
  // előbb a kategórianevek, utána a kulcsszavak; mindkettőn belül a hosszabb előre
  return list.sort((a, b) => (b[2] - a[2]) || (b[0].length - a[0].length));
})();

function canonCategory(s) {
  const n = normStr(s).replace(/[^a-z0-9]/g, "");
  for (const name of CAT_NAMES) if (normStr(name).replace(/[^a-z0-9]/g, "") === n) return name;
  if (n === "bori" || n === "baba") return "Bori (Baba)";
  return "Egyéb";
}

function parseQuick(text) {
  const chars = Array.from(String(text || ""));
  let n = chars.map(normChar).join("");
  const cuts = [];
  const mask = (a, b) => { cuts.push([a, b]); n = n.slice(0, a) + " ".repeat(b - a) + n.slice(b); };
  let amount = null, category = null, aliasWord = null;

  const m = /(\d{1,3}(?:[ . ]\d{3})+|\d+)(?:[,.]\d+)?(\s*(?:ezer|e)(?![a-z0-9]))?(\s*(?:ft|forint|huf)(?![a-z0-9])\.?)?/.exec(n);
  if (m) {
    amount = parseInt(m[1].replace(/[ . ]/g, ""), 10);
    if (m[2]) amount *= 1000;
    mask(m.index, m.index + m[0].length);
  }
  for (const [pat, name, isName] of PATTERNS) {
    const re = new RegExp("(^|[^a-z0-9])(" + escapeRe(pat) + ")(?=$|[^a-z0-9])");
    const r = re.exec(n);
    if (r) {
      const start = r.index + r[1].length;
      category = name;
      if (!isName) aliasWord = chars.slice(start, start + pat.length).join("");
      mask(start, start + pat.length);
      break;
    }
  }
  // maradék szöveg = megnevezés
  const keep = chars.map((c, i) => cuts.some(([a, b]) => i >= a && i < b) ? " " : c).join("");
  let name = keep.replace(/\b(kategoria|kategória)\b/gi, " ")
    .replace(/\s+/g, " ").replace(/^[\s,.;:–-]+|[\s,.;:–-]+$/g, "").trim();
  if (!name && aliasWord) name = aliasWord;
  if (name) name = name[0].toUpperCase() + name.slice(1);
  return { amount, category, name };
}

function parseAmount(v) {
  if (typeof v === "number") return Math.round(v);
  let s = String(v || "").toLowerCase().replace(/ /g, " ").replace(/(ft|huf|forint)\.?/g, "").replace(/ /g, "");
  if (/^\d{1,3}([.,]\d{3})+$/.test(s)) s = s.replace(/[.,]/g, "");
  const x = parseFloat(s.replace(",", "."));
  return isNaN(x) ? null : Math.round(x);
}

// GitHub issue → tétel (ugyanaz a logika, mint az asztali appban)
function parseIssue(issue) {
  if (issue.pull_request) return null;
  const body = (issue.body || "").trim();
  let data = null;
  try { data = JSON.parse(body); } catch (e) {
    const mm = body.match(/\{[\s\S]*\}/);
    if (mm) { try { data = JSON.parse(mm[0]); } catch (e2) { data = null; } }
  }
  if (!data || typeof data !== "object") {
    data = {};
    for (const line of body.split(/\r?\n/)) {
      const r = /^\s*([A-Za-zÁÉÍÓÖŐÚÜŰáéíóöőúüű]+)\s*[:=]\s*(.+)$/.exec(line);
      if (r) data[normStr(r[1]).replace(/[^a-z0-9]/g, "")] = r[2].trim();
    }
    if (!("osszeg" in data)) return null;
  }
  const amount = parseAmount(data.osszeg);
  if (!amount || amount <= 0) return null;
  let datum = (String(data.datum || "").match(/(\d{4})\D{1,3}(\d{1,2})\D{1,3}(\d{1,2})/) || [])
    .slice(1).map((x, i) => i ? x.padStart(2, "0") : x).join("-");
  if (!datum) datum = localISODate(new Date(issue.created_at));
  return { number: issue.number, osszeg: amount, kategoria: canonCategory(data.kategoria),
           nev: String(data.nev || "").trim(), datum };
}

function localISODate(d) {
  const z = n => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`;
}

function fmtHuf(n) {
  return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, " ") + " Ft";
}

if (typeof module !== "undefined") {
  module.exports = { CATEGORIES, CAT_NAMES, parseQuick, parseIssue, parseAmount, canonCategory, fmtHuf };
}
