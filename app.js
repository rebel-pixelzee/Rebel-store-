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

function toast(s) {
  $("toast").textContent = s;
  $("toast").style.display = "block";
  clearTimeout(toast.t);
  toast.t = setTimeout(() => {
    $("toast").style.display = "none";
  }, 2800);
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

async function loadProducts() {
  if (!supabase) {
    $("storeMessage").textContent = "Store setup needed: add your Supabase URL and publishable key in config.js.";
    return;
  }

  const { data, error } = await supabase
    .from("products")
    .select("id,name,category,description,price,image_url,active,file_formats")
    .eq("active", true)
    .order("created_at", { ascending: false });

  if (error) {
    $("storeMessage").textContent = "Could not load products. Run the updated supabase.sql in Supabase SQL Editor.";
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

  $("products").innerHTML = list.map(p => `
    <article class="product-card">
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
  if (!cart.length) return toast("Your bag is empty.");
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
  modal("orderModal");
};

$("payUpi").onclick = () => {
  if (!currentOrder) return;
  if (!UPI_ID || UPI_ID.includes("YOUR-UPI")) {
    return toast("Store owner has not configured UPI yet.");
  }
  location.href = `upi://pay?pa=${encodeURIComponent(UPI_ID)}&pn=${encodeURIComponent(PAYEE_NAME)}&am=${currentOrder.amount.toFixed(2)}&cu=INR&tn=${encodeURIComponent("Rebely " + currentOrder.id)}`;
};

$("copyReference").onclick = () => {
  navigator.clipboard?.writeText(currentOrder?.id || "")
    .then(() => toast("Reference copied."))
    .catch(() => toast("Could not copy automatically."));
};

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
    const exp = item.download_expires_at
      ? new Date(item.download_expires_at)
      : null;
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
  loadProducts();
}
