import { dashboardPixRepository } from "../data/dashboardPixRepository";

type PixTransactionChange = {
  monthId: string;
  transactionId: string;
  accountId: string;
  currentAccountValue: number;
  previousTransactionValue: number;
  nextTransactionValue: number;
};

export async function updateDashboardPixTransaction(change: PixTransactionChange) {
  const delta = change.nextTransactionValue - change.previousTransactionValue;
  const nextAccountValue = change.currentAccountValue + delta;

  await dashboardPixRepository.updateTransaction(change.monthId, change.transactionId, {
    value: change.nextTransactionValue,
  });
  await dashboardPixRepository.updateAccountValue(change.monthId, change.accountId, nextAccountValue);
  return nextAccountValue;
}

type PixTransactionRemoval = Omit<PixTransactionChange, "nextTransactionValue">;

export async function removeDashboardPixTransaction(change: PixTransactionRemoval) {
  const nextAccountValue = change.currentAccountValue - change.previousTransactionValue;

  await dashboardPixRepository.deleteTransaction(change.monthId, change.transactionId);
  await dashboardPixRepository.updateAccountValue(change.monthId, change.accountId, nextAccountValue);
  return nextAccountValue;
}

export const loadIgnoredDashboardPixCsvEntryIds = (...args: Parameters<typeof dashboardPixRepository.getIgnoredCsvEntryIds>) =>
  dashboardPixRepository.getIgnoredCsvEntryIds(...args);

export const saveIgnoredDashboardPixCsvEntryIds = (...args: Parameters<typeof dashboardPixRepository.updateIgnoredCsvEntryIds>) =>
  dashboardPixRepository.updateIgnoredCsvEntryIds(...args);

export const loadSavedDashboardPixCsvImport = (...args: Parameters<typeof dashboardPixRepository.getSavedCsvImport>) =>
  dashboardPixRepository.getSavedCsvImport(...args);

export const saveDashboardPixCsvImport = (...args: Parameters<typeof dashboardPixRepository.saveCsvImport>) =>
  dashboardPixRepository.saveCsvImport(...args);
