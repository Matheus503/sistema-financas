import { updateAccountValue } from "../../accounts/data/accountService";
import { deleteTransaction, updateTransaction } from "../../transactions/data/transactionService";
import { db } from "../../../lib/firestore";
import { doc, getDoc, serverTimestamp, setDoc } from "firebase/firestore";

const pixImportRef = (monthId: string, accountId: string) =>
  doc(db, "months", monthId, "invoiceImports", `pix_${accountId}`);

export const dashboardPixRepository = {
  updateTransaction: (monthId: string, transactionId: string, data: Parameters<typeof updateTransaction>[2]) =>
    updateTransaction(monthId, transactionId, data, db),
  deleteTransaction: (monthId: string, transactionId: string) => deleteTransaction(monthId, transactionId, db),
  updateAccountValue: (monthId: string, accountId: string, value: number) =>
    updateAccountValue(monthId, accountId, value, db),
  getIgnoredCsvEntryIds: async (monthId: string, accountId: string) => {
    const snap = await getDoc(pixImportRef(monthId, accountId));
    return snap.exists() ? (snap.data().ignoredEntryIds as string[] | undefined) || [] : [];
  },
  updateIgnoredCsvEntryIds: (monthId: string, accountId: string, ignoredEntryIds: string[]) =>
    setDoc(pixImportRef(monthId, accountId), { ignoredEntryIds, updatedAt: serverTimestamp() }, { merge: true }),
  getSavedCsvImport: async (monthId: string, accountId: string) => {
    const snap = await getDoc(pixImportRef(monthId, accountId));
    return snap.exists() ? snap.data() as { fileName?: string; entries?: unknown[]; ignoredEntryIds?: string[] } : null;
  },
  saveCsvImport: (monthId: string, accountId: string, fileName: string, entries: unknown[]) =>
    setDoc(pixImportRef(monthId, accountId), { fileName, entries, updatedAt: serverTimestamp() }, { merge: true }),
};
