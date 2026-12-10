"use client";

import { useCallback, useEffect, useState, type DragEvent, type FormEvent, type KeyboardEvent } from "react";
import { Check, ChevronDown, ChevronUp, GripVertical, Plus, Search, Target, Trash2, X } from "lucide-react";
import ReportDetailDialog from "../../../../components/ReportDetailDialog";
import type { FinancialGoal } from "../../../../domain/finance/financialGoal";
import {
  confirmGoalContributionForMonth,
  loadFinancialGoals,
  removeFinancialGoal,
  reorderFinancialGoalsForMonth,
  saveFinancialGoalForMonth,
  updateGoalContributionForMonth,
} from "../../application/financialGoals";

type Props = {
  groupId: string;
  userId: string;
  monthId: string;
  year: number;
  month: number;
  formatMoney: (amount: number) => string;
  onMonthlyPlanChange?: (amountCents: number) => void;
};

const parseCurrency = (value: string) => {
  const normalized = value.replace(/\./g, "").replace(",", ".");
  return normalized.trim() ? Number(normalized) : Number.NaN;
};
const formatCurrencyField = (cents: number) => (cents / 100).toLocaleString("pt-BR", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const formatCurrencyTyping = (value: string) => {
  const cents = Number(value.replace(/\D/g, ""));
  return formatCurrencyField(cents);
};
const normalizeSearchText = (value: string) => value
  .normalize("NFD")
  .replace(/[\u0300-\u036f]/g, "")
  .toLocaleLowerCase("pt-BR");

export default function FinancialGoalsPanel({
  groupId,
  userId,
  monthId,
  year,
  month,
  formatMoney,
  onMonthlyPlanChange,
}: Props) {
  const monthKey = `${year}-${String(month).padStart(2, "0")}`;
  const selectedKey = `${groupId}:${monthId}:${monthKey}`;
  const [goals, setGoals] = useState<FinancialGoal[]>([]);
  const [loadedKey, setLoadedKey] = useState("");
  const [loadError, setLoadError] = useState("");
  const [message, setMessage] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [goalToDelete, setGoalToDelete] = useState<FinancialGoal | null>(null);
  const [editingContributionAmount, setEditingContributionAmount] = useState("0,00");
  const [editingGoal, setEditingGoal] = useState<FinancialGoal | null>(null);
  const [name, setName] = useState("");
  const [priority, setPriority] = useState("0");
  const [targetAmount, setTargetAmount] = useState("0,00");
  const [durationMonths, setDurationMonths] = useState("12");
  const [goalSearch, setGoalSearch] = useState("");
  const [monthlyContributionInputs, setMonthlyContributionInputs] = useState<Record<string, string>>({});
  const [expandedGoalIds, setExpandedGoalIds] = useState<Set<string>>(() => new Set());
  const [draggedGoalId, setDraggedGoalId] = useState<string | null>(null);
  const [dropTargetGoalId, setDropTargetGoalId] = useState<string | null>(null);
  const [dropPosition, setDropPosition] = useState<"before" | "after">("before");

  const refreshData = useCallback(async () => {
    const data = await loadFinancialGoals(groupId, year, month, monthId);
    setGoals(data.goals);
    setMonthlyContributionInputs(Object.fromEntries(data.goals.map((goal) => [goal.id, formatCurrencyField(goal.monthlyContributionInputCents)])));
    onMonthlyPlanChange?.(data.monthlyPlanCents);
    setLoadedKey(selectedKey);
    setLoadError("");
  }, [groupId, year, month, monthId, selectedKey, onMonthlyPlanChange]);

  useEffect(() => {
    let active = true;
    void loadFinancialGoals(groupId, year, month, monthId).then((data) => {
      if (!active) return;
      setGoals(data.goals);
      setMonthlyContributionInputs(Object.fromEntries(data.goals.map((goal) => [goal.id, formatCurrencyField(goal.monthlyContributionInputCents)])));
      onMonthlyPlanChange?.(data.monthlyPlanCents);
      setLoadedKey(selectedKey);
      setLoadError("");
    }).catch((error: unknown) => {
      console.error("Erro ao carregar os objetivos financeiros:", error);
      if (!active) return;
      setLoadError("Não foi possível carregar os objetivos deste mês. Tente novamente.");
    });
    return () => { active = false; };
  }, [groupId, year, month, monthId, selectedKey, onMonthlyPlanChange]);

  const isReady = loadedKey === selectedKey && !loadError;
  const normalizedGoalSearch = normalizeSearchText(goalSearch.trim());
  const orderedGoals = [...goals].sort((a, b) => a.priority - b.priority);
  const matchingGoals = orderedGoals.filter((goal) => normalizeSearchText(goal.name).includes(normalizedGoalSearch));
  const canReorderGoals = isReady && !isSaving && !normalizedGoalSearch && orderedGoals.length > 1;
  const openNewGoal = () => {
    setEditingGoal(null);
    setName("");
    setPriority("0");
    setTargetAmount("0,00");
    setDurationMonths("12");
    setEditingContributionAmount("0,00");
    setMessage("");
    setIsFormOpen(true);
  };

  const openEditGoal = (goal: FinancialGoal) => {
    setEditingGoal(goal);
    setName(goal.name);
    setPriority(String(goal.priority));
    setTargetAmount(formatCurrencyField(goal.targetAmountCents));
    setDurationMonths(String(goal.durationMonths || 12));
    setEditingContributionAmount(formatCurrencyField(goal.confirmedThisMonthCents));
    setMessage("");
    setIsFormOpen(true);
  };

  const handleSave = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setMessage("");
    const parsedTarget = parseCurrency(targetAmount);
    const parsedPriority = Number(priority);
    const parsedDuration = Number(durationMonths);
    const parsedContribution = editingGoal?.isConfirmedThisMonth ? parseCurrency(editingContributionAmount) : null;
    if (!name.trim() || !Number.isFinite(parsedTarget) || parsedTarget <= 0 || !Number.isInteger(parsedDuration) || parsedDuration < 1 || parsedDuration > 600) {
      setMessage("Informe um nome, uma meta maior que zero e um prazo entre 1 e 600 meses.");
      return;
    }
    if (!priority.trim() || !Number.isSafeInteger(parsedPriority) || parsedPriority < 0) {
      setMessage("Informe uma prioridade inteira maior ou igual a zero.");
      return;
    }
    if (parsedContribution !== null && (!Number.isFinite(parsedContribution) || parsedContribution <= 0)) {
      setMessage("Informe um valor maior que zero para o aporte efetivado.");
      return;
    }
    setIsSaving(true);
    try {
      const targetAmountCents = Math.round(parsedTarget * 100);
      const goalSettingsChanged = !editingGoal
        || name.trim() !== editingGoal.name
        || parsedPriority !== editingGoal.priority
        || targetAmountCents !== editingGoal.targetAmountCents
        || parsedDuration !== editingGoal.durationMonths;
      const contributionAmountCents = parsedContribution === null ? null : Math.round(parsedContribution * 100);
      const contributionChanged = editingGoal?.isConfirmedThisMonth
        && contributionAmountCents !== editingGoal.confirmedThisMonthCents;

      if (goalSettingsChanged) {
        await saveFinancialGoalForMonth(groupId, userId, year, month, monthId, {
          name,
          priority: parsedPriority,
          targetAmountCents,
          durationMonths: parsedDuration,
        }, editingGoal?.id);
      }
      if (editingGoal && contributionChanged && contributionAmountCents !== null) {
        await updateGoalContributionForMonth(groupId, userId, year, month, monthId, editingGoal.id, {
          amountCents: contributionAmountCents,
        });
      }
      await refreshData();
      setIsFormOpen(false);
      setMessage("");
    } catch (error) {
      console.error("Erro ao salvar objetivo financeiro:", error);
      setMessage(error instanceof Error ? error.message : "Não foi possível salvar o objetivo.");
    } finally {
      setIsSaving(false);
    }
  };

  const confirmContribution = async (goal: FinancialGoal) => {
    const amount = parseCurrency(monthlyContributionInputs[goal.id] ?? "");
    if (!Number.isFinite(amount) || amount <= 0) {
      setMessage("Informe um valor maior que zero para efetivar a reserva.");
      return;
    }
    setIsSaving(true);
    setMessage("");
    try {
      await confirmGoalContributionForMonth(groupId, userId, year, month, monthId, goal.id, { amountCents: Math.round(amount * 100) });
      await refreshData();
      setMessage("");
    } catch (error) {
      console.error("Erro ao atualizar objetivo financeiro:", error);
      setMessage(error instanceof Error ? error.message : "Não foi possível atualizar o objetivo.");
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteGoal = async () => {
    if (!goalToDelete) return;
    setIsSaving(true);
    setMessage("");
    try {
      await removeFinancialGoal(groupId, userId, year, month, monthId, goalToDelete.id);
      await refreshData();
      setMessage("");
      setGoalToDelete(null);
    } catch (error) {
      console.error("Erro ao excluir objetivo financeiro:", error);
      setMessage(error instanceof Error ? error.message : "Não foi possível excluir o objetivo.");
    } finally {
      setIsSaving(false);
    }
  };

  const persistGoalOrder = async (nextOrder: FinancialGoal[]) => {
    if (!canReorderGoals) return;
    const orderedGoalIds = nextOrder.map((goal) => goal.id);
    if (orderedGoalIds.every((goalId, index) => goalId === orderedGoals[index]?.id)) return;

    setIsSaving(true);
    setMessage("");
    setDraggedGoalId(null);
    setDropTargetGoalId(null);
    try {
      await reorderFinancialGoalsForMonth(groupId, userId, year, month, monthId, orderedGoalIds);
      await refreshData();
    } catch (error) {
      console.error("Erro ao reorganizar os objetivos financeiros:", error);
      try { await refreshData(); } catch { /* Keep the reorder error visible. */ }
      setMessage(error instanceof Error ? error.message : "Não foi possível atualizar a prioridade dos objetivos.");
    } finally {
      setIsSaving(false);
    }
  };

  const dropGoalOn = (event: DragEvent<HTMLElement>, targetGoalId: string) => {
    event.preventDefault();
    const sourceGoalId = event.dataTransfer.getData("text/plain") || draggedGoalId;
    setDraggedGoalId(null);
    setDropTargetGoalId(null);
    if (!canReorderGoals || !sourceGoalId || sourceGoalId === targetGoalId) return;

    const nextOrder = [...orderedGoals];
    const sourceIndex = nextOrder.findIndex((goal) => goal.id === sourceGoalId);
    if (sourceIndex < 0) return;
    const [sourceGoal] = nextOrder.splice(sourceIndex, 1);
    const targetIndex = nextOrder.findIndex((goal) => goal.id === targetGoalId);
    if (!sourceGoal || targetIndex < 0) return;
    const targetBounds = event.currentTarget.getBoundingClientRect();
    const insertAfterTarget = orderedGoals.findIndex((goal) => goal.id === targetGoalId) > 0
      && event.clientY > targetBounds.top + targetBounds.height / 2;
    nextOrder.splice(targetIndex + (insertAfterTarget ? 1 : 0), 0, sourceGoal);
    void persistGoalOrder(nextOrder);
  };

  const moveGoalWithKeyboard = (event: KeyboardEvent<HTMLButtonElement>, goalId: string) => {
    if (!canReorderGoals || (event.key !== "ArrowUp" && event.key !== "ArrowDown")) return;
    event.preventDefault();
    const currentIndex = orderedGoals.findIndex((goal) => goal.id === goalId);
    const targetIndex = currentIndex + (event.key === "ArrowUp" ? -1 : 1);
    if (targetIndex < 0 || targetIndex >= orderedGoals.length) return;
    const nextOrder = [...orderedGoals];
    const [goal] = nextOrder.splice(currentIndex, 1);
    nextOrder.splice(targetIndex, 0, goal);
    void persistGoalOrder(nextOrder);
  };

  return (
    <div className="category-scroll max-h-[calc(100dvh-12rem)] min-h-[420px] overflow-y-auto overscroll-contain rounded-2xl border border-zinc-800 bg-zinc-900/70 p-5 pr-3 sm:p-8 sm:pr-6">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold">Objetivos financeiros</h2>
        </div>
        <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
          <div className="relative min-w-0 flex-1 sm:w-56 sm:flex-none">
            <Search size={16} aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" />
            <input type="text" value={goalSearch} onChange={(event) => setGoalSearch(event.target.value)} placeholder="Buscar objetivo" aria-label="Buscar objetivo pelo nome" className="w-full rounded-lg border border-zinc-700 bg-zinc-950 py-2 pl-9 pr-9 text-sm text-white outline-none placeholder:text-zinc-500 focus:border-purple-400" />
            {goalSearch && <button type="button" onClick={() => setGoalSearch("")} aria-label="Limpar busca de objetivos" title="Limpar busca" className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-zinc-500 transition hover:bg-zinc-800 hover:text-white focus-visible:outline-2 focus-visible:outline-purple-400"><X size={14} aria-hidden="true" /></button>}
          </div>
          <button type="button" onClick={openNewGoal} disabled={!isReady || isSaving} className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg bg-purple-600 px-3 py-2 text-sm font-semibold text-white transition hover:bg-purple-500 disabled:opacity-50">
            <Plus size={16} /> Novo objetivo
          </button>
        </div>
      </div>

      {loadError && <div role="alert" className="mb-4 rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-200">{loadError}</div>}
      {!isReady && !loadError && <p className="mb-4 text-sm text-zinc-400">Carregando objetivos…</p>}

      {isReady && goals.length === 0 ? (
        <div className="rounded-xl border border-dashed border-zinc-700 bg-black/10 p-8 text-center">
          <Target className="mx-auto mb-3 text-purple-300" size={28} />
          <h3 className="font-semibold">Nenhum objetivo cadastrado</h3>
          <p className="mt-1 text-sm text-zinc-400">Crie uma meta e defina quanto ficará reservado por mês.</p>
          <button type="button" onClick={openNewGoal} className="mt-4 inline-flex items-center gap-2 rounded-lg bg-purple-600 px-3 py-2 text-sm font-semibold hover:bg-purple-500"><Plus size={16} /> Criar primeiro objetivo</button>
        </div>
      ) : isReady && matchingGoals.length === 0 ? (
        <div className="rounded-xl border border-dashed border-zinc-700 bg-black/10 p-6 text-center">
          <p className="text-sm text-zinc-300">Nenhum objetivo encontrado para “{goalSearch.trim()}”.</p>
          <button type="button" onClick={() => setGoalSearch("")} className="mt-3 rounded-lg border border-zinc-700 px-3 py-1.5 text-sm text-zinc-300 transition hover:bg-zinc-800 hover:text-white">Limpar busca</button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          {matchingGoals.map((goal) => {
            const progress = goal.targetAmountCents > 0 ? Math.min(100, goal.reservedAmountCents / goal.targetAmountCents * 100) : 0;
            const remaining = Math.max(0, goal.targetAmountCents - goal.reservedAmountCents);
            const isExpanded = expandedGoalIds.has(goal.id);
            const detailsId = `financial-goal-details-${goal.id}`;
            return (
              <article
                key={goal.id}
                onDragOver={(event) => {
                  if (!canReorderGoals || !draggedGoalId || draggedGoalId === goal.id) return;
                  event.preventDefault();
                  event.dataTransfer.dropEffect = "move";
                  const bounds = event.currentTarget.getBoundingClientRect();
                  const targetIndex = orderedGoals.findIndex((item) => item.id === goal.id);
                  setDropTargetGoalId(goal.id);
                  setDropPosition(targetIndex > 0 && event.clientY > bounds.top + bounds.height / 2 ? "after" : "before");
                }}
                onDrop={(event) => dropGoalOn(event, goal.id)}
                className={`relative self-start rounded-xl border bg-black/20 p-3 transition-colors ${draggedGoalId === goal.id ? "opacity-50" : "border-zinc-800"} ${dropTargetGoalId === goal.id && dropPosition === "before" ? "border-t-2 border-t-purple-400" : ""} ${dropTargetGoalId === goal.id && dropPosition === "after" ? "border-b-2 border-b-purple-400" : ""}`}
              >
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    draggable={canReorderGoals}
                    disabled={!isReady || isSaving || orderedGoals.length < 2 || !!normalizedGoalSearch}
                    onDragStart={(event) => {
                      event.dataTransfer.setData("text/plain", goal.id);
                      event.dataTransfer.effectAllowed = "move";
                      setDraggedGoalId(goal.id);
                    }}
                    onDragEnd={() => { setDraggedGoalId(null); setDropTargetGoalId(null); }}
                    onKeyDown={(event) => moveGoalWithKeyboard(event, goal.id)}
                    aria-label={`Reordenar ${goal.name}, prioridade ${goal.priority}. Use as setas para cima e para baixo.`}
                    title={normalizedGoalSearch ? "Limpe a busca para reorganizar os objetivos" : `Arraste para alterar a prioridade (${goal.priority})`}
                    className="shrink-0 cursor-grab rounded-md p-1 text-zinc-500 transition hover:bg-zinc-800 hover:text-zinc-200 active:cursor-grabbing focus-visible:outline-2 focus-visible:outline-purple-400 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <GripVertical size={16} aria-hidden="true" />
                  </button>
                  <div className="min-w-0 flex-1">
                    <h3 className="truncate text-sm font-medium">{goal.name}</h3>
                  </div>
                  {!isExpanded && <span className="shrink-0 text-xs font-semibold tabular-nums text-purple-200">{progress.toLocaleString("pt-BR", { maximumFractionDigits: 0 })}%</span>}
                  <button type="button" onClick={() => setExpandedGoalIds((current) => {
                    const next = new Set(current);
                    if (next.has(goal.id)) next.delete(goal.id);
                    else next.add(goal.id);
                    return next;
                  })} aria-expanded={isExpanded} aria-controls={detailsId} aria-label={isExpanded ? `Recolher objetivo ${goal.name}` : `Expandir objetivo ${goal.name}`} title={isExpanded ? "Recolher objetivo" : "Expandir objetivo"} className="shrink-0 rounded-lg p-1.5 text-zinc-400 transition hover:bg-zinc-800 hover:text-white focus-visible:outline-2 focus-visible:outline-purple-400">
                    {isExpanded ? <ChevronUp size={18} aria-hidden="true" /> : <ChevronDown size={18} aria-hidden="true" />}
                  </button>
                </div>
                {!isExpanded && (
                  <div className="mt-2">
                    <div className="h-1 overflow-hidden rounded-full bg-zinc-800" role="progressbar" aria-label={`Progresso de ${goal.name}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress)}>
                      <div className="h-full rounded-full bg-purple-500 transition-all" style={{ width: `${progress}%` }} />
                    </div>
                  </div>
                )}
                <div id={detailsId} hidden={!isExpanded} className="mt-4 border-t border-zinc-800 pt-4">
                  <div className="flex items-start justify-between gap-3">
                    <p className="text-xs text-zinc-400">Meta: {formatMoney(goal.targetAmountCents / 100)}</p>
                  </div>
                  <div className="mt-3 flex items-end justify-between gap-3">
                    <div>
                      <span className="text-xs text-zinc-400">Reservado</span>
                      <strong className="mt-1 block text-xl tabular-nums">{formatMoney(goal.reservedAmountCents / 100)}</strong>
                    </div>
                    <span className="text-sm font-semibold tabular-nums text-purple-200">{progress.toLocaleString("pt-BR", { maximumFractionDigits: 0 })}%</span>
                  </div>
                  <div className="mt-3 h-2 overflow-hidden rounded-full bg-zinc-800" role="progressbar" aria-label={`Progresso de ${goal.name}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress)}>
                    <div className="h-full rounded-full bg-purple-500 transition-all" style={{ width: `${progress}%` }} />
                  </div>
                  <p className="mt-3 text-xs text-zinc-400">
                    {`Faltam ${formatMoney(remaining / 100)} · ${goal.estimatedMonthsAtCurrentPace ?? "—"} ${goal.estimatedMonthsAtCurrentPace === 1 ? "mês restante" : "meses restantes"}`}
                  </p>
                  {!goal.isConfirmedThisMonth && <label className="mt-3 block text-xs text-zinc-400">
                    Valor para reservar neste mês
                    <div className="mt-1 flex items-center gap-2 rounded-lg border border-zinc-700 bg-zinc-950 px-3 focus-within:border-purple-400">
                      <span className="text-sm text-zinc-500">R$</span>
                      <input type="tel" inputMode="decimal" value={monthlyContributionInputs[goal.id] ?? "0,00"} onChange={(event) => setMonthlyContributionInputs((current) => ({ ...current, [goal.id]: formatCurrencyTyping(event.target.value) }))} disabled={!isReady || isSaving} className="w-full bg-transparent py-2 text-right tabular-nums text-white outline-none" aria-label={`Valor para reservar neste mês para ${goal.name}`} />
                    </div>
                  </label>}
                  <div className="mt-4 flex flex-wrap gap-2 border-t border-zinc-800 pt-3">
                    <button type="button" disabled={!isReady || isSaving} onClick={() => openEditGoal(goal)} className="rounded-md border border-zinc-700 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-800 disabled:opacity-50">Editar</button>
                    <button type="button" disabled={!isReady || isSaving} onClick={() => setGoalToDelete(goal)} aria-label={`Excluir objetivo ${goal.name}`} title="Excluir objetivo" className="inline-flex items-center justify-center rounded-md border border-red-500/30 px-2.5 py-1.5 text-red-300 transition hover:bg-red-500/10 disabled:opacity-50"><Trash2 size={15} aria-hidden="true" /></button>
                    <button type="button" disabled={!isReady || isSaving || goal.isConfirmedThisMonth || !Number.isFinite(parseCurrency(monthlyContributionInputs[goal.id] ?? "")) || parseCurrency(monthlyContributionInputs[goal.id] ?? "") <= 0} onClick={() => void confirmContribution(goal)} className={`ml-auto inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-60 ${goal.isConfirmedThisMonth ? "border border-emerald-500/30 bg-emerald-500/10 text-emerald-300" : "bg-purple-600 text-white hover:bg-purple-500"}`}>
                      {goal.isConfirmedThisMonth ? <><Check size={14} /> Efetivado neste mês · {formatMoney(goal.confirmedThisMonthCents / 100)}</> : <>Efetivar reserva · {formatMoney(Math.round((parseCurrency(monthlyContributionInputs[goal.id] ?? "0,00") || 0) * 100) / 100)}</>}
                    </button>
                    {goal.reservedAmountCents >= goal.targetAmountCents && <span className="inline-flex items-center gap-1.5 self-center text-xs font-medium text-emerald-300"><Check size={14} /> Meta alcançada</span>}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {message && <p role="status" className="mt-4 text-sm text-zinc-300">{message}</p>}

      {goalToDelete && (
        <ReportDetailDialog title="Excluir objetivo?" busy={isSaving} onClose={() => !isSaving && setGoalToDelete(null)}>
          <div className="space-y-4">
            <p className="text-sm text-zinc-300">“{goalToDelete.name}” deixará de aparecer a partir de {String(month).padStart(2, "0")}/{year}. Os meses anteriores e as reservas já efetivadas serão preservados.</p>
            {message && <p role="alert" className="text-sm text-red-300">{message}</p>}
            <div className="flex justify-end gap-2 border-t border-zinc-800 pt-4">
              <button type="button" onClick={() => setGoalToDelete(null)} disabled={isSaving} className="rounded-lg border border-zinc-700 px-4 py-2 text-sm text-zinc-300 hover:bg-zinc-800 disabled:opacity-50">Cancelar</button>
              <button type="button" onClick={() => void handleDeleteGoal()} disabled={isSaving} className="inline-flex items-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-500 disabled:opacity-50"><Trash2 size={15} />{isSaving ? "Excluindo…" : "Excluir objetivo"}</button>
            </div>
          </div>
        </ReportDetailDialog>
      )}

      {isFormOpen && (
        <ReportDetailDialog title={editingGoal ? "Editar objetivo" : "Novo objetivo"} onClose={() => !isSaving && setIsFormOpen(false)} busy={isSaving}>
          <form onSubmit={handleSave} className="space-y-4">
            <label className="block text-sm text-zinc-300">
              Nome do objetivo
              <input autoFocus value={name} onChange={(event) => setName(event.target.value)} maxLength={60} placeholder="Ex.: Comprar um carro" className="mt-1 w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2.5 text-white outline-none focus:border-purple-400" disabled={isSaving} />
            </label>
            <div className="grid gap-3 sm:grid-cols-3">
              <label className="block text-sm text-zinc-300">
                Valor da meta
                <div className="mt-1 flex items-center gap-2 rounded-lg border border-zinc-700 bg-zinc-950 px-3 focus-within:border-purple-400">
                  <span className="text-sm text-zinc-500">R$</span>
                  <input type="text" inputMode="decimal" value={targetAmount} onChange={(event) => setTargetAmount(formatCurrencyTyping(event.target.value))} className="w-full bg-transparent py-2.5 text-right tabular-nums text-white outline-none" disabled={isSaving} />
                </div>
              </label>
              <label className="block text-sm text-zinc-300">
                Em quanto tempo?
                <div className="mt-1 flex items-center gap-2 rounded-lg border border-zinc-700 bg-zinc-950 px-3 focus-within:border-purple-400">
                  <input type="text" inputMode="numeric" pattern="[0-9]*" value={durationMonths} onChange={(event) => setDurationMonths(event.target.value)} className="w-full bg-transparent py-2.5 text-right tabular-nums text-white outline-none" disabled={isSaving} />
                  <span className="text-sm text-zinc-500">meses</span>
                </div>
              </label>
              <label className="block text-sm text-zinc-300">
                Prioridade
                <input type="text" inputMode="numeric" pattern="[0-9]*" value={priority} onChange={(event) => setPriority(event.target.value)} className="mt-1 w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2.5 text-right tabular-nums text-white outline-none focus:border-purple-400" disabled={isSaving} required aria-describedby="financial-goal-priority-hint" />
                <span id="financial-goal-priority-hint" className="mt-1 block text-xs text-zinc-500">0 aparece primeiro; quanto menor, maior a prioridade.</span>
              </label>
            </div>
            <div className="rounded-lg border border-purple-400/20 bg-purple-400/5 px-3 py-2.5 text-sm text-zinc-300">
              Reserva estimada: <strong className="text-purple-200">{formatMoney(Math.ceil(Math.max(0, (Math.round((parseCurrency(targetAmount) || 0) * 100) - (editingGoal?.reservedBeforeMonthCents || 0)) / Math.max(1, Number(durationMonths) || 1)) / 100))}/mês</strong>
            </div>
            {editingGoal?.isConfirmedThisMonth && <label className="block text-sm text-zinc-300">
              Valor efetivado neste mês
              <div className="mt-1 flex items-center gap-2 rounded-lg border border-zinc-700 bg-zinc-950 px-3 focus-within:border-purple-400">
                <span className="text-sm text-zinc-500">R$</span>
                <input type="tel" inputMode="decimal" value={editingContributionAmount} onChange={(event) => setEditingContributionAmount(formatCurrencyTyping(event.target.value))} disabled={isSaving} className="w-full bg-transparent py-2.5 text-right tabular-nums text-white outline-none" aria-label="Valor efetivado neste mês" />
              </div>
            </label>}
            <p className="text-xs text-zinc-500">A reserva estimada só será descontada dos saldos real e previsto quando você efetivá-la no mês. Alterações não modificam os meses anteriores.</p>
            {message && <p role="alert" className="text-sm text-red-300">{message}</p>}
            <div className="flex justify-end gap-2 border-t border-zinc-800 pt-4">
              <button type="button" onClick={() => setIsFormOpen(false)} disabled={isSaving} className="rounded-lg border border-zinc-700 px-4 py-2 text-sm text-zinc-300 hover:bg-zinc-800 disabled:opacity-50">Cancelar</button>
              <button type="submit" disabled={isSaving || !isReady} className="rounded-lg bg-purple-600 px-4 py-2 text-sm font-semibold text-white hover:bg-purple-500 disabled:opacity-50">{isSaving ? "Salvando…" : "Salvar objetivo"}</button>
            </div>
          </form>
        </ReportDetailDialog>
      )}
    </div>
  );
}
