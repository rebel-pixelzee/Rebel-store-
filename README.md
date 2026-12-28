# Rebely Store 😺 — Updated Online Admin Edition

This project is a static storefront connected to Supabase. It includes a public product catalogue, image storage, customer order requests, and a protected admin dashboard.

## Included files
- `index.html` — public storefront
- `admin.html` — admin login and dashboard
- `app.js` — storefront logic
- `admin.js` — admin login, product and order management
- `config.js` — Supabase project URL, publishable key and UPI settings
- `styles.css` — responsive dark-purple/neon styling
- `supabase.sql` — database tables, RPC functions and Row Level Security policies

## Supabase configuration
`config.js` is already populated with this project's URL and publishable key.

The publishable key is intended for browser use with correctly configured Row Level Security. Never put a Supabase secret key or service_role key in `config.js`, JavaScript, HTML or GitHub.

## Admin login: use any email address you authorize
The login form no longer hardcodes one email address. You can type any email address that has a Supabase Auth account. **However, an authenticated account only gets admin access after you explicitly grant that account the `admin` role.** This is enforced by the database and RLS, not by hiding the admin page.

1. In Supabase → Authentication → Users, create/invite the email account you want to use.
2. Find that account's **User UID**.
3. In Supabase → SQL Editor, run this statement, replacing the UUID with that account's actual User UID:

   ```sql
   insert into public.profiles (user_id, role)
   values ('901250ba-5b82-4827-92ba-cddcbf45c8c0', 'admin')
   on conflict (user_id)
   do update set role = 'admin';
   ```

4. Open your deployed `/admin.html` page and sign in with that email and its Supabase password.
5. To authorize another email, create/invite that account and repeat the same SQL with its User UID.

To remove admin access from an account:

   ```sql
   update public.profiles
   set role = 'customer'
   where user_id = 'PASTE-USER-UUID-HERE';
   ```

Do **not** make every signed-in user an admin. That would let customers change products, view private orders and upload/delete images.

## Database setup
If you have not already run the database setup, open Supabase → SQL Editor, paste `supabase.sql`, and run it. The SQL creates the required tables, `is_admin()` and `place_order()` functions, RLS policies, and the `product-images` storage bucket.

If the SQL was already run, you generally only need to add the admin role for the chosen user as described above.

## Store payment settings
In `config.js`, replace `YOUR-UPI-ID@upi` with your store's UPI ID and update the payee name. Do not put banking passwords, UPI PINs, OTPs or private payment credentials in the website.

## Publish on GitHub Pages
Upload the project files to your repository, commit to the publishing branch, then configure GitHub Pages under repository Settings → Pages. Open the published site URL after deployment completes.

## Payment and order safety
UPI is only a payment-app handoff. This static website cannot independently verify payment. Check your bank/UPI app before changing an order to `paid` or `delivered`. Automatic payment confirmation requires a payment provider and a trusted server-side webhook/backend.

## Security note about the previously shared key
A Supabase secret key was shared in chat. Do not use it in this project. Rotate/revoke that secret key in Supabase if it is still active.


## Passwordless admin sign-in
The admin page uses Supabase email magic links (no password field). In Supabase Dashboard, open Authentication > URL Configuration and add your exact deployed admin page URL to Redirect URLs (for GitHub Pages, include the repository path and `/admin.html`). Admin access is still restricted by `public.profiles.role = 'admin'`; a normal signed-in account cannot access the dashboard. Existing Supabase Auth users only can request a link (`shouldCreateUser: false`).


## Admin UUID preconfigured
The SQL file includes `901250ba-5b82-4827-92ba-cddcbf45c8c0` as the admin Auth user UUID. This only grants access if it exactly matches an existing user in this Supabase project's Authentication → Users list. If it does not, create the intended Auth user and replace the UUID in `supabase.sql` with its actual User UID.


## Admin login by mobile number (SMS OTP)
The admin login screen uses a phone number and one-time SMS code.

Required Supabase setup before it works:
1. Supabase Dashboard → Authentication → Providers → Phone: enable Phone authentication.
2. Configure an SMS provider (such as Twilio or another provider supported in your Supabase dashboard). This is separate from the email rate limit.
3. In Authentication → Users, make sure the admin user exists with the verified phone number in E.164 format (India example: `+919876543210`).
4. The phone user's Auth User UID must have `role = 'admin'` in `public.profiles`. If phone authentication creates a different user UID, grant admin only to that intended UID:

   ```sql
   insert into public.profiles (user_id, role)
   values ('PASTE_PHONE_AUTH_USER_UID_HERE', 'admin')
   on conflict (user_id) do update set role = 'admin';
   ```

5. Enter that same phone number on `/admin.html`, request the SMS code, and verify it.

The app uses `shouldCreateUser: false`: arbitrary phone numbers cannot self-register through the admin page. The database `is_admin()` check and RLS policies still control dashboard access. Do not make every authenticated user an admin.


## Admin username/password login
The admin screen accepts username `itzrebel` as an alias for the existing Supabase Auth account `gwrebel07@gmail.com`. The password is validated by Supabase Auth and is deliberately not embedded in public JavaScript. In Supabase Authentication → Users, set/reset the password for that email account to the password you choose, then use username `itzrebel` on the admin page. The account must still have `role = 'admin'` in `public.profiles`; the server-side `is_admin()` check remains enabled. If a different email is the intended admin account, change `ADMIN_AUTH_EMAIL` in `admin.js` to that exact Auth email.

Do not store a plaintext password in `admin.js`, HTML, or GitHub: anyone can view those files. Because the password was pasted into a chat, it is safer to choose a new password in Supabase before using the live site.


## Demo-only username/password login (no Supabase Auth)
The admin page uses a front-end-only demo gate:
- Username: `itzrebel`
- Password: `vhuo5626`

This does NOT use Supabase Auth. It is NOT secure: anyone can inspect the public `admin.js` file and read the credentials. Do not use this for a live store or real customer/order data.

Supabase is still used for database/storage requests with the public publishable key. Existing Row Level Security (RLS) policies remain active. If your policies require an authenticated admin, product/order management actions will be denied; do NOT disable RLS or expose a Supabase secret/service-role key in browser code. For a real live admin panel, use Supabase Auth or a server-side/Edge Function authentication layer.
