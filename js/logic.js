export const toEn = (s) =>
  String(s ?? "")
    .replace(/[۰-۹]/g, (d) => d.charCodeAt(0) - 1776)
    .replace(/[٠-٩]/g, (d) => d.charCodeAt(0) - 1632);
export const fa = (s) =>
  String(s)
    .replace(/[0-9]/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[d])
    .replace("-", "−");
export const parseNum = (s) => {
  const v = toEn(s).trim();
  return /^\d+$/.test(v) ? Number(v) : NaN;
};
export const DEFAULTS = Object.freeze({
  t1: "تیم ما",
  t2: "تیم حریف",
  target: 1165,
  joker: false,
  khas: false,
  defActual: false,
  minBid: 85,
  yasa: false,
  byBid: false,
  sar: false,
});
const RULE_KEYS = [
  "joker",
  "khas",
  "defActual",
  "minBid",
  "yasa",
  "byBid",
  "sar",
  "target",
];
export const snapshot = (s) =>
  Object.fromEntries(RULE_KEYS.map((k) => [k, s[k]]));
export const maxOf = (r) => (r.joker ? 200 : 165);
export const shelemOf = (r) => (r.joker ? 400 : 330);
export const minBid = (r) => r.minBid;
export const targetOf = (r) => r.target;

function near(n) {
  const low = Math.floor(n / 5) * 5;
  return `امتیاز باید مضرب ۵ باشد. یکی از این دو مقدار را وارد کنید: ${fa(low)} یا ${fa(low + 5)}.`;
}
export function bidError(n, r) {
  const min = minBid(r),
    max = maxOf(r),
    S = shelemOf(r);
  if (Number.isNaN(n)) return "عدد تعهد را وارد کنید.";
  if (n === S) return "";
  if (n < min || n > max)
    return `تعهد باید بین ${fa(min)} تا ${fa(max)} باشد؛ برای شلم، ${fa(S)} را وارد کنید.`;
  return n % 5 ? near(n) : "";
}
export function scoreError(n, r) {
  const max = maxOf(r),
    S = shelemOf(r);
  if (Number.isNaN(n)) return "عدد امتیاز را وارد کنید.";
  if (n === S) return "";
  if (n < 0 || n > max)
    return `امتیاز باید بین ۰ تا ${fa(max)} باشد.`;
  return n % 5 ? near(n) : "";
}
export const otherTeam = (t) => (t === "t1" ? "t2" : "t1");
export const stepScore = (current, direction, r, allowShelem = true) => {
  const n = parseNum(current),
    d = Math.sign(Number(direction) || 0);
  if (!d) return Number.isFinite(n) ? Math.max(0, Math.min(maxOf(r), n)) : 0;
  if (!Number.isFinite(n)) return d > 0 ? 5 : 0;
  // One step past the maximum is shelem, and one step back returns to the maximum.
  if (allowShelem && d > 0 && n >= maxOf(r)) return shelemOf(r);
  if (allowShelem && d < 0 && n === shelemOf(r)) return maxOf(r);
  const next =
    n % 5 === 0
      ? n + d * 5
      : d > 0
        ? Math.ceil(n / 5) * 5
        : Math.floor(n / 5) * 5;
  return Math.max(0, Math.min(maxOf(r), next));
};
/** hand: {hakem, bid, team, score, type:'normal'|'shelem'|'sar', shelemTeam, sarTeam, win} */
export function handError(h, r) {
  if (h.type !== "sar")
    return (
      bidError(Number(h.bid), r) ||
      (h.type === "shelem" ? "" : scoreError(parseNum(h.score), r))
    );
  if (!r.sar) return "برای استفاده از سرشلم، ابتدا آن را در تنظیمات فعال کنید.";
  if (Number(h.bid) !== shelemOf(r) || !["t1", "t2"].includes(h.shelemTeam))
    return `سرشلم فقط پس از ثبت شلم ${fa(shelemOf(r))} امکان‌پذیر است.`;
  if (h.sarTeam !== otherTeam(h.shelemTeam))
    return "فقط تیم مقابلِ اعلام‌کنندهٔ شلم می‌تواند سرشلم بخواند.";
  if (h.win) return "";
  const n = parseNum(h.score);
  return n > maxOf(r)
    ? `امتیاز تیم مقابل نباید بیشتر از ${fa(maxOf(r))} باشد.`
    : scoreError(n, r);
}
export function computeHand(h, r) {
  const S = shelemOf(r),
    M = maxOf(r);
  const me = h.type === "sar" ? h.sarTeam : h.hakem,
    op = otherTeam(me);
  const out = (mine, theirs, status) => ({ [me]: mine, [op]: theirs, status });
  if (h.type === "sar")
    return h.win ? out(S, 0, "sarOk") : out(-S, parseNum(h.score), "sarFail");
  const score = h.type === "shelem" ? S : parseNum(h.score);
  const other = score === S ? 0 : M - score;
  const mine = h.team === me ? score : other,
    theirs = h.team === me ? other : score;
  const bid = Number(h.bid);
  if (mine === S || (bid === S && mine === M)) return out(S, 0, "shelem");
  // What the defenders receive when the hakem misses the bid.
  const def = r.defActual ? Math.min(theirs, M) : M;
  if (r.yasa && mine < (r.joker ? 100 : 85))
    return out(-2 * bid, def, "yasa");
  if (mine >= bid) return out(r.byBid ? bid : mine, theirs, "ok");
  if (r.byBid || r.khas) return out(-bid, def, "fail");
  return out(0, def, "fail");
}
export const totals = (rounds) =>
  rounds.reduce((a, x) => ({ t1: a.t1 + x.t1, t2: a.t2 + x.t2 }), {
    t1: 0,
    t2: 0,
  });
export const leader = (t) => (t.t1 > t.t2 ? "t1" : t.t2 > t.t1 ? "t2" : "tie");
export const autoWinner = (rounds, r) => {
  const t = totals(rounds);
  return Math.max(t.t1, t.t2) >= targetOf(r) && t.t1 !== t.t2
    ? leader(t)
    : null;
};
