"use strict";
const { db, now, getSetting, setSetting, STORAGE_DIR } = require("./db");
const { requireRole, audit, canSeeDocument } = require("./lib");
const fs = require("fs"),
  path = require("path"),
  crypto = require("crypto");
const aliases = {
  "SVC-PT": "pendirian-pt",
  "SVC-PTP": "pt-perorangan",
  "SVC-CV": "pendirian-cv",
  "SVC-YYS": "pendirian-yayasan",
  "SVC-NIB": "pengurusan-nib",
  "SVC-NPWP": "npwp-badan",
  "SVC-UBH": "perubahan-akta",
  "SVC-DOM": "domisili-usaha",
};
const safe = (t) =>
  String(t || "").replace(/[&<>"']/g, (c) => "&#" + c.charCodeAt(0) + ";");
const route = (s) =>
  "/layanan/" + (aliases[s.code] || encodeURIComponent(s.code.toLowerCase()));
const catalog = () =>
  db
    .prepare(
      "SELECT id,code,name,description,price FROM services WHERE active=1 AND archived=0",
    )
    .all();
const kinds = [
  "Beranda","Alur",
  "Proyek",
  "Testimoni",
  "Artikel",
  "FAQ",
  "Paket",
  "Profil",
  "SEO",
  "Wilayah",
  "Logo",
];
const media = path.join(STORAGE_DIR, "web");
fs.mkdirSync(media, { recursive: true });
db.exec(`CREATE TABLE IF NOT EXISTS web_content(id INTEGER PRIMARY KEY,body TEXT,published INTEGER);
CREATE TABLE IF NOT EXISTS web_counts(key TEXT PRIMARY KEY,n INTEGER);`);
const count = (k) =>
  db
    .prepare(
      "INSERT INTO web_counts VALUES(?,1) ON CONFLICT(key) DO UPDATE SET n=n+1",
    )
    .run(k);
const list = (all = false) =>
  db
    .prepare(
      "SELECT * FROM web_content " +
        (all ? "" : "WHERE published=1") +
        " ORDER BY id DESC",
    )
    .all()
    .map((r) => ({ ...JSON.parse(r.body), id: r.id, published: !!r.published }))
    .sort((a, b) => Number(b.featured) - Number(a.featured));
const featured = () =>
  getSetting(
    "featured_services",
    "",
  ).split(",").filter(Boolean);
const details = () => ({
  featured: featured(),
  phone: String(getSetting("brand_phone") || "").replace(
    /\D/g,
    "",
  ),
  address: getSetting("brand_address"),
  aliases,
  rows: list(),
});
const clean = (x) => String(x ?? "").trim();
function save(x) {
  const row = {};
  for (const k of [
    "kind",
    "title",
    "result",
    "code",
    "city",
    "year",
    "province",
    "images",
  ])
    row[k] = clean(x[k]);
  row.featured = !!x.featured;
  row.price = Number(x.price || 0);
  if (
    !kinds.includes(row.kind) ||
    !row.title ||
    !row.result ||
    row.title.length > 160 ||
    row.result.length > 8000 ||
    !Number.isSafeInteger(row.price) ||
    row.price < 0 ||
    (row.images &&
      !row.images
        .split(",")
        .every(
          (i) =>
            /^[a-f0-9]{32}\.jpg$/.test(i) && fs.existsSync(path.join(media, i)),
        )) ||
    ((row.code || ["Proyek", "Paket"].includes(row.kind)) &&
      !catalog().some((s) => s.code === row.code))
  )
    throw Error("Periksa judul, isi, harga, gambar dan kode layanan.");
  const args = [JSON.stringify(row), x.published ? 1 : 0];
  if (x.id)
    db.prepare("UPDATE web_content SET body=?,published=? WHERE id=?").run(
      ...args,
      Number(x.id),
    );
  else
    db.prepare("INSERT INTO web_content(body,published) VALUES(?,?)").run(
      ...args,
    );
}
module.exports = (app) => {
  require("./import14")(app,list,save);
  const admin = requireRole("owner", "admin");
  app.get("/identitas-logo", (req, res) => {
    const logo = list().find((x) => x.kind === "Logo" && x.images);
    res.redirect(
      logo ? "/media/" + logo.images.split(",")[0] : "/brand/logo.webp",
    );
  });
  app.put("/api/web/featured", admin, (req, res) => {
    const codes = req.body.codes,
      active = catalog();
    if (
      !Array.isArray(codes) ||
      !codes.length ||
      codes.length > 6 ||
      new Set(codes).size !== codes.length ||
      codes.some((k) => !active.some((s) => s.code === k))
    )
      return res
        .status(400)
        .json({ error: "Pilih maksimal enam layanan aktif." });
    setSetting("featured_services", codes.join(","));
    audit(req, "featured", "services", null, { codes });
    res.json({ codes });
  });
  app.get("/api/public/web", (req, res) => res.json(details()));
  app.get("/media/:name", (req, res) => {
    const n = req.params.name;
    if (
      !/^[a-f0-9]{32}\.jpg$/.test(n) ||
      (!["owner", "admin"].includes(req.user?.role) &&
        require('./core16').read('layout').icon!==n &&
        !list().some((x) => x.images.split(",").includes(n)))
    )
      return res.sendStatus(404);
    res
      .set("Cache-Control", "private, no-store")
      .sendFile(path.resolve(media, n));
  });
  app.get("/api/web", admin, (req, res) =>
    res.json({
      rows: list(true),
      services: catalog(),
      media: fs.readdirSync(media).filter((n) => /^[a-f0-9]{32}\.jpg$/.test(n)),
      counts: db.prepare("SELECT * FROM web_counts").all(),
      done: db
        .prepare(
          "SELECT o.code,s.code service FROM orders o JOIN items i ON i.order_id=o.id JOIN services s ON s.id=i.service_id WHERE o.status='completed' AND o.archived=0",
        )
        .all(),
    }),
  );
  app.post("/api/web/media", admin, (req, res) => {
    const data = Buffer.from(clean(req.body.data), "base64");
    if (data.length > 1200000 || data.toString("hex", 0, 3) !== "ffd8ff")
      return res.status(400).json({ error: "Gunakan JPEG maksimal 1,2 MB." });
    const name = crypto.randomBytes(16).toString("hex") + ".jpg";
    fs.writeFileSync(path.join(media, name), data);
    res.json({ name });
  });
  app.post("/api/web", admin, (req, res) => {
    const rows = req.body.rows;
    if (!Array.isArray(rows) || rows.length > 1000)
      return res.status(400).json({ error: "Maksimal 1.000 baris." });
    try {
      db.transaction(() => rows.forEach(save))();
      audit(req, "save", "web_content", null, { count: rows.length });
      res.json({ ok: true });
    } catch (e) {
      res.status(400).json({ error: e.message });
    }
  });
  app.delete("/api/web/:id", admin, (req, res) => {
    db.transaction(()=>{
      db.prepare("INSERT INTO v15_webtrash(original,body,at) SELECT id,body,? FROM web_content WHERE id=?").run(now(),req.params.id);
      db.prepare("DELETE FROM web_content WHERE id=?").run(req.params.id);
    })();
    audit(req, "delete", "web_content", req.params.id, {});
    res.json({ ok: true });
  });
  const hits = new Map();
  setInterval(() => hits.clear(), 600000).unref();
  app.post("/api/public/lead", (req, res) => {
    const b = req.body,
      s = catalog().find((i) => i.code === b.service),
      pkg =
        b.pkg &&
        list().find(
          (i) => i.kind === "Paket" && i.code === s?.code && i.id == b.pkg,
        );
    if (
      !Number.isInteger(+b.qty) ||
      +b.qty < 1 ||
      +b.qty > 100 ||
      !s ||
      b.consent !== "on" ||
      !clean(b.name) ||
      !clean(b.city) ||
      !/^\+?\d{9,15}$/.test(b.phone) ||
      JSON.stringify(b).length > 2500 ||
      (b.pkg && !pkg)
    )
      return res.status(400).json({ error: "Periksa data pemesanan." });
    const attempts = hits.get(req.ip) || 0;
    if (attempts >= 12)
      return res.status(429).json({ error: "Terlalu banyak permintaan." });
    hits.set(req.ip, attempts + 1);
    const ref = "PIH-" + crypto.randomBytes(6).toString("hex").toUpperCase();
    db.prepare(
      "INSERT INTO leads(name,phone,email,source,service_id,offer,status,notes,created_at) VALUES(?,?,?,?,?,?,?,?,?)",
    ).run(
      clean(b.name),
      clean(b.phone),
      "",
      "Website",
      s.id,
      !pkg && s.price == null ? null : (pkg ? pkg.price : s.price) * b.qty,
      "lead_baru",
      [
        ref,
        b.qty + " unit",
        clean(b.city),
        pkg?.title || s.name,
        !pkg && s.price == null ? "Sesuai penawaran" : "",
        clean(b.notes),
        "Persetujuan tindak lanjut website",
      ]
        .filter(Boolean)
        .join(" · "),
      now(),
    );
    count("Lead website");
    res.json({ ref });
  });
  app.get("/api/check/:id", (req, res) => {
    const d = db
      .prepare("SELECT * FROM documents WHERE id=? AND archived=0")
      .get(req.params.id);
    if (!req.user || !d || !canSeeDocument(req.user, d))
      return res
        .status(403)
        .json({ error: "Masuk dengan akun pemilik dokumen." });
    const v = db
      .prepare(
        "SELECT * FROM doc_versions WHERE document_id=? ORDER BY version DESC LIMIT 1",
      )
      .get(d.id);
    if (!v || !fs.existsSync(v.path)) return res.sendStatus(404);
    res.json({
      title: d.title,
      version: v.version,
      sha: crypto
        .createHash("sha256")
        .update(fs.readFileSync(v.path))
        .digest("hex"),
    });
  });
  const origin = (req) =>
    (process.env.PUBLIC_URL || req.protocol + "://" + req.get("host")).replace(
      /\/$/,
      "",
    );
  app.get("/sitemap.xml", (req, res) =>
    res.type("xml").send(
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
        [
          "/",
          ...require('./v16').pages().map(p=>'/halaman/'+p.slug),
          ...catalog().map(route),
          ...list()
            .filter((x) => ["Proyek", "Wilayah", "Artikel"].includes(x.kind))
            .map((x) => "/info/" + x.id),
        ]
          .map((u) => "<url><loc>" + safe(origin(req) + u) + "</loc></url>")
          .join("") +
        "</urlset>",
    ),
  );
  app.get(["/", "/index.html", "/layanan/:slug", "/info/:id"], (req, res) => {
    const s = catalog().find(
      (x) =>
        [aliases[x.code], x.code.toLowerCase()].includes(req.params.slug) &&
        req.params.slug,
    );
    const item = req.params.id && list().find((x) => x.id == req.params.id);
    if ((req.params.slug && !s) || (req.params.id && !item))
      return res
        .status(404)
        .send('<a href="/">Halaman tidak tersedia. Kembali ke PIH</a>');
    if (s && route(s) !== req.path) return res.redirect(301, route(s));
    const seo = list().find(
      (x) => x.kind === "SEO" && x.code === (s?.code || ""),
    );
    const title =
      item?.title ||
      seo?.title ||
      s?.name ||
      "Legalitas usaha seluruh Indonesia";
    const desc = (
      item?.result ||
      seo?.result ||
      s?.description ||
      "Pendampingan pendirian badan usaha dan perizinan di seluruh Indonesia."
    ).slice(0, 240);
    const url = origin(req) + req.path;
    count(s ? s.code : item ? "Konten" : "Beranda");
    const schema = {
      "@context": "https://schema.org",
      "@type": s ? "Service" : item ? "WebPage" : "Organization",
      name: s || item ? title : "PT Praktisi Izin Hukum",
      url,
      description: desc,
    };
    let html = fs
      .readFileSync(path.join(__dirname, "../public/index.html"), "utf8")
      .replace(
        /<title>.*?<\/title>\s*<meta name="description".*?>/,
        () =>
          `<title>${safe(title)} | Praktisi Izin Hukum</title><meta name="description" content="${safe(desc)}"><link rel="canonical" href="${safe(url)}"><meta property="og:title" content="${safe(title)}"><meta property="og:description" content="${safe(desc)}"><meta property="og:url" content="${safe(url)}"><meta property="og:image" content="${safe(origin(req))}/identitas-logo"><script type="application/ld+json">${JSON.stringify(schema).replace(/</g, "\\u003c")}</script>`,
      );
    if (s || item)
      html = html
        .replace(
          /<h1>.*?<\/h1>/,
          () => "<h1>" + safe(s?.name || item.title) + "</h1>",
        )
        .replace(
          /<p class="intro">.*?<\/p>/,
          () => '<p class="intro">' + safe(desc) + "</p>",
        );
    res.send(require('./v16').decorate(require('./v15').decorate(html,item)));
  });
};
