# Rebely Store v2 (Fixed Auth + XML/AEP/ZIP + UPI/QR + BGM + News Ticker)

## What Was Fixed & Added
1. **Store Product Loading Fix (`app.js`)**
   - Added backward-compatible fallback so products always load in the store even if `file_formats` hasn't been added yet.
   - Displays the exact Supabase error if loading fails.

2. **Working Admin Panel Auth (`admin.js`, `admin.html`)**
   - Real `supabase.auth.signInWithPassword(...)` with session persistence and `public.is_admin()` check.
   - Accepts either your Supabase Auth email or username alias `itzrebel` (configured in `config.js`).
   - Zero hardcoded passwords or secret keys.

3. **Private Project Files (`.zip`, `.xml`, Nova `.aep`)**
   - Attach multiple `.zip`, `.xml`, `.aep` files per product (max 50 MB each) stored in the **private** `product-files` bucket.
   - Marking an order **Paid** or **Delivered** auto-generates 7-day signed download links.
   - Buyers unlock their files anytime via **Downloads** (Order Reference + Contact).

4. **Admin-Controlled UPI, QR Scanner & Add Funds**
   - **Admin Panel → Store Settings**: update your **UPI ID**, **Payee Name**, and upload your own **QR Scanner image** (PNG/JPG/WEBP). If no custom QR image is uploaded, a live exact-amount QR code is auto-generated from your UPI ID.
   - Buyers can pay inside **Order Checkout** or via **₹ Add Funds / UPI Pay** (Hero & Bag drawer) and submit their UTR/payment reference, which shows up in **Admin Panel → Add Funds Requests**.

5. **BGM Music Player, Animated News Ticker & UI Animations**
   - **Admin Panel → Store Settings**: upload a **BGM song** (`.mp3`, `.m4a`, `.wav`, `.ogg`, max 15 MB) or paste a direct audio URL, set song title, and toggle on/off.
   - Edit the scrolling **News Ticker** text and toggle it on/off.
   - Smooth neon animations (floating hero poster, shimmering gradient headings, marquee ticker, card hover lifts, pulsing BGM equalizer) that respect `prefers-reduced-motion`.

---

## Setup Steps (Important)
1. **Run the entire updated `supabase.sql`** in **Supabase Dashboard → SQL Editor → New Query**.
   This safely upgrades existing tables without deleting your products/orders and creates:
   - `public.product_files` + sync trigger
   - `public.site_settings` (single row `id = 1`)
   - `public.fund_requests` + `submit_fund_request(...)` RPC
   - `public.get_order_downloads(...)` RPC
   - Storage buckets: `product-images` (public), `product-files` (private, 50 MB), `store-media` (public, 15 MB)
   - Admin role grant for `901250ba-5b82-4827-92ba-cddcbf45c8c0`
2. **Upload all updated files** (`index.html`, `admin.html`, `app.js`, `admin.js`, `config.js`, `styles.css`, `README.md`) to your **GitHub repo** and hard-refresh the live site.
3. Open **Admin Panel → Store Settings** to set your **UPI ID**, upload your **QR Scanner**, upload your **BGM song**, and edit your **News Ticker** text!
