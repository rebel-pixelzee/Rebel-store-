# Rebely Store (Fixed Admin Auth + XML / Nova AEP / ZIP Delivery)

## What Was Fixed & Added
1. **Real Supabase Auth in Admin Panel (`admin.js`, `admin.html`)**
   - Removed the insecure hardcoded demo login.
   - Now uses real `supabase.auth.signInWithPassword(...)` with session persistence.
   - Accepts either your full Supabase Auth **email** or the username alias `itzrebel` (configured in `config.js` as `ADMIN_AUTH_EMAIL`).
   - Checks `public.is_admin()` after login so only users with `role = 'admin'` in `public.profiles` can access the dashboard.
   - Zero passwords or secret keys are stored in code.

2. **Private Project Files Support (`.zip`, `.xml`, `.aep`)**
   - Upload **multiple** `.zip`, `.xml`, and Nova `.aep` files per product (up to 50 MB each).
   - Stored in a **private** Supabase Storage bucket (`product-files`, `public = false`), so nobody can download paid files without paying.
   - Storefront product cards automatically display `XML`, `AEP`, and `ZIP` badges (`products.file_formats` synced by trigger — no private paths leaked).

3. **Secure Post-Purchase Delivery**
   - When you verify a UPI payment and change an order's status to **Paid** or **Delivered** in `admin.html`, it automatically generates private **7-day signed download links** for all attached project files.
   - You can copy/send those links directly from the Admin Panel **or** refresh them anytime.
   - Customers can also click **Downloads** on `index.html` and enter their **Order Reference + Contact** to unlock and download their `.zip` / `.xml` / `.aep` files once marked Paid/Delivered.
   - Switching an order back to `pending` or `cancelled` automatically revokes its download links.

---

## Setup Steps (Important)

### 1. Run `supabase.sql` in Supabase SQL Editor
Open your Supabase project → **SQL Editor** → paste and run the entire `supabase.sql` file.
This is safe to re-run on an existing project and creates/upgrades:
- `public.product_files` table + automatic `file_formats` sync trigger
- `download_links` & `download_expires_at` columns on `public.order_items`
- `public.get_order_downloads(uuid, text)` secure customer lookup RPC
- Private `product-files` storage bucket (`public = false`, 50 MB limit) + admin-only policies

### 2. Confirm Your Admin User & Password in Supabase Auth
1. Go to **Supabase Dashboard → Authentication → Users**.
2. Make sure your admin user exists (e.g. `gwrebel07@gmail.com`) and set/reset a **new strong password** there.
3. Copy that user's **User UID** and make sure it has `role = 'admin'` in `public.profiles`:
   ```sql
   insert into public.profiles (user_id, role)
   values ('PASTE_YOUR_AUTH_USER_UID_HERE', 'admin')
   on conflict (user_id) do update set role = 'admin';
   ```
4. If you ever shared a Supabase secret / `service_role` key in chat before, **rotate/revoke it** in **Project Settings → API Keys**.

### 3. Update `config.js`
Replace `YOUR-UPI-ID@upi` with your real UPI ID so customers can pay using the UPI button.
If your Supabase Auth admin email is different from `gwrebel07@gmail.com`, update `ADMIN_AUTH_EMAIL` in `config.js`.

### 4. Deploy to GitHub Pages
Upload all files from this folder (`index.html`, `admin.html`, `app.js`, `admin.js`, `config.js`, `styles.css`, `README.md`) to your GitHub repository and commit to your GitHub Pages branch.

*(Note: Keep `supabase.sql` handy to run in Supabase; you don't even need to put it in a public repo if you prefer.)*
