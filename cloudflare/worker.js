const STRIPE_API = "https://api.stripe.com/v1";
const MAX_TOTAL_PENCE = 10000000;

function corsHeaders() {
  return {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "Access-Control-Max-Age": "86400"
  };
}
function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", ...corsHeaders() }
  });
}
async function tokenMatches(provided, expected) {
  if (!provided || !expected) return false;
  const enc = new TextEncoder();
  const [a, b] = await Promise.all([
    crypto.subtle.digest("SHA-256", enc.encode(provided)),
    crypto.subtle.digest("SHA-256", enc.encode(expected))
  ]);
  return crypto.subtle.timingSafeEqual(a, b);
}
async function stripeRequest(env, path, params, method = "POST") {
  if (!env.STRIPE_SECRET_KEY) throw new Error("Stripe Sandbox secret key has not been configured in Cloudflare.");
  const response = await fetch(STRIPE_API + path, {
    method,
    headers: {
      Authorization: "Bearer " + env.STRIPE_SECRET_KEY,
      ...(params ? { "Content-Type": "application/x-www-form-urlencoded" } : {})
    },
    body: params ? params.toString() : undefined
  });
  const data = await response.json();
  if (!response.ok) {
    console.error(JSON.stringify({ message: "Stripe API request failed", status: response.status, type: data?.error?.type }));
    throw new Error(data?.error?.message || "Stripe request failed.");
  }
  return data;
}
function readItems(input) {
  if (!Array.isArray(input) || input.length < 1 || input.length > 50) throw new Error("Add between 1 and 50 items.");
  let total = 0;
  const items = input.map(item => {
    const name = String(item.name || "").trim().slice(0, 100);
    const unitAmount = Number(item.unit_amount);
    const quantity = Number(item.quantity);
    if (!name || !Number.isSafeInteger(unitAmount) || unitAmount < 50 || !Number.isSafeInteger(quantity) || quantity < 1 || quantity > 100) {
      throw new Error("Each item needs a name, a price of at least £0.50, and a quantity from 1 to 100.");
    }
    total += unitAmount * quantity;
    return { name, unit_amount: unitAmount, quantity };
  });
  if (total > MAX_TOTAL_PENCE) throw new Error("The total is above the current FreePOS test limit.");
  return items;
}
async function handle(request, env) {
  const url = new URL(request.url);
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: corsHeaders() });
  if (url.pathname === "/health" && request.method === "GET") {
    return json({ ok: true, service: "FreePOS Stripe API", stripeConfigured: Boolean(env.STRIPE_SECRET_KEY), accessConfigured: Boolean(env.FREEPOS_API_TOKEN) });
  }
  if (!["/checkout-session", "/payment-link", "/verify-session"].includes(url.pathname)) return json({ error: "Not found" }, 404);
  if (!env.FREEPOS_API_TOKEN || !env.STRIPE_SECRET_KEY) return json({ error: "Backend setup is incomplete. Add the required Cloudflare secrets first." }, 503);
  const authorization = request.headers.get("Authorization") || "";
  if (!await tokenMatches(authorization.replace(/^Bearer\s+/i, ""), env.FREEPOS_API_TOKEN)) return json({ error: "Not authorised." }, 401);

  try {
    if (url.pathname === "/verify-session" && request.method === "GET") {
      const id = url.searchParams.get("session_id");
      if (!id || !/^cs_(test|live)_[A-Za-z0-9]+$/.test(id)) return json({ error: "A valid checkout session ID is required." }, 400);
      const session = await stripeRequest(env, "/checkout/sessions/" + encodeURIComponent(id), null, "GET");
      return json({
        id: session.id,
        payment_status: session.payment_status,
        status: session.status,
        amount_total: session.amount_total,
        currency: session.currency
      });
    }

    if (request.method !== "POST") return json({ error: "Method not allowed." }, 405);
    const body = await request.json();
    const items = readItems(body.items);
    const origin = request.headers.get("Origin");
    if (!origin || !/^https?:\/\//.test(origin)) return json({ error: "The FreePOS page origin is required." }, 400);
    const successUrl = origin + "/?freepos_payment=success&session_id={CHECKOUT_SESSION_ID}";
    const cancelUrl = origin + "/?freepos_payment=cancelled";

    if (url.pathname === "/checkout-session") {
      const params = new URLSearchParams();
      params.set("mode", "payment");
      params.set("success_url", successUrl);
      params.set("cancel_url", cancelUrl);
      params.set("client_reference_id", "freepos-" + crypto.randomUUID());
      items.forEach((item, i) => {
        params.set(`line_items[${i}][price_data][currency]`, "gbp");
        params.set(`line_items[${i}][price_data][product_data][name]`, item.name);
        params.set(`line_items[${i}][price_data][unit_amount]`, String(item.unit_amount));
        params.set(`line_items[${i}][quantity]`, String(item.quantity));
      });
      const session = await stripeRequest(env, "/checkout/sessions", params);
      return json({ id: session.id, url: session.url });
    }

    if (url.pathname === "/payment-link") {
      const params = new URLSearchParams();
      params.set("after_completion[type]", "redirect");
      params.set("after_completion[redirect][url]", origin + "/?freepos_payment=link-complete");
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        const priceParams = new URLSearchParams();
        priceParams.set("currency", "gbp");
        priceParams.set("unit_amount", String(item.unit_amount));
        priceParams.set("product_data[name]", item.name);
        const price = await stripeRequest(env, "/prices", priceParams);
        params.set(`line_items[${i}][price]`, price.id);
        params.set(`line_items[${i}][quantity]`, String(item.quantity));
      }
      params.set("metadata[created_by]", "FreePOS");
      const link = await stripeRequest(env, "/payment_links", params);
      return json({ id: link.id, url: link.url, active: link.active });
    }
    return json({ error: "Not found" }, 404);
  } catch (error) {
    console.error(JSON.stringify({ message: "FreePOS Stripe API error", error: error instanceof Error ? error.message : String(error) }));
    return json({ error: error instanceof Error ? error.message : "Request failed." }, 400);
  }
}
export default {
  async fetch(request, env) {
    return handle(request, env);
  }
};