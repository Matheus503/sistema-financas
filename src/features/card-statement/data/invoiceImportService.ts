import { doc, getDoc, runTransaction, serverTimestamp, setDoc, type Firestore } from "firebase/firestore";
import { getMemberImportRef } from "../../../lib/memberImportRef";
import type { SavedInvoiceImport } from "../contracts";
import type { NubankEntry } from "../../../lib/nubankCsvParser";

const getInvoiceImportRef = (
  monthId: string,
  creditCardId: string,
  firestore: Firestore,
  memberId?: string,
) => memberId ? getMemberImportRef(firestore, monthId, creditCardId, memberId)
  : doc(firestore, "months", monthId, "invoiceImports", creditCardId);

const normalizeKeyText = (value: string) =>
  String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const amountKey = (amount: number) => Math.round(Number(amount || 0) * 100);

const getEntryBaseKey = (entry: NubankEntry) =>
  [
    entry.date,
    normalizeKeyText(entry.title),
    amountKey(entry.amount),
    entry.installmentCurrent || "",
    entry.installmentTotal || "",
  ].join("|");

export const applyReconciliationKeys = (entries: NubankEntry[]) => {
  const occurrences = new Map<string, number>();

  return entries.map((entry) => {
    const baseKey = getEntryBaseKey(entry);
    const occurrence = (occurrences.get(baseKey) || 0) + 1;
    occurrences.set(baseKey, occurrence);

    return {
      ...entry,
      reconciliationKey: `${baseKey}|${occurrence}`,
    };
  });
};

const sanitizeEntry = (entry: NubankEntry): NubankEntry => ({
  id: entry.id,
  reconciliationKey: entry.reconciliationKey || getEntryBaseKey(entry),
  lineNumber: entry.lineNumber,
  date: entry.date,
  title: entry.title,
  amount: Number(entry.amount || 0),
  rawAmount: entry.rawAmount,
  kind: entry.kind,
  conciliable: entry.conciliable,
  ...(entry.installmentCurrent
    ? { installmentCurrent: entry.installmentCurrent }
    : {}),
  ...(entry.installmentTotal
    ? { installmentTotal: entry.installmentTotal }
    : {}),
});

const calculateTotals = (entries: NubankEntry[]) => {
  const gross = entries.reduce(
    (sum, entry) => sum + Number(entry.amount || 0),
    0,
  );
  const conciliable = entries
    .filter((entry) => entry.conciliable)
    .reduce((sum, entry) => sum + Number(entry.amount || 0), 0);

  return {
    gross: Number(gross.toFixed(2)),
    conciliable: Number(conciliable.toFixed(2)),
    excluded: Number((gross - conciliable).toFixed(2)),
  };
};

export const getSavedInvoiceImport = async (
  monthId: string,
  creditCardId: string,
  firestore: Firestore,
  memberId?: string,
) => {
  let snap = await getDoc(getInvoiceImportRef(monthId, creditCardId, firestore, memberId));
  if (!snap.exists() && memberId) {
    snap = await getDoc(getInvoiceImportRef(monthId, creditCardId, firestore));
    if (snap.data()?.importedBy !== memberId) return null;
  }
  if (!snap.exists()) return null;

  const data = snap.data() as SavedInvoiceImport;
  const entries = applyReconciliationKeys(data.entries || []);

  return {
    ...data,
    entries,
    ignoredEntryKeys: data.ignoredEntryKeys || [],
    ignoredSystemEntryKeys: data.ignoredSystemEntryKeys || [],
    totals: data.totals || calculateTotals(entries),
  };
};

export const saveInvoiceImport = async ({
  monthId,
  creditCardId,
  fileName,
  importedBy,
  rawLineCount,
  headers,
  entries,
  firestore,
}: {
  monthId: string;
  creditCardId: string;
  fileName: string;
  importedBy?: string;
  rawLineCount: number;
  headers: string[];
  entries: NubankEntry[];
  firestore: Firestore;
}) => {
  const existingImport =
    monthId && creditCardId
      ? await getSavedInvoiceImport(monthId, creditCardId, firestore, importedBy)
      : null;
  const entriesWithKeys = applyReconciliationKeys(entries);
  const sanitizedEntries = entriesWithKeys.map(sanitizeEntry);

  const payload = {
    monthId,
    creditCardId,
    source: "nubank" as const,
    fileName,
    importedBy: importedBy || "",
    importedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    rawLineCount,
    headers,
    entries: sanitizedEntries,
    ignoredEntryKeys: existingImport?.ignoredEntryKeys || [],
    ignoredSystemEntryKeys: existingImport?.ignoredSystemEntryKeys || [],
    totals: calculateTotals(sanitizedEntries),
  };

  await setDoc(getInvoiceImportRef(monthId, creditCardId, firestore, importedBy), payload);

  return {
    ...payload,
    importedAt: new Date(),
    updatedAt: new Date(),
  };
};

const updateIgnoredKeys = async (
  monthId: string,
  creditCardId: string,
  field: "ignoredEntryKeys" | "ignoredSystemEntryKeys",
  keys: string[],
  firestore: Firestore,
  memberId?: string,
) => {
  const target = getInvoiceImportRef(monthId, creditCardId, firestore, memberId);
  await runTransaction(firestore, async (transaction) => {
    const current = await transaction.get(target);
    const update = { [field]: keys, updatedAt: serverTimestamp() };
    if (current.exists()) {
      transaction.update(target, update);
    } else if (memberId) {
      const legacy = await transaction.get(getInvoiceImportRef(monthId, creditCardId, firestore));
      const data = legacy.data();
      if (data?.importedBy === memberId) transaction.set(target, { ...data, ...update });
    }
  });
};

export const updateIgnoredSystemEntryKeys = (
  monthId: string,
  creditCardId: string,
  keys: string[],
  firestore: Firestore,
  memberId?: string,
) => updateIgnoredKeys(monthId, creditCardId, "ignoredSystemEntryKeys", keys, firestore, memberId);

export const updateIgnoredInvoiceEntryKeys = (
  monthId: string,
  creditCardId: string,
  keys: string[],
  firestore: Firestore,
  memberId?: string,
) => updateIgnoredKeys(monthId, creditCardId, "ignoredEntryKeys", keys, firestore, memberId);
