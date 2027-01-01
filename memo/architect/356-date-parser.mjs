// Prototype of the DateField parser (#356). Node 26.
const FMT = { year: "numeric", month: "2-digit", day: "2-digit" };
const epoch = (d) => d.toZonedDateTime("UTC").epochMilliseconds;
const fmt = (locale, opts) => new Intl.DateTimeFormat(locale, { ...opts, calendar: "gregory", timeZone: "UTC" });
const norm = (s) => s.normalize("NFKC").replace(/[\u061C\u200E\u200F\u2066-\u2069]/g, "").toLowerCase();
// any Unicode decimal digit -> ASCII
function asciiDigits(s) {
  return s.replace(/\p{Nd}/gu, (ch) => {
    const cp = ch.codePointAt(0);
    if (cp < 128) return ch;
    let zero = cp;
    while (/\p{Nd}/u.test(String.fromCodePoint(zero - 1)) && cp - (zero - 1) < 10) zero--;
    return String(cp - zero);
  });
}
function localeInfo(locale) {
  const parts = fmt(locale, FMT).formatToParts(epoch(Temporal.PlainDate.from("2026-11-25")));
  const order = parts.filter((p) => ["year", "month", "day"].includes(p.type)).map((p) => p.type);
  const months = new Map();
  const words = new Set();
  for (const style of ["long", "short", "narrow"]) {
    for (const o of [{ month: style }, { month: style, day: "numeric" }, { dateStyle: "long" }, { dateStyle: "full" }, { dateStyle: "medium" }]) {
      if (style === "narrow" && !o.month) continue;
      for (let m = 1; m <= 12; m++) {
        for (const p of fmt(locale, o).formatToParts(epoch(Temporal.PlainDate.from({ year: 2026, month: m, day: 25 })))) {
          const t = norm(p.value).replace(/\.$/, "").trim();
          if (p.type === "month" && !/^\d+$/.test(asciiDigits(t)) && style !== "narrow") months.set(t, m);
          else if ((p.type === "weekday" || p.type === "literal") && /\p{L}/u.test(t)) for (const w of t.split(/[^\p{L}]+/u)) if (w) words.add(w);
        }
      }
    }
  }
  for (let d = 1; d <= 7; d++) for (const style of ["long", "short"]) words.add(norm(fmt(locale, { weekday: style }).format(epoch(Temporal.PlainDate.from({ year: 2026, month: 11, day: d })))).replace(/\.$/, ""));
  for (const k of months.keys()) words.delete(k);
  return { order, months, words };
}
function monthOf(info, t) {
  if (info.months.has(t)) return info.months.get(t);
  if (t.length < 3) return null;
  const hits = new Set([...info.months].filter(([k]) => k.startsWith(t)).map(([, m]) => m));
  return hits.size === 1 ? [...hits][0] : null;
}
function expandYear(yy, today, min, max) {
  const base = today.year - 80; // window: 80 years back to 19 years ahead
  let y = base - (base % 100) + yy;
  if (y < base) y += 100;
  const ok = (v) => (!min || v >= min.year) && (!max || v <= max.year);
  if (!ok(y)) for (const alt of [y - 100, y + 100]) if (ok(alt)) return alt;
  return y;
}
export function parse(text, locale, { today = Temporal.PlainDate.from("2027-01-01"), min, max } = {}) {
  const info = localeInfo(locale);
  let s = asciiDigits(norm(text)).trim();
  if (s === "") return { value: null };
  const make = (y, m, d) => {
    try { return { value: Temporal.PlainDate.from({ year: y, month: m, day: d }, { overflow: "reject" }).toString() }; }
    catch { return { error: "no such date" }; }
  };
  const year = (tok) => (tok.length === 2 ? expandYear(Number(tok), today, min, max) : tok.length >= 4 && tok.length <= 6 ? Number(tok) : null);
  // 1. CJK markers
  let m = /^(\d+)\s*[年년]\s*(\d{1,2})\s*[月월]\s*(\d{1,2})\s*[日일]?\s*(\p{L}*)$/u.exec(s);
  if (m && (m[4] === "" || info.words.has(m[4]) || info.words.has("日" + m[4]))) { const y = year(m[1]); return y === null ? { error: "year" } : make(y, +m[2], +m[3]); }
  // 2. digits only
  if (/^\d+$/.test(s)) {
    if (s.length !== 8 && s.length !== 6) return { error: "not a date" };
    const w = info.order.map((t) => (t === "year" ? s.length - 4 : 2));
    let i = 0; const f = {};
    info.order.forEach((t, k) => { f[t] = s.slice(i, i + w[k]); i += w[k]; });
    const first = make(year(f.year), +f.month, +f.day);
    if (first.value || s.length === 6 || info.order[0] === "year") return first;
    return make(+s.slice(0, 4), +s.slice(4, 6), +s.slice(6, 8));
  }
  // 3. tokens
  const toks = s.split(/[^\p{L}\p{Nd}]+/u).flatMap((t) => t.match(/\d+|[^\d]+/g) ?? []);
  const nums = []; let month = null;
  for (const t of toks) {
    if (/^\d+$/.test(t)) nums.push(t);
    else if (monthOf(info, t) !== null) { if (month !== null) return { error: "two months" }; month = monthOf(info, t); }
    else if (info.words.has(t)) continue;
    else return { error: `unknown word "${t}"` };
  }
  if (month !== null) {
    if (nums.length !== 2) return { error: "needs day and year" };
    const yi = nums[0].length >= 3 ? 0 : nums[1].length >= 3 ? 1 : info.order.indexOf("year") < info.order.indexOf("day") ? 0 : 1;
    const y = year(nums[yi]); const d = nums[1 - yi];
    return y === null || d.length > 2 ? { error: "year" } : make(y, month, +d);
  }
  if (nums.length !== 3) return { error: nums.length === 2 ? "no year" : "not a date" };
  const long = nums.map((n, i) => (n.length >= 3 ? i : -1)).filter((i) => i >= 0);
  if (long.length > 1) return { error: "not a date" };
  const yi = long.length === 1 ? long[0] : info.order.indexOf("year");
  if (yi === 1) return { error: "not a date" };
  if (yi === 2 && info.order[0] === "year") return { error: "year last in a year-first locale" };
  const rest = nums.filter((_, i) => i !== yi);
  if (rest.some((n) => n.length > 2)) return { error: "not a date" };
  const md = yi === 0 ? ["month", "day"] : info.order.filter((t) => t !== "year");
  const y = year(nums[yi]);
  return y === null ? { error: "year" } : make(y, +rest[md.indexOf("month")], +rest[md.indexOf("day")]);
}
export function hint(locale) {
  const names = new Intl.DisplayNames(locale, { type: "dateTimeField" });
  return fmt(locale, FMT).formatToParts(epoch(Temporal.PlainDate.from("2026-11-25"))).map((p) => (["year", "month", "day"].includes(p.type) ? names.of(p.type) : p.value)).join("");
}
const show = (locale, iso) => fmt(locale, FMT).format(epoch(Temporal.PlainDate.from(iso)));
const locales = ["en-US", "en-GB", "de-DE", "fr-FR", "ja-JP", "ko-KR", "hu-HU", "ar-EG", "pl-PL", "es-ES"];
const inputs = ["05/09/2026", "5/9/26", "5/9/65", "13/05/2026", "2026-09-05", "2026/9/5", "２０２６／９／５", "2026年9月5日", "令和8年9月5日", "31/02/2026", "29/02/2027", "05092026", "20260905", "5 Sep 2026", "September 5, 2026", "5 septembre 2026", "5. September 2026", "5 de septiembre de 2026", "Saturday, September 5, 2026", "9/5", "٥/٩/٢٠٢٦", "5.9.2026", "5-9-2026", "tomorrow", "2026年9月"];
if (process.argv[2] === "table") {
  console.log("hints and shown text:");
  for (const l of locales) console.log(`  ${l}: order=${localeInfo(l).order.join(",")} hint="${hint(l)}" shows="${show(l, "2026-09-05")}" roundtrip=${JSON.stringify(parse(show(l, "2026-09-05"), l))}`);
  for (const l of ["en-US", "en-GB", "ja-JP"]) {
    console.log(`\n${l}`);
    for (const t of inputs) { const r = parse(t, l); console.log(`  ${t.padEnd(30)} -> ${r.value !== undefined ? r.value + (r.value ? "  shown " + show(l, r.value) : "") : "REFUSED (" + r.error + ")"}`); }
  }
  console.log("\nround trips of every dateStyle:");
  for (const l of locales) for (const ds of ["short", "medium", "long", "full"]) {
    const t = fmt(l, { dateStyle: ds }).format(epoch(Temporal.PlainDate.from("2026-09-05")));
    const r = parse(t, l); if (r.value !== "2026-09-05") console.log(`  ${l} ${ds}: "${t}" -> ${JSON.stringify(r)}`);
  }
  console.log("\ntwo-digit year with max=today (a birth date): 5/9/30 ->", parse("5/9/30", "en-GB", { max: Temporal.PlainDate.from("2027-01-01") }), " without:", parse("5/9/30", "en-GB"), " 5/9/50:", parse("5/9/50", "en-GB"));
}
