
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

// SUPABASE CONFIGURATION
const SUPABASE_URL = "https://ipkooegrlrhomwqjwspu.supabase.co";

const SUPABASE_ANON_KEY =
  "sb_publishable_P_znvVN93Jz_a4ym-qCa_A_zvDNLGck";

const $ = id => document.getElementById(id);
const money = n => "₹" + Number(n).toLocaleString("en-IN");

const ADMIN_EMAIL = "xrebel.mog7@gmail.com";

const configured =
  SUPABASE_URL.startsWith("https://") &&
  SUPABASE_ANON_KEY.startsWith("sb_publishable_");

const supabase = configured
  ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY)
  : null;

let session = null, products = [], orders = [];

function msg(id, s) {
  $(id).textContent = s;
}

function toast(s) {
  $("toast").textContent = s;
  $("toast").style.display = "block";
  clearTimeout(toast.t);
  toast.t = setTimeout(() => {
    $("toast").style.display = "none";
  }, 2500);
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

function showDashboard(on) {
  $("loginPanel").hidden = on;
  $("dashboard").hidden = !on;
}

async function checkAdmin() {
  if (!session) {
    showDashboard(false);
    return;
  }

  if (session.user.email?.toLowerCase() !== ADMIN_EMAIL) {
    await supabase.auth.signOut();
    session = null;
    showDashboard(false);
    msg("loginMessage", "Access denied. Unauthorized email.");
    return;
  }

  const { data, error } = await supabase.rpc("is_admin");

  if (error || data !== true) {
    await supabase.auth.signOut();
    session = null;
    showDashboard(false);
    msg("loginMessage",
      "Admin authorization failed. Check your Supabase admin role.");
    return;
  }

  $("adminEmail").textContent = session.user.email || "Signed in";
  showDashboard(true);
  await refresh();
}

async function refresh() {
  await Promise.all([loadProducts(), loadOrders()]);
}

async function loadProducts() {
  const { data, error } = await supabase
    .from("products")
    .select("*")
    .order("created_at", { ascending: false });

  if (error) return toast(error.message);

  products = data || [];
  $("productCount").textContent = products.length;

  $("adminProducts").innerHTML = products.map(p =>
    `<div class="admin-row">
      ${p.image_url
        ? `<img src="${escapeHtml(p.image_url)}" alt="">`
        : ""}
      <div style="flex:1">
        <b>${escapeHtml(p.name)}</b>
        <div class="order-meta">
          ${escapeHtml(p.category)} · ${money(p.price)} ·
          ${p.active ? "Visible" : "Hidden"}
        </div>
      </div>
      <div class="row-actions">
        <button class="outline tiny" data-edit="${escapeHtml(p.id)}">Edit</button>
        <button class="outline tiny" data-delete="${escapeHtml(p.id)}">Delete</button>
      </div>
    </div>`
  ).join("") ||
    "<p class='muted'>No products yet. Add your first drop.</p>";
}

async function loadOrders() {
  const { data, error } = await supabase
    .from("orders")
    .select("id,customer_name,contact,total,status,created_at,order_items(product_name,quantity,unit_price)")
    .order("created_at", { ascending: false });

  if (error) {
    console.error(error);
    return toast("Orders: " + error.message);
  }

  orders = data || [];

  $("orderCount").textContent = orders.length;

  $("pendingCount").textContent =
    orders.filter(o => o.status === "pending").length;

  $("adminOrders").innerHTML = orders.map(o =>
    `<article class="order-card">
      <div class="order-top">
        <b>${escapeHtml(o.id)}</b>
        <b>${money(o.total)}</b>
      </div>
      <p class="order-meta">
        ${escapeHtml(o.customer_name)} · ${escapeHtml(o.contact)}<br>
        ${new Date(o.created_at).toLocaleString()}<br>
        ${(o.order_items || []).map(i =>
          `${escapeHtml(i.product_name)} × ${i.quantity} (${money(i.unit_price)})`
        ).join("<br>")}
      </p>
      <div class="order-top">
        <span class="order-meta">
          Status: ${escapeHtml(o.status)}
        </span>
        <select data-status="${escapeHtml(o.id)}">
          <option value="pending" ${o.status === "pending" ? "selected" : ""}>Pending</option>
          <option value="paid" ${o.status === "paid" ? "selected" : ""}>Paid</option>
          <option value="delivered" ${o.status === "delivered" ? "selected" : ""}>Delivered</option>
          <option value="cancelled" ${o.status === "cancelled" ? "selected" : ""}>Cancelled</option>
        </select>
      </div>
    </article>`
  ).join("") ||
    "<p class='muted'>No customer orders yet.</p>";
}

// ADMIN LOGIN
$("loginButton").onclick = async () => {
  if (!supabase) {
    return msg("loginMessage", "Supabase configuration required.");
  }

  const email = $("email").value.trim().toLowerCase();

  if (email !== ADMIN_EMAIL) {
    return msg("loginMessage",
      "Access denied. This email is not authorized.");
  }

  msg("loginMessage", "Signing in...");

  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password: $("password").value
  });

  if (error) return msg("loginMessage", error.message);

  session = data.session;
  await checkAdmin();
};

// ADMIN LOGOUT
$("logoutButton").onclick = async () => {
  await supabase.auth.signOut();
  session = null;
  showDashboard(false);
  msg("loginMessage", "Signed out.");
};

$("resetForm").onclick = resetForm;

function resetForm() {
  $("productForm").reset();
  $("productId").value = "";
  $("productActive").checked = true;
  $("formTitle").innerHTML = 'ADD <em>PRODUCT.</em>';
  $("saveProduct").textContent = "Save product";
}

// EDIT AND DELETE PRODUCTS
$("adminProducts").addEventListener("click", async e => {
  const edit = e.target.closest("[data-edit]");
  const del = e.target.closest("[data-delete]");

  if (edit) {
    const p = products.find(x => x.id === edit.dataset.edit);
    if (!p) return;

    $("productId").value = p.id;
    $("productName").value = p.name;
    $("productCategory").value = p.category;
    $("productPrice").value = p.price;
    $("productDescription").value = p.description;
    $("productActive").checked = p.active;

    $("formTitle").innerHTML = 'EDIT <em>PRODUCT.</em>';
    $("saveProduct").textContent = "Update product";

    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  if (del) {
    if (!confirm("Delete this product? Existing order history will remain."))
      return;

    const { error } = await supabase
      .from("products")
      .delete()
      .eq("id", del.dataset.delete);

    if (error) return toast(error.message);

    toast("Product deleted.");
    await loadProducts();
  }
});

// ADD AND UPDATE PRODUCTS
$("productForm").onsubmit = async e => {
  e.preventDefault();

  $("saveProduct").disabled = true;
  msg("productMessage", "Saving product...");

  try {
    const id = $("productId").value;
    const name = $("productName").value.trim();
    const category = $("productCategory").value;
    const price = Number($("productPrice").value);
    const description = $("productDescription").value.trim();
    const active = $("productActive").checked;
    const file = $("productImage").files[0];

    let image_url = id
      ? products.find(p => p.id === id)?.image_url || null
      : null;

    if (file) {
      if (file.size > 5 * 1024 * 1024) {
        msg("productMessage", "Image must be 5 MB or smaller.");
        return;
      }

      if (!file.type.startsWith("image/")) {
        msg("productMessage", "Please select a valid image.");
        return;
      }

      const ext = file.name.split(".").pop().toLowerCase();
      const path = `${crypto.randomUUID()}.${ext}`;

      const { error: uploadError } = await supabase.storage
        .from("product-images")
        .upload(path, file, {
          upsert: false,
          contentType: file.type
        });

      if (uploadError) {
        msg("productMessage",
          "Image upload failed: " + uploadError.message);
        return;
      }

      const { data } = supabase.storage
        .from("product-images")
        .getPublicUrl(path);

      image_url = data.publicUrl;
    }

    const payload = {
      name,
      category,
      price,
      description,
      active,
      image_url
    };

    const result = id
      ? await supabase.from("products").update(payload).eq("id", id)
      : await supabase.from("products").insert(payload);

    if (result.error) {
      msg("productMessage", result.error.message);
      return;
    }

    msg("productMessage", "Saved successfully.");
    resetForm();
    await loadProducts();

  } catch (error) {
    msg("productMessage", error.message);
  } finally {
    $("saveProduct").disabled = false;
  }
};

// UPDATE ORDER STATUS
$("adminOrders").addEventListener("change", async e => {
  const s = e.target.closest("[data-status]");
  if (!s) return;

  const { error } = await supabase
    .from("orders")
    .update({ status: s.value })
    .eq("id", s.dataset.status);

  if (error) {
    toast(error.message);
    await loadOrders();
    return;
  }

  toast("Order status updated.");
  await loadOrders();
});

// INITIALIZE SUPABASE SESSION
async function initialize() {
  if (!configured) {
    msg("loginMessage", "Supabase setup required.");
    return;
  }

  const { data, error } = await supabase.auth.getSession();

  if (error) {
    msg("loginMessage", error.message);
    return;
  }

  session = data.session;
  await checkAdmin();

  supabase.auth.onAuthStateChange((_event, newSession) => {
    session = newSession;
    checkAdmin();
  });
}

initialize();
