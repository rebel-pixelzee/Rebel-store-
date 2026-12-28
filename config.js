// Supabase browser configuration.
// The publishable key is safe to expose when Row Level Security (RLS) is enabled.
// NEVER put a Supabase secret/service_role key in this file.
export const SUPABASE_URL = "https://ipkooegrlrhomwqjwspu.supabase.co";
export const SUPABASE_ANON_KEY = "sb_publishable_P_znvVN93Jz_a4ym-qCa_A_zvDNLGck";

// Optional username alias for admin login (NO password is stored in code).
// You can log in with either this username OR your full Supabase Auth email.
export const ADMIN_USERNAME_ALIAS = "itzrebel";
export const ADMIN_AUTH_EMAIL = "gwrebel07@gmail.com";

// Store payment details — replace YOUR-UPI-ID@upi with your real UPI ID.
export const STORE_NAME = "Rebely Store 😺";
export const UPI_ID = "YOUR-UPI-ID@upi";
export const PAYEE_NAME = "Rebely Store";

// Signed download link validity in seconds (7 days = 604800).
export const DOWNLOAD_LINK_TTL_SECONDS = 60 * 60 * 24 * 7;
