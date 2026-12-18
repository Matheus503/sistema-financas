"use client";

import { useEffect, useMemo, useState } from "react";
import { collection, onSnapshot, type DocumentData } from "firebase/firestore";
import { db } from "../../../lib/firestore";
import { applyReconciliationKeys } from "../../card-statement/data/invoiceImportService";
import { reconcileInvoice, type SystemInvoiceEntry } from "../../../lib/invoiceReconciliation";
import { getCreditCardClosingDay, isCreditCardAccount, isPixAccount, type FinanceAccount } from "../../../domain/finance/account";
import { getInvoiceMonth } from "../../../domain/finance/installment";
import type { FinanceMonth } from "../../../domain/finance/month";
import type { NubankEntry } from "../../../lib/nubankCsvParser";
import { makeSavedEntriesUnique, type PixCsvEntry } from "../../dashboard/application/pixImportEntries";

export type PendingImports = ReadonlySet<string>;

export function usePendingImports(month: FinanceMonth | undefined, accounts: FinanceAccount[], memberId?: string): PendingImports {
  const monthId = month?.id;
  const scope = monthId && memberId ? `${monthId}:${memberId}` : "";
  const [imports, setImports] = useState<{ scope: string; records: Map<string, DocumentData> }>();
  const [ledger, setLedger] = useState<{ scope: string; entries: (SystemInvoiceEntry & { accountId?: string })[] }>();
  const hasImportAccounts = accounts.some((account) => isCreditCardAccount(account) || isPixAccount(account));

  useEffect(() => {
    if (!monthId || !memberId || !hasImportAccounts) return;
    const reportError = (error: Error) => console.error("Erro ao acompanhar pendências de importação", error);
    const subscriptions = [onSnapshot(collection(db, "months", monthId, "transactions"), (snapshot) => {
      setLedger({ scope, entries: snapshot.docs.map((item) => {
        const data = item.data();
        return { ...data, accountId: data.accountId, id: `${monthId}-${item.id}`, transactionId: item.id, monthId, date: String(data.date || ""), value: Number(data.value || 0) };
      }) });
    }, reportError)];
    subscriptions.push(onSnapshot(collection(db, "months", monthId, "invoiceImports"), (snapshot) => {
      setImports({ scope, records: new Map(snapshot.docs.map((item) => [item.id, item.data()])) });
    }, reportError));
    return () => subscriptions.forEach((unsubscribe) => unsubscribe());
  }, [hasImportAccounts, memberId, monthId, scope]);

  return useMemo(() => {
    const pending = new Set<string>();
    if (!month || !scope || ledger?.scope !== scope || imports?.scope !== scope) return pending;
    const cards = accounts.filter((account) => isCreditCardAccount(account) && account.isArchived !== true);
    const primaryCard = cards.find((card) => card.isPrimaryCreditCard) ?? cards[0];
    const pixIds = new Set(accounts.filter(isPixAccount).map((account) => account.id));

    for (const account of accounts) {
      const pix = pixIds.has(account.id);
      if (!pix && !isCreditCardAccount(account)) continue;
      const importId = pix ? `pix_${account.id}` : account.id;
      const scopedImports = [...imports.records].filter(([id]) =>
        id.startsWith("member:") && id.slice(id.indexOf(":", 7) + 1) === importId,
      );
      const legacy = imports.records.get(importId);
      const replacesLegacy = pix ? scopedImports.length > 0
        : scopedImports.some(([id]) => id === `member:${legacy?.importedBy}:${importId}`);
      const savedImports = scopedImports.map(([, saved]) => saved);
      if (legacy && !replacesLegacy) savedImports.push(legacy);

      for (const saved of savedImports) {
        if (!Array.isArray(saved.entries)) continue;
        if (pix) {
          if (!primaryCard) continue;
          const closingDay = getCreditCardClosingDay(primaryCard);
          const ignored = new Set(saved.ignoredEntryIds);
          const launched = ledger.entries.filter((entry) => pixIds.has(entry.accountId ?? ""));
          const missing = makeSavedEntriesUnique(saved.entries as PixCsvEntry[]).some((entry) => {
            if (ignored.has(entry.id)) return false;
            const cycle = getInvoiceMonth(entry.date, closingDay);
            return cycle.year === month.year && cycle.month === month.month
              && !launched.some((item) => item.date === entry.date
                && Math.round(item.value * 100) === Math.round(entry.amount * 100));
          });
          if (missing) {
            pending.add(account.id);
            break;
          }
        } else {
          const ignored = new Set(saved.ignoredEntryKeys);
          const ignoredSystem = new Set(saved.ignoredSystemEntryKeys);
          const entries = applyReconciliationKeys(saved.entries as NubankEntry[]).filter((entry) => entry.conciliable && !ignored.has(entry.reconciliationKey));
          const system = ledger.entries.filter((entry) => entry.accountId === account.id
            && !ignoredSystem.has(`${entry.monthId}|${entry.transactionId}`))
            .map((entry) => ({ ...entry, accountName: account.name }));
          if (reconcileInvoice(entries, system).missingInSystem.length > 0) {
            pending.add(account.id);
            break;
          }
        }
      }
    }
    return pending;
  }, [accounts, imports, ledger, month, scope]);
}
