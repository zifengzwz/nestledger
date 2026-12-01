import type { LedgerRecord } from "./api";

export interface RecordForm {
  type: LedgerRecord["type"];
  amount: string;
  category: string;
  subcategory: string;
  occurredAt: string;
  note: string;
  paymentSource: string;
}

export function recordFormCacheKey(userId: string, bookId: string) {
  // Keep the storage key so previously entered values still restore.
  return `nestledger:record-draft:v1:${JSON.stringify([userId, bookId])}`;
}

export function readRecordFormCache(key: string): RecordForm | null {
  try {
    const cached = JSON.parse(window.localStorage.getItem(key) ?? "null");
    if (
      cached &&
      (cached.type === "expense" || cached.type === "income") &&
      ["amount", "category", "subcategory", "occurredAt", "note", "paymentSource"].every(
        (field) => typeof cached[field] === "string",
      )
    )
      return cached;
  } catch {
    // An unavailable store or an invalid cache should not block record creation.
  }
  return null;
}

export function writeRecordFormCache(key: string, form: RecordForm | null) {
  try {
    if (form) window.localStorage.setItem(key, JSON.stringify(form));
    else window.localStorage.removeItem(key);
  } catch {
    // Caching is best effort; normal submission still works without storage.
  }
}
