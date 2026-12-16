"use strict";
const groups = [
  [
    "Pendirian usaha",
    "PT, CV, firma dan lainnya",
    "PT PTP PMA CV FIRMA PERDATA",
    "M4 21V4h11v17M15 10h5v11M2 21h20M8 8h3M8 12h3M8 16h3",
  ],
  [
    "Yayasan & organisasi",
    "Yayasan, perkumpulan, koperasi",
    "YYS PERKUMPULAN KOPERASI",
    "M16 21v-2a5 5 0 0 0-5-5H7a5 5 0 0 0-5 5v2M13 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M17 4a4 4 0 0 1 0 7M18 15q4 1 4 6",
  ],
  [
    "Perizinan usaha",
    "NIB, OSS, PKP dan izin lain",
    "NIB PKP LAIN NPWP",
    "M5 3h10l4 4v14H5zM14 3v5h5M8 14l3 3 5-6",
  ],
  [
    "Perubahan & pembubaran",
    "Perubahan akta, RUPS, penutupan",
    "AD RUPS BUBAR UBH",
    "M4 11a8 8 0 0 1 14-5l2 2M20 3v5h-5M20 13a8 8 0 0 1-14 5l-2-2M4 21v-5h5",
  ],
  [
    "Merek & perjanjian",
    "Merek dan perjanjian perkawinan",
    "MEREK PRENUP",
    "M12 2l9 4v6q-1 7-9 10-8-3-9-10V6zM8 12l3 3 5-6",
  ],
  [
    "Layanan pendukung",
    "Kantor virtual, laporan, identitas merek",
    "VO LAPORAN BRAND DOM",
    "M3 7h18v13H3zM8 7V4h8v3M3 12q9 4 18 0M12 13v3",
  ],
];
const familyKey = (s) => s.code.replace(/^SVC-/, "").replace(/-\d+$/, "");
const groupOf = (s) => {
  const i = groups.findIndex((g) => g[2].split(" ").includes(familyKey(s)));
  return i < 0 ? 5 : i;
};
const hints = {
  PT: "Badan usaha dengan kepemilikan saham.",
  PTP: "Untuk pemilik tunggal usaha mikro atau kecil.",
  PMA: "Untuk usaha dengan penanaman modal asing.",
  CV: "Usaha bersama sekutu aktif dan pasif.",
  YYS: "Untuk kegiatan sosial, keagamaan atau kemanusiaan.",
  NIB: "Pendaftaran identitas usaha melalui OSS.",
  MEREK: "Pilih kategori pemohon dan jumlah kelas merek.",
  VO: "Pilih lokasi kantor virtual dan masa sewa.",
  AD: "Perbarui anggaran dasar PT atau CV.",
  PKP: "Konsultasikan kesiapan dokumen pengukuhan.",
  RUPS: "Koordinasi kebutuhan rapat pemegang saham.",
  BUBAR: "Konsultasikan tahapan penutupan perusahaan.",
  BRAND: "Diskusikan kebutuhan identitas visual usaha.",
  LAPORAN: "Tentukan periode dan kebutuhan laporan keuangan.",
  PRENUP: "Konsultasi penyusunan perjanjian perkawinan.",
  LAIN: "Sampaikan jenis izin dan lokasi kegiatan.",
};
function packageText(s) {
  const extras = [];
  if (/\+ izin/i.test(s.name)) extras.push("pendampingan izin");
  if (/\+ virtual office/i.test(s.name)) extras.push("kantor virtual");
  return (
    (hints[familyKey(s)] || s.description) +
    (extras.length ? " Termasuk " + extras.join(" dan ") + "." : "")
  );
}
function discovery() {
  const all = families(),
    input = $("#lookup"),
    panel = $("#questions"),
    grid = $("#svcGrid"),
    toggle = $("#showAll");
  const top = (WEB.featured || [])
    .map((code) => all.find((s) => variants(s).some((x) => x.code === code)))
    .filter(Boolean);
  const popular = [...new Set([...top, ...all])].slice(0, 6);
  const clean = (t) =>
    t
      .toLowerCase()
      .replace(
        /\b(bikin|membuat|buat|mendirikan|pendirian|daftarkan|daftar|ngurus|urus|jasa|pengurusan|mengurus|saya|mau|ingin|izin usaha untuk)\b/g,
        " ",
      )
      .replace(/[^a-z0-9]+/g, " ")
      .trim();
  let mode = "home";
  function draw(items, title, state) {
    mode = state;
    $("#resultTitle").textContent = title;
    toggle.textContent =
      state === "home" ? "Lihat semua layanan →" : "Kembali ke populer";
    $$("#groups button").forEach((b, i) =>
      b.setAttribute("aria-pressed", String(i === state)),
    );
    grid.innerHTML =
      items
        .map((s) => {
          const prices = variants(s)
            .filter((x) => x.price != null)
            .map((x) => x.price);
          const cost = prices.length
            ? (prices.length > 1 || s.rate_note === "Mulai dari"
                ? "Mulai "
                : "") + amount(Math.min(...prices))
            : "Sesuai penawaran";
          return `<a class="choice" href="${url(s)}"><span class="choiceTop">${variants(s).length} paket <span>↗</span></span><h3>${esc(s.category)}</h3><p>${esc(hints[familyKey(s)] || s.description)}</p><b>${cost}</b></a>`;
        })
        .join("") ||
      `<p>Belum menemukan layanan yang sesuai? <a class="helpLink" href="${waLink("Halo PIH, saya ingin bertanya tentang " + input.value)}">Tanya admin</a></p>`;
  }
  function reset() {
    input.value = "";
    panel.hidden = true;
    $("#guide").setAttribute("aria-expanded", "false");
  }
  function reveal() {
    if (innerWidth < 800) $("#resultTitle").scrollIntoView({ block: "start" });
  }
  function home() {
    reset();
    draw(popular, "Layanan populer", "home");
  }
  $("#groups").innerHTML = groups
    .map(
      ([label, sub, keys, path]) =>
        `<button type="button"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg><span><b>${label}</b><small>${sub}</small></span></button>`,
    )
    .join("");
  $$("#groups button").forEach(
    (b, i) =>
      (b.onclick = () => {
        if (mode === i) return home();
        reset();
        draw(
          all.filter((s) => groupOf(s) === i),
          groups[i][0],
          i,
        );
        reveal();
      }),
  );
  toggle.onclick = () => {
    if (mode !== "home") return home();
    reset();
    draw(all, "Semua layanan", "all");
  };
  input.oninput = () => {
    panel.hidden = true;
    $("#guide").setAttribute("aria-expanded", "false");
    const query = clean(input.value)
      .replace(/merk\b/g, "merek")
      .replace(/kantor virtual/g, "virtual office")
      .replace(/tutup perusahaan/g, "pembubaran");
    if (!query) {
      if (!input.value.trim()) return home();
      draw(popular, "Layanan populer", "home");
      return;
    }
    const results = all.filter((s) => {
      if (
        /\b(bikin|buat|mendirikan|pendirian|membuat)\b/i.test(input.value) &&
        /^(pt|cv)\b/.test(query) &&
        groupOf(s) !== 0
      )
        return false;
      const tokens = clean(
        [s.category, ...variants(s).map((x) => x.name), familyKey(s)].join(" "),
      ).split(" ");
      return query
        .split(" ")
        .every((word) =>
          tokens.some((t) =>
            word.length <= 2 ? t === word : t.startsWith(word),
          ),
        );
    });
    draw(results, "Hasil pencarian · " + results.length, "search");
  };
  input.onkeydown = (e) => {
    if (e.key === "Enter") {
      if (grid.children.length === 1 && grid.firstElementChild.matches("a"))
        grid.firstElementChild.click();
      else reveal();
    }
    if (e.key === "Escape") home();
  };
  const choices = [
    [
      "Apa yang ingin Anda lakukan?",
      ["Memulai usaha", 1],
      ["Mengurus izin", "NIB PKP LAIN"],
      ["Mengubah atau menutup usaha", "AD RUPS BUBAR UBH"],
      ["Mendaftarkan merek", "MEREK"],
      ["Mendirikan organisasi", "YYS KOPERASI PERKUMPULAN"],
      ["Mencari layanan pendukung", "VO LAPORAN BRAND PRENUP"],
    ],
    [
      "Bagaimana usaha Anda dijalankan?",
      ["Sendiri, skala mikro atau kecil", "PTP"],
      ["Bersama rekan", "PT CV"],
      ["Dengan modal asing", "PMA"],
      ["Belum yakin", "PT CV PTP"],
    ],
  ];
  function ask(i) {
    const [title, ...options] = choices[i];
    panel.innerHTML =
      "<h3>" +
      title +
      "</h3>" +
      options.map(([label]) => "<button>" + label + "</button>").join("") +
      (i ? "<button>Kembali</button>" : "");
    panel.querySelectorAll("button").forEach(
      (b, n) =>
        (b.onclick = () => {
          const value = options[n]?.[1];
          if (!value) return ask(0);
          if (typeof value === "number") return ask(value);
          draw(
            all.filter((s) => value.split(" ").includes(familyKey(s))),
            "Rekomendasi awal",
            "guide",
          );
          panel.innerHTML =
            '<p>Pilihan awal ini dapat Anda diskusikan dengan admin. <button>Ulangi</button> <a class="helpLink" href="' +
            waLink("Halo PIH, saya ingin konsultasi pilihan layanan.") +
            '">Tanya admin ↗</a></p>';
          $("button", panel).onclick = () => ask(0);
          reveal();
        }),
    );
  }
  $("#guide").onclick = () => {
    if (!panel.hidden) return home();
    home();
    panel.hidden = false;
    $("#guide").setAttribute("aria-expanded", "true");
    ask(0);
    panel.scrollIntoView({ block: "nearest" });
  };
  home();
}
document.addEventListener("DOMContentLoaded", async () => {
  const dock = document.querySelector(".dock");
  const paths = [
    "M3 10l9-8 9 8v11h-6v-8H9v8H3z",
    "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z",
    "M5 4h14v17H5zM9 9h6M9 13h6M9 17h3",
    "M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M4 21a8 8 0 1 1 16 0",
  ];
  [...dock.children].forEach((a, i) =>
    a.insertAdjacentHTML(
      "afterbegin",
      '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' +
        paths[i] +
        '"/></svg>',
    ),
  );
  if (innerWidth < 600)
    document.querySelector("#lookup").placeholder =
      "Bikin PT, daftar merek, urus NIB";
  const mark = () => {
    dock.dataset.active =
      location.pathname.startsWith("/layanan/") || location.hash === "#layanan"
        ? "service"
        : "home";
  };
  mark();
  window.addEventListener("hashchange", mark);
  document.addEventListener("click", (e) => {
    if (e.target.closest('a[href="#extra"]'))
      document.querySelector("#extra").open = true;
  });
  try {
    const { user } = await (await fetch("/api/me")).json();
    if (!user) return;
    const area = ["klien", "mitra"].includes(user.role) ? user.role : "admin";
    document
      .querySelectorAll("[data-orders]")
      .forEach((a) => (a.href = "/app#/" + area + "/orders"));
    document.querySelector("[data-account]").href = "/app";
  } catch {}
});
