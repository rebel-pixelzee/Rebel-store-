import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { SUPABASE_URL, SUPABASE_ANON_KEY, UPI_ID, PAYEE_NAME } from "./config.js";

const $ = id => document.getElementById(id);
const money = n => "₹" + Number(n || 0).toLocaleString("en-IN");
const LAST_ORDER_KEY = "rebely_last_order_v1";

const configured =
  typeof SUPABASE_URL === "string" &&
  SUPABASE_URL.startsWith("https://") &&
  !SUPABASE_URL.includes("YOUR-PROJECT") &&
  typeof SUPABASE_ANON_KEY === "string" &&
  SUPABASE_ANON_KEY.length > 20 &&
  !SUPABASE_ANON_KEY.includes("YOUR_SUPABASE");

const supabase = configured
  ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY)
  : null;

let products = [];
let cart = [];
let currentOrder = null;
let category = "all";
let pollTimer = null;
let bgmUserPaused = false;
let bgmUnlockAttached = false;

let siteSettings = {
  upi_id: UPI_ID && !UPI_ID.includes("YOUR-UPI") ? UPI_ID : "",
  payee_name: PAYEE_NAME || "Rebely Store",
  qr_image_url: "",
  bgm_url: "",
  bgm_title: "Rebely BGM",
  bgm_enabled: false,
  news_text: "COLOUR CORRECTIONS ✦ SHAKE PRESETS ✦ XML & NOVA AEP ✦ AMV ZIP PACKS ✦ PFPS ✦",
  news_enabled: true
};

function toast(s) {
  $("toast").textContent = s;
  $("toast").style.display = "block";
  clearTimeout(toast.t);
  toast.t = setTimeout(() => {
    $("toast").style.display = "none";
  }, 3000);
}

function modal(id, on = true) {
  $(id).classList.toggle("show", on);
  if (id === "orderModal" && !on) {
    stopOrderPolling();
  }
}

function escapeHtml(v) {
  return String(v ?? "").replace(/[&<>"']/g, c => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[c]));
}

function safeUrl(url) {
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" || parsed.protocol === "http:" ? parsed.href : "#";
  } catch {
    return "#";
  }
}

function formatBytes(bytes) {
  const b = Number(bytes || 0);
  if (!b) return "";
  if (b < 1024) return `${b} B`;
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
  return `${(b / (1024 * 1024)).toFixed(1)} MB`;
}

function renderFormatBadges(formats) {
  const list = Array.isArray(formats) ? formats.filter(Boolean) : [];
  if (!list.length) return "";
  return `<div class="format-badges">${list.map(ext => {
    const clean = String(ext).toLowerCase().replace(/[^a-z0-9]/g, "");
    return `<span class="fmt-badge fmt-${escapeHtml(clean)}">${escapeHtml(clean.toUpperCase())}</span>`;
  }).join("")}</div>`;
}

function isUuid(value) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}

function saveLastOrder(order) {
  try {
    localStorage.setItem(LAST_ORDER_KEY, JSON.stringify({
      id: order.id,
      contact: order.contact,
      amount: order.amount || 0
    }));
  } catch {}
}

function readLastOrder() {
  try {
    const raw = localStorage.getItem(LAST_ORDER_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed?.id && isUuid(parsed.id) && parsed?.contact) return parsed;
    return null;
  } catch {
    return null;
  }
}

function activeUpiId() {
  const upi = String(siteSettings.upi_id || "").trim();
  if (!upi || upi.includes("YOUR-UPI")) return "";
  return upi;
}

function buildUpiLink(amount, note = "Rebely Store") {
  const upi = activeUpiId();
  if (!upi) return "";
  const amt = Number(amount || 0);
  const params = new URLSearchParams({
    pa: upi,
    pn: siteSettings.payee_name || PAYEE_NAME || "Rebely Store",
    cu: "INR",
    tn: note
  });
  if (amt > 0) params.set("am", amt.toFixed(2));
  return `upi://pay?${params.toString()}`;
}

function getQrDisplayUrl(amount, note) {
  if (siteSettings.qr_image_url) {
    const cleaned = safeUrl(siteSettings.qr_image_url);
    if (cleaned !== "#") return cleaned;
  }
  const upiLink = buildUpiLink(amount, note);
  if (upiLink) {
    return `https://api.qrserver.com/v1/create-qr-code/?size=240x240&margin=6&data=${encodeURIComponent(upiLink)}`;
  }
  return "";
}

function attachQrErrorHandlers() {
  for (const [imgId, fallbackId] of [
    ["orderQrImage", "orderQrFallback"],
    ["fundsQrImage", "fundsQrFallback"]
  ]) {
    const img = $(imgId);
    const fb = $(fallbackId);
    img.addEventListener("error", () => {
      img.hidden = true;
      if (fb) {
        fb.textContent = "Could not load QR preview. You can copy the UPI ID below or tap Open UPI app.";
        fb.hidden = false;
      }
    });
  }
}

function applySiteSettings() {
  // Top animated news headline bar
  const newsBar = $("newsBar");
  const newsText = String(siteSettings.news_text || "").trim();
  if (siteSettings.news_enabled && newsText) {
    newsBar.hidden = false;
    const chunk = `${escapeHtml(newsText)} ✦ `;
    $("newsTrack").innerHTML = `<span>${chunk}${chunk}</span><span aria-hidden="true">${chunk}${chunk}</span>`;
    const secs = Math.max(14, Math.min(40, Math.round(newsText.length * 0.24) + 10));
    $("newsTrack").style.animationDuration = `${secs}s`;
  } else {
    newsBar.hidden = true;
  }

  // BGM music player
  const player = $("bgmPlayer");
  const audio = $("bgmAudio");
  const bgmUrl = String(siteSettings.bgm_url || "").trim();
  if (siteSettings.bgm_enabled && bgmUrl && safeUrl(bgmUrl) !== "#") {
    player.hidden = false;
    $("bgmTitle").textContent = siteSettings.bgm_title || "Rebely BGM";
    if (audio.dataset.src !== bgmUrl) {
      audio.src = bgmUrl;
      audio.dataset.src = bgmUrl;
      audio.volume = 0.5;
      audio.load();
    }
    tryAutoplayBgm();
  } else {
    audio.pause();
    player.hidden = true;
    player.classList.remove("playing");
  }

  updateFundsUpiPreview();
  updateOrderUpiPreview();
}

function setBgmUi(playing, statusText) {
  $("bgmPlayer").classList.toggle("playing", playing);
  $("bgmToggle").textContent = playing ? "⏸" : "▶";
  $("bgmStatus").textContent = statusText || (playing ? "Playing" : "Tap to play");
}

function tryAutoplayBgm() {
  const audio = $("bgmAudio");
  if (!audio.src || bgmUserPaused) return;
  audio.play().then(() => {
    setBgmUi(true, "Playing");
  }).catch(() => {
    setBgmUi(false, "Tap to play");
    if (!bgmUnlockAttached) {
      bgmUnlockAttached = true;
      const unlock = event => {
        if (event.target.closest?.("#bgmToggle")) return;
        if (!bgmUserPaused && !$("bgmPlayer").hidden && audio.paused) {
          audio.play().then(() => setBgmUi(true, "Playing")).catch(() => {});
        }
      };
      document.addEventListener("pointerdown", unlock, { once: true });
    }
  });
}

$("bgmAudio").addEventListener("error", () => {
  setBgmUi(false, "Song unavailable");
});

$("bgmToggle").addEventListener("click", event => {
  event.stopPropagation();
  const audio = $("bgmAudio");
  if (!audio.src) {
    toast("No BGM song configured yet in Admin Panel.");
    return;
  }
  if (audio.paused) {
    bgmUserPaused = false;
    setBgmUi(false, "Loading...");
    audio.play().then(() => {
      setBgmUi(true, "Playing");
    }).catch(err => {
      console.error("BGM playback error:", err);
      setBgmUi(false, "Playback error");
      toast("Could not play song. Upload a valid .mp3/.m4a file in Admin Panel.");
    });
  } else {
    bgmUserPaused = true;
    audio.pause();
    setBgmUi(false, "Paused");
  }
});

async function loadSiteSettings() {
  if (!supabase) {
    applySiteSettings();
    return;
  }
  const { data, error } = await supabase
    .from("site_settings")
    .select("upi_id,payee_name,qr_image_url,bgm_url,bgm_title,bgm_enabled,news_text,news_enabled")
    .eq("id", 1)
    .maybeSingle();

  if (error) {
    console.warn("site_settings not available yet, using config.js defaults:", error.message);
  } else if (data) {
    siteSettings = {
      ...siteSettings,
      ...data,
      upi_id: data.upi_id || siteSettings.upi_id,
      payee_name: data.payee_name || siteSettings.payee_name
    };
  }
  applySiteSettings();
}

async function loadProducts() {
  if (!supabase) {
    $("storeMessage").textContent = "Store setup needed: add your Supabase URL and publishable key in config.js.";
    return;
  }

  let { data, error } = await supabase
    .from("products")
    .select("id,name,category,description,price,image_url,active,file_formats")
    .eq("active", true)
    .order("created_at", { ascending: false });

  if (error && /file_formats|column|schema cache/i.test(error.message || "")) {
    console.warn("file_formats column missing, retrying without it:", error.message);
    const fallback = await supabase
      .from("products")
      .select("id,name,category,description,price,image_url,active")
      .eq("active", true)
      .order("created_at", { ascending: false });
    data = fallback.data;
    error = fallback.error;
  }

  if (error) {
    $("storeMessage").textContent = "Could not load products: " + error.message;
    console.error(error);
    return;
  }

  products = data || [];
  $("storeMessage").textContent = products.length ? "" : "New digital drops are coming soon.";
  render();
}

function render() {
  const q = $("search").value.toLowerCase();
  const list = products.filter(p => {
    const fmts = Array.isArray(p.file_formats) ? p.file_formats.join(" ") : "";
    const hay = `${p.name} ${p.description} ${p.category} ${fmts}`.toLowerCase();
    return (category === "all" || p.category === category) && hay.includes(q);
  });

  $("products").innerHTML = list.map((p, idx) => `
    <article class="product-card" style="animation-delay:${Math.min(idx * 45, 280)}ms">
      <div class="product-preview">
        ${p.image_url ? `<img src="${escapeHtml(safeUrl(p.image_url))}" alt="${escapeHtml(p.name)}">` : ""}
        <small>REBELY / DROP</small>
        <strong>${escapeHtml(p.name.split(" ").slice(0, 2).join(" ").toUpperCase())}</strong>
      </div>
      <div class="product-info">
        <span class="tag">${escapeHtml(p.category.toUpperCase())} COLLECTION</span>
        <h3>${escapeHtml(p.name)}</h3>
        ${renderFormatBadges(p.file_formats)}
        <p>${escapeHtml(p.description)}</p>
        <div class="product-bottom">
          <b>${money(p.price)}</b>
          <button class="add" data-add="${escapeHtml(p.id)}" type="button">＋ Add</button>
        </div>
      </div>
    </article>
  `).join("") || "<p class='muted'>No matching products yet.</p>";
}

function cartTotal() {
  return cart.reduce((s, p) => s + Number(p.price) * p.qty, 0);
}

function renderCart() {
  $("bagCount").textContent = cart.reduce((s, p) => s + p.qty, 0);
  $("cartTotal").textContent = money(cartTotal());
  $("cartLines").innerHTML = cart.length
    ? cart.map(p => `
        <div class="cart-line">
          <span>${escapeHtml(p.name)} × ${p.qty}</span>
          <b>${money(Number(p.price) * p.qty)}</b>
          <button class="outline tiny" data-remove="${escapeHtml(p.id)}" type="button">×</button>
        </div>
      `).join("")
    : "<p class='muted'>Your bag is empty.</p>";
}

function updateOrderUpiPreview() {
  if (!currentOrder) return;
  const upi = activeUpiId();
  const qr = getQrDisplayUrl(currentOrder.amount, `Rebely ${currentOrder.id}`);
  $("orderUpiId").textContent = upi || "UPI not set in Admin Panel";
  $("orderPayAmount").textContent = `Pay exactly ${money(currentOrder.amount)} and keep this window open (or save your reference).`;
  if (qr && qr !== "#") {
    $("orderQrImage").src = qr;
    $("orderQrImage").hidden = false;
    $("orderQrFallback").hidden = true;
  } else {
    $("orderQrImage").hidden = true;
    $("orderQrFallback").textContent = "Owner has not set a UPI ID or QR scanner yet (Admin Panel → Store Settings).";
    $("orderQrFallback").hidden = false;
  }
}

function updateFundsUpiPreview() {
  const amt = Number($("fundAmount")?.value || 0);
  const upi = activeUpiId();
  const qr = getQrDisplayUrl(amt, "Rebely Add Funds");
  $("fundsUpiId").textContent = upi || "Not set";
  if (qr && qr !== "#") {
    $("fundsQrImage").src = qr;
    $("fundsQrImage").hidden = false;
    $("fundsQrFallback").hidden = true;
  } else {
    $("fundsQrImage").hidden = true;
    $("fundsQrFallback").textContent = "Owner has not set a UPI ID or QR image yet. Add it in Admin Panel → Store Settings.";
    $("fundsQrFallback").hidden = false;
  }
}

function buildOrderItemsDownloadHtml(items) {
  return (Array.isArray(items) ? items : []).map(item => {
    const links = Array.isArray(item.download_links) ? item.download_links : [];
    const exp = item.download_expires_at ? new Date(item.download_expires_at) : null;
    const isExpired = exp && exp.getTime() < Date.now();

    let linksHtml = "";
    if (!links.length) {
      linksHtml = `<p class="muted" style="margin:6px 0 0">Payment approved! No project files attached to this product yet — contact the owner if a file is expected.</p>`;
    } else if (isExpired) {
      linksHtml = `<p class="muted" style="margin:6px 0 0">Download links expired on ${escapeHtml(exp.toLocaleString())}. Ask the owner to refresh them.</p>`;
    } else {
      linksHtml = links.map(link => {
        const ext = String(link.file_ext || "").toLowerCase().replace(/[^a-z0-9]/g, "");
        return `
          <div class="dl-item">
            <div class="dl-item-info">
              <span class="fmt-badge fmt-${escapeHtml(ext)}">${escapeHtml(ext.toUpperCase() || "FILE")}</span>
              <span>${escapeHtml(link.file_name)} ${link.file_size ? `(${formatBytes(link.file_size)})` : ""}</span>
            </div>
            <a class="button accept-btn tiny" href="${escapeHtml(safeUrl(link.url))}" target="_blank" rel="noopener noreferrer" download>Download ↓</a>
          </div>
        `;
      }).join("");
      if (exp) {
        linksHtml += `<span class="helper-text">Links valid until: ${escapeHtml(exp.toLocaleString())}</span>`;
      }
    }

    return `
      <div class="dl-result-item">
        <div class="order-top">
          <b>${escapeHtml(item.product_name)} × ${Number(item.quantity || 1)}</b>
          ${money(item.unit_price)}
        </div>
        ${linksHtml}
      </div>
    `;
  }).join("");
}

function showOrderUnlocked(data) {
  stopOrderPolling();
  $("orderModalIcon").textContent = "✓";
  $("orderModalEyebrow").textContent = "PAYMENT ACCEPTED";
  $("orderModalTitle").innerHTML = 'READY TO <em>DOWNLOAD.</em>';
  $("orderPendingSection").hidden = true;
  $("orderUnlockedSection").hidden = false;
  $("orderDirectDownloads").innerHTML =
    buildOrderItemsDownloadHtml(data.items) ||
    "<p class='muted'>No items found in this order.</p>";
  $("paidOrderBanner").hidden = false;
  toast("Payment accepted! Your files are ready to download.");
}

function showOrderPending() {
  $("orderModalIcon").textContent = "✓";
  $("orderModalEyebrow").textContent = "ORDER REQUEST CREATED";
  $("orderModalTitle").innerHTML = 'PAY &amp; <em>UNLOCK.</em>';
  $("orderPendingSection").hidden = false;
  $("orderUnlockedSection").hidden = true;
  updateOrderUpiPreview();
}

async function checkOrderStatus(order, silent = false) {
  if (!supabase || !order?.id || !order?.contact) return null;
  const { data, error } = await supabase.rpc("get_order_downloads", {
    p_order_id: order.id,
    p_contact: order.contact
  });
  if (error || !data?.found) {
    if (!silent && error) toast("Could not check status: " + error.message);
    return null;
  }
  return data;
}

function startOrderPolling() {
  stopOrderPolling();
  pollTimer = setInterval(async () => {
    if (!currentOrder || !$("orderModal").classList.contains("show")) {
      stopOrderPolling();
      return;
    }
    const data = await checkOrderStatus(currentOrder, true);
    if (!data) return;
    if (data.status === "paid" || data.status === "delivered") {
      showOrderUnlocked(data);
    } else if (data.status === "cancelled") {
      stopOrderPolling();
      $("orderLiveStatus").textContent = "This order was cancelled by the owner.";
    }
  }, 4000);
}

function stopOrderPolling() {
  if (pollTimer) {
    clearInterval(pollTimer);
    pollTimer = null;
  }
}

async function checkSavedLastOrderBanner() {
  const saved = readLastOrder();
  if (!saved || !supabase) return;
  const data = await checkOrderStatus(saved, true);
  if (data && (data.status === "paid" || data.status === "delivered")) {
    $("paidOrderBanner").hidden = false;
  }
}

document.addEventListener("visibilitychange", async () => {
  if (document.visibilityState !== "visible") return;
  if (currentOrder && $("orderModal").classList.contains("show")) {
    const data = await checkOrderStatus(currentOrder, true);
    if (data && (data.status === "paid" || data.status === "delivered")) {
      showOrderUnlocked(data);
    }
  } else {
    checkSavedLastOrderBanner();
  }
});

function copyText(text, okMsg) {
  if (!text) return toast("Nothing to copy yet.");
  navigator.clipboard?.writeText(text)
    .then(() => toast(okMsg))
    .catch(() => toast("Could not copy automatically."));
}

function openFundsModal() {
  closeBag();
  $("fundFeedback").textContent = "";
  updateFundsUpiPreview();
  modal("fundsModal", true);
}

$("openFundsHero").onclick = openFundsModal;
$("openFundsBag").onclick = openFundsModal;

$("fundAmtChips").addEventListener("click", event => {
  const btn = event.target.closest("[data-amt]");
  if (!btn) return;
  $("fundAmount").value = btn.dataset.amt;
  document.querySelectorAll("#fundAmtChips button").forEach(b => b.classList.toggle("active", b === btn));
  updateFundsUpiPreview();
});

$("fundAmount").addEventListener("input", () => {
  document.querySelectorAll("#fundAmtChips button").forEach(b => b.classList.remove("active"));
  updateFundsUpiPreview();
});

$("copyFundsUpi").onclick = () => copyText(activeUpiId(), "UPI ID copied.");
$("copyOrderUpi").onclick = () => copyText(activeUpiId(), "UPI ID copied.");

$("payFundsUpi").onclick = () => {
  const amt = Number($("fundAmount").value || 0);
  const link = buildUpiLink(amt, "Rebely Add Funds");
  if (!link) return toast("Owner has not set UPI ID in Admin Panel yet.");
  if (amt < 1) return toast("Enter a valid amount (minimum ₹1).");
  location.href = link;
};

$("fundRequestForm").addEventListener("submit", async event => {
  event.preventDefault();
  if (!supabase) {
    $("fundFeedback").textContent = "Store backend is not configured yet.";
    return;
  }

  const name = $("fundName").value.trim();
  const contact = $("fundContact").value.trim();
  const amount = Number($("fundAmount").value);
  const utr = $("fundUtr").value.trim();
  const note = $("fundNote").value.trim();

  if (amount < 1 || amount > 100000) {
    $("fundFeedback").textContent = "Enter an amount between ₹1 and ₹1,00,000.";
    return;
  }

  $("submitFundButton").disabled = true;
  $("fundFeedback").textContent = "Submitting payment request...";

  const { data, error } = await supabase.rpc("submit_fund_request", {
    p_customer_name: name,
    p_contact: contact,
    p_amount: amount,
    p_utr: utr,
    p_note: note
  });

  $("submitFundButton").disabled = false;

  if (error) {
    $("fundFeedback").textContent = "Could not submit request: " + error.message + (
      /submit_fund_request|function/i.test(error.message || "")
        ? " (Run updated supabase.sql in Supabase SQL Editor.)"
        : ""
    );
    return;
  }

  $("fundFeedback").textContent = `Request submitted! Ref: ${data}. The owner will verify your UPI payment soon.`;
  $("fundRequestForm").reset();
  $("fundAmount").value = "100";
  updateFundsUpiPreview();
  toast("Payment request submitted!");
});

$("products").addEventListener("click", e => {
  const b = e.target.closest("[data-add]");
  if (!b) return;
  const p = products.find(x => x.id === b.dataset.add);
  if (!p) return;
  const old = cart.find(x => x.id === p.id);
  old ? old.qty++ : cart.push({ ...p, qty: 1 });
  renderCart();
  toast("Added to your bag.");
});

$("cartLines").addEventListener("click", e => {
  const b = e.target.closest("[data-remove]");
  if (!b) return;
  cart = cart.filter(p => p.id !== b.dataset.remove);
  renderCart();
});

$("filters").addEventListener("click", e => {
  const b = e.target.closest("[data-cat]");
  if (!b) return;
  category = b.dataset.cat;
  document.querySelectorAll("[data-cat]").forEach(x => x.classList.toggle("active", x === b));
  render();
});

$("search").addEventListener("input", render);

$("bagButton").onclick = () => {
  $("cartDrawer").classList.add("open");
  $("shade").classList.add("show");
};

function closeBag() {
  $("cartDrawer").classList.remove("open");
  $("shade").classList.remove("show");
}

$("closeBag").onclick = closeBag;
$("shade").onclick = closeBag;

$("checkoutButton").onclick = () => {
  if (!cart.length) return toast("Your bag is empty. Add a product or tap Add Funds below.");
  if (!supabase) return toast("Store backend is not configured yet.");
  closeBag();
  $("checkoutTotal").textContent = "Order total: " + money(cartTotal());
  $("orderFeedback").textContent = "";
  modal("checkoutModal");
};

$("placeOrder").onclick = async () => {
  const name = $("customerName").value.trim();
  const contact = $("customerContact").value.trim();
  if (!name || !contact) return toast("Please enter your name and contact.");

  $("placeOrder").disabled = true;
  $("placeOrder").textContent = "Creating order...";
  $("orderFeedback").textContent = "";

  const items = cart.map(p => ({ product_id: p.id, quantity: p.qty }));
  const { data, error } = await supabase.rpc("place_order", {
    p_customer_name: name,
    p_contact: contact,
    p_items: items
  });

  $("placeOrder").disabled = false;
  $("placeOrder").textContent = "Create order request";

  if (error) {
    $("orderFeedback").textContent = "Could not create order: " + error.message;
    return;
  }

  currentOrder = { id: data, amount: cartTotal(), contact };
  saveLastOrder(currentOrder);
  cart = [];
  renderCart();
  modal("checkoutModal", false);
  $("orderReference").textContent = data;
  $("orderLiveStatus").textContent = "⏳ Waiting for owner approval — your download links will unlock here automatically once accepted.";
  showOrderPending();
  modal("orderModal");
  startOrderPolling();
};

$("payUpi").onclick = () => {
  if (!currentOrder) return;
  const link = buildUpiLink(currentOrder.amount, `Rebely ${currentOrder.id}`);
  if (!link) return toast("Owner has not set UPI ID in Admin Panel yet.");
  location.href = link;
};

$("checkOrderNow").onclick = async () => {
  if (!currentOrder) return;
  $("checkOrderNow").disabled = true;
  const data = await checkOrderStatus(currentOrder, false);
  $("checkOrderNow").disabled = false;
  if (!data) {
    toast("Could not check status yet.");
    return;
  }
  if (data.status === "paid" || data.status === "delivered") {
    showOrderUnlocked(data);
  } else if (data.status === "cancelled") {
    stopOrderPolling();
    $("orderLiveStatus").textContent = "This order was cancelled by the owner.";
  } else {
    toast("Still pending owner verification. Check again in a moment.");
  }
};

$("copyReference").onclick = () => copyText(currentOrder?.id || "", "Reference copied.");
$("copyReferenceUnlocked").onclick = () => copyText(currentOrder?.id || "", "Reference copied.");

function openDownloads(prefillOrderId = "", prefillContact = "") {
  const saved = readLastOrder();
  $("lookupOrderId").value = prefillOrderId || saved?.id || "";
  $("lookupContact").value = prefillContact || saved?.contact || "";
  $("lookupResult").innerHTML = "";
  modal("downloadsModal", true);
  if ($("lookupOrderId").value && $("lookupContact").value) {
    $("lookupOrderForm").dispatchEvent(new Event("submit", { cancelable: true }));
  }
}

$("downloadsButton").onclick = () => openDownloads();
$("bannerDownloadBtn").onclick = () => openDownloads();

$("lookupOrderForm").addEventListener("submit", async event => {
  event.preventDefault();
  if (!supabase) {
    $("lookupResult").textContent = "Store backend is not configured yet.";
    return;
  }

  const orderId = $("lookupOrderId").value.trim();
  const contact = $("lookupContact").value.trim();

  if (!isUuid(orderId)) {
    $("lookupResult").textContent = "Please enter a valid Order Reference (UUID format).";
    return;
  }

  $("lookupOrderButton").disabled = true;
  $("lookupResult").textContent = "Checking order status...";

  const { data, error } = await supabase.rpc("get_order_downloads", {
    p_order_id: orderId,
    p_contact: contact
  });

  $("lookupOrderButton").disabled = false;

  if (error) {
    console.error(error);
    $("lookupResult").textContent = "Could not check order: " + error.message;
    return;
  }

  if (!data || !data.found) {
    $("lookupResult").textContent = "Order not found or contact does not match.";
    return;
  }

  saveLastOrder({ id: orderId, contact, amount: data.total || 0 });
  const status = escapeHtml(data.status);
  const statusPill = `<span class="status-pill status-${status}">${status}</span>`;

  if (data.status === "pending") {
    $("lookupResult").innerHTML = `
      <div class="dl-result-item">
        <div class="order-top"><b>Order Status</b>${statusPill}</div>
        <p class="muted" style="margin:8px 0 0">Payment verification is pending. Once the owner accepts your UPI payment, your project files (.zip / .xml / .aep) will unlock right here.</p>
      </div>
    `;
    return;
  }

  if (data.status === "cancelled") {
    $("lookupResult").innerHTML = `
      <div class="dl-result-item">
        <div class="order-top"><b>Order Status</b>${statusPill}</div>
        <p class="muted" style="margin:8px 0 0">This order was cancelled. Contact the store owner if you think this is a mistake.</p>
      </div>
    `;
    return;
  }

  $("paidOrderBanner").hidden = false;
  $("lookupResult").innerHTML = `
    <div class="order-top" style="margin-bottom:6px">
      <b>Order Verified</b>
      ${statusPill}
    </div>
    ${buildOrderItemsDownloadHtml(data.items) || "<p class='muted'>No items found in this order.</p>"}
  `;
});

document.querySelectorAll("[data-close]").forEach(b => {
  b.onclick = () => modal(b.dataset.close, false);
});

attachQrErrorHandlers();

if (!configured) {
  $("storeMessage").textContent = "Backend setup required. Follow README.md to connect Supabase.";
} else {
  loadSiteSettings();
  loadProducts();
  checkSavedLastOrderBanner();
}
