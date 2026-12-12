// ==UserScript==
// @name         คลังคลิป → TikTok (ตั้งเวลาโพสต์อัตโนมัติ)
// @namespace    clip-library
// @version      1.8
// @description  Fills TikTok Studio with a clip parked by the clip library (fb-poster Worker), then schedules or posts it.
// @match        https://www.tiktok.com/tiktokstudio/upload*
// @match        https://rronnakit9-prog.github.io/clip-library/*
// @grant        GM_xmlhttpRequest
// @connect      fb-poster.r-ronnakit9.workers.dev
// @connect      affiliate.shopee.co.th
// @run-at       document-idle
// @updateURL    https://rronnakit9-prog.github.io/clip-library/tt-helper.user.js
// @downloadURL  https://rronnakit9-prog.github.io/clip-library/tt-helper.user.js
// ==/UserScript==
// สรุปค่า KPI (user 2026-12-08): while the clip library is open, pull Shopee affiliate clicks/orders by Sub_id with this
// Chrome's Shopee login and save them to the Worker /stats, at most every 6 h. No Shopee login here = silently skipped.
if (location.host === "rronnakit9-prog.github.io") (async function () {
  const W = "https://fb-poster.r-ronnakit9.workers.dev/", key = localStorage.getItem("vidlib-fbkey") || "";
  if (!key) return;
  const gx = (url, opt) => new Promise((res, rej) => GM_xmlhttpRequest(Object.assign({ url, method: "GET", responseType: "json",
    onload: r => (r.status < 300 && r.response ? res(r.response) : rej(new Error("HTTP " + r.status))), onerror: () => rej(new Error("net")) }, opt || {})));
  const cur = await gx(W + "stats", { headers: { "x-key": key } }).catch(() => ({}));
  if (cur.days && Date.now() - (cur.at || 0) < 6 * 3600e3) return;
  const A = "https://affiliate.shopee.co.th", ref = { headers: { referer: A + "/report/click_report" } };
  const from = Math.floor(new Date("2026-11-01T00:00+07:00") / 1000), to = Math.floor(Date.now() / 1000), S = {};
  const day = t => new Date((t + 7 * 3600) * 1000).toISOString().slice(0, 10), row = (k, t) => { const d = (S[day(t)] = S[day(t)] || {}); return (d[k] = d[k] || { clicks: 0, fb: 0, orders: 0, sales: 0, comm: 0 }); }, code = s => (s || "").split("-")[0] || "-";
  try {
    for (let p = 1; p < 100; p++) {
      const d = await gx(`${A}/api/v1/click_report/list?page_size=100&page_num=${p}&click_time_s=${from}&click_time_e=${to}`, ref);
      if (!d.data) return; // not logged in to Shopee affiliate in this Chrome
      const l = d.data.list || [];
      l.forEach(x => { const r = row(code(x.sub_id), x.click_time); r.clicks++; if ((x.direct_source || x.last_external_source) === "Facebook") r.fb++; });
      if (l.length < 100) break;
    }
    for (let p = 1; p < 100; p++) {
      const l = (await gx(`${A}/api/v3/report/list?page_size=50&page_num=${p}&purchase_time_s=${from}&purchase_time_e=${to}&version=1`, ref)).data.list || [];
      l.filter(x => x.checkout_status !== "Invalid").forEach(x => {
        const r = row(code(x.utm_content), x.purchase_time); r.orders++; r.comm += x.estimated_total_commission / 1e5;
        x.orders.forEach(o => (o.items || []).forEach(i => { r.sales += i.actual_amount / 1e5; }));
      });
      if (l.length < 50) break;
    }
  } catch (e) { return; }
  await gx(W + "stats", { method: "POST", headers: { "x-key": key, "content-type": "application/json" }, data: JSON.stringify({ days: S, at: Date.now() }) }).catch(() => {});
})();

if (location.host === "www.tiktok.com") (async function () {
  const W = "https://fb-poster.r-ronnakit9.workers.dev/";
  const m = (location.search + location.hash).match(/cljob=([a-z0-9]+)/);
  const job = (m && m[1]) || sessionStorage.getItem("cljob");
  if (!job) return;
  sessionStorage.setItem("cljob", job); // TikTok may rewrite the URL while loading

  const S = ms => new Promise(r => setTimeout(r, ms));
  const req = (path, type, body) => new Promise((res, rej) => GM_xmlhttpRequest({
    method: body ? "POST" : "GET", url: W + path, responseType: type, data: body,
    headers: body ? { "content-type": "application/json" } : {},
    onload: r => (r.status < 300 ? res(r.response) : rej(new Error("HTTP " + r.status))),
    onerror: () => rej(new Error("ต่อเน็ตไม่ได้")) }));
  const until = async (fn, ms, what) => { for (let t = 0; t < ms; t += 500) { const v = fn(); if (v) return v; await S(500); } throw new Error("รอนานเกินไป: " + what); };
  const banner = msg => { let b = document.getElementById("cl-banner"); if (!b) { b = document.createElement("div"); b.id = "cl-banner"; b.style.cssText = "position:fixed;top:0;left:0;right:0;z-index:2147483647;background:#d9482b;color:#fff;font:600 16px sans-serif;padding:10px;text-align:center"; document.body.appendChild(b); } b.textContent = "คลังคลิป → TikTok: " + msg; };
  const finish = (ok, error) => { sessionStorage.removeItem("cljob"); return req("ttdone?job=" + job, "json", JSON.stringify({ ok, error: error || "" })).catch(() => {}); };
  const z = n => String(n).padStart(2, "0");
  const open = async (el, sel, what) => { for (let k = 0; k < 4; k++) { if (document.querySelector(sel)) return; el.click(); await S(700); } if (!document.querySelector(sel)) throw new Error("เปิด" + what + "ไม่ขึ้น"); }; // a picker click toggles: retry until it shows
  const item = (kind, n) => [...document.querySelectorAll(".TimePicker__item")].find(x => new RegExp("^" + kind + " 0?" + n + "$").test(x.getAttribute("aria-label") || ""));

  try {
    banner("กำลังโหลดคลิป… อย่าเพิ่งปิดแท็บนี้");
    const meta = await req("ttjob?job=" + job, "json");
    if (!meta || meta.status !== "waiting") { sessionStorage.removeItem("cljob"); banner("งานนี้ทำไปแล้ว ปิดแท็บนี้ได้"); return; }
    // right account? the TT page name in the library holds "@username" (user 2026-12-06: stop instead of posting to the wrong account)
    const want = ((meta.acct || "").match(/@([\w.]+)/) || [])[1];
    if (want) {
      const info = await fetch("/passport/web/account/info/?aid=1988", { credentials: "include" }).then(r => r.json()).catch(() => null);
      const have = info && info.data && info.data.username;
      if (!have) throw new Error("เช็กบัญชี TikTok ไม่ได้ (ล็อกอินอยู่ไหม?)");
      if (have.toLowerCase() !== want.toLowerCase()) throw new Error("บัญชีที่ล็อกอินคือ @" + have + " แต่เลือกเพจ @" + want + " · สลับบัญชีใน TikTok แล้วกดส่งใหม่");
    }
    const parts = [];
    for (let i = 0; i < meta.parts; i++) { banner("กำลังโหลดคลิป " + Math.round(i / meta.parts * 100) + "%"); parts.push(await req("ttpart?job=" + job + "&part=" + i, "arraybuffer")); }

    const inp = await until(() => document.querySelector('input[type=file][accept^="video"], input[type=file][accept*=".mp4"]'), 30000, "ช่องอัปคลิป");
    const dt = new DataTransfer();
    dt.items.add(new File(parts, meta.name, { type: "video/mp4" }));
    inp.files = dt.files;
    inp.dispatchEvent(new Event("change", { bubbles: true }));
    banner("กำลังอัปคลิปขึ้น TikTok…");
    await until(() => /Uploaded/.test(document.body.innerText) && document.querySelector(".public-DraftEditor-content"), 900000, "อัปคลิป");
    await S(1000);

    // caption (v1.4, tested 2026-12-07): text first, then one tag at a time. TikTok doubles a freshly typed tag
    // (often the first one): remove the copy with single-char deletes. Never selectAll+delete: it crashes TikTok's editor.
    const ed = document.querySelector(".public-DraftEditor-content");
    const flat = t => t.replace(/\s+/g, " ").trim();
    const txt = () => (document.querySelector(".public-DraftEditor-content") || { innerText: "" }).innerText;
    const words = (meta.caption || " ").split(/\s(?=#)/);
    ed.focus(); document.execCommand("selectAll"); await S(200);
    document.execCommand("insertText", false, words[0] + " "); await S(400);
    for (const tag of words.slice(1)) {
      const before = flat(txt());
      document.execCommand("insertText", false, tag + " "); await S(700);
      if (flat(txt()) === flat(before + " " + tag + " " + tag)) { for (let i = 0; i <= tag.length; i++) { document.execCommand("delete"); await S(40); } await S(300); }
    }
    // v1.7 (2026-12-12): the editor can look clean while its Draft.js state holds extra copies of the tags, and the state is what gets posted
    const want2 = words.join(" ") + " ";
    const draft = () => {
      const el = document.querySelector(".public-DraftEditor-content"); let f = el && el[Object.keys(el).find(k => k.startsWith("__reactFiber"))];
      while (f) { const p = f.memoizedProps; if (p && p.editorState && p.onChange) return p; f = f.return; }
      throw new Error("อ่านแคปชั่นใน TikTok ไม่ได้");
    };
    const state = () => draft().editorState.getCurrentContent().getPlainText();
    if (state().startsWith(want2) && state() !== want2) {
      const p = draft(), es = p.editorState, c = es.getCurrentContent(), bl = c.getFirstBlock(), key = bl.getKey(), n = want2.length;
      const sel = es.getSelection().merge({ anchorKey: key, focusKey: key, anchorOffset: n, focusOffset: n, isBackward: false });
      const nb = bl.merge({ text: bl.getText().slice(0, n), characterList: bl.getCharacterList().slice(0, n) });
      p.onChange(es.constructor.push(es, c.merge({ blockMap: c.getBlockMap().clear().set(key, nb), selectionBefore: sel, selectionAfter: sel }), "remove-range"));
      await S(1500);
    }
    if (flat(state()) !== flat(want2)) throw new Error("แคปชั่นไม่ตรง ยังไม่ได้โพสต์");
    document.body.click(); await S(500);

    const later = meta.at && meta.at > Date.now() + 16 * 60000; // TikTok needs 15+ min ahead; otherwise post now
    if (later) {
      banner("กำลังตั้งเวลา…");
      const at = new Date(meta.at);
      // wait for each part: the "When to post" block loads after the editor (v1.3: EP01 failed with "reading 'click'" of null)
      (await until(() => document.querySelector("input[value=schedule]"), 30000, "ปุ่ม Schedule")).click(); await S(800);
      const [dp, tp] = await until(() => { const c = document.querySelectorAll(".schedule-picker [role=combobox]"); return c.length >= 2 && c; }, 15000, "ช่องวันเวลา");
      await open(dp, ".DatePicker__day", "ปฏิทิน"); await S(300);
      const re = new RegExp(at.toLocaleString("en-US", { month: "long" }) + " " + at.getDate() + "(st|nd|rd|th), " + at.getFullYear());
      let day;
      for (let k = 0; k < 3; k++) {
        day = [...document.querySelectorAll(".DatePicker__day")].find(b => re.test(b.getAttribute("aria-label") || ""));
        if (day) break;
        const nx = document.querySelector('.DatePicker__nav[aria-label="Next month"]'); if (!nx) break; nx.click(); await S(500);
      }
      if (!day || day.disabled) throw new Error("TikTok ตั้งเวลาวันนี้ไม่ได้ (ล่วงหน้าได้ไม่เกิน 10 วัน)");
      day.click(); await S(500);
      await open(tp, ".TimePicker__item", "ช่องเวลา"); await S(300);
      const h = item("Hours", at.getHours()), mi = item("Minutes", z(Math.floor(at.getMinutes() / 5) * 5)); // TikTok has 5-minute steps
      if (!h || !mi) throw new Error("เลือกเวลาใน TikTok ไม่ได้");
      h.click(); await S(300); mi.click(); await S(400);
      document.body.click(); await S(500);
    }

    const go = [...document.querySelectorAll("button")].find(b => b.textContent.trim() === (later ? "Schedule" : "Post"));
    if (!go) throw new Error("หาปุ่ม " + (later ? "Schedule" : "Post") + " ไม่เจอ");
    go.click(); await S(1500);
    const now = [...document.querySelectorAll("button")].find(b => b.textContent.trim() === "Post now"); // "still checking" dialog: keeps the schedule
    if (now) now.click();
    await until(() => /\/tiktokstudio\/content/.test(location.pathname), 180000, "TikTok ยืนยันโพสต์");
    await finish(true);
    banner("✅ " + (later ? "ตั้งเวลาโพสต์แล้ว" : "โพสต์แล้ว") + " ปิดแท็บนี้ได้");
    await S(2000);
    window.close();
  } catch (e) {
    banner("❌ " + e.message);
    await finish(false, e.message);
  }
})();
