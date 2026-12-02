"use client";

import { CalendarDays, FilePlus2, FileUp, Flag, Trash2, UserRound, Wallet, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import SearchSelect from "../../../../components/SearchSelect";
import type { FinanceAccount } from "../../../../domain/finance/account";
import type { GroupMemberListItem } from "../../../../domain/finance/groupMember";
import { getInvoiceMonth } from "../../../../domain/finance/installment";
import type { FinanceTransaction } from "../../../../domain/finance/transaction";

export type PixCsvInvoiceCycle = { year: number; month: number; closingDay: number };

type Props = {
  account: FinanceAccount | null;
  csvInvoiceCycle: PixCsvInvoiceCycle | null;
  isCsvModalOpen: boolean;
  pendingPixEntries: PixCsvEntry[];
  transactions: FinanceTransaction[];
  editingTransaction: FinanceTransaction | undefined;
  deletingTransaction: FinanceTransaction | null;
  members: GroupMemberListItem[];
  launcherFilter: string;
  editValue: string;
  formatMoney: (value: number) => string;
  onFilterChange: (value: string) => void;
  onCloseHistory: () => void;
  onStartEdit: (transaction: FinanceTransaction) => void;
  onAskDelete: (transaction: FinanceTransaction) => void;
  onEditValueChange: (value: string) => void;
  onSaveEdit: () => void;
  onCancelEdit: () => void;
  onConfirmDelete: () => void;
  onCancelDelete: () => void;
  onCreateFromCsv: (entry: PixCsvEntry) => void;
  onFindExistingPix: (entries: PixCsvEntry[], closingDay: number) => Promise<PixCsvEntry[]>;
  onCloseCsvModal: () => void;
  onOpenCsvModal: () => void;
  onPendingPixEntriesChange: (entries: PixCsvEntry[]) => void;
  onLoadSavedCsvImport: () => Promise<{ fileName: string; entries: PixCsvEntry[]; ignoredEntryIds: string[] } | null>;
  onSaveCsvImport: (fileName: string, entries: PixCsvEntry[]) => Promise<void>;
  onSaveIgnoredCsvEntryIds: (ids: string[]) => Promise<void>;
};

export type PixCsvEntry = { id: string; date: string; description: string; amount: number; note: string };

const belongsToInvoiceCycle = (entry: PixCsvEntry, cycle: PixCsvInvoiceCycle) => {
  const invoiceMonth = getInvoiceMonth(entry.date, cycle.closingDay);
  return invoiceMonth.year === cycle.year && invoiceMonth.month === cycle.month;
};

function makeSavedEntriesUnique(entries: PixCsvEntry[]) {
  const seen = new Map<string, number>();
  return entries.map((entry, index) => {
    const count = seen.get(entry.id) || 0;
    seen.set(entry.id, count + 1);
    return count === 0 ? entry : { ...entry, id: `${entry.id}#${index + 1}` };
  });
}

function normalizeText(value: string) {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function matchesMember(transaction: FinanceTransaction, member: GroupMemberListItem) {
  const launcherId = transaction.launcherId || transaction.userId || "";
  if (member.status === "active" && launcherId && launcherId === member.id) return true;

  const rawLauncher = normalizeText(
    `${transaction.launcherName || ""} ${transaction.userName || ""} ${transaction.userEmail || ""}`,
  );
  const memberName = normalizeText(member.name);
  const memberEmail = normalizeText(member.email);
  const memberEmailPrefix = normalizeText(member.email.split("@")[0] || "");

  return Boolean(rawLauncher && (
    (memberName && rawLauncher.includes(memberName))
    || (memberEmail && rawLauncher.includes(memberEmail))
    || (memberEmailPrefix && rawLauncher.includes(memberEmailPrefix))
  ));
}

function getMemberLabel(member: GroupMemberListItem) {
  return member.name || member.email.split("@")[0] || "Sem nome";
}

function formatTransactionDate(value?: string) {
  if (!value) return "-";
  const [year, month, day] = value.split("-");
  if (!year || !month || !day) return value;
  return `${day}/${month}/${year}`;
}

function getTransactionLauncher(transaction: FinanceTransaction) {
  return transaction.launcherName || transaction.userName || transaction.userEmail || "Sem informacao";
}

export default function DashboardPixDialogs({
  account,
  csvInvoiceCycle,
  isCsvModalOpen,
  pendingPixEntries,
  transactions,
  editingTransaction,
  deletingTransaction,
  members,
  launcherFilter,
  editValue,
  formatMoney,
  onFilterChange,
  onCloseHistory,
  onStartEdit,
  onAskDelete,
  onEditValueChange,
  onSaveEdit,
  onCancelEdit,
  onConfirmDelete,
  onCancelDelete,
  onCreateFromCsv,
  onFindExistingPix,
  onCloseCsvModal,
  onOpenCsvModal,
  onPendingPixEntriesChange,
  onLoadSavedCsvImport,
  onSaveCsvImport,
  onSaveIgnoredCsvEntryIds,
}: Props) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [csvFileName, setCsvFileName] = useState("");
  const [ignoredCsvEntries, setIgnoredCsvEntries] = useState<PixCsvEntry[]>([]);
  const [ignoredEntryIds, setIgnoredEntryIds] = useState<string[]>([]);
  const [showIgnoredEntries, setShowIgnoredEntries] = useState(false);
  const [categoryFilter, setCategoryFilter] = useState("all");
  const loadSavedCsvImportRef = useRef(onLoadSavedCsvImport);
  const findExistingPixRef = useRef(onFindExistingPix);
  const pendingPixEntriesChangeRef = useRef(onPendingPixEntriesChange);

  useEffect(() => {
    loadSavedCsvImportRef.current = onLoadSavedCsvImport;
    findExistingPixRef.current = onFindExistingPix;
    pendingPixEntriesChangeRef.current = onPendingPixEntriesChange;
  }, [onFindExistingPix, onLoadSavedCsvImport, onPendingPixEntriesChange]);

  useEffect(() => {
    if (!isCsvModalOpen || !account) return;
    if (!csvInvoiceCycle) {
      setCsvFileName("");
      setIgnoredCsvEntries([]);
      setIgnoredEntryIds([]);
      pendingPixEntriesChangeRef.current([]);
      return;
    }
    let active = true;
    void loadSavedCsvImportRef.current().then((saved) => {
      if (!active) return;
      if (!saved) {
        setCsvFileName("");
        setIgnoredCsvEntries([]);
        setIgnoredEntryIds([]);
        pendingPixEntriesChangeRef.current([]);
        return;
      }
      setCsvFileName(saved.fileName);
      setIgnoredEntryIds(saved.ignoredEntryIds);
      void (async () => {
        const normalizedEntries = makeSavedEntriesUnique(saved.entries);
        const cycleEntries = normalizedEntries.filter((entry) => belongsToInvoiceCycle(entry, csvInvoiceCycle));
        const alreadyLaunched = await findExistingPixRef.current(cycleEntries, csvInvoiceCycle.closingDay);
        if (!active) return;
        const duplicates = new Set(alreadyLaunched.map((entry) => entry.id));
        const ignoredIds = new Set(saved.ignoredEntryIds);
        setIgnoredCsvEntries(cycleEntries.filter((entry) => ignoredIds.has(entry.id) && !duplicates.has(entry.id)));
        pendingPixEntriesChangeRef.current(cycleEntries.filter((entry) => !ignoredIds.has(entry.id) && !duplicates.has(entry.id)));
      })();
    }).catch(() => {
      if (active) toast.error("Não foi possível carregar a importação de PIX salva.");
    });
    return () => { active = false; };
  }, [account, csvInvoiceCycle, isCsvModalOpen]);
  const processCsv = async (file?: File) => {
    if (!file) return;
    if (!csvInvoiceCycle) {
      toast.error("Não foi possível identificar o mês da fatura ou o fechamento do cartão principal.");
      return;
    }
    if (!file.name.toLowerCase().endsWith(".csv")) {
      toast.error("Selecione um arquivo CSV.");
      return;
    }

    try {
      const text = (await file.text()).replace(/^\uFEFF/, "");
      const firstLine = text.split(/\r?\n/, 1)[0] || "";
      const delimiter = (firstLine.match(/;/g) || []).length > (firstLine.match(/,/g) || []).length ? ";" : ",";
      const parseLine = (line: string) => {
        const cells: string[] = [];
        let cell = "";
        let quoted = false;
        for (let i = 0; i < line.length; i += 1) {
          const char = line[i];
          if (char === '"') {
            if (quoted && line[i + 1] === '"') { cell += '"'; i += 1; }
            else quoted = !quoted;
          } else if (char === delimiter && !quoted) { cells.push(cell.trim()); cell = ""; }
          else cell += char;
        }
        cells.push(cell.trim());
        return cells;
      };
      const lines = text.split(/\r?\n/).filter((line) => line.trim());
      if (lines.length < 2) throw new Error("O CSV não contém lançamentos.");
      const headers = parseLine(lines[0]).map(normalizeText);
      const dateIndex = headers.findIndex((header) => /^(data|date|data do lancamento|data de lancamento|data da transacao)$/.test(header));
      const descriptionIndex = headers.findIndex((header) => /^(descricao|description|historico|detalhes|title|nome)$/.test(header));
      const amountIndex = headers.findIndex((header) => /^(valor|amount|value)$/.test(header));
      if (dateIndex < 0 || descriptionIndex < 0 || amountIndex < 0) {
        throw new Error("Não reconheci as colunas de data, descrição e valor. Envie o CSV para ajustar o formato.");
      }
      const parsed = lines.slice(1).flatMap((line, index) => {
        const cells = parseLine(line);
        const dateRaw = cells[dateIndex] || "";
        const description = cells[descriptionIndex] || "";
        const amountRaw = (cells[amountIndex] || "").replace(/R\$\s*/i, "").replace(/\s/g, "");
        const amount = Number(amountRaw.includes(",") ? amountRaw.replace(/\./g, "").replace(",", ".") : amountRaw);
        const normalizedDescription = normalizeText(description);
        const isOutgoingPix = normalizedDescription.startsWith("transferencia enviada pelo pix");
        if (!isOutgoingPix || !Number.isFinite(amount) || amount >= 0 || !description) return [];
        const dateMatch = dateRaw.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
        const date = dateMatch ? `${dateMatch[3]}-${dateMatch[2]}-${dateMatch[1]}` : dateRaw.slice(0, 10);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return [];
        return [{ id: `csv-${index}`, date, description, amount: Math.abs(amount) }];
      });
      if (!parsed.length) throw new Error("Nenhuma transferência enviada pelo Pix foi encontrada no CSV.");
      const candidates = parsed.map((entry) => ({
        ...entry,
        id: `${file.name}:${entry.id}`,
        note: entry.description
          .replace(/^Transferência enviada pelo Pix\s*-?\s*/i, "")
          .replace(/\s*\([^)]*Transferência enviada[^)]*\)\s*$/i, "")
          .trim() || entry.description,
      }));
      await onSaveCsvImport(file.name, candidates);
      const cycleEntries = candidates.filter((entry) => belongsToInvoiceCycle(entry, csvInvoiceCycle));
      const alreadyLaunched = await onFindExistingPix(cycleEntries, csvInvoiceCycle.closingDay);
      const alreadyLaunchedIds = new Set(alreadyLaunched.map((entry) => entry.id));
      const ignoredIds = new Set(ignoredEntryIds);
      const newEntries = cycleEntries.filter((entry) => !alreadyLaunchedIds.has(entry.id) && !ignoredIds.has(entry.id));
      setIgnoredCsvEntries(cycleEntries.filter((entry) => ignoredIds.has(entry.id) && !alreadyLaunchedIds.has(entry.id)));
      setCsvFileName(file.name);
      if (!cycleEntries.length) {
        onPendingPixEntriesChange([]);
        toast.info("Nenhum PIX deste arquivo pertence ao ciclo da fatura selecionada.");
        return;
      }
      if (!newEntries.length) {
        onPendingPixEntriesChange([]);
        toast.info("Todos os PIX deste ciclo já estão lançados ou ignorados.");
        return;
      }
      onPendingPixEntriesChange(newEntries.map((entry) => ({
        ...entry,
        note: entry.description
          .replace(/^Transferência enviada pelo Pix\s*-?\s*/i, "")
          .replace(/\s*\([^)]*Transferência enviada[^)]*\)\s*$/i, "")
          .trim() || entry.description,
      })));
      toast.success(`${newEntries.length} PIX novo(s) encontrado(s). ${cycleEntries.length - newEntries.length} já lançado(s) ou ignorado(s).`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível ler o CSV.");
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const openCsvEntry = (entry: PixCsvEntry) => {
    onCreateFromCsv(entry);
  };
  const toggleIgnoredEntry = async (entry: PixCsvEntry) => {
    const isIgnored = ignoredEntryIds.includes(entry.id);
    const nextIds = isIgnored ? ignoredEntryIds.filter((id) => id !== entry.id) : [...ignoredEntryIds, entry.id];
    const nextIgnoredEntries = isIgnored
      ? ignoredCsvEntries.filter((item) => item.id !== entry.id)
      : [...ignoredCsvEntries, entry];
    setIgnoredEntryIds(nextIds);
    setIgnoredCsvEntries(nextIgnoredEntries);
    onPendingPixEntriesChange(isIgnored ? pendingPixEntries.filter((item) => item.id !== entry.id) : [...pendingPixEntries, entry]);
    try {
      await onSaveIgnoredCsvEntryIds(nextIds);
      toast.success(isIgnored ? "PIX voltou para os pendentes." : "PIX ignorado.");
    } catch (error) {
      console.error("Erro ao salvar ajuste de PIX ignorado:", error);
      setIgnoredEntryIds(ignoredEntryIds);
      setIgnoredCsvEntries(ignoredCsvEntries);
      onPendingPixEntriesChange(pendingPixEntries);
      toast.error("Não foi possível salvar este ajuste.");
    }
  };
  const visiblePendingEntries = pendingPixEntries.filter(
    (entry) => !ignoredEntryIds.includes(entry.id),
  );
  const accountTransactions = transactions.filter((item) => item.accountId === account?.id);
  const categories = [...new Set(accountTransactions
    .map((transaction) => String(transaction.category || "").trim())
    .filter(Boolean))]
    .sort((left, right) => left.localeCompare(right, "pt-BR"));
  const filteredTransactions = accountTransactions.filter((transaction) => {
    if (categoryFilter !== "all" && String(transaction.category || "").trim() !== categoryFilter) return false;
    if (launcherFilter === "all") return true;
    const selectedMember = members.find((member) => member.id === launcherFilter);
    if (selectedMember) return matchesMember(transaction, selectedMember);
    const rawLauncher = normalizeText(
      `${transaction.launcherName || ""} ${transaction.userName || ""} ${transaction.userEmail || ""}`,
    );
    return rawLauncher.includes(normalizeText(launcherFilter));
  });
  const filteredTotal = filteredTransactions.reduce(
    (totalCents, transaction) => totalCents + Math.round(Number(transaction.value || 0) * 100),
    0,
  ) / 100;

  return (
    <>
      {account && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 backdrop-blur-sm sm:p-6">
          <section
            aria-labelledby="pix-history-title"
            className="flex max-h-[min(88dvh,800px)] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-950 text-white shadow-2xl shadow-black/50"
          >
            <header className="flex items-start justify-between gap-4 border-b border-zinc-800 px-4 py-4 sm:px-6 sm:py-5">
              <div className="flex min-w-0 items-center gap-3">
                <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-purple-400/20 bg-purple-500/10 text-purple-200">
                  <Wallet size={21} aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <h2 id="pix-history-title" className="text-lg font-bold tracking-tight sm:text-xl">Histórico PIX</h2>
                  <p className="mt-0.5 text-xs text-zinc-500 sm:text-sm">Lançamentos da conta PIX</p>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-3">
                <button
                  onClick={onCloseHistory}
                  className="inline-flex h-10 items-center gap-2 rounded-lg border border-zinc-700 bg-zinc-800 px-3 text-sm font-semibold text-zinc-200 transition hover:bg-zinc-700 focus-visible:outline-2 focus-visible:outline-purple-400"
                  type="button"
                  aria-label="Fechar histórico PIX"
                >
                  <X size={16} className="sm:hidden" aria-hidden="true" />
                  <span>Fechar</span>
                </button>
              </div>
            </header>

            <div className="grid grid-cols-1 gap-3 border-b border-zinc-800 bg-zinc-900/30 px-4 py-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-end sm:px-6">
              <div className="min-w-0">
                <span className="mb-1.5 block text-xs font-medium text-zinc-400">Quem lançou</span>
                <SearchSelect
                  aria-label="Quem lançou"
                  searchPlaceholder="Buscar quem lançou"
                  value={launcherFilter}
                  onChange={(event) => onFilterChange(event.target.value)}
                  className="w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2.5 text-sm text-zinc-200 outline-none hover:bg-zinc-800"
                >
                  <option value="all">Todos</option>
                  {members.map((member) => <option key={member.id} value={member.id}>{getMemberLabel(member)}</option>)}
                </SearchSelect>
              </div>
              <div className="min-w-0">
                <span className="mb-1.5 block text-xs font-medium text-zinc-400">Categoria</span>
                <SearchSelect
                  aria-label="Categoria"
                  searchPlaceholder="Buscar categoria"
                  value={categoryFilter}
                  onChange={(event) => setCategoryFilter(event.target.value)}
                  className="w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2.5 text-sm text-zinc-200 outline-none hover:bg-zinc-800"
                >
                  <option value="all">Todas as categorias</option>
                  {categories.map((category) => <option key={category} value={category}>{category}</option>)}
                </SearchSelect>
              </div>
              <input ref={fileInputRef} type="file" accept=".csv,text/csv" className="hidden" onChange={(event) => void processCsv(event.target.files?.[0])} />
              <button
                type="button"
                onClick={onOpenCsvModal}
                className="inline-flex h-[42px] w-full items-center justify-center gap-2 rounded-lg bg-purple-700 px-4 text-sm font-semibold text-white transition hover:bg-purple-600 focus-visible:outline-2 focus-visible:outline-purple-300 sm:w-auto"
                aria-label="Anexar CSV de PIX"
              >
                <FileUp size={17} aria-hidden="true" />
                <span>Anexar CSV</span>
              </button>
            </div>

            <div className="flex min-h-0 flex-1 flex-col">
              <div className="flex flex-wrap items-center justify-between gap-3 px-4 pb-2 pt-4 sm:px-6">
                <h3 className="text-sm font-semibold text-zinc-200">Lançamentos</h3>
                <div className="flex items-center gap-2">
                  <span className="rounded-full border border-zinc-800 bg-zinc-900 px-2.5 py-1 text-xs tabular-nums text-zinc-400">
                    {filteredTransactions.length} {filteredTransactions.length === 1 ? "item" : "itens"}
                  </span>
                  <div className="flex items-center gap-2 rounded-lg border border-purple-400/20 bg-purple-500/10 px-3 py-1.5">
                    <span className="text-[10px] font-medium uppercase tracking-wide text-purple-200/70">Total</span>
                    <span className="text-sm font-semibold tabular-nums text-purple-100">{formatMoney(filteredTotal)}</span>
                  </div>
                </div>
              </div>
              {filteredTransactions.length === 0 ? (
                <div className="m-4 grid min-h-44 flex-1 place-items-center rounded-xl border border-dashed border-zinc-800 bg-zinc-900/30 p-6 text-center sm:m-6 sm:mt-3">
                  <div>
                    <div className="mx-auto mb-3 grid h-11 w-11 place-items-center rounded-full bg-zinc-800 text-zinc-500">
                      <CalendarDays size={20} aria-hidden="true" />
                    </div>
                    <p className="text-sm font-medium text-zinc-300">Nenhum lançamento encontrado</p>
                    <p className="mt-1 text-xs text-zinc-500">
                      {accountTransactions.length > 0 ? "Tente alterar os filtros selecionados." : "Ainda não há lançamentos PIX neste mês."}
                    </p>
                  </div>
                </div>
              ) : (
                <div key={account.id} className="category-scroll min-h-0 flex-1 space-y-2 overflow-y-auto overscroll-contain px-4 pb-5 pt-2 sm:px-6">
                  {filteredTransactions.map((transaction) => (
                    <article key={transaction.id} className="group flex min-w-0 items-center gap-3 rounded-xl border border-zinc-800 bg-zinc-900/70 px-3 py-3 transition hover:border-zinc-700 hover:bg-zinc-900 sm:gap-4 sm:px-4">
                      <div className="grid h-11 w-[68px] shrink-0 place-items-center rounded-lg bg-zinc-800/80 px-1 text-center text-xs font-semibold tabular-nums text-zinc-300">
                        {formatTransactionDate(transaction.date)}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                          <span className="min-w-0 break-words text-sm font-semibold text-zinc-100 sm:text-[15px]">{transaction.note || "Sem descrição"}</span>
                          {transaction.category && <span className="max-w-full truncate rounded-full border border-purple-400/15 bg-purple-500/10 px-2 py-0.5 text-[11px] font-medium text-purple-200">{transaction.category}</span>}
                        </div>
                        <div className="mt-1 flex min-w-0 items-center gap-1.5 text-xs text-zinc-500">
                          <UserRound size={13} className="shrink-0" aria-hidden="true" />
                          <span className="truncate">{getTransactionLauncher(transaction)}</span>
                        </div>
                      </div>
                      <button onClick={() => onStartEdit(transaction)} className="shrink-0 rounded-lg px-1.5 py-2 text-right text-sm font-semibold tabular-nums text-zinc-100 transition hover:text-purple-200 focus-visible:outline-2 focus-visible:outline-purple-400 sm:px-2 sm:text-base" type="button" aria-label={`Editar valor ${formatMoney(Number(transaction.value || 0))}`}>
                        {formatMoney(Number(transaction.value || 0))}
                      </button>
                      <button onClick={() => onAskDelete(transaction)} className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-zinc-500 transition hover:bg-red-500/10 hover:text-red-300 focus-visible:outline-2 focus-visible:outline-red-400" type="button" title="Excluir PIX" aria-label="Excluir PIX">
                        <Trash2 size={16} />
                      </button>
                    </article>
                  ))}
                </div>
              )}
            </div>
          </section>
        </div>
      )}

      {isCsvModalOpen && (
        <div className="fixed inset-0 z-[55] flex items-center justify-center bg-black/70 px-4">
          <div className="flex max-h-[85vh] w-full max-w-2xl flex-col rounded-xl border border-zinc-800 bg-zinc-900 p-6">
            <div className="mb-5 flex items-start justify-between gap-4">
              <div><h2 className="text-lg font-bold">Importar PIX do CSV</h2><p className="text-sm text-zinc-400">Anexe o extrato e lance cada Pix individualmente.</p></div>
              <button type="button" onClick={onCloseCsvModal} className="rounded bg-zinc-700 px-4 py-2 font-semibold transition hover:bg-zinc-600">Fechar</button>
            </div>
            <input ref={fileInputRef} type="file" accept=".csv,text/csv" className="hidden" onChange={(event) => void processCsv(event.target.files?.[0])} />
            <div className="mb-4 flex items-center gap-3 rounded-xl border border-dashed border-zinc-700 bg-zinc-950/50 p-4">
              <FileUp className="shrink-0 text-purple-300" size={22} />
              <span className="min-w-0 flex-1 truncate text-sm text-zinc-300">{csvFileName || "Nenhum arquivo selecionado"}</span>
              <button type="button" onClick={() => fileInputRef.current?.click()} className="shrink-0 rounded-lg bg-purple-700 px-4 py-2 text-sm font-semibold transition hover:bg-purple-600">{csvFileName ? "Substituir arquivo" : "Anexar CSV"}</button>
            </div>
            {visiblePendingEntries.length > 0 || ignoredCsvEntries.length > 0 ? (
              <div className="category-scroll min-h-0 flex-1 space-y-2 overflow-y-auto overscroll-contain pr-2">
                {visiblePendingEntries.map((entry, index) => <div key={`pending-${entry.id}-${index}`} className="flex items-center gap-3 rounded-lg border border-zinc-800 bg-zinc-950/60 px-3 py-2 text-sm">
                  <span className="w-20 shrink-0 text-zinc-400">{formatTransactionDate(entry.date)}</span><span className="min-w-0 flex-1 break-words">{entry.note}</span><span className="shrink-0 font-semibold">{formatMoney(entry.amount)}</span>
                  <button type="button" onClick={() => openCsvEntry(entry)} className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-zinc-400 transition hover:bg-zinc-800 hover:text-purple-200" aria-label="Lançar PIX" title="Lançar PIX"><FilePlus2 size={19} /></button>
                  <button type="button" onClick={() => void toggleIgnoredEntry(entry)} className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-zinc-500 transition hover:bg-purple-500/10 hover:text-purple-200" aria-label="Ignorar lançamento" title="Ignorar lançamento"><Flag size={17} /></button>
                </div>)}
                {ignoredCsvEntries.length > 0 && <div className="pt-2">
                  <button type="button" onClick={() => setShowIgnoredEntries((current) => !current)} className="rounded-full bg-purple-500/10 px-3 py-1 text-xs font-semibold text-purple-200 transition hover:bg-purple-500/20">{showIgnoredEntries ? "Ocultar ignorados" : "Ignorados"} {ignoredCsvEntries.length}</button>
                  {showIgnoredEntries && <div className="mt-2 space-y-2">{ignoredCsvEntries.map((entry, index) => <div key={`ignored-${entry.id}-${index}`} className="flex items-center gap-3 rounded-lg border border-purple-500/20 bg-purple-500/5 px-3 py-2 text-sm">
                    <span className="w-20 shrink-0 text-zinc-400">{formatTransactionDate(entry.date)}</span><span className="min-w-0 flex-1 break-words text-zinc-400">{entry.note}</span><span className="shrink-0 font-semibold text-zinc-400">{formatMoney(entry.amount)}</span>
                    <button type="button" onClick={() => void toggleIgnoredEntry(entry)} className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-purple-200 transition hover:bg-purple-500/15" aria-label="Voltar para pendentes" title="Voltar para pendentes"><Flag size={17} fill="currentColor" /></button>
                  </div>)}</div>}
                </div>}
              </div>
            ) : <div className="rounded-lg bg-zinc-800/70 p-4 text-sm text-zinc-400">Anexe um CSV para visualizar os Pix pendentes de lançamento.</div>}
          </div>
        </div>
      )}

      {editingTransaction && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-[60] px-4">
          <form className="bg-zinc-900 p-6 rounded-xl w-80 border border-zinc-800" onSubmit={(event) => { event.preventDefault(); onSaveEdit(); }}>
            <h2 className="mb-3 text-lg font-bold">Editar PIX</h2>
            <p className="text-sm text-zinc-400 mb-3">{formatTransactionDate(editingTransaction.date)} - {getTransactionLauncher(editingTransaction)}</p>
            <label className="block mb-3">
              <span className="mb-1 block text-xs font-semibold text-zinc-400">Novo valor</span>
              <input type="tel" inputMode="decimal" value={editValue} onChange={(event) => onEditValueChange(event.target.value)} className="w-full p-2 bg-zinc-800 rounded" placeholder="Novo valor" autoFocus />
            </label>
            <div className="flex justify-between gap-2">
              <button className="bg-purple-600 hover:bg-purple-700 px-4 py-2 rounded font-semibold transition" type="submit">Salvar</button>
              <button onClick={onCancelEdit} className="bg-zinc-700 hover:bg-zinc-600 px-4 py-2 rounded font-semibold transition" type="button">Cancelar</button>
            </div>
          </form>
        </div>
      )}

      {deletingTransaction && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-[60] px-4">
          <div className="bg-zinc-900 p-6 rounded-xl w-80 text-center border border-zinc-800">
            <h2 className="mb-3 text-lg font-bold">Excluir PIX?</h2>
            <p className="text-sm text-zinc-400 mb-5">Deseja realmente excluir este PIX?</p>
            <div className="flex justify-between gap-2">
              <button onClick={onConfirmDelete} className="bg-red-500/15 text-red-200 border border-red-500/30 hover:bg-red-500/25 px-4 py-2 rounded font-semibold transition" type="button" autoFocus>Sim</button>
              <button onClick={onCancelDelete} className="bg-zinc-700 hover:bg-zinc-600 px-4 py-2 rounded font-semibold transition" type="button">Cancelar</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
