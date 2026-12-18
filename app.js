// GANTI 2 BARIS INI DENGAN URL & ANON KEY DARI SUPABASE KAMU
const SUPABASE_URL = "https://tsbriomtfkwdhcmbufdf.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_a7iym8zXSK37dTWKHNsHaw_aBNW0Itk";

let sb = null;
let user = null;
let items = [];
let walletBalance = 0;
let walletMode = "in";
let currentItem = null;
let txType = "deposit";

const $ = (s) => document.querySelector(s);
const rp = (n) => new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(Number(n) || 0);
const num = (v) => Number(String(v).replace(/[^\d]/g, "")) || 0;
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, c => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#039;" }[c]));
const fallbackImg = "./icon.png";

function renderIcons() {
  if (window.lucide && typeof window.lucide.createIcons === "function") {
    window.lucide.createIcons();
  }
}

function toast(msg) {
  const t = $("#toast");
  t.textContent = msg;
  t.classList.add("show");
  setTimeout(() => t.classList.remove("show"), 2600);
}

function setMsg(txt, err = true) {
  const el = $("#authMsg");
  el.textContent = txt;
  el.style.color = err ? "#dc2626" : "#059669";
}

// Format otomatis Rupiah saat mengetik
["#wishTarget", "#txAmount", "#walletAmount"].forEach(id => {
  $(id).addEventListener("input", e => {
    const val = num(e.target.value);
    e.target.value = val ? rp(val) : "";
  });
});

// Buka & tutup pop-up modal
document.querySelectorAll("[data-close]").forEach(btn => {
  btn.addEventListener("click", () => $("#" + btn.dataset.close).close());
});

// Koneksi Supabase
function connectSupabase() {
  if (!SUPABASE_URL.startsWith("https://") || SUPABASE_URL.includes("TEMPEL_")) {
    setMsg("⚠️ Isi dulu SUPABASE_URL dan SUPABASE_ANON_KEY di file app.js!");
    return false;
  }
  if (!window.supabase) {
    setMsg("⚠️ Library Supabase gagal dimuat. Cek link script di index.html!");
    return false;
  }
  sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  return true;
}

// Login & Daftar
async function authAction(isSignup) {
  if (!sb && !connectSupabase()) return;
  const email = $("#emailInput").value.trim();
  const password = $("#passwordInput").value;
  if (!email || password.length < 6) return setMsg("Isi email valid & password minimal 6 karakter.");

  $("#loginBtn").disabled = true;
  $("#signupBtn").disabled = true;
  setMsg(isSignup ? "Membuat akun..." : "Sedang masuk...", false);

  const { data, error } = isSignup
    ? await sb.auth.signUp({ email, password })
    : await sb.auth.signInWithPassword({ email, password });

  $("#loginBtn").disabled = false;
  $("#signupBtn").disabled = false;

  if (error) return setMsg("Gagal: " + error.message);
  if (isSignup && !data.session) return setMsg("Akun dibuat! Matikan Confirm Email di Supabase lalu klik Masuk.", false);

  user = data.user;
  setMsg("");
  startApp();
}

$("#authForm").addEventListener("submit", e => { e.preventDefault(); authAction(false); });
$("#signupBtn").addEventListener("click", () => authAction(true));

async function startApp() {
  $("#authSection").classList.add("hidden");
  $("#appSection").classList.remove("hidden");
  $("#logoutBtn").classList.remove("hidden");
  renderIcons();
  await fetchData();
}

// Muat Saldo Utama & Daftar Wishlist
async function fetchData() {
  const [wishRes, walletRes] = await Promise.all([
    sb.from("wishlist_items").select("*, transactions(*)").order("created_at", { ascending: false }),
    sb.from("main_wallets").select("balance").eq("user_id", user.id).maybeSingle()
  ]);

  if (wishRes.error) return toast("Gagal memuat wishlist: " + wishRes.error.message);
  items = wishRes.data || [];
  walletBalance = walletRes.data ? Number(walletRes.data.balance || 0) : 0;
  render();
}

async function saveWalletBalance(newBalance) {
  const { error } = await sb.from("main_wallets").upsert({
    user_id: user.id,
    balance: newBalance,
    updated_at: new Date().toISOString()
  });
  if (error) throw error;
  walletBalance = newBalance;
}

function render() {
  const totalWish = items.reduce((sum, i) => sum + Number(i.current_amount || 0), 0);
  $("#walletBalance").textContent = rp(walletBalance);
  $("#totalMoney").textContent = rp(totalWish);
  $("#totalItems").textContent = `${items.length} Target`;

  $("#wishlistContainer").innerHTML = items.map(item => {
    const target = Number(item.target_amount) || 0;
    const saved = Number(item.current_amount) || 0;
    const pct = target > 0 ? Math.min(100, Math.floor((saved / target) * 100)) : 0;
    const isDone = saved >= target && target > 0;

    return `
      <div class="wish-card">
        <div class="wish-top">
          <img class="wish-img" src="${esc(item.image_url || fallbackImg)}" onerror="this.src='${fallbackImg}'" />
          <div class="wish-info">
            <div class="wish-title-row">
              <h4>${esc(item.name)}</h4>
              <span class="pct-badge ${isDone ? "done" : ""}">${isDone ? "✓ Tercapai" : pct + "%"}</span>
            </div>
            <div class="saved-txt">${rp(saved)}</div>
            <div class="target-txt">Target: ${rp(target)}</div>
          </div>
        </div>
        <div class="bar-track"><div class="bar-fill ${isDone ? "done" : ""}" style="width:${pct}%"></div></div>
        <div class="btn-row">
          <button type="button" class="btn btn-save" data-act="deposit" data-id="${item.id}">
            <i data-lucide="plus-circle"></i> Nabung
          </button>
          <button type="button" class="btn btn-withdraw" data-act="withdraw" data-id="${item.id}">
            <i data-lucide="minus-circle"></i> Tarik
          </button>
        </div>
        <div class="card-foot">
          <button type="button" class="btn-link" data-act="history" data-id="${item.id}">
            <i data-lucide="history"></i> Riwayat mutasi
          </button>
          <button type="button" class="btn-link danger" data-act="delete" data-id="${item.id}">
            <i data-lucide="trash-2"></i> Hapus
          </button>
        </div>
      </div>`;
  }).join("");

  $("#emptyBox").classList.toggle("hidden", items.length > 0);
  renderIcons();
}

// Kelola Dompet Utama (Isi / Pakai Saldo)
$("#walletInBtn").addEventListener("click", () => {
  walletMode = "in";
  $("#walletForm").reset();
  $("#walletModalTitle").innerHTML = `<i data-lucide="plus-circle"></i> Isi Saldo Pegangan`;
  $("#walletSubmitBtn").textContent = "Tambah ke Dompet Utama";
  renderIcons();
  $("#walletModal").showModal();
});

$("#walletOutBtn").addEventListener("click", () => {
  walletMode = "out";
  $("#walletForm").reset();
  $("#walletModalTitle").innerHTML = `<i data-lucide="minus-circle"></i> Pakai Saldo Pegangan`;
  $("#walletSubmitBtn").textContent = "Kurangi Saldo Utama";
  renderIcons();
  $("#walletModal").showModal();
});

$("#walletForm").addEventListener("submit", async e => {
  e.preventDefault();
  const amount = num($("#walletAmount").value);
  if (amount <= 0) return toast("Masukkan nominal lebih dari Rp 0.");
  if (walletMode === "out" && amount > walletBalance) return toast("Saldo pegangan tidak mencukupi!");

  const nextBal = walletMode === "in" ? walletBalance + amount : walletBalance - amount;
  try {
    await saveWalletBalance(nextBal);
    $("#walletModal").close();
    toast(walletMode === "in" ? "Saldo utama bertambah!" : "Pengeluaran saldo dicatat.");
    render();
  } catch (err) {
    toast("Gagal update saldo: " + err.message);
  }
});

// Tambah Wishlist Baru
$("#openAddBtn").addEventListener("click", () => { $("#addForm").reset(); $("#addModal").showModal(); });
$("#emptyAddBtn").addEventListener("click", () => $("#openAddBtn").click());

$("#addForm").addEventListener("submit", async e => {
  e.preventDefault();
  const name = $("#wishName").value.trim();
  const target = num($("#wishTarget").value);
  const img = $("#wishImg").value.trim() || null;
  if (!name || target <= 0) return toast("Isi nama & target harga dengan benar.");

  const { error } = await sb.from("wishlist_items").insert({
    user_id: user.id, name, target_amount: target, current_amount: 0, image_url: img
  });
  if (error) return toast("Gagal simpan: " + error.message);

  $("#addModal").close();
  toast("Wishlist baru ditambahkan!");
  fetchData();
});

// Aksi di Kartu Wishlist
$("#wishlistContainer").addEventListener("click", async e => {
  const btn = e.target.closest("button[data-act]");
  if (!btn) return;
  const item = items.find(i => i.id === btn.dataset.id);
  if (!item) return;

  const act = btn.dataset.act;
  if (act === "deposit" || act === "withdraw") {
    currentItem = item;
    txType = act;
    $("#txForm").reset();
    $("#txTitle").textContent = act === "deposit" ? "Tambah Tabungan" : "Tarik Tabungan";
    $("#txItemLabel").textContent = item.name;
    $("#syncWalletCheck").checked = true;
    $("#syncWalletText").textContent = act === "deposit"
      ? `Potong dari Saldo Utama (${rp(walletBalance)})`
      : "Kembalikan dana ke Saldo Utama";
    $("#txModal").showModal();
  } else if (act === "history") {
    $("#histItemLabel").textContent = item.name;
    const txs = (item.transactions || []).sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
    $("#histList").innerHTML = txs.length ? txs.map(t => `
      <div class="hist-row">
        <div>
          <strong>${t.type === "deposit" ? "＋ Nabung" : "－ Tarik"}</strong>
          <div style="color:#64748b;font-size:12px;">${esc(t.note || "-")}</div>
        </div>
        <strong style="color:${t.type === "deposit" ? "#059669" : "#dc2626"}">
          ${t.type === "deposit" ? "+" : "-"}${rp(t.amount)}
        </strong>
      </div>`).join("") : '<p class="desc">Belum ada riwayat transaksi.</p>';
    $("#historyModal").showModal();
  } else if (act === "delete") {
    if (!confirm(`Hapus "${item.name}"?`)) return;
    await sb.from("wishlist_items").delete().eq("id", item.id);
    toast("Wishlist dihapus.");
    fetchData();
  }
});

// Simpan Transaksi Wishlist + Sinkronisasi Saldo Utama
$("#txForm").addEventListener("submit", async e => {
e.preventDefault();
const amount = num($("#txAmount").value);
const note = $("#txNote").value.trim();
const syncWallet = $("#syncWalletCheck").checked;
const cur = Number(currentItem.current_amount) || 0;
if (amount <= 0) return toast("Nominal harus lebih dari Rp 0.");
if (txType === "withdraw" && amount > cur) return toast("Saldo wishlist tidak cukup!");
if (txType === "deposit" && syncWallet && amount > walletBalance) {
return toast("Saldo pegangan utama tidak cukup! Hilangkan centang jika dari uang luar.");
}
const nextWish = txType === "deposit" ? cur + amount : cur - amount;
const { error } = await sb.from("transactions").insert({
user_id: user.id, wishlist_id: currentItem.id, type: txType, amount, note: note || null
});
if (error) return toast("Error: " + error.message);
await sb.from("wishlist_items").update({ current_amount: nextWish }).eq("id", currentItem.id);
if (syncWallet) {
const nextWallet = txType === "deposit" ? walletBalance - amount : walletBalance + amount;
await saveWalletBalance(nextWallet);
}
$("#txModal").close();
toast(txType === "deposit" ? "Tabungan wishlist bertambah!" : "Penarikan dicatat.");
fetchData();
});
$("#logoutBtn").addEventListener("click", async () => {
await sb.auth.signOut();
location.reload();
});
// Jalankan pertama kali
renderIcons();
(async () => {
if (!connectSupabase()) return;
const { data } = await sb.auth.getSession();
if (data.session) {
user = data.session.user;
startApp();
}
})();
