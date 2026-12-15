export type Payer = {
  name: string;
  cpfCnpj: string;
  email: string;
  phone?: string;
  mobilePhone?: string;
};

type ValidationResult = { payer: Payer } | { fields: Record<string, string> };

const text = (value: unknown) => typeof value === "string" ? value.trim() : "";

export function normalizeDocument(value: unknown): string {
  const raw = text(value);
  return /^[a-zA-Z0-9./\-\s]+$/.test(raw) ? raw.toUpperCase().replace(/[./\-\s]/g, "") : "";
}

function checkDigit(prefix: string, weights: number[]): number {
  const sum = weights.reduce((total, weight, index) =>
    total + (prefix.charCodeAt(index) - 48) * weight, 0);
  const remainder = sum % 11;
  return remainder < 2 ? 0 : 11 - remainder;
}

function validDocument(document: string): boolean {
  if (/^(\d)\1+$/.test(document)) return false;
  if (/^\d{11}$/.test(document)) {
    return checkDigit(document, [10, 9, 8, 7, 6, 5, 4, 3, 2]) === Number(document[9]) &&
      checkDigit(document, [11, 10, 9, 8, 7, 6, 5, 4, 3, 2]) === Number(document[10]);
  }
  return /^[A-Z0-9]{12}\d{2}$/.test(document) &&
    checkDigit(document, [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]) === Number(document[12]) &&
    checkDigit(document, [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]) === Number(document[13]);
}

const areaCode = /^(?:1[1-9]|2[12478]|3[1-578]|4[1-9]|5[1345]|6[1-9]|7[134579]|8[1-9]|9[1-9])/;
const emailFormat = /^[a-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[a-z0-9!#$%&'*+/=?^_`{|}~-]+)*@(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;

function normalizePhone(value: unknown, mobile: boolean): string {
  const raw = text(value);
  if (!/^\+?[\d().\s-]+$/.test(raw)) return "";
  const length = mobile ? 11 : 10;
  let digits = raw.replace(/\D/g, "");
  if (digits.startsWith("55") && digits.length === length + 2) digits = digits.slice(2);
  else if (raw.startsWith("+")) return "";
  if (!areaCode.test(digits)) return "";
  const number = digits.slice(2);
  return (mobile ? /^9\d{8}$/ : /^[2-5]\d{7}$/).test(number) ? digits : "";
}

export function validatePayer(input: unknown): ValidationResult {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return { fields: { body: "Envie um objeto JSON com os dados do pagador." } };
  }
  const data = input as Record<string, unknown>;
  const fields: Record<string, string> = {};
  const name = text(data.name).replace(/\s+/g, " ");
  const cpfCnpj = normalizeDocument(data.cpfCnpj);
  const email = text(data.email).toLowerCase();
  const phone = normalizePhone(data.phone, false);
  const mobilePhone = normalizePhone(data.mobilePhone, true);

  if (name.length < 2 || name.length > 150 || !/\p{L}/u.test(name) || /\p{Cc}/u.test(name)) {
    fields.name = "Informe um nome ou razão social válido.";
  }
  if (!validDocument(cpfCnpj)) fields.cpfCnpj = "Informe um CPF ou CNPJ válido.";
  if (email.length > 254 || (email.indexOf("@") > 64) || !emailFormat.test(email)) {
    fields.email = "Informe um e-mail válido.";
  }
  if (data.phone !== undefined && !phone) fields.phone = "Informe um telefone fixo brasileiro com DDD.";
  if (data.mobilePhone !== undefined && !mobilePhone) fields.mobilePhone = "Informe um celular brasileiro com DDD.";
  if (data.phone === undefined && data.mobilePhone === undefined) fields.phone = "Informe um telefone fixo ou celular com DDD.";
  if (Object.keys(fields).length) return { fields };

  return { payer: { name, cpfCnpj, email, ...(phone && { phone }), ...(mobilePhone && { mobilePhone }) } };
}
