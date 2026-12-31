(() => {
  const PAGE_SIZE = 8;

  const MONTHS_ID = [
    "Jan", "Feb", "Mar", "Apr", "Mei", "Jun",
    "Jul", "Agu", "Sep", "Okt", "Nov", "Des",
  ];

  const PAGE_TITLES = {
    dashboard: "Dashboard",
    stok: "Stok Barang",
    riwayat: "Riwayat",
  };

  const PERIOD_SUB = {
    today: "hari ini",
    "7d": "7 hari terakhir",
    "30d": "30 hari terakhir",
  };

  const state = {
    page: "dashboard",
    dashRange: "today",
    riwayatRange: "today",
    riwayatTipe: "all",
    stokQuery: "",
    riwayatQuery: "",
    stokPage: 1,
    riwayatPage: 1,
    barangList: [],
    stokRendered: [],
    riwayatList: [],
    exportFormat: "csv",
    exportRange: "today",
    confirmAction: null,
  };

  let chartKeluar = null;
  let chartMasuk = null;
  let toastTimer = null;
  let stokSearchTimer = null;
  let riwayatSearchTimer = null;

  // === HELPER ===
  const $ = (id) => document.getElementById(id);

  function escapeHtml(val) {
    return String(val ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function chevronSvg(cls = "") {
    return `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"></polyline></svg>`;
  }

  function checkSvg(cls = "") {
    return `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>`;
  }

  function formatNumber(num) {
    return Number(num || 0).toLocaleString("id-ID");
  }

  function formatRupiah(num) {
    return "Rp " + formatNumber(num);
  }

  function formatDateTime(str) {
    if (!str) return "—";
    const m = String(str).match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/);
    if (!m) return escapeHtml(str);
    const day = parseInt(m[3], 10);
    const month = MONTHS_ID[parseInt(m[2], 10) - 1] || m[2];
    return `${day} ${month} ${m[1]}, ${m[4]}.${m[5]}`;
  }

  function showToast(message, isError = false) {
    const el = $("toast");
    el.textContent = message;
    el.className = isError ? "show error" : "show";
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      el.classList.remove("show");
    }, 2800);
  }

  async function apiFetch(url, options = {}) {
    const res = await fetch(url, {
      headers: { "Content-Type": "application/json", ...(options.headers || {}) },
      ...options,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || "Terjadi kesalahan pada server.");
    }
    return data;
  }

  function openModal(id) {
    closeAllCustomSelects();
    const el = $(id);
    if (el && !el.open) el.showModal();
  }

  function closeModal(id) {
    closeAllCustomSelects();
    const el = $(id);
    if (el && el.open) el.close();
  }

  function setMenuOpen(open) {
    if (open) closeAllCustomSelects();
    document.body.classList.toggle("menu-open", open);
  }

  // === CUSTOM DROPDOWN ===
  function closeAllCustomSelects(except = null) {
    let closedAny = false;
    document.querySelectorAll(".csel.open").forEach((wrap) => {
      if (wrap === except) return;
      wrap.classList.remove("open");
      closedAny = true;
    });
    return closedAny;
  }

  function updateCustomSelect(select) {
    if (!select || !select._csel) return;
    const { labelEl, menuEl } = select._csel;
    const selectedOpt = select.options[select.selectedIndex] || select.options[0];
    labelEl.textContent = selectedOpt ? selectedOpt.textContent : "Pilih...";

    menuEl.querySelectorAll(".csel-opt").forEach((btn) => {
      btn.classList.toggle("is-selected", btn.dataset.value === select.value);
    });
  }

  function refreshCustomSelect(select) {
    if (!select || !select._csel) return;
    const { menuEl, trigger } = select._csel;
    const options = Array.from(select.options);

    menuEl.innerHTML = "";
    options.forEach((opt) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "csel-opt";
      btn.dataset.value = opt.value;
      btn.innerHTML = `<span>${escapeHtml(opt.textContent)}</span>${checkSvg("csel-check")}`;
      if (opt.disabled) btn.disabled = true;

      btn.addEventListener("click", () => {
        if (opt.disabled) return;
        const changed = select.value !== opt.value;
        select.value = opt.value;
        updateCustomSelect(select);
        closeAllCustomSelects();
        trigger.focus();
        if (changed) {
          select.dispatchEvent(new Event("change", { bubbles: true }));
        }
      });

      btn.addEventListener("keydown", (e) => {
        const items = Array.from(menuEl.querySelectorAll(".csel-opt:not(:disabled)"));
        const idx = items.indexOf(btn);
        if (e.key === "ArrowDown") {
          e.preventDefault();
          const next = items[(idx + 1) % items.length];
          if (next) next.focus();
        } else if (e.key === "ArrowUp") {
          e.preventDefault();
          const prev = items[(idx - 1 + items.length) % items.length];
          if (prev) prev.focus();
        }
      });

      menuEl.appendChild(btn);
    });

    updateCustomSelect(select);
  }

  function initCustomSelect(select, variant = "toolbar") {
    if (!select || select._csel) return;

    const wrap = document.createElement("div");
    wrap.className = `csel csel-${variant}`;
    select.parentNode.insertBefore(wrap, select);
    wrap.appendChild(select);
    select.classList.add("csel-native");
    select.tabIndex = -1;

    const trigger = document.createElement("button");
    trigger.type = "button";
    trigger.className = "csel-trigger";
    trigger.innerHTML = `<span class="csel-label"></span>${chevronSvg("csel-chevron")}`;

    const menuEl = document.createElement("div");
    menuEl.className = "csel-menu";

    wrap.appendChild(trigger);
    wrap.appendChild(menuEl);

    select._csel = {
      wrap,
      trigger,
      labelEl: trigger.querySelector(".csel-label"),
      menuEl,
    };

    const toggle = (forceOpen = null) => {
      const willOpen = forceOpen !== null ? forceOpen : !wrap.classList.contains("open");
      closeAllCustomSelects(wrap);
      wrap.classList.toggle("open", willOpen);
      if (willOpen) {
        const active = menuEl.querySelector(".csel-opt.is-selected");
        if (active) active.scrollIntoView({ block: "nearest" });
      }
    };

    trigger.addEventListener("click", () => toggle());
    trigger.addEventListener("keydown", (e) => {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        toggle(true);
        const target =
          menuEl.querySelector(".csel-opt.is-selected") ||
          menuEl.querySelector(".csel-opt:not(:disabled)");
        if (target) target.focus();
      }
    });

    const parentLabel = select.closest("label");
    if (parentLabel) {
      parentLabel.addEventListener("click", (e) => {
        if (e.target.closest(".csel, small")) return;
        e.preventDefault();
        trigger.focus();
        toggle(true);
      });
    }

    select.addEventListener("change", () => updateCustomSelect(select));
    refreshCustomSelect(select);
  }

  // === PAGINATION HELPER ===
  function buildPageItems(current, total) {
    if (total <= 7) {
      return Array.from({ length: total }, (_, i) => i + 1);
    }
    const pages = [1];
    const start = Math.max(2, current - 1);
    const end = Math.min(total - 1, current + 1);
    if (start > 2) pages.push("...");
    for (let p = start; p <= end; p++) pages.push(p);
    if (end < total - 1) pages.push("...");
    pages.push(total);
    return pages;
  }

  function renderPagination(containerId, table, currentPage, totalPages) {
    const el = $(containerId);
    if (!el) return;
    if (totalPages <= 1) {
      el.innerHTML = "";
      return;
    }

    const prevDisabled = currentPage <= 1 ? " disabled" : "";
    const nextDisabled = currentPage >= totalPages ? " disabled" : "";
    const items = buildPageItems(currentPage, totalPages)
      .map((item) => {
        if (item === "...") {
          return '<span class="page-ellipsis">…</span>';
        }
        const active = item === currentPage ? " active" : "";
        return `<button class="page-btn${active}" type="button" data-page-table="${table}" data-page-target="${item}">${item}</button>`;
      })
      .join("");

    el.innerHTML = `
      <button class="page-btn" type="button" data-page-table="${table}" data-page-target="${currentPage - 1}"${prevDisabled}>Sebelumnya</button>
      ${items}
      <button class="page-btn" type="button" data-page-table="${table}" data-page-target="${currentPage + 1}"${nextDisabled}>Selanjutnya</button>
    `;
  }

  function scrollTableTop(table) {
    const card = document.querySelector(`#page-${table} .table-card`);
    if (!card) return;
    const rect = card.getBoundingClientRect();
    if (rect.top < 70) {
      window.scrollTo({
        top: Math.max(0, rect.top + window.scrollY - 80),
        behavior: "smooth",
      });
    }
  }

  // === NAVIGASI ===
  function switchPage(page) {
    state.page = page;
    $("page-title").textContent = PAGE_TITLES[page] || "Dashboard";

    document.querySelectorAll("#sidebar nav button").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.page === page);
    });
    document.querySelectorAll("main > section").forEach((sec) => {
      sec.classList.toggle("active", sec.id === `page-${page}`);
    });

    closeAllCustomSelects();
    setMenuOpen(false);

    if (page === "dashboard") loadDashboard();
    if (page === "stok") loadBarang();
    if (page === "riwayat") {
      loadRiwayat();
      refreshBarangCache();
    }
  }

  // === DASHBOARD & GRAFIK ===
  function renderCharts(chartData) {
    if (typeof Chart === "undefined") {
      const msg = '<div class="chart-fallback">Library grafik (Chart.js) gagal dimuat. Periksa koneksi internet lalu refresh halaman.</div>';
      $("chart-keluar-wrap").innerHTML = msg;
      $("chart-masuk-wrap").innerHTML = msg;
      return;
    }

    function makeOptions(isLine, isSingleDayLine = false) {
      return {
        responsive: true,
        maintainAspectRatio: false,
        layout: isLine ? { padding: { right: 12 } } : {},
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: "#111827",
            padding: 10,
            cornerRadius: 8,
            displayColors: false,
            filter: (item) => !(isSingleDayLine && item.dataIndex === 0),
          },
        },
        scales: {
          x: {
            offset: !isLine,
            grid: { color: "#eef0f4" },
            ticks: {
              color: "#6b7280",
              font: { size: 11.5 },
              maxRotation: 0,
              autoSkip: true,
            },
            border: { color: "#e5e7eb" },
          },
          y: {
            beginAtZero: true,
            grid: { color: "#eef0f4" },
            ticks: { color: "#6b7280", font: { size: 11.5 }, precision: 0 },
            border: { display: false },
          },
        },
      };
    }

    if (chartKeluar) chartKeluar.destroy();
    if (chartMasuk) chartMasuk.destroy();

    chartKeluar = new Chart($("chart-keluar").getContext("2d"), {
      type: "bar",
      data: {
        labels: chartData.labels,
        datasets: [
          {
            label: "Barang Keluar",
            data: chartData.keluar,
            backgroundColor: "#5b63f5",
            hoverBackgroundColor: "#4951e2",
            borderRadius: { topLeft: 6, topRight: 6 },
            maxBarThickness: 54,
            barPercentage: 0.72,
          },
        ],
      },
      options: makeOptions(false),
    });

    const isSingleDay = chartData.labels.length === 1;
    const lineLabels = isSingleDay ? ["", chartData.labels[0]] : chartData.labels;
    const lineValues = isSingleDay ? [0, chartData.masuk[0] ?? 0] : chartData.masuk;

    chartMasuk = new Chart($("chart-masuk").getContext("2d"), {
      type: "line",
      data: {
        labels: lineLabels,
        datasets: [
          {
            label: "Barang Masuk",
            data: lineValues,
            borderColor: "#5b63f5",
            backgroundColor: "rgba(91, 99, 245, 0.14)",
            borderWidth: 2.5,
            fill: true,
            tension: 0,
            pointRadius: isSingleDay ? [0, 3.5] : 3.5,
            pointHoverRadius: isSingleDay ? [0, 5] : 5,
            pointBackgroundColor: "#ffffff",
            pointBorderColor: "#5b63f5",
            pointBorderWidth: 2,
          },
        ],
      },
      options: makeOptions(true, isSingleDay),
    });
  }

  async function loadDashboard() {
    try {
      const data = await apiFetch(`/api/dashboard?range=${encodeURIComponent(state.dashRange)}`);
      const s = data.summary;
      $("kpi-total-stok").textContent = formatNumber(s.total_stok);
      $("kpi-barang-keluar").textContent = formatNumber(s.barang_keluar);
      $("kpi-keluar-sub").textContent = data.periode_label;
      $("kpi-stok-menipis").textContent = formatNumber(s.stok_menipis);
      $("kpi-total-nilai").textContent = formatRupiah(s.total_nilai);

      const sub = PERIOD_SUB[state.dashRange] || "hari ini";
      $("chart-keluar-sub").textContent = sub;
      $("chart-masuk-sub").textContent = sub;

      renderCharts(data.chart);
    } catch (err) {
      showToast(err.message, true);
    }
  }

  // === STOK BARANG (CRUD) ===
  async function refreshBarangCache() {
    try {
      const res = await apiFetch("/api/barang");
      state.barangList = res.data || [];
    } catch {
      // error ditangani saat halaman/modal membutuhkan
    }
  }

  function renderBarangTable() {
    const tbody = $("stok-tbody");
    const rows = state.stokRendered;
    const total = rows.length;

    if (total === 0) {
      $("stok-count").textContent = "0 barang";
      renderPagination("stok-pagination", "stok", 1, 1);
      tbody.innerHTML = '<tr><td colspan="7" class="empty-cell">Belum ada data barang yang cocok.</td></tr>';
      return;
    }

    const totalPages = Math.ceil(total / PAGE_SIZE);
    state.stokPage = Math.min(Math.max(1, state.stokPage), totalPages);
    const startIdx = (state.stokPage - 1) * PAGE_SIZE;
    const pageRows = rows.slice(startIdx, startIdx + PAGE_SIZE);
    const endIdx = startIdx + pageRows.length;

    $("stok-count").textContent =
      total > PAGE_SIZE
        ? `Menampilkan ${startIdx + 1}–${endIdx} dari ${total} barang`
        : `${total} barang`;

    tbody.innerHTML = pageRows
      .map((r) => {
        const statusCls = r.status === "Habis" ? "badge-habis" : r.status === "Menipis" ? "badge-menipis" : "badge-aman";
        return `
          <tr>
            <td class="is-primary" data-label="Nama Barang">
              <div class="acc-head-text">
                <strong>${escapeHtml(r.nama_barang)}</strong>
                <span class="acc-meta">Stok ${formatNumber(r.stok)} &middot; ${escapeHtml(r.status)}</span>
              </div>
              <button class="acc-toggle" type="button">${chevronSvg()}</button>
            </td>
            <td class="num" data-label="Stok">${formatNumber(r.stok)}</td>
            <td class="num" data-label="Harga">${formatRupiah(r.harga)}</td>
            <td class="num" data-label="Nilai Stok">${formatRupiah(r.nilai)}</td>
            <td data-label="Status"><span class="badge ${statusCls}">${escapeHtml(r.status)}</span></td>
            <td class="text-muted nowrap" data-label="Diperbarui">${formatDateTime(r.updated_at)}</td>
            <td class="actions-col" data-label="Aksi">
              <button class="btn-link" data-action="edit-barang" data-id="${r.id}" type="button">Edit</button>
              <button class="btn-link btn-link-danger" data-action="delete-barang" data-id="${r.id}" type="button">Hapus</button>
            </td>
          </tr>
        `;
      })
      .join("");

    renderPagination("stok-pagination", "stok", state.stokPage, totalPages);
  }

  async function loadBarang() {
    const tbody = $("stok-tbody");
    tbody.innerHTML = '<tr><td colspan="7" class="empty-cell">Memuat data barang...</td></tr>';
    try {
      const url = `/api/barang?q=${encodeURIComponent(state.stokQuery)}`;
      const res = await apiFetch(url);
      const rows = res.data || [];
      if (!state.stokQuery) state.barangList = rows;
      state.stokRendered = rows;
      renderBarangTable();
    } catch (err) {
      $("stok-count").textContent = "0 barang";
      renderPagination("stok-pagination", "stok", 1, 1);
      tbody.innerHTML = `<tr><td colspan="7" class="empty-cell">${escapeHtml(err.message)}</td></tr>`;
    }
  }

  function openAddBarang() {
    $("modal-barang-title").textContent = "Tambah Barang";
    $("barang-id").value = "";
    $("barang-nama").value = "";
    $("barang-stok").value = "";
    $("barang-harga").value = "";
    $("barang-error").textContent = "";
    openModal("modal-barang");
    $("barang-nama").focus();
  }

  function openEditBarang(id) {
    const item = state.stokRendered.find((b) => b.id === id);
    if (!item) return;
    $("modal-barang-title").textContent = "Edit Barang";
    $("barang-id").value = String(item.id);
    $("barang-nama").value = item.nama_barang;
    $("barang-stok").value = String(item.stok);
    $("barang-harga").value = String(item.harga);
    $("barang-error").textContent = "";
    openModal("modal-barang");
    $("barang-nama").focus();
  }

  async function submitBarang(e) {
    e.preventDefault();
    const errEl = $("barang-error");
    errEl.textContent = "";

    const id = $("barang-id").value;
    const nama = $("barang-nama").value.trim();
    const stokRaw = $("barang-stok").value.trim();
    const hargaRaw = $("barang-harga").value.trim();

    if (!nama) {
      errEl.textContent = "Nama barang wajib diisi.";
      return;
    }
    if (nama.length > 100) {
      errEl.textContent = "Nama barang maksimal 100 karakter.";
      return;
    }
    if (!/^\d+$/.test(stokRaw)) {
      errEl.textContent = "Stok wajib berupa angka bulat minimal 0.";
      return;
    }
    if (!/^\d+$/.test(hargaRaw)) {
      errEl.textContent = "Harga wajib berupa angka bulat minimal 0.";
      return;
    }
    const stok = Number(stokRaw);
    const harga = Number(hargaRaw);

    const btn = $("btn-save-barang");
    btn.disabled = true;
    try {
      const payload = { nama_barang: nama, stok, harga };
      if (id) {
        await apiFetch(`/api/barang/${id}`, { method: "PUT", body: JSON.stringify(payload) });
        showToast("Data barang berhasil diperbarui.");
      } else {
        await apiFetch("/api/barang", { method: "POST", body: JSON.stringify(payload) });
        showToast("Barang baru berhasil ditambahkan.");
      }
      closeModal("modal-barang");
      state.stokPage = 1;
      await loadBarang();
      if (state.stokQuery) await refreshBarangCache();
    } catch (err) {
      errEl.textContent = err.message;
    } finally {
      btn.disabled = false;
    }
  }

  function promptDeleteBarang(id) {
    const item = state.stokRendered.find((b) => b.id === id);
    if (!item) return;
    $("confirm-title").textContent = "Hapus Barang";
    $("confirm-message").textContent = `Hapus "${item.nama_barang}"? Semua riwayat transaksi barang ini juga akan terhapus.`;
    $("confirm-error").textContent = "";
    const okBtn = $("btn-confirm-ok");
    okBtn.textContent = "Ya, Hapus";
    okBtn.classList.remove("is-warning");
    state.confirmAction = async () => {
      await apiFetch(`/api/barang/${id}`, { method: "DELETE" });
      showToast("Barang berhasil dihapus.");
      await loadBarang();
      if (state.stokQuery) await refreshBarangCache();
    };
    openModal("modal-confirm");
  }

  // === RIWAYAT ===
  function renderRiwayatTable() {
    const tbody = $("riwayat-tbody");
    const rows = state.riwayatList;
    const total = rows.length;

    if (total === 0) {
      $("riwayat-count").textContent = "0 transaksi";
      renderPagination("riwayat-pagination", "riwayat", 1, 1);
      tbody.innerHTML = '<tr><td colspan="6" class="empty-cell">Belum ada riwayat pada filter ini.</td></tr>';
      return;
    }

    const totalPages = Math.ceil(total / PAGE_SIZE);
    state.riwayatPage = Math.min(Math.max(1, state.riwayatPage), totalPages);
    const startIdx = (state.riwayatPage - 1) * PAGE_SIZE;
    const pageRows = rows.slice(startIdx, startIdx + PAGE_SIZE);
    const endIdx = startIdx + pageRows.length;

    $("riwayat-count").textContent =
      total > PAGE_SIZE
        ? `Menampilkan ${startIdx + 1}–${endIdx} dari ${total} transaksi`
        : `${total} transaksi`;

    tbody.innerHTML = pageRows
      .map((r) => {
        const isMasuk = r.tipe === "masuk";
        const badgeCls = isMasuk ? "badge-masuk" : "badge-keluar";
        const label = isMasuk ? "Masuk" : "Keluar";
        const sign = isMasuk ? "+" : "-";
        return `
          <tr>
            <td class="text-muted nowrap" data-label="Tanggal">${formatDateTime(r.tanggal)}</td>
            <td class="is-primary" data-label="Nama Barang">
              <div class="acc-head-text">
                <strong>${escapeHtml(r.nama_barang)}</strong>
                <span class="acc-meta">${label} ${sign}${formatNumber(r.jumlah)} &middot; ${formatDateTime(r.tanggal)}</span>
              </div>
              <button class="acc-toggle" type="button">${chevronSvg()}</button>
            </td>
            <td data-label="Tipe"><span class="badge ${badgeCls}">${label}</span></td>
            <td class="num" data-label="Jumlah">${sign}${formatNumber(r.jumlah)}</td>
            <td class="text-muted wrap-cell" data-label="Keterangan">${escapeHtml(r.keterangan || "—")}</td>
            <td class="actions-col" data-label="Aksi">
              <button class="btn-link btn-link-warning" data-action="cancel-riwayat" data-id="${r.id}" type="button">Batalkan</button>
              <button class="btn-link btn-link-danger" data-action="delete-riwayat" data-id="${r.id}" type="button">Hapus</button>
            </td>
          </tr>
        `;
      })
      .join("");

    renderPagination("riwayat-pagination", "riwayat", state.riwayatPage, totalPages);
  }

  async function loadRiwayat() {
    const tbody = $("riwayat-tbody");
    tbody.innerHTML = '<tr><td colspan="6" class="empty-cell">Memuat data riwayat...</td></tr>';
    try {
      const params = new URLSearchParams({
        range: state.riwayatRange,
        tipe: state.riwayatTipe,
        q: state.riwayatQuery,
      });
      const res = await apiFetch(`/api/riwayat?${params.toString()}`);
      state.riwayatList = res.data || [];
      renderRiwayatTable();
    } catch (err) {
      $("riwayat-count").textContent = "0 transaksi";
      renderPagination("riwayat-pagination", "riwayat", 1, 1);
      tbody.innerHTML = `<tr><td colspan="6" class="empty-cell">${escapeHtml(err.message)}</td></tr>`;
    }
  }

  function updateStokHint() {
    const select = $("riwayat-barang");
    const selected = state.barangList.find((b) => String(b.id) === select.value);
    $("riwayat-stok-hint").textContent = selected
      ? `Stok saat ini: ${formatNumber(selected.stok)}`
      : "";
  }

  async function openAddRiwayat() {
    $("riwayat-error").textContent = "";
    $("riwayat-jumlah").value = "";
    $("riwayat-keterangan").value = "";
    setRiwayatTipe("keluar");

    try {
      const res = await apiFetch("/api/barang");
      state.barangList = res.data || [];
    } catch (err) {
      showToast(err.message, true);
      return;
    }

    const select = $("riwayat-barang");
    if (state.barangList.length === 0) {
      showToast("Tambahkan barang terlebih dahulu di menu Stok Barang.", true);
      return;
    }

    select.innerHTML = state.barangList
      .map((b) => `<option value="${b.id}">${escapeHtml(b.nama_barang)} (stok: ${formatNumber(b.stok)})</option>`)
      .join("");
    refreshCustomSelect(select);
    updateStokHint();
    openModal("modal-riwayat");
    $("riwayat-jumlah").focus();
  }

  function setRiwayatTipe(tipe) {
    $("riwayat-tipe-val").value = tipe;
    document.querySelectorAll(".segmented button").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.tipe === tipe);
    });
  }

  async function submitRiwayat(e) {
    e.preventDefault();
    const errEl = $("riwayat-error");
    errEl.textContent = "";

    const barang_id = Number($("riwayat-barang").value);
    const tipe = $("riwayat-tipe-val").value;
    const jumlahRaw = $("riwayat-jumlah").value.trim();
    const keterangan = $("riwayat-keterangan").value.trim();

    if (!barang_id) {
      errEl.textContent = "Pilih barang terlebih dahulu.";
      return;
    }
    if (!/^\d+$/.test(jumlahRaw) || Number(jumlahRaw) < 1) {
      errEl.textContent = "Jumlah wajib berupa angka bulat minimal 1.";
      return;
    }
    const jumlah = Number(jumlahRaw);

    const btn = $("btn-save-riwayat");
    btn.disabled = true;
    try {
      await apiFetch("/api/riwayat", {
        method: "POST",
        body: JSON.stringify({ barang_id, tipe, jumlah, keterangan }),
      });
      closeModal("modal-riwayat");
      showToast("Transaksi berhasil dicatat.");
      state.riwayatPage = 1;
      await Promise.all([loadRiwayat(), refreshBarangCache()]);
    } catch (err) {
      errEl.textContent = err.message;
    } finally {
      btn.disabled = false;
    }
  }

  function promptCancelRiwayat(id) {
    const item = state.riwayatList.find((r) => r.id === id);
    if (!item) return;
    const isMasuk = item.tipe === "masuk";
    const efekStok = isMasuk
      ? `dikurangi ${formatNumber(item.jumlah)}`
      : `ditambah ${formatNumber(item.jumlah)}`;
    $("confirm-title").textContent = "Batalkan Transaksi";
    $("confirm-message").textContent = `Batalkan transaksi ${item.tipe} "${item.nama_barang}"? Stok barang akan ${efekStok} (kembali ke kondisi sebelumnya).`;
    $("confirm-error").textContent = "";
    const okBtn = $("btn-confirm-ok");
    okBtn.textContent = "Ya, Batalkan";
    okBtn.classList.add("is-warning");
    state.confirmAction = async () => {
      await apiFetch(`/api/riwayat/${id}?restore=1`, { method: "DELETE" });
      showToast("Transaksi dibatalkan dan stok dikembalikan.");
      await Promise.all([loadRiwayat(), refreshBarangCache()]);
    };
    openModal("modal-confirm");
  }

  function promptDeleteRiwayat(id) {
    const item = state.riwayatList.find((r) => r.id === id);
    if (!item) return;
    $("confirm-title").textContent = "Hapus Catatan Riwayat";
    $("confirm-message").textContent = `Hapus catatan ${item.tipe} "${item.nama_barang}" sejumlah ${formatNumber(item.jumlah)}? Stok barang TIDAK akan berubah.`;
    $("confirm-error").textContent = "";
    const okBtn = $("btn-confirm-ok");
    okBtn.textContent = "Ya, Hapus";
    okBtn.classList.remove("is-warning");
    state.confirmAction = async () => {
      await apiFetch(`/api/riwayat/${id}?restore=0`, { method: "DELETE" });
      showToast("Catatan riwayat dihapus tanpa mengubah stok.");
      await loadRiwayat();
    };
    openModal("modal-confirm");
  }

  // === EXPORT DATA (CSV / JSON) ===
  function openExportModal() {
    $("export-error").textContent = "";

    const scopeInfo = {
      dashboard: {
        label: "Dashboard (Stok Barang & Riwayat)",
        note: "File CSV berisi 2 bagian (Data Stok lalu Riwayat). Data stok difilter berdasarkan waktu terakhir diperbarui.",
        defaultRange: state.dashRange,
      },
      stok: {
        label: "Data Stok Barang",
        note: "Data stok difilter berdasarkan waktu terakhir diperbarui.",
        defaultRange: "all",
      },
      riwayat: {
        label: "Riwayat Transaksi",
        note: "Data riwayat difilter berdasarkan tanggal transaksi.",
        defaultRange: state.riwayatRange,
      },
    }[state.page];

    $("export-scope-label").textContent = scopeInfo.label;
    $("export-note").textContent = scopeInfo.note;

    setExportFormat(state.exportFormat);
    setExportRange(scopeInfo.defaultRange);
    openModal("modal-export");
  }

  function setExportFormat(fmt) {
    state.exportFormat = fmt;
    document.querySelectorAll("#export-format-group button").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.format === fmt);
    });
  }

  function setExportRange(rng) {
    state.exportRange = rng;
    document.querySelectorAll("#export-range-group button").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.range === rng);
    });
  }

  async function downloadExport() {
    const errEl = $("export-error");
    errEl.textContent = "";
    const btn = $("btn-download-export");
    btn.disabled = true;
    btn.textContent = "Menyiapkan...";

    try {
      const params = new URLSearchParams({
        scope: state.page,
        format: state.exportFormat,
        range: state.exportRange,
      });
      const res = await fetch(`/api/export?${params.toString()}`);
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || "Gagal mengekspor data.");
      }

      const disposition = res.headers.get("Content-Disposition") || "";
      const match = disposition.match(/filename="([^"]+)"/);
      const filename = match ? match[1] : `gudang-saya-${state.page}.${state.exportFormat}`;

      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);

      closeModal("modal-export");
      showToast(`File ${filename} berhasil diunduh.`);
    } catch (err) {
      errEl.textContent = err.message;
    } finally {
      btn.disabled = false;
      btn.textContent = "Unduh File";
    }
  }

  // === EVENT BINDING ===
  document.addEventListener("DOMContentLoaded", () => {

    // Ubah semua <select> jadi custom dropdown yang rapi
    initCustomSelect($("riwayat-tipe"), "toolbar");
    initCustomSelect($("riwayat-barang"), "modal");

    // Sidebar nav
    document.querySelectorAll("#sidebar nav button").forEach((btn) => {
      btn.addEventListener("click", () => switchPage(btn.dataset.page));
    });

    // Menu hamburger mobile
    const btnMenu = $("btn-menu");
    const btnCloseMenu = $("btn-close-menu");
    const sidebarBackdrop = $("sidebar-backdrop");
    if (btnMenu) btnMenu.addEventListener("click", () => setMenuOpen(true));
    if (btnCloseMenu) btnCloseMenu.addEventListener("click", () => setMenuOpen(false));
    if (sidebarBackdrop) sidebarBackdrop.addEventListener("click", () => setMenuOpen(false));

    window.addEventListener("resize", () => {
      if (window.innerWidth > 768) setMenuOpen(false);
    });

    // Dashboard range pills
    document.querySelectorAll("#dash-range-group button").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.dashRange = btn.dataset.range;
        document.querySelectorAll("#dash-range-group button").forEach((b) => {
          b.classList.toggle("active", b === btn);
        });
        loadDashboard();
      });
    });

    // Riwayat range pills & tipe
    document.querySelectorAll("#riwayat-range-group button").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.riwayatRange = btn.dataset.range;
        state.riwayatPage = 1;
        document.querySelectorAll("#riwayat-range-group button").forEach((b) => {
          b.classList.toggle("active", b === btn);
        });
        loadRiwayat();
      });
    });

    $("riwayat-tipe").addEventListener("change", (e) => {
      state.riwayatTipe = e.target.value;
      state.riwayatPage = 1;
      loadRiwayat();
    });

    // Pencarian (debounce)
    $("stok-search").addEventListener("input", (e) => {
      clearTimeout(stokSearchTimer);
      stokSearchTimer = setTimeout(() => {
        state.stokQuery = e.target.value.trim();
        state.stokPage = 1;
        loadBarang();
      }, 250);
    });

    $("riwayat-search").addEventListener("input", (e) => {
      clearTimeout(riwayatSearchTimer);
      riwayatSearchTimer = setTimeout(() => {
        state.riwayatQuery = e.target.value.trim();
        state.riwayatPage = 1;
        loadRiwayat();
      }, 250);
    });

    // Tombol utama
    $("btn-add-barang").addEventListener("click", openAddBarang);
    $("btn-add-riwayat").addEventListener("click", openAddRiwayat);
    $("form-barang").addEventListener("submit", submitBarang);
    $("form-riwayat").addEventListener("submit", submitRiwayat);
    $("riwayat-barang").addEventListener("change", updateStokHint);

    // Export modal controls
    document.querySelectorAll('[data-action="open-export"]').forEach((btn) => {
      btn.addEventListener("click", openExportModal);
    });
    document.querySelectorAll("#export-format-group button").forEach((btn) => {
      btn.addEventListener("click", () => setExportFormat(btn.dataset.format));
    });
    document.querySelectorAll("#export-range-group button").forEach((btn) => {
      btn.addEventListener("click", () => setExportRange(btn.dataset.range));
    });
    $("btn-download-export").addEventListener("click", downloadExport);

    // Segmented tipe transaksi
    document.querySelectorAll(".segmented button").forEach((btn) => {
      btn.addEventListener("click", () => setRiwayatTipe(btn.dataset.tipe));
    });

    // Navigasi halaman tabel (pagination)
    document.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-page-target]");
      if (!btn || btn.disabled) return;
      const table = btn.dataset.pageTable;
      const targetPage = Number(btn.dataset.pageTarget);
      if (!Number.isInteger(targetPage) || targetPage < 1) return;

      if (table === "stok" && targetPage !== state.stokPage) {
        state.stokPage = targetPage;
        renderBarangTable();
        scrollTableTop("stok");
      } else if (table === "riwayat" && targetPage !== state.riwayatPage) {
        state.riwayatPage = targetPage;
        renderRiwayatTable();
        scrollTableTop("riwayat");
      }
    });

    // Toggle accordion kartu tabel pada layar mobile
    document.addEventListener("click", (e) => {
      if (!window.matchMedia("(max-width: 768px)").matches) return;
      if (e.target.closest("[data-action]")) return;
      const primaryCell = e.target.closest("td.is-primary");
      if (!primaryCell) return;
      const row = primaryCell.closest("tr");
      if (!row) return;
      row.classList.toggle("is-expanded");
    });

    // Delegasi aksi tabel
    document.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-action]");
      if (!btn) return;
      const action = btn.dataset.action;
      const id = Number(btn.dataset.id);
      if (action === "edit-barang") openEditBarang(id);
      if (action === "delete-barang") promptDeleteBarang(id);
      if (action === "cancel-riwayat") promptCancelRiwayat(id);
      if (action === "delete-riwayat") promptDeleteRiwayat(id);
    });

    // Tutup custom dropdown saat klik di luar
    document.addEventListener("click", (e) => {
      if (!e.target.closest(".csel")) {
        closeAllCustomSelects();
      }
    });

    // Konfirmasi hapus / batalkan
    $("btn-confirm-ok").addEventListener("click", async () => {
      if (!state.confirmAction) return;
      const btn = $("btn-confirm-ok");
      const errEl = $("confirm-error");
      errEl.textContent = "";
      btn.disabled = true;
      try {
        await state.confirmAction();
        closeModal("modal-confirm");
        state.confirmAction = null;
      } catch (err) {
        errEl.textContent = err.message;
      } finally {
        btn.disabled = false;
      }
    });

    // Tutup modal lewat tombol [data-close]
    document.querySelectorAll("[data-close]").forEach((btn) => {
      btn.addEventListener("click", () => closeModal(btn.dataset.close));
    });

    // Perilaku native <dialog>: tahan Escape jika dropdown terbuka & klik backdrop
    document.querySelectorAll("dialog").forEach((dlg) => {
      dlg.addEventListener("cancel", (e) => {
        if (closeAllCustomSelects()) {
          e.preventDefault();
        }
      });

      dlg.addEventListener("close", () => {
        closeAllCustomSelects();
        if (dlg.id === "modal-confirm") {
          state.confirmAction = null;
          $("confirm-error").textContent = "";
          const okBtn = $("btn-confirm-ok");
          okBtn.textContent = "Hapus";
          okBtn.classList.remove("is-warning");
        }
      });

      dlg.addEventListener("click", (e) => {
        if (e.target !== dlg) return;
        const rect = dlg.getBoundingClientRect();
        const isOutside =
          e.clientX < rect.left ||
          e.clientX > rect.right ||
          e.clientY < rect.top ||
          e.clientY > rect.bottom;
        if (isOutside && !(e.clientX === 0 && e.clientY === 0)) {
          closeModal(dlg.id);
        }
      });
    });

    // Escape untuk menutup dropdown / menu mobile saat di luar dialog
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        if (document.querySelector("dialog[open]")) return;
        if (closeAllCustomSelects()) return;
        setMenuOpen(false);
      }
    });

    // Muat halaman awal
    loadDashboard();
  });
})();
