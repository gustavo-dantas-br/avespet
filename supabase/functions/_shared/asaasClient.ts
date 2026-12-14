export type AsaasEnvironment = "sandbox" | "production";

export type AsaasErrorCategory =
  | "not_configured"
  | "invalid_credentials"
  | "rate_limited"
  | "unavailable"
  | "provider_error"
  | "invalid_response";

export class AsaasApiError extends Error {
  category: AsaasErrorCategory;
  status: number | null;

  constructor(category: AsaasErrorCategory, status: number | null = null) {
    super(category);
    this.name = "AsaasApiError";
    this.category = category;
    this.status = status;
  }
}

const BASE_URLS: Record<AsaasEnvironment, string> = {
  sandbox: "https://api-sandbox.asaas.com/v3",
  production: "https://api.asaas.com/v3",
};

export function getAsaasConfiguration() {
  const configuredEnvironment = Deno.env.get("ASAAS_ENV");
  const apiKey = Deno.env.get("ASAAS_API_KEY")?.trim();

  if (
    (configuredEnvironment !== "sandbox" && configuredEnvironment !== "production") ||
    !apiKey
  ) {
    throw new AsaasApiError("not_configured");
  }

  const environment: AsaasEnvironment = configuredEnvironment;
  return { environment, apiKey, baseUrl: BASE_URLS[environment] };
}

export async function asaasRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const config = getAsaasConfiguration();
  if (!path.startsWith("/") || path.startsWith("//")) {
    throw new AsaasApiError("provider_error");
  }

  const headers = new Headers(init.headers);
  headers.set("access_token", config.apiKey);
  headers.set("Accept", "application/json");
  headers.set("User-Agent", "AvesPet/1.0");
  if (init.body !== undefined && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  let response: Response;
  try {
    response = await fetch(`${config.baseUrl}${path}`, {
      ...init,
      headers,
      signal: init.signal || AbortSignal.timeout(8000),
    });
  } catch (error) {
    if (error instanceof AsaasApiError) throw error;
    throw new AsaasApiError("unavailable");
  }

  if (response.status === 401 || response.status === 403) {
    throw new AsaasApiError("invalid_credentials", response.status);
  }
  if (response.status === 429) throw new AsaasApiError("rate_limited", response.status);
  if (response.status >= 500) throw new AsaasApiError("unavailable", response.status);
  if (!response.ok) throw new AsaasApiError("provider_error", response.status);

  try {
    return await response.json() as T;
  } catch {
    throw new AsaasApiError("invalid_response", response.status);
  }
}
