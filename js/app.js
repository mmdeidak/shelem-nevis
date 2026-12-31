import * as L from "./logic.js";
import * as S from "./state.js";
const { fa } = L;
const $ = (q) => document.querySelector(q);
const esc = (v) =>
  String(v ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
let { store, temporary } = S.openStorage(() => window.localStorage);
let st = S.load(store);
const ui = {
  tab: "game",
  sub: null,
  modal: null,
  edit: null,
  seen: "",
  modalWasOpen: false,
  returnFocus: null,
};
const root = $("#app");

/* building blocks */
const btn = (t, a, c = "", extra = "") =>
  `<button class="b ${c}" data-a="${a}" ${extra}>${t}</button>`;
const textAction = (t, a, extra = "") =>
  `<button class="text-action" data-a="${a}" ${extra}>${t}</button>`;
const row = (...x) => `<div class="r">${x.join("")}</div>`;
const card = (...x) => `<div class="k">${x.join("")}</div>`;
const mu = (t) => `<p class="mu">${t}</p>`;
const h = (t) => `<strong style="font-size:17px">${t}</strong>`;
const safe = (n) => ({ t1: esc(n.t1), t2: esc(n.t2) });
const names = () => safe(S.namesOf(st));
const chevron =
  '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>';
const pick = (field, value, opts) =>
  row(
    ...opts.map(([v, t]) =>
      btn(
        t,
        "pick",
        value === v ? "on" : "",
        `data-f="${field}" data-v="${v}" aria-pressed="${value === v}"`,
      ),
    ),
  );
const teams = (field, value, n = names()) =>
  pick(field, value, [
    ["t1", n.t1],
    ["t2", n.t2],
  ]);
const input = (field, value, label, c = "") =>
  `<input class="b in ${c}" data-d="${field}" inputmode="numeric" autocomplete="off" aria-label="${label}" value="${value === "" ? "" : esc(fa(value))}">`;

function draft() {
  if (ui.edit) return ui.edit.d;
  const g = st.game,
    r = S.rulesOf(st);
  const d = (g.draft ??= {
    hakem: g.active?.hakem ?? "t1",
    bid: g.active?.bid ?? L.minBid(r),
    team: g.active?.hakem ?? "t1",
    score: "0",
    type: "normal",
    win: false,
  });
  if (d.score === "" || d.score == null) d.score = "0";
  // Older hands saved with the removed shelem button open as a normal score.
  if (d.type === "shelem") {
    d.type = "normal";
    d.score = String(L.shelemOf(r));
  }
  return d;
}
const hand = (d) =>
  d.type === "sar"
    ? {
        ...d,
        bid: L.parseNum(d.bid),
        shelemTeam: d.hakem,
        sarTeam: L.otherTeam(d.hakem),
      }
    : { ...d, bid: L.parseNum(d.bid) };
const LABELS = {
  ok: "تعهد انجام شد",
  fail: "تعهد انجام نشد",
  yasa: "یاسا",
  shelem: "شلم",
  sarOk: "سرشلم موفق",
  sarFail: "سرشلم ناموفق",
};

function preview(d) {
  const r = S.rulesOf(st),
    x = hand(d),
    err = L.handError(x, r),
    n = names();
  if (err)
    return d.score === "" && d.type === "normal"
      ? mu("امتیاز را وارد کنید تا نتیجه نمایش داده شود.")
      : `<p class="mu x" role="alert">${err}</p>`;
  const res = L.computeHand(x, r),
    sign = (v) => (v > 0 ? "+" : "") + fa(v);
  const side = (k) =>
    `<div><span>${n[k]}</span><bdi>${sign(res[k])}</bdi></div>`;
  return `<div class="pv">${side("t1")}<span style="color:var(--${["ok", "shelem", "sarOk"].includes(res.status) ? "ok" : "bad"})">${LABELS[res.status]}</span>${side("t2")}</div>`;
}
function bidFields(d) {
  const r = S.rulesOf(st),
    min = L.minBid(r),
    S_ = L.shelemOf(r),
    n = L.parseNum(d.bid);
  return (
    row(h("تعهد"), mu(`${fa(min)} تا ${fa(L.maxOf(r))} یا شلم ${fa(S_)}`)) +
    row(
      btn("+", "step", "", 'data-v="1" aria-label="افزایش تعهد"'),
      input("bid", d.bid, "تعهد", '" style="flex:2'),
      btn("−", "step", "", 'data-v="-1" aria-label="کاهش تعهد"'),
    )
  );
}
function scoreStepper(d, label) {
  const r = S.rulesOf(st),
    current = L.parseNum(d.score),
    value = Number.isFinite(current) ? current : 0;
  return row(
    btn(
      "+",
      "scoreStep",
      "",
      `data-v="1" aria-label="افزایش امتیاز" ${value >= (d.type === "sar" ? L.maxOf(r) : L.shelemOf(r)) ? "disabled" : ""}`,
    ),
    input("score", d.score, label, "score-field"),
    btn(
      "−",
      "scoreStep",
      "",
      `data-v="-1" aria-label="کاهش امتیاز" ${value <= 0 ? "disabled" : ""}`,
    ),
  );
}
function resultFields(d) {
  const r = S.rulesOf(st),
    S_ = L.shelemOf(r);
  const canSar = r.sar && (L.parseNum(d.bid) === S_ || d.type === "sar"),
    n = names();
  const seg = canSar
    ? pick("type", d.type, [
        ["normal", "عادی"],
        ["sar", "سرشلم"],
      ])
    : "";
  let body;
  if (d.type === "sar")
    body =
      mu(
        `تیم اعلام‌کنندهٔ شلم: ${n[d.hakem]}<br>تیم سرشلم‌کننده: ${n[L.otherTeam(d.hakem)]}`,
      ) +
      pick("win", String(d.win), [
        ["true", "موفق"],
        ["false", "ناموفق"],
      ]) +
      (d.win
        ? ""
        : mu("امتیاز تیم مقابل") + scoreStepper(d, "امتیاز تیم مقابل"));
  else
    body =
      mu("امتیاز کدام تیم را وارد می‌کنید؟") +
      teams("team", d.team) +
      scoreStepper(d, "امتیاز");
  return (
    seg + body + `<div id="preview" aria-live="polite">${preview(d)}</div>`
  );
}
function board(n, rounds, rules) {
  const t = L.totals(rounds),
    goal = L.targetOf(rules),
    pct = (v) => Math.max(0, Math.min(100, (v / goal) * 100));
  const col = (k) =>
    `<div>${n[k]}<div class="n">${fa(t[k])}</div><div class="bar"><i style="width:${pct(t[k])}%"></i></div></div>`;
  return `<div class="sc">${col("t1")}<div class="mu" style="align-self:center">تا<br>${fa(goal)}</div>${col("t2")}</div>`;
}
function table(rounds, n, editable, active, rules) {
  const cells = (x, a, b) =>
    `<span>${a}</span><span class="bid"><b>${fa(x.bid)}</b><span class="bid-arrow" aria-hidden="true">${x.hakem === "t1" ? "▸" : "◂"}</span></span><span>${b}</span>`;
  const inner = (x) => cells(x, fa(x.t1), fa(x.t2));
  const lines = rounds.map((x, i) =>
    editable
      ? `<button class="row" data-a="edit" data-v="${i}" aria-label="اصلاح دست ${fa(i + 1)}">${inner(x)}</button>`
      : `<div class="row">${inner(x)}</div>`,
  );
  if (active) lines.push(`<div class="row">${cells(active, "−", "−")}</div>`);
  return card(
    row(
      h("دست‌ها"),
      '<span style="flex:1"></span>',
      editable
        ? `<button class="x" style="min-height:44px" data-a="askUndo" ${rounds.length ? "" : "disabled"}>حذف دست آخر</button>`
        : "",
    ),
    ...lines,
    rounds.length
      ? editable
        ? mu("برای اصلاح دست‌های ثبت‌شده، روی همان دست بزنید.")
        : ""
      : mu("هنوز دستی ثبت نشده است."),
  );
}

/* screens */
function gameView() {
  const g = st.game,
    r = S.rulesOf(st),
    n = names();
  let top;
  if (g.end) {
    const w = L.leader(L.totals(g.rounds));
    top =
      `<div class="k on center">${h(w === "tie" ? "بازی مساوی شد" : `${n[w]} برنده شد`)}${mu("نتیجه بازی در تاریخچه ذخیره شده است.")}</div>` +
      btn("شروع بازی جدید", "next", "g");
  } else if (!g.active)
    top = card(
      h("انتخاب حاکم"),
      teams("hakem", draft().hakem),
      bidFields(draft()),
      btn("شروع دست", "start", "g"),
    );
  else {
    const d = draft();
    top = card(
      row(
        h("ثبت امتیاز"),
        `<span class="mu">حاکم: ${n[g.active.hakem]}، تعهد ${fa(g.active.bid)}</span>`,
      ),
      resultFields(d),
      btn("ثبت دست", "submit", "g"),
      btn("تغییر حاکم یا تعهد", "cancelHand"),
    );
  }
  return (
    board(n, g.rounds, r) +
    top +
    table(g.rounds, n, true, g.active, r) +
    (!g.end && g.rounds.length
      ? `<div class="end-action">${textAction("پایان بازی", "askEnd")}</div>`
      : "")
  );
}
const date = (t) =>
  new Intl.DateTimeFormat("fa-IR", {
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(t);
const historyDay = (t) => {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("fa-IR", {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
    })
      .formatToParts(t)
      .map((x) => [x.type, x.value]),
  );
  return `${p.weekday}، ${p.day} ${p.month} ${p.year}`;
};
const localDayKey = (t) => {
  const d = new Date(t);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
};
const RULE_NAMES = {
  joker: "جوکر",
  khas: "امتیاز منفی حاکم",
  defActual: "امتیازشماری حریف",
  yasa: "یاسا",
  byBid: "امتیازدهی بر اساس تعهد",
  sar: "سرشلم",
};
function historyView() {
  const x = st.history.find((i) => i.id === ui.sub);
  if (x) {
    const n = { t1: esc(x.t1), t2: esc(x.t2) },
      w = S.result(x).winner,
      on = Object.keys(RULE_NAMES)
        .filter((k) => x.rules[k])
        .map((k) => RULE_NAMES[k]);
    return (
      board(n, x.rounds, x.rules) +
      card(
        h(w === "tie" ? "مساوی" : `برنده: ${n[w]}`),
        mu(
          `شروع: ${date(x.start)}<br>پایان: ${date(x.end)}${x.manual ? "، دستی" : ""}<br>قوانین فعال: ${on.join("، ") || "هیچ‌کدام"}`,
        ),
      ) +
      table(x.rounds, n, false, null, x.rules) +
      textAction("حذف بازی", "askRemove", `data-v="${esc(x.id)}"`)
    );
  }
  if (!st.history.length)
    return (
      h("تاریخچه") +
      `<div class="empty">${h("هنوز بازی‌ای در تاریخچه ندارید")}${mu("بازی‌ها پس از پایان، خودکار اینجا ذخیره می‌شوند.")}</div>`
    );
  const sorted = [...st.history].sort((a, b) => b.end - a.end);
  const groups = [];
  for (const item of sorted) {
    const key = localDayKey(item.end);
    let group = groups.find((g) => g.key === key);
    if (!group)
      groups.push((group = { key, date: historyDay(item.end), items: [] }));
    group.items.push(item);
  }
  return (
    h("تاریخچه") +
    groups
      .map(
        (group) =>
          `<section class="history-group"><h3 class="history-day">${group.date}</h3>${group.items
            .map((i) => {
              const t = S.result(i),
                side = (k) =>
                  `<span class="history-score ${t.winner === k ? "winner" : ""}"><b>${esc(i[k])}:</b><strong>${fa(t[k])}</strong></span>`;
              const time = new Intl.DateTimeFormat("fa-IR", {
                hour: "2-digit",
                minute: "2-digit",
              }).format(i.end);
              return `<button class="k history-item" data-a="open" data-v="${esc(i.id)}" aria-label="بازی ${esc(i.t1)} با ${esc(i.t2)}، ساعت ${time}"><span class="history-scores">${side("t1")}${side("t2")}</span><small class="history-time">ساعت ${time}</small></button>`;
            })
            .join("")}</section>`,
      )
      .join("")
  );
}
const field = (label, key, numeric) =>
  `<label class="r sp">${label}<input class="f" data-s="${key}" ${numeric ? 'inputmode="numeric"' : 'maxlength="30"'} value="${esc(numeric ? fa(st.settings[key]) : st.settings[key])}"></label>`;
const locked = (key) => key === "khas" && st.settings.byBid;
const toggle = (key, title, desc, extra = "") =>
  card(
    `<div class="r sp">${h(title)}<button role="switch" aria-checked="${st.settings[key]}" aria-label="${title}" class="sw ${st.settings[key] ? "y" : ""}" data-a="toggle" data-v="${key}" ${locked(key) ? "disabled" : ""}></button></div>`,
    mu(locked(key) ? "با روشن بودن «امتیازدهی بر اساس تعهد»، این گزینه اثری ندارد." : desc),
    st.settings[key] ? extra : "",
  );
const link = (t, a) =>
  `<button class="k r sp" data-a="${a}"><span>${t}</span><span class="mu">${chevron}</span></button>`;
function settingsView() {
  const note = mu("تغییر نام تیم‌ها، امتیاز هدف و حداقل تعهد از بازی بعد اعمال می‌شود.");
  if (ui.sub === "rules")
    return (
      h("قوانین پیشرفته") +
      mu("تغییر قوانین از بازی بعد اعمال می‌شود.") +
      toggle(
        "joker",
        "جوکر",
        "با فعال‌کردن جوکر، مجموع امتیازهای هر دست ۲۰۰ و امتیاز شلم ۴۰۰ می‌شود.",
      ) +
      toggle(
        "khas",
        "امتیاز منفی حاکم",
        "اگر حاکم به تعهد نرسد، به اندازهٔ تعهد امتیاز منفی می‌گیرد.",
      ) +
      toggle(
        "yasa",
        "قانون یاسا",
        "اگر امتیاز حاکم از حد تعیین‌شده کمتر باشد، دست یاسا محسوب می‌شود و جریمهٔ او دو برابر تعهد خواهد بود.",
        mu("حد یاسا: کمتر از ۸۵ بدون جوکر و کمتر از ۱۰۰ با جوکر."),
      ) +
      toggle(
        "byBid",
        "امتیازدهی بر اساس تعهد",
        "در صورت موفقیت، حاکم به اندازهٔ تعهد امتیاز می‌گیرد؛ در صورت شکست، همین مقدار از امتیازش کم می‌شود. امتیاز شلم جداگانه محاسبه می‌شود.",
      ) +
      toggle(
        "defActual",
        "امتیازشماری حریف",
        "خاموش: کل امتیاز دست / روشن: فقط امتیاز کارت‌های خودش",
      ) +
      toggle(
        "sar",
        "سرشلم",
        "پس از شلم، تیم مقابل می‌تواند سرشلم بخواند و حاکم شود. برای موفقیت باید همهٔ دست‌ها را ببرد. کارت‌های زمین را می‌بیند، اما اجازهٔ بازی با آن‌ها را ندارد.",
        mu("امتیاز سرشلم: ۳۳۰ بدون جوکر و ۴۰۰ با جوکر."),
      )
    );
  return (
    h("تنظیمات") +
    note +
    card(
      field("نام تیم اول", "t1"),
      field("نام تیم دوم", "t2"),
      field("امتیاز هدف", "target", 1) +
      field("حداقل تعهد", "minBid", 1),
    ) +
    link("قوانین پیشرفته", "rules") +
    card(
      "ظاهر",
      pick("theme", st.theme, [
        ["system", "سیستم"],
        ["dark", "تاریک"],
        ["light", "روشن"],
      ]),
    ) +
    link("اشتراک‌گذاری", "qr") +
    row(btn("پشتیبان‌گیری", "export"), btn("بازیابی", "import")) +
    '<input type="file" id="file" accept=".json,application/json" hidden>' +
    '<button class="x" style="min-height:44px" data-a="askWipe">پاک کردن همهٔ اطلاعات</button>' +
    ""
  );
}

/* overlays */
const sheet = (body, dialog) =>
  `<div class="sh ${dialog ? "dl" : ""}" data-a="backdrop"><div class="k" role="dialog" aria-modal="true" aria-label="پنجره گفتگو" tabindex="-1">${body}</div></div>`;
const confirmBox =
  (title, text, action, c = "x") =>
  () =>
    sheet(
      h(title) +
        mu(text) +
        row(btn("انصراف", "close"), btn("تأیید", action, c)),
      true,
    );
const editSheet = () => {
  const d = ui.edit.d,
    old = st.game.rounds[ui.edit.i];
  return sheet(
    h(`اصلاح دست ${fa(ui.edit.i + 1)}`) +
      (old.legacy
        ? mu(
            "اطلاعات اولیهٔ این دست در دسترس نیست؛ بنابراین امتیازها تغییر نمی‌کنند.",
          )
        : "") +
      mu(d.type === "sar" ? "تیم اعلام‌کنندهٔ شلم" : "حاکم") +
      teams("hakem", d.hakem) +
      bidFields(d) +
      resultFields(d) +
      row(btn("انصراف", "close"), btn("ذخیره", "saveEdit", "g")),
  );
};
const qrSheet = () => {
  const q = window.qrcode(0, "M");
  q.addData(location.origin + location.pathname);
  q.make();
  return sheet(
    h("اشتراک‌گذاری") +
      `<div style="background:#fff;border-radius:16px;padding:12px;width:240px;align-self:center">${q.createSvgTag({ cellSize: 4, margin: 2, scalable: true })}</div>` +
      mu("این کد را با دوربین گوشی اسکن کنید تا برنامه باز شود.") +
      btn("بستن", "close"),
  );
};

function toast(msg) {
  $(".toast")?.remove();
  document.body.insertAdjacentHTML(
    "beforeend",
    `<div class="toast" role="status">${esc(String(msg).replace(/^[✓✗]\s*/, ""))}</div>`,
  );
  setTimeout(() => $(".toast")?.remove(), 2600);
}
function applyTheme() {
  const dark =
    st.theme === "system"
      ? !window.matchMedia?.("(prefers-color-scheme: light)").matches
      : st.theme === "dark";
  document.documentElement.dataset.theme = st.theme;
  $("meta[name=theme-color]")?.setAttribute(
    "content",
    dark ? "#000000" : "#EFEFF2",
  );
}
const ICONS = {
  game: [
    "بازی",
    '<rect x="4.9" y="1.9" width="14.2" height="20.2" rx="2.6"/><rect x="7.1" y="4.5" width="9.8" height="4.1" rx=".8" fill="currentColor" stroke="none"/><path d="M8.2 6.6h3.8m2.1 0h1.3" stroke="var(--bg)" stroke-width=".9"/><rect x="7.1" y="10.9" width="2.25" height="2.25" rx=".55" fill="currentColor" stroke="none"/><rect x="10.9" y="10.9" width="2.25" height="2.25" rx=".55" fill="currentColor" stroke="none"/><rect x="14.6" y="10.9" width="2.25" height="2.25" rx=".55" fill="currentColor" stroke="none"/><rect x="7.1" y="14.6" width="2.25" height="2.25" rx=".55" fill="currentColor" stroke="none"/><rect x="10.9" y="14.6" width="2.25" height="2.25" rx=".55" fill="currentColor" stroke="none"/><rect x="14.6" y="18.4" width="2.25" height="2.25" rx=".55" fill="currentColor" stroke="none"/>',
  ],
  history: [
    "تاریخچه",
    '<path d="M4 12a8 8 0 1 0 2.5-5.8M4 4v3h3M12 8v4l3 2"/>',
  ],
  settings: [
    "تنظیمات",
    '<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.09a2 2 0 0 1 1 1.73v.5a2 2 0 0 1-1 1.73l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.38a2 2 0 0 0-.73-2.73l-.15-.09a2 2 0 0 1-1-1.73v-.5a2 2 0 0 1 1-1.73l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/>',
  ],
};
const nav = () =>
  `<nav class="nav">${Object.entries(ICONS)
    .map(
      ([k, [l, svg]]) =>
        `<button data-a="tab" data-v="${k}" aria-label="${l}" class="${ui.tab === k ? "sel" : ""}"><svg width="27" height="27" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${svg}</svg></button>`,
    )
    .join("")}</nav>`;
const SHARE =
  '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="vertical-align:-3px" role="img" aria-label="اشتراک‌گذاری"><path d="M12 15V3M8 7l4-4 4 4M7 10H5v11h14V10h-2"/></svg>';
function installView() {
  const ua = navigator.userAgent,
    notSafari =
      /CriOS|FxiOS|EdgiOS|OPiOS|GSA|Instagram|Telegram/.test(ua) ||
      !/Safari/.test(ua);
  return `<main class="gate"><div class="gate-in"><img src="icons/icon-192.png" alt="" width="84" height="84"><h1>شلم‌نویس</h1>
<p>برای استفاده از برنامه، آن را به صفحه اصلی اضافه کنید.</p><ol class="steps">
<li><span>در <b>Safari</b>، دکمه اشتراک‌گذاری ${SHARE} را در پایین یا بالای صفحه بزنید.</span></li>
<li><span>گزینه <b>Add to Home Screen</b> (افزودن به صفحه اصلی) را انتخاب کنید.</span></li>
<li><span>گزینه <b>Add</b> (افزودن) را انتخاب کنید و برنامه را از صفحه اصلی باز کنید.</span></li></ol>
${notSafari ? '<p class="note">اگر از مرورگری غیر از Safari استفاده می‌کنید، نشانی برنامه را در Safari باز کنید.</p>' : ""}</div></main>`;
}
function render() {
  const focusBeforeRender = document.activeElement;
  applyTheme();
  const ios =
    /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
  if (
    ios &&
    !navigator.standalone &&
    !window.matchMedia?.("(display-mode: standalone)").matches
  ) {
    root.innerHTML = installView();
    return;
  }
  const key = ui.tab + ui.sub,
    moved = key !== ui.seen,
    top = $(".sh>.k")?.scrollTop;
  ui.seen = key;
  const view = { game: gameView, history: historyView, settings: settingsView }[
    ui.tab
  ]();
  root.innerHTML = `<main class="m ${moved ? "anim" : ""}" style="display:flex;flex-direction:column">${temporary ? '<p class="warn" role="alert">ذخیره‌سازی در دسترس نیست؛ اطلاعات تا زمان باز بودن برنامه نگه داشته می‌شوند و با بستن آن از بین می‌روند.</p>' : ""}${view}</main>${nav()}${ui.modal ? ui.modal() : ""}`;
  const modalNowOpen = !!ui.modal;
  if (modalNowOpen && !ui.modalWasOpen) {
    const active = focusBeforeRender;
    ui.returnFocus =
      active instanceof HTMLElement
        ? {
            action: active.dataset?.a ?? null,
            value: active.dataset?.v ?? null,
            element: active,
          }
        : null;
    const dialog = root.querySelector('[role="dialog"]');
    const first = dialog?.querySelector(
      'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
    );
    (first || dialog)?.focus?.();
  } else if (!modalNowOpen && ui.modalWasOpen) {
    const target = ui.returnFocus?.element?.isConnected
      ? ui.returnFocus.element
      : [...root.querySelectorAll("[data-a]")].find(
          (el) =>
            el.dataset.a === ui.returnFocus?.action &&
            el.dataset.v === ui.returnFocus?.value,
        );
    target?.focus?.();
    ui.returnFocus = null;
  }
  ui.modalWasOpen = modalNowOpen;
  if (top) $(".sh>.k").scrollTop = top;
  if (moved) window.scrollTo?.(0, 0);
}
function persist() {
  const ok = S.save(store, st);
  if (!ok && !temporary) {
    temporary = true;
    toast(
      "ذخیره‌سازی انجام نشد؛ اطلاعات فقط تا زمان باز بودن برنامه نگه داشته می‌شوند.",
    );
    render();
  }
}
const commit = () => {
  persist();
  render();
};
const close = () => {
  ui.modal = ui.edit = null;
};

async function exportData() {
  const now = new Date(),
    day = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  const name = `شلم‌نویس-بکاپ-${day}.json`,
    text = JSON.stringify({ app: "shelem-nevis", state: st }, null, 1);
  const file = new File([text], name, { type: "application/json" });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return;
    } catch (e) {
      if (e.name === "AbortError") return;
    }
  }
  const a = Object.assign(document.createElement("a"), {
    href: URL.createObjectURL(file),
    download: name,
  });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
async function importData(file) {
  try {
    const next = S.normalize(JSON.parse(await file.text()).state);
    ui.pending = next;
    ui.modal = confirmBox(
      "بازیابی پشتیبان",
      `این فایل شامل ${fa(next.history.length)} بازی در تاریخچه است. با تأیید، تنظیمات، بازی جاری و تاریخچه با اطلاعات این فایل جایگزین می‌شوند.`,
      "restore",
      "g",
    );
    render();
  } catch {
    toast("این فایل، پشتیبان معتبری نیست.");
  }
}

const actions = {
  tab: (v) => {
    ui.tab = v;
    ui.sub = null;
    close();
    window.history.replaceState({ shelemRoot: true }, "", window.location.href);
  },
  open: (v) => {
    window.history.pushState({ shelemSub: v }, "", window.location.href);
    ui.sub = v;
  },
  rules: () => {
    window.history.pushState({ shelemSub: "rules" }, "", window.location.href);
    ui.sub = "rules";
  },
  close,
  backdrop: () => {
    if (!ui.edit) close();
  },
  pick: (v, el) => {
    const f = el.dataset.f;
    if (f === "theme") {
      st.theme = v;
      return;
    }
    const d = draft();
    d[f] = f === "win" ? v === "true" : v;
    if (f === "hakem" && !ui.edit) d.team = v;
    if (f === "type" && ui.edit && v !== "sar")
      d.bid = L.parseNum(d.bid) || L.minBid(S.rulesOf(st));
  },
  step: (v) => {
    const d = draft(),
      r = S.rulesOf(st),
      min = L.minBid(r),
      max = L.maxOf(r),
      big = L.shelemOf(r),
      n = L.parseNum(d.bid) || min;
    d.bid =
      v === "1"
        ? n >= max
          ? big
          : Math.max(min, n + 5)
        : n === big
          ? max
          : Math.max(min, n - 5);
  },
  scoreStep: (v) => {
    const d = draft();
    d.score = String(L.stepScore(d.score, Number(v), S.rulesOf(st), d.type !== "sar"));
  },
  start: () => {
    const d = draft(),
      n = L.parseNum(d.bid),
      e = L.bidError(n, S.rulesOf(st));
    if (e) return toast(e);
    S.startHand(st, d.hakem, n);
  },
  cancelHand: () => {
    S.cancelActiveHand(st);
    close();
  },
  submit: () => {
    const x = hand(draft()),
      e = S.saveHand(st, x);
    if (e) return toast(e);
    toast(
      x.type === "sar"
        ? "نتیجه سرشلم ثبت شد"
        : `دست ${fa(st.game.rounds.length)} ثبت شد`,
    );
  },
  edit: (v) => {
    const i = Number(v),
      x = st.game.rounds[i];
    const hakem = x.shelemTeam ?? x.hakem;
    ui.edit = {
      i,
      d: x.legacy
        ? {
            hakem,
            bid: x.bid,
            team: hakem,
            score: "0",
            type: "normal",
            win: false,
          }
        : {
            hakem,
            bid: x.bid,
            team: x.team,
            score: x.score,
            type: x.type,
            win: x.win,
          },
    };
    ui.modal = editSheet;
  },
  saveEdit: () => {
    const e = S.saveHand(st, hand(ui.edit.d), ui.edit.i);
    if (e) return toast(e);
    close();
    toast("دست اصلاح شد؛ امتیازها دوباره محاسبه شدند.");
  },
  askUndo: () => {
    const x = st.game.rounds.at(-1),
      n = names(),
      effect = (v) =>
        v > 0
          ? `${fa(v)} امتیاز از مجموع کم می‌شود`
          : v < 0
            ? `${fa(Math.abs(v))} امتیاز به مجموع اضافه می‌شود`
            : "مجموع تغییر نمی‌کند";
    const detail = `پس از حذف این دست، امتیاز تیم‌ها این‌طور تغییر می‌کند:<br><b>${n.t1}:</b> ${effect(x.t1)}<br><b>${n.t2}:</b> ${effect(x.t2)}`;
    ui.modal = confirmBox("حذف دست", detail, "undo");
  },
  undo: () => {
    S.deleteLast(st);
    close();
  },
  askEnd: () => {
    ui.modal = st.game.active
      ? confirmBox(
          "پایان",
          "یک دست ناتمام دارید. با تأیید، این دست لغو می‌شود و فقط دست‌های ثبت‌شده در تاریخچه می‌مانند.",
          "endDiscard",
          "g",
        )
      : confirmBox("پایان", "نتیجه بازی ثبت و بازی پایان می‌یابد.", "end", "g");
  },
  endDiscard: () => {
    S.endGame(st, true);
    close();
  },
  end: () => {
    S.endGame(st);
    close();
  },
  next: () => S.nextGame(st),
  askRemove: (v) => {
    ui.pending = v;
    ui.modal = confirmBox("حذف", "این بازی از تاریخچه حذف می‌شود.", "remove");
  },
  remove: () => {
    S.removeHistory(st, ui.pending);
    ui.sub = null;
    close();
  },
  qr: () => {
    ui.modal = qrSheet;
  },
  toggle: (v) => {
    st.settings[v] = !st.settings[v];
    if (!st.game.rules) st.game.draft = null;
  },
  export: () => {
    exportData();
  },
  import: () => {
    $("#file").click();
  },
  askWipe: () => {
    ui.modal = confirmBox(
      "پاک کردن همهٔ اطلاعات",
      "تنظیمات، بازی جاری و تاریخچه حذف می‌شوند. این کار قابل بازگشت نیست.",
      "wipe",
    );
  },
  wipe: () => {
    st = S.newState();
    close();
  },
  restore: () => {
    st = ui.pending;
    close();
    toast("پشتیبان بازیابی شد.");
  },
};

window.history.replaceState({ shelemRoot: true }, "", window.location.href);
window.addEventListener("popstate", () => {
  if (ui.modal || ui.edit) close();
  if (ui.sub !== null) ui.sub = null;
  render();
});

document.addEventListener("keydown", (e) => {
  const dialog = root.querySelector('[role="dialog"]');
  if (!dialog) return;
  if (e.key === "Escape") {
    e.preventDefault();
    close();
    commit();
    return;
  }
  if (e.key !== "Tab") return;
  const items = [
    ...dialog.querySelectorAll(
      'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
    ),
  ].filter((el) => el.getClientRects().length);
  if (!items.length) {
    e.preventDefault();
    dialog.focus();
    return;
  }
  const first = items[0],
    last = items[items.length - 1];
  if (
    e.shiftKey &&
    (document.activeElement === first || document.activeElement === dialog)
  ) {
    e.preventDefault();
    last.focus();
  } else if (!e.shiftKey && document.activeElement === last) {
    e.preventDefault();
    first.focus();
  }
});

document.addEventListener("click", (e) => {
  const el = e.target.closest("[data-a]");
  if (!el) return;
  if (el.dataset.a === "backdrop" && e.target !== el) return;
  const stay = ["export", "import"].includes(el.dataset.a);
  actions[el.dataset.a](el.dataset.v, el);
  if (!stay) commit();
});
document.addEventListener("input", (e) => {
  const f = e.target.dataset.d;
  if (!f) return;
  const v = L.toEn(e.target.value).replace(/\D/g, "").slice(0, 3);
  e.target.value = v && fa(v);
  draft()[f] = v;
  persist();
  const p = $("#preview");
  if (p) p.innerHTML = preview(draft());
});
document.addEventListener("focusin", (e) => {
  if (e.target.dataset.d) e.target.select();
});
document.addEventListener("focusout", (e) => {
  const f = e.target.dataset.d;
  if (!f) return;
  const d = draft();
  if (f === "score" && !String(d.score ?? "").trim()) {
    d.score = "0";
    e.target.value = fa(0);
    persist();
  }
});
document.addEventListener("change", (e) => {
  if (e.target.id === "file")
    return void (e.target.files[0] && importData(e.target.files[0]));
  const k = e.target.dataset.s;
  if (!k) return;
  if (k === "t1" || k === "t2")
    st.settings[k] = e.target.value.trim() || L.DEFAULTS[k];
  else {
    const n = L.parseNum(e.target.value),
      isMin = k === "minBid",
      top = 165;
    if (isMin ? !(n >= 5 && n <= top && n % 5 === 0) : !(n > 0))
      toast(
        isMin
          ? `حداقل تعهد باید مضرب ۵ و حداکثر ${fa(top)} باشد.`
          : "امتیاز هدف باید عددی بزرگ‌تر از صفر باشد.",
      );
    else {
      st.settings[k] = n;
      if (!st.game.rules) st.game.draft = null;
    }
  }
  e.target.value =
    k[0] === "t" && k.length === 2 ? st.settings[k] : fa(st.settings[k]);
  persist();
});
window
  .matchMedia?.("(prefers-color-scheme: light)")
  .addEventListener?.("change", applyTheme);
commit();
if ("serviceWorker" in navigator)
  navigator.serviceWorker.register("./sw.js").catch(console.error);
