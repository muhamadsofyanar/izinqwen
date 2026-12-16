"use strict";
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const rp = (n) => "Rp" + Number(n || 0).toLocaleString("id-ID");
let SERVICES = [],
  BRAND = {
    phone: "",
    email: "",
    address:
      "",
  };

const ALUR = [
  [
    "Pilih layanan",
    "Cari kebutuhan Anda dan bandingkan paket. Jika masih ragu, konsultasikan dulu dengan admin.",
  ],
  [
    "Kirim permintaan",
    "Periksa pesan WhatsApp dan tekan Kirim. Admin akan mengonfirmasi syarat, biaya, serta perkiraan waktu.",
  ],
  [
    "Pantau pesanan",
    "Setelah pesanan dikonfirmasi, masuk ke portal klien untuk mengikuti proses dan mengambil dokumen.",
  ],
];
const FAQ = [
  [
    "Berapa lama pendirian PT selesai?",
    "Estimasi dihitung dalam hari kerja sejak seluruh persyaratan lengkap, dan tetap bergantung pada jadwal notaris serta sistem instansi berwenang. Kami menampilkan status setiap tahap di portal sehingga Anda tidak perlu menebak.",
  ],
  [
    "Apakah Praktisi Izin Hukum membuat akta sendiri?",
    "Tidak. Akta autentik dibuat dan ditandatangani di hadapan notaris independen. Praktisi Izin Hukum menangani penyiapan data, koordinasi, dan pendampingan administrasi sesuai ruang lingkup kewenangannya.",
  ],
  [
    "Apakah harga sudah termasuk pajak dan biaya pemerintah?",
    "Harga yang ditampilkan adalah total jasa yang Anda bayar. Komponen biaya pemerintah (PNBP) dan ketentuan pajak dijelaskan pada rincian biaya tertulis sebelum pesanan dikonfirmasi.",
  ],
  [
    "Bisakah membayar bertahap?",
    "Bisa. Tersedia skema uang muka dan pelunasan dengan jadwal termin yang jelas. Setiap pembayaran menghasilkan kuitansi digital yang dapat diunduh.",
  ],
  [
    "Apakah dokumen saya aman?",
    "Dokumen disimpan privat dan hanya dapat diakses oleh pihak yang berhak. Setiap pratinjau dan unduhan tercatat beserta identitas pengakses.",
  ],
];
const LEGAL = {
  privasi: [
    "Kebijakan Privasi",
    "<p>Praktisi Izin Hukum memproses data pribadi untuk pelaksanaan layanan legalitas yang Anda pesan, meliputi identitas, dokumen persyaratan, dan data kontak.</p><h4>Prinsip</h4><ul><li>Pemrosesan terbatas pada tujuan layanan dan komunikasi terkait.</li><li>Dokumen disimpan privat dengan hak akses berjenjang dan pencatatan aktivitas.</li><li>Pembagian data kepada notaris atau instansi dilakukan atas dasar kuasa dan dicatat.</li><li>Retensi mengikuti kewajiban hukum, termasuk penyimpanan pembukuan perpajakan.</li></ul><h4>Hak Anda</h4><p>Anda dapat meminta akses, koreksi, atau pembatasan pemrosesan. Permintaan penghapusan diproses dengan memperhatikan kewajiban retensi yang berlaku.</p>",
  ],
  syarat: [
    "Syarat & Ketentuan",
    "<ul><li>Praktisi Izin Hukum menyediakan jasa administrasi, pemasaran, koordinasi, dan pendampingan.</li><li>Estimasi waktu dihitung sejak data lengkap, dalam hari kerja, dan bergantung pada pihak ketiga.</li><li>Pembayaran dilakukan ke rekening resmi yang tercantum pada invoice.</li><li>Pembatalan setelah pekerjaan berjalan dapat menimbulkan biaya yang telah dikeluarkan.</li><li>Dokumen hasil diserahkan secara digital melalui portal dan/atau fisik sesuai paket.</li></ul>",
  ],
  kewenangan: [
    "Batas Kewenangan",
    "<p>Praktisi Izin Hukum bukan kantor hukum dan bukan kantor notaris. Tindakan yang menjadi kewenangan notaris — termasuk pembuatan dan penandatanganan akta autentik — tetap dilakukan oleh notaris independen.</p><p>Penerbitan keputusan pengesahan badan hukum, NPWP, dan NIB merupakan kewenangan instansi pemerintah. Praktisi Izin Hukum mendampingi proses administrasinya dan tidak menjanjikan hasil yang menjadi kewenangan pihak berwenang.</p>",
  ],
};

function modal(html) {
  $("#modalBody").innerHTML = html;
  $("#modal").hidden = false;
  document.body.style.overflow = "hidden";
}
function closeModal() {
  $("#modal").hidden = true;
  document.body.style.overflow = "";
}
$("#modalX").onclick = closeModal;
$("#modal").onclick = (e) => {
  if (e.target.id === "modal") closeModal();
};
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") closeModal();
});

function waLink(text) {
  return `https://wa.me/${BRAND.phone}?text=${encodeURIComponent(text)}`;
}

function renderStatic() {
  $("#timeline").innerHTML = ALUR.map(
    (a) => `<div class="tl reveal"><h4>${a[0]}</h4><p>${a[1]}</p></div>`,
  ).join("");
  $("#faqList").innerHTML = FAQ.map(
    (f, i) =>
      `<div class="qa reveal"><button data-i="${i}">${f[0]}<i>+</i></button><div class="ans"><p>${f[1]}</p></div></div>`,
  ).join("");
  $("#faqList").onclick = (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    const qa = b.parentElement,
      ans = qa.querySelector(".ans"),
      open = qa.classList.contains("open");
    $$(".qa").forEach((x) => {
      x.classList.remove("open");
      x.querySelector(".ans").style.maxHeight = null;
    });
    if (!open) {
      qa.classList.add("open");
      ans.style.maxHeight = ans.scrollHeight + "px";
    }
  };
  $$("[data-legal]").forEach(
    (a) =>
      (a.onclick = (e) => {
        e.preventDefault();
        const L = LEGAL[a.dataset.legal];
        modal(`<h3>${L[0]}</h3>${L[1]}`);
      }),
  );
}
function observe() {
  const io = new IntersectionObserver(
    (es) =>
      es.forEach((e) => {
        if (e.isIntersecting) {
          e.target.classList.add("in");
          io.unobserve(e.target);
        }
      }),
    { threshold: 0.12 },
  );
  $$(".reveal:not(.in)").forEach((el) => io.observe(el));
}
window.addEventListener(
  "scroll",
  () => {
    $("#nav").classList.toggle("scrolled", scrollY > 20);
    const ids = [
      "layanan",
      "karya",
      "alur",
      "portal",
      "edukasi",
      "faq",
      "kontak",
    ];
    let cur = "";
    for (const id of ids) {
      const el = $("#" + id);
      if (el && el.offsetHeight && el.getBoundingClientRect().top < 140)
        cur = id;
    }
    $$(".nav-links a").forEach((a) =>
      a.classList.toggle("on", a.getAttribute("href") === "#" + cur),
    );
  },
  { passive: true },
);
$("#burger").onclick = () => {
  $(".nav-links").classList.toggle("open");
  $(".nav-cta").classList.toggle("open");
};
$$(".nav-links a").forEach(
  (a) =>
    (a.onclick = () => {
      $(".nav-links").classList.remove("open");
      $(".nav-cta").classList.remove("open");
    }),
);

const families = () =>
  SERVICES.filter(
    (s, i, a) => a.findIndex((x) => x.category === s.category) === i,
  );
const variants = (s) => SERVICES.filter((x) => x.category === s.category);
const rootCode = (s) => variants(s)[0].code;
const amount = (price, n = 1) =>
  price == null ? "Sesuai penawaran" : rp(price * n);
const duration = (s) =>
  s.duration_days
    ? "± " + s.duration_days + " hari kerja"
    : "Waktu sesuai konsultasi";
const picked = (value, base) =>
  SERVICES.find((x) => x.code === (value || base)) ||
  SERVICES.find((x) => x.code === base);
$("#leadForm").onsubmit = async (e) => {
  e.preventDefault();
  const f = new FormData(e.target);
  const extra = WEB.rows.find(
    (x) => x.kind === "Paket" && x.id == f.get("pkg"),
  );
  const s = picked(extra?.code || f.get("pkg"), f.get("service"));
  if (!extra) f.set("pkg", "");
  if (s) f.set("service", s.code);
  if (!s) return;
  const pack = extra;
  let ref = "";
  if (f.has("consent")) {
    const submit = $("#leadForm button");
    submit.disabled = true;
    try {
      const r = await fetch("/api/public/lead", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(Object.fromEntries(f)),
      });
      const d = await r.json();
      if (!r.ok) throw Error(d.error);
      ref = d.ref;
      $("#formMsg").textContent = "Referensi " + ref;
    } catch (ex) {
      $("#formMsg").textContent =
        ex.message +
        " Coba lagi atau hapus centang untuk lanjut tanpa penyimpanan.";
      return;
    } finally {
      submit.disabled = false;
    }
  }
  const txt = [
    "Halo admin PIH, saya ingin memesan layanan berikut.",
    "Layanan: " + s.category + " (" + s.code + ")",
    "Paket: " + (pack?.title || s.name),
    "Jumlah: " + f.get("qty"),
    "Estimasi jasa: " +
      amount(pack?.price ?? s.price, f.get("qty")) +
      (!s.rate_note || s.price == null ? "" : " · " + s.rate_note),
    ref ? "Referensi: " + ref : "Tanpa penyimpanan CRM",
    "Estimasi: " + duration(s),
    "Nama: " + f.get("name"),
    "WhatsApp: " + f.get("phone"),
    "Wilayah: " + f.get("city"),
    "Catatan: " + (f.get("notes") || "-"),
    "Halaman: " + location.origin + url(s),
    "Mohon konfirmasi persyaratan dan rincian biaya.",
  ].join("\n");
  location.assign(waLink(txt));
};
const esc = (x) =>
  String(x ?? "").replace(/[&<>"']/g, (c) => "&#" + c.charCodeAt(0) + ";");
const url = (s) =>
  "/layanan/" +
  (WEB.aliases[s.code] || encodeURIComponent(s.code.toLowerCase()));
async function portfolio(current) {
  let data = WEB.rows.filter((x) => x.kind === "Proyek");
  for (const [id, key, label] of [
    ["region", "province", "Semua wilayah"],
    ["year", "year", "Semua tahun"],
  ]) {
    const el = $("#" + id);
    el.add(new Option(label, ""));
    [...new Set(data.map((x) => x[key]).filter(Boolean))]
      .sort()
      .forEach((n) => el.add(new Option(n, n)));
    el.onchange = () => {
      count = 3;
      draw();
    };
  }
  const filter = $("#filter"),
    search = $("#search");
  filter.add(new Option("Semua layanan", ""));
  families().forEach((s) => filter.add(new Option(s.category, s.code)));
  filter.value = current ? rootCode(current) : "";
  let count = 3;
  function draw() {
    const rows = data.filter(
      (x) =>
        (!$("#region").value || x.province === $("#region").value) &&
        (!$("#year").value || x.year === $("#year").value) &&
        (!filter.value ||
          SERVICES.some(
            (s) => s.code === x.code && rootCode(s) === filter.value,
          )) &&
        [x.title, x.city, x.result]
          .join(" ")
          .toLowerCase()
          .includes(search.value.trim().toLowerCase()) &&
        SERVICES.some((s) => s.code === x.code),
    );
    $("#notice").textContent = "";
    $("#works").innerHTML =
      rows
        .slice(0, count)
        .map((x) => {
          const s = SERVICES.find((i) => i.code === x.code);
          return `<a class="svc" href="${x.id ? "/info/" + x.id : url(s)}">${photo(x)}<span class="cat">Selesai · ${esc(x.city)} ${esc(x.year)}</span><h3>${esc(x.title)}</h3><p>${esc(x.result.slice(0, 160))}</p><strong>${esc(s.name)} →</strong></a>`;
        })
        .join("") || "<p>Tidak ada proyek yang cocok.</p>";
    $("#more").hidden = count >= rows.length;
  }
  filter.onchange = search.oninput = () => {
    count = 3;
    draw();
  };
  $("#more").onclick = () => {
    count += 6;
    draw();
  };
  draw();
}
function renderServices() {
  const current = SERVICES.find(
    (s) => url(s) === location.pathname.replace(/\/$/, ""),
  );
  const select = $("#leadSvc");
  select.add(new Option("Pilih layanan", ""));
  families().forEach((s) => select.add(new Option(s.category, s.code)));
  $("#links").innerHTML =
    '<h4>Layanan</h4><a href="/#layanan">Cari layanan</a><a href="/#karya">Portofolio</a><a href="/#extra">Artikel & wilayah</a>';
  if (!current) discovery();
  if (current) {
    const s = current;

    $("h1").textContent = s.name;
    $(".intro").textContent = s.description;
    $("#quote").textContent =
      amount(s.price) +
      (!s.rate_note || s.price == null ? "" : " · " + s.rate_note) +
      " · " +
      duration(s);
    $("#start").href = "#detail";
    $("#start").textContent = "Pilih paket →";
    $(".hero .outline:last-child").href = "#syarat";
    $(".hero .outline:last-child").textContent = "Cek syarat";
    select.value = rootCode(s);
    $("#layanan").hidden = true;
    $("#planner").hidden = false;
    if ($('.nav-links a[href="#layanan"]')) $('.nav-links a[href="#layanan"]').href = "/#layanan";
    $("#alur").hidden = true;
    $("#detail").hidden = false;
    $("#detail").innerHTML =
      `<div class="split" id="syarat"><div><h2>Persyaratan</h2><ul>${s.requirements.map((r) => `<li><label><input type="checkbox">${esc(r.label)}${r.required ? "" : " (opsional)"}</label></li>`).join("")}</ul></div>
    <div><h2>Tahap pengurusan</h2><ol>${s.workflow.map((w) => `<li>${esc(w.name)}${w.kind === "third" ? " · pihak berwenang" : ""}</li>`).join("")}</ol></div></div>
    <p>Estimasi dimulai setelah berkas lengkap dan mengikuti jadwal instansi. Konfirmasikan pajak serta biaya pemerintah sebelum membayar.</p><a class="btn gold" href="#kontak">Isi form pemesanan →</a>`;
    const benefits = {
      "SVC-PT": [
        "Pendiri usaha dengan penyertaan saham",
        "Akta, SK pengesahan, NPWP dan NIB",
      ],
      "SVC-PTP": [
        "Pemilik tunggal usaha mikro atau kecil",
        "Pernyataan pendirian dan hasil pendaftaran elektronik",
      ],
      "SVC-CV": [
        "Mitra usaha dengan sekutu aktif dan pasif",
        "Akta, bukti pendaftaran, NPWP dan NIB",
      ],
      "SVC-YYS": [
        "Pendiri organisasi sosial, keagamaan atau kemanusiaan",
        "Akta dan SK pengesahan yayasan",
      ],
      "SVC-NIB": [
        "Pelaku usaha yang membutuhkan identitas usaha di OSS",
        "NIB dan informasi tindak lanjut sesuai kegiatan",
      ],
      "SVC-NPWP": [
        "Badan yang perlu mendaftarkan identitas pajaknya",
        "Bukti pendaftaran perpajakan badan",
      ],
      "SVC-UBH": [
        "Perusahaan yang mengubah data atau susunan pengurus",
        "Dokumen perubahan sesuai ruang lingkup yang disepakati",
      ],
      "SVC-DOM": [
        "Usaha yang memerlukan alamat korespondensi",
        "Dokumen penggunaan alamat sesuai paket tahunan",
      ],
    }[s.code];
    if (benefits)
      $("#detail .split").insertAdjacentHTML(
        "beforebegin",
        `<div class="split"><div><h2>Untuk siapa?</h2><p>${benefits[0]}.</p></div><div><h2>Hasil pengurusan</h2><p>${benefits[1]}. Pastikan cakupan paket dengan admin.</p></div></div>`,
      );
    if ($('.nav-links a[href="#alur"]')) $('.nav-links a[href="#alur"]').href = "#detail";
    $("#detail").after($("#planner"));
    $("#planner").after($("#kontak"));
  } else if (location.pathname.startsWith("/layanan/")) {
    $("h1").textContent = "Layanan tidak tersedia";
    $(".intro").textContent = "Silakan pilih layanan aktif dari katalog.";
  }
  for (const id of ["#waMain", "#waTop"])
    $(id).href = waLink(
      "Halo admin PIH, saya ingin konsultasi " +
        (current?.name || "legalitas usaha") +
        ".",
    );
  $(".mobileWA").href = $(".chat").href = $("#waTop").href;
  if (!current) $(".hero .outline:last-child").href = $("#waTop").href;
  if (current) {
    if ($('.nav-links a[href="#detail"]')) $('.nav-links a[href="#detail"]').textContent = "Paket";
    $("#profile").hidden = true;
  }
  enhance(current);
  portfolio(current).catch(
    () => ($("#works").textContent = "Portofolio belum tersedia."),
  );
}
let WEB;
function photo(x) {
  return x.images
    ? `<img loading="lazy" src="/media/${x.images.split(",")[0]}" alt="">`
    : "";
}
function enhance(current) {
  const rows = (k) => WEB.rows.filter((x) => x.kind === k);
  $("#ctAddr").textContent = WEB.address;
  $("#ctPhone").textContent = WEB.phone;
  $("#ctPhone").parentElement.href = waLink("Halo PIH");
  if(WEB.address) $("#ctAddr").insertAdjacentHTML(
    "afterend",
    `<a href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(WEB.address)}">Buka Google Maps ↗</a>`,
  );
  const calc = $("#calc"),
    plan = $("#plan"),
    qty = $("#qty"),
    lead = $("#leadSvc"),
    pkg = $("#pkg");
  function packages(el, code) {
    el.replaceChildren();
    const base = SERVICES.find((x) => x.code === code);
    if (!base) {
      el.add(new Option("Pilih layanan dahulu", ""));
      return;
    }
    for (const x of variants(base)) {
      el.add(new Option(x.name + " · " + amount(x.price), x.code));
      rows("Paket")
        .filter((p) => p.code === x.code)
        .forEach((p) =>
          el.add(new Option(p.title + " · " + rp(p.price), p.id)),
        );
    }
  }
  function sum() {
    const p = rows("Paket").find((x) => x.id == plan.value);
    const s = picked(p?.code || plan.value, calc.value);
    if (!s) return;
    $("#amount").textContent =
      qty.checkValidity() && qty.value
        ? amount(p?.price ?? s.price, qty.value)
        : "Masukkan 1–100";
    $("#benefit").textContent = p?.result || [s.name, s.rate_note].join(" · ");
  }
  families().forEach((x) => calc.add(new Option(x.category, x.code)));
  if (current) calc.value = rootCode(current);
  calc.onchange = () => {
    packages(plan, calc.value);
    sum();
  };
  $("#need").onchange = (e) => {
    if (SERVICES.some((s) => s.code === e.target.value)) {
      calc.value = e.target.value;
      calc.onchange();
    }
  };
  plan.onchange = qty.oninput = sum;
  calc.onchange();
  lead.onchange = () => packages(pkg, lead.value);
  lead.onchange();
  if (current) {
    plan.value = pkg.value = current.code;
    sum();
    const bar = document.createElement("div");
    bar.className = "variants";
    bar.innerHTML = variants(current)
      .map(
        (x) =>
          `<article class="${x === current ? "chosen" : ""}"><h3>${esc(x.name)}</h3><strong>${amount(x.price)}</strong><small>${esc(x.rate_note)} · ${duration(x)}</small><p>${esc(packageText(x))}</p><a href="${url(x)}#syarat">Syarat & tahapan</a><a class="btn gold" href="${url(x)}#leadForm" data-pick="${esc(x.code)}">Pilih paket →</a></article>`,
      )
      .join("");
    bar.querySelectorAll("[data-pick]").forEach(
      (a) =>
        (a.onclick = (e) => {
          e.preventDefault();
          plan.value = pkg.value = a.dataset.pick;
          sum();
          syncOrder();
          $("#leadForm").scrollIntoView({ block: "start" });
        }),
    );
    $("#detail").prepend(bar);
    bar.insertAdjacentHTML(
      "beforebegin",
      '<div class="packTitle"><a href="/#layanan">← Semua layanan</a><h2>Pilih paket ' +
        esc(current.category) +
        "</h2></div>",
    );

  }
  function syncOrder() {
    $$('#detail [data-pick]').forEach(a=>a.closest('article').classList.toggle('chosen',a.dataset.pick===pkg.value));
    $("#leadForm [name=qty]").value = qty.value || 1;
    $("#selection").hidden = false;
    $("#selection").textContent = (pkg.selectedOptions[0]?.textContent || "") + (Number(qty.value)>1 ? " × " + qty.value+" · "+$("#amount").textContent : "");
  }
  if (current) {
    $("#serviceField").hidden = $("#packageField").hidden = true;
    syncOrder();
    $("#leadForm").insertAdjacentHTML(
      "afterbegin",
      '<a href="#detail" class="switchPack">Ubah paket ↑</a>',
    );
    for (const a of $$('#detail a[href="#kontak"],#choose'))
      a.href = "#leadForm";
    plan.onchange = qty.oninput = () => {
      sum();
      pkg.value = plan.value;
      syncOrder();
    };
  } else {
    $("#packageField").hidden = true;
    lead.onchange = () => {
      packages(pkg, lead.value);
      $("#packageField").hidden = pkg.options.length <= 1;
    };
  }
  $("#choose").onclick = (e) => {
    if (!qty.value || !qty.reportValidity()) {
      e.preventDefault();
      return;
    }
    lead.value = calc.value;
    lead.onchange();
    pkg.value = plan.value;
    $("#leadForm [name=qty]").value = qty.value;
  };
  $("#compare").innerHTML = (current ? variants(current) : [])
    .map(
      (s) =>
        `<a class="comp" href="${url(s)}"><strong>${esc(s.name)}</strong><span>${amount(s.price)} · ${esc(s.rate_note)} · ${duration(s)} →</span></a>`,
    )
    .join("");
  const bio = rows("Profil")[0];
  $("#bio").textContent = bio
    ? bio.title + "\n" + bio.result
    : "Kami mendampingi pengurusan legalitas untuk pelanggan di seluruh Indonesia. Hubungi tim kami untuk memeriksa kebutuhan berkas dan rincian biaya sebelum memesan.";
  const projects = rows("Proyek");
  if (projects.length) {
    for (const [n, label] of [
      [projects.length, "Proyek dipublikasikan"],
      [
        new Set(projects.map((x) => x.city).filter(Boolean)).size,
        "Kota dalam portofolio",
      ],
    ]) {
      const box = document.createElement("div");
      box.innerHTML = "<strong>0</strong>" + label;
      $("#numbers").append(box);
      new IntersectionObserver(([entry], io) => {
        if (!entry.isIntersecting) return;
        io.disconnect();
        const start = performance.now();
        function frame(t) {
          const f = matchMedia("(prefers-reduced-motion: reduce)").matches
            ? 1
            : Math.min(1, (t - start) / 750);
          box.firstChild.textContent = Math.round(n * f);
          if (f < 1) requestAnimationFrame(frame);
        }
        requestAnimationFrame(frame);
      }).observe(box);
    }
  }
  const card = (x) =>
    `<a class="svc" href="/info/${x.id}">${photo(x)}<h3>${esc(x.title)}</h3><p>${esc(x.result.slice(0, 140))}</p><strong>Baca selengkapnya →</strong></a>`;
  $(".edu-grid").insertAdjacentHTML(
    "afterbegin",
    rows("Artikel").map(card).join(""),
  );
  if (rows("Testimoni").length) {
    $("#voices").hidden = false;
    $("#voices .svc-grid").innerHTML = rows("Testimoni")
      .map(
        (x) =>
          `<blockquote class="svc">${photo(x)}<p>“${esc(x.result)}”</p><strong>${esc(x.title)}</strong></blockquote>`,
      )
      .join("");
  }
  const province = $("#province");
  province.add(new Option("Pilih provinsi", ""));
  "Aceh|Sumatera Utara|Sumatera Barat|Riau|Kepulauan Riau|Jambi|Sumatera Selatan|Kepulauan Bangka Belitung|Bengkulu|Lampung|Banten|DKI Jakarta|Jawa Barat|Jawa Tengah|DI Yogyakarta|Jawa Timur|Bali|Nusa Tenggara Barat|Nusa Tenggara Timur|Kalimantan Barat|Kalimantan Tengah|Kalimantan Selatan|Kalimantan Timur|Kalimantan Utara|Sulawesi Utara|Sulawesi Tengah|Sulawesi Selatan|Sulawesi Tenggara|Gorontalo|Sulawesi Barat|Maluku|Maluku Utara|Papua|Papua Barat|Papua Selatan|Papua Tengah|Papua Pegunungan|Papua Barat Daya"
    .split("|")
    .forEach((n) => province.add(new Option(n, n)));
  navigation(province);
  province.onchange = () => {
    $("#regions").innerHTML = rows("Wilayah")
      .filter((x) =>
        province.value
          ? x.province === province.value
          : !$("#islands .active") ||
            [...province.options].some((o) => o.value === x.province),
      )
      .map(card)
      .join("");
  };
  province.onchange();
  $("#local").onclick = () => {
    if (province.value) $("#leadForm [name=city]").value = province.value;
  };
  const item = WEB.rows.find((x) => location.pathname === "/info/" + x.id);
  if (item) {
    document.getElementById("seo15")?.remove();
    $(".hero").hidden = true;
    $(".band").hidden = true;
    const story = $("#story");
    story.hidden = false;
    const s = SERVICES.find((x) => x.code === item.code);
    story.innerHTML = `<a href="/">← Beranda</a><h1>${esc(item.title)}</h1><strong>${esc([item.city, item.province, item.year].filter(Boolean).join(" · "))}</strong>${item.images
      .split(",")
      .filter(Boolean)
      .map((images) => photo({ images }))
      .join(
        "",
      )}<p>${esc(item.result)}</p><br><a class="btn gold" href="${s ? url(s) : "#kontak"}">${esc(s?.name || "Konsultasi")}</a>`;
    story.style.paddingTop = "120px";
  }
  $$(".svc").forEach((x, i) => {
    x.classList.add("reveal");
    x.style.transitionDelay = (i % 3) * 70 + "ms";
  });
  observe();
}
Promise.all(
  ["/api/public/services", "/api/public/web"].map((u) =>
    fetch(u).then((r) => r.json()),
  ),
)
  .then(([data, web]) => {
    SERVICES = data;
    WEB = web;
    BRAND.phone = web.phone;
    const hero=web.rows.find(x=>x.kind==='Beranda');
    if(hero&&location.pathname==='/'){
      $('.hero h1').textContent=hero.title;
      $('.hero .intro').textContent=hero.result;
    }
    const steps=web.rows.filter(x=>x.kind==='Alur');
    if(steps.length)ALUR.splice(0,ALUR.length,...steps.map(x=>[esc(x.title),esc(x.result)]));
    const customFaq=web.rows.some(x=>x.kind==='FAQ'&&!x.code);
    if(customFaq)FAQ.length=0;
    if(web.rows.some(x=>x.kind==='Artikel'))$('.edu-grid').replaceChildren();
    const s = data.find((x) => url(x) === location.pathname);
    if (s&&!customFaq)
      FAQ.splice(0, FAQ.length?1:0, [
        "Berapa lama proses " + esc(s.name) + "?",
        duration(s) + " setelah berkas lengkap, mengikuti jadwal instansi.",
      ]);
    web.rows
      .filter((x) => x.kind === "FAQ" && (!x.code || x.code === s?.code))
      .reverse().forEach((x) => FAQ.unshift([esc(x.title), esc(x.result)]));
    renderStatic();
    renderServices();
    if(!data.length){
      $("#planner").hidden=true;
      $("#layanan").innerHTML='<h2>Layanan belum tersedia</h2><p>Silakan hubungi tim untuk konsultasi.</p>';
      $("#leadForm").hidden=true;
    }
    if(!web.rows.some(x=>x.kind==="Proyek"))$("#karya").hidden=true;
    if (location.hash === "#extra") $("#extra").open = true;
    const target = document.getElementById(location.hash.slice(1));
    if (target)
      requestAnimationFrame(() =>
        target.scrollIntoView({ behavior: "instant" }),
      );
    observe();
  })
  .catch((e) => {
    console.error(e);
    $("#svcGrid").textContent =
      "Katalog belum dapat dimuat. Silakan hubungi admin.";
    observe();
  });
function navigation(province) {
  const map = document.createElement("div");
  map.id = "islands";
  province.parentElement.before(map);
  const all = [...province.options].slice(1);
  for (const [name, x, y, from, to] of [
    ["Sumatra", 16, 40, 0, 10],
    ["Jawa", 32, 78, 10, 16],
    ["Bali & Nusa Tenggara", 53, 94, 16, 19],
    ["Kalimantan", 42, 37, 19, 24],
    ["Sulawesi", 56, 55, 24, 30],
    ["Maluku", 71, 36, 30, 32],
    ["Papua", 89, 62, 32, 38],
  ]) {
    const btn = document.createElement("button");
    btn.textContent = name;
    btn.style.cssText = "left:" + x + "%;top:" + y + "%";
    btn.onclick = () => {
      const reset = btn.classList.contains("active");
      map
        .querySelectorAll("button")
        .forEach((b) => b.classList.remove("active"));
      if (!reset) btn.classList.add("active");
      province.replaceChildren(
        new Option(reset ? "Pilih provinsi" : name + " · pilih provinsi", ""),
        ...(reset ? all : all.slice(from, to)),
      );
      province.onchange();
      province.focus({ preventScroll: true });
    };
    map.append(btn);
  }
}

if ("IntersectionObserver" in window)
  new IntersectionObserver(([entry]) =>
    $(".chat").classList.toggle("offHero", !entry.isIntersecting),
  ).observe($(".hero"));
