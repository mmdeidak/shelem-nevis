import {
  DEFAULTS,
  snapshot,
  computeHand,
  handError,
  autoWinner,
  totals,
  leader,
} from "./logic.js";
export const KEY = "shelem.data.v1";
export const newGame = () => ({
  id: Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
  start: null,
  end: null,
  manual: false,
  rules: null,
  names: null,
  rounds: [],
  active: null,
  draft: null,
});
export const newState = () => ({
  v: 2,
  theme: "system",
  settings: { ...DEFAULTS },
  game: newGame(),
  history: [],
});
export const rulesOf = (s) => s.game.rules ?? snapshot(s.settings);
export const namesOf = (s) =>
  s.game.names ?? { t1: s.settings.t1, t2: s.settings.t2 };

const num = (v, d) => (Number.isFinite(Number(v)) ? Number(v) : d);
function cleanSettings(x = {}) {
  const o = { ...DEFAULTS };
  for (const k in o)
    if (x[k] !== undefined)
      o[k] =
        typeof o[k] === "boolean"
          ? !!x[k]
          : typeof o[k] === "number"
            ? num(x[k], 0) > 0
              ? num(x[k])
              : o[k]
            : String(x[k]).slice(0, 30) || o[k];
  if (o.minBid > 165 || o.minBid % 5) o.minBid = DEFAULTS.minBid;
  return o;
}
const side = (v) => (v === "t2" ? "t2" : "t1");
const isSide = (v) => v === "t1" || v === "t2";
function cleanRound(x) {
  if (!x || typeof x !== "object" || Array.isArray(x)) throw new Error("bad round");
  const type = ["shelem", "sar"].includes(x.type) ? x.type : "normal";
  // Without the raw inputs a hand cannot be recalculated, so it keeps its stored points.
  const raw =
    !x.legacy &&
    isSide(x.team) &&
    Number.isFinite(x.score) &&
    (type !== "sar" || (isSide(x.shelemTeam) && isSide(x.sarTeam)));
  const base = {
    t1: num(x.t1, 0),
    t2: num(x.t2, 0),
    hakem: side(x.hakem),
    bid: num(x.bid, 0),
    type,
  };
  if (!raw) return { ...base, legacy: true };
  return {
    ...base,
    team: x.team,
    score: x.score,
    win: !!x.win,
    ...(type === "sar" ? { shelemTeam: x.shelemTeam, sarTeam: x.sarTeam } : {}),
  };
}
const cleanNames = (n) =>
  n ? { t1: String(n.t1).slice(0, 30), t2: String(n.t2).slice(0, 30) } : null;
const cleanRules = (r) => (r ? snapshot(cleanSettings(r)) : null);
/** Rebuilds untrusted data (storage or backup file) into a known shape. */
export function normalize(x) {
  if (
    !x ||
    x.v !== 2 ||
    !x.game ||
    !Array.isArray(x.game.rounds) ||
    !Array.isArray(x.history)
  )
    throw new Error("bad data");
  const g = x.game,
    base = newGame();
  return {
    v: 2,
    theme: ["dark", "light", "system"].includes(x.theme) ? x.theme : "system",
    settings: cleanSettings(x.settings),
    game: {
      ...base,
      id: String(g.id ?? base.id),
      start: g.start ? num(g.start, null) : null,
      end: g.end ? num(g.end, null) : null,
      manual: !!g.manual,
      rules: cleanRules(g.rules),
      names: cleanNames(g.names),
      rounds: g.rounds.map(cleanRound),
      active: g.active
        ? { hakem: side(g.active.hakem), bid: num(g.active.bid, 85) }
        : null,
      draft: g.draft
        ? {
            ...g.draft,
            hakem: side(g.draft.hakem),
            team: side(g.draft.team),
            bid: String(g.draft.bid ?? "").slice(0, 4),
            score: String(g.draft.score ?? "").slice(0, 4),
            type: ["shelem", "sar"].includes(g.draft.type)
              ? g.draft.type
              : "normal",
          }
        : null,
    },
    history: x.history.map((h) => {
      if (
        !h || typeof h !== "object" || Array.isArray(h) ||
        !Array.isArray(h.rounds) || h.rounds.length === 0 ||
        !h.rules || typeof h.rules !== "object" ||
        !Number.isFinite(Number(h.end)) ||
        !Number.isFinite(Number(h.start))
      ) throw new Error("bad history item");
      return {
        id: String(h.id ?? ""),
        start: num(h.start, 0),
        end: num(h.end, 0),
        manual: !!h.manual,
        t1: String(h.t1 ?? DEFAULTS.t1).slice(0, 30),
        t2: String(h.t2 ?? DEFAULTS.t2).slice(0, 30),
        rules: cleanRules(h.rules),
        rounds: h.rounds.map(cleanRound),
      };
    }),
  };
}

function archive(s) {
  const g = s.game;
  const item = {
    id: g.id,
    start: g.start,
    end: g.end,
    manual: g.manual,
    ...namesOf(s),
    rules: { ...g.rules },
    rounds: structuredClone(g.rounds),
  };
  const i = s.history.findIndex((h) => h.id === g.id);
  if (i < 0) s.history.unshift(item);
  else s.history[i] = item;
}
/** Call after any change to rounds: ends, updates or reopens the game. */
export function evaluate(s, now = Date.now()) {
  const g = s.game,
    won = !g.active && g.rounds.length && autoWinner(g.rounds, rulesOf(s));
  if (g.rounds.length && (won || (g.end && g.manual))) {
    g.end ??= now;
    g.active = g.draft = null;
    archive(s);
  } else if (g.end) {
    g.end = null;
    g.manual = false;
    s.history = s.history.filter((h) => h.id !== g.id);
  }
}
export function startHand(s, hakem, bid) {
  const g = s.game;
  g.rules ??= snapshot(s.settings);
  g.names ??= namesOf(s);
  g.start ??= Date.now();
  g.active = { hakem, bid };
  g.draft = null;
}
export function cancelActiveHand(s) {
  const g = s.game;
  if (!g.active) return false;
  const { hakem, bid } = g.active;
  g.active = null;
  g.draft = { hakem, bid, team: hakem, score: "0", type: "normal", win: false };
  if (!g.rounds.length) g.rules = g.names = g.start = null;
  return true;
}
export function saveHand(s, hand, index = null) {
  const r = rulesOf(s),
    err = handError(hand, r);
  if (err) return err;
  const res = computeHand(hand, r),
    S_ = r.joker ? 400 : 330;
  const sar = hand.type === "sar";
  const round = cleanRound({
    ...hand,
    legacy: false,
    hakem: sar ? hand.sarTeam : hand.hakem,
    team: sar ? hand.shelemTeam : hand.team,
    score:
      sar && hand.win ? 0 : hand.type === "shelem" ? S_ : Number(hand.score),
    t1: res.t1,
    t2: res.t2,
  });
  const old = index === null ? null : s.game.rounds[index];
  if (index !== null && !old) return "این دست پیدا نشد.";
  if (index === null) {
    s.game.rounds.push(round);
    s.game.active = s.game.draft = null;
  } else s.game.rounds[index] = round;
  evaluate(s);
  return "";
}
export function deleteLast(s) {
  const g = s.game;
  g.rounds.pop();
  evaluate(s);
  if (!g.rounds.length && !g.active) {
    g.rules = g.names = g.start = null;
    g.draft = null;
  }
}
export function endGame(s, discardActive = false) {
  if (!s.game.rounds.length || (s.game.active && !discardActive)) return false;
  s.game.manual = true;
  s.game.end = Date.now();
  s.game.active = s.game.draft = null;
  archive(s);
  return true;
}
export function nextGame(s) {
  if (s.game.rounds.length) {
    if (!s.game.end) endGame(s, true);
  }
  s.game = newGame();
}
export function removeHistory(s, id) {
  s.history = s.history.filter((h) => h.id !== id);
  if (s.game.id === id) s.game = newGame();
}
export const result = (h) => {
  const t = totals(h.rounds);
  return { ...t, winner: leader(t) };
};

/** Wraps localStorage; `temporary` is true when nothing can be persisted. */
export function openStorage(getStore) {
  try {
    const store = getStore();
    store.setItem(KEY + ".probe", "1");
    store.removeItem(KEY + ".probe");
    return { store, temporary: false };
  } catch {
    const m = new Map();
    return {
      store: {
        getItem: (k) => m.get(k) ?? null,
        setItem: (k, v) => {
          m.set(k, v);
        },
        removeItem: (k) => {
          m.delete(k);
        },
      },
      temporary: true,
    };
  }
}
export function load(store) {
  let raw = null;
  try {
    raw = store.getItem(KEY);
    if (raw) return normalize(JSON.parse(raw));
  } catch {
    try {
      if (raw) store.setItem(KEY + ".corrupt", raw);
    } catch {
      /* storage full or blocked */
    }
  }
  return newState();
}
export function save(store, s) {
  try {
    store.setItem(KEY, JSON.stringify(s));
    return true;
  } catch {
    return false;
  }
}
