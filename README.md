# Rebely Store 😺 — Online Admin Edition

This project is a GitHub Pages storefront connected to Supabase for shared products, image storage, customer order requests and authenticated admin management.

## Files
- `index.html` — public storefront
- `admin.html` — private admin login and dashboard
- `app.js`, `admin.js` — storefront/admin logic
- `config.js` — Supabase public project URL/key and UPI details
- `styles.css` — responsive dark-purple/neon UI
- `supabase.sql` — database tables, RPC and Row Level Security policies

## 1. Create Supabase project
1. Create a project at https://supabase.com/.
2. Open SQL Editor, paste all of `supabase.sql`, and run it.
3. In Project Settings → API, copy the Project URL and anon/public key.
4. Open `config.js`, replace `YOUR-PROJECT` and `YOUR_SUPABASE_ANON_KEY`.
5. Set the store UPI ID and payee name in `config.js`. Do not commit private banking credentials or a service_role key.

## 2. Create your admin account
1. In Supabase Authentication → Providers, keep Email enabled.
2. In Authentication → Users, create/invite your own admin email account and set a strong unique password. Disable public sign-ups in Auth settings if you do not need customer accounts.
3. Copy that user's UUID from the Users page.
4. In SQL Editor run this, replacing the UUID:
   `insert into public.profiles(user_id,role) values ('PASTE-ADMIN-USER-UUID','admin') on conflict (user_id) do update set role='admin';`
5. Open `https://YOUR-GITHUB-USERNAME.github.io/YOUR-REPO/admin.html` and sign in.

The admin URL is intentionally not a security boundary. Authentication plus database RLS is the security boundary. Do not rely on a hidden URL or a client-side password.

## 3. Publish on GitHub Pages
Upload all files to the repository root, commit to `main`, then Settings → Pages → Deploy from a branch → `main` → `/(root)`. Wait for the Pages deployment to finish. Open the published URL.

## 4. How it works
- Everyone can read active products.
- Only an authenticated user with `profiles.role='admin'` can add/edit/delete products, upload images, read orders and update order status.
- Customer checkout calls the `place_order` database function. It calculates prices from the database and creates a pending order.
- Orders and products are shared across devices because they live in Supabase.
- Product preview images are stored in the public `product-images` bucket; only admins can upload/manage them.

## Payment and order safety
UPI is a payment-app handoff only. This static website cannot verify payment. Check your bank/UPI app independently before changing an order to `paid` or `delivered`. Never ask customers for UPI PIN, OTP or banking passwords. Automatic payment confirmation needs a payment provider and a trusted server-side webhook/backend; never put secret keys in GitHub.

## Important deployment notes
- GitHub Pages is static hosting; Supabase is the backend.
- The anon/public key is designed to be used in a browser when Row Level Security is correctly enabled. Never expose the Supabase `service_role` key.
- Add rate limiting / CAPTCHA / spam protection before accepting significant public traffic. Consider collecting only the minimum customer information needed and publish clear privacy, refund and delivery terms.
- Only sell assets you created or are licensed to distribute.
