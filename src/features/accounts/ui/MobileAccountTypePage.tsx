"use client";

import { usePendingImports } from "./usePendingImports";
import PendingImportDot from "../../../components/PendingImportDot";

import AppHeader from "../../../components/AppHeader";

import SearchSelect from "../../../components/SearchSelect";

import MonthSelect from "../../../components/MonthSelect";
import Image from "next/image";

import { useValueVisibility } from "../../../hooks/useValueVisibility";

import { useEffect, useMemo, useState } from "react";
import type { User } from "firebase/auth";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, Menu, Plus, Trash2, X } from "lucide-react";
import { toast } from "sonner";

import { getCurrentWebUser, observeWebUser, signOutWebUser } from "../../auth/application/webSession";
import type { GroupMemberListItem } from "../../../domain/finance/groupMember";
import type { FinanceMonth } from "../../../domain/finance/month";
import type { FinanceTransaction } from "../../../domain/finance/transaction";
import {
  formatAccountNameWithDueDay,
  isCalculatedAccount,
  isCreditCardAccount,
  isInstallmentAccount,
  isPixAccount,
  type FinanceAccount,
} from "../../../domain/finance/account";
import {
  deleteMobileAccount,
  deleteMobileCurrentUserAccount,
  deleteMobileTransaction,
  ensureMobilePersonalSpace,
  ensureMobileUserProfile,
  getMobileAccountMonths,
  getMobileAccountsByMonth,
  getMobileGroupMembers,
  getMobileTransactions,
  inviteMobileGroupMember,
  removeMobileGroupMember,
  setMobileActiveSpace,
  toggleMobileAccountPaid,
  updateMobileAccountValue,
  updateMobileTransaction,
} from "../application/mobileAccountCommands";
import CreateAccountModal from "./CreateAccountModal";
import EditAccountModal from "./EditAccountModal";
import LaunchModal from "../../transaction-entry/ui/LaunchModal";
import PaymentSchedule from "../../../components/PaymentSchedule";
import { useModalKeyboardActions } from "../../../hooks/useModalKeyboardActions";

type Props = {
  agenda?: boolean;
  accountType: "CREDIT" | "FIXED" | "VARIABLE";
  title: string;
  totalLabel: string;
  emptyLabel: string;
  deleteTitle: string;
  deletedMessage: string;
};

const ALL_LAUNCHERS = "all";

type LauncherFilter = string;


export default function MobileAccountTypePage({
  agenda = false,
  accountType,
  title,
  totalLabel,
  emptyLabel,
  deleteTitle,
  deletedMessage,
}: Props) {
  const router = useRouter();
  const fieldLabelClass = "mb-1 block text-xs font-semibold text-zinc-400";

  const [user, setUser] = useState<User | null>(null);
  const [isCheckingSession, setIsCheckingSession] = useState(true);
  const [groupId, setGroupId] = useState("");
  const [activeSpace, setActiveSpaceState] = useState<"family" | "personal">("family");
  const [months, setMonths] = useState<FinanceMonth[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [monthId, setMonthId] = useState<string | null>(null);
  const [accounts, setAccounts] = useState<FinanceAccount[]>([]);
  const [transactions, setTransactions] = useState<FinanceTransaction[]>([]);
  const [members, setMembers] = useState<GroupMemberListItem[]>([]);
  const pendingImportIds = usePendingImports(months.find((item) => item.id === monthId), accounts, user?.uid);
  const [showValues, setShowValues] = useValueVisibility();
  const [showCreate, setShowCreate] = useState(false);
  const [showLaunch, setShowLaunch] = useState(false);
  const [isSideMenuOpen, setIsSideMenuOpen] = useState(false);

  const [showUserMenu, setShowUserMenu] = useState(false);
  const [showMembersModal, setShowMembersModal] = useState(false);
  const [isLoadingMembers, setIsLoadingMembers] = useState(false);
  const [showAddMemberModal, setShowAddMemberModal] = useState(false);
  const [memberName, setMemberName] = useState("");
  const [memberEmail, setMemberEmail] = useState("");
  const [isSavingMember, setIsSavingMember] = useState(false);
  const [memberToDelete, setMemberToDelete] =
    useState<GroupMemberListItem | null>(null);
  const [isDeletingMember, setIsDeletingMember] = useState(false);
  const [showMoreOptionsModal, setShowMoreOptionsModal] = useState(false);
  const [showDeleteAccountModal, setShowDeleteAccountModal] = useState(false);
  const [isDeletingAccount, setIsDeletingAccount] = useState(false);
  const [editAccount, setEditAccount] = useState<FinanceAccount | null>(null);
  const [editValue, setEditValue] = useState("");
  const [detailsAccount, setDetailsAccount] = useState<FinanceAccount | null>(
    null
  );
  const [accountToDelete, setAccountToDelete] =
    useState<FinanceAccount | null>(null);
  const [pixAccount, setPixAccount] = useState<FinanceAccount | null>(null);
  const [pixEditingId, setPixEditingId] = useState<string | null>(null);
  const [pixEditValue, setPixEditValue] = useState("");
  const [pixLauncherFilter, setPixLauncherFilter] =
    useState<LauncherFilter>(ALL_LAUNCHERS);
  const [pixCategoryFilter, setPixCategoryFilter] = useState("all");
  const [pixDeletingTransaction, setPixDeletingTransaction] =
    useState<FinanceTransaction | null>(null);

  const formatMoney = (value: number) => {
    if (!showValues) return "R$ ••••••";

    return Number(value || 0).toLocaleString("pt-BR", {
      style: "currency",
      currency: "BRL",
    });
  };

  const getInitials = (email?: string | null) => {
    if (!email) return "?";

    const prefix = email.split("@")[0];
    const parts = prefix.split(/[._-]/g).filter(Boolean);

    if (!parts.length) return prefix.slice(0, 2).toUpperCase();

    return parts
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() || "")
      .join("");
  };

  const handleLogout = async () => {
    await signOutWebUser();
    setShowUserMenu(false);
    setShowMembersModal(false);
    setShowAddMemberModal(false);
    setShowMoreOptionsModal(false);
    setShowDeleteAccountModal(false);
    router.push("/");
  };

  const openMembers = async () => {
    if (!groupId) return;

    setShowUserMenu(false);
    setShowMembersModal(true);
    setIsLoadingMembers(true);

    try {
      const groupMembers = await getMobileGroupMembers(groupId);
      setMembers(groupMembers);
    } catch (error) {
      console.error("Erro ao carregar membros:", error);
      toast.error("Nao foi possivel carregar os membros.");
    } finally {
      setIsLoadingMembers(false);
    }
  };

  const openAddMember = () => {
    setMemberName("");
    setMemberEmail("");
    setShowAddMemberModal(true);
  };

  const closeAddMember = () => {
    if (isSavingMember) return;

    setMemberName("");
    setMemberEmail("");
    setShowAddMemberModal(false);
  };

  const saveMember = async () => {
    const currentUser = getCurrentWebUser();
    const normalizedName = memberName.trim();
    const normalizedEmail = memberEmail.trim().toLowerCase();

    if (!groupId || !currentUser) return;

    if (!normalizedName) {
      toast.error("Informe o nome do membro.");
      return;
    }

    if (!normalizedEmail || !normalizedEmail.includes("@")) {
      toast.error("Informe um e-mail valido.");
      return;
    }

    setIsSavingMember(true);

    try {
      await inviteMobileGroupMember(
        normalizedName,
        normalizedEmail,
        groupId,
        currentUser.uid
      );

      const groupMembers = await getMobileGroupMembers(groupId);
      setMembers(groupMembers);
      setMemberName("");
      setMemberEmail("");
      setShowAddMemberModal(false);
      toast.success("Membro cadastrado com sucesso.");
    } catch (error) {
      console.error("Erro ao cadastrar membro:", error);
      toast.error(
        error instanceof Error
          ? error.message
          : "Nao foi possivel cadastrar o membro."
      );
    } finally {
      setIsSavingMember(false);
    }
  };

  const canDeleteMembers = members.some(
    (member) => member.id === getCurrentWebUser()?.uid && member.role === "admin"
  );

  const confirmDeleteMember = async () => {
    if (!memberToDelete || !groupId) return;

    setIsDeletingMember(true);

    try {
      await removeMobileGroupMember(memberToDelete);
      const groupMembers = await getMobileGroupMembers(groupId);
      setMembers(groupMembers);
      setMemberToDelete(null);
      toast.success("Membro removido com sucesso.");
    } catch (error) {
      console.error("Erro ao remover membro:", error);
      toast.error("Nao foi possivel remover o membro.");
    } finally {
      setIsDeletingMember(false);
    }
  };

  const confirmDeleteAccount = async () => {
    const currentUser = getCurrentWebUser();
    if (!currentUser) return;

    setIsDeletingAccount(true);

    try {
      const currentProfile = await ensureMobileUserProfile(currentUser);
      await deleteMobileCurrentUserAccount(currentProfile);
      if (currentProfile.personalGroupId === currentProfile.groupId) {
        toast.success("Espaço pessoal excluído.");
        window.location.reload();
        return;
      }
      await signOutWebUser();
      router.push("/");
      toast.success("Conta excluida com sucesso.");
    } catch (error) {
      console.error("Erro ao excluir conta:", error);
      toast.error("Nao foi possivel excluir a conta.");
    } finally {
      setIsDeletingAccount(false);
    }
  };

  const parseCurrency = (value: string) => {
    if (!value) return 0;
    return Number(value.replace(/\./g, "").replace(",", "."));
  };

  const formatCurrencyInput = (value: number) =>
    Number(value || 0).toLocaleString("pt-BR", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });

  const formatCurrencyTyping = (nextValue: string) => {
    const numbers = nextValue.replace(/\D/g, "");
    const amount = Number(numbers) / 100;

    return amount.toLocaleString("pt-BR", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  };

  const loadData = async (targetMonthId: string) => {
    const [accs, trans] = await Promise.all([
      getMobileAccountsByMonth(targetMonthId),
      getMobileTransactions(targetMonthId),
    ]);

    setAccounts(accs as FinanceAccount[]);
    setTransactions(trans);
  };

  useEffect(() => {
    let active = true;
    const unsubscribe = observeWebUser(async (user) => {
      if (!user) {
        setIsCheckingSession(true);
        router.replace("/");
        return;
      }

      setIsCheckingSession(true);
      setUser(user);

      const profile = await ensureMobileUserProfile(user);
      if (!active) return;
      setGroupId(profile.groupId);
      setActiveSpaceState(profile.activeSpace === "personal" ? "personal" : "family");
      setPixLauncherFilter(user.uid || ALL_LAUNCHERS);

      const [all, groupMembers] = await Promise.all([
        getMobileAccountMonths(profile.groupId),
        getMobileGroupMembers(profile.groupId),
      ]);
      if (!active) return;
      setMembers(groupMembers);
      if (!all || all.length === 0) {
        setIsCheckingSession(false);
        return;
      }

      const requestedMonth = new URLSearchParams(window.location.search).get("month");
      const requestedIndex = all.findIndex(month => month.id === requestedMonth);
      const lastIndex = requestedIndex >= 0 ? requestedIndex : all.length - 1;
      setMonths(all);
      setCurrentIndex(lastIndex);
      setMonthId(all[lastIndex].id);
      await loadData(all[lastIndex].id);
      if (active) setIsCheckingSession(false);
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [router]);

  const switchSpace = async () => {
    const currentUser = getCurrentWebUser();
    if (!currentUser) return;
    const nextSpace = activeSpace === "family" ? "personal" : "family";
    try {
      if (nextSpace === "personal") await ensureMobilePersonalSpace(currentUser);
      await setMobileActiveSpace(currentUser, nextSpace);
      setShowUserMenu(false);
      window.location.reload();
    } catch (error) {
      console.error("Erro ao alternar espaço:", error);
      toast.error("Não foi possível alternar o espaço.");
    }
  };


  const getAccountValue = (account: FinanceAccount) => {
    const baseValue = Number(account.value || 0);

    if (!isCreditCardAccount(account)) {
      return baseValue;
    }

    const totalTransactions = transactions
      .filter((transaction) => transaction.accountId === account.id)
      .reduce(
        (sum, transaction) => sum + Number(transaction.value || 0),
        0
      );

    return baseValue + totalTransactions;
  };

  const visibleAccounts = useMemo(() => {
    return accounts
      .filter((account) => account.type === accountType)
      .sort((a, b) => {
        const aDueDay = Number(a.dia_vencimento || 999);
        const bDueDay = Number(b.dia_vencimento || 999);
        if (aDueDay !== bDueDay) return aDueDay - bDueDay;
        return String(a.name || "").localeCompare(String(b.name || ""));
      });
  }, [accounts, accountType]);

  const totalAmount = visibleAccounts.reduce(
    (sum, account) => sum + getAccountValue(account),
    0
  );

  const pixTransactions = transactions.filter(
    (transaction) => transaction.accountId === pixAccount?.id
  );
  const normalizeText = (value: string) =>
    String(value || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .trim();
  const getMemberLabel = (member: GroupMemberListItem) =>
    member.name || member.email.split("@")[0] || "Sem nome";
  const pixCategories = [...new Set(pixTransactions
    .map((transaction) => String(transaction.category || "").trim())
    .filter(Boolean))]
    .sort((left, right) => left.localeCompare(right, "pt-BR"));
  const transactionMatchesMember = (
    transaction: FinanceTransaction,
    member: GroupMemberListItem
  ) => {
    const launcherId = transaction.launcherId || transaction.userId || "";

    if (member.status === "active" && launcherId && launcherId === member.id) {
      return true;
    }

    const rawLauncher = normalizeText(
      `${transaction.launcherName || ""} ${transaction.userName || ""} ${
        transaction.userEmail || ""
      }`
    );
    const memberName = normalizeText(member.name);
    const memberEmail = normalizeText(member.email);
    const memberEmailPrefix = normalizeText(member.email.split("@")[0] || "");

    return Boolean(
      rawLauncher &&
        ((memberName && rawLauncher.includes(memberName)) ||
          (memberEmail && rawLauncher.includes(memberEmail)) ||
          (memberEmailPrefix && rawLauncher.includes(memberEmailPrefix)))
    );
  };
  const pixFilteredTransactions = pixTransactions.filter((transaction) => {
    if (pixCategoryFilter !== "all" && String(transaction.category || "").trim() !== pixCategoryFilter) return false;
    if (pixLauncherFilter === ALL_LAUNCHERS) return true;

    const selectedMember = members.find(
      (member) => member.id === pixLauncherFilter
    );

    if (selectedMember) return transactionMatchesMember(transaction, selectedMember);

    const raw = normalizeText(
      `${transaction.launcherName || ""} ${transaction.userName || ""} ${
        transaction.userEmail || ""
      }`
    );

    return raw.includes(normalizeText(pixLauncherFilter));
  });
  const pixFilteredTotal = pixFilteredTransactions.reduce(
    (totalCents, transaction) => totalCents + Math.round(Number(transaction.value || 0) * 100),
    0,
  ) / 100;
  const pixEditingTransaction = pixTransactions.find(
    (transaction) => transaction.id === pixEditingId
  );

  const formatTransactionDate = (value?: string) => {
    if (!value) return "-";

    const [year, month, day] = value.split("-");
    if (!year || !month || !day) return value;

    return `${day}/${month}/${year}`;
  };

  const getTransactionLauncher = (transaction: FinanceTransaction) => {
    return (
      transaction.launcherName ||
      transaction.userName ||
      transaction.userEmail ||
      "Sem informacao"
    );
  };

  const goPrev = async () => {
    if (currentIndex <= 0) return;

    const nextIndex = currentIndex - 1;
    setCurrentIndex(nextIndex);
    setMonthId(months[nextIndex].id);
    await loadData(months[nextIndex].id);
  };

  const goNext = async () => {
    if (currentIndex >= months.length - 1) return;

    const nextIndex = currentIndex + 1;
    setCurrentIndex(nextIndex);
    setMonthId(months[nextIndex].id);
    await loadData(months[nextIndex].id);
  };

  const handleTogglePaid = async (account: FinanceAccount) => {
    if (!monthId) return;

    await toggleMobileAccountPaid(monthId, account.id, !!account.isPaid);

    setAccounts((prev) =>
      prev.map((item) =>
        item.id === account.id ? { ...item, isPaid: !item.isPaid } : item
      )
    );
  };

  const openEdit = (account: FinanceAccount) => {
    if (isPixAccount(account)) {
      setPixAccount(account);
      return;
    }

    if (isCalculatedAccount(account)) return;

    setEditAccount(account);
    setEditValue(formatCurrencyInput(getAccountValue(account)));
  };

  const startPixEdit = (transaction: FinanceTransaction) => {
    setPixEditingId(transaction.id);
    setPixEditValue(formatCurrencyInput(Number(transaction.value || 0)));
  };

  const cancelPixEdit = () => {
    setPixEditingId(null);
    setPixEditValue("");
  };

  const closePixHistory = () => {
    setPixAccount(null);
    cancelPixEdit();
    setPixDeletingTransaction(null);
  };

  const saveEdit = async () => {
    if (!monthId || !editAccount) return;

    const parsed = parseCurrency(editValue);

    await updateMobileAccountValue(monthId, editAccount.id, parsed);

    setAccounts((prev) =>
      prev.map((account) =>
        account.id === editAccount.id ? { ...account, value: parsed } : account
      )
    );

    setEditAccount(null);
    setEditValue("");
    toast.success("Valor editado com sucesso.");
  };

  const savePixTransactionValue = async () => {
    if (!monthId || !pixAccount || !pixEditingTransaction) return;

    const previousValue = Number(pixEditingTransaction.value || 0);
    const nextValue = parseCurrency(pixEditValue);
    const delta = nextValue - previousValue;
    const nextAccountValue = Number(pixAccount.value || 0) + delta;

    await updateMobileTransaction(monthId, pixEditingTransaction.id, {
      value: nextValue,
    });

    await updateMobileAccountValue(monthId, pixAccount.id, nextAccountValue);

    setTransactions((prev) =>
      prev.map((item) =>
        item.id === pixEditingTransaction.id
          ? { ...item, value: nextValue }
          : item
      )
    );

    setAccounts((prev) =>
      prev.map((account) =>
        account.id === pixAccount.id
          ? { ...account, value: nextAccountValue }
          : account
      )
    );

    setPixAccount((prev) =>
      prev ? { ...prev, value: nextAccountValue } : prev
    );
    cancelPixEdit();
    toast.success("Valor do PIX editado com sucesso.");
  };

  const confirmDeletePixTransaction = async () => {
    if (!monthId || !pixAccount || !pixDeletingTransaction) return;

    const deletedValue = Number(pixDeletingTransaction.value || 0);
    const nextAccountValue = Number(pixAccount.value || 0) - deletedValue;

    await deleteMobileTransaction(monthId, pixDeletingTransaction.id);
    await updateMobileAccountValue(monthId, pixAccount.id, nextAccountValue);

    setTransactions((prev) =>
      prev.filter((item) => item.id !== pixDeletingTransaction.id)
    );

    setAccounts((prev) =>
      prev.map((account) =>
        account.id === pixAccount.id
          ? { ...account, value: nextAccountValue }
          : account
      )
    );

    setPixAccount((prev) =>
      prev ? { ...prev, value: nextAccountValue } : prev
    );
    setPixDeletingTransaction(null);
    toast.success("PIX excluido com sucesso.");
  };

  const confirmDelete = async () => {
    if (!monthId || !accountToDelete) return;

    await deleteMobileAccount(monthId, accountToDelete.id);

    setAccounts((prev) =>
      prev.filter((account) => account.id !== accountToDelete.id)
    );
    setAccountToDelete(null);
    toast.success(deletedMessage);
  };

  useModalKeyboardActions({
    enabled: showMoreOptionsModal,
    onCancel: () => setShowMoreOptionsModal(false),
  });

  useModalKeyboardActions({
    enabled: showDeleteAccountModal,
    onCancel: () => {
      if (isDeletingAccount) return;
      setShowDeleteAccountModal(false);
    },
    onConfirm: confirmDeleteAccount,
    cancelDisabled: isDeletingAccount,
    confirmDisabled: isDeletingAccount,
  });

  useModalKeyboardActions({
    enabled: showMembersModal && !showAddMemberModal && !memberToDelete,
    onCancel: () => setShowMembersModal(false),
  });

  useModalKeyboardActions({
    enabled: showAddMemberModal,
    onCancel: closeAddMember,
    cancelDisabled: isSavingMember,
  });

  useModalKeyboardActions({
    enabled: Boolean(memberToDelete),
    onCancel: () => {
      if (isDeletingMember) return;
      setMemberToDelete(null);
    },
    onConfirm: confirmDeleteMember,
    cancelDisabled: isDeletingMember,
    confirmDisabled: isDeletingMember,
  });

  useModalKeyboardActions({
    enabled: Boolean(pixAccount) && !pixEditingTransaction && !pixDeletingTransaction,
    onCancel: closePixHistory,
  });

  useModalKeyboardActions({
    enabled: Boolean(pixEditingTransaction),
    onCancel: cancelPixEdit,
  });

  useModalKeyboardActions({
    enabled: Boolean(pixDeletingTransaction),
    onCancel: () => setPixDeletingTransaction(null),
    onConfirm: confirmDeletePixTransaction,
  });

  useModalKeyboardActions({
    enabled: Boolean(editAccount),
    onCancel: () => {
      setEditAccount(null);
      setEditValue("");
    },
  });

  useModalKeyboardActions({
    enabled: Boolean(accountToDelete),
    onCancel: () => setAccountToDelete(null),
    onConfirm: confirmDelete,
  });

  const isDeletingInstallmentAccount =
    isInstallmentAccount(accountToDelete);

  if (isCheckingSession) {
    return <div className="min-h-screen bg-black" aria-busy="true" />;
  }

  return (
    <div data-theme={activeSpace} className="min-h-screen bg-gradient-to-b from-black to-zinc-900 text-white px-4 pb-24 flex flex-col gap-5">
      {isSideMenuOpen && (
        <div className="fixed inset-0 z-50 flex">
          <button
            className="absolute inset-0 bg-black/60"
            onClick={() => setIsSideMenuOpen(false)}
            type="button"
            aria-label="Fechar menu"
          />

          <aside className="relative h-full w-72 max-w-[80vw] bg-zinc-950 border-r border-zinc-800 p-5 shadow-2xl">
            <div className="flex items-center justify-between mb-6">
              <h2 className="font-semibold">Menu</h2>

              <button
                onClick={() => setIsSideMenuOpen(false)}
                type="button"
                aria-label="Fechar menu"
                className="rounded-full bg-zinc-900 p-2 text-zinc-300"
              >
                <X size={18} />
              </button>
            </div>

            <nav className="flex flex-col gap-2">
              <button type="button" onClick={() => { setIsSideMenuOpen(false); router.push(`/mobile/agenda${monthId ? `?month=${encodeURIComponent(monthId)}` : ""}`); }} className="w-full rounded-xl bg-zinc-900 px-4 py-3 text-left text-sm font-medium text-zinc-100 border border-zinc-800">
                Agenda financeira
              </button>
              {[
                { label: "Início", href: "/mobile" },
                { label: "Créditos", href: "/mobile/creditos" },
                { label: "Contas Fixas", href: "/mobile/fixas" },
                { label: "Contas Variáveis", href: "/mobile/variaveis" },
              ].map((item) => (
                <button
                  key={item.href}
                  type="button"
                  onClick={() => {
                    setIsSideMenuOpen(false);
                    router.push(item.href);
                  }}
                  className="w-full rounded-xl bg-zinc-900 px-4 py-3 text-left text-sm font-medium text-zinc-100 border border-zinc-800"
                >
                  {item.label}
                </button>
              ))}
            </nav>
          </aside>
        </div>
      )}

      <AppHeader className="">
      <div className="relative flex items-center justify-center">
        <button
          onClick={() => setIsSideMenuOpen(true)}
          type="button"
          aria-label="Abrir menu"
          className="absolute left-0 rounded-full bg-zinc-900 p-2 text-zinc-200 border border-zinc-800 shadow-lg"
        >
          <Menu size={20} />
        </button>

        <div className="flex items-center gap-4 bg-zinc-900 px-5 py-2 rounded-full">
          <button onClick={goPrev} type="button">
            ←
          </button>

          <MonthSelect months={months} currentIndex={currentIndex} onSelect={async index => { setCurrentIndex(index); setMonthId(months[index].id); await loadData(months[index].id); }} />

          <button onClick={goNext} type="button">
            →
          </button>
        </div>

        <div className="absolute right-0">
          <button
            onClick={() => setShowUserMenu((prev) => !prev)}
            className="w-10 h-10 rounded-full bg-purple-600 flex items-center justify-center shadow-lg overflow-hidden border border-purple-400/20"
            type="button"
            aria-label="Abrir menu do usuario"
          >
            {user?.photoURL ? (
              <Image
                src={user.photoURL}
                alt="Foto do usuario"
                width={40}
                height={40}
                unoptimized
                className="w-full h-full object-cover"
              />
            ) : (
              <span className="font-bold text-sm">{getInitials(user?.email)}</span>
            )}
          </button>

          {showUserMenu && (
            <div className="absolute right-0 mt-2 min-w-36 bg-zinc-900 border border-zinc-800 rounded-xl shadow-xl p-2 z-50">
              <button
                onClick={switchSpace}
                className="px-4 py-2 hover:bg-zinc-800 rounded-lg w-full text-left text-sm"
                type="button"
              >
                {activeSpace === "personal" ? "Família" : "Pessoal"}
              </button>
              <button
                onClick={openMembers}
                className="px-4 py-2 hover:bg-zinc-800 rounded-lg w-full text-left text-sm"
                type="button"
              >
                Membros
              </button>

              <button
                onClick={() => {
                  setShowUserMenu(false);
                  setShowMoreOptionsModal(true);
                }}
                className="px-4 py-2 hover:bg-zinc-800 rounded-lg w-full text-left text-sm"
                type="button"
              >
                Mais opções
              </button>

              <button
                onClick={handleLogout}
                className="px-4 py-2 hover:bg-zinc-800 rounded-lg w-full text-left text-sm"
                type="button"
              >
                Sair
              </button>
            </div>
          )}
        </div>
      </div>

      </AppHeader>

      {showMoreOptionsModal && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 px-4">
          <div className="bg-zinc-900 border border-zinc-800 rounded-2xl w-full max-w-sm p-5">
            <div className="flex items-center justify-between gap-3 mb-4">
              <h2 className="text-lg font-bold">Mais opções</h2>

              <button
                onClick={() => setShowMoreOptionsModal(false)}
                className="bg-zinc-800 hover:bg-zinc-700 px-3 py-2 rounded-lg text-sm"
                type="button"
              >
                Fechar
              </button>
            </div>

            <button
              onClick={() => {
                setShowMoreOptionsModal(false);
                setShowDeleteAccountModal(true);
              }}
              className="w-full bg-red-500/15 text-red-200 border border-red-500/30 hover:bg-red-500/25 py-3 rounded-xl font-semibold transition"
              type="button"
            >
              Excluir conta
            </button>
          </div>
        </div>
      )}

      {showDeleteAccountModal && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-[60] px-4">
          <div className="bg-zinc-900 border border-zinc-800 rounded-2xl w-full max-w-sm p-5">
            <h2 className="text-lg font-bold mb-3">
              Excluir conta permanentemente
            </h2>

            <p className="text-sm text-zinc-400">
              Esta ação excluirá permanentemente sua conta do sistema financeiro.
              Se você for administrador de um grupo, todos os dados desse grupo
              serão apagados, incluindo meses, contas, lançamentos, categorias,
              convites e membros. Esta ação não pode ser desfeita.
            </p>

            <div className="flex gap-2 mt-5">
              <button
                className="flex-1 bg-red-500/15 text-red-200 border border-red-500/30 hover:bg-red-500/25 py-3 rounded-xl font-semibold transition disabled:opacity-60 disabled:cursor-not-allowed"
                onClick={confirmDeleteAccount}
                disabled={isDeletingAccount}
                type="button"
                autoFocus
              >
                {isDeletingAccount ? "Excluindo..." : "Excluir conta"}
              </button>

              <button
                className="flex-1 bg-zinc-700 hover:bg-zinc-600 py-3 rounded-xl font-semibold transition disabled:opacity-60 disabled:cursor-not-allowed"
                onClick={() => {
                  if (isDeletingAccount) return;
                  setShowDeleteAccountModal(false);
                }}
                disabled={isDeletingAccount}
                type="button"
              >
                Cancelar
              </button>
            </div>
          </div>
        </div>
      )}

      {agenda ? (
        <div className="pb-32">
          <PaymentSchedule accounts={accounts} getAccountValue={getAccountValue} formatMoney={formatMoney} onClose={() => router.push("/mobile")} showTitle={false} showBackButton={false} />
        </div>
      ) : (<>
      <div className="bg-purple-600 px-4 py-3 rounded-2xl">
        <div className="flex justify-between items-center">
          <p className="text-sm opacity-80">{totalLabel}</p>

          <button
            onClick={() => setShowValues((prev) => !prev)}
            type="button"
            aria-label="Mostrar ou ocultar valores"
          >
            {showValues ? <EyeOff size={20} /> : <Eye size={20} />}
          </button>
        </div>

        <h1 className="text-2xl font-bold mt-1">{formatMoney(totalAmount)}</h1>
      </div>

      <div className="bg-zinc-900 p-4 rounded-2xl">
        <div className="flex items-center justify-between gap-3 mb-3">
          <p className="text-sm text-zinc-400">{title}</p>

          <button
            onClick={() => setShowCreate(true)}
            type="button"
            className="bg-purple-600 w-8 h-8 rounded-full text-xl leading-none"
          >
            +
          </button>
        </div>

        {visibleAccounts.length === 0 && (
          <p className="text-zinc-500 text-sm">{emptyLabel}</p>
        )}

        <div className="max-h-[62vh] overflow-y-auto pr-1 flex flex-col gap-2">
          {visibleAccounts.map((account) => (
            <div
              key={account.id}
              onClick={() => handleTogglePaid(account)}
              className={`relative rounded-xl border p-2.5 cursor-pointer ${
                account.isPaid
                  ? "bg-green-500/15 border-l-4 border-l-green-400 border-green-400/25"
                  : "bg-red-500/15 border-l-4 border-l-red-400 border-red-400/25"
              }`}
            >
              <div className="flex items-center justify-between gap-3 text-sm font-medium">
                <div className="flex min-w-0 items-center gap-1.5">
                <button
                  onClick={(event) => {
                    event.stopPropagation();
                    if (
                      isCalculatedAccount(account) &&
                      !isCreditCardAccount(account) &&
                      !isPixAccount(account)
                    ) {
                      return;
                    }
                    setDetailsAccount(account);
                  }}
                  type="button"
                  className="inline-flex min-w-0 items-center gap-1.5 text-left font-semibold"
                >
                  <span className="truncate">{formatAccountNameWithDueDay(account)}</span>
                </button>
                {monthId && pendingImportIds.has(account.id) && (
                  <PendingImportDot onOpen={() => {
                    const params = new URLSearchParams({ monthId });
                    if (isPixAccount(account)) {
                      params.set("reconcilePix", account.id);
                      router.push(`/dashboard?${params}`);
                    } else {
                      params.set("creditCardId", account.id);
                      params.set("reconcile", "1");
                      router.push(`/extrato?${params}`);
                    }
                  }} />
                )}
                </div>

                <div className="flex shrink-0 items-center gap-3">
                  <button
                    onClick={(event) => {
                      event.stopPropagation();
                      openEdit(account);
                    }}
                    type="button"
                    className="font-semibold text-red-400"
                  >
                    {formatMoney(getAccountValue(account))}
                  </button>

                  {!isCalculatedAccount(account) && (
                    <button
                      onClick={(event) => {
                        event.stopPropagation();
                        setAccountToDelete(account);
                      }}
                      type="button"
                      className="p-1"
                      aria-label={`Excluir ${title}`}
                    >
                      <Trash2 size={16} className="text-zinc-500" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      </>)}

      {agenda && (
        <button
          type="button"
          onClick={() => setShowValues(current => !current)}
          aria-label={showValues ? "Ocultar todos os valores" : "Mostrar todos os valores"}
          title={showValues ? "Ocultar todos os valores" : "Mostrar todos os valores"}
          className="fixed bottom-6 left-6 z-40 flex h-12 w-12 items-center justify-center rounded-full border border-zinc-700 bg-zinc-900/90 text-white shadow-lg backdrop-blur-md transition hover:bg-zinc-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-purple-400"
        >
          {showValues ? <EyeOff size={22} /> : <Eye size={22} />}
        </button>
      )}

      <button
        className="fixed bottom-6 right-6 z-40 bg-purple-600 w-16 h-16 rounded-full text-3xl shadow-lg"
        onClick={() => setShowLaunch(true)}
        type="button"
        aria-label="Novo lançamento"
      >
        +
      </button>

      {pixAccount && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 px-4">
          <div className="flex max-h-[85dvh] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900 p-4">
            <div className="mb-3 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h2 className="text-base font-semibold text-zinc-100">Histórico PIX</h2>
                <p className="mt-0.5 text-xs text-zinc-500">Lançamentos do mês</p>
              </div>
              <button
                onClick={closePixHistory}
                className="shrink-0 rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-2 text-xs font-semibold text-zinc-200 transition hover:bg-zinc-700"
                type="button"
              >
                Fechar
              </button>
            </div>

            <div className="mb-3 grid grid-cols-2 gap-2 border-b border-zinc-800 pb-3">
              <div className="min-w-0">
                <span className="mb-1 block text-[11px] font-medium text-zinc-400">Quem lançou</span>
                <SearchSelect aria-label="Quem lançou" searchPlaceholder="Buscar quem lançou"
                  value={pixLauncherFilter}
                  onChange={(event) => setPixLauncherFilter(event.target.value as LauncherFilter)}
                  className="w-full rounded-lg border border-zinc-700 bg-zinc-800 px-2 py-2 text-xs text-zinc-200 outline-none hover:bg-zinc-700"
                >
                  <option value={ALL_LAUNCHERS}>Todos</option>
                  {members.map((member) => <option key={member.id} value={member.id}>{getMemberLabel(member)}</option>)}
                </SearchSelect>
              </div>
              <div className="min-w-0">
                <span className="mb-1 block text-[11px] font-medium text-zinc-400">Categoria</span>
                <SearchSelect aria-label="Categoria" searchPlaceholder="Buscar categoria"
                  value={pixCategoryFilter}
                  onChange={(event) => setPixCategoryFilter(event.target.value)}
                  className="w-full rounded-lg border border-zinc-700 bg-zinc-800 px-2 py-2 text-xs text-zinc-200 outline-none hover:bg-zinc-700"
                >
                  <option value="all">Todas</option>
                  {pixCategories.map((category) => <option key={category} value={category}>{category}</option>)}
                </SearchSelect>
              </div>
            </div>

            <div className="mb-2 flex items-center justify-between gap-3">
              <span className="text-xs font-medium text-zinc-400">{pixFilteredTransactions.length} {pixFilteredTransactions.length === 1 ? "lançamento" : "lançamentos"}</span>
              <div className="flex items-center gap-2 rounded-lg border border-purple-400/20 bg-purple-500/10 px-2.5 py-1.5">
                <span className="text-[10px] font-medium uppercase tracking-wide text-purple-200/70">Total</span>
                <span className="text-xs font-semibold tabular-nums text-purple-100">{formatMoney(pixFilteredTotal)}</span>
              </div>
            </div>

            {pixFilteredTransactions.length === 0 ? (
              <div className="grid min-h-32 place-items-center rounded-xl border border-dashed border-zinc-800 bg-zinc-800/40 p-4 text-center text-sm text-zinc-400">
                {pixTransactions.length > 0 ? "Nenhum lançamento corresponde aos filtros." : "Nenhum lançamento PIX encontrado neste mês."}
              </div>
            ) : (
              <div className="category-scroll min-h-0 flex-1 space-y-2 overflow-y-auto overscroll-contain pr-1">
                {pixFilteredTransactions.map((transaction) => (
                  <div key={transaction.id} className="rounded-xl border border-zinc-800 bg-zinc-800/50 p-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                          <span className="text-xs font-semibold text-zinc-300">{formatTransactionDate(transaction.date)}</span>
                          {transaction.category && <span className="max-w-full truncate rounded-full border border-purple-400/15 bg-purple-500/10 px-2 py-0.5 text-[10px] font-medium text-purple-200">{transaction.category}</span>}
                        </div>
                        <p className="mt-1 break-words text-sm font-medium text-zinc-100">{transaction.note || "Sem descrição"}</p>
                        <p className="mt-1 truncate text-xs text-zinc-500">{getTransactionLauncher(transaction)}</p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <button onClick={() => startPixEdit(transaction)} className="rounded-lg px-1.5 py-2 text-right text-sm font-semibold tabular-nums text-zinc-100 transition hover:text-purple-200" type="button" aria-label={`Editar valor ${formatMoney(Number(transaction.value || 0))}`}>
                          {formatMoney(Number(transaction.value || 0))}
                        </button>
                        <button onClick={() => setPixDeletingTransaction(transaction)} className="grid h-8 w-8 place-items-center rounded-lg text-zinc-500 transition hover:bg-red-500/10 hover:text-red-300" type="button" aria-label="Excluir PIX">
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {pixEditingTransaction && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-[60] px-4">
          <form
            className="bg-zinc-900 p-5 rounded-2xl w-full max-w-sm border border-zinc-800"
            onSubmit={(event) => {
              event.preventDefault();
              savePixTransactionValue();
            }}
          >
            <h2 className="text-lg font-bold mb-3">Editar PIX</h2>

            <p className="text-sm text-zinc-400 mb-3">
              {formatTransactionDate(pixEditingTransaction.date)} -{" "}
              {getTransactionLauncher(pixEditingTransaction)}
            </p>

            <label className="block">
              <span className={fieldLabelClass}>Novo valor</span>
              <input
                type="tel"
                inputMode="decimal"
                value={pixEditValue}
                onChange={(event) =>
                  setPixEditValue(formatCurrencyTyping(event.target.value))
                }
                className="w-full bg-zinc-800 rounded-xl p-3 outline-none"
                placeholder="Novo valor"
                autoFocus
              />
            </label>

            <div className="flex gap-2 mt-4">
              <button
                className="flex-1 bg-purple-600 hover:bg-purple-700 py-3 rounded-xl font-semibold transition"
                type="submit"
              >
                Salvar
              </button>

              <button
                className="flex-1 bg-zinc-700 hover:bg-zinc-600 py-3 rounded-xl font-semibold transition"
                onClick={cancelPixEdit}
                type="button"
              >
                Cancelar
              </button>
            </div>
          </form>
        </div>
      )}

      {pixDeletingTransaction && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-[60] px-4">
          <div className="bg-zinc-900 p-5 rounded-2xl w-full max-w-sm border border-zinc-800">
            <h2 className="text-lg font-bold mb-2">Excluir PIX?</h2>

            <p className="text-sm text-zinc-400">
              Deseja realmente excluir este PIX?
            </p>

            <div className="flex gap-2 mt-5">
              <button
                className="flex-1 bg-red-500/15 text-red-200 border border-red-500/30 hover:bg-red-500/25 py-3 rounded-xl font-semibold transition"
                onClick={confirmDeletePixTransaction}
                type="button"
                autoFocus
              >
                Excluir
              </button>

              <button
                className="flex-1 bg-zinc-700 hover:bg-zinc-600 py-3 rounded-xl font-semibold transition"
                onClick={() => setPixDeletingTransaction(null)}
                type="button"
              >
                Cancelar
              </button>
            </div>
          </div>
        </div>
      )}

      {editAccount && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 px-4">
          <form
            className="bg-zinc-900 p-5 rounded-2xl w-full max-w-sm"
            onSubmit={(event) => {
              event.preventDefault();
              saveEdit();
            }}
          >
            <h2 className="text-lg font-bold mb-4">Editar valor</h2>

            <label className="block">
              <span className={fieldLabelClass}>Novo valor</span>
              <input
                type="tel"
                inputMode="decimal"
                value={editValue}
                onChange={(event) =>
                  setEditValue(formatCurrencyTyping(event.target.value))
                }
                className="w-full bg-zinc-800 rounded-xl p-3 outline-none"
                placeholder="Novo valor"
              />
            </label>

            <div className="flex gap-2 mt-4">
              <button
                className="flex-1 bg-purple-600 hover:bg-purple-700 py-3 rounded-xl font-semibold transition"
                type="submit"
              >
                Salvar
              </button>

              <button
                className="flex-1 bg-zinc-700 hover:bg-zinc-600 py-3 rounded-xl font-semibold transition"
                onClick={() => {
                  setEditAccount(null);
                  setEditValue("");
                }}
                type="button"
              >
                Cancelar
              </button>
            </div>
          </form>
        </div>
      )}

      {accountToDelete && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 px-4">
          <div className="bg-zinc-900 p-5 rounded-2xl w-full max-w-sm">
            <h2 className="text-lg font-bold mb-2">
              {isDeletingInstallmentAccount
                ? "Excluir conta parcelada?"
                : deleteTitle}
            </h2>

            <p className="text-sm text-zinc-400">
              {isDeletingInstallmentAccount
                ? "Esta conta e as próximas parcelas dela serão removidas dos meses futuros. Parcelas de meses anteriores serão mantidas no histórico."
                : `Deseja realmente excluir ${accountToDelete.name}?`}
            </p>

            <div className="flex gap-2 mt-5">
              <button
                className="flex-1 bg-red-500/15 text-red-200 border border-red-500/30 hover:bg-red-500/25 py-3 rounded-xl font-semibold transition"
                onClick={confirmDelete}
                type="button"
                autoFocus
              >
                Excluir
              </button>

              <button
                className="flex-1 bg-zinc-700 hover:bg-zinc-600 py-3 rounded-xl font-semibold transition"
                onClick={() => setAccountToDelete(null)}
                type="button"
              >
                Cancelar
              </button>
            </div>
          </div>
        </div>
      )}

      {showMembersModal && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 px-4">
          <div className="bg-zinc-900 border border-zinc-800 rounded-2xl w-full max-w-sm p-5">
            <div className="flex items-center justify-between gap-3 mb-4">
              <h2 className="text-lg font-bold">Membros</h2>

              <div className="flex items-center gap-2">
                <button
                  onClick={openAddMember}
                  className="bg-purple-600 hover:bg-purple-700 p-2 rounded-lg"
                  type="button"
                  title="Cadastrar membro"
                  aria-label="Cadastrar membro"
                >
                  <Plus size={18} />
                </button>

                <button
                  onClick={() => setShowMembersModal(false)}
                  className="bg-zinc-800 hover:bg-zinc-700 px-3 py-2 rounded-lg text-sm"
                  type="button"
                >
                  Fechar
                </button>
              </div>
            </div>

            {isLoadingMembers ? (
              <div className="text-sm text-zinc-400">Carregando...</div>
            ) : members.length === 0 ? (
              <div className="text-sm text-zinc-400">
                Nenhum membro encontrado.
              </div>
            ) : (
              <div className="max-h-[58vh] overflow-y-auto pr-1 space-y-2">
                {members.map((member) => (
                  <div
                    key={member.id}
                    className="bg-zinc-800/70 border border-zinc-700 rounded-xl px-4 py-3"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0 font-semibold truncate">
                        {member.name || member.email.split("@")[0]}
                      </div>

                      <div className="flex shrink-0 items-center gap-2">
                        {member.role === "admin" && (
                          <span className="rounded-full bg-purple-500/15 px-2 py-0.5 text-[11px] font-semibold text-purple-100 border border-purple-400/20">
                            Admin
                          </span>
                        )}

                        {member.status === "pending" && (
                          <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[11px] font-semibold text-amber-200 border border-amber-400/20">
                            Pendente
                          </span>
                        )}

                        {canDeleteMembers && member.role !== "admin" && (
                          <button
                            type="button"
                            onClick={() => setMemberToDelete(member)}
                            className="p-1 text-zinc-500 hover:text-red-300 transition"
                            title="Remover membro"
                            aria-label={`Remover membro ${
                              member.name || member.email
                            }`}
                          >
                            <Trash2 size={16} />
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="text-xs text-zinc-400 break-words mt-1">
                      {member.email}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {memberToDelete && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-[60] px-4">
          <div className="bg-zinc-900 border border-zinc-800 rounded-2xl w-full max-w-sm p-5">
            <h2 className="text-lg font-bold mb-2">Remover membro</h2>

            <p className="text-sm text-zinc-400">
              Deseja remover{" "}
              {memberToDelete.name || memberToDelete.email.split("@")[0]} do
              grupo?
            </p>

            <div className="flex gap-2 mt-5">
              <button
                className="flex-1 bg-red-500/15 text-red-200 border border-red-500/30 hover:bg-red-500/25 py-3 rounded-xl font-semibold transition disabled:opacity-60 disabled:cursor-not-allowed"
                onClick={confirmDeleteMember}
                disabled={isDeletingMember}
                type="button"
                autoFocus
              >
                {isDeletingMember ? "Removendo..." : "Remover"}
              </button>

              <button
                className="flex-1 bg-zinc-700 hover:bg-zinc-600 py-3 rounded-xl font-semibold transition disabled:opacity-60 disabled:cursor-not-allowed"
                onClick={() => {
                  if (isDeletingMember) return;
                  setMemberToDelete(null);
                }}
                disabled={isDeletingMember}
                type="button"
              >
                Cancelar
              </button>
            </div>
          </div>
        </div>
      )}

      {showAddMemberModal && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-[60] px-4">
          <form
            className="bg-zinc-900 border border-zinc-800 rounded-2xl w-full max-w-sm p-5"
            onSubmit={(event) => {
              event.preventDefault();
              saveMember();
            }}
          >
            <h2 className="text-lg font-bold mb-4">Cadastrar membro</h2>

            <label className="block mb-3">
              <span className={fieldLabelClass}>Nome</span>
              <input
                value={memberName}
                onChange={(event) => setMemberName(event.target.value)}
                placeholder="Nome"
                disabled={isSavingMember}
                className="w-full bg-zinc-800 border border-zinc-700 rounded-xl p-3 outline-none"
                autoFocus
              />
            </label>

            <label className="block mb-4">
              <span className={fieldLabelClass}>E-mail</span>
              <input
                type="email"
                value={memberEmail}
                onChange={(event) => setMemberEmail(event.target.value)}
                placeholder="email@exemplo.com"
                disabled={isSavingMember}
                className="w-full bg-zinc-800 border border-zinc-700 rounded-xl p-3 outline-none"
              />
            </label>

            <div className="flex justify-between gap-2">
              <button
                className="bg-purple-600 hover:bg-purple-700 px-4 py-2 rounded-xl font-semibold transition disabled:opacity-60 disabled:cursor-not-allowed"
                disabled={isSavingMember}
                type="submit"
              >
                {isSavingMember ? "Salvando..." : "Salvar"}
              </button>

              <button
                onClick={closeAddMember}
                className="bg-zinc-700 hover:bg-zinc-600 px-4 py-2 rounded-xl font-semibold transition disabled:opacity-60 disabled:cursor-not-allowed"
                disabled={isSavingMember}
                type="button"
              >
                Cancelar
              </button>
            </div>
          </form>
        </div>
      )}

      <CreateAccountModal
        open={showCreate}
        onClose={() => setShowCreate(false)}
        monthId={monthId}
        type={accountType}
        accounts={accounts}
        setAccounts={setAccounts}
      />

      <LaunchModal
        open={showLaunch}
        onClose={() => setShowLaunch(false)}
        monthId={monthId}
        accounts={accounts}
        setAccounts={setAccounts}
        setTransactions={setTransactions}
        onMonthsChanged={async (targetMonthId) => {
          if (!groupId) return;

          const refreshed = await getMobileAccountMonths(groupId);
          setMonths(refreshed);

          const targetIndex = refreshed.findIndex(
            (month) => month.id === targetMonthId
          );

          if (targetIndex >= 0) {
            setCurrentIndex(targetIndex);
            setMonthId(targetMonthId);
            await loadData(targetMonthId);
          }
        }}
      />

      <EditAccountModal
        open={Boolean(detailsAccount)}
        onClose={() => setDetailsAccount(null)}
        monthId={monthId}
        account={detailsAccount}
        accounts={accounts}
        setAccounts={setAccounts}
      />
    </div>
  );
}
