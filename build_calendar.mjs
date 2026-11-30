// 学会カレンダーの購読用 .ics を index.html の SOCIETIES から生成する
import { readFileSync, writeFileSync } from "node:fs";
import vm from "node:vm";

const html = readFileSync(new URL("./index.html", import.meta.url), "utf8");
const m = html.match(/const SOCIETIES = (\[[\s\S]*?\n\]);/);
if (!m) throw new Error("SOCIETIES が見つかりません");
const SOCIETIES = vm.runInNewContext(m[1]);

const esc = t => String(t || "").replace(/\\/g, "\\\\").replace(/;/g, "\;").replace(/,/g, "\\,").replace(/\n/g, "\\n");
const next = iso => { const [y, mo, d] = iso.split("-").map(Number); return new Date(Date.UTC(y, mo - 1, d + 1)).toISOString().slice(0, 10); };
const ymd = iso => iso.replace(/-/g, "");
const md = iso => { const [, mo, d] = iso.split("-").map(Number); return `${mo}/${d}`; };
const range = r => !r ? "未発表" : r.start && r.end ? `${md(r.start)}〜${md(r.end)}` : r.end ? `〜${md(r.end)}` : r.start ? `${md(r.start)}〜` : "未発表";
const STAMP = "20260101T000000Z";
// RFC 5545：1行75オクテットで折り返す
const fold = line => { const b = Buffer.from(line, "utf8"); if (b.length <= 75) return line; const out = []; let cur = ""; let len = 0;
  for (const ch of line) { const l = Buffer.byteLength(ch); if (len + l > (out.length ? 74 : 75)) { out.push(cur); cur = ""; len = 0; } cur += ch; len += l; }
  out.push(cur); return out.join("\r\n "); };
const cal = (name, desc, body) => ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Ortho Digest//JA", "CALSCALE:GREGORIAN", "METHOD:PUBLISH",
  "X-WR-CALNAME:" + esc(name), "X-WR-CALDESC:" + esc(desc), "X-WR-TIMEZONE:Asia/Tokyo", "REFRESH-INTERVAL;VALUE=DURATION:P1D", "X-PUBLISHED-TTL:P1D",
  ...body, "END:VCALENDAR"].map(fold).join("\r\n") + "\r\n";

const events = SOCIETIES.flatMap(e => {
  const desc = ["会場：" + e.venue + "（" + e.city + "）", "参加登録：" + range(e.reg), e.abs ? "演題登録：" + range(e.abs) : "",
    e.president ? "会長：" + e.president : "", e.theme ? "テーマ：" + e.theme : "", e.note || "", e.url].filter(Boolean).join("\n");
  return ["BEGIN:VEVENT", "UID:" + e.id + "@ortho-digest", "DTSTAMP:" + STAMP, "DTSTART;VALUE=DATE:" + ymd(e.start), "DTEND;VALUE=DATE:" + ymd(next(e.end)),
    "SUMMARY:" + esc(e.ed + " " + e.name), "LOCATION:" + esc(e.venue + "（" + e.city + "）"), "DESCRIPTION:" + esc(desc), "URL:" + e.url, "TRANSP:TRANSPARENT", "END:VEVENT"];
});

const deadlines = SOCIETIES.flatMap(e => {
  const out = [];
  const add = (kind, date, label) => { if (!date) return;
    const desc = [e.ed + " " + e.name, label + "：" + date, "学会：" + e.start + "〜" + e.end, "参加登録：" + range(e.reg), e.abs ? "演題登録：" + range(e.abs) : "", e.url].filter(Boolean).join("\n");
    out.push("BEGIN:VEVENT", "UID:" + e.id + "-" + kind + "@ortho-digest-reminder", "DTSTAMP:" + STAMP, "DTSTART;VALUE=DATE:" + ymd(date), "DTEND;VALUE=DATE:" + ymd(next(date)),
      "SUMMARY:" + esc("[" + label + "] " + e.short), "DESCRIPTION:" + esc(desc), "URL:" + e.url, "TRANSP:TRANSPARENT");
    if (kind.endsWith("end")) for (const d of [7, 1]) out.push("BEGIN:VALARM", "ACTION:DISPLAY", "DESCRIPTION:" + esc(e.short + " " + label + "まで" + d + "日"), "TRIGGER:-P" + d + "D", "END:VALARM");
    out.push("END:VEVENT"); };
  if (e.abs) { add("abs-start", e.abs.start, "演題登録 開始"); add("abs-end", e.abs.end, "演題登録 締切"); }
  if (e.reg) { add("reg-start", e.reg.start, "参加登録 開始"); add("reg-end", e.reg.end, "参加登録 締切"); }
  return out;
});

writeFileSync(new URL("./societies.ics", import.meta.url), cal("整形外科 学会カレンダー", "主要な整形外科関連学会の会期（Ortho Digest）", events));
writeFileSync(new URL("./society-deadlines.ics", import.meta.url), cal("整形外科 学会の締切", "演題登録・参加登録の開始日と締切（締切の7日前・1日前に通知）", deadlines));
console.log(`societies.ics: ${SOCIETIES.length}件 / society-deadlines.ics: 締切など`);
