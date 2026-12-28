# Rebely Store — Peak Edition (Optimized Glassmorphism + Full Working Admin)

## Everything Included
1. **Mobile-Optimized Glassmorphism UI (`styles.css`)**
   - GPU-friendly dark violet frosted glass UI, ambient mesh glow orbs, shimmer headings, floating hero poster, and lazy-loaded product images.
   - Sticky **Top News Headline Bar** directly above the glass header.
   - Honors `[hidden]` globally so no empty/broken QR boxes ever appear.

2. **Complete Storefront (`index.html`, `app.js`)**
   - **Product Detail Preview Modal**: Tap any product to see full preview, `.ZIP`/`.XML`/`.AEP` badges, full description, **Add to Bag**, and one-tap **Buy Now ↗**.
   - **Category Filters + Debounced Search + Sort** (`Newest`, `Price: Low → High`, `Price: High → Low`, `With Project Files`).
   - **Bag Drawer with `− / +` Quantity Steppers**.
   - **Instant Payment-Accept File Unlock**: Open `orderModal` polls every 4s (and immediately on returning from GPay/PhonePe/Paytm) so the moment you tap **Accept Payment**, buyers get direct **Download ↓** buttons automatically!
   - **Recent Orders History**: Saves last 5 orders locally for 1-tap re-download inside **Downloads**.
   - **Add Funds / Quick UPI Pay**: Live QR scanner + Copy UPI + Open UPI App + UTR payment request form.
   - **Floating Glass BGM Player**: Play/pause, mute/unmute toggle (saved), pulsing equalizer bars, first-tap mobile unlock, and clear error status.

3. **Pro Admin Control Center (`admin.html`, `admin.js`)**
   - Real **Supabase Auth** (`email` or username alias `itzrebel`) + `public.is_admin()` check.
   - **Live System Health Status Bar**: Checks `Products DB`, `Project Files (ZIP/XML/AEP)`, `Store Settings`, `Fund Requests`, and `UPI / QR Ready` at a glance.
   - **4 KPI Cards**: `Products`, `Orders`, `Pending`, and **`Revenue (₹)`**.
   - **Orders Management**: Filter pills (`All`, `Pending`, `Paid`, `Delivered`, `Cancelled`), search bar, and one-tap **`✓ Accept Payment & Send ZIP/XML/AEP Files`** button.
   - **Store Settings**: Edit **UPI ID**, **Payee Name**, **QR Scanner image**, **BGM song** (auto-enables on upload/URL), and **Top News Headline text**.
   - **Products Management**: Multiple `.zip`, `.xml`, Nova `.aep` files (max 50 MB each, private bucket), search bar, one-tap **`Hide / Show`**, inline 2-click delete confirm.
   - **Header Quick Actions**: `↻ Refresh`, `Copy store link`, `Log out`.

---

## Setup Steps (If Fresh or Upgrading)
1. **Run `supabase.sql`** once in **Supabase Dashboard → SQL Editor → New Query** (100% safe to re-run, keeps all existing products and orders).
2. **Upload all files** (`index.html`, `admin.html`, `app.js`, `admin.js`, `config.js`, `styles.css`, `README.md`) to your **GitHub repo** and hard-refresh your live site.
3. Open **Admin Panel** and check the **System Health pills** — all 5 should turn green once `supabase.sql` is run and your **UPI ID / QR / BGM / News** are saved!
