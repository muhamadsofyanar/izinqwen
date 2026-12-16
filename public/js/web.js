"use strict";
PAGES.impor=async v=>{
 v.innerHTML=head('Impor Excel','Layanan, harga dan konten website · V14.1','<a class="btn ghost sm" href="/impor.html">Buka halaman terpisah</a>');
 mount14(v);
};
function decoratePortal(v) {
  const area = ROUTE.page;
  if(BOOT.user.role==="owner" && ["services","website"].includes(area))mount14(v);
  if (["dashboard", "m-home", "c-home"].includes(area)) {
    const header = v.querySelector(".page-head");
    if (header) {
      header.classList.add("welcome");
      header
        .querySelector("div")
        .insertAdjacentHTML(
          "afterbegin",
          `<small style="color:#3155dc;font-weight:bold">PIH　/　${esc(ROLE_LABEL[BOOT.user.role])}</small>`,
        );
    }
  }
  if (area === "c-documents") {
    v.querySelectorAll('a[href$="/download"]').forEach((a) => {
      const id = a.pathname.split("/")[3],
        btn = document.createElement("button");
      btn.className = "btn ghost sm";
      btn.textContent = "Verifikasi";
      a.before(btn);
      btn.onclick = async () => {
        try {
          const d = await api("/api/check/" + id);
          const qr = qrcode(0, "M");
          qr.addData(location.origin + "/app#/klien/documents/" + id);
          qr.make();
          drawer(
            "Periksa salinan digital",
            `<div class="qr"><b>${esc(d.title)} · v${d.version}</b>${qr.createSvgTag(4, 4)}<p>QR membuka pemeriksaan di portal klien. Pilih file untuk membandingkannya dengan versi terkini di PIH. Pemeriksaan ini tidak memvalidasi penerbit eksternal.</p><input type="file" id="proof"><p id="match" role="status"></p></div>`,
          );
          $("#proof").onchange = async (e) => {
            const file = e.target.files[0];
            if (!file) return;
            if (!crypto.subtle) {
              $("#match").textContent = "Gunakan HTTPS atau localhost.";
              return;
            }
            const hash = await crypto.subtle.digest(
              "SHA-256",
              await file.arrayBuffer(),
            );
            $("#match").textContent =
              Array.from(new Uint8Array(hash), (n) =>
                n.toString(16).padStart(2, "0"),
              ).join("") === d.sha
                ? "Identik dengan salinan PIH."
                : "File berbeda dari versi terkini.";
          };
        } catch (e) {
          err(e);
        }
      };
      if (ROUTE.id === id) btn.click();
    });
  }
}
async function excel() {
  if (window.ExcelJS) return;
  await new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "/vendor/exceljs.min.js";
    script.onload = resolve;
    script.onerror = () => reject(Error("Excel gagal dimuat"));
    document.head.append(script);
  });
}
PAGES.website = async (v) => {
  const d = await api("/api/web");
  const kinds = [
    "Beranda","Alur",
    "Proyek",
    "Paket",
    "Testimoni",
    "Artikel",
    "FAQ",
    "Profil",
    "SEO",
    "Wilayah",
    "Logo",
  ];
  v.innerHTML =
    head(
      "Website",
      "Kelola halaman publik dan tinjau permintaan dari website.",
      '<a href="/" target="_blank" class="btn gold sm">Buka website ↗</a>',
    ) +
    `<div class="kpis">${d.counts.map((x) => `<div class="kpi"><small>${esc(x.key)}</small><b>${x.n}</b></div>`).join("")}</div>
 <div class="card"><p>Angka menunjukkan permintaan halaman dan lead tersimpan sejak V4, termasuk kunjungan berulang.</p>
 <div class="cmsrow"><button class="btn gold sm" id="addContent">+ Konten baru</button><button class="btn ghost sm" id="template">Unduh format Excel</button><label>Khusus portofolio proyek (draf) <input type="file" id="import" accept=".xlsx"></label></div>
 <div id="editor"></div>
 <input class="cmsquery" placeholder="Cari jenis, judul, wilayah, layanan atau tahun" aria-label="Cari konten"><div id="records"></div><button class="btn ghost sm" id="nextRows">Tampilkan lagi</button></div>`;
  let limit = 20;
  function draw() {
    const q = $(".cmsquery").value.toLowerCase();
    const rows = d.rows.filter((x) =>
      [x.kind, x.title, x.code, x.city, x.province, x.year]
        .join(" ")
        .toLowerCase()
        .includes(q),
    );
    $("#records").innerHTML =
      rows
        .slice(0, limit)
        .map(
          (x) =>
            `<div class="cmsrow"><div><small>${esc(x.kind)} · ${x.published ? "Tayang" : "Draf"} · ${esc(x.code)}</small><b>${esc(x.title)}</b></div><div><button class="btn ghost sm" data-edit="${x.id}">Edit</button><button class="btn ghost sm" data-del="${x.id}">Hapus</button></div></div>`,
        )
        .join("") || "<p>Belum ada konten yang cocok.</p>";
    $("#nextRows").hidden = rows.length <= limit;
  }
  $(".cmsquery").oninput = () => {
    limit = 20;
    draw();
  };
  $("#nextRows").onclick = () => {
    limit += 20;
    draw();
  };
  draw();
  $("#records").onclick = async (e) => {
    const { edit, del } = e.target.dataset;
    if (edit) editor(d.rows.find((x) => x.id == edit));
    if (del && confirm("Hapus konten ini dari website?"))
      try {
        await api("/api/web/" + del, { method: "DELETE" });
        render();
      } catch (ex) {
        err(ex);
      }
  };
  $("#addContent").onclick = () => editor({});
  const post = (rows) => api("/api/web", { method: "POST", body: { rows } });
  function editor(x) {
    $("#editor").innerHTML = `<form id="content" class="cmsform">
   <label>Jenis<select name="kind">${kinds.map((k) => `<option>${k}</option>`).join("")}</select></label>
   <label>Layanan<select name="code"><option value="">Umum</option>${d.services.map((s) => `<option value="${esc(s.code)}">${esc(s.name)}</option>`).join("")}</select></label>
   <label>Dari pesanan selesai<select id="fromOrder"><option value="">Pilih layanan dari pesanan</option>${d.done.map((o) => `<option value="${esc(o.service)}">${esc(o.code)} · ${esc(o.service)}</option>`).join("")}</select></label>
   <label class="wide">Judul / pertanyaan / nama pemberi ulasan<input name="title" required maxlength="160"></label>
   <label class="wide">Isi / jawaban / hasil / fasilitas paket<textarea name="result" required maxlength="8000"></textarea></label>
   <label>Harga paket (Rp)<input name="price" type="number" min="0"></label>
   <label>Kota<input name="city"></label><label>Provinsi<input name="province"></label><label>Tahun<input name="year" type="number" min="1900" max="2100"></label>
   <label class="wide">Foto publik · seret pada foto untuk menutup bagian sensitif sebelum disimpan<input id="pics" type="file" accept="image/png,image/jpeg,image/webp" multiple></label>
   <div class="wide" id="canvases"></div>
   <label class="wide">Pustaka foto · Ctrl untuk memilih beberapa<select multiple name="images">${d.media.map((n) => `<option>${esc(n)}</option>`).join("")}</select></label>
   <div class="cmsrow wide" id="thumbs"></div>
   <label class="opt"><input type="checkbox" name="featured"> Unggulan</label>
   <label class="opt"><input type="checkbox" name="published"> Tayang · isi, izin publikasi dan data pribadi sudah diperiksa</label>
   <button class="btn gold">Simpan</button><button class="btn ghost" type="button" id="cancelEdit">Batal</button></form>`;
    const f = $("#content");
    for (const [k, val] of Object.entries(x)) {
      const el = f.elements.namedItem(k);
      if (!el || k === "images") continue;
      if (el.type === "checkbox") el.checked = val;
      else el.value = val;
    }
    const images = f.elements.images;
    for (const o of images.options)
      o.selected = (x.images || "").split(",").includes(o.value);
    images.onchange = () =>
      ($("#thumbs").innerHTML = Array.from(
        images.selectedOptions,
        (o) => `<img src="/media/${esc(o.value)}" alt="Foto terpilih">`,
      ).join(""));
    images.onchange();
    $("#cancelEdit").onclick = () => $("#editor").replaceChildren();
    $("#fromOrder").onchange = (e) => {
      f.elements.code.value = e.target.value;
      f.elements.kind.value = "Proyek";
      f.elements.published.checked = false;
    };
    f.scrollIntoView({ block: "center" });
    const submit = f.querySelector("button");
    $("#pics").onchange = async (e) => {
      const box = $("#canvases");
      box.replaceChildren();
      submit.disabled = true;
      try {
        for (const file of e.target.files) {
          const img = await createImageBitmap(file),
            c = document.createElement("canvas"),
            scale = Math.min(1, 1300 / Math.max(img.width, img.height));
          c.width = img.width * scale;
          c.height = img.height * scale;
          c.style = "max-width:100%;touch-action:none;cursor:crosshair";
          const ctx = c.getContext("2d");
          ctx.fillStyle = "white";
          ctx.fillRect(0, 0, c.width, c.height);
          ctx.drawImage(img, 0, 0, c.width, c.height);
          img.close();
          box.append(c);
          let start;
          const point = (e) => [
            (e.offsetX * c.width) / c.clientWidth,
            (e.offsetY * c.height) / c.clientHeight,
          ];
          c.onpointerdown = (e) => {
            start = point(e);
            c.setPointerCapture(e.pointerId);
          };
          c.onpointerup = (e) => {
            if (start) {
              const [a, b] = point(e);
              ctx.fillStyle = "#111b35";
              ctx.fillRect(...start, a - start[0], b - start[1]);
              start = null;
            }
          };
        }
      } catch (ex) {
        err(ex);
      } finally {
        submit.disabled = false;
      }
    };
    f.onsubmit = async (e) => {
      e.preventDefault();
      submit.disabled = true;
      try {
        const data = Object.fromEntries(new FormData(f));
        data.id = x.id;
        const names = Array.from(images.selectedOptions, (o) => o.value);
        for (const c of f.querySelectorAll("canvas")) {
          const upload = await api("/api/web/media", {
            method: "POST",
            body: { data: c.toDataURL("image/jpeg", 0.83).split(",")[1] },
          });
          names.push(upload.name);
        }
        data.images = names.join(",");
        await post([data]);
        ok("Konten tersimpan");
        render();
      } catch (ex) {
        err(ex);
      } finally {
        submit.disabled = false;
      }
    };
  }
  const cols = ["code", "title", "city", "province", "year", "result"];
  $("#template").onclick = async () => {
    await excel();
    const book = new ExcelJS.Workbook(),
      sheet = book.addWorksheet("Proyek");
    sheet.addRow(cols);
    sheet.columns.forEach((c) => (c.width = 24));
    const keys = book.addWorksheet("Layanan");
    d.services.forEach((s) => keys.addRow([s.code, s.name]));
    keys.getColumn(2).width = 48;
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([await book.xlsx.writeBuffer()]));
    a.download = "Portofolio-PIH.xlsx";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 3000);
  };
  $("#import").onchange = async (e) => {
    try {
      const file = e.target.files[0];
      if (!file) return;
      if (file.size > 4000000) throw Error("Ukuran maksimum 4 MB");
      await excel();
      const book = new ExcelJS.Workbook();
      await book.xlsx.load(await file.arrayBuffer());
      const rows = [],
        sheet = book.worksheets[0];
      if (cols.some((k, i) => sheet.getCell(1, i + 1).text !== k))
        throw Error("Gunakan format Excel PIH.");
      sheet.eachRow((r, n) => {
        if (n > 1)
          rows.push({
            kind: "Proyek",
            ...Object.fromEntries(
              cols.map((k, i) => [k, r.getCell(i + 1).text]),
            ),
          });
      });
      if (
        rows.length &&
        confirm("Impor " + rows.length + " proyek sebagai draf?")
      ) {
        await post(rows);
        ok("Impor selesai");
        render();
      }
    } catch (ex) {
      err(ex);
    }
  };
};
