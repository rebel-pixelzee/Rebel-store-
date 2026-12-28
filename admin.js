import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import {
  SUPABASE_URL,
  SUPABASE_ANON_KEY,
  ADMIN_USERNAME_ALIAS,
  ADMIN_AUTH_EMAIL,
  DOWNLOAD_LINK_TTL_SECONDS
} from "./config.js";

const $ = id => document.getElementById(id);
const money = n => "₹" + Number(n || 0).toLocaleString("en-IN");

const ALLOWED_IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp"];
const ALLOWED_FILE_EXTS = ["zip", "xml", "aep"];
const MAX_IMAGE_SIZE = 5 * 1024 * 1024;
const MAX_PROJECT_FILE_SIZE = 50 * 1024 * 1024;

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
let orders = [];
let editingFiles = [];
let pendingFiles = [];
let authChecking = false;

function msg(id, value) {
  $(id).textContent = value;
}

function toast(value) {
  $("toast").textContent = value;
  $("toast").style.display = "block";
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => {
    $("toast").style.display = "none";
  }, 3200);
}

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[char]));
}

function safeUrl(url) {
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" || parsed.protocol === "http:" ? parsed.href : "#";
  } catch {
    return "#";
  }
}

function getExtension(filename) {
  const parts = String(filename || "").split(".");
  if (parts.length < 2) return "";
  return parts.pop().toLowerCase();
}

function formatBytes(bytes) {
  const b = Number(bytes || 0);
  if (!b) return "0 B";
  if (b < 1024) return `${b} B`;
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
  return `${(b / (1024 * 1024)).toFixed(1)} MB`;
}

function renderFormatBadges(formats) {
  const list = Array.isArray(formats) ? formats.filter(Boolean) : [];
  if (!list.length) return "";
  return list.map(ext => {
    const clean = String(ext).toLowerCase().replace(/[^a-z0-9]/g, "");
    return `<span class="fmt-badge fmt-${escapeHtml(clean)}">${escapeHtml(clean.toUpperCase())}</span>`;
  }).join(" ");
}

function showDashboard(show) {
  $("loginPanel").hidden = show;
  $("dashboard").hidden = !show;
}

function resolveLoginEmail(rawInput) {
  const value = String(rawInput || "").trim();
  if (!value) return null;
  if (value.includes("@")) return value.toLowerCase();
  if (
    ADMIN_USERNAME_ALIAS &&
    ADMIN_AUTH_EMAIL &&
    value.toLowerCase() === ADMIN_USERNAME_ALIAS.toLowerCase()
  ) {
    return ADMIN_AUTH_EMAIL.toLowerCase();
  }
  return null;
}

function armInlineConfirm(button, defaultLabel = "Delete", confirmLabel = "Confirm?") {
  if (button.dataset.armed === "1") {
    clearTimeout(Number(button.dataset.timer || 0));
    button.dataset.armed = "0";
    button.textContent = defaultLabel;
    return true;
  }
  button.dataset.armed = "1";
  button.textContent = confirmLabel;
  const timer = setTimeout(() => {
    button.dataset.armed = "0";
    button.textContent = defaultLabel;
  }, 4000);
  button.dataset.timer = String(timer);
  return false;
}

async function checkAdmin() {
  if (!supabase || authChecking) {
    if (!supabase) showDashboard(false);
    return;
  }
  authChecking = true;
  try {
    const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
    if (sessionError) throw sessionError;

    const user = sessionData?.session?.user;
    if (!user) {
      showDashboard(false);
      return;
    }

    const { data: isAdmin, error: adminError } = await supabase.rpc("is_admin");
    if (adminError) {
      throw new Error("Admin check failed: " + adminError.message + ". Make sure supabase.sql was run.");
    }

    if (!isAdmin) {
      await supabase.auth.signOut();
      showDashboard(false);
      msg(
        "loginMessage",
        `This account (${user.email || user.id}) does not have admin access yet. Grant role='admin' in public.profiles for UID: ${user.id}`
      );
      return;
    }

    $("adminEmail").textContent = `Signed in · ${user.email || user.id}`;
    msg("loginMessage", "");
    showDashboard(true);
    await refresh();
  } finally {
    authChecking = false;
  }
}

async function refresh() {
  await Promise.all([loadProducts(), loadOrders()]);
}

async function loadProducts() {
  const { data, error } = await supabase
    .from("products")
    .select("*")
    .order("created_at", { ascending: false });

  if (error) {
    toast("Products: " + error.message);
    return;
  }

  products = data || [];
  $("productCount").textContent = products.length;

  $("adminProducts").innerHTML = products.map(product => `
    <div class="admin-row">
      ${product.image_url
        ? `<img src="${escapeHtml(safeUrl(product.image_url))}" alt="">`
        : ""}
      <div style="flex:1;min-width:0">
        <b>${escapeHtml(product.name)}</b>
        <div class="order-meta">
          ${escapeHtml(product.category.toUpperCase())} · ${money(product.price)} ·
          ${product.active ? "Visible" : "Hidden"}
        </div>
        ${product.file_formats?.length
          ? `<div class="format-badges">${renderFormatBadges(product.file_formats)}</div>`
          : `<div class="order-meta">No project files attached</div>`}
      </div>
      <div class="row-actions">
        <button class="outline tiny" data-edit="${escapeHtml(product.id)}" type="button">Edit</button>
        <button class="outline tiny danger-btn" data-delete="${escapeHtml(product.id)}" type="button">Delete</button>
      </div>
    </div>
  `).join("") || "<p class='muted'>No products yet. Add your first drop.</p>";
}

async function loadOrders() {
  const { data, error } = await supabase
    .from("orders")
    .select("id,customer_name,contact,total,status,created_at,order_items(id,product_id,product_name,quantity,unit_price,download_links,download_expires_at)")
    .order("created_at", { ascending: false });

  if (error) {
    console.error(error);
    toast("Orders: " + error.message);
    return;
  }

  orders = data || [];
  $("orderCount").textContent = orders.length;
  $("pendingCount").textContent =
    orders.filter(order => order.status === "pending").length;

  $("adminOrders").innerHTML = orders.map(order => {
    const statusSafe = escapeHtml(order.status);
    const items = order.order_items || [];
    const allLinks = items.flatMap(item =>
      (Array.isArray(item.download_links) ? item.download_links : []).map(link => ({
        ...link,
        product_name: item.product_name,
        expires_at: item.download_expires_at
      }))
    );

    const canHaveLinks = order.status === "paid" || order.status === "delivered";

    const linksBox = canHaveLinks ? `
      <div class="dl-box">
        <div class="order-top">
          <span class="dl-box-title">CUSTOMER DOWNLOAD LINKS (${allLinks.length})</span>
          <div class="row-actions">
            ${allLinks.length ? `<button class="outline tiny" data-copy-order-links="${escapeHtml(order.id)}" type="button">Copy links</button>` : ""}
            <button class="outline tiny" data-refresh-links="${escapeHtml(order.id)}" type="button">${allLinks.length ? "Refresh links" : "Generate links"}</button>
          </div>
        </div>
        ${allLinks.length
          ? allLinks.map(link => {
              const ext = String(link.file_ext || "").toLowerCase().replace(/[^a-z0-9]/g, "");
              return `
                <div class="dl-item">
                  <div class="dl-item-info">
                    <span class="fmt-badge fmt-${escapeHtml(ext)}">${escapeHtml(ext.toUpperCase() || "FILE")}</span>
                    <span>${escapeHtml(link.file_name)} (${escapeHtml(link.product_name)})</span>
                  </div>
                  <a class="outline tiny" href="${escapeHtml(safeUrl(link.url))}" target="_blank" rel="noopener noreferrer" download>Download</a>
                </div>
              `;
            }).join("")
          : `<p class="order-meta" style="margin:6px 0 0">No download links yet. Click <strong>Generate links</strong> if ordered products have XML/AEP/ZIP files attached.</p>`
        }
      </div>
    ` : "";

    return `
      <article class="order-card">
        <div class="order-top">
          <b class="order-id">${escapeHtml(order.id)}</b>
          <b>${money(order.total)}</b>
        </div>
        <p class="order-meta">
          ${escapeHtml(order.customer_name)} · ${escapeHtml(order.contact)}<br>
          ${new Date(order.created_at).toLocaleString()}<br>
          ${items.map(item =>
            `${escapeHtml(item.product_name)} × ${item.quantity} (${money(item.unit_price)})`
          ).join("<br>")}
        </p>
        <div class="order-top">
          <span class="status-pill status-${statusSafe}">${statusSafe}</span>
          <select data-status="${escapeHtml(order.id)}">
            <option value="pending" ${order.status === "pending" ? "selected" : ""}>Pending</option>
            <option value="paid" ${order.status === "paid" ? "selected" : ""}>Paid</option>
            <option value="delivered" ${order.status === "delivered" ? "selected" : ""}>Delivered</option>
            <option value="cancelled" ${order.status === "cancelled" ? "selected" : ""}>Cancelled</option>
          </select>
        </div>
        ${linksBox}
      </article>
    `;
  }).join("") || "<p class='muted'>No customer orders yet.</p>";
}

async function loadProductFiles(productId) {
  const { data, error } = await supabase
    .from("product_files")
    .select("*")
    .eq("product_id", productId)
    .order("created_at", { ascending: true });

  if (error) {
    toast("Project files: " + error.message);
    editingFiles = [];
  } else {
    editingFiles = data || [];
  }
  renderExistingFiles();
}

function renderExistingFiles() {
  const wrap = $("existingFilesWrap");
  const container = $("existingFiles");
  if (!editingFiles.length) {
    wrap.hidden = true;
    container.innerHTML = "";
    return;
  }
  wrap.hidden = false;
  container.innerHTML = editingFiles.map(file => `
    <div class="file-chip">
      <div class="file-chip-name">
        <span class="fmt-badge fmt-${escapeHtml(file.file_ext)}">${escapeHtml(file.file_ext.toUpperCase())}</span>
        <span>${escapeHtml(file.file_name)} (${formatBytes(file.file_size)})</span>
      </div>
      <div class="row-actions">
        <button class="outline tiny" data-download-file="${escapeHtml(file.id)}" type="button">Test</button>
        <button class="outline tiny danger-btn" data-remove-existing-file="${escapeHtml(file.id)}" type="button">Remove</button>
      </div>
    </div>
  `).join("");
}

function renderPendingFiles() {
  const wrap = $("pendingFilesWrap");
  const container = $("pendingFiles");
  if (!pendingFiles.length) {
    wrap.hidden = true;
    container.innerHTML = "";
    return;
  }
  wrap.hidden = false;
  container.innerHTML = pendingFiles.map((file, idx) => {
    const ext = getExtension(file.name);
    return `
      <div class="file-chip">
        <div class="file-chip-name">
          <span class="fmt-badge fmt-${escapeHtml(ext)}">${escapeHtml(ext.toUpperCase())}</span>
          <span>${escapeHtml(file.name)} (${formatBytes(file.size)})</span>
        </div>
        <button class="outline tiny danger-btn" data-remove-pending-file="${idx}" type="button">×</button>
      </div>
    `;
  }).join("");
}

function resetForm() {
  $("productForm").reset();
  $("productId").value = "";
  $("productActive").checked = true;
  $("formTitle").innerHTML = 'ADD <em>PRODUCT.</em>';
  $("saveProduct").textContent = "Save product";
  editingFiles = [];
  pendingFiles = [];
  renderExistingFiles();
  renderPendingFiles();
}

async function generateDownloadLinksForOrder(orderId) {
  const order = orders.find(o => o.id === orderId);
  if (!order) return 0;

  const items = order.order_items || [];
  const productIds = [...new Set(items.map(item => item.product_id).filter(Boolean))];

  if (!productIds.length) return 0;

  const { data: files, error: filesError } = await supabase
    .from("product_files")
    .select("id,product_id,file_name,file_ext,file_size,storage_path")
    .in("product_id", productIds);

  if (filesError) throw filesError;

  const expiresAt = new Date(Date.now() + DOWNLOAD_LINK_TTL_SECONDS * 1000).toISOString();
  let totalLinks = 0;

  for (const item of items) {
    const itemFiles = (files || []).filter(f => f.product_id === item.product_id);
    const links = [];

    for (const file of itemFiles) {
      const { data: signed, error: signError } = await supabase.storage
        .from("product-files")
        .createSignedUrl(file.storage_path, DOWNLOAD_LINK_TTL_SECONDS, {
          download: file.file_name
        });

      if (signError) throw signError;

      links.push({
        file_name: file.file_name,
        file_ext: file.file_ext,
        file_size: file.file_size,
        url: signed.signedUrl
      });
    }

    const { error: updateError } = await supabase
      .from("order_items")
      .update({
        download_links: links,
        download_expires_at: links.length ? expiresAt : null
      })
      .eq("id", item.id);

    if (updateError) throw updateError;
    totalLinks += links.length;
  }

  return totalLinks;
}

async function clearDownloadLinksForOrder(orderId) {
  const { error } = await supabase
    .from("order_items")
    .update({ download_links: [], download_expires_at: null })
    .eq("order_id", orderId);
  if (error) throw error;
}

$("loginForm").addEventListener("submit", async event => {
  event.preventDefault();
  if (!supabase) {
    msg("loginMessage", "Setup required: check SUPABASE_URL and SUPABASE_ANON_KEY in config.js.");
    return;
  }

  const email = resolveLoginEmail($("username").value);
  const password = $("password").value;

  if (!email) {
    msg("loginMessage", `Enter a valid Supabase Auth email (or username "${ADMIN_USERNAME_ALIAS}").`);
    return;
  }

  $("loginButton").disabled = true;
  msg("loginMessage", "Signing in securely...");

  try {
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) {
      msg("loginMessage", "Login failed: " + error.message);
      return;
    }
    $("password").value = "";
    await checkAdmin();
  } catch (error) {
    msg("loginMessage", error.message || "Could not sign in.");
  } finally {
    $("loginButton").disabled = false;
  }
});

$("logoutButton").addEventListener("click", async () => {
  if (supabase) {
    await supabase.auth.signOut();
  }
  showDashboard(false);
  $("loginForm").reset();
  resetForm();
  msg("loginMessage", "Signed out.");
});

$("resetForm").addEventListener("click", () => {
  resetForm();
  msg("productMessage", "");
});

$("productFiles").addEventListener("change", event => {
  const selected = Array.from(event.target.files || []);
  const errors = [];

  for (const file of selected) {
    const ext = getExtension(file.name);
    if (!ALLOWED_FILE_EXTS.includes(ext)) {
      errors.push(`${file.name}: only .zip, .xml, and .aep files are allowed.`);
      continue;
    }
    if (file.size > MAX_PROJECT_FILE_SIZE) {
      errors.push(`${file.name}: exceeds 50 MB limit.`);
      continue;
    }
    pendingFiles.push(file);
  }

  event.target.value = "";
  renderPendingFiles();
  msg("productMessage", errors.length ? errors.join(" ") : "");
});

$("pendingFiles").addEventListener("click", event => {
  const btn = event.target.closest("[data-remove-pending-file]");
  if (!btn) return;
  const idx = Number(btn.dataset.removePendingFile);
  if (!Number.isNaN(idx)) {
    pendingFiles.splice(idx, 1);
    renderPendingFiles();
  }
});

$("existingFiles").addEventListener("click", async event => {
  const dlBtn = event.target.closest("[data-download-file]");
  if (dlBtn) {
    const file = editingFiles.find(f => f.id === dlBtn.dataset.downloadFile);
    if (!file) return;
    const { data, error } = await supabase.storage
      .from("product-files")
      .createSignedUrl(file.storage_path, 300, { download: file.file_name });
    if (error) {
      toast("Download failed: " + error.message);
      return;
    }
    window.open(safeUrl(data.signedUrl), "_blank", "noopener,noreferrer");
    return;
  }

  const removeBtn = event.target.closest("[data-remove-existing-file]");
  if (!removeBtn) return;
  if (!armInlineConfirm(removeBtn, "Remove", "Confirm?")) return;

  const file = editingFiles.find(f => f.id === removeBtn.dataset.removeExistingFile);
  if (!file) return;

  const { error: dbError } = await supabase
    .from("product_files")
    .delete()
    .eq("id", file.id);

  if (dbError) {
    toast("Could not remove file: " + dbError.message);
    return;
  }

  const { error: storageError } = await supabase.storage
    .from("product-files")
    .remove([file.storage_path]);

  if (storageError) {
    console.warn("Storage cleanup warning:", storageError);
  }

  toast(`Removed ${file.file_name}.`);
  await loadProductFiles(file.product_id);
  await loadProducts();
});

$("adminProducts").addEventListener("click", async event => {
  const editButton = event.target.closest("[data-edit]");
  const deleteButton = event.target.closest("[data-delete]");

  if (editButton) {
    const product = products.find(item => item.id === editButton.dataset.edit);
    if (!product) return;

    $("productId").value = product.id;
    $("productName").value = product.name;
    $("productCategory").value = product.category;
    $("productPrice").value = product.price;
    $("productDescription").value = product.description || "";
    $("productActive").checked = product.active;
    $("formTitle").innerHTML = 'EDIT <em>PRODUCT.</em>';
    $("saveProduct").textContent = "Update product";
    pendingFiles = [];
    renderPendingFiles();
    msg("productMessage", "");
    await loadProductFiles(product.id);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  if (deleteButton) {
    if (!armInlineConfirm(deleteButton, "Delete", "Confirm?")) return;

    const productId = deleteButton.dataset.delete;
    const { data: files } = await supabase
      .from("product_files")
      .select("storage_path")
      .eq("product_id", productId);

    if (files?.length) {
      const paths = files.map(f => f.storage_path).filter(Boolean);
      if (paths.length) {
        await supabase.storage.from("product-files").remove(paths);
      }
    }

    const { error } = await supabase
      .from("products")
      .delete()
      .eq("id", productId);

    if (error) {
      toast(error.message);
      return;
    }

    if ($("productId").value === productId) {
      resetForm();
    }

    toast("Product deleted.");
    await loadProducts();
  }
});

$("productForm").addEventListener("submit", async event => {
  event.preventDefault();

  $("saveProduct").disabled = true;
  msg("productMessage", "Saving product...");

  try {
    let id = $("productId").value;
    const name = $("productName").value.trim();
    const category = $("productCategory").value;
    const price = Number($("productPrice").value);
    const description = $("productDescription").value.trim();
    const active = $("productActive").checked;
    const imageFile = $("productImage").files[0];

    let image_url = id
      ? products.find(product => product.id === id)?.image_url || null
      : null;

    if (imageFile) {
      if (!ALLOWED_IMAGE_TYPES.includes(imageFile.type)) {
        msg("productMessage", "Preview image must be PNG, JPG or WEBP.");
        return;
      }
      if (imageFile.size > MAX_IMAGE_SIZE) {
        msg("productMessage", "Preview image must be 5 MB or smaller.");
        return;
      }

      const ext = getExtension(imageFile.name) || "png";
      const storagePath = `${crypto.randomUUID()}.${ext}`;

      const { error: uploadError } = await supabase.storage
        .from("product-images")
        .upload(storagePath, imageFile, {
          upsert: false,
          contentType: imageFile.type
        });

      if (uploadError) {
        msg("productMessage", "Image upload failed: " + uploadError.message);
        return;
      }

      const { data } = supabase.storage
        .from("product-images")
        .getPublicUrl(storagePath);

      image_url = data.publicUrl;
    }

    const payload = { name, category, price, description, active, image_url };

    if (id) {
      const { error } = await supabase.from("products").update(payload).eq("id", id);
      if (error) {
        msg("productMessage", error.message);
        return;
      }
    } else {
      const { data, error } = await supabase
        .from("products")
        .insert(payload)
        .select("id")
        .single();
      if (error) {
        msg("productMessage", error.message);
        return;
      }
      id = data.id;
    }

    // Upload attached .zip / .xml / .aep project files to private bucket
    if (pendingFiles.length) {
      for (let i = 0; i < pendingFiles.length; i++) {
        const file = pendingFiles[i];
        const ext = getExtension(file.name);
        msg("productMessage", `Uploading project file ${i + 1}/${pendingFiles.length}: ${file.name}...`);

        const baseName = file.name
          .replace(/\.[^/.]+$/, "")
          .replace(/[^a-zA-Z0-9_-]+/g, "_")
          .replace(/^_+|_+$/g, "")
          .slice(0, 60) || "project";
        const storagePath = `${id}/${crypto.randomUUID()}-${baseName}.${ext}`;

        const { error: fileUploadError } = await supabase.storage
          .from("product-files")
          .upload(storagePath, file, {
            upsert: false,
            contentType: file.type || "application/octet-stream"
          });

        if (fileUploadError) {
          msg("productMessage", `Product saved, but uploading "${file.name}" failed: ${fileUploadError.message}`);
          await loadProducts();
          await loadProductFiles(id);
          return;
        }

        const { error: metaError } = await supabase
          .from("product_files")
          .insert({
            product_id: id,
            file_name: file.name,
            file_ext: ext,
            file_size: file.size,
            storage_path: storagePath
          });

        if (metaError) {
          await supabase.storage.from("product-files").remove([storagePath]);
          msg("productMessage", `Could not save metadata for "${file.name}": ${metaError.message}`);
          await loadProducts();
          await loadProductFiles(id);
          return;
        }
      }
    }

    msg("productMessage", "Saved successfully.");
    resetForm();
    await loadProducts();
  } catch (error) {
    msg("productMessage", error.message || "Could not save product.");
  } finally {
    $("saveProduct").disabled = false;
  }
});

$("adminOrders").addEventListener("change", async event => {
  const select = event.target.closest("[data-status]");
  if (!select) return;

  const orderId = select.dataset.status;
  const newStatus = select.value;
  select.disabled = true;

  try {
    const { error } = await supabase
      .from("orders")
      .update({ status: newStatus })
      .eq("id", orderId);

    if (error) {
      toast(error.message);
      await loadOrders();
      return;
    }

    if (newStatus === "paid" || newStatus === "delivered") {
      const count = await generateDownloadLinksForOrder(orderId);
      toast(count
        ? `Status updated to ${newStatus}. Generated ${count} download link(s)!`
        : `Status updated to ${newStatus}.`);
    } else {
      await clearDownloadLinksForOrder(orderId);
      toast(`Status updated to ${newStatus}. Download links revoked.`);
    }

    await loadOrders();
  } catch (error) {
    toast("Order update error: " + (error.message || error));
    await loadOrders();
  } finally {
    select.disabled = false;
  }
});

$("adminOrders").addEventListener("click", async event => {
  const refreshBtn = event.target.closest("[data-refresh-links]");
  if (refreshBtn) {
    const orderId = refreshBtn.dataset.refreshLinks;
    refreshBtn.disabled = true;
    try {
      const count = await generateDownloadLinksForOrder(orderId);
      toast(count ? `Generated ${count} fresh 7-day download link(s)!` : "No project files attached to this order's products.");
      await loadOrders();
    } catch (error) {
      toast("Could not generate links: " + (error.message || error));
    } finally {
      refreshBtn.disabled = false;
    }
    return;
  }

  const copyBtn = event.target.closest("[data-copy-order-links]");
  if (copyBtn) {
    const order = orders.find(o => o.id === copyBtn.dataset.copyOrderLinks);
    if (!order) return;
    const lines = [];
    for (const item of order.order_items || []) {
      for (const link of item.download_links || []) {
        lines.push(`${item.product_name} — ${link.file_name}:\n${link.url}`);
      }
    }
    if (!lines.length) {
      toast("No links to copy.");
      return;
    }
    navigator.clipboard?.writeText(lines.join("\n\n"))
      .then(() => toast("Download links copied! Send them to the buyer."))
      .catch(() => toast("Could not copy automatically."));
  }
});

async function initialize() {
  if (!configured) {
    $("loginButton").disabled = true;
    msg("loginMessage", "Setup required: check the Supabase URL and publishable key in config.js.");
    return;
  }
  await checkAdmin();
}

initialize();
