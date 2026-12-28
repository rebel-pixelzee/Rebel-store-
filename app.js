import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { SUPABASE_URL, SUPABASE_ANON_KEY, UPI_ID, PAYEE_NAME } from "./config.js";

const $ = id => document.getElementById(id);
const money = n => "₹" + Number(n || 0).toLocaleString("en-IN");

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

let bgmUserPaused = false;
let bgmUnlockAttached = false;

function toast(s) {
  $("toast").textContent = s;
  $("toast").style.display = "block";
  clearTimeout(toast.t);
  toast.t = setTimeout(() => {
    $("toast").style.display = "none";
  }, 2900);
}

function modal(id, on = true) {
  $(id).classList.toggle("show", on);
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
    return safeUrl(siteSettings.qr_image_url);
  }
  const upiLink = buildUpiLink(amount, note);
  if (upiLink) {
    return `https://api.qrserver.com/v1/create-qr-code/?size=240x240&margin=6&data=${encodeURIComponent(upiLink)}`;
  }
  return "";
}

function applySiteSettings() {
  // News ticker
  const newsBar = $("newsBar");
  const newsText = String(siteSettings.news_text || "").trim();
  if (siteSettings.news_enabled && newsText) {
    newsBar.hidden = false;
    const chunk = `${escapeHtml(newsText)} ✦ `;
    $("newsTrack").innerHTML = `<span>${chunk}${chunk}</span><span aria-hidden="true">${chunk}${chunk}</span>`;
    // Dynamic speed based on text length
    const secs = Math.max(14, Math.min(40, Math.round(newsText.length * 0.25) + 10));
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
      audio.volume = 0.45;
    }
    tryAutoplayBgm();
  } else {
    audio.pause();
    player.hidden = true;
    player.classList.remove("playing");
  }

  // Refresh QR UI if funds modal is open
  updateFundsUpiPreview();
}

function setBgmUi(playing) {
  $("bgmPlayer").classList.toggle("playing", playing);
  $("bgmToggle").textContent = playing ? "⏸" : "▶";
  $("bgmStatus").textContent = playing ? "Playing" : "Tap to play";
}

function tryAutoplayBgm() {
  const audio = $("bgmAudio");
  if (!audio.src || bgmUserPaused) return;
  audio.play().then(() => {
    setBgmUi(true);
  }).catch(() => {
    setBgmUi(false);
    if (!bgmUnlockAttached) {
      bgmUnlockAttached = true;
      const unlock = () => {
        if (!bgmUserPaused && !$("bgmPlayer").hidden) {
          audio.play().then(() => setBgmUi(true)).catch(() => {});
        }
        document.removeEventListener("pointerdown", unlock);
      };
      document.addEventListener("pointerdown", unlock, { once: true });
    }
  });
}

$("bgmToggle").addEventListener("click", event => {
  event.stopPropagation();
  const audio = $("bgmAudio");
  if (!audio.src) return;
  if (audio.paused) {
    bgmUserPaused = false;
    audio.play().then(() => setBgmUi(true)).catch(() => {
      toast("Could not play BGM audio. Check the song file/URL in Admin Panel.");
    });
  } else {
    bgmUserPaused = true;
    audio.pause();
    setBgmUi(false);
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

  // Backward-compatible fallback if updated supabase.sql hasn't been run yet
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
    <article class="product-card" style="animation-delay:${Math.min(idx * 45, 300)}ms">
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
  $("orderPayAmount").textContent = `Pay exactly ${money(currentOrder.amount)} and save your Order Reference.`;
  if (qr && qr !== "#") {
    $("orderQrImage").src = qr;
    $("orderQrImage").hidden = false;
  } else {
    $("orderQrImage").hidden = true;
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
    $("fundsQrFallback").hidden = false;
  }
}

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
  if (!link) return toast("Store owner has not configured UPI ID yet.");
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
  cart = [];
  renderCart();
  modal("checkoutModal", false);
  $("orderReference").textContent = data;
  updateOrderUpiPreview();
  modal("orderModal");
};

$("payUpi").onclick = () => {
  if (!currentOrder) return;
  const link = buildUpiLink(currentOrder.amount, `Rebely ${currentOrder.id}`);
  if (!link) return toast("Store owner has not configured UPI yet.");
  location.href = link;
};

$("copyReference").onclick = () => copyText(currentOrder?.id || "", "Reference copied.");

function openDownloads(prefillOrderId = "", prefillContact = "") {
  if (prefillOrderId) $("lookupOrderId").value = prefillOrderId;
  if (prefillContact) $("lookupContact").value = prefillContact;
  $("lookupResult").innerHTML = "";
  modal("downloadsModal", true);
}

$("downloadsButton").onclick = () => openDownloads();

$("openDownloadsFromOrder").onclick = () => {
  modal("orderModal", false);
  openDownloads(currentOrder?.id || "", currentOrder?.contact || "");
};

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

  const status = escapeHtml(data.status);
  const statusPill = `<span class="status-pill status-${status}">${status}</span>`;

  if (data.status === "pending") {
    $("lookupResult").innerHTML = `
      <div class="dl-result-item">
        <div class="order-top"><b>Order Status</b>${statusPill}</div>
        <p class="muted" style="margin:8px 0 0">Payment verification is pending. Once the owner approves your UPI payment, your project files (.zip / .xml / .aep) will unlock right here.</p>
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

  const items = Array.isArray(data.items) ? data.items : [];
  const itemsHtml = items.map(item => {
    const links = Array.isArray(item.download_links) ? item.download_links : [];
    const exp = item.download_expires_at ? new Date(item.download_expires_at) : null;
    const isExpired = exp && exp.getTime() < Date.now();

    let linksHtml = "";
    if (!links.length) {
      linksHtml = `<p class="muted" style="margin:6px 0 0">No project files attached yet — if this item includes a file, ask the owner to refresh your download links.</p>`;
    } else if (isExpired) {
      linksHtml = `<p class="muted" style="margin:6px 0 0">These download links expired on ${escapeHtml(exp.toLocaleString())}. Ask the owner to refresh them.</p>`;
    } else {
      linksHtml = links.map(link => {
        const ext = String(link.file_ext || "").toLowerCase().replace(/[^a-z0-9]/g, "");
        return `
          <div class="dl-item">
            <div class="dl-item-info">
              <span class="fmt-badge fmt-${escapeHtml(ext)}">${escapeHtml(ext.toUpperCase() || "FILE")}</span>
              <span>${escapeHtml(link.file_name)} ${link.file_size ? `(${formatBytes(link.file_size)})` : ""}</span>
            </div>
            <a class="button tiny" href="${escapeHtml(safeUrl(link.url))}" target="_blank" rel="noopener noreferrer" download>Download</a>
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

  $("lookupResult").innerHTML = `
    <div class="order-top" style="margin-bottom:6px">
      <b>Order Verified</b>
      ${statusPill}
    </div>
    ${itemsHtml || "<p class='muted'>No items found in this order.</p>"}
  `;
});

document.querySelectorAll("[data-close]").forEach(b => {
  b.onclick = () => modal(b.dataset.close, false);
});

if (!configured) {
  $("storeMessage").textContent = "Backend setup required. Follow README.md to connect Supabase.";
} else {
  loadSiteSettings();
  loadProducts();
}
