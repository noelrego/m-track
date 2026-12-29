import { CountUp } from "../../shared/components/CountUp";
import { SymbolIcon } from "../../shared/components/Visuals";
import { useQuickAdd } from "../layout/AppShell";
import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import {
  animate as animateMotionValue,
  AnimatePresence,
  motion,
  useReducedMotion,
} from "framer-motion";
import {
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  Landmark,
  Loader2,
  Pencil,
  Plus,
  RefreshCcw,
  Trash2,
} from "lucide-react";
import { ExpenseCategoryKey } from "../../common";
import { apiFetch, getApiErrorMessage, readApiBody } from "../../shared/api/api-client";
import { Modal } from "../../shared/components/Modal";
import { formatInr } from "../../shared/utils/money";
import type { ExpenseItem } from "../expenses/expenses.types";
import { AddExpenseModal } from "../home/AddExpenseModal";
import { EmiDeleteModal } from "./EmiDeleteModal";
import { EmiInstallmentModal } from "./EmiInstallmentModal";
import type {
  EmiEditScope,
  EmiInstallment,
  EmiPlanDetail,
  EmiPlanSummary,
  ListEmiPlansResponse,
} from "./emi.types";

interface DeleteTarget {
  installment: EmiInstallment;
  plan: EmiPlanDetail;
}

interface PlanMetadataTarget {
  id: string;
  lender: string;
  name: string;
}

async function fetchApi<T>(path: string, signal?: AbortSignal): Promise<T> {
  const response = await apiFetch(path, { signal });
  const data = await readApiBody(response);

  if (!response.ok) {
    throw new Error(getApiErrorMessage(data, "Unable to load EMIs."));
  }

  return data as T;
}

function useEmiAnimationProgress(animationKey: string) {
  const shouldReduceMotion = useReducedMotion();
  const [progress, setProgress] = useState(shouldReduceMotion ? 1 : 0);

  useEffect(() => {
    if (shouldReduceMotion) {
      setProgress(1);
      return;
    }

    setProgress(0);
    const animation = animateMotionValue(0, 1, {
      duration: 1,
      ease: "easeOut",
      onUpdate: setProgress,
    });

    return () => animation.stop();
  }, [animationKey, shouldReduceMotion]);

  return progress;
}

function animateNumber(value: number, progress: number) {
  return Math.round(value * progress);
}

function EmisPage() {
  const { revision } = useQuickAdd();
  const [data, setData] = useState<ListEmiPlansResponse | null>(null);
  const [expandedPlan, setExpandedPlan] = useState<EmiPlanDetail | null>(null);
  const [loadingPlanId, setLoadingPlanId] = useState("");
  const [legacyExpenses, setLegacyExpenses] = useState<ExpenseItem[] | null>(null);
  const [isLoadingLegacy, setIsLoadingLegacy] = useState(false);
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [editingInstallment, setEditingInstallment] = useState<EmiInstallment | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null);
  const [deleteScope, setDeleteScope] = useState<EmiEditScope>("single");
  const [metadataTarget, setMetadataTarget] = useState<PlanMetadataTarget | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isSavingMetadata, setIsSavingMetadata] = useState(false);
  const [error, setError] = useState("");
  const [modalError, setModalError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    void loadPlans(controller.signal);

    return () => controller.abort();
  }, [revision]);

  async function loadPlans(signal?: AbortSignal) {
    setIsLoading(true);
    setError("");

    try {
      const nextData = await fetchApi<ListEmiPlansResponse>("/emis", signal);

      if (!signal?.aborted) {
        setData(nextData);
      }
    } catch (requestError) {
      if (!signal?.aborted) {
        setError(requestError instanceof Error ? requestError.message : "Unable to load EMIs.");
      }
    } finally {
      if (!signal?.aborted) {
        setIsLoading(false);
      }
    }
  }

  async function togglePlan(planId: string) {
    if (expandedPlan?.id === planId) {
      setExpandedPlan(null);
      return;
    }

    setLoadingPlanId(planId);
    setError("");

    try {
      setExpandedPlan(await fetchApi<EmiPlanDetail>(`/emis/${planId}`));
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Unable to load EMI.");
    } finally {
      setLoadingPlanId("");
    }
  }

  async function loadLegacyExpenses() {
    setIsLoadingLegacy(true);
    setError("");

    try {
      setLegacyExpenses(await fetchApi<ExpenseItem[]>("/emis/legacy"));
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Unable to load previous EMI records.",
      );
    } finally {
      setIsLoadingLegacy(false);
    }
  }

  function handleDetailChanged(detail: EmiPlanDetail) {
    setExpandedPlan(detail);
    void loadPlans();
  }

  async function handleDelete() {
    if (!deleteTarget) {
      return;
    }

    setIsDeleting(true);
    setModalError("");

    try {
      const query = new URLSearchParams({ scope: deleteScope });
      const response = await apiFetch(
        `/emis/${deleteTarget.plan.id}/installments/${deleteTarget.installment.id}?${query.toString()}`,
        { method: "DELETE" },
      );
      const responseData = await readApiBody(response);

      if (!response.ok) {
        setModalError(getApiErrorMessage(responseData, "Unable to delete EMI."));
        return;
      }

      const detail = await fetchApi<EmiPlanDetail>(`/emis/${deleteTarget.plan.id}`);
      setDeleteTarget(null);
      setExpandedPlan(detail);
      void loadPlans();
    } catch {
      setModalError("Unable to reach the API. Please try again.");
    } finally {
      setIsDeleting(false);
    }
  }

  async function handleMetadataSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!metadataTarget || !metadataTarget.name.trim()) {
      setModalError("Enter an EMI name.");
      return;
    }

    setIsSavingMetadata(true);
    setModalError("");

    try {
      const response = await apiFetch(`/emis/${metadataTarget.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          name: metadataTarget.name.trim(),
          lender: metadataTarget.lender.trim(),
        }),
      });
      const responseData = await readApiBody(response);

      if (!response.ok) {
        setModalError(getApiErrorMessage(responseData, "Unable to update EMI."));
        return;
      }

      const detail = responseData as EmiPlanDetail;
      setMetadataTarget(null);
      setExpandedPlan((current) => (current?.id === detail.id ? detail : current));
      void loadPlans();
    } catch {
      setModalError("Unable to reach the API. Please try again.");
    } finally {
      setIsSavingMetadata(false);
    }
  }

  const plans = data?.plans ?? [];

  const active = plans.filter((p) => p.status === "active");
  const monthlyPaise = active.reduce((sum, p) => sum + p.currentMonthlyPaise, 0);
  return (
    <section className="plans">
      <header className="page-head">
        <h1>EMIs</h1>
        <div className="actions">
          <button
            className="round"
            aria-label="Refresh EMIs"
            onClick={() => loadPlans()}
            disabled={isLoading}
          >
            <RefreshCcw size={16} />
          </button>
          <button className="soft-btn" onClick={() => setIsAddOpen(true)}>
            <Plus size={17} />
            Add EMI
          </button>
        </div>
      </header>
      <div className="hero violet">
        <b>Monthly commitment</b>
        <strong className={"figure " + (formatInr(monthlyPaise).length > 9 ? "long" : "")}>
          {data ? <CountUp value={monthlyPaise} /> : "—"}
        </strong>
        <span className="installment-dial" aria-hidden="true">
          <Landmark size={38} />
        </span>
        <small>
          {active.length} active {active.length === 1 ? "plan" : "plans"}
        </small>
      </div>
      {plans.length > 0 && (
        <h2 className="mt-6 mb-3">
          {active.length === plans.length ? "Active plans" : "EMI plans"}
        </h2>
      )}
      {error ? (
        <div className="rounded-md border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      ) : null}

      {isLoading && !plans.length ? (
        <div className="grid min-h-56 place-items-center rounded-3xl bg-white/50 text-sm text-zinc-500">
          <span className="inline-flex items-center gap-2">
            <Loader2 className="animate-spin" size={17} />
            Loading EMIs...
          </span>
        </div>
      ) : plans.length ? (
        <div className="space-y-3">
          {plans.map((plan) => (
            <EmiPlanRow
              detail={expandedPlan?.id === plan.id ? expandedPlan : null}
              isLoading={loadingPlanId === plan.id}
              key={plan.id}
              onDelete={(installment) => {
                if (!expandedPlan) {
                  return;
                }
                setDeleteScope("single");
                setModalError("");
                setDeleteTarget({ installment, plan: expandedPlan });
              }}
              onEdit={(installment) => setEditingInstallment(installment)}
              onEditMetadata={() => {
                setModalError("");
                setMetadataTarget({
                  id: plan.id,
                  lender: plan.lender ?? "",
                  name: plan.name,
                });
              }}
              onToggle={() => togglePlan(plan.id)}
              plan={plan}
            />
          ))}
        </div>
      ) : (
        <div className="rounded-3xl bg-white/50 px-5 py-14 text-center shadow-xl shadow-[#9dbdbb]/10">
          <div className="mx-auto grid size-12 place-items-center rounded-md bg-[#edf9f7] text-[#287d75]">
            <Landmark size={20} />
          </div>
          <p className="mt-3 text-sm font-bold text-zinc-800">No EMI plans yet</p>
          <button
            className="mt-4 inline-flex items-center gap-1.5 rounded-md bg-[#00776f] px-3 py-2 text-xs font-bold text-white"
            onClick={() => setIsAddOpen(true)}
            type="button"
          >
            <Plus size={14} />
            Add EMI
          </button>
        </div>
      )}

      {(data?.legacyExpenseCount ?? 0) > 0 ? (
        <section className="border-t border-[#d9e8e6] pt-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="text-lg font-bold text-zinc-950">Previous EMI entries</h3>
              <p className="mt-1 text-xs text-zinc-500">
                {data?.legacyExpenseCount} ungrouped record
                {data?.legacyExpenseCount === 1 ? "" : "s"}
              </p>
            </div>
            {legacyExpenses === null ? (
              <button
                className="inline-flex w-fit items-center gap-2 rounded-md border border-zinc-200 bg-white px-3 py-2 text-xs font-bold text-zinc-700"
                disabled={isLoadingLegacy}
                onClick={loadLegacyExpenses}
                type="button"
              >
                {isLoadingLegacy ? <Loader2 className="animate-spin" size={14} /> : null}
                View records
              </button>
            ) : null}
          </div>

          {legacyExpenses !== null ? <LegacyExpenses expenses={legacyExpenses} /> : null}
        </section>
      ) : null}

      <AddExpenseModal
        initialCategoryKey={ExpenseCategoryKey.Emis}
        isOpen={isAddOpen}
        onClose={() => setIsAddOpen(false)}
        onCreated={() => {
          setIsAddOpen(false);
          void loadPlans();
        }}
      />

      <EmiInstallmentModal
        installment={editingInstallment}
        isOpen={Boolean(editingInstallment)}
        onClose={() => setEditingInstallment(null)}
        onSaved={handleDetailChanged}
        plan={expandedPlan}
      />

      <PlanMetadataModal
        error={modalError}
        isSaving={isSavingMetadata}
        onChange={setMetadataTarget}
        onClose={() => setMetadataTarget(null)}
        onSubmit={handleMetadataSubmit}
        target={metadataTarget}
      />

      <EmiDeleteModal
        error={modalError}
        installment={deleteTarget?.installment ?? null}
        isDeleting={isDeleting}
        onClose={() => !isDeleting && setDeleteTarget(null)}
        onConfirm={handleDelete}
        onScopeChange={setDeleteScope}
        scope={deleteScope}
      />
    </section>
  );
}

interface EmiPlanRowProps {
  detail: EmiPlanDetail | null;
  isLoading: boolean;
  onDelete: (installment: EmiInstallment) => void;
  onEdit: (installment: EmiInstallment) => void;
  onEditMetadata: () => void;
  onToggle: () => void;
  plan: EmiPlanSummary;
}

function EmiPlanRow({
  detail,
  isLoading,
  onDelete,
  onEdit,
  onEditMetadata,
  onToggle,
  plan,
}: EmiPlanRowProps) {
  const progress = plan.installmentCount
    ? Math.round((plan.paidInstallments / plan.installmentCount) * 100)
    : 0;
  const animationKey = [
    plan.id,
    plan.installmentCount,
    plan.paidInstallments,
    plan.remainingInstallments,
    plan.remainingPaise,
  ].join(":");
  const animationProgress = useEmiAnimationProgress(animationKey);
  const animatedProgress = Math.round(progress * animationProgress);
  const animatedRemainingPaise = animateNumber(plan.remainingPaise, animationProgress);
  const animatedRemainingInstallments = animateNumber(
    plan.remainingInstallments,
    animationProgress,
  );

  return (
    <article className="plan">
      <button
        className="w-full text-left"
        disabled={isLoading}
        aria-expanded={!!detail}
        onClick={onToggle}
      >
        <div className="line-row">
          <SymbolIcon kind="emis" text={plan.name} />
          <div className="line-copy">
            <b>{plan.name}</b>
            <small>
              {plan.lender || "No lender"}
              {plan.status !== "active" ? " · " + plan.status : ""}
            </small>
          </div>
          <span className="value">{formatInr(plan.currentMonthlyPaise)}/mo</span>
          {isLoading ? (
            <Loader2 size={16} className="animate-spin" />
          ) : (
            <ChevronDown size={18} className={detail ? "" : "-rotate-90"} />
          )}
        </div>
        <span className="plan-track">
          <span style={{ width: animatedProgress + "%" }} />
        </span>
        <span className="section-head">
          <small>
            {plan.paidInstallments} of {plan.installmentCount} paid
          </small>
          <small>
            {plan.nextPaymentDate ? "Next " + formatDate(plan.nextPaymentDate) : "No payments due"}
          </small>
        </span>
      </button>
      {detail && (
        <div>
          <div className="section-head">
            <StatusBadge status={plan.status} />
            <small>
              {formatDate(plan.startDate)} to {formatDate(plan.endDate)}
            </small>
            <button className="pill" onClick={onEditMetadata}>
              <Pencil size={16} />
              Edit EMI name
            </button>
          </div>
          <div className="grid grid-cols-2 gap-3 my-4">
            <Summary label={"Paid · " + progress + "%"} value={formatInr(plan.paidPaise)} />
            <Summary
              label={"Remaining · " + animatedRemainingInstallments + " mo"}
              value={formatInr(animatedRemainingPaise)}
            />
          </div>
        </div>
      )}
      <AnimatePresence initial={false}>
        {detail ? (
          <motion.div
            animate={{ height: "auto", opacity: 1 }}
            className="overflow-hidden border-t border-[#d9e8e6]"
            exit={{ height: 0, opacity: 0 }}
            initial={{ height: 0, opacity: 0 }}
          >
            <InstallmentTable
              installments={detail.installments}
              onDelete={onDelete}
              onEdit={onEdit}
            />
          </motion.div>
        ) : null}
      </AnimatePresence>
    </article>
  );
}

function InstallmentTable({
  installments,
  onDelete,
  onEdit,
}: {
  installments: EmiInstallment[];
  onDelete: (installment: EmiInstallment) => void;
  onEdit: (installment: EmiInstallment) => void;
}) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[780px] text-left text-sm">
        <thead className="bg-[#f1f9f7] text-[10px] uppercase text-zinc-400">
          <tr>
            <th className="px-5 py-3 font-bold">Month</th>
            <th className="px-5 py-3 font-bold">Amount</th>
            <th className="px-5 py-3 font-bold">Status</th>
            <th className="px-5 py-3 font-bold">Tags</th>
            <th className="px-5 py-3 font-bold">Note</th>
            <th className="px-5 py-3 text-right font-bold">Action</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[#f1e8df]">
          {installments.length ? (
            installments.map((installment) => (
              <tr className="hover:bg-[#fffaf6]" key={installment.id}>
                <td className="px-5 py-3">
                  <p className="font-bold text-zinc-800">{formatMonth(installment.date)}</p>
                  <p className="mt-0.5 text-[11px] text-zinc-400">
                    {installment.installmentNumber} / {installment.installmentCount}
                  </p>
                </td>
                <td className="px-5 py-3 font-bold text-zinc-950">
                  {formatInr(installment.amountPaise)}
                </td>
                <td className="px-5 py-3">
                  <span
                    className={[
                      "inline-flex items-center gap-1 rounded-full px-2 py-1 text-[10px] font-bold leading-none",
                      installment.isPaid
                        ? "bg-emerald-50 text-emerald-700"
                        : "bg-amber-50 text-amber-700",
                    ].join(" ")}
                  >
                    {installment.isPaid ? <CheckCircle2 size={11} /> : <CalendarClock size={11} />}
                    {installment.isPaid ? "Paid" : "Upcoming"}
                  </span>
                </td>
                <td className="max-w-[160px] px-5 py-3">
                  <div className="flex flex-wrap gap-1">
                    {installment.tags.slice(0, 2).map((tag) => (
                      <span
                        className="inline-flex items-center rounded-full bg-zinc-100 px-2 py-1 text-[9px] font-bold leading-none text-zinc-600"
                        key={tag.id}
                      >
                        {tag.name}
                      </span>
                    ))}
                    {installment.tags.length > 2 ? (
                      <span className="text-[10px] font-bold text-zinc-400">
                        +{installment.tags.length - 2}
                      </span>
                    ) : null}
                    {!installment.tags.length ? <span className="text-zinc-300">-</span> : null}
                  </div>
                </td>
                <td className="max-w-[180px] px-5 py-3">
                  <p className="truncate text-xs text-zinc-500" title={installment.note ?? ""}>
                    {installment.note || "-"}
                  </p>
                </td>
                <td className="px-5 py-3">
                  <div className="flex justify-end gap-1.5">
                    <button
                      aria-label="Edit installment"
                      className="grid size-8 place-items-center rounded-md border border-zinc-200 text-zinc-500 transition hover:border-[#66bfb6] hover:text-[#287d75]"
                      onClick={() => onEdit(installment)}
                      title="Edit installment"
                      type="button"
                    >
                      <Pencil size={13} />
                    </button>
                    <button
                      aria-label="Delete installment"
                      className="grid size-8 place-items-center rounded-md border border-rose-100 bg-rose-50 text-rose-500 transition hover:bg-rose-100"
                      onClick={() => onDelete(installment)}
                      title="Delete installment"
                      type="button"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </td>
              </tr>
            ))
          ) : (
            <tr>
              <td className="px-5 py-8 text-center text-sm text-zinc-500" colSpan={6}>
                No installments remain.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

function LegacyExpenses({ expenses }: { expenses: ExpenseItem[] }) {
  return (
    <div className="mt-4 overflow-x-auto rounded-3xl bg-white/50">
      <table className="w-full min-w-[620px] text-left text-sm">
        <thead className="bg-[#f1f9f7] text-[10px] uppercase text-zinc-400">
          <tr>
            <th className="px-4 py-3 font-bold">Date</th>
            <th className="px-4 py-3 font-bold">Amount</th>
            <th className="px-4 py-3 font-bold">Tags</th>
            <th className="px-4 py-3 font-bold">Note</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[#f1e8df]">
          {expenses.map((expense) => (
            <tr key={expense.id}>
              <td className="px-4 py-3 font-semibold text-zinc-700">{formatDate(expense.date)}</td>
              <td className="px-4 py-3 font-bold text-zinc-950">
                {formatInr(expense.amountPaise)}
              </td>
              <td className="px-4 py-3 text-xs text-zinc-500">
                {expense.tags.map((tag) => tag.name).join(", ") || "-"}
              </td>
              <td className="max-w-[260px] px-4 py-3 text-xs text-zinc-500">
                <p className="truncate">{expense.note || "-"}</p>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function PlanMetadataModal({
  error,
  isSaving,
  onChange,
  onClose,
  onSubmit,
  target,
}: {
  error: string;
  isSaving: boolean;
  onChange: (target: PlanMetadataTarget | null) => void;
  onClose: () => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  target: PlanMetadataTarget | null;
}) {
  return (
    <Modal
      isOpen={Boolean(target)}
      onClose={isSaving ? () => undefined : onClose}
      title="Edit EMI details"
    >
      <form className="space-y-4" onSubmit={onSubmit}>
        <label className="block">
          <span className="text-xs font-semibold text-zinc-800">EMI name</span>
          <input
            className="mt-1.5 w-full rounded-md border border-zinc-200 bg-white px-3 py-2 text-sm outline-none focus:border-[#66bfb6] focus:ring-4 focus:ring-[#66bfb6]/10"
            maxLength={120}
            onChange={(event) => target && onChange({ ...target, name: event.target.value })}
            required
            value={target?.name ?? ""}
          />
        </label>
        <label className="block">
          <span className="text-xs font-semibold text-zinc-800">Lender</span>
          <input
            className="mt-1.5 w-full rounded-md border border-zinc-200 bg-white px-3 py-2 text-sm outline-none focus:border-[#66bfb6] focus:ring-4 focus:ring-[#66bfb6]/10"
            maxLength={120}
            onChange={(event) => target && onChange({ ...target, lender: event.target.value })}
            value={target?.lender ?? ""}
          />
        </label>
        {error ? (
          <div className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
            {error}
          </div>
        ) : null}
        <div className="flex justify-end gap-2">
          <button
            className="rounded-md border border-zinc-200 bg-white px-3 py-2 text-xs font-semibold text-zinc-700"
            disabled={isSaving}
            onClick={onClose}
            type="button"
          >
            Cancel
          </button>
          <button className="primary-btn" disabled={isSaving} type="submit">
            {isSaving ? <Loader2 className="animate-spin" size={14} /> : <Pencil size={14} />}
            Save
          </button>
        </div>
      </form>
    </Modal>
  );
}

function Summary({
  label,
  value,
  valueClass = "text-zinc-900",
}: {
  label: string;
  value: string;
  valueClass?: string;
}) {
  return (
    <div className="min-w-0">
      <p className="text-[10px] font-bold uppercase text-zinc-400">{label}</p>
      <p className={`mt-1 truncate text-xs font-bold ${valueClass}`} title={value}>
        {value}
      </p>
    </div>
  );
}

function StatusBadge({ status }: { status: EmiPlanSummary["status"] }) {
  const style =
    status === "active"
      ? "bg-blue-50 text-blue-700"
      : status === "completed"
        ? "bg-emerald-50 text-emerald-700"
        : "bg-zinc-100 text-zinc-600";

  return (
    <span className={`rounded-full px-2 py-1 text-[9px] font-bold uppercase leading-none ${style}`}>
      {status}
    </span>
  );
}

function formatDate(dateValue: string) {
  return new Intl.DateTimeFormat(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(`${dateValue}T00:00:00`));
}

function formatMonth(dateValue: string) {
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    year: "numeric",
  }).format(new Date(`${dateValue}T00:00:00`));
}

export default EmisPage;
