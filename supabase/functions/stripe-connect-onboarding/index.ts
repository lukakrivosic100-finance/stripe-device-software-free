import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

async function stripeRequest(path: string, secret: string, params: URLSearchParams, method = "POST") {
  const response = await fetch(`https://api.stripe.com/v1/${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${secret}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: method === "GET" ? undefined : params.toString(),
  });
  const payload = await response.json();
  if (!response.ok) {
    const message = payload?.error?.message ?? "Stripe request failed";
    throw new Error(message);
  }
  return payload;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) return json({ error: "Sign in to FreePOS first." }, 401);

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const stripeSecret = Deno.env.get("STRIPE_SECRET_KEY");
    if (!stripeSecret) return json({ error: "Stripe is not configured yet. Add STRIPE_SECRET_KEY to Supabase Edge Function secrets." }, 503);

    const authClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: userData, error: authError } = await authClient.auth.getUser();
    if (authError || !userData.user) return json({ error: "Your session is invalid. Please sign in again." }, 401);

    const body = await req.json();
    const businessId = String(body?.business_id ?? "");
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(businessId)) {
      return json({ error: "A valid business_id is required." }, 400);
    }

    const origin = req.headers.get("Origin");
    if (!origin) return json({ error: "Open FreePOS in a browser to start Stripe onboarding." }, 400);
    const returnUrl = new URL("/settings?stripe=complete", origin).toString();
    const refreshUrl = new URL("/settings?stripe=refresh", origin).toString();

    const admin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: business, error: businessError } = await admin
      .from("freepos_businesses")
      .select("id,business_name,owner_user_id,country_code")
      .eq("id", businessId)
      .eq("owner_user_id", userData.user.id)
      .maybeSingle();
    if (businessError) throw businessError;
    if (!business) return json({ error: "Business not found or you do not have access." }, 404);

    const { data: saved, error: savedError } = await admin
      .from("freepos_stripe_accounts")
      .select("stripe_account_id")
      .eq("business_id", businessId)
      .maybeSingle();
    if (savedError) throw savedError;

    const country = String(business.country_code ?? "GB").toUpperCase();
    if (!/^[A-Z]{2}$/.test(country)) return json({ error: "The business country setting is invalid." }, 400);

    let stripeAccountId = saved?.stripe_account_id as string | null;
    if (!stripeAccountId) {
      const accountParams = new URLSearchParams();
      accountParams.set("type", "express");
      accountParams.set("country", country);
      accountParams.set("business_profile[name]", business.business_name);
      accountParams.set("capabilities[card_payments][requested]", "true");
      accountParams.set("capabilities[transfers][requested]", "true");
      accountParams.set("metadata[freepos_business_id]", businessId);
      accountParams.set("metadata[freepos_owner_user_id]", userData.user.id);
      const account = await stripeRequest("accounts", stripeSecret, accountParams);
      stripeAccountId = account.id;

      const { error: saveError } = await admin.from("freepos_stripe_accounts").upsert({
        business_id: businessId,
        stripe_account_id: stripeAccountId,
        updated_at: new Date().toISOString(),
      });
      if (saveError) throw saveError;
    }

    const linkParams = new URLSearchParams();
    linkParams.set("account", stripeAccountId!);
    linkParams.set("type", "account_onboarding");
    linkParams.set("return_url", returnUrl);
    linkParams.set("refresh_url", refreshUrl);
    const link = await stripeRequest("account_links", stripeSecret, linkParams);
    return json({ url: link.url, expires_at: link.expires_at });
  } catch (error) {
    console.error("stripe-connect-onboarding:", error);
    return json({ error: error instanceof Error ? error.message : "Unable to start Stripe onboarding." }, 400);
  }
});
