// ==UserScript==
// @name         คลังคลิป → YouTube (ตั้งเวลาโพสต์อัตโนมัติ)
// @namespace    clip-library
// @version      1.1
// @description  Fills YouTube Studio with a clip parked by the clip library (fb-poster Worker), then schedules or publishes it.
// @match        https://studio.youtube.com/*
// @grant        GM_xmlhttpRequest
// @connect      fb-poster.r-ronnakit9.workers.dev
// @run-at       document-start
// @noframes
// @updateURL    https://rronnakit9-prog.github.io/clip-library/yt-helper.user.js
// @downloadURL  https://rronnakit9-prog.github.io/clip-library/yt-helper.user.js
// ==/UserScript==
(async function () {
  // Studio drops cljob from the URL while loading: read it at document-start
  const m = location.search.match(/[?&]cljob=([a-z0-9]{20,})/);
  if (m) sessionStorage.setItem("cljob", m[1]);
  const job = sessionStorage.getItem("cljob");
  if (!job) return;
  if (document.readyState !== "complete") await new Promise(r => window.addEventListener("load", r, { once: true }));

  const W = "https://fb-poster.r-ronnakit9.workers.dev/";
  const S = ms => new Promise(r => setTimeout(r, ms));
  const $ = q => document.querySelector(q), vis = e => !!e && e.getClientRects().length > 0;
  const req = (path, type, body) => new Promise((res, rej) => GM_xmlhttpRequest({
    method: body ? "POST" : "GET", url: W + path, responseType: type, data: body,
    headers: body ? { "content-type": "application/json" } : {},
    onload: r => (r.status < 300 ? res(r.response) : rej(new Error("HTTP " + r.status))),
    onerror: () => rej(new Error("ต่อเน็ตไม่ได้")) }));
  const until = async (fn, ms, what) => { for (let t = 0; t < ms; t += 500) { const v = fn(); if (v) return v; await S(500); } throw new Error("รอนานเกินไป: " + what); };
  const banner = msg => { let b = document.getElementById("cl-banner"); if (!b) { b = document.createElement("div"); b.id = "cl-banner"; b.style.cssText = "position:fixed;top:0;left:0;right:0;z-index:2147483647;background:#c00;color:#fff;font:600 16px sans-serif;padding:10px;text-align:center"; document.body.appendChild(b); } b.textContent = "คลังคลิป → YouTube: " + msg; };
  const finish = o => { sessionStorage.removeItem("cljob"); return req("ttdone?job=" + job, "json", JSON.stringify(o)).catch(() => {}); };
  const flat = t => (t || "").replace(/\s+/g, " ").trim();
  const enter = el => ["keydown", "keypress", "keyup"].forEach(t => el.dispatchEvent(new KeyboardEvent(t, { key: "Enter", code: "Enter", keyCode: 13, which: 13, bubbles: true, composed: true })));
  const box = async (sel, text, what) => {
    const el = await until(() => vis($(sel)) && $(sel), 30000, what);
    el.focus(); document.execCommand("selectAll"); await S(200);
    document.execCommand(text ? "insertText" : "delete", false, text); await S(600);
    if (flat(el.innerText) !== flat(text)) throw new Error("กรอก" + what + "ไม่ตรง ยังไม่ได้โพสต์");
  };
  const field = async (inp, text) => { inp.focus(); inp.select(); document.execCommand("insertText", false, text); await S(300); enter(inp); await S(400); inp.blur(); await S(1500); };
  const radio = async (name, what) => {
    const r = await until(() => vis($(`tp-yt-paper-radio-button[name="${name}"]`)) && $(`tp-yt-paper-radio-button[name="${name}"]`), 20000, what);
    r.click(); await S(500);
    if (r.getAttribute("aria-checked") !== "true") throw new Error("เลือก" + what + "ไม่ได้");
  };

  try {
    banner("กำลังเริ่ม… อย่าเพิ่งปิดแท็บนี้");
    const meta = await req("ttjob?job=" + job, "json");
    if (!meta || meta.status !== "waiting" || !meta.yt) { sessionStorage.removeItem("cljob"); banner("งานนี้ทำไปแล้ว ปิดแท็บนี้ได้"); return; }
    // Studio falls back to the signed-in channel when this Chrome cannot open the wanted one
    const right = () => location.pathname.split("/")[2] === meta.yt.ch;
    if (!meta.yt.ch || !right()) throw new Error("Chrome นี้ไม่ได้ล็อกอินช่อง " + meta.acct + " · เปิดจาก Chrome ของช่องนั้น");
    const parts = [];
    for (let i = 0; i < meta.parts; i++) { banner("กำลังโหลดคลิป " + Math.round(i / meta.parts * 100) + "%"); parts.push(await req("ttpart?job=" + job + "&part=" + i, "arraybuffer")); }
    const file = new File(parts, meta.name, { type: "video/mp4" });
    if (meta.size && file.size !== meta.size) throw new Error("ไฟล์คลิปมาไม่ครบ");

    const inp = await until(() => $("ytcp-uploads-dialog input[type=file]"), 30000, "ช่องอัปคลิป");
    if (!right()) throw new Error("ช่องที่เปิดอยู่ไม่ใช่ " + meta.acct);
    const dt = new DataTransfer(); dt.items.add(file); inp.files = dt.files;
    inp.dispatchEvent(new Event("change", { bubbles: true }));
    banner("กำลังอัปคลิปขึ้น YouTube…");
    await until(() => vis($("#title-textarea #textbox")), 120000, "หน้ารายละเอียด (อาจอัปครบโควตาวันนี้)");
    await S(3000); // Studio writes the file name into the title a moment later
    await box("#title-textarea #textbox", meta.yt.title, "ชื่อคลิป");
    await box("#description-textarea #textbox", meta.caption, "คำบรรยาย");
    await radio(meta.yt.kids ? "VIDEO_MADE_FOR_KIDS_MFK" : "VIDEO_MADE_FOR_KIDS_NOT_MFK", "สำหรับเด็ก/ไม่ใช่");
    if (flat($("#title-textarea #textbox").innerText) !== flat(meta.yt.title)) throw new Error("ชื่อคลิปถูกเปลี่ยน ยังไม่ได้โพสต์");
    const link = (($("ytcp-uploads-dialog a[href*='youtu.be'], ytcp-uploads-dialog a[href*='youtube.com/shorts']") || {}).href) || "";

    for (let k = 0; k < 8 && !vis($('tp-yt-paper-radio-button[name="PUBLIC"]')); k++) { $("#next-button").click(); await S(1500); }
    const later = meta.at && meta.at > Date.now() + 16 * 60000;
    if (later) {
      banner("กำลังตั้งเวลา…");
      const at = new Date(meta.at), z = n => String(n).padStart(2, "0");
      (await until(() => vis($("#second-container-expand-button")) && $("#second-container-expand-button"), 20000, "ปุ่มตั้งเวลา")).click(); await S(1000);
      const trig = await until(() => vis($("#datepicker-trigger")) && $("#datepicker-trigger"), 15000, "ช่องวันที่");
      const day = String(at.getDate());
      const mon = new Intl.DateTimeFormat(document.documentElement.lang || "th-TH", { month: "short" }).format(at);
      const same = t => t.includes(mon) && (t.match(/\d+/g) || []).includes(String(at.getFullYear()));
      trig.click(); await S(1000);
      // typing a date is ignored by Studio: click the day in the calendar
      const cell = await until(() => {
        const box = [...document.querySelectorAll(".calendar-month")].find(x => same(flat((x.querySelector(".calendar-month-label") || {}).innerText)));
        return box && [...box.querySelectorAll(".calendar-day")].find(d => flat(d.innerText) === day && !/disabled|invisible/.test(d.className));
      }, 10000, "วันที่ในปฏิทิน");
      cell.scrollIntoView({ block: "center" }); cell.click(); await S(900);
      const shown = flat(trig.innerText);
      if (!same(shown) || !(shown.match(/\d+/g) || []).includes(day)) throw new Error("ตั้งวันที่ไม่ตรง (" + shown + ") ยังไม่ได้โพสต์");
      const ti = await until(() => [...document.querySelectorAll("#time-of-day-container input")].find(vis), 10000, "ช่องเวลา");
      const hm = z(at.getHours()) + ":" + z(at.getMinutes()), en = (at.getHours() % 12 || 12) + ":" + z(at.getMinutes()) + (at.getHours() < 12 ? " AM" : " PM");
      await field(ti, /[ap]m/i.test(ti.value) ? en : hm);
      if (![hm, hm.replace(/^0/, ""), en].includes(flat(ti.value).replace(/\s*น\.$/, ""))) throw new Error("ตั้งเวลาไม่ตรง (" + ti.value + ") ยังไม่ได้โพสต์");
    } else await radio("PUBLIC", "สาธารณะ");

    banner("รออัปโหลดให้ครบ…");
    await until(() => { const p = $("ytcp-video-upload-progress"); return p && !p.hasAttribute("uploading") && !/กำลังอัปโหลด|Uploading/i.test(p.innerText); }, 1200000, "อัปโหลด");
    const go = $("#done-button");
    if (!go || go.hasAttribute("disabled") || go.getAttribute("aria-disabled") === "true") throw new Error("ปุ่มบันทึกกดไม่ได้ ยังไม่ได้โพสต์");
    go.click();
    await until(() => !vis(go), 120000, "YouTube ยืนยัน (เช็กในช่องก่อนส่งใหม่)");
    await finish({ ok: true, link });
    banner("✅ " + (later ? "ตั้งเวลาโพสต์แล้ว" : "โพสต์แล้ว") + " ปิดแท็บนี้ได้");
  } catch (e) {
    banner("❌ " + e.message);
    await finish({ ok: false, error: e.message });
  }
})();
