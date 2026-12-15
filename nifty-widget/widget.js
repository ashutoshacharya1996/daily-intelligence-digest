// Nifty 50 and the latest Indian financial news.
const CHART = "https://query1.finance.yahoo.com/v8/finance/chart/%5ENSEI?interval=5m&range=1d";
const NEWS = "https://news.google.com/rss/search?q=" + encodeURIComponent("(nifty OR sensex OR \"stock market\" OR RBI) when:1d") + "&hl=en-IN&gl=IN&ceid=IN:en";
const QUOTE = "https://www.google.com/finance/quote/NIFTY_50:INDEXNSE";

const FULL = { maxWidth: "infinity", maxHeight: "infinity" };
const system = ({ ground = { light: "#FFFFFF", dark: "#1F1F1F" }, well = { light: "#F4F4F4", dark: "#2C2C2C" }, ink = { light: "#1A1A1A", dark: "#EFEFEF" }, gray = { light: "#1A1A1AB3", dark: "#EFEFEFB3" }, accent = ink, muted = { light: "#1A1A1A9E", dark: "#EFEFEF8C" } } = {}) => {
  const t = (s, font, weight, o = {}) => Text(String(s), { font, weight, color: ink, lineLimit: 1, ...o }), pill = (label, color, { icon, font = 15, ...o }) => HStack({ spacing: 6, clip: "capsule", ...o }, icon ? Icon(icon, { font: 17, weight: "semibold", color }) : null, t(label, font, "semibold", { color, padding: { trailing: icon ? 4 : 0 } }));
  return { ground, well, ink, gray, accent, muted, t, second: (s, font = 15, o = {}) => t(s, font, "regular", { color: gray, ...o }),
    round: (icon, label, action, args, o = {}) => Button({ action, args }, Icon(icon, { label, font: 17, color: gray, width: 32, height: 32, ...o })),
    root: { containerBackground: { linear: [ground, ground] }, tint: accent, color: ink, lineGap: 3, padding: 4, ...FULL } }; };
const { ground, well, ink, gray, accent, muted, t, second, round, root } = system({ ground: { light: "#101318", dark: "#101318" }, well: { light: "#20252D", dark: "#20252D" }, ink: { light: "#FFFFFF", dark: "#FFFFFF" }, gray: { light: "#FFFFFFB3", dark: "#FFFFFFB3" }, accent: { light: "#62B8FF", dark: "#62B8FF" }, muted: { light: "#FFFFFF80", dark: "#FFFFFF80" } });
const UP = "#3FD37B", DOWN = "#FF7A7A";
const LEFT = { textAlign: "leading", maxWidth: "infinity", frameAlign: "leading" };

const dec = s => String(s || "").replace(/<!\[CDATA\[|\]\]>/g, "").replace(/<[^>]+>/g, "").replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&").trim();
const tag = (x, name) => (x.match(new RegExp("<" + name + "[^>]*>([\\s\\S]*?)</" + name + ">")) || [])[1];

const num = (ctx, v, d = 2) => new Intl.NumberFormat(ctx.locale, { minimumFractionDigits: d, maximumFractionDigits: d }).format(v);
const ago = (at, now) => { if (!at) return ""; const m = Math.max(1, Math.round((now - at) / 60000)); return m < 60 ? m + "m" : m < 1440 ? Math.round(m / 60) + "h" : Math.round(m / 1440) + "d"; };

// What the numbers say: level, change and its color.
const read = ctx => {
  const n = ctx.state.nifty;
  if (!n || !(n.price > 0)) return null;
  const ch = n.prev > 0 ? n.price - n.prev : 0, pct = n.prev > 0 ? ch / n.prev * 100 : 0, up = ch >= 0;
  return { n, up, tone: up ? UP : DOWN, arrow: up ? "arrow-up-right" : "arrow-down-right", hero: num(ctx, n.price, 0),
    change: (up ? "+" : "−") + num(ctx, Math.abs(ch)) + " · " + num(ctx, Math.abs(pct)) + "%", pct: (up ? "+" : "−") + num(ctx, Math.abs(pct)) + "%" };
};

widget = {
  layout: 2,
  initialState: { nifty: null, news: [], at: 0 },
  refreshMinutes: 15,
  async load(ctx) {
    const [a, b] = await Promise.allSettled([
      (async () => { const r = await fetch(CHART); if (!r.ok) throw new Error("HTTP " + r.status + " for nifty chart: " + (await r.text()).slice(0, 200)); return r.json(); })(),
      (async () => { const r = await fetch(NEWS); if (!r.ok) throw new Error("HTTP " + r.status + " for news feed: " + (await r.text()).slice(0, 200)); return r.text(); })(),
    ]);
    if (a.status === "fulfilled") {
      const res = a.value?.chart?.result?.[0], m = res?.meta || {}, q = res?.indicators?.quote?.[0] || {};
      if (!(m.regularMarketPrice > 0)) throw new Error("No Nifty price in the reply");
      let pts = (q.close || []).filter(v => typeof v === "number");
      if (pts.length > 80) { const step = pts.length / 80; pts = Array.from({ length: 80 }, (_, i) => pts[Math.floor(i * step)]).concat(pts[pts.length - 1]); }
      ctx.state.nifty = { price: m.regularMarketPrice, prev: m.chartPreviousClose ?? m.previousClose ?? null, high: m.regularMarketDayHigh ?? null, low: m.regularMarketDayLow ?? null,
        open: (q.open || []).find(v => typeof v === "number") ?? null, time: (m.regularMarketTime || 0) * 1000, points: pts.map(v => Math.round(v * 100) / 100) };
    }
    if (b.status === "fulfilled") {
      const seen = new Set();
      const items = b.value.split("<item>").slice(1).map(x => {
        const source = dec(tag(x, "source")); let title = dec(tag(x, "title"));
        if (source && title.endsWith(" - " + source)) title = title.slice(0, -(source.length + 3)).trim();
        return { title, source, url: dec(tag(x, "link")), at: Date.parse(tag(x, "pubDate") || "") || 0 };
      }).filter(i => i.title && /^https:\/\//.test(i.url) && !seen.has(i.title) && seen.add(i.title)).sort((p, q) => q.at - p.at).slice(0, 20);
      if (items.length) ctx.state.news = items;
    }
    ctx.state.at = ctx.now;
    if (a.status === "rejected") throw a.reason;
    if (b.status === "rejected") throw b.reason;
  },
  leftOut: { small: ["refresh"], medium: ["view"], large: ["view"], extraLarge: ["view"] },
  actions: {
    async refresh(ctx) { await widget.load(ctx); },
    view(ctx) { const v = { ...(ctx.state.view || {}) }; v[ctx.family] = v[ctx.family] === "news" ? "nifty" : "news"; ctx.state.view = v; },
  },

  render(ctx) {
    const f = ctx.family, W = ctx.width, H = ctx.height, w = W - 40, r = read(ctx), news = ctx.state.news || [];
    const base = { ...root, design: "rounded", spacing: 0, align: "leading" };
    const again = round("arrow-clockwise", "Refresh", "refresh", {}, { frameAlign: "trailing" });

    // The motif: today's path of the index as a line, the previous close as a dashed rule.
    const line = (h, o = {}) => r && r.n.points.length > 1
      ? Chart({ type: "area", data: r.n.points, color: r.tone, fill: { from: 0.35, to: 0 }, lineWidth: 2.5, mark: { at: -1, dot: 7 }, goal: r.n.prev || undefined, xAxis: false, yAxis: false, height: h, maxWidth: "infinity", label: "Nifty today, " + (r.up ? "up" : "down"), ...o })
      : VStack({ spacing: 0, height: h, maxWidth: "infinity", label: "Chart waits for prices" }, Spacer(), Capsule({ fill: { color: ink, opacity: 0.15 }, height: 3, maxWidth: "infinity" }));

    const block = (size, full) => VStack({ align: "leading", spacing: 2 },
      second("Nifty 50", 15),
      t(r ? r.hero : "—", size, "bold", { contentTransition: "numericText", accentable: true, minScale: 0.8 }),
      r ? HStack({ spacing: 4 }, t(full ? r.change : r.pct, 15, "semibold", { color: r.tone, minScale: 0.8 }), Icon(r.arrow, { font: 17, weight: "bold", color: r.tone }))
        : second("Loading", 15, { color: muted }));

    const empty = (big) => VStack({ align: "leading", spacing: 4, ...FULL, frameAlign: "topLeading", padding: { top: 6 } },
      Icon("newspaper", { font: big ? 28 : 20, style: "duotone", color: gray, fill: well }), second(ctx.loadError ? "No headlines now" : "Headlines on the way", 13));

    // A headline row: the whole title, then the source and its age.
    const row = (n, rh, lines, meta = true) => Link(n.url, VStack({ align: "leading", spacing: 4, height: rh, maxWidth: "infinity", frameAlign: "leading" },
      t(n.title, 13, "semibold", { lineLimit: lines, ...LEFT }),
      meta ? t([n.source, ago(n.at, ctx.now)].filter(Boolean).join(" · "), 13, "regular", { color: muted, ...LEFT }) : null));
    const news_ = (rh, lines, meta, head = "Market news") => news.length
      ? ZStack({ align: "topTrailing" }, List({ id: "news", spacing: 0 }, Header({ height: 32, padding: { trailing: 32 } }, t(head, 15, "semibold", { minScale: 0.8, ...LEFT })), news.map(n => row(n, rh, lines, meta))), again)
      : ZStack({ align: "topTrailing", ...FULL }, VStack({ align: "leading", ...FULL }, t(head, 15, "semibold", { height: 32, ...LEFT }), empty(f !== "medium")), again);

    // small: the index with its line, or the headlines one a page. A key turns the view.
    if (f === "small") {
      if (ctx.state.view?.small !== "news") return VStack(base, block(28), Spacer({ minLength: 8 }),
        HStack({ align: "bottom", spacing: 8 }, round("newspaper", "Show news", "view", {}, { frameAlign: "bottomLeading" }), line(40)));
      const back = round("chart-line", "Show Nifty", "view", {}, { frameAlign: "bottomLeading" });
      return ZStack({ ...base, align: "bottomLeading" }, news.length ? List({ id: "news", spacing: 0 }, news.map(n => row(n, H - 72, 5, false))) : empty(false), back);
    }

    if (f === "medium") return HStack({ ...base, align: "top", spacing: 16 },
      VStack({ align: "leading", spacing: 0, width: 118, maxHeight: "infinity" }, block(28), Spacer({ minLength: 6 }), HStack({ align: "bottom", spacing: 8 }, line(32), round("arrow-clockwise", "Refresh", "refresh", {}, { frameAlign: "trailing", offset: { x: 0, y: 4 } }))),
      news.length ? List({ id: "news", spacing: 0 }, news.map(n => row(n, H - 64, 5, false))) : empty(false));

    // Large and extra large: the hero beside today's line, then (XL) the day's numbers, then the headlines.
    const xl = f === "extraLarge";
    const top = HStack({ align: "top", spacing: 16, height: 80 }, block(34, true), line(64, { padding: { top: 12 } }));
    const stat = (label, v) => VStack({ align: "leading", spacing: 2, maxWidth: "infinity", frameAlign: "leading" }, second(label, 13), t(v > 0 ? num(ctx, v) : "—", 15, "semibold", { monospacedDigit: true, minScale: 0.8 }));
    const stats = HStack({ spacing: 8, height: 40 }, stat("Open", r?.n.open), stat("High", r?.n.high), stat("Low", r?.n.low), stat("Prev close", r?.n.prev));
    const avail = H - 40 - 80 - 8 - (xl ? 48 : 0) - 32, n = Math.max(1, Math.floor(avail / (xl ? 66 : 48))), rh = avail / n;
    return VStack({ ...base, spacing: 8 }, top, xl ? stats : null, news_(rh, 2, xl, "Latest financial news"));
  },

  lockScreen: {
    circular: ctx => { const r = read(ctx); return VStack({ spacing: 0 }, Text("Nifty", { font: 11, color: "secondary", lineLimit: 1 }), Text(r ? r.pct : "—", { font: 15, weight: "semibold", lineLimit: 1, minScale: 0.6 })); },
    rectangular: ctx => { const r = read(ctx); return VStack({ align: "leading", spacing: 0, maxWidth: "infinity", frameAlign: "leading" },
      Text("Nifty 50", { font: 15, weight: "semibold", lineLimit: 1 }),
      Text(r ? r.hero : "—", { font: 15, lineLimit: 1, minScale: 0.6 }),
      Text(r ? r.change : "Waiting for prices", { font: 15, color: "secondary", lineLimit: 1, minScale: 0.6 })); },
    inline: ctx => { const r = read(ctx); return Text(r ? "Nifty " + r.hero + " " + r.pct : "Nifty 50"); },
  },
};
