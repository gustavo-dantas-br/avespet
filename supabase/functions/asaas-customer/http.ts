const origins = new Set(["https://avespet.com.br", "https://www.avespet.com.br"]);

export function withCustomerCors(handler: (request: Request) => Promise<Response>) {
  return async (request: Request): Promise<Response> => {
    const origin = request.headers.get("Origin");
    const headers = new Headers({ "Cache-Control": "no-store", Vary: "Origin" });
    if (origin && !origins.has(origin)) return new Response(null, { status: 403, headers });
    if (origin) headers.set("Access-Control-Allow-Origin", origin);
    headers.set("Access-Control-Allow-Headers", "authorization, apikey, content-type, x-client-info");
    headers.set("Access-Control-Allow-Methods", "GET, POST, OPTIONS");

    // Browsers send this request before the authenticated POST. It must not
    // depend on a session, database lookup or provider credentials.
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });

    const response = await handler(request);
    const merged = new Headers(response.headers);
    for (const [name, value] of headers) merged.set(name, value);
    return new Response(response.body, { status: response.status, statusText: response.statusText, headers: merged });
  };
}
