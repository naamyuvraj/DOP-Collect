import { createClient } from "@supabase/supabase-js";

if (typeof window !== "undefined") {
  throw new Error("Supabase service client must only be used on the server.");
}

const supabaseUrl = process.env.SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !serviceRoleKey) {
  throw new Error(
    "Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in environment variables."
  );
}

// Server-side privileged client - strictly isolated to API route proxies
export function getServiceSupabase() {
  return createClient(supabaseUrl!, serviceRoleKey!, {
    auth: { persistSession: false },
    global: {
      fetch: (url, options = {}) => {
        return fetch(url, {
          ...options,
          cache: "no-store",
        });
      },
    },
  });
}

