import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { SUPABASE_URL, SUPABASE_ANON_KEY } from "./config.js";

const $ = id => document.getElementById(id);
const money = n => "₹" + Number(n || 0).toLocaleString("en-IN");

const configured =
  SUPABASE_URL.startsWith("https://") &&
  SUPABASE_ANON_KEY.startsWith("sb_publishable_");

const supabase = configured
  ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY)
  : null;

let session = null;
let products = [];
let orders = [];
let checkingAdmin = false;

function msg(id, value) {
  $(id).textContent = value;
}

function toast(value) {
  $("toast").textContent = value;
  $("toast").style.display = "block";
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => {
    $("toast").style.display = "none";
  }, 3000);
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

function showDashboard(show) {
  $("loginPanel").hidden = show;
  $("dashboard").hidden = !show;
}

async function checkAdmin() {
  if (checkingAdmin) return;
  checkingAdmin = true;

  try {
    if (!session) {
      showDashboard(false);
      return;
    }

    // Access is granted by the server-side profiles.role value,
    // not by a hardcoded email address in this browser file.
    const { data, error } = await supabase.rpc("is_admin");

    if (error || data !== true) {
      await supabase.auth.signOut();
      session = null;
      showDashboard(false);
      msg(
        "loginMessage",
        "This account signed in, but it is not an admin. Add this user's UUID to public.profiles with role = admin."
      );
      return;
    }

    $("adminEmail").textContent = session.user.email || "Admin account";
    msg("loginMessage", "");
    showDashboard(true);
    await refresh();
  } finally {
    checkingAdmin = false;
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
        ? `<img src="${escapeHtml(product.image_url)}" alt="">`
        : ""}
      <div style="flex:1">
        <b>${escapeHtml(product.name)}</b>
        <div class="order-meta">
          ${escapeHtml(product.category)} · ${money(product.price)} ·
          ${product.active ? "Visible" : "Hidden"}
        </div>
      </div>
      <div class="row-actions">
        <button class="outline tiny" data-edit="${escapeHtml(product.id)}" type="button">Edit</button>
        <button class="outline tiny" data-delete="${escapeHtml(product.id)}" type="button">Delete</button>
      </div>
    </div>
  `).join("") || "<p class='muted'>No products yet. Add your first drop.</p>";
}

async function loadOrders() {
  const { data, error } = await supabase
    .from("orders")
    .select("id,customer_name,contact,total,status,created_at,order_items(product_name,quantity,unit_price)")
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

  $("adminOrders").innerHTML = orders.map(order => `
    <article class="order-card">
      <div class="order-top">
        <b>${escapeHtml(order.id)}</b>
        <b>${money(order.total)}</b>
      </div>
      <p class="order-meta">
        ${escapeHtml(order.customer_name)} · ${escapeHtml(order.contact)}<br>
        ${new Date(order.created_at).toLocaleString()}<br>
        ${(order.order_items || []).map(item =>
          `${escapeHtml(item.product_name)} × ${item.quantity} (${money(item.unit_price)})`
        ).join("<br>")}
      </p>
      <div class="order-top">
        <span class="order-meta">Status: ${escapeHtml(order.status)}</span>
        <select data-status="${escapeHtml(order.id)}">
          <option value="pending" ${order.status === "pending" ? "selected" : ""}>Pending</option>
          <option value="paid" ${order.status === "paid" ? "selected" : ""}>Paid</option>
          <option value="delivered" ${order.status === "delivered" ? "selected" : ""}>Delivered</option>
          <option value="cancelled" ${order.status === "cancelled" ? "selected" : ""}>Cancelled</option>
        </select>
      </div>
    </article>
  `).join("") || "<p class='muted'>No customer orders yet.</p>";
}

// PASSWORDLESS LOGIN: send a one-time sign-in link to the entered email.
// The account must already exist and must have role='admin' in public.profiles.
$("loginForm").addEventListener("submit", async event => {
  event.preventDefault();

  if (!supabase) {
    msg("loginMessage", "Supabase is not configured. Check config.js.");
    return;
  }

  const email = $("email").value.trim().toLowerCase();
  if (!email) {
    msg("loginMessage", "Enter your email address.");
    return;
  }

  $("loginButton").disabled = true;
  msg("loginMessage", "Sending secure sign-in link...");

  try {
    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: {
        // Supabase must allow this exact site URL under Authentication > URL Configuration.
        emailRedirectTo: window.location.href.split("#")[0],
        shouldCreateUser: false
      }
    });

    if (error) {
      msg("loginMessage", error.message);
      return;
    }

    msg("loginMessage", "If this email has an existing account, a secure sign-in link has been sent. Check your inbox and spam folder.");
  } catch (error) {
    msg("loginMessage", error.message || "Could not send sign-in link. Please try again.");
  } finally {
    $("loginButton").disabled = false;
  }
});

$("logoutButton").addEventListener("click", async () => {
  if (!supabase) return;

  const { error } = await supabase.auth.signOut();
  if (error) {
    toast(error.message);
    return;
  }

  session = null;
  showDashboard(false);
  msg("loginMessage", "Signed out.");
});

$("resetForm").addEventListener("click", resetForm);

function resetForm() {
  $("productForm").reset();
  $("productId").value = "";
  $("productActive").checked = true;
  $("formTitle").innerHTML = 'ADD <em>PRODUCT.</em>';
  $("saveProduct").textContent = "Save product";
}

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
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  if (deleteButton) {
    if (!confirm("Delete this product? Existing order history will remain.")) return;

    const { error } = await supabase
      .from("products")
      .delete()
      .eq("id", deleteButton.dataset.delete);

    if (error) {
      toast(error.message);
      return;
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
    const id = $("productId").value;
    const name = $("productName").value.trim();
    const category = $("productCategory").value;
    const price = Number($("productPrice").value);
    const description = $("productDescription").value.trim();
    const active = $("productActive").checked;
    const file = $("productImage").files[0];

    let image_url = id
      ? products.find(product => product.id === id)?.image_url || null
      : null;

    if (file) {
      const allowedTypes = ["image/png", "image/jpeg", "image/webp"];

      if (!allowedTypes.includes(file.type)) {
        msg("productMessage", "Use a PNG, JPG or WEBP image.");
        return;
      }

      if (file.size > 5 * 1024 * 1024) {
        msg("productMessage", "Image must be 5 MB or smaller.");
        return;
      }

      const extension = file.name.split(".").pop().toLowerCase();
      const storagePath = `${crypto.randomUUID()}.${extension}`;

      const { error: uploadError } = await supabase.storage
        .from("product-images")
        .upload(storagePath, file, {
          upsert: false,
          contentType: file.type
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
    msg("productMessage", error.message || "Could not save product.");
  } finally {
    $("saveProduct").disabled = false;
  }
});

$("adminOrders").addEventListener("change", async event => {
  const select = event.target.closest("[data-status]");
  if (!select) return;

  const { error } = await supabase
    .from("orders")
    .update({ status: select.value })
    .eq("id", select.dataset.status);

  if (error) {
    toast(error.message);
    await loadOrders();
    return;
  }

  toast("Order status updated.");
  await loadOrders();
});

async function initialize() {
  if (!configured) {
    msg("loginMessage", "Setup required: check the Supabase URL and publishable key in config.js.");
    return;
  }

  const { data, error } = await supabase.auth.getSession();

  if (error) {
    msg("loginMessage", error.message);
    return;
  }

  session = data.session;
  await checkAdmin();

  // Supabase recommends keeping auth-state callbacks free of other Supabase
  // calls; schedule the admin check after the callback returns.
  supabase.auth.onAuthStateChange((_event, newSession) => {
    session = newSession;
    if (!newSession) {
      showDashboard(false);
    } else {
      setTimeout(() => checkAdmin(), 0);
    }
  });
}

initialize();
