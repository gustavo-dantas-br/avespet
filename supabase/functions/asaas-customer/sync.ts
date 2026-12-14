import { AsaasApiError } from "../_shared/asaasClient.ts";
import { normalizeDocument, type Payer } from "./validation.ts";

export const isCustomerId = (id: unknown): id is string =>
  typeof id === "string" && /^cus_[A-Za-z0-9]+$/.test(id);

export class CustomerSyncError extends Error {
  readonly code: string;
  readonly status: number;

  constructor(code: string, status: number) {
    super(code);
    this.code = code;
    this.status = status;
  }
}

export type CustomerChanges = {
  asaas_customer_id?: string;
  create_pending?: boolean;
  synced_at?: string;
};

type RequestAsaas = (path: string, init?: RequestInit) => Promise<unknown>;
type CustomerRecord = { id: string; cpfCnpj?: unknown; externalReference?: unknown };

function readCustomer(value: unknown): CustomerRecord {
  const customer = value as Partial<CustomerRecord> | null;
  if (!isCustomerId(customer?.id)) throw new AsaasApiError("invalid_response");
  return { id: customer.id, cpfCnpj: customer.cpfCnpj, externalReference: customer.externalReference };
}

async function listCustomers(request: RequestAsaas, filter: Record<string, string>) {
  const query = new URLSearchParams({ limit: "2", ...filter });
  const result = await request(`/customers?${query}`) as { data?: unknown; hasMore?: unknown } | null;
  if (!Array.isArray(result?.data) || typeof result.hasMore !== "boolean") {
    throw new AsaasApiError("invalid_response");
  }
  if (result.hasMore || result.data.length > 1) throw new CustomerSyncError("customer_conflict", 409);
  return result.data.map(readCustomer);
}

const pending = () => new CustomerSyncError("reconciliation_pending", 503);

function definiteRejection(error: unknown) {
  return error instanceof AsaasApiError && [400, 401, 403, 429].includes(error.status ?? 0);
}

export async function syncCustomer({ payer, reference, customerId, createPending, request, save }: {
  payer: Payer;
  reference: string;
  customerId: string | null;
  createPending: boolean;
  request: RequestAsaas;
  save: (changes: CustomerChanges) => Promise<void>;
}) {
  const { cpfCnpj, ...contacts } = payer;
  if (!customerId) {
    const [byReference] = await listCustomers(request, { externalReference: reference });
    if (createPending && !byReference) throw pending();

    const [byDocument] = await listCustomers(request, { cpfCnpj });
    if (byReference) {
      if (byReference.externalReference !== reference ||
        normalizeDocument(byReference.cpfCnpj) !== cpfCnpj || byDocument?.id !== byReference.id) {
        throw new CustomerSyncError("customer_conflict", 409);
      }
      customerId = byReference.id;
      await save({ asaas_customer_id: customerId, create_pending: false });
    } else {
      if (byDocument) throw new CustomerSyncError("customer_conflict", 409);
      await save({ create_pending: true });

      try {
        const created = readCustomer(await request("/customers", {
          method: "POST",
          body: JSON.stringify({ ...payer, externalReference: reference, notificationDisabled: true }),
        }));
        await save({ asaas_customer_id: created.id, create_pending: false, synced_at: new Date().toISOString() });
        return { customerId: created.id, status: "created" };
      } catch (error) {
        if (!definiteRejection(error)) throw pending();
        await save({ create_pending: false });
        throw error;
      }
    }
  }

  try {
    const updated = readCustomer(await request(`/customers/${encodeURIComponent(customerId)}`, {
      method: "PUT",
      body: JSON.stringify(contacts),
    }));
    if (updated.id !== customerId) throw new AsaasApiError("invalid_response");
  } catch (error) {
    if (error instanceof AsaasApiError && error.status === 404) {
      throw new CustomerSyncError("customer_requires_review", 409);
    }
    throw error;
  }
  await save({ synced_at: new Date().toISOString() });
  return { customerId, status: "updated" };
}
