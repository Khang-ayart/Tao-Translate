// Cloudflare Worker: API dịch cho vBook, dùng Google Translate (miễn phí, không cần key)
// + lớp từ điển để ép dịch đúng tên riêng và danh xưng.
//
// POST /translate  body JSON:
//   { "text": "...", "from": "auto", "to": "vi",
//     "style": "tienhiep" | "default",     // văn phong (tùy chọn)
//     "dict_base": "https://.../dict/",     // thư mục chứa Names.txt, Titles.txt, PhienAm.txt (tùy chọn)
//     "names": "Names.txt",                 // tên file names (tùy chọn)
//     "model": "auto" | "google" | "edge" }  // công cụ dịch (mặc định auto: Google, bị chặn thì Edge)
//   trả về: { "text": "...", "warnings": [...] }
//
// Biến môi trường tùy chọn trong Cloudflare:
//   TOKEN      : nếu đặt, request phải có header  Authorization: Bearer <TOKEN>
//   DICT_BASE  : thư mục từ điển mặc định khi request không gửi dict_base

const GOOGLE_HOSTS = ["translate.googleapis.com", "translate.google.com"];
const UA =
  "Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Mobile Safari/537.36";
const CHUNK_SIZE = 3500; // chừa chỗ cho phần tên thay vào
const CONCURRENCY = 2;
const MAX_TEXT = 60000;
const DICT_TTL_MS = 5 * 60 * 1000;
const MAX_DICT_BYTES = 8 * 1024 * 1024;

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};

function json(obj, status = 200) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", ...CORS },
  });
}

/* ------------------------------------------------------------------ */
/* Chia đoạn                                                           */
/* ------------------------------------------------------------------ */

// Chia văn bản thành các mảnh <= size ký tự, ưu tiên cắt ở ranh giới dòng.
// Mỗi mảnh có "sep": chuỗi nối với mảnh kế tiếp ("\n" nếu cắt ở ranh giới dòng,
// "" nếu buộc phải cắt giữa một dòng quá dài).
export function splitText(text, size = CHUNK_SIZE) {
  const chunks = [];
  let cur = null;
  let curLen = 0;
  const flush = () => {
    if (cur) chunks.push({ text: cur.join("\n"), sep: "\n" });
    cur = null;
    curLen = 0;
  };
  for (const line of text.split("\n")) {
    if (line.length > size) {
      flush();
      for (let i = 0; i < line.length; i += size) {
        const piece = line.slice(i, i + size);
        const last = i + size >= line.length;
        chunks.push({ text: piece, sep: last ? "\n" : "" });
      }
      continue;
    }
    const extra = (cur ? 1 : 0) + line.length;
    if (cur && curLen + extra > size) flush();
    if (!cur) {
      cur = [line];
      curLen = line.length;
    } else {
      cur.push(line);
      curLen += extra;
    }
  }
  flush();
  if (chunks.length) chunks[chunks.length - 1].sep = "";
  return chunks;
}

/* ------------------------------------------------------------------ */
/* Từ điển                                                             */
/* ------------------------------------------------------------------ */

const CJK = /[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]/;

// Đọc file dạng  Hán=Việt  (mỗi dòng một mục). Bỏ dòng trống và dòng bắt đầu bằng #.
// Nếu có nhiều nghĩa ngăn bằng | thì lấy nghĩa đầu. Mục trùng: mục đầu tiên thắng.
// Dòng chỉ có chữ Hán (hoặc "Hán=") nghĩa là "tự đổi sang Hán Việt".
export function parseDict(text) {
  const map = new Map();
  for (let line of String(text || "").replace(/^\uFEFF/, "").split(/\r?\n/)) {
    line = line.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    const key = (eq < 0 ? line : line.slice(0, eq)).trim();
    const val = eq < 0 ? "" : line.slice(eq + 1).split("|")[0].trim();
    if (!key || map.has(key)) continue;
    map.set(key, val);
  }
  return map;
}

// Chữ Hán -> Hán Việt, ví dụ 张三 -> "Trương Tam". Thiếu chữ nào thì trả null.
export function hanViet(key, phienAm, capitalize = true) {
  const parts = [];
  for (const ch of Array.from(key)) {
    const v = phienAm.get(ch);
    if (!v) return null;
    parts.push(capitalize ? v.charAt(0).toUpperCase() + v.slice(1) : v);
  }
  return parts.join(" ");
}

function escapeRe(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

async function fetchDict(url, warnings) {
  try {
    if (!/^https:\/\//i.test(url)) throw new Error("chỉ nhận link https");
    const res = await fetch(url, { cf: { cacheTtl: 300, cacheEverything: true } });
    if (!res.ok) throw new Error("HTTP " + res.status);
    const text = await res.text();
    if (text.length > MAX_DICT_BYTES) throw new Error("file quá lớn");
    return text;
  } catch (e) {
    warnings.push("Không tải được " + url + " (" + e.message + ")");
    return "";
  }
}

const glossaryMemo = new Map();

// Tạo bộ thay thế cho một request. Kết quả được nhớ 5 phút theo (thư mục, file, style).
export async function getGlossary({ base, namesFile, style }, warnings) {
  const useTitles = style === "tienhiep";
  const key = [base, namesFile, useTitles].join("|");
  const hit = glossaryMemo.get(key);
  if (hit && Date.now() - hit.t < DICT_TTL_MS) {
    warnings.push(...hit.w);
    return hit.g;
  }
  if (!base) return null;
  const mine = []; // cảnh báo của lần dựng này, để lần sau dùng lại
  const before = warnings.length;

  const join = (f) => base.replace(/\/*$/, "/") + encodeURIComponent(f).replace(/%2F/g, "/");
  const [namesText, titlesText] = await Promise.all([
    namesFile ? fetchDict(join(namesFile), warnings) : "",
    useTitles ? fetchDict(join("Titles.txt"), warnings) : "",
  ]);

  const names = parseDict(namesText);
  const titles = parseDict(titlesText);

  let phienAm = null;
  if ([...names.values()].some((v) => !v)) {
    phienAm = parseDict(await fetchDict(join("PhienAm.txt"), warnings));
  }

  const map = new Map(); // Hán -> Việt, tên riêng ghi đè danh xưng
  for (const [k, v] of titles) if (v && k.length >= 2) map.set(k, v);
  for (const [k, v] of names) {
    if (k.length < 2) continue; // tên 1 chữ quá dễ khớp nhầm
    let vi = v;
    if (!vi && phienAm) vi = hanViet(k, phienAm);
    if (vi) map.set(k, vi);
    else warnings.push("Bỏ qua tên '" + k + "': thiếu bản Việt hoặc thiếu chữ trong PhienAm.txt");
  }

  let g = null;
  if (map.size) {
    const keys = [...map.keys()].sort((a, b) => b.length - a.length);
    g = { map, re: new RegExp(keys.map(escapeRe).join("|"), "g") };
  }
  mine.push(...warnings.slice(before));
  glossaryMemo.set(key, { t: Date.now(), g, w: mine });
  return g;
}

/* ------------------------------------------------------------------ */
/* Thay tên trước khi dịch, trả lại sau khi dịch                       */
/* ------------------------------------------------------------------ */

// Cách 1 (inline): thay thẳng bản Việt vào câu, Google thường giữ nguyên chữ Latin
// và hiểu đó là tên người nên câu văn vẫn mượt.
export function protectInline(text, g) {
  const used = new Set();
  const out = text.replace(g.re, (m, offset, whole) => {
    const vi = g.map.get(m);
    used.add(vi);
    const prev = whole[offset - 1];
    const next = whole[offset + m.length];
    return (prev && !/\s/.test(prev) ? " " : "") + vi + (next && !/\s/.test(next) ? " " : "");
  });
  return { text: out, used: [...used] };
}

// Cách 2 (placeholder): thay bằng mã ASCII, dịch xong đổi lại. Dùng khi cách 1 bị Google làm hỏng tên.
export function protectPlaceholder(text, g) {
  const list = [];
  const idx = new Map();
  const out = text.replace(g.re, (m, offset, whole) => {
    const vi = g.map.get(m);
    if (!idx.has(vi)) {
      idx.set(vi, list.length);
      list.push(vi);
    }
    const prev = whole[offset - 1];
    const next = whole[offset + m.length];
    return (prev && !/\s/.test(prev) ? " " : "") + "ZQ" + idx.get(vi) + "ZQ" + (next && !/\s/.test(next) ? " " : "");
  });
  return { text: out, list };
}

export function restorePlaceholder(text, list) {
  return text.replace(/ZQ\s?(\d+)\s?ZQ/gi, (m, n) => (list[Number(n)] !== undefined ? list[Number(n)] : m));
}

// Dọn khoảng trắng thừa do việc chèn tên tạo ra.
export function tidy(text) {
  return text
    .replace(/[ \t]{2,}/g, " ")
    .replace(/ +([,.!?;:)\]”’…])/g, "$1")
    .replace(/([“‘(\[]) +/g, "$1")
    .replace(/[ \t]+$/gm, "");
}

/* ------------------------------------------------------------------ */
/* Văn phong tiên hiệp: đổi cách xưng hô của Google sang kiểu truyện   */
/* ------------------------------------------------------------------ */

const L = "\\p{L}";
function wordRe(alts) {
  return new RegExp("(?<![" + L + "])(" + alts + ")(?![" + L + "])", "giu");
}
const STYLE_RULES = [
  [wordRe("anh ấy|anh ta|ông ấy|ông ta|cậu ấy|cậu ta|gã ta|hắn ta"), "hắn"],
  [wordRe("cô ấy|cô ta|bà ấy|bà ta|nàng ấy|chị ấy|chị ta"), "nàng"],
  [new RegExp("(?<![" + L + "])(tôi)(?![" + L + "])(?!\\s+luyện)", "giu"), "ta"],
];

export function tienHiepStyle(text) {
  let out = text;
  for (const [re, to] of STYLE_RULES) {
    out = out.replace(re, (m) => (m.charAt(0) !== m.charAt(0).toLowerCase() ? to.charAt(0).toUpperCase() + to.slice(1) : to));
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Google Translate                                                    */
/* ------------------------------------------------------------------ */

async function googleTranslate(q, from, to) {
  const body = new URLSearchParams({
    client: "gtx", sl: from, tl: to, dt: "t", dj: "0", ie: "UTF-8", oe: "UTF-8", q,
  }).toString();
  let lastStatus = 0;
  for (let round = 0; round < 2; round++) {
    if (round > 0) await new Promise((r) => setTimeout(r, 700));
    for (const host of GOOGLE_HOSTS) {
      let res;
      try {
        res = await fetch("https://" + host + "/translate_a/single", {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8", "User-Agent": UA },
          body,
        });
      } catch (e) {
        continue;
      }
      if (!res.ok) {
        lastStatus = res.status;
        continue; // 429, 403, 5xx: thử địa chỉ khác
      }
      let data;
      try {
        data = await res.json();
      } catch (e) {
        lastStatus = 200;
        continue;
      }
      if (Array.isArray(data) && Array.isArray(data[0])) {
        return data[0].map((seg) => (seg && seg[0]) || "").join("");
      }
    }
  }
  throw new Error("Google từ chối (HTTP " + (lastStatus || "không kết nối được") + ")");
}

// Microsoft Edge Translate: miễn phí, lấy token tạm rồi gọi API.
let edgeToken = { v: "", t: 0 };
const EDGE_LANG = { auto: "", zh: "zh-Hans", "zh-CN": "zh-Hans", "zh-TW": "zh-Hant" };
function edgeLang(l) {
  return Object.prototype.hasOwnProperty.call(EDGE_LANG, l) ? EDGE_LANG[l] : l;
}
async function edgeAuth(force) {
  if (!force && edgeToken.v && Date.now() - edgeToken.t < 8 * 60 * 1000) return edgeToken.v;
  const res = await fetch("https://edge.microsoft.com/translate/auth", { headers: { "User-Agent": UA } });
  if (!res.ok) throw new Error("Edge cấp token lỗi HTTP " + res.status);
  const v = (await res.text()).trim();
  if (!v) throw new Error("Edge không trả token");
  edgeToken = { v, t: Date.now() };
  return v;
}
async function edgeTranslate(q, from, to, retried = false) {
  const token = await edgeAuth(retried);
  const qs = new URLSearchParams({ "api-version": "3.0", to: edgeLang(to) || "vi" });
  const f = edgeLang(from);
  if (f) qs.set("from", f);
  const res = await fetch("https://api-edge.cognitive.microsofttranslator.com/translate?" + qs.toString(), {
    method: "POST",
    headers: { Authorization: "Bearer " + token, "Content-Type": "application/json", "User-Agent": UA },
    body: JSON.stringify([{ Text: q }]),
  });
  if ((res.status === 401 || res.status === 403) && !retried) return edgeTranslate(q, from, to, true);
  if (!res.ok) throw new Error("Edge trả về HTTP " + res.status);
  const data = await res.json();
  const t = data && data[0] && data[0].translations && data[0].translations[0] && data[0].translations[0].text;
  if (typeof t !== "string") throw new Error("Edge trả về dữ liệu lạ");
  return t;
}

// Chọn công cụ dịch. "auto": Google trước, nếu Google bị chặn thì dùng Edge
// (và nhớ 60 giây là Google đang chặn để khỏi chờ lại).
let googleBadUntil = 0;
async function engineTranslate(q, from, to, engine, notes) {
  if (engine === "edge") return edgeTranslate(q, from, to);
  if (engine === "google") return googleTranslate(q, from, to);
  let gErr = "";
  if (Date.now() >= googleBadUntil) {
    try {
      return await googleTranslate(q, from, to);
    } catch (e) {
      gErr = e.message;
      googleBadUntil = Date.now() + 60000;
    }
  }
  try {
    const out = await edgeTranslate(q, from, to);
    if (notes && !notes.includes("Đã dùng Edge Translate vì Google đang chặn")) {
      notes.push("Đã dùng Edge Translate vì Google đang chặn");
    }
    return out;
  } catch (e) {
    googleBadUntil = 0;
    throw new Error((gErr ? gErr + "; " : "") + "Edge lỗi: " + e.message);
  }
}

// Dịch một mảnh, có bảo vệ tên nếu có từ điển.
export async function translateChunk(text, from, to, g, warnings, engine = "auto") {
  const tr = (q) => engineTranslate(q, from, to, engine, warnings);
  if (!g || !g.re) return tr(text);
  g.re.lastIndex = 0;
  if (!g.re.test(text)) return tr(text);
  g.re.lastIndex = 0;

  const a = protectInline(text, g);
  const outA = tidy(await tr(a.text));
  const lower = outA.toLowerCase();
  const lost = a.used.filter((vi) => !lower.includes(vi.toLowerCase()));
  if (!lost.length) return outA;

  // Làm hỏng ít nhất một tên: dịch lại mảnh này bằng placeholder.
  g.re.lastIndex = 0;
  const b = protectPlaceholder(text, g);
  const outB = tidy(restorePlaceholder(await tr(b.text), b.list));
  const lowerB = outB.toLowerCase();
  const stillLost = b.list.filter((vi) => !lowerB.includes(vi.toLowerCase()));
  if (stillLost.length < lost.length) return outB;
  if (warnings) warnings.push("Một số tên có thể chưa đúng: " + lost.slice(0, 5).join(", "));
  return outA;
}

export async function translateAll(text, from, to, g = null, style = "default", warnings = [], engine = "auto") {
  const chunks = splitText(text);
  const out = new Array(chunks.length);
  let next = 0;
  async function run() {
    while (next < chunks.length) {
      const i = next++;
      const c = chunks[i].text;
      out[i] = c.trim() === "" ? c : await translateChunk(c, from, to, g, warnings, engine);
    }
  }
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, chunks.length) }, run));
  let result = out.map((t, i) => t + chunks[i].sep).join("");
  if (style === "tienhiep") result = tienHiepStyle(result);
  return result;
}

/* ------------------------------------------------------------------ */
/* HTTP                                                                */
/* ------------------------------------------------------------------ */

export default {
  async fetch(request, env) {
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
    const url = new URL(request.url);

    if (request.method === "GET" && url.pathname === "/") {
      return json({ ok: true, service: "vbook-google-translate", usage: "POST /translate" });
    }
    if (url.pathname !== "/translate" || request.method !== "POST") {
      return json({ error: "Not found. Dùng POST /translate" }, 404);
    }
    if (env && env.TOKEN) {
      const auth = request.headers.get("Authorization") || "";
      if (auth !== "Bearer " + env.TOKEN) return json({ error: "Sai token" }, 401);
    }

    let payload;
    try {
      payload = await request.json();
    } catch (e) {
      return json({ error: "Body phải là JSON" }, 400);
    }
    const text = typeof payload.text === "string" ? payload.text : "";
    const from = (payload.from || "auto").toString();
    const to = (payload.to || "vi").toString();
    const style = (payload.style || "default").toString();
    const base = ((payload.dict_base || (env && env.DICT_BASE) || "") + "").trim();
    const namesFile = ((payload.names || "Names.txt") + "").trim();
    let engine = ((payload.model || payload.engine || (env && env.ENGINE) || "auto") + "").trim().toLowerCase();
    if (!["auto", "google", "edge"].includes(engine)) engine = "auto";
    if (!text.trim()) return json({ text: "" });
    if (text.length > MAX_TEXT) return json({ error: "Văn bản quá dài (tối đa " + MAX_TEXT + " ký tự)" }, 413);

    const warnings = [];
    try {
      const g = base ? await getGlossary({ base, namesFile, style }, warnings) : null;
      const result = await translateAll(text, from, to, g, style, warnings, engine);
      return json(warnings.length ? { text: result, warnings } : { text: result });
    } catch (e) {
      return json({ error: e.message }, 502);
    }
  },
};
