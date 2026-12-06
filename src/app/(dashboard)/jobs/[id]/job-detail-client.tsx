"use client";

import { rotuloDaFaturaDoJob } from "@/lib/rotulo-da-fatura-do-job";
import { DATE_TBC_BADGE, jobDataAConfirmar } from "@/lib/job-data-a-confirmar";
import { resolveJobCompletionInstant } from "@/lib/job-completion-anchor";
import type { JobDetailBundle } from "@/services/jobs";
import { formatBritishDate } from "@/lib/utils/date";
import { useState, useCallback, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { formatDistanceStrict } from "date-fns/formatDistanceStrict";
import { differenceInCalendarDays } from "date-fns/differenceInCalendarDays";
import { parseISO } from "date-fns/parseISO";
import { PageTransition } from "@/components/layout/page-transition";
import { JobDocumentsPanel } from "@/components/jobs/job-documents-panel";
import { Button } from "@/components/ui/button";
import { JobActionsMenu } from "@/components/jobs/job-actions-menu";
import { PaymentDetailHover } from "@/components/finance/payment-detail-hover";
import { FixfyHintIcon } from "@/components/ui/fixfy-hint-icon";
import { Badge } from "@/components/ui/badge";
import { JobOverdueBadge } from "@/components/shared/job-overdue-badge";
import { JobCardRefusedBadge } from "@/components/shared/job-card-refused-badge";
import { JobScheduleTimingChip } from "@/components/shared/job-schedule-timing-chip";
import { ZendeskTicketBadge } from "@/components/shared/zendesk-ticket-badge";
import { JobZendeskStatus } from "@/components/jobs/job-zendesk-status";
import { Progress } from "@/components/ui/progress";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { RequestPaymentPercentModal } from "@/components/invoices/request-payment-percent-modal";
import { FinalReviewModal } from "@/components/job-card/FinalReviewModal/FinalReviewModal";
import type {
  CompletionDelivery,
  FinalReviewSummarySnapshot,
  FinalReviewBreakdown,
} from "@/components/job-card/FinalReviewModal/types";
import { resolveNominalBillingParty } from "@/lib/account-billing-addressee";
import {
  accountFinalEmailPolicyFromRow,
  canSendClientEmailWithPack,
  type AccountFinalEmailPolicy,
} from "@/lib/account-final-email-policy";
import {
  canSendJobInvoiceEmail,
  canSendJobSelfBillEmail,
  formatBillingContactLoadError,
} from "@/lib/invoice-send-eligibility";
import { Select } from "@/components/ui/select";
import { TimeSelect } from "@/components/ui/time-select";
import type { LucideIcon } from "lucide-react";
import {
  MessageSquareWarning,
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ClipboardCheck,
  Search,
  Copy,
  Wallet,
  MinusCircle,
  Percent,
  Send,
  UserRoundCog,
  CalendarPlus,
  CreditCard,
  FileText,
  HardHat,
  Hammer,
  Zap,
  Droplets,
  Paintbrush,
  Sparkles,
  Wrench,
  Leaf,
  KeyRound,
  Grid3x3,
  Briefcase,
  Upload,
  ShieldCheck,
  PencilLine,
  Plus,
  ImagePlus,
  ExternalLink,
  Mail,
  Info,
  AlertTriangle,
  PauseCircle,
  RefreshCw,
  Clock,
  Lock,
  Timer,
  X,
  Pencil,
  XCircle,
  UserX, Layers, Undo2,
  MapPin,
  History,
} from "lucide-react";
import { postgrestFullErrorText } from "@/lib/supabase-schema-compat";
import { cn, formatCurrency, formatCurrencyPrecise, formatDate, getErrorMessage } from "@/lib/utils";
import { getAdjacentJobId } from "@/lib/jobs-nav-queue";
import { pricingModeLabel } from "@/lib/pricing-mode-labels";
import { toast } from "sonner";
import { abrirConversaNoAtendimento } from "@/lib/inbox/abrir-conversa";
import { getJob, getJobDetailBundle, updateJob } from "@/services/jobs";
import { getClient } from "@/services/clients";
import { getAccount } from "@/services/accounts";
import { uploadQuoteInviteImages } from "@/services/quote-invite-images";
import { listQuoteLineItems } from "@/services/quotes";
import {
  createSelfBillFromJob,
  ensureWeeklySelfBillForJob,
  getSelfBill,
  listSelfBillsLinkedToJob,
  selfBillJobPayoutStateLabel,
  syncSelfBillAfterJobChange,
  updateSelfBill,
  setJobPartnerInstalments,
  refreshSelfBillPayoutState,
} from "@/services/self-bills";
import { listJobPayments, deleteJobPayment } from "@/services/job-payments";
import { listAssignableUsers, type AssignableUser } from "@/services/profiles";
import { listPartners } from "@/services/partners";
import { isPartnerEligibleForWork } from "@/lib/partner-status";
import { partnerCoversJob } from "@/lib/partner-coverage";
import { extractUkPostcode } from "@/lib/uk-postcode";
import {
  createSignedJobReportAssetUrl,
  createSignedJobReportPdfUrl,
  listAppJobReports,
  type AppJobReportRow,
} from "@/services/job-reports";
import { useProfile } from "@/hooks/use-profile";
import { useAdminConfig } from "@/hooks/use-admin-config";
import { useFrontendSetup } from "@/hooks/use-frontend-setup";
import { useCancelJob } from "@/hooks/use-cancel-job";
import { CancelJobModal } from "@/components/jobs/cancel-job-modal";
import { jobOnHoldPresetSelectOptions } from "@/lib/frontend-setup";
import {
  buildJobOnHoldReasonText,
  jobOnHoldComplaintDescriptionRequired,
} from "@/lib/job-on-hold-reasons";
import { JOB_DETAIL_MULTI_VISITS_UI_ENABLED } from "@/lib/constants";
import { logAudit, logFieldChanges } from "@/services/audit";
import { LocationMiniMap } from "@/components/ui/location-picker";
import { ClientAddressPicker, type ClientAndAddressValue } from "@/components/ui/client-address-picker";
import { AddressAutocomplete } from "@/components/ui/address-autocomplete";
import { Avatar } from "@/components/ui/avatar";
import { JobOwnerSelect } from "@/components/ui/job-owner-select";
import { AuditTimeline } from "@/components/ui/audit-timeline";
import type {
  AccountServicePrice,
  CatalogService,
  Invoice,
  Job,
  JobExtraEntry,
  JobPayment,
  JobPaymentMethod,
  JobVisit,
  Partner,
  QuoteLineItem,
  SelfBill,
  AuditLog,
} from "@/types/database";
import { listJobVisits } from "@/services/job-visits";
import { jobShareOfVisitSelfBill, nextVisitLine, rollUpJobVisits } from "@/lib/job-visit-rollup";
import { isDeadSelfBill, selfBillHeaderSource, selfBillPanelRows, type SelfBillPanelRow } from "@/lib/job-self-bill-panel";
import { jobStatusRank } from "@/lib/job-phases";
import { createInvoice, listInvoicesLinkedToJob, updateInvoice } from "@/services/invoices";
import { getInvoiceDueDateIsoForClient } from "@/services/invoice-due-date";
import { getWeekBoundsForDate } from "@/lib/self-bill-period";
import {
  computePartnerSelfBillDueIso,
  fetchPartnerPaymentTermsSafe,
  inferInvoiceDueDateSource,
  inferPartnerDueDateSource,
  type DueDateSource,
} from "@/lib/partner-payout-schedule";
import { createOrAppendJobInvoice } from "@/services/weekly-account-invoice";
import { getSupabase } from "@/services/base";
import { taxasPorHoraDoJob, type TaxasPorHora } from "@/lib/hourly-rates-for-job";
import { syncJobAfterInvoicePaidToLedger } from "@/lib/sync-job-after-invoice-paid";
import {
  allConfiguredReportsApproved,
  canAdvanceJob,
  getPreviousJobStatus,
  canApproveReport,
  canMarkReportUploaded,
  canSendReportAndRequestFinalPayment,
  getJobStatusActions,
  jobStatusAfterResumeFromOnHold,
  normalizeTotalPhases,
  buildJobReviewApprovalPatch,
  reportPhaseIndices,
  reportPhaseLabel,
  shouldAutoAdvanceToFinalCheckAfterMerge,
} from "@/lib/job-phases";
import {
  jobCustomerTotal,
  precoDasVisitasExtras,
  deriveStoredJobFinancials,
  partnerPaymentCap,
  partnerCashOutDisplaySplit,
  partnerSelfBillGrossAmount,
  customerScheduledTotal,
  jobCustomerBillableRevenueForCollections,
  suggestedPartnerCostForTargetMargin,
  SUGGESTED_PARTNER_MARGIN_HINT_PCT,
} from "@/lib/job-financials";
import { effectiveInCczForAddress, isLikelyCczAddress } from "@/lib/ccz";
import { patchJobFinancialsForAccessTransition } from "@/lib/job-access-fee-financials";
import { jobPaymentNoteWithoutLedgerPrefix, parseJobPaymentLedgerLabel } from "@/lib/job-payment-history-label";
import { isLegacyMisclassifiedPartnerPayment, sumPartnerRecordedPayoutsForCap } from "@/lib/job-payment-ledger";
import { bumpLinkedInvoiceAmountsToJobSchedule } from "@/lib/sync-invoice-amount-from-job";
import {
  holdLinkedInvoicesForJob,
  releaseLinkedInvoicesForJob,
} from "@/lib/sync-invoices-on-job-hold";
import { partnerFieldSelfBillPaymentDueDate } from "@/lib/self-bill-period";
import { JobPaymentPlanPanel } from "@/components/finance/job-payment-plan-panel";
import { JobComplaintJournal } from "@/components/jobs/job-complaint-journal";
import { listInstallmentsForInvoice } from "@/services/invoice-payment-plan";
import { JobRefundModal } from "@/components/jobs/job-refund-modal";
import { reconcileJobCustomerPaymentFlags } from "@/lib/reconcile-job-customer-flags";
import { notifyAssignedPartnerAboutJob, shouldNotifyPartnerForJobPatch } from "@/lib/notify-partner-job-push";
import { notifyPartnerJobChange } from "@/lib/notify-partner-job-zendesk";
import { notifyClientReschedule } from "@/lib/notify-client-reschedule";
import {
  clearAutoAssignQueuePatch,
  effectiveJobStatusForDisplay,
  getPartnerAssignmentBlockReason,
  jobHasPartnerSet,
  JOB_STATUSES_UNASSIGN_WHEN_PARTNER_CLEARED,
  partnerAssignStatusPatch,
} from "@/lib/job-partner-assign";
import {
  computePartnerLiveTimerActiveMs,
  formatPartnerLiveTimer,
  isPartnerLiveTimerRunning,
  statusChangePartnerTimerPatch,
} from "@/lib/partner-live-timer";
import {
  computeOfficeTimerElapsedSeconds,
  formatOfficeTimer,
  statusChangeOfficeTimerPatch,
} from "@/lib/office-job-timer";
import {
  computeHourlyTotals,
  partnerHourlyRateFromCatalogBundle,
  resolveInitialBilledHours,
  resolveJobHourlyRates,
} from "@/lib/job-hourly-billing";
import {
  ARRIVAL_SLOTS,
  ARRIVAL_WINDOW_OPTIONS,
  canonicalArrivalSlotValues,
  matchArrivalSlot,
  scheduledEndFromWindow,
  snapArrivalWindowMinutes,
} from "@/lib/job-arrival-window";
import { ArrivalSlotPicker } from "@/components/shared/arrival-slot-picker";
import { jobModalClientArrivalPreview } from "@/lib/job-modal-schedule";
import { ukWallClockToUtcIso, utcIsoToUkWallClock } from "@/lib/utils/uk-time";
import { JobReportV2Card, JobReportV2DownloadButton, JobReportPhotosZipButton } from "@/components/jobs/job-report-v2-card";
import { ReportHealthCard } from "@/components/jobs/report-health-card";
import { JobPartnerMediaCard } from "@/components/jobs/job-partner-media-card";
import { JobOnHoldSubmissionCard } from "@/components/jobs/job-on-hold-submission-card";
import { invoicePayLinkForAmount } from "@/lib/pay-link-url";
import { jobOnHoldPorReclamacao } from "@/lib/job-on-hold-reasons";
import { PartnerReportLinkPanel } from "@/components/jobs/partner-report-link-panel";
import { ClientWebReportLink } from "@/components/jobs/client-web-report-link";
import { FillReportModal } from "@/components/jobs/fill-report-modal";
import { LogComplaintModal } from "@/components/jobs/log-complaint-modal";
import { StefaneReportButton } from "@/components/job-card/StefaneReportButton";
import { JobZendeskLinkCard } from "@/components/jobs/job-zendesk-link-card";
import { normalizeTypeOfWork } from "@/lib/type-of-work";
import { listCatalogServicesForPicker } from "@/services/catalog-services";
import { formatPartnerPrimaryTradeLabel } from "@/lib/partner-trades-display";
import { getAccountServicePrice } from "@/services/account-service-prices";
import { resolveCatalogAddonChargeOptions } from "@/lib/catalog-line-pricing";
import { ServiceCatalogSelect } from "@/components/ui/service-catalog-select";
import { useResolvedJobPricing } from "@/hooks/use-resolved-job-pricing";
import {
  defaultPricingPresetId,
  mergeCatalogWithPricingPreset,
  parsePricingPresets,
  sortPricingPresetsDisplay,
} from "@/lib/catalog-pricing-presets";
import { TypeOfWorkPicker } from "@/components/ui/type-of-work-picker";
import { isJobForcePaid, markJobAsForcePaidNote } from "@/lib/job-force-paid";
import {
  OFFICE_JOB_CANCELLATION_REASONS,
  buildOfficeCancellationReasonText,
  officeCancellationDetailRequired,
  shortCancellationReasonLabel,
} from "@/lib/job-office-cancellation";
import {
  officeCancellationPartnerClawbackGbp,
  officeCancellationPartnerPayoutGbp,
  patchOfficeCancelZeroJobEconomics,
  partnerCancellationClawbackOwedGbp,
} from "@/lib/job-cancel-economics";
import { formatArrivalTimeRange, formatHourMinuteAmPm, formatLocalYmd, formatJobScheduleLine } from "@/lib/schedule-calendar";
import { coerceJobImagesArray, JOB_SITE_PHOTOS_MAX } from "@/lib/job-images";
import { jobReportLinkHref } from "@/lib/job-report-link";
import { invoicePayLinkForClient, invoicePayLinkUrl } from "@/lib/pay-link-url";
import {
  invoiceAmountPaid,
  invoiceBalanceDue,
  invoiceBalanceDueWithJobCustomerPaid,
  isInvoiceFullyPaidByAmount,
} from "@/lib/invoice-balance";
import {
  JobMoneyDrawer,
  type JobMoneyDrawerClientCashContext,
  type JobMoneyDrawerFlow,
  type JobMoneySubmitPayload,
} from "@/components/jobs/job-money-drawer";
import { executeJobMoneyAction } from "@/services/job-money-actions";
import {
  TAXA_CLIENTE_PADRAO_GBP,
  motivoDoExtra,
  partnerShareOfJob,
  type FinalReviewExtra,
} from "@/lib/job-final-extra";
import {
  applyCustomerExtraPatch,
  applyPartnerExtraPatch,
  reverseCustomerExtraPatch,
  reversePartnerExtraPatch,
} from "@/lib/job-extra-charges";
import {
  customerExtraLedgerAllocation,
  isJobExtraDiscountExtraType,
  partnerDiscountAllocationFromExtraType,
  signedLedgerDisplayAmount,
} from "@/lib/job-extra-discount";
import { isJobExtraEntriesTableUnavailable, listJobExtraEntries, softDeleteJobExtraEntry, updateJobExtraEntry } from "@/services/job-extra-entries";
import { clientMaterialsMisallocationPatch, partnerMaterialsLedgerSyncPatch } from "@/lib/repair-client-materials-allocation";
import { isJobOnHoldComplaint, JOB_STATUS_BADGE_VARIANT, jobOnHoldDisplayBadge, jobPartnerListKind, jobStatusLabel } from "@/lib/job-status-ui";
import type { BadgeVariant } from "@/components/ui/badge";
import {
  buildSchedulePatchForResume,
  onHoldScheduleSnapshotAndClearPatch,
  onHoldSnapshotArrivalYmd,
  resumeRequiresStrictFutureArrivalDate,
  validateResumeArrivalDate,
} from "@/lib/job-on-hold";
import { RecurringEditScopeDialog, type RecurrenceEditScope } from "@/components/jobs/recurring-edit-scope-dialog";
import { VisitsTab } from "./visits-tab";
import { applyEditScope } from "@/services/job-recurrence-series";

const statusConfig: Record<string, { label: string; variant: BadgeVariant; dot?: boolean }> = {
  unassigned: { label: "Unassigned", variant: JOB_STATUS_BADGE_VARIANT.unassigned, dot: true },
  auto_assigning: { label: "Assigning", variant: JOB_STATUS_BADGE_VARIANT.auto_assigning, dot: true },
  scheduled: { label: "Scheduled", variant: JOB_STATUS_BADGE_VARIANT.scheduled, dot: true },
  late: { label: "Late", variant: JOB_STATUS_BADGE_VARIANT.late, dot: true },
  in_progress: { label: "In progress", variant: JOB_STATUS_BADGE_VARIANT.in_progress, dot: true },
  on_hold: { label: "On hold", variant: JOB_STATUS_BADGE_VARIANT.on_hold, dot: true },
  final_check: { label: "Final review", variant: JOB_STATUS_BADGE_VARIANT.final_check, dot: true },
  awaiting_payment: { label: "Awaiting payment", variant: JOB_STATUS_BADGE_VARIANT.awaiting_payment, dot: true },
  need_attention: { label: "Final review", variant: JOB_STATUS_BADGE_VARIANT.need_attention, dot: true },
  completed: { label: "Completed", variant: JOB_STATUS_BADGE_VARIANT.completed, dot: true },
  cancelled: { label: "Cancelled", variant: JOB_STATUS_BADGE_VARIANT.cancelled, dot: true },
  deleted: { label: "Deleted", variant: "default", dot: true },
};

/** Neutral fields + brand focus ring (replaces one-off beige / mint hex pairs). */
const JOB_DETAIL_MULTILINE_FIELD_CLASS =
  "w-full resize-none rounded-lg border border-border bg-card px-3 py-2 text-sm leading-tight text-text-primary placeholder:text-text-tertiary shadow-sm transition-colors focus:border-primary focus:bg-surface focus:outline-none focus:ring-2 focus:ring-primary/20 dark:bg-surface-secondary dark:focus:bg-surface dark:focus:ring-primary/35";

/** Details tab — collapsed scope read view (~7 lines). */
const JOB_SCOPE_COLLAPSED_MAX_HEIGHT = "26rem";
const JOB_SCOPE_COLLAPSE_MIN_CHARS = 280;
const JOB_SCOPE_COLLAPSE_MIN_LINES = 7;

/** Copy the stable /pay link (full balance, or a % deposit) to the clipboard. */
async function copyInvoicePayLink(reference: string, pct?: number): Promise<void> {
  const url = invoicePayLinkUrl(reference, pct);
  try {
    await navigator.clipboard.writeText(url);
    toast.success(pct ? `Deposit link copied (${pct}% of balance)` : "Payment link copied");
  } catch {
    window.prompt("Copy payment link", url);
  }
}

function scopeTextNeedsCollapse(text: string): boolean {
  if (!text) return false;
  if (text.length >= JOB_SCOPE_COLLAPSE_MIN_CHARS) return true;
  return text.split(/\n/).length >= JOB_SCOPE_COLLAPSE_MIN_LINES;
}

const JOB_DETAIL_INLINE_INPUT_FIELD_CLASS =
  "rounded-lg border border-border bg-card py-2 text-sm text-text-primary placeholder:text-text-tertiary shadow-sm transition-colors focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 dark:bg-surface-secondary dark:focus:ring-primary/35";

/** Healthy-margin threshold for job-card Net margin bar — below this the bar turns red and a hint badge appears. */
export const JOB_DETAIL_HEALTHY_MARGIN_PCT = 45;

function jobDetailMarginAppearance(marginPct: number): {
  pctClass: string;
  barClass: string;
  low: boolean;
} {
  if (marginPct < JOB_DETAIL_HEALTHY_MARGIN_PCT) {
    return {
      pctClass: "text-red-600 dark:text-red-400",
      barClass: "bg-red-500",
      low: true,
    };
  }
  return {
    pctClass: "text-emerald-600 dark:text-emerald-400",
    barClass: "bg-emerald-500",
    low: false,
  };
}

function getStatusColors(
  status: string,
  job?: { status?: string | null; on_hold_reason_preset_id?: string | null },
): {
  healthBarClass: string;
  activeStepDotClass: string;
  activeStepLabelClass: string;
  topBadgeClass: string;
  completedAllSteps: boolean;
} {
  const s = status.trim().toLowerCase();
  if (job && isJobOnHoldComplaint(job)) {
    return {
      healthBarClass: "bg-red-600",
      activeStepDotClass: "bg-red-50 border-red-600 text-red-600 dark:bg-red-950/40 dark:border-red-500 dark:text-red-400",
      activeStepLabelClass: "text-red-600 dark:text-red-400 font-semibold",
      topBadgeClass: "bg-red-50 text-red-800 border border-red-200 dark:bg-red-950/30 dark:text-red-200 dark:border-red-800",
      completedAllSteps: false,
    };
  }
  if (s === "on_hold") {
    return {
      healthBarClass: "bg-[#d97706]",
      activeStepDotClass: "bg-warning-light border-warning text-[var(--warn-ink)]",
      activeStepLabelClass: "text-[var(--warn-ink)] font-semibold",
      topBadgeClass: "bg-warning-light text-[var(--warn-ink)] border border-warning",
      completedAllSteps: false,
    };
  }
  if (s === "awaiting_payment") {
    return {
      healthBarClass: "bg-[#d97706]",
      activeStepDotClass: "bg-warning-light border-warning text-[var(--warn-ink)]",
      activeStepLabelClass: "text-[var(--warn-ink)] font-semibold",
      topBadgeClass: "",
      completedAllSteps: false,
    };
  }
  if (s === "cancelled") {
    return {
      healthBarClass: "bg-red-600",
      activeStepDotClass: "bg-red-50 border-red-600 text-red-600 dark:bg-red-950/40 dark:border-red-500 dark:text-red-400",
      activeStepLabelClass: "text-red-600 dark:text-red-400 font-semibold",
      topBadgeClass: "bg-red-50 text-red-800 border border-red-200 dark:bg-red-950/30 dark:text-red-200 dark:border-red-800",
      completedAllSteps: false,
    };
  }
  if (s === "completed") {
    return {
      healthBarClass: "bg-emerald-600",
      activeStepDotClass: "bg-emerald-600 border-emerald-600 text-white",
      activeStepLabelClass: "text-emerald-700 dark:text-emerald-400 font-semibold",
      topBadgeClass: "",
      completedAllSteps: true,
    };
  }
  return {
    healthBarClass: "bg-emerald-600",
    activeStepDotClass: "bg-emerald-600 border-emerald-600 text-white",
    activeStepLabelClass: "text-emerald-700 dark:text-emerald-400 font-semibold",
    topBadgeClass: "",
    completedAllSteps: false,
  };
}

type JobDetailStatusContext = {
  chipClass: string;
  primary: string;
  secondary?: string;
  title: string;
};

/**
 * Texto da pergunta antes de trocar o modo de cobrança (por hora ↔ preço fechado) ou
 * os valores (dono, 19/10/2026: "tem que ser sempre perguntado").
 */
/**
 * A agenda do job nos campos do formulário (data, chegada, janela, término),
 * igual ao Reschedule. Usado pelo Reschedule e pelo Assign partner.
 */
/** Avisa cliente e parceiro que endereço ou cliente do job mudou (antigo riscado). */
async function avisarDadosNovosDoJob(
  jobId: string,
  mudancas: Array<{ campo: "address" | "client"; antes: string | null; depois: string | null }>,
) {
  const norm = (v: string | null) => String(v ?? "").trim().replace(/\s+/g, " ").toLowerCase();
  const reais = mudancas.filter((m) => String(m.depois ?? "").trim() && norm(m.antes) !== norm(m.depois));
  if (!reais.length) return;
  try {
    const res = await fetch(`/api/jobs/${encodeURIComponent(jobId)}/notify-job-details`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mudancas: reais }),
    });
    const body = (await res.json().catch(() => null)) as
      | { client?: { ok: boolean; error?: string }; partner?: { ok: boolean; error?: string }; error?: string }
      | null;
    if (!res.ok) {
      toast.error(`Saved, but the update email did not go: ${body?.error ?? res.status}`);
      return;
    }
    const lados: string[] = [];
    if (body?.client?.ok) lados.push("client");
    if (body?.partner?.ok) lados.push("partner");
    if (lados.length) toast.success(`Update emailed to the ${lados.join(" and ")}`);
    for (const [nome, r] of [["client", body?.client], ["partner", body?.partner]] as const) {
      if (r && !r.ok && r.error) toast.error(`The ${nome} update email failed: ${r.error}`);
    }
  } catch {
    toast.error("Saved, but the update email did not go.");
  }
}

function inputsDaAgendaDoJob(
  job: Pick<Job, "scheduled_date" | "scheduled_start_at" | "scheduled_end_at" | "scheduled_finish_date">,
  usesSlots: boolean,
): { date: string; time: string; windowMins: string; finish: string } {
  let date = "";
  let time = usesSlots ? "09:00" : "";
  let windowMins = usesSlots ? "180" : "";
  if (job.scheduled_start_at) {
    const { ymd, hm } = utcIsoToUkWallClock(job.scheduled_start_at);
    date = ymd;
    time = hm;
    windowMins = "";
    if (job.scheduled_end_at) {
      const startMs = new Date(job.scheduled_start_at).getTime();
      const endMs = new Date(job.scheduled_end_at).getTime();
      windowMins = snapArrivalWindowMinutes(startMs, endMs);
    }
    if (usesSlots && time && windowMins) {
      const canon = canonicalArrivalSlotValues(time, windowMins);
      time = canon.from;
      windowMins = canon.mins;
    }
  } else if (job.scheduled_date) {
    date = job.scheduled_date.slice(0, 10);
  }
  const finish = usesSlots ? "" : job.scheduled_finish_date?.slice(0, 10) ?? job.scheduled_date?.slice(0, 10) ?? "";
  return { date, time, windowMins, finish };
}

function confirmacaoDoModoDeCobranca(a: {
  para: "fixed" | "hourly";
  antes: { client: number; partner: number; hourly: boolean };
  depois: { client: number; partner: number };
  taxas?: { client: number; partner: number; horas: number };
}): string {
  const gbp = (n: number) => `£${(Math.round((Number(n) || 0) * 100) / 100).toFixed(2)}`;
  const modoAntes = a.antes.hourly ? "charged by the hour" : "a fixed price";
  const titulo =
    a.para === "hourly"
      ? a.antes.hourly
        ? "Change the hourly rates on this job?"
        : `This job is ${modoAntes}. Charge it by the hour instead?`
      : a.antes.hourly
        ? "This job is charged by the hour. Make it a fixed price?"
        : "Change the fixed price on this job?";
  const linhas = [titulo, ""];
  if (a.para === "hourly" && a.taxas) {
    linhas.push(
      `Client: ${gbp(a.antes.client)} → ${gbp(a.taxas.client)}/h (${gbp(a.depois.client)} for ${a.taxas.horas}h)`,
      `Partner: ${gbp(a.antes.partner)} → ${gbp(a.taxas.partner)}/h (${gbp(a.depois.partner)} for ${a.taxas.horas}h)`,
      "",
      "Before the work, the total follows the timer, with a 1 hour minimum.",
    );
  } else {
    if (a.antes.hourly && a.taxas) linhas.push(`Now: client ${gbp(a.taxas.client)}/h, partner ${gbp(a.taxas.partner)}/h`);
    linhas.push(`Client: ${gbp(a.antes.client)} → ${gbp(a.depois.client)}`, `Partner: ${gbp(a.antes.partner)} → ${gbp(a.depois.partner)}`);
  }
  linhas.push("", "The invoice and the partner self-bill change to these amounts.");
  return linhas.join("\n");
}

function formatJobStatusContextTimestamp(iso: string | null | undefined): string | null {
  if (!iso?.trim()) return null;
  try {
    const t = parseISO(iso);
    if (Number.isNaN(t.getTime())) return null;
    return t.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
  } catch {
    return null;
  }
}

function buildJobDetailStatusContext(
  job: Job,
  opts?: { forcedPaidBySystemOwner?: boolean },
): JobDetailStatusContext | null {
  if (job.status === "on_hold") {
    // Reclamação: o status vermelho já diz "Complaint"; o chip amarelo repetia (dono, 19/10/2026).
    // O texto e a conversa ficam na aba Complaint.
    if (jobOnHoldPorReclamacao(job)) return null;
    const reason = job.on_hold_reason?.trim() || "No reason recorded";
    const since = formatJobStatusContextTimestamp(job.on_hold_at);
    const was = job.on_hold_previous_status ? jobStatusLabel(job.on_hold_previous_status) : null;
    const title = [reason, since ? `Since ${since}` : null, was ? `Was ${was}` : null].filter(Boolean).join(" · ");
    return {
      chipClass: "border-amber-500/40 bg-amber-500/10 text-amber-950 dark:text-amber-100",
      primary: reason,
      secondary: since ?? undefined,
      title,
    };
  }

  if (job.status === "cancelled") {
    if (job.partner_cancelled_at) {
      const reason = job.partner_cancellation_reason?.trim() || "Partner cancelled";
      const fee = Number(job.partner_cancellation_fee ?? 0).toFixed(2);
      return {
        chipClass: "border-amber-500/40 bg-amber-500/10 text-amber-950 dark:text-amber-100",
        primary: reason,
        secondary: `Fee £${fee}`,
        title: `${reason} · Fee £${fee}`,
      };
    }
    const reason = job.cancellation_reason?.trim();
    const when = formatJobStatusContextTimestamp(job.cancelled_at);
    if (reason) {
      return {
        chipClass: "border-red-500/35 bg-red-500/10 text-red-900 dark:text-red-100",
        primary: shortCancellationReasonLabel(reason, job.cancellation_reason_preset_id) ?? reason,
        secondary: when ?? undefined,
        title: [reason, when ? `Recorded ${when}` : null].filter(Boolean).join(" · "),
      };
    }
    return {
      chipClass: "border-red-500/35 bg-red-500/10 text-red-900 dark:text-red-100",
      primary: "Lost",
      title: when ? `Lost · ${when}` : "Lost — no reason recorded",
    };
  }

  if (job.status === "completed") {
    if (opts?.forcedPaidBySystemOwner) {
      return {
        chipClass: "border-red-500/35 bg-red-500/10 text-red-800 dark:text-red-200",
        primary: "Force paid",
        title: "Forced and guaranteed by system owner",
      };
    }
    if (job.finance_status === "paid") {
      const approved = job.owner_name?.trim();
      return {
        chipClass: "border-emerald-500/40 bg-emerald-500/10 text-emerald-900 dark:text-emerald-100",
        primary: "Paid",
        secondary: approved ? approved : undefined,
        title: approved ? `Paid · Approved by ${approved}` : "Customer paid in full",
      };
    }
    if (job.finance_status === "partial") {
      return {
        chipClass: "border-amber-500/40 bg-amber-500/10 text-amber-950 dark:text-amber-100",
        primary: "Partially paid",
        title: "Partial customer payment recorded",
      };
    }
    return null;
  }

  return null;
}

function JobDetailStatusContextChip({ ctx }: { ctx: JobDetailStatusContext }) {
  return (
    <span
      className={cn(
        "inline-flex min-w-0 max-w-[14rem] items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium leading-snug sm:max-w-[18rem] md:max-w-[22rem]",
        ctx.chipClass,
      )}
      title={ctx.title}
    >
      <span className="truncate">{ctx.primary}</span>
      {ctx.secondary ? (
        <span className="hidden shrink-0 truncate text-[9px] font-normal opacity-75 sm:inline max-w-[5.5rem] md:max-w-[8rem]">
          · {ctx.secondary}
        </span>
      ) : null}
    </span>
  );
}

function getJobTypeIcon(jobType: string): LucideIcon {
  const t = jobType.toLowerCase();
  if (t.includes("carpenter") || t.includes("carpentry")) return Hammer;
  if (t.includes("electrician") || t.includes("electrical")) return Zap;
  if (t.includes("plumber") || t.includes("plumbing")) return Droplets;
  if (t.includes("painter") || t.includes("painting")) return Paintbrush;
  if (t.includes("cleaner") || t.includes("cleaning")) return Sparkles;
  if (t.includes("general maintenance") || t.includes("maintenance")) return Wrench;
  if (t.includes("gardener") || t.includes("gardening")) return Leaf;
  if (t.includes("locksmith")) return KeyRound;
  if (t.includes("tiler") || t.includes("tiling")) return Grid3x3;
  return Briefcase;
}

function getJobTypePillClass(jobType: string): string {
  const t = jobType.toLowerCase();
  if (t.includes("carpenter") || t.includes("carpentry")) return "bg-[#5b3a1a] text-white";
  if (t.includes("electrician") || t.includes("electrical")) return "bg-[#3a2a00] text-[#ffd86b]";
  if (t.includes("plumber") || t.includes("plumbing")) return "bg-[#0f3b66] text-[#d9ecff]";
  if (t.includes("painter") || t.includes("painting")) return "bg-[#4f2d63] text-[#f3ddff]";
  if (t.includes("cleaner") || t.includes("cleaning")) return "bg-[#0f4d3a] text-[#d5ffe8]";
  if (t.includes("general maintenance") || t.includes("maintenance")) return "bg-[#1f2937] text-white";
  if (t.includes("gardener") || t.includes("gardening")) return "bg-[#1f4d1f] text-[#dcffd9]";
  if (t.includes("locksmith")) return "bg-[#3a3a3a] text-[#f5f5f5]";
  if (t.includes("tiler") || t.includes("tiling")) return "bg-[#0f3e3e] text-[#d7ffff]";
  return "bg-[#1a1a1a] text-white";
}

const selfBillStatusConfig: Record<
  string,
  { label: string; variant: "default" | "primary" | "success" | "warning" | "danger" | "info" }
> = {
  draft: { label: "Draft", variant: "default" },
  accumulating: { label: "Open week", variant: "default" },
  pending_review: { label: "Approve report", variant: "primary" },
  needs_attention: { label: "Needs attention", variant: "danger" },
  awaiting_payment: { label: "Awaiting payment", variant: "warning" },
  ready_to_pay: { label: "Ready to pay", variant: "info" },
  paid: { label: "Paid", variant: "success" },
  audit_required: { label: "Audit required", variant: "danger" },
  rejected: { label: "Rejected", variant: "default" },
};

/**
 * Documento rejeitado ou cancelado: mostra o valor deste job, mas avisa que ele
 * não está num self-bill vivo (o documento anulado não paga e não volta sozinho).
 */
function DeadSelfBillLine({ row }: { row: SelfBillPanelRow }) {
  const motivo = row.status === "rejected" ? "rejected" : "cancelled";
  return (
    <div className="flex items-start justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50/60 px-2.5 py-2 dark:border-amber-500/30 dark:bg-amber-500/10">
      <p className="m-0 text-[11px] leading-snug text-amber-900 dark:text-amber-200">
        {row.reference} was {motivo}: this job is not on a live self-bill, so it will not be paid. Press sync to link it to the partner&apos;s current self-bill.
      </p>
      <p className="m-0 shrink-0 text-lg font-bold tabular-nums text-amber-900 dark:text-amber-200">{formatCurrency(row.jobValue)}</p>
    </div>
  );
}

function JobDetailSelfBillPanel({
  sb,
  job,
  jobLineGross,
  visitScope,
  sameDocVisits,
}: {
  sb: SelfBill;
  job: Job;
  /** Matches Cash out — partner (cap + materials from ledger). */
  jobLineGross: number;
  /**
   * Documento de uma VISITA: as linhas e a nota vêm da visita, não do job.
   * Sem isto o painel do eletricista mostrava a mão de obra do handyman.
   * `pending` é o valor das visitas ainda sem Done (não entra no pagamento).
   */
  visitScope?: { label: string; labour: number; materials: number; pending?: number };
  /** Visitas deste job do MESMO parceiro da V1: caem no mesmo documento da quinzena (22/10/2026). */
  sameDocVisits?: { labour: number; materials: number; gross: number; pending: number; visitIndexes: number[] } | null;
}) {
  const [open, setOpen] = useState(false);
  const st = selfBillStatusConfig[sb.status] ?? { label: sb.status, variant: "default" as const };
  const partnerFieldBill = sb.bill_origin !== "internal";
  const paymentDueYmd =
    partnerFieldBill && sb.week_end?.trim() ? partnerFieldSelfBillPaymentDueDate(sb.week_end.trim()) : null;
  const weekLine =
    sb.week_start && sb.week_end
      ? `${sb.week_start} → ${sb.week_end}${sb.week_label ? ` (${sb.week_label})` : ""}`
      : sb.week_label ?? sb.period;
  const extra = sameDocVisits ?? { labour: 0, materials: 0, gross: 0, pending: 0, visitIndexes: [] };
  const jobLabourOnBill =
    Math.round(((visitScope ? visitScope.labour : partnerPaymentCap(job)) + (visitScope ? 0 : extra.labour)) * 100) / 100;
  const jobMaterialsOnBill = Math.round(
    ((visitScope ? visitScope.materials : Math.max(0, Number(job.materials_cost ?? 0))) + (visitScope ? 0 : extra.materials)) * 100,
  ) / 100;
  const jobGrossOnBill = Math.round((jobLineGross + (visitScope ? 0 : extra.gross)) * 100) / 100;
  /** Parte deste job que é visita sem Done: está no documento, fora do valor a pagar. */
  const visitPending = visitScope ? Number(visitScope.pending ?? 0) : extra.pending;
  /** A nota de "job não aprovado" fala do job; num documento de visita ela mente. */
  const payoutHoldNote = visitScope ? null : selfBillJobPayoutStateLabel(job);
  return (
    <div className="rounded-lg border border-rose-200/70 bg-white/80 p-2.5 shadow-sm dark:border-rose-500/20 dark:bg-[#101621]/80">
      {/* Fechado, tudo numa linha centrada: seta, referência, valor e PDF (dono, 22/10/2026). */}
      <div className={cn("flex gap-2", open ? "items-start" : "items-center")}>
        <button
          type="button"
          aria-expanded={open}
          aria-label={open ? "Hide self-bill details" : "Show self-bill details"}
          onClick={() => setOpen((v) => !v)}
          className={cn(
            "shrink-0 rounded-lg border border-transparent p-1.5 text-text-secondary transition-colors hover:border-border-light hover:bg-surface-tertiary hover:text-text-primary",
            open && "mt-0.5",
          )}
        >
          <ChevronDown className={cn("h-5 w-5 transition-transform duration-200", open && "rotate-180")} />
        </button>
        <div className="min-w-0 flex-1 space-y-1.5">
          {!open ? (
            <div className="flex items-center justify-between gap-2">
              {/* Só a referência; a quinzena e o total do documento ficam no hover (dono, 22/10/2026). */}
              <div
                className="min-w-0"
                title={`${sb.reference} · this job ${formatCurrency(jobGrossOnBill)} · fortnight total ${formatCurrency(Number(sb.net_payout ?? 0))}\nWeek ${weekLine}`}
              >
                <p className="text-xs font-semibold text-text-primary truncate">{sb.reference}</p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <p className="text-lg font-bold tabular-nums text-primary tracking-tight">{formatCurrency(jobGrossOnBill)}</p>
                <Button
                  size="sm"
                  variant="outline"
                  icon={<FileText className="h-3 w-3" />}
                  onClick={() => window.open(`/api/self-bills/${sb.id}/pdf`, "_blank", "noopener,noreferrer")}
                >
                  PDF
                </Button>
              </div>
            </div>
          ) : (
            <>
              {/* Aberto, enxuto (dono, 22/10/2026): referência e status, valor deste job com o
                  PDF, um aviso só quando algo ainda não entra no pagamento, e a quinzena. */}
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-text-primary">{sb.reference}</p>
                <Badge variant={st.variant} size="sm">{st.label}</Badge>
              </div>
              <div className="flex items-center justify-between gap-2">
                <p className="text-lg font-bold tabular-nums text-primary tracking-tight">{formatCurrency(jobGrossOnBill)}</p>
                <Button
                  size="sm"
                  variant="outline"
                  icon={<FileText className="h-3 w-3" />}
                  onClick={() => window.open(`/api/self-bills/${sb.id}/pdf`, "_blank", "noopener,noreferrer")}
                >
                  PDF
                </Button>
              </div>
              {payoutHoldNote || visitPending > 0.005 ? (
                <p className="text-[11px] font-medium text-amber-700 dark:text-amber-400">
                  {payoutHoldNote ? "Not in payout yet: job not approved" : "Not in payout yet: visit not done"}
                </p>
              ) : null}
              {jobMaterialsOnBill > 0.005 ? (
                <p className="text-[11px] tabular-nums text-text-secondary">
                  Labour {formatCurrency(jobLabourOnBill)} · Materials {formatCurrency(jobMaterialsOnBill)}
                </p>
              ) : null}
              <p className="text-[11px] text-text-tertiary" title={`Week ${weekLine} · fortnight total ${formatCurrency(Number(sb.net_payout ?? 0))}`}>
                {sb.week_start && sb.week_end ? `Fortnight ${formatDate(sb.week_start)} to ${formatDate(sb.week_end)}` : `Week ${weekLine}`}
                {paymentDueYmd ? ` · payment ${formatDate(paymentDueYmd)}` : ""}
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

/** Six-stage pipeline shown on job detail (matches ops mental model). */
const JOB_FLOW_STEPS: readonly { label: string; statuses: readonly Job["status"][]; icon: LucideIcon }[] = [
  { label: "Booked", statuses: ["unassigned", "auto_assigning", "scheduled", "late"], icon: Calendar },
  { label: "On site", statuses: ["in_progress"], icon: HardHat },
  { label: "On hold", statuses: ["on_hold"], icon: PauseCircle },
  { label: "Final review", statuses: ["final_check", "need_attention"], icon: ClipboardCheck },
  { label: "Awaiting payment", statuses: ["awaiting_payment"], icon: CreditCard },
  { label: "Completed", statuses: ["completed"], icon: CheckCircle2 },
];

function jobFlowActiveStepIndex(status: Job["status"]): number {
  if (status === "cancelled" || status === "deleted") return -1;
  const i = JOB_FLOW_STEPS.findIndex((s) => (s.statuses as readonly string[]).includes(status));
  return i >= 0 ? i : 0;
}

function extractReportMediaUrls(notes: string | null | undefined): string[] {
  const text = notes ?? "";
  if (!text.trim()) return [];
  const hits = text.match(/https?:\/\/[^\s)]+/g) ?? [];
  return hits.filter((u) => /\.(png|jpe?g|webp|gif)$/i.test(u));
}

function JobHeaderWhatsAppIcon({ className }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden>
      <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.435 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z" />
    </svg>
  );
}

function extractLastMarkedPaidBy(internalNotes: string | null | undefined): string | null {
  const text = (internalNotes ?? "").trim();
  if (!text) return null;
  const matches = [...text.matchAll(/PAID_MARKED_BY::([^\n\r]+)/g)];
  if (!matches.length) return null;
  const who = matches[matches.length - 1]?.[1]?.trim() ?? "";
  return who || null;
}

interface JobDetailClientProps {
  /**
   * Server-rendered job bundle (Phase 3 server-shell). When present, the
   * initial useEffect skips the network round-trip and hydrates state
   * synchronously from this payload.
   */
  initialBundle?: JobDetailBundle | null;
  /** Abre um job fora da rota /jobs/[id] (o modal do Live operations, 10/11/2026). */
  jobId?: string;
}

type InternalJobNote = {
  iso: string;
  author: string;
  text: string;
};

type ExtraHistoryEntry = {
  id: string;
  side: "client" | "partner";
  amount: number;
  extraType: string;
  reason: string;
  clientConfirmed?: boolean;
  createdAt: string;
  userName?: string;
  allocation: "labour" | "extras" | "materials" | "partner_cost";
  linkedGroupId?: string | null;
  idRaw: string;
};

function encodeClientExtraReason(reason: string, clientConfirmed: boolean): string {
  const base = reason.trim();
  return `${clientConfirmed ? "[CLIENT_CONFIRMED]" : "[CLIENT_UNCONFIRMED]"} ${base}`.trim();
}

function decodeClientExtraReason(raw: string): { reason: string; clientConfirmed?: boolean } {
  const text = raw.trim();
  if (text.startsWith("[CLIENT_CONFIRMED]")) {
    return { reason: text.replace("[CLIENT_CONFIRMED]", "").trim(), clientConfirmed: true };
  }
  if (text.startsWith("[CLIENT_UNCONFIRMED]")) {
    return { reason: text.replace("[CLIENT_UNCONFIRMED]", "").trim(), clientConfirmed: false };
  }
  return { reason: text };
}

type ExtraHistoryBucket = "extra" | "ccz" | "parking" | "materials";

function extraHistoryBucket(extraType: string): ExtraHistoryBucket {
  const key = extraType.trim().toUpperCase();
  if (key === "CCZ") return "ccz";
  if (key === "PARKING") return "parking";
  // "report_materials" é o material que o relatório lança (19/10/2026): sem isto ele contava
  // também como extra de mão de obra e o parceiro recebia o material duas vezes (JOB-9737).
  if (key === "MATERIALS" || key.includes("MATERIAL")) return "materials";
  return "extra";
}

function isFallbackExtraEntry(entry: ExtraHistoryEntry): boolean {
  return entry.idRaw.startsWith("fallback-");
}

function extractExtraHistory(entries: JobExtraEntry[]): ExtraHistoryEntry[] {
  return entries
    .map((row) => {
      const decoded = row.side === "client"
        ? decodeClientExtraReason(String(row.reason ?? ""))
        : { reason: String(row.reason ?? "").trim(), clientConfirmed: undefined };
      return {
        id: row.id,
        idRaw: row.id,
        side: row.side,
        amount: Number(row.amount ?? 0),
        extraType: String(row.extra_type ?? "").trim() || "Extra",
        reason: decoded.reason,
        clientConfirmed: decoded.clientConfirmed,
        createdAt: String(row.created_at ?? ""),
        userName: String(row.created_by_name ?? "").trim() || undefined,
        allocation: (row.allocation ?? "extras") as ExtraHistoryEntry["allocation"],
        linkedGroupId: row.linked_group_id,
      } satisfies ExtraHistoryEntry;
    })
    .filter((v) => v.amount > 0.009)
    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
}

function extraHistorySignedAmount(entry: Pick<ExtraHistoryEntry, "extraType" | "amount">): number {
  return signedLedgerDisplayAmount(entry.extraType, Number(entry.amount ?? 0));
}

function formatSignedCurrency(signed: number): string {
  const abs = Math.abs(Math.round(signed * 100) / 100);
  const core = formatCurrency(abs);
  return signed < -0.009 ? `−${core}` : signed > 0.009 ? `+${core}` : core;
}

function isPartnerNonMaterialsExtraRow(row: Pick<ExtraHistoryEntry, "extraType" | "allocation">): boolean {
  const bucket = extraHistoryBucket(row.extraType);
  return bucket !== "materials" && row.allocation !== "materials";
}

function extraHistoryTooltipText(entries: ExtraHistoryEntry[], emptyText: string): string {
  if (entries.length === 0) return emptyText;
  return entries
    .slice(0, 25)
    .map((entry) => {
      const when = formatBritishDate(entry.createdAt);
      const by = entry.userName ? ` · ${entry.userName}` : "";
      const reason = entry.reason?.trim() ? `\nReason: ${entry.reason.trim()}` : "";
      const line = `${when} · ${entry.extraType} · ${formatSignedCurrency(extraHistorySignedAmount(entry))}${by}${reason}`;
      return line;
    })
    .join("\n\n");
}

const JOB_CARD_HINT_BTN_CLASS =
  "inline-flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full border border-border-light text-[9px] font-bold text-text-tertiary transition-colors hover:border-text-primary hover:text-text-primary focus:outline-none focus:ring-1 focus:ring-primary/30";

function JobCardHint({
  title,
  ariaLabel,
  onClick,
  className,
}: {
  title: string;
  ariaLabel?: string;
  onClick?: () => void;
  className?: string;
}) {
  return (
    <button
      type="button"
      title={title}
      aria-label={ariaLabel ?? title}
      onClick={onClick}
      className={cn(JOB_CARD_HINT_BTN_CLASS, className)}
    >
      !
    </button>
  );
}

/** Hint icon immediately before the section/field title (same row). */
function JobCardTitleWithHint({
  title,
  hint,
  titleClassName = "text-[11px] font-semibold uppercase tracking-wide text-text-secondary",
  className,
  hintAriaLabel,
  onHintClick,
  hintClassName,
}: {
  title: React.ReactNode;
  hint?: string;
  titleClassName?: string;
  className?: string;
  hintAriaLabel?: string;
  onHintClick?: () => void;
  hintClassName?: string;
}) {
  return (
    <div className={cn("flex min-w-0 items-center gap-1.5", className)}>
      {hint ? (
        <JobCardHint
          title={hint}
          ariaLabel={hintAriaLabel ?? (typeof title === "string" ? `${title}: ${hint}` : hint)}
          onClick={onHintClick}
          className={hintClassName}
        />
      ) : null}
      <span className={titleClassName}>{title}</span>
    </div>
  );
}

function FinSetupSectionTitle({ children, hint }: { children: React.ReactNode; hint: string }) {
  return <JobCardTitleWithHint title={children} hint={hint} />;
}

function FinSetupFieldLabel({
  label,
  hint,
  htmlFor,
}: {
  label: string;
  hint?: string;
  htmlFor?: string;
}) {
  // The hint rides in the label's own tooltip. A row of "!" badges next to
  // every field read as a row of warnings on a form where nothing was wrong.
  return (
    <div className="mb-1.5">
      <label htmlFor={htmlFor} className="text-xs font-medium text-text-secondary" title={hint}>
        {label}
      </label>
    </div>
  );
}

/** Billing type modal — fixed-price confirm row (gross margin % on labour). */
function FixedValuesConfirmPreview({
  clientRate,
  partnerCost,
  fallbackSale,
  fallbackCost,
}: {
  clientRate: string;
  partnerCost: string;
  fallbackSale: number;
  fallbackCost: number;
}) {
  const sale = Math.max(0, Number(clientRate) || fallbackSale);
  const cost = Math.max(0, Number(partnerCost) || fallbackCost);
  const marginPct = sale > 0 ? Math.round(((sale - cost) / sale) * 1000) / 10 : 0;
  return (
    <div className="rounded-lg border border-border-light bg-surface-hover/40 p-3">
      <p className="text-[10px] font-semibold uppercase tracking-wide text-text-secondary">Confirm fixed values</p>
      <div className="mt-2 grid grid-cols-1 gap-2 text-xs sm:grid-cols-3">
        <div className="rounded-md border border-border-light bg-card px-2 py-1.5">
          <p className="text-text-tertiary">Client value (sale)</p>
          <p className="font-semibold tabular-nums text-text-primary">{formatCurrency(sale)}</p>
        </div>
        <div className="rounded-md border border-border-light bg-card px-2 py-1.5">
          <p className="text-text-tertiary">Partner cost</p>
          <p className="font-semibold tabular-nums text-text-primary">{formatCurrency(cost)}</p>
        </div>
        <div className="rounded-md border border-border-light bg-card px-2 py-1.5">
          <p className="text-text-tertiary">Margin %</p>
          <p
            className={cn(
              "font-semibold tabular-nums",
              marginPct >= 0 ? "text-emerald-700" : "text-red-600",
            )}
          >
            {marginPct}%
          </p>
        </div>
      </div>
    </div>
  );
}

/** Uma linha do extrato do Finance summary: rótulo, detalhe e valor com sinal. */
function FinLedgerRow({
  label,
  meta,
  amount,
  tone = "plain",
  strong,
  onRemove,
}: {
  label: React.ReactNode;
  meta?: React.ReactNode;
  amount: string;
  tone?: "plain" | "in" | "out" | "muted";
  strong?: boolean;
  onRemove?: () => void;
}) {
  return (
    <div className={cn("flex items-start justify-between gap-2 py-1.5", strong && "border-t border-border pt-2")}>
      <div className="min-w-0">
        <p className={cn("m-0 text-[12px] leading-snug", strong ? "font-semibold text-text-primary" : "text-text-primary")}>{label}</p>
        {meta ? <p className="m-0 truncate text-[11px] leading-snug text-text-tertiary">{meta}</p> : null}
      </div>
      <div className="flex shrink-0 items-center gap-1.5">
        <span
          className={cn(
            "text-[12px] tabular-nums",
            strong ? "font-semibold" : "font-medium",
            tone === "in" && "text-[var(--ok)]",
            tone === "out" && "text-[var(--bad)]",
            tone === "muted" && "text-text-tertiary",
            tone === "plain" && "text-text-primary",
          )}
        >
          {amount}
        </span>
        {onRemove ? (
          <button type="button" onClick={onRemove} aria-label="Remove payment" className="text-text-tertiary transition-colors hover:text-red-500">
            <X className="h-3 w-3" />
          </button>
        ) : null}
      </div>
    </div>
  );
}

/** Faixa no pé de cada lado: quanto já entrou/saiu e quanto falta, sem ambiguidade. */
function FinBalanceBanner({ total, paid, due, paidVerb, dueText }: { total: number; paid: number; due: number; paidVerb: string; dueText: string }) {
  const settled = due <= 0.02 && total > 0.02;
  const nothing = paid <= 0.02 && due > 0.02;
  return (
    <div
      className={cn(
        "mt-1.5 flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-[12px]",
        settled ? "bg-[var(--success-light)] text-[var(--ok-ink)]" : "bg-[var(--warning-light)] text-[var(--warn-ink)]",
      )}
    >
      <span className="min-w-0 font-medium">
        {settled
          ? `${paidVerb} in full`
          : nothing
            ? `Nothing ${paidVerb.toLowerCase()} yet`
            : `${formatCurrencyPrecise(paid)} ${paidVerb.toLowerCase()} · ${dueText}`}
      </span>
      <span className="shrink-0 font-semibold tabular-nums">{settled ? formatCurrencyPrecise(total) : formatCurrencyPrecise(due)}</span>
    </div>
  );
}

function finPaymentMethodLabel(method: string | null | undefined, side: "client" | "partner"): string {
  if (side === "partner") {
    if (method === "bank_transfer") return "Paid by bank transfer";
    if (method === "cash") return "Paid in cash";
    return "Partner payout";
  }
  if (method === "stripe") return "Paid by card · Stripe";
  if (method === "bank_transfer") return "Bank transfer received";
  if (method === "cash") return "Cash received";
  return "Payment received";
}

function hourlyRatesFromCatalogService(
  service: CatalogService,
  presetId?: string | null,
): { presetId: string; clientRate: number; partnerRate: number; billedHours: number } {
  const pid = presetId?.trim() || defaultPricingPresetId(service);
  const eff = mergeCatalogWithPricingPreset(service, pid || null);
  const billedHours = Math.max(0.25, Number(eff.default_hours) || 1);
  let clientRate = Math.max(0, Number(eff.hourly_rate) || 0);
  if (clientRate <= 0 && Number(eff.fixed_price) > 0) {
    clientRate = Math.round((Number(eff.fixed_price) / billedHours) * 100) / 100;
  }
  const partnerRate = Math.max(
    0,
    partnerHourlyRateFromCatalogBundle(eff.partner_cost, eff.default_hours),
  );
  return { presetId: pid, clientRate, partnerRate, billedHours };
}

/**
 * A compensação de cancelamento, editável na própria linha.
 *
 * Este número só era escrito no modal "Cancel job", no instante do
 * cancelamento. Errou ali, errou para sempre: não havia tela que o mudasse, e
 * ele decide quanto o parceiro recebe na quinzena. O JOB-9436 ficou com £200
 * onde o combinado era £100, e o pagamento sairia assim.
 *
 * Salva pela rota dedicada, que também atualiza o total do self-bill. Ir por
 * `updateJob` aqui anularia o self-bill aberto, porque job cancelado dispara o
 * cancelamento dos documentos dele.
 */
function CompensacaoEditavel({
  jobId,
  valor,
  onSalvo,
}: {
  jobId: string;
  valor: number;
  onSalvo: () => void;
}) {
  const [editando, setEditando] = useState(false);
  const [texto, setTexto] = useState(String(valor));
  const [salvando, setSalvando] = useState(false);

  async function salvar() {
    const novo = Number(texto);
    if (!Number.isFinite(novo) || novo < 0) {
      toast.error("Enter an amount of 0 or more");
      return;
    }
    if (Math.abs(novo - valor) < 0.005) {
      setEditando(false);
      return;
    }
    setSalvando(true);
    try {
      const r = await fetch(`/api/jobs/${jobId}/cancellation-compensation`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ amountGbp: novo }),
      });
      const json = (await r.json()) as { error?: string; warning?: string; selfBillNetPayout?: number | null };
      if (!r.ok) throw new Error(json.error ?? "Could not save");
      if (json.warning) toast.warning(json.warning);
      else if (typeof json.selfBillNetPayout === "number") {
        toast.success(`Compensation saved — self-bill now ${formatCurrency(json.selfBillNetPayout)}`);
      } else toast.success("Compensation saved");
      setEditando(false);
      onSalvo();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save");
    } finally {
      setSalvando(false);
    }
  }

  if (!editando) {
    return (
      <button
        type="button"
        onClick={() => {
          setTexto(String(valor));
          setEditando(true);
        }}
        title="Edit what the partner is paid for this cancellation"
        className="font-semibold tabular-nums text-rose-700 underline decoration-dotted underline-offset-2 hover:text-rose-800"
      >
        {formatCurrency(valor)}
      </button>
    );
  }

  return (
    <span className="flex items-center gap-1">
      <span className="text-text-tertiary">£</span>
      <input
        type="number"
        min={0}
        step={0.01}
        autoFocus
        value={texto}
        disabled={salvando}
        onChange={(e) => setTexto(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") void salvar();
          if (e.key === "Escape") setEditando(false);
        }}
        className="h-7 w-20 rounded border border-border bg-card px-1.5 text-right text-xs tabular-nums"
      />
      <button
        type="button"
        onClick={() => void salvar()}
        disabled={salvando}
        className="rounded px-1.5 py-0.5 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-50 disabled:opacity-50"
      >
        {salvando ? "…" : "Save"}
      </button>
      <button
        type="button"
        onClick={() => setEditando(false)}
        disabled={salvando}
        className="rounded px-1 py-0.5 text-[11px] text-text-tertiary hover:bg-surface-hover"
      >
        Cancel
      </button>
    </span>
  );
}

export function JobDetailClient({ initialBundle, jobId }: JobDetailClientProps = {}) {
  const params = useParams();
  const router = useRouter();
  const id = jobId ?? (params?.id as string | undefined);
  const { profile } = useProfile();
  const [refundOpen, setRefundOpen] = useState(false);
  const {
    jobOnHoldPresets,
    officeCancellationPresets,
    accessFees,
    partnerPayoutStandardTerms,
    partnerPayoutReferenceYmd,
    partnerExtraPresets,
    partnerDeductionPresets,
  } = useFrontendSetup();
  const cancelJob = useCancelJob();
  const putOnHoldReasonOptions = useMemo(
    () => jobOnHoldPresetSelectOptions(jobOnHoldPresets),
    [jobOnHoldPresets],
  );

  // Hydrate from server bundle when present so the page is interactive on
  // first paint instead of after a useEffect waterfall.
  const initialPayments = (initialBundle?.payments ?? []) as Array<{ type?: string }>;
  const [job, setJob] = useState<Job | null>((initialBundle?.job as Job | undefined) ?? null);
  const [loading, setLoading] = useState(initialBundle?.job ? false : true);
  const skipFirstFetchRef = useRef(initialBundle?.job != null);
  const [scheduleDate, setScheduleDate] = useState("");
  const [scheduleTime, setScheduleTime] = useState("");
  /** mig 158: pending recurring-scope decision when editing a job that's part of a series. */
  const [recurringScopePending, setRecurringScopePending] = useState<{
    jobId: string;
    patch: Partial<Job>;
    sequenceIndex: number | null;
    actionLabel: string;
      /** false = remarcação silenciosa (checkbox desmarcado no modal). */
    notify?: boolean;
} | null>(null);
  /** Preset minutes after arrival-from for window end (replaces manual “arrival to” time). */
  const [scheduleWindowMins, setScheduleWindowMins] = useState("");
  /** Civil end day for calendar (`scheduled_finish_date`). */
  const [scheduleExpectedFinishDate, setScheduleExpectedFinishDate] = useState("");
  const [partnerPayments, setPartnerPayments] = useState<JobPayment[]>(
    () => (initialPayments.filter((p) => p.type === "partner") as JobPayment[]),
  );
  const [customerPayments, setCustomerPayments] = useState<JobPayment[]>(
    () => (initialPayments.filter(
      (p) => p.type === "customer_deposit" || p.type === "customer_final",
    ) as JobPayment[]),
  );
  const [extraHistory, setExtraHistory] = useState<ExtraHistoryEntry[]>([]);
  /** Visitas extras (mig 161) — o topo do card mostra a próxima que vem. */
  const [jobVisits, setJobVisits] = useState<JobVisit[]>([]);
  const [deletingExtraId, setDeletingExtraId] = useState<string | null>(null);
  const [deleteExtraTarget, setDeleteExtraTarget] = useState<ExtraHistoryEntry | null>(null);
  const [deleteLinkedPartnerAlso, setDeleteLinkedPartnerAlso] = useState(true);
  const [confirmingDeleteExtra, setConfirmingDeleteExtra] = useState(false);
  const [loadingPayments, setLoadingPayments] = useState(false);
  const [moneyDrawerOpen, setMoneyDrawerOpen] = useState(false);
  const [moneyDrawerFlow, setMoneyDrawerFlow] = useState<JobMoneyDrawerFlow | null>(null);
  const [moneyDrawerInitialExtraType, setMoneyDrawerInitialExtraType] = useState<string | undefined>(undefined);
  const [moneyDrawerAccountPrice, setMoneyDrawerAccountPrice] = useState<AccountServicePrice | null>(null);
  const [financeHubOpen, setFinanceHubOpen] = useState(false);
  const [financeHubTab, setFinanceHubTab] = useState<"client" | "partner">("client");
  const [financeHubBaseDraft, setFinanceHubBaseDraft] = useState<string | null>(null);
  /** Job por hora no Edit job finances: taxa da hora e horário de entrada e saída (19/10/2026). */
  const [financeHubHourlyDraft, setFinanceHubHourlyDraft] = useState<{ rate?: string; start?: string; end?: string }>({});
  const [financeHubExtraDrafts, setFinanceHubExtraDrafts] = useState<Record<string, { amount?: string; reason?: string }>>({});
  const [savingFinanceHub, setSavingFinanceHub] = useState(false);
  /** Trocar Hourly/Fixed dentro do Finance summary (o único lugar do preço, 10/11/2026). */
  const [financeHubMode, setFinanceHubMode] = useState<"fixed" | "hourly" | null>(null);
  const [financeHubSwitch, setFinanceHubSwitch] = useState<{
    clientRate: string; partnerRate: string; hours: string; client: string; partner: string; fonte: TaxasPorHora["fonte"] | null;
  }>({ clientRate: "", partnerRate: "", hours: "", client: "", partner: "", fonte: null });
  const [financeHubSwitchLoading, setFinanceHubSwitchLoading] = useState(false);
  /** Avisar cliente/conta e parceiro do preço novo, com o antigo riscado. */
  const [financeHubNotify, setFinanceHubNotify] = useState(true);
  /** Extras em edição no modal; o resto aparece como linha (dono, 10/11/2026). */
  const [financeHubExtrasEditando, setFinanceHubExtrasEditando] = useState<Set<string>>(() => new Set());
  const [moneySubmitting, setMoneySubmitting] = useState(false);
  /** Reports tab: office types the partner's report when he never sends one. */
  const [fillReportOpen, setFillReportOpen] = useState(false);
  /** Layout-only: job detail tabs and accordions (money actions use drawer modal). */
  const [detailTab, setDetailTab] = useState<0 | 1 | 2 | 3 | 4 | 5 | 6>(0);
  /**
   * A aba Complaint existe enquanto houver reclamação NO HISTÓRICO, não só
   * enquanto o job está parado: retomado o trabalho, o que foi reclamado e o
   * que o parceiro ofereceu continuam sendo a explicação do que aconteceu ali.
   */
  const temReclamacao = job ? jobOnHoldPorReclamacao(job) : false;
  /** One-shot: when a job lands in `final_check`, open the Reports tab by default (only on first paint for this job). */
  const detailTabInitialisedForJobRef = useRef<string | null>(null);
  const [clientEditAccordionOpen, setClientEditAccordionOpen] = useState(false);
  const [deletePaymentTarget, setDeletePaymentTarget] = useState<{ id: string; amount: number; type: string } | null>(null);
  const [deletingPayment, setDeletingPayment] = useState(false);
  const [propertyEdit, setPropertyEdit] = useState<ClientAndAddressValue | null>(null);
  /** Map card: linked account (label + optional `accounts.logo_url`) + client phone/email. */
  const [jobHeaderAccount, setJobHeaderAccount] = useState<{ label: string; logoUrl: string | null } | null>(null);
  const [jobSourceAccountId, setJobSourceAccountId] = useState<string | null>(null);
  const [jobHeaderContact, setJobHeaderContact] = useState<{ phone?: string; email?: string } | null>(null);
  const [jobHeaderLinkedClient, setJobHeaderLinkedClient] = useState<{ id: string; full_name: string } | null>(() => {
    const c = initialBundle?.client as { id?: string; full_name?: string } | null | undefined;
    if (c?.id?.trim() && c.full_name?.trim()) {
      return { id: c.id.trim(), full_name: c.full_name.trim() };
    }
    return null;
  });
  const [savingProperty, setSavingProperty] = useState(false);
  const [unlinkedAddressDraft, setUnlinkedAddressDraft] = useState("");
  const [savingUnlinkedAddress, setSavingUnlinkedAddress] = useState(false);
  const [savingAccessFees, setSavingAccessFees] = useState(false);
  const [assignableUsers, setAssignableUsers] = useState<AssignableUser[]>([]);
  const [savingOwner, setSavingOwner] = useState(false);
  const [partnerModalOpen, setPartnerModalOpen] = useState(false);
  const [cancelJobOpen, setCancelJobOpen] = useState(false);
  const [putOnHoldOpen, setPutOnHoldOpen] = useState(false);
  const [logComplaintOpen, setLogComplaintOpen] = useState(false);
  const [logComplaintSaving, setLogComplaintSaving] = useState(false);
  const [putOnHoldReason, setPutOnHoldReason] = useState("");
  const [putOnHoldComplaintDescription, setPutOnHoldComplaintDescription] = useState("");
  const [putOnHoldPreset, setPutOnHoldPreset] = useState<string | null>(null);
  const [putOnHoldSaving, setPutOnHoldSaving] = useState(false);
  const putOnHoldReasonRef = useRef<HTMLTextAreaElement>(null);
  const [resumeJobOpen, setResumeJobOpen] = useState(false);
  const [resumeAction, setResumeAction] = useState<"reschedule" | "cancel" | "complete">("reschedule");
  const [resumeArrivalDate, setResumeArrivalDate] = useState("");
  const [resumeArrivalTime, setResumeArrivalTime] = useState("");
  const [resumeArrivalWindowMins, setResumeArrivalWindowMins] = useState("");
  const [resumeExpectedFinishDate, setResumeExpectedFinishDate] = useState("");
  const [resumeSaving, setResumeSaving] = useState(false);
  const [validateCompleteOpen, setValidateCompleteOpen] = useState(false);
  /** Cartão salvo do cliente (Fase 0): o que mostrar no final review e se a cobrança fica segurada. */
  const [savedCard, setSavedCard] = useState<{ brand: string | null; last4: string | null } | null>(null);
  const [cardChargeHold, setCardChargeHold] = useState(false);
  const [validatingComplete, setValidatingComplete] = useState(false);

  /**
   * Drag-from-Beacon entry point: when the URL carries `?action=approve|cancel`
   * (set by Beacon Kanban when a card is dropped on Completed / Cancelled),
   * open the matching modal once the page mounts and strip the param so a
   * refresh doesn't re-trigger.
   */
  const searchParams = useSearchParams();
  const actionFromUrl = searchParams?.get("action");
  useEffect(() => {
    if (!actionFromUrl) return;
    if (actionFromUrl === "approve") {
      setValidateCompleteOpen(true);
    } else if (actionFromUrl === "cancel") {
      setCancelJobOpen(true);
    }
    // Strip the query param so subsequent refreshes don't re-open the modal.
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      url.searchParams.delete("action");
      window.history.replaceState({}, "", url.toString());
    }
    // intentionally only run on first mount + when action param appears
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [actionFromUrl]);
  /** Loaded when opening Final review from the job’s client → account. */
  const [accountEmailPolicy, setAccountEmailPolicy] = useState<AccountFinalEmailPolicy>({
    canIncludeInvoice: true,
    canIncludeReport: true,
  });
  // Default to stage_only (internal completion, no client email) — the user-facing
  // "Client communication" radio was removed from FinalReviewModal. Email pack
  // can still be triggered programmatically by setting this to "email".
  const [completionDelivery, setCompletionDelivery] = useState<CompletionDelivery | null>("stage_only");
  const [includeInvoiceInEmail, setIncludeInvoiceInEmail] = useState(true);
  const [includeReportInEmail, setIncludeReportInEmail] = useState(true);
  const [finalReviewBillingLabel, setFinalReviewBillingLabel] = useState<{
    invoiceTo: string;
    email: string | null;
    linkedAccountName: string | null;
  } | null>(null);
  const [finalReviewBillingLoading, setFinalReviewBillingLoading] = useState(false);
  const [ownerApprovalChecked, setOwnerApprovalChecked] = useState(false);
  /** Second mandatory attestation on the Final review modal — separate from report + payment responsibility. */
  const [approvalBilledHoursInput, setApprovalBilledHoursInput] = useState("");
  /** Extra lançado no Final review (17/10/2026): só vira dado no "Send report & finalise". */
  const [pendingFinalExtra, setPendingFinalExtra] = useState<FinalReviewExtra | null>(null);
  useEffect(() => {
    if (!validateCompleteOpen) setPendingFinalExtra(null);
  }, [validateCompleteOpen]);
  const [approvalInvoiceDueYmd, setApprovalInvoiceDueYmd] = useState("");
  const [approvalPartnerDueYmd, setApprovalPartnerDueYmd] = useState("");
  const [approvalPartnerTerms, setApprovalPartnerTerms] = useState<string | null>(null);
  const [approvalDueDatesLoading, setApprovalDueDatesLoading] = useState(false);
  const [approvalInvoiceDueSource, setApprovalInvoiceDueSource] = useState<DueDateSource>("standard");
  const [approvalPartnerDueSource, setApprovalPartnerDueSource] = useState<DueDateSource>("standard");
  const [approvalComputedInvoiceDue, setApprovalComputedInvoiceDue] = useState("");
  const [approvalComputedPartnerDue, setApprovalComputedPartnerDue] = useState("");
  const [approvalWeekEndYmd, setApprovalWeekEndYmd] = useState("");
  const [cancelPresetId, setCancelPresetId] = useState<string>(OFFICE_JOB_CANCELLATION_REASONS[0].id);
  const [cancelDetail, setCancelDetail] = useState("");
  const [cancellingJob, setCancellingJob] = useState(false);
  const [partners, setPartners] = useState<Partner[]>([]);
  const [loadingPartners, setLoadingPartners] = useState(false);
  const [selectedPartnerId, setSelectedPartnerId] = useState("");
  const [savingPartner, setSavingPartner] = useState(false);
  const [signingOffPartner, setSigningOffPartner] = useState(false);
  const [resendingPartnerEmail, setResendingPartnerEmail] = useState(false);
  /** Reenvio do relatorio para a plataforma do cliente, a partir da aba Reports. */
  const [reenviandoRelatorio, setReenviandoRelatorio] = useState(false);
  const reenviarRelatorioExterno = useCallback(async () => {
    if (!job?.id) return;
    setReenviandoRelatorio(true);
    try {
      // `reiniciar=1` zera o contador: quem clica aqui ja sabe que quer insistir,
      // e o teto de tres nao pode virar beco sem saida depois da causa resolvida.
      const res = await fetch(`/api/jobs/${job.id}/submit-external-report?reiniciar=1`, { method: "POST" });
      const d = (await res.json().catch(() => ({}))) as { estado?: string; motivo?: string; error?: string };
      if (d.estado === "enviando") {
        toast.success("Sending the report to the client platform. It takes up to a minute.");
        return;
      }
      toast.error(d.motivo ?? d.error ?? "Could not send the report.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not send the report.");
    } finally {
      setReenviandoRelatorio(false);
    }
  }, [job?.id]);
  const [dispatchingAutoAssign, setDispatchingAutoAssign] = useState(false);
  const [cancellingAutoAssign, setCancellingAutoAssign] = useState(false);
  const [partnerPickerOpen, setPartnerPickerOpen] = useState(false);
  const [partnerPickerSearch, setPartnerPickerSearch] = useState("");
  const partnerPickerRef = useRef<HTMLDivElement>(null);
  const partnerPickerSearchInputRef = useRef<HTMLInputElement>(null);
  const partnerCostSectionRef = useRef<HTMLDivElement>(null);
  const [partnerAssignRateType, setPartnerAssignRateType] = useState<"fixed" | "hourly">("fixed");
  const [partnerAssignServiceId, setPartnerAssignServiceId] = useState("");
  const [partnerAssignPresetId, setPartnerAssignPresetId] = useState("");
  /**
   * true = reaplica a tabela inteira (troca de serviço/band).
   * "partner" = só a taxa do parceiro, e só se ele tiver preço próprio:
   * escolher o parceiro nunca mexe na taxa do cliente nem nas horas do job.
   */
  const partnerAssignApplyResolvedRef = useRef<boolean | "partner">(false);
  const partnerAssignEmptyFillKeyRef = useRef<string | null>(null);
  const [partnerAssignFixedCost, setPartnerAssignFixedCost] = useState("");
  const [partnerAssignFixedClientPrice, setPartnerAssignFixedClientPrice] = useState("");
  const [partnerAssignBilledHours, setPartnerAssignBilledHours] = useState("2");
  const [partnerAssignClientHourlyRate, setPartnerAssignClientHourlyRate] = useState("");
  const [partnerAssignPartnerHourlyRate, setPartnerAssignPartnerHourlyRate] = useState("");
  const [partnerAssignExtraInputs, setPartnerAssignExtraInputs] = useState<{
    extra: string;
    ccz: string;
    parking: string;
    materials: string;
  }>({
    extra: "",
    ccz: "",
    parking: "",
    materials: "",
  });
  const [partnerAssignShowCashExtras, setPartnerAssignShowCashExtras] = useState(false);
  const [finForm, setFinForm] = useState({
    client_price: "",
    extras_amount: "",
    partner_cost: "",
    materials_cost: "",
    partner_agreed_value: "",
    customer_deposit: "",
    customer_final_payment: "",
  });
  const [requestPaymentInitialPercent, setRequestPaymentInitialPercent] = useState(100);
  /** Bumped from header ⋮ → opens Add visit on Visits tab. */
  const [visitOpenCreateSignal, setVisitOpenCreateSignal] = useState(0);
  /** Bump feito pela aba de visitas para o topo do card recarregar a lista. */
  const [visitsRefreshKey, setVisitsRefreshKey] = useState(0);
  /** ⋮ → “Reschedule & confirm” — one modal for date, partner, service, pricing. */
  const [quickRescheduleOpen, setQuickRescheduleOpen] = useState(false);
  const [quickRescheduleSaving, setQuickRescheduleSaving] = useState(false);
  /** Padrão LIGADO: remarcar avisa cliente e parceiro; desmarcar silencia os dois. */
  const [qrNotify, setQrNotify] = useState(true);
  /** "Date to be confirmed": o job sai da agenda e fica em Action required como Date TBC (18/10/2026). */
  const [qrSemData, setQrSemData] = useState(false);
  const [qrDate, setQrDate] = useState("");
  // Assign partner também confirma data e chegada (dono, 10/11/2026).
  const [paDate, setPaDate] = useState("");
  const [paTime, setPaTime] = useState("");
  const [paWindowMins, setPaWindowMins] = useState("");
  const [paFinish, setPaFinish] = useState("");
  const [qrTime, setQrTime] = useState("");
  const [qrWindowMins, setQrWindowMins] = useState("");
  const [qrExpectedFinish, setQrExpectedFinish] = useState("");
  const [qrPartnerId, setQrPartnerId] = useState("");
  const [qrCatalogServiceId, setQrCatalogServiceId] = useState("");
  const [qrClientPrice, setQrClientPrice] = useState("");
  const [qrPartnerCost, setQrPartnerCost] = useState("");
  const [savingFin, setSavingFin] = useState(false);
  const [jobTypeEditOpen, setJobTypeEditOpen] = useState(false);
  const [jobEditMenuOpen, setJobEditMenuOpen] = useState(false);
  /** Command history aberta por padrão, com os 3 últimos; fecha e abre no título. */
  const [historyOpen, setHistoryOpen] = useState(true);
  const [historyReload, setHistoryReload] = useState(0);
  const jobEditMenuRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!jobEditMenuOpen) return;
    const onDoc = (e: MouseEvent) => {
      if (jobEditMenuRef.current && !jobEditMenuRef.current.contains(e.target as Node)) setJobEditMenuOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [jobEditMenuOpen]);
  const [jobTypeEditTarget, setJobTypeEditTarget] = useState<"fixed" | "hourly">("fixed");
  const [jobAssignmentEditMode, setJobAssignmentEditMode] = useState<"manual" | "auto">("manual");
  const [jobTypeEditCatalogId, setJobTypeEditCatalogId] = useState("");
  const [jobTypeEditFixedTitle, setJobTypeEditFixedTitle] = useState("");
  const [catalogServicesJobType, setCatalogServicesJobType] = useState<CatalogService[]>([]);
  const [loadingJobTypeCatalog, setLoadingJobTypeCatalog] = useState(false);
  const [savingJobTypeEdit, setSavingJobTypeEdit] = useState(false);
  const [jobBillingDetailsOpen, setJobBillingDetailsOpen] = useState(false);
  const [jobInvoices, setJobInvoices] = useState<Invoice[]>([]);
  const [financeBillingContact, setFinanceBillingContact] = useState<{
    documentEmail: string | null;
    canIncludeInvoice: boolean;
    mode: "end_client" | "account";
    displayName: string;
  } | null>(null);
  const [financeBillingLoading, setFinanceBillingLoading] = useState(false);
  const [financeBillingLoadError, setFinanceBillingLoadError] = useState<string | null>(null);
  const [sendingInvoiceEmail, setSendingInvoiceEmail] = useState(false);
  const [requestPaymentModalOpen, setRequestPaymentModalOpen] = useState(false);
  const [sendingSelfBillEmail, setSendingSelfBillEmail] = useState(false);
  const [quoteLineItems, setQuoteLineItems] = useState<QuoteLineItem[]>([]);
  const [loadingInvoices, setLoadingInvoices] = useState(false);
  /** Job invoice cards: collapsed shows amount only; expand for ref, status, Stripe, actions. */
  const [expandedInvoiceIds, setExpandedInvoiceIds] = useState<Set<string>>(new Set());
  const [invoiceDueDateDrafts, setInvoiceDueDateDrafts] = useState<Record<string, string>>({});
  const [savingInvoiceDueDateId, setSavingInvoiceDueDateId] = useState<string | null>(null);
  const [jobSelfBill, setJobSelfBill] = useState<SelfBill | null>(null);
  /**
   * Documentos das visitas (mig 161/276), abaixo do documento do parceiro
   * inicial. Self-bill é por parceiro: um job com dois parceiros tem dois.
   */
  const [visitSelfBills, setVisitSelfBills] = useState<SelfBill[]>([]);
  const [loadingSelfBill, setLoadingSelfBill] = useState(false);
  const [linkingSelfBill, setLinkingSelfBill] = useState(false);
  const [syncingInvoiceId, setSyncingInvoiceId] = useState<string | null>(null);
  const [appJobReports, setAppJobReports] = useState<AppJobReportRow[]>([]);
  const [loadingAppJobReports, setLoadingAppJobReports] = useState(false);
  const [openingReportId, setOpeningReportId] = useState<string | null>(null);
  const [openingReportImageKey, setOpeningReportImageKey] = useState<string | null>(null);
  const [scopeDraft, setScopeDraft] = useState("");
  const [scopeEditing, setScopeEditing] = useState(false);
  const [scopeExpanded, setScopeExpanded] = useState(false);
  const [prevJobNavId, setPrevJobNavId] = useState<string | null>(null);
  const [nextJobNavId, setNextJobNavId] = useState<string | null>(null);
  const [savingScope, setSavingScope] = useState(false);
  const [additionalNotesDraft, setAdditionalNotesDraft] = useState("");
  const [additionalNotesEditing, setAdditionalNotesEditing] = useState(false);
  const [savingAdditionalNotes, setSavingAdditionalNotes] = useState(false);
  const [reportLinkDraft, setReportLinkDraft] = useState("");
  const [reportLinkEditing, setReportLinkEditing] = useState(false);
  const [savingReportLink, setSavingReportLink] = useState(false);
  const [internalNoteDraft, setInternalNoteDraft] = useState("");
  const [savingInternalNote, setSavingInternalNote] = useState(false);
  const [sitePhotoUploading, setSitePhotoUploading] = useState(false);
  const [clientExtrasUiValue, setClientExtrasUiValue] = useState(0);
  const [partnerExtrasUiValue, setPartnerExtrasUiValue] = useState(0);
  const [hourlyTimeEditOpen, setHourlyTimeEditOpen] = useState(false);
  const [hourlyEditHours, setHourlyEditHours] = useState("");
  const [hourlyEditMinutes, setHourlyEditMinutes] = useState("");
  const [savingHourlyTimeEdit, setSavingHourlyTimeEdit] = useState(false);
  const [fixedRatesInlineOpen, setFixedRatesInlineOpen] = useState(false);
  const [fixedInlineClientRate, setFixedInlineClientRate] = useState("");
  const [fixedInlinePartnerCost, setFixedInlinePartnerCost] = useState("");
  const [savingFixedInlineRates, setSavingFixedInlineRates] = useState(false);
  const [partnerExtraBreakdownUi, setPartnerExtraBreakdownUi] = useState<{ extra: number; ccz: number; parking: number }>({
    extra: 0,
    ccz: 0,
    parking: 0,
  });
  const isAdmin = profile?.role === "admin";
  const { can } = useAdminConfig();
  /** Job owner + Setup tab. Payments and Financial setup stay on isAdmin. */
  const canManageJobs = can("manage_jobs");
  const jobRef = useRef<Job | null>(null);
  const autoOwnerFillRef = useRef<Set<string>>(new Set());
  /** User chose "Unassigned" for job owner — do not auto-fill with current profile. */
  const ownerKeepUnassignedRef = useRef<Set<string>>(new Set());
  const autoInvoiceEnsureRef = useRef<Set<string>>(new Set());
  const autoSelfBillEnsureRef = useRef<Set<string>>(new Set());
  const materialsRepairAttemptedRef = useRef<string | null>(null);
  useEffect(() => {
    jobRef.current = job;
  }, [job]);

  useEffect(() => {
    if (!job?.id) return;
    setClientExtrasUiValue(Math.max(0, Number(job.extras_amount ?? 0)));
    setPartnerExtrasUiValue(Math.max(0, Number(job.partner_extras_amount ?? 0)));
    setPartnerExtraBreakdownUi({
      extra: Math.max(0, Number(job.partner_extras_amount ?? 0)),
      ccz: 0,
      parking: 0,
    });
  }, [job?.id]);

  useEffect(() => {
    if (!validateCompleteOpen || !job || job.job_type !== "hourly") return;
    const { clientRate, partnerRate } = resolveJobHourlyRates(job);
    const timerSeconds = computeOfficeTimerElapsedSeconds(job);
    const billedSeconds = Math.round(Math.max(0, Number(job.billed_hours ?? 0) || 0) * 3600);
    const elapsedSeconds = Math.max(timerSeconds, billedSeconds);
    const preview = computeHourlyTotals({
      elapsedSeconds,
      clientHourlyRate: clientRate,
      partnerHourlyRate: partnerRate,
    });
    setApprovalBilledHoursInput(String(preview.billedHours));
  }, [
    validateCompleteOpen,
    job?.id,
    job?.job_type,
    job?.billed_hours,
    job?.timer_elapsed_seconds,
    job?.timer_is_running,
    job?.timer_last_started_at,
    job?.client_price,
    job?.partner_cost,
    job?.hourly_client_rate,
    job?.hourly_partner_rate,
  ]);

  useEffect(() => {
    if (!validateCompleteOpen || !job?.client_id?.trim()) return;
    let cancelled = false;
    void (async () => {
      try {
        const c = await getClient(job.client_id!.trim());
        const acc = c?.source_account_id?.trim() ? await getAccount(c.source_account_id.trim()) : null;
        const cc = c as { card_brand?: string | null; card_last4?: string | null } | null;
        if (!cancelled) {
          setSavedCard(cc?.card_last4 ? { brand: cc.card_brand ?? null, last4: cc.card_last4 } : null);
          setCardChargeHold(Boolean((job as Job & { card_charge_hold?: boolean | null }).card_charge_hold));
        }
        const policy = accountFinalEmailPolicyFromRow(acc);
        if (cancelled) return;
        setAccountEmailPolicy(policy);
        // Fatura + relatório saem por e-mail por padrão quando o job é aprovado, nunca durante o
        // final check (dono, 09/10 e 14/10/2026). Vale também para quem paga no cartão: com cartão
        // salvo o restante é cobrado antes e o e-mail leva o recibo; sem cartão salvo leva o que
        // falta, com o sinal descontado e o Pay now, e a fatura entra nos lembretes. Antes o B2C
        // sem cartão saía sem nada para pagar. A equipe ainda pode trocar antes de aprovar.
        setIncludeInvoiceInEmail(policy.canIncludeInvoice);
        setIncludeReportInEmail(policy.canIncludeReport);
        setCompletionDelivery(canSendClientEmailWithPack(policy) ? "email" : "stage_only");
      } catch {
        if (!cancelled) {
          const fallback: AccountFinalEmailPolicy = { canIncludeInvoice: true, canIncludeReport: true };
          setAccountEmailPolicy(fallback);
          setIncludeInvoiceInEmail(true);
          setIncludeReportInEmail(true);
          setCompletionDelivery(null);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [validateCompleteOpen, job?.client_id]);

  useEffect(() => {
    if (!validateCompleteOpen || !job?.client_id?.trim()) {
      setFinalReviewBillingLabel(null);
      setFinalReviewBillingLoading(false);
      return;
    }
    let cancelled = false;
    setFinalReviewBillingLoading(true);
    void resolveNominalBillingParty(getSupabase(), {
      clientId: job.client_id.trim(),
      fallbackName: job.client_name ?? undefined,
    })
      .then(async (r) => {
        if (cancelled) return;
        let linkedAccountName: string | null = null;
        const aid = r.sourceAccountId?.trim();
        if (aid) {
          try {
            const acc = await getAccount(aid);
            linkedAccountName = acc?.company_name?.trim() || null;
          } catch {
            linkedAccountName = null;
          }
        }
        if (cancelled) return;
        setFinalReviewBillingLabel({
          invoiceTo: r.displayName,
          email: r.documentEmail,
          linkedAccountName,
        });
        setFinalReviewBillingLoading(false);
      })
      .catch(() => {
        if (cancelled) return;
        setFinalReviewBillingLabel({
          invoiceTo: job.client_name?.trim() || "—",
          email: null,
          linkedAccountName: null,
        });
        setFinalReviewBillingLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [validateCompleteOpen, job?.client_id, job?.client_name]);

  type FinanceBillingContactData = {
    documentEmail: string | null;
    canIncludeInvoice: boolean;
    mode: "end_client" | "account";
    displayName: string;
  };

  const loadFinanceBillingContact = useCallback(
    async (
      jobId: string,
    ): Promise<{ ok: true; contact: FinanceBillingContactData } | { ok: false; error: string }> => {
      try {
        const res = await fetch(`/api/jobs/${encodeURIComponent(jobId)}/billing-contact`);
        const data = (await res.json().catch(() => ({}))) as Partial<FinanceBillingContactData> & {
          error?: string;
        };
        if (!res.ok) {
          return { ok: false, error: formatBillingContactLoadError(res.status, data.error) };
        }
        return {
          ok: true,
          contact: {
            documentEmail: data.documentEmail ?? null,
            canIncludeInvoice: data.canIncludeInvoice ?? true,
            mode: data.mode === "account" ? "account" : "end_client",
            displayName: data.displayName?.trim() || "Client",
          },
        };
      } catch (e) {
        const message = e instanceof Error ? e.message : "Network error";
        return {
          ok: false,
          error: formatBillingContactLoadError(0, message),
        };
      }
    },
    [],
  );

  const bundleClientEmail = useMemo(() => {
    const raw = initialBundle?.client as { email?: string | null; updated_at?: string | null } | null | undefined;
    const email = raw?.email?.trim() || "";
    const stamp = raw?.updated_at?.trim() || "";
    return email || stamp ? `${email}|${stamp}` : "";
  }, [initialBundle?.client]);

  const refreshFinanceBillingContact = useCallback(
    (jobId: string, opts?: { showLoading?: boolean }) => {
      let cancelled = false;
      if (opts?.showLoading !== false) setFinanceBillingLoading(true);
      void loadFinanceBillingContact(jobId)
        .then((result) => {
          if (cancelled) return;
          if (result.ok) {
            setFinanceBillingContact(result.contact);
            setFinanceBillingLoadError(null);
          } else {
            setFinanceBillingContact(null);
            setFinanceBillingLoadError(result.error);
          }
        })
        .finally(() => {
          if (!cancelled) setFinanceBillingLoading(false);
        });
      return () => {
        cancelled = true;
      };
    },
    [loadFinanceBillingContact],
  );

  useEffect(() => {
    if (!job?.id?.trim()) {
      setFinanceBillingContact(null);
      setFinanceBillingLoadError(null);
      setFinanceBillingLoading(false);
      return;
    }
    setFinanceBillingLoadError(null);
    return refreshFinanceBillingContact(job.id.trim());
  }, [
    job?.id,
    job?.client_id,
    job?.client_name,
    job?.quote_id,
    job?.updated_at,
    bundleClientEmail,
    refreshFinanceBillingContact,
  ]);

  useEffect(() => {
    if (!job?.id?.trim() || !job.client_id?.trim()) return;
    const onVisible = () => {
      if (document.visibilityState !== "visible") return;
      refreshFinanceBillingContact(job.id!.trim(), { showLoading: false });
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [job?.id, job?.client_id, refreshFinanceBillingContact]);

  useEffect(() => {
    if (!validateCompleteOpen || !job) return;
    let cancelled = false;
    setApprovalDueDatesLoading(true);
    void (async () => {
      const financeAnchorDate = resolveJobCompletionInstant(job) ?? new Date();
      const weekEnd =
        jobSelfBill?.week_end?.trim() && /^\d{4}-\d{2}-\d{2}$/.test(jobSelfBill.week_end.trim())
          ? jobSelfBill.week_end.trim()
          : getWeekBoundsForDate(financeAnchorDate).weekEnd;
      const partnerTerms = job.partner_id?.trim()
        ? await fetchPartnerPaymentTermsSafe(job.partner_id)
        : null;
      const [invoiceDue] = await Promise.all([
        getInvoiceDueDateIsoForClient(job.client_id ?? null, financeAnchorDate, undefined, {
          jobKind: job.job_kind ?? "one_off",
          scheduleJob: job,
        }),
      ]);
      const partnerDue = job.partner_id?.trim()
        ? computePartnerSelfBillDueIso(
            weekEnd,
            partnerTerms,
            partnerPayoutStandardTerms,
            partnerPayoutReferenceYmd,
          )
        : "";
      if (cancelled) return;
      setApprovalWeekEndYmd(weekEnd);
      setApprovalPartnerTerms(partnerTerms);
      setApprovalComputedInvoiceDue(invoiceDue);
      setApprovalComputedPartnerDue(partnerDue);
      setApprovalInvoiceDueYmd(invoiceDue);
      setApprovalPartnerDueYmd(partnerDue);
      setApprovalInvoiceDueSource(inferInvoiceDueDateSource(invoiceDue, invoiceDue));
      setApprovalPartnerDueSource(
        partnerDue
          ? inferPartnerDueDateSource(
              partnerDue,
              weekEnd,
              partnerTerms,
              partnerPayoutStandardTerms,
              partnerPayoutReferenceYmd,
            )
          : "standard",
      );
      setApprovalDueDatesLoading(false);
    })().catch(() => {
      if (!cancelled) setApprovalDueDatesLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [
    validateCompleteOpen,
    job,
    jobSelfBill?.week_end,
    job?.partner_id,
    job?.client_id,
    job?.scheduled_date,
    partnerPayoutStandardTerms,
    partnerPayoutReferenceYmd,
  ]);

  const [partnerTimerTick, setPartnerTimerTick] = useState(0);
  useEffect(() => {
    if (!job || !isPartnerLiveTimerRunning(job)) return;
    const t = window.setInterval(() => setPartnerTimerTick((n) => n + 1), 1000);
    return () => window.clearInterval(t);
  }, [job?.partner_timer_started_at, job?.partner_timer_ended_at, job?.id]);

  useEffect(() => {
    if (!id || !job || !isPartnerLiveTimerRunning(job)) return;
    /** 2s polling generated ~1800 RPS / hour against the jobs row for every open tab.
     *  Bumped to 10s — partner timer end transitions still feel near-realtime via the local 1s tick. */
    const poll = window.setInterval(async () => {
      if (typeof document !== "undefined" && document.hidden) return;
      try {
        const j = await getJob(id);
        if (j) setJob(j);
      } catch {
        /* ignore */
      }
    }, 10000);
    return () => window.clearInterval(poll);
  }, [id, job?.partner_timer_started_at, job?.partner_timer_ended_at]);

  const [officeTimerTick, setOfficeTimerTick] = useState(0);
  useEffect(() => {
    if (!job?.timer_is_running || !job.timer_last_started_at) return;
    const t = window.setInterval(() => setOfficeTimerTick((n) => n + 1), 1000);
    return () => window.clearInterval(t);
  }, [job?.timer_is_running, job?.timer_last_started_at, job?.id]);

  const partnerLiveActiveMs = useMemo(() => {
    void partnerTimerTick;
    if (!job?.partner_timer_started_at) return null;
    /** Unassigned / auto-assigning → hide the live counter immediately (backend also wipes the timer fields on the next update). */
    if (job.status === "unassigned" || job.status === "auto_assigning") return null;
    return computePartnerLiveTimerActiveMs(job);
  }, [job, partnerTimerTick]);

  const officeTimerDisplaySeconds = useMemo(() => {
    void officeTimerTick;
    if (!job) return null;
    const useOffice =
      job.timer_is_running ||
      (Number(job.timer_elapsed_seconds ?? 0) > 0) ||
      !!job.timer_last_started_at ||
      // Janela do parceiro fechada (entrada e saída): conta como tempo trabalhado.
      (!!job.partner_timer_started_at && !!job.partner_timer_ended_at);
    if (!useOffice) return null;
    return computeOfficeTimerElapsedSeconds(job);
  }, [job, officeTimerTick]);

  const hourlyBilledSeconds = useMemo(() => {
    if (!job || job.job_type !== "hourly") return 0;
    const billedHours = Math.max(0, Number(job.billed_hours ?? 0) || 0);
    return Math.round(billedHours * 3600);
  }, [job]);

  const hourlyWorkDisplaySeconds = useMemo(() => {
    if (!job) return 0;
    const timerSeconds = officeTimerDisplaySeconds ?? (Number(job.timer_elapsed_seconds ?? 0) || 0);
    if (job.job_type !== "hourly") return timerSeconds;
    return Math.max(timerSeconds, hourlyBilledSeconds);
  }, [job, officeTimerDisplaySeconds, hourlyBilledSeconds]);

  const hourlyAutoBilling = useMemo(() => {
    if (!job || job.job_type !== "hourly") return null;
    const { clientRate, partnerRate } = resolveJobHourlyRates(job);
    const billedH = Number(job.billed_hours ?? 0);
    const approvedStage =
      job.internal_invoice_approved ||
      job.status === "awaiting_payment" ||
      job.status === "completed";
    const elapsedSeconds =
      billedH > 0 && approvedStage
        ? Math.round(billedH * 3600)
        : officeTimerDisplaySeconds ?? (Number(job.timer_elapsed_seconds ?? 0) || 0);
    const totals = computeHourlyTotals({
      elapsedSeconds,
      clientHourlyRate: clientRate,
      partnerHourlyRate: partnerRate,
    });
    return {
      ...totals,
      clientRate,
      partnerRate,
      customerFinalPayment: totals.clientTotal - Number(job.customer_deposit ?? 0),
    };
  }, [job, officeTimerDisplaySeconds]);

  useEffect(() => {
    if (!job || job.job_type !== "hourly") {
      setHourlyTimeEditOpen(false);
      return;
    }
    const secs = hourlyWorkDisplaySeconds;
    const totalMins = Math.floor(Math.max(0, secs) / 60);
    setHourlyEditHours(String(Math.floor(totalMins / 60)));
    setHourlyEditMinutes(String(totalMins % 60));
  }, [job?.id, job?.job_type, hourlyWorkDisplaySeconds]);

  const openWorkTimeEditor = useCallback(() => {
    if (!job) return;
    const secs =
      job.job_type === "hourly"
        ? hourlyWorkDisplaySeconds
        : officeTimerDisplaySeconds ?? (Number(job.timer_elapsed_seconds ?? 0) || 0);
    const totalMins = Math.floor(Math.max(0, secs) / 60);
    setHourlyEditHours(String(Math.floor(totalMins / 60)));
    setHourlyEditMinutes(String(totalMins % 60));
    setHourlyTimeEditOpen(true);
  }, [job, hourlyWorkDisplaySeconds, officeTimerDisplaySeconds]);

  const canEditWorkTime =
    job?.job_type === "hourly" ||
    Number(job?.timer_elapsed_seconds ?? 0) > 0 ||
    officeTimerDisplaySeconds != null ||
    Boolean(job?.timer_is_running);

  useEffect(() => {
    if (!job || job.job_type !== "fixed") {
      setFixedRatesInlineOpen(false);
      return;
    }
    setFixedInlineClientRate(String(Math.max(0, Number(job.client_price ?? 0))));
    setFixedInlinePartnerCost(String(Math.max(0, Number(job.partner_cost ?? 0))));
  }, [job?.id, job?.job_type, job?.client_price, job?.partner_cost]);

  const isHousekeepJobDetail = useMemo(() => {
    if (!job) return false;
    const v = (job.title ?? "").trim().toLowerCase();
    return v.includes("housekeep") || v.includes("house keep");
  }, [job]);

  /** Active recurring series member — finish date must not precede start date. */
  const isRecurringSeriesJob = useMemo(
    () => Boolean(job?.recurrence_series_id && !job?.recurrence_detached_at),
    [job?.recurrence_series_id, job?.recurrence_detached_at],
  );

  /** One-off jobs: preset arrival slots (create-job modals); no expected-finish field. */
  const isOneOffScheduleUi = useMemo(() => {
    if (isRecurringSeriesJob) return false;
    return (job?.job_kind ?? "one_off") === "one_off";
  }, [isRecurringSeriesJob, job?.job_kind]);

  /** Payment plan panels: recurring + multi-day (+ series members); hidden only for one-off. */
  const showsJobPaymentPlan = useMemo(
    () => isRecurringSeriesJob || (job?.job_kind ?? "one_off") !== "one_off",
    [isRecurringSeriesJob, job?.job_kind],
  );

  const jobScheduleKindLabel = useMemo(() => {
    if (isRecurringSeriesJob) return "Recurring";
    const kind = job?.job_kind ?? "one_off";
    if (kind === "recurring") return "Recurring";
    if (kind === "multi_day") return "Multi-day";
    return "One-off";
  }, [isRecurringSeriesJob, job?.job_kind]);

  const scheduleStartDisplayYmd =
    scheduleDate.trim() || job?.scheduled_date?.slice(0, 10) || "";
  const scheduleFinishDisplayYmd = useMemo(() => {
    if (isOneOffScheduleUi) return scheduleStartDisplayYmd;
    return (
      scheduleExpectedFinishDate.trim() ||
      job?.scheduled_finish_date?.slice(0, 10) ||
      scheduleStartDisplayYmd ||
      ""
    );
  }, [
    isOneOffScheduleUi,
    scheduleStartDisplayYmd,
    scheduleExpectedFinishDate,
    job?.scheduled_finish_date,
  ]);

  const canOpenQuickReschedule =
    job != null && job.status !== "cancelled" && job.status !== "deleted";

  const cczEligibleAddress = useMemo(
    () => Boolean(job) && !isHousekeepJobDetail && isLikelyCczAddress(job!.property_address),
    [job, isHousekeepJobDetail],
  );

  const effectiveCustomerInCcz = useMemo(
    () => effectiveInCczForAddress(job?.in_ccz, job?.property_address),
    [job?.in_ccz, job?.property_address],
  );

  const loadPayments = useCallback(async (jobId: string) => {
    setLoadingPayments(true);
    try {
      // Single query for all payment types — split client-side to halve round-trips.
      const all = await listJobPayments(jobId);
      setPartnerPayments(all.filter((p) => p.type === "partner"));
      setCustomerPayments(all.filter((p) => p.type === "customer_deposit" || p.type === "customer_final"));
    } catch {
      toast.error("Failed to load payments");
    } finally {
      setLoadingPayments(false);
    }
  }, []);

  const loadExtraHistory = useCallback(async (jobId: string) => {
    try {
      const rows = await listJobExtraEntries(jobId);
      if (rows.length === 0 && isJobExtraEntriesTableUnavailable()) return;
      setExtraHistory(extractExtraHistory(rows));
    } catch {
      setExtraHistory([]);
    }
  }, []);

  const loadJobInvoices = useCallback(async (j: Job) => {
    if (!j.reference?.trim()) {
      setJobInvoices([]);
      return;
    }
    setLoadingInvoices(true);
    try {
      let rows = await listInvoicesLinkedToJob(j.reference, j.invoice_id);
      if (rows.length === 0 && !j.invoice_id && !autoInvoiceEnsureRef.current.has(j.id)) {
        autoInvoiceEnsureRef.current.add(j.id);
        // O cliente deve preço + extras − promoção da Fixfy (mig 313).
        const amount = jobCustomerTotal(j);
        if (amount > 0.01) {
          try {
            const inv = await createOrAppendJobInvoice(j, {
              client_name: j.client_name ?? "Client",
              amount,
              status: "draft",
              invoice_kind: "final",
            });
            const updated = await updateJob(j.id, { invoice_id: inv.id });
            setJob(updated);
            rows = await listInvoicesLinkedToJob(updated.reference, updated.invoice_id);
          } catch {
            // Non-blocking fallback: user can still link manually from Job card.
          }
        }
      }
      setJobInvoices(rows);
    } catch {
      toast.error("Failed to load invoices");
      setJobInvoices([]);
    } finally {
      setLoadingInvoices(false);
    }
  }, []);

  const syncJobFinanceViaApi = useCallback(async (jobId: string) => {
    const res = await fetch(`/api/jobs/${jobId}/sync-finance`, { method: "POST" });
    const body = (await res.json().catch(() => ({}))) as {
      error?: string;
      job?: Job;
      selfBill?: SelfBill | null;
    };
    if (!res.ok) {
      throw new Error(body.error?.trim() || "Finance sync failed");
    }
    if (!body.job) throw new Error("Finance sync returned no job");
    return { job: body.job, selfBill: body.selfBill ?? null };
  }, []);

  const loadJobSelfBill = useCallback(async (j: Job, opts?: { syncTotals?: boolean }) => {
    /**
     * Job sem parceiro primário ainda pode ter documento: a visita 2 tem
     * parceiro próprio. Sair aqui escondia o self-bill dela.
     */
    if (!j.partner_id?.trim() && !j.reference?.trim()) {
      setJobSelfBill(null);
      setVisitSelfBills([]);
      return;
    }
    setLoadingSelfBill(true);
    try {
      let working = j;
      if (opts?.syncTotals !== false && working.partner_id?.trim()) {
        try {
          const synced = await syncJobFinanceViaApi(working.id);
          setJob(synced.job);
          working = synced.job;
          if (synced.selfBill) {
            // Não retorna aqui: o documento do parceiro da visita vem da
            // consulta lá embaixo, e sair antes deixava o card mostrando só o
            // do parceiro inicial.
            setJobSelfBill(synced.selfBill);
          }
        } catch (e) {
          toast.error(e instanceof Error ? e.message : "Self-bill sync failed");
          /* fall through — load last saved row */
        }
      }
      if (!working.self_bill_id?.trim() && !autoSelfBillEnsureRef.current.has(working.id)) {
        autoSelfBillEnsureRef.current.add(working.id);
        const gross = partnerSelfBillGrossAmount(working);
        if (gross > 0.01) {
          try {
            await ensureWeeklySelfBillForJob(working);
            const refreshed = await getJob(working.id);
            if (refreshed) {
              setJob(refreshed);
              working = refreshed;
            }
          } catch {
            // Non-blocking: use Link weekly self bill if auto-ensure fails.
          }
        }
      }
      const linked = working.reference?.trim()
        ? await listSelfBillsLinkedToJob(working.reference, working.self_bill_id ?? null).catch(() => [])
        : [];
      let primaryId = working.self_bill_id?.trim() || null;
      let primary = primaryId
        ? linked.find((b) => b.id === primaryId) ?? (await getSelfBill(primaryId))
        : null;
      /**
       * Documento do parceiro da V1 anulado (22/10/2026, JOB-9705: SB-14546 rejeitado
       * junto com um job de teste da mesma quinzena): o job fica fora de self-bill
       * vivo e não é pago. Religa uma vez ao documento aberto do parceiro na
       * quinzena, como já se faz quando o job não tem documento.
       */
      const chaveReligar = `${working.id}:dead:${primaryId ?? ""}`;
      if (primary && isDeadSelfBill(primary) && working.partner_id?.trim() && !autoSelfBillEnsureRef.current.has(chaveReligar)) {
        autoSelfBillEnsureRef.current.add(chaveReligar);
        try {
          const novo = await ensureWeeklySelfBillForJob(working);
          const refreshed = novo ? await getJob(working.id) : null;
          if (refreshed?.self_bill_id && refreshed.self_bill_id !== primaryId) {
            setJob(refreshed);
            working = refreshed;
            primaryId = refreshed.self_bill_id;
            primary = await getSelfBill(primaryId);
            toast.success(`Visit 1 linked to ${primary?.reference ?? "the partner's current self-bill"}`);
          }
        } catch {
          // Fica o aviso no painel: dá para tentar de novo pelo sync.
        }
      }
      setJobSelfBill(primary);
      setVisitSelfBills(linked.filter((b) => b.id !== primaryId));
    } catch {
      toast.error("Failed to load self-bill");
      setJobSelfBill(null);
      setVisitSelfBills([]);
    } finally {
      setLoadingSelfBill(false);
    }
  }, [syncJobFinanceViaApi]);

  const createDocumentAsDraft = useCallback(async (
    type: "invoice" | "selfbill",
    j: Job,
    opts?: { amount?: number; financeAnchorDate?: Date; dueDate?: string; selfBillIdHint?: string | null },
  ): Promise<string | null> => {
    if (type === "invoice") {
      if (j.invoice_id) return j.invoice_id;
      const amount = Math.max(0, Number(opts?.amount ?? 0));
      const inv = await createOrAppendJobInvoice(
        j,
        {
          client_name: j.client_name ?? "Client",
          amount,
          status: "draft",
          invoice_kind: "combined",
          collection_stage: "awaiting_final",
        },
        { financeAnchorDate: opts?.financeAnchorDate },
      );
      return inv.id;
    }
    if (opts?.selfBillIdHint) return opts.selfBillIdHint;
    if (j.self_bill_id) return j.self_bill_id;
    if (!j.partner_id?.trim()) return null;
    const selfBill = await createSelfBillFromJob(
      {
        id: j.id,
        reference: j.reference,
        partner_name: j.partner_name ?? "Unassigned",
        partner_cost: j.partner_cost,
        materials_cost: j.materials_cost,
      },
      { weekAnchorDate: opts?.financeAnchorDate },
    );
    return selfBill.id;
  }, []);

  const finalizeDocument = useCallback(async (
    type: "invoice" | "selfbill",
    documentId: string,
    payload: Record<string, unknown>,
  ): Promise<void> => {
    if (type === "invoice") {
      await updateInvoice(documentId, payload as Partial<Invoice>);
      return;
    }
    const patch: Partial<Pick<SelfBill, "status" | "due_date">> = {};
    if (typeof payload.status === "string") patch.status = payload.status as SelfBill["status"];
    if (typeof payload.due_date === "string" && payload.due_date.trim()) {
      patch.due_date = payload.due_date.trim().slice(0, 10);
    }
    if (Object.keys(patch).length > 0) {
      await updateSelfBill(documentId, patch);
    }
  }, []);

  const loadQuoteLineItems = useCallback(async (j: Job) => {
    if (!j.quote_id) {
      setQuoteLineItems([]);
      return;
    }
    try {
      const rows = await listQuoteLineItems(j.quote_id);
      setQuoteLineItems(rows);
    } catch {
      setQuoteLineItems([]);
    }
  }, []);

  const [refreshingJob, setRefreshingJob] = useState(false);
  const refreshJobFinance = useCallback(async () => {
    if (!id) return;
    setRefreshingJob(true);
    // O sync é o gesto de "tenta de novo": libera religar o documento anulado da V1.
    for (const k of [...autoSelfBillEnsureRef.current]) if (k.startsWith(`${id}:dead:`)) autoSelfBillEnsureRef.current.delete(k);
    try {
      let j = await getJob(id);
      if (!j) return;
      if (j.partner_id?.trim()) {
        try {
          const synced = await syncJobFinanceViaApi(j.id);
          j = synced.job;
          setJob(synced.job);
          if (synced.selfBill) setJobSelfBill(synced.selfBill);
        } catch (e) {
          toast.error(e instanceof Error ? e.message : "Self-bill sync failed");
        }
      } else {
        setJob(j);
      }
      await Promise.all([
        loadPayments(j.id),
        loadJobInvoices(j),
        loadQuoteLineItems(j),
        loadJobSelfBill(j, { syncTotals: false }),
        loadExtraHistory(j.id),
      ]);
    } catch {
      toast.error("Failed to refresh");
    } finally {
      setRefreshingJob(false);
    }
  }, [id, syncJobFinanceViaApi, loadPayments, loadJobInvoices, loadQuoteLineItems, loadJobSelfBill, loadExtraHistory]);

  const handleOpenRequestPaymentModal = useCallback(async (opts?: { initialPercent?: number; allowWithoutEmail?: boolean }) => {
    if (!job?.id?.trim()) return;
    const inv =
      (job.invoice_id ? jobInvoices.find((i) => i.id === job.invoice_id) : undefined) ??
      jobInvoices[0];
    if (!inv?.id) {
      toast.error("No invoice linked to this job yet.");
      return;
    }
    setRequestPaymentInitialPercent(opts?.initialPercent ?? 100);
    const result = await loadFinanceBillingContact(job.id.trim());
    if (result.ok) {
      setFinanceBillingContact(result.contact);
      setFinanceBillingLoadError(null);
    } else {
      setFinanceBillingContact(null);
      setFinanceBillingLoadError(result.error);
      // Copying a pay link needs no email, so "Partial amount" opens anyway;
      // only the send path is blocked (its button disables without a recipient).
      if (!opts?.allowWithoutEmail) {
        toast.error(result.error);
        return;
      }
    }
    if (result.ok) {
      const gate = canSendJobInvoiceEmail({
        invoice: inv,
        canIncludeInvoice: result.contact.canIncludeInvoice,
        documentEmail: result.contact.documentEmail,
        mode: result.contact.mode,
        loadError: null,
      });
      if (!gate.ok && !opts?.allowWithoutEmail) {
        toast.error(gate.reason);
        return;
      }
    }
    setRequestPaymentModalOpen(true);
  }, [job, jobInvoices, loadFinanceBillingContact]);

  const handleSendJobInvoiceEmail = useCallback(async (requestPercent: number) => {
    if (!job) return;
    const inv =
      (job.invoice_id ? jobInvoices.find((i) => i.id === job.invoice_id) : undefined) ??
      jobInvoices[0];
    if (!inv?.id) {
      toast.error("No invoice linked to this job yet.");
      return;
    }
    const jobId = job.id?.trim();
    if (!jobId) {
      toast.error("Job id missing.");
      return;
    }
    const fresh = await loadFinanceBillingContact(jobId);
    if (fresh.ok) {
      setFinanceBillingContact(fresh.contact);
      setFinanceBillingLoadError(null);
    } else {
      setFinanceBillingContact(null);
      setFinanceBillingLoadError(fresh.error);
    }
    const gate = canSendJobInvoiceEmail({
      invoice: inv,
      canIncludeInvoice: fresh.ok ? fresh.contact.canIncludeInvoice : true,
      documentEmail: fresh.ok ? fresh.contact.documentEmail : null,
      mode: fresh.ok ? fresh.contact.mode : undefined,
      loadError: fresh.ok ? null : fresh.error,
    });
    if (!gate.ok) {
      toast.error(gate.reason);
      return;
    }
    setSendingInvoiceEmail(true);
    try {
      const res = await fetch("/api/invoices/send-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          invoiceId: inv.id,
          requestPercent,
          jobId,
        }),
      });
      const data = (await res.json()) as { error?: string; to?: string };
      if (!res.ok) throw new Error(data.error ?? "Failed to send invoice");
      toast.success(data.to ? `Payment request sent to ${data.to}` : "Payment request sent");
      setRequestPaymentModalOpen(false);
      await loadJobInvoices(job);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to send invoice");
    } finally {
      setSendingInvoiceEmail(false);
    }
  }, [job, jobInvoices, loadFinanceBillingContact, loadJobInvoices]);

  const handleSendJobSelfBillEmail = useCallback(async () => {
    if (!job || !jobSelfBill?.id) return;
    const partnerEmail = partners.find((p) => p.id === job.partner_id)?.email ?? null;
    const gate = canSendJobSelfBillEmail({ selfBill: jobSelfBill, partnerEmail });
    if (!gate.ok) {
      toast.error(gate.reason);
      return;
    }
    setSendingSelfBillEmail(true);
    try {
      const res = await fetch("/api/self-bills/send-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ selfBillIds: [jobSelfBill.id] }),
      });
      const data = (await res.json()) as {
        sent?: number;
        skipped?: { reason: string }[];
        error?: string;
      };
      if (!res.ok) throw new Error(data.error ?? "Failed to send self-bill");
      if ((data.sent ?? 0) < 1) {
        const reason = data.skipped?.[0]?.reason ?? "Could not send self-bill";
        throw new Error(reason);
      }
      toast.success("Self-bill sent to partner");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to send self-bill");
    } finally {
      setSendingSelfBillEmail(false);
    }
  }, [job, jobSelfBill, partners]);

  const quoteLineBreakdown = useMemo(() => {
    if (!quoteLineItems.length) return null;
    const classify = (desc: string): "labour" | "materials" | "other" => {
      const d = desc.toLowerCase();
      if (/(labou?r|call.?out|install|fitting|hour|engineer|technician)/.test(d)) return "labour";
      if (/(material|part|supply|consumable|component)/.test(d)) return "materials";
      return "other";
    };
    const totals = { labour: 0, materials: 0, other: 0 };
    const lines = quoteLineItems.map((li) => {
      const qty = Number(li.quantity ?? 0);
      const unit = Number(li.unit_price ?? 0);
      const total = Math.round((Number(li.total ?? (qty * unit)) || 0) * 100) / 100;
      const kind = classify(li.description ?? "");
      totals[kind] += total;
      return { id: li.id, description: li.description, total, kind };
    });
    return { lines, totals };
  }, [quoteLineItems]);

  const handleStripeInvoiceSync = useCallback(
    async (inv: Invoice) => {
      if (!inv.stripe_payment_link_id) {
        toast.error("This invoice has no Stripe payment link yet — open it in Invoices to create one.");
        return;
      }
      setSyncingInvoiceId(inv.id);
      try {
        const res = await fetch("/api/stripe/check-status", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ invoiceId: inv.id, paymentLinkId: inv.stripe_payment_link_id }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Request failed");
        if (data.paymentStatus === "paid") {
          toast.success("Stripe payment confirmed — job deposit/final flags and payment lines updated.");
        } else {
          toast.info(`Stripe: ${data.paymentStatus ?? "unchanged"}`);
        }
        await refreshJobFinance();
      } catch (e) {
        toast.error(e instanceof Error ? e.message : "Sync failed");
      } finally {
        setSyncingInvoiceId(null);
      }
    },
    [refreshJobFinance]
  );

  useEffect(() => {
    if (!id) return;

    // Server shell already hydrated state from the bundle — skip exactly once.
    if (skipFirstFetchRef.current) {
      skipFirstFetchRef.current = false;
      return;
    }

    let cancelled = false;
    setLoading(true);
    (async () => {
      try {
        // Fast path: one RPC returns job + payments + invoice + self_bill
        // + line_items + reports + audit. Falls back to the legacy parallel
        // fetch if the RPC is missing.
        const bundle = await getJobDetailBundle(id);

        if (cancelled) return;

        if (bundle?.job) {
          setJob(bundle.job);
          const allPayments = (bundle.payments ?? []) as Array<{ type?: string }>;
          setPartnerPayments(
            allPayments.filter((p) => p.type === "partner") as JobPayment[],
          );
          setCustomerPayments(
            allPayments.filter(
              (p) => p.type === "customer_deposit" || p.type === "customer_final",
            ) as JobPayment[],
          );
        } else {
          // Legacy fallback
          const [j, allPayments] = await Promise.all([
            getJob(id),
            listJobPayments(id),
          ]);
          if (cancelled) return;
          setJob(j ?? null);
          setPartnerPayments(allPayments.filter((p) => p.type === "partner"));
          setCustomerPayments(
            allPayments.filter((p) => p.type === "customer_deposit" || p.type === "customer_final"),
          );
        }
      } catch {
        if (!cancelled) toast.error("Failed to load job");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [id]);

  useEffect(() => {
    if (!job?.id) {
      setExtraHistory([]);
      return;
    }
    void loadExtraHistory(job.id);
  }, [job?.id, loadExtraHistory]);

  useEffect(() => {
    const jobId = job?.id;
    if (!jobId) {
      setJobVisits([]);
      return;
    }
    let cancelled = false;
    void listJobVisits(jobId)
      .then((rows) => { if (!cancelled) setJobVisits(rows); })
      .catch(() => { if (!cancelled) setJobVisits([]); });
    return () => { cancelled = true; };
  }, [job?.id, visitsRefreshKey]);

  useEffect(() => {
    if (!job?.id || extraHistory.length === 0) return;
    const repairKey = `${job.id}:${job.materials_cost}:${job.extras_amount}:${extraHistory.length}`;
    if (materialsRepairAttemptedRef.current === repairKey) return;
    const patch =
      clientMaterialsMisallocationPatch(
        job,
        extraHistory.map((row) => ({
          side: row.side,
          extra_type: row.extraType,
          amount: row.amount,
          allocation: row.allocation,
        })),
      ) ??
      partnerMaterialsLedgerSyncPatch(
        job,
        extraHistory.map((row) => ({
          side: row.side,
          extra_type: row.extraType,
          amount: row.amount,
          allocation: row.allocation,
        })),
      );
    if (!patch) return;
    materialsRepairAttemptedRef.current = repairKey;
    let cancelled = false;
    void (async () => {
      try {
        const updated = await updateJob(job.id, patch);
        if (cancelled) return;
        setJob(updated);
        void loadJobInvoices(updated);
        void loadJobSelfBill(updated);
      } catch {
        materialsRepairAttemptedRef.current = null;
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [job, extraHistory, loadJobInvoices, loadJobSelfBill]);

  useEffect(() => {
    if (!job?.id) {
      setAppJobReports([]);
      return;
    }
    let cancelled = false;
    setLoadingAppJobReports(true);
    (async () => {
      try {
        const rows = await listAppJobReports(job.id);
        if (!cancelled) setAppJobReports(rows);
      } catch {
        if (!cancelled) setAppJobReports([]);
      } finally {
        if (!cancelled) setLoadingAppJobReports(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [job?.id, job?.updated_at]);

  useEffect(() => {
    setExpandedInvoiceIds(new Set());
    setInvoiceDueDateDrafts({});
  }, [job?.id]);

  const saveInvoiceDueDate = useCallback(
    async (inv: Invoice, draftValue: string) => {
      if (!job) return;
      const trimmed = draftValue.trim();
      if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
        toast.error("Enter a valid due date");
        return;
      }
      const prev = inv.due_date ? String(inv.due_date).slice(0, 10) : "";
      if (trimmed === prev) return;
      setSavingInvoiceDueDateId(inv.id);
      try {
        await updateInvoice(inv.id, { due_date: trimmed });
        setInvoiceDueDateDrafts((d) => {
          const next = { ...d };
          delete next[inv.id];
          return next;
        });
        await loadJobInvoices(job);
        toast.success("Due date updated");
      } catch {
        toast.error("Failed to update due date");
      } finally {
        setSavingInvoiceDueDateId(null);
      }
    },
    [job, loadJobInvoices],
  );

  useEffect(() => {
    if (!job?.reference?.trim()) {
      setJobInvoices([]);
      return;
    }
    void loadJobInvoices(job);
  }, [job?.id, job?.reference, job?.invoice_id, job?.updated_at, loadJobInvoices]);

  useEffect(() => {
    if (!job) {
      setJobSelfBill(null);
      return;
    }
    void loadJobSelfBill(job);
  }, [job?.id, job?.self_bill_id, job?.partner_id, job?.updated_at, loadJobSelfBill]);

  useEffect(() => {
    if (job?.scheduled_start_at) {
      const { ymd, hm } = utcIsoToUkWallClock(job.scheduled_start_at);
      setScheduleDate(ymd);
      let time = hm;
      let wm = "";
      if (job.scheduled_end_at) {
        const startMs = new Date(job.scheduled_start_at).getTime();
        const endMs = new Date(job.scheduled_end_at).getTime();
        wm = snapArrivalWindowMinutes(startMs, endMs);
      }
      const oneOffSlots =
        !(job.recurrence_series_id && !job.recurrence_detached_at) &&
        (job.job_kind ?? "one_off") === "one_off";
      if (oneOffSlots && time && wm) {
        const canon = canonicalArrivalSlotValues(time, wm);
        time = canon.from;
        wm = canon.mins;
      }
      setScheduleTime(time);
      setScheduleWindowMins(wm);
    } else if (job?.scheduled_date) {
      setScheduleDate(job.scheduled_date);
      const oneOff =
        !(job.recurrence_series_id && !job.recurrence_detached_at) &&
        (job.job_kind ?? "one_off") === "one_off";
      if (oneOff) {
        setScheduleTime("09:00");
        setScheduleWindowMins("180");
      } else {
        setScheduleTime("");
        setScheduleWindowMins("");
      }
    } else {
      setScheduleDate("");
      setScheduleTime("");
      setScheduleWindowMins("");
    }
    const oneOffFinish =
      !(job?.recurrence_series_id && !job?.recurrence_detached_at) &&
      (job?.job_kind ?? "one_off") === "one_off";
    setScheduleExpectedFinishDate(
      oneOffFinish
        ? ""
        : job?.scheduled_finish_date?.slice(0, 10) ?? job?.scheduled_date?.slice(0, 10) ?? "",
    );
  }, [
    job?.id,
    job?.job_kind,
    job?.recurrence_series_id,
    job?.recurrence_detached_at,
    job?.scheduled_start_at,
    job?.scheduled_end_at,
    job?.scheduled_date,
    job?.scheduled_finish_date,
  ]);

  useEffect(() => {
    if (!job) {
      setPropertyEdit(null);
      setUnlinkedAddressDraft("");
      return;
    }
    if (job.client_id) {
      setPropertyEdit({
        client_id: job.client_id,
        client_address_id: job.client_address_id,
        client_name: job.client_name,
        client_email: undefined,
        property_address: job.property_address,
      });
      setUnlinkedAddressDraft("");
    } else {
      setPropertyEdit(null);
      setUnlinkedAddressDraft(job.property_address ?? "");
    }
  }, [job?.id, job?.client_id, job?.client_address_id, job?.client_name, job?.property_address]);

  useEffect(() => {
    let cancelled = false;
    const cid = job?.client_id?.trim();
    if (!cid) {
      setJobHeaderAccount(null);
      setJobHeaderContact(null);
      setJobHeaderLinkedClient(null);
      setJobSourceAccountId(null);
      return;
    }
    void (async () => {
      try {
        const c = await getClient(cid);
        if (cancelled) return;
        if (!c) {
          setJobHeaderAccount(null);
          setJobHeaderContact(null);
          setJobHeaderLinkedClient(null);
          setJobSourceAccountId(null);
          return;
        }
        const phone = c.phone?.trim() || "";
        const email = c.email?.trim() || "";
        setJobHeaderContact(phone || email ? { phone: phone || undefined, email: email || undefined } : null);
        setJobHeaderLinkedClient({ id: c.id, full_name: c.full_name?.trim() || "" });
        const sid = c.source_account_id?.trim();
        setJobSourceAccountId(sid || null);
        if (!sid) {
          setJobHeaderAccount(null);
          return;
        }
        const acc = await getAccount(sid);
        if (cancelled || !acc) {
          if (!cancelled) setJobHeaderAccount(null);
          return;
        }
        const label = (acc.company_name?.trim() || acc.contact_name?.trim() || "").trim();
        const logoUrl = acc.logo_url?.trim() || null;
        if (!cancelled) {
          setJobHeaderAccount(label || logoUrl ? { label: label || "—", logoUrl } : null);
        }
      } catch {
        if (!cancelled) {
          setJobHeaderAccount(null);
          setJobHeaderContact(null);
          setJobHeaderLinkedClient(null);
          setJobSourceAccountId(null);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [job?.client_id, job?.updated_at]);

  useEffect(() => {
    if (!canManageJobs) return;
    listAssignableUsers().then(setAssignableUsers).catch(() => {});
  }, [canManageJobs]);

  useEffect(() => {
    if (!partnerModalOpen || !job) return;
    const a = inputsDaAgendaDoJob(job, isOneOffScheduleUi);
    setPaDate(a.date);
    setPaTime(a.time);
    setPaWindowMins(a.windowMins);
    setPaFinish(a.finish);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [partnerModalOpen]);

  useEffect(() => {
    if (!partnerModalOpen) return;
    setLoadingPartners(true);
    listPartners({ pageSize: 200, status: "active" })
      .then((r) => setPartners(r.data ?? []))
      .catch(() => {
        setPartners([]);
        toast.error("Failed to load partners");
      })
      .finally(() => setLoadingPartners(false));
    if (catalogServicesJobType.length === 0) {
      setLoadingJobTypeCatalog(true);
      listCatalogServicesForPicker()
        .then(setCatalogServicesJobType)
        .catch(() => {
          setCatalogServicesJobType([]);
        })
        .finally(() => setLoadingJobTypeCatalog(false));
    }
  }, [partnerModalOpen]);

  useEffect(() => {
    if (!quickRescheduleOpen) return;
    setLoadingPartners(true);
    listPartners({ pageSize: 200, status: "active" })
      .then((r) => setPartners(r.data ?? []))
      .catch(() => {
        setPartners([]);
        toast.error("Failed to load partners");
      })
      .finally(() => setLoadingPartners(false));
    if (catalogServicesJobType.length === 0) {
      setLoadingJobTypeCatalog(true);
      listCatalogServicesForPicker()
        .then(setCatalogServicesJobType)
        .catch(() => {
          setCatalogServicesJobType([]);
          toast.error("Failed to load services catalog");
        })
        .finally(() => setLoadingJobTypeCatalog(false));
    }
  }, [quickRescheduleOpen]);

  useEffect(() => {
    if (!jobTypeEditOpen) return;
    setLoadingJobTypeCatalog(true);
    listCatalogServicesForPicker()
      .then(setCatalogServicesJobType)
      .catch(() => {
        setCatalogServicesJobType([]);
        toast.error("Failed to load services catalog");
      })
      .finally(() => setLoadingJobTypeCatalog(false));
  }, [jobTypeEditOpen]);

  useEffect(() => {
    if (!job) return;
    setSelectedPartnerId(job.partner_id ?? "");
  }, [job?.id, job?.partner_id]);

  useEffect(() => {
    if (!partnerModalOpen || !job) return;
    setPartnerAssignRateType(job.job_type === "hourly" ? "hourly" : "fixed");
    setPartnerAssignServiceId(job.catalog_service_id ?? "");
    setPartnerAssignPresetId(job.catalog_pricing_preset_id ?? "");
    partnerAssignApplyResolvedRef.current = false;
    partnerAssignEmptyFillKeyRef.current = null;
    const existingPartnerExtras = Math.max(0, Number(job.partner_extras_amount ?? 0));
    const existingMaterials = Math.max(0, Number(job.materials_cost ?? 0));
    setPartnerAssignFixedCost(
      String(Math.max(0, Number(job.partner_cost ?? 0) - existingPartnerExtras)),
    );
    setPartnerAssignFixedClientPrice(String(Math.max(0, Number(job.client_price ?? 0))));
    if (job.job_type === "hourly") {
      setPartnerAssignBilledHours(String(resolveInitialBilledHours(job.billed_hours)));
      setPartnerAssignClientHourlyRate(String(Math.max(0, Number(job.hourly_client_rate) || 0)));
      setPartnerAssignPartnerHourlyRate(String(Math.max(0, Number(job.hourly_partner_rate) || 0)));
    } else {
      setPartnerAssignBilledHours("1");
      setPartnerAssignClientHourlyRate("");
      setPartnerAssignPartnerHourlyRate("");
    }
    const cczDefault = job.in_ccz && accessFees.cczFeeGbp > 0 ? String(accessFees.cczFeeGbp) : "";
    const parkingDefault = job.has_free_parking === false && accessFees.parkingFeeGbp > 0 ? String(accessFees.parkingFeeGbp) : "";
    setPartnerAssignExtraInputs({
      extra: existingPartnerExtras > 0 ? String(existingPartnerExtras) : "",
      ccz: cczDefault,
      parking: parkingDefault,
      materials: existingMaterials > 0 ? String(existingMaterials) : "",
    });
    setPartnerAssignShowCashExtras(existingPartnerExtras > 0 || existingMaterials > 0);
  }, [
    partnerModalOpen,
    job?.id,
    job?.job_type,
    job?.catalog_service_id,
    job?.catalog_pricing_preset_id,
    job?.billed_hours,
    job?.hourly_client_rate,
    job?.hourly_partner_rate,
    job?.partner_cost,
    job?.client_price,
    job?.partner_extras_amount,
    job?.materials_cost,
    job?.in_ccz,
    job?.has_free_parking,
    accessFees.cczFeeGbp,
    accessFees.parkingFeeGbp,
  ]);

  useEffect(() => {
    if (!partnerPickerOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (partnerPickerRef.current && !partnerPickerRef.current.contains(e.target as Node)) {
        setPartnerPickerOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, [partnerPickerOpen]);

  useEffect(() => {
    if (!partnerModalOpen) setPartnerPickerSearch("");
  }, [partnerModalOpen]);

  useEffect(() => {
    if (!partnerPickerOpen) return;
    queueMicrotask(() => partnerPickerSearchInputRef.current?.focus());
  }, [partnerPickerOpen]);

  const partnersFilteredForPicker = useMemo(() => {
    const jobTypeNormalized = (normalizeTypeOfWork(job?.title ?? "") || job?.title || "").trim().toLowerCase();
    const jobTypeTokens = jobTypeNormalized
      .split(/[\s/-]+/)
      .map((t) => t.trim())
      .filter((t) => t.length >= 4);
    const isMatchForJob = (p: Partner) => {
      if (!jobTypeNormalized) return false;
      const trade = (p.trade ?? "").toLowerCase();
      const tradesFlat = (p.trades ?? [])
        .filter((t): t is string => typeof t === "string")
        .join(" ")
        .toLowerCase();
      const haystack = `${trade} ${tradesFlat}`.trim();
      if (!haystack) return false;
      if (
        haystack.includes(jobTypeNormalized) ||
        jobTypeNormalized.includes(trade) ||
        (trade && trade.includes(jobTypeNormalized))
      ) {
        return true;
      }
      return jobTypeTokens.some((token) => haystack.includes(token));
    };
    const q = partnerPickerSearch.trim().toLowerCase();
    const eligible = partners.filter((p) => {
      if (!isPartnerEligibleForWork(p)) return false;
      if (!job) return true;
      return partnerCoversJob(p, {
        postcode: extractUkPostcode(job.property_address),
        latitude: job.latitude ?? null,
        longitude: job.longitude ?? null,
      });
    });
    const filtered = !q
      ? eligible
      : eligible.filter((p) => {
      const name = (p.company_name ?? p.contact_name ?? "").toLowerCase();
      const trade = (p.trade ?? "").toLowerCase();
      const loc = (p.location ?? "").toLowerCase();
      const tradesFlat = (p.trades ?? []).filter((t): t is string => typeof t === "string").join(" ").toLowerCase();
      return name.includes(q) || trade.includes(q) || loc.includes(q) || tradesFlat.includes(q);
    });
    return filtered
      .map((p) => ({ partner: p, matched: isMatchForJob(p) }))
      .sort((a, b) => {
        if (a.matched !== b.matched) return a.matched ? -1 : 1;
        const an = (a.partner.company_name ?? a.partner.contact_name ?? "").toLowerCase();
        const bn = (b.partner.company_name ?? b.partner.contact_name ?? "").toLowerCase();
        return an.localeCompare(bn);
      });
  }, [partners, partnerPickerSearch, job?.title]);

  const partnerAssignService = useMemo(
    () => catalogServicesJobType.find((s) => s.id === partnerAssignServiceId) ?? null,
    [catalogServicesJobType, partnerAssignServiceId],
  );
  const partnerAssignPresetOptions = useMemo(
    () =>
      partnerAssignService
        ? sortPricingPresetsDisplay(parsePricingPresets(partnerAssignService.pricing_presets))
        : [],
    [partnerAssignService],
  );
  /**
   * Bands por modo (dono, 24/08): Half Day e Daily Rate são presets FIXED no
   * catálogo (fixed_price + partner_cost) e moram no braço Fixed; o braço
   * Hourly só oferece bands hourly. Antes tudo aparecia no Hourly.
   */
  const partnerAssignHourlyPresetOptions = useMemo(
    () => partnerAssignPresetOptions.filter((b) => b.pricing_mode !== "fixed"),
    [partnerAssignPresetOptions],
  );
  const partnerAssignFixedPresetOptions = useMemo(
    () => partnerAssignPresetOptions.filter((b) => b.pricing_mode === "fixed"),
    [partnerAssignPresetOptions],
  );
  const applyPartnerAssignHourlyFromCatalog = useCallback(
    (service: CatalogService, presetId?: string | null) => {
      const next = hourlyRatesFromCatalogService(service, presetId);
      setPartnerAssignServiceId(service.id);
      setPartnerAssignPresetId(next.presetId);
      setPartnerAssignClientHourlyRate(next.clientRate > 0 ? String(next.clientRate) : "");
      setPartnerAssignPartnerHourlyRate(next.partnerRate > 0 ? String(next.partnerRate) : "");
      setPartnerAssignBilledHours(String(next.billedHours));
      partnerAssignApplyResolvedRef.current = true;
    },
    [],
  );
  const { pricing: partnerAssignResolvedPricing } = useResolvedJobPricing({
    accountId: partnerModalOpen ? jobSourceAccountId : null,
    partnerId: partnerModalOpen ? selectedPartnerId : null,
    catalogServiceId:
      partnerModalOpen && partnerAssignRateType === "hourly" ? partnerAssignServiceId : null,
    pricingPresetId: partnerAssignPresetId,
  });
  useEffect(() => {
    if (!partnerModalOpen || partnerAssignRateType !== "hourly") return;
    if (!partnerAssignApplyResolvedRef.current || !partnerAssignResolvedPricing) return;
    if (partnerAssignApplyResolvedRef.current === "partner") {
      const p = partnerAssignResolvedPricing.partner;
      if (p.hourly_partner_rate_source === "custom" && p.hourly_partner_rate != null && p.hourly_partner_rate > 0) {
        setPartnerAssignPartnerHourlyRate(String(p.hourly_partner_rate));
      }
      partnerAssignApplyResolvedRef.current = false;
      return;
    }
    const client = partnerAssignResolvedPricing.client.hourly_rate;
    const partner = partnerAssignResolvedPricing.partner.hourly_partner_rate;
    const hours = partnerAssignResolvedPricing.client.default_hours;
    if (client != null && client > 0) setPartnerAssignClientHourlyRate(String(client));
    if (partner != null && partner > 0) setPartnerAssignPartnerHourlyRate(String(partner));
    if (hours != null && hours > 0) {
      setPartnerAssignBilledHours(String(Math.max(0.25, hours)));
    }
    partnerAssignApplyResolvedRef.current = false;
  }, [partnerAssignResolvedPricing, partnerModalOpen, partnerAssignRateType]);

  useEffect(() => {
    if (!partnerModalOpen || partnerAssignRateType !== "hourly") return;
    if (!partnerAssignService) return;
    const hasRates =
      (Number(partnerAssignClientHourlyRate) || 0) > 0 ||
      (Number(partnerAssignPartnerHourlyRate) || 0) > 0;
    if (hasRates) return;
    const fillKey = `${partnerAssignService.id}:${partnerAssignPresetId || ""}`;
    if (partnerAssignEmptyFillKeyRef.current === fillKey) return;
    partnerAssignEmptyFillKeyRef.current = fillKey;
    applyPartnerAssignHourlyFromCatalog(partnerAssignService, partnerAssignPresetId || null);
  }, [
    partnerModalOpen,
    partnerAssignRateType,
    partnerAssignService,
    partnerAssignClientHourlyRate,
    partnerAssignPartnerHourlyRate,
    partnerAssignPresetId,
    applyPartnerAssignHourlyFromCatalog,
  ]);

  const partnerAssignHourlyPreview = useMemo(() => {
    const billedHours = Math.max(0.5, Number(partnerAssignBilledHours) || 0);
    const clientRate = Math.max(0, Number(partnerAssignClientHourlyRate) || 0);
    const partnerRate = Math.max(0, Number(partnerAssignPartnerHourlyRate) || 0);
    if (clientRate <= 0 && partnerRate <= 0) return null;
    return {
      billedHours,
      clientTotal: Math.round(clientRate * billedHours * 100) / 100,
      partnerTotal: Math.round(partnerRate * billedHours * 100) / 100,
    };
  }, [partnerAssignBilledHours, partnerAssignClientHourlyRate, partnerAssignPartnerHourlyRate]);
  const partnerAssignExtraBreakdown = useMemo(() => {
    const toAmount = (v: string) => Math.round(Math.max(0, Number(v) || 0) * 100) / 100;
    return {
      extra: toAmount(partnerAssignExtraInputs.extra),
      ccz: toAmount(partnerAssignExtraInputs.ccz),
      parking: toAmount(partnerAssignExtraInputs.parking),
      materials: toAmount(partnerAssignExtraInputs.materials),
    };
  }, [partnerAssignExtraInputs]);
  const partnerAssignExtrasTotal = useMemo(
    () =>
      Math.round(
        (partnerAssignExtraBreakdown.extra +
          partnerAssignExtraBreakdown.ccz +
          partnerAssignExtraBreakdown.parking) *
          100,
      ) / 100,
    [partnerAssignExtraBreakdown],
  );
  const partnerAssignMaterialsTotal = useMemo(
    () => Math.round(partnerAssignExtraBreakdown.materials * 100) / 100,
    [partnerAssignExtraBreakdown],
  );
  const partnerAssignBaseCost = useMemo(() => {
    if (partnerAssignRateType === "hourly") {
      return Math.round(Math.max(0, Number(partnerAssignHourlyPreview?.partnerTotal ?? 0)) * 100) / 100;
    }
    return Math.round(Math.max(0, Number(partnerAssignFixedCost) || 0) * 100) / 100;
  }, [partnerAssignRateType, partnerAssignHourlyPreview, partnerAssignFixedCost]);
  const partnerAssignTotal = useMemo(
    () => Math.round((partnerAssignBaseCost + partnerAssignExtrasTotal + partnerAssignMaterialsTotal) * 100) / 100,
    [partnerAssignBaseCost, partnerAssignExtrasTotal, partnerAssignMaterialsTotal],
  );
  // Custo de parceiro zero é válido e acontece: job feito em casa, cortesia,
  // retorno de garantia, ou valor ainda não acordado com quem vai executar. O
  // que não pode ser zero é o preço do cliente, que é a receita. Exigir custo
  // acima de zero só desabilitava o botão sem dizer por quê, e a saída era
  // inventar um número que depois virava margem errada no relatório.
  // Picking "Unassigned" on a job that has a partner is an action (remove the
  // partner), not a missing field — the confirm button must stay live for it.
  // Allowed on the statuses where clearing the partner flips the job back to
  // Unassigned, plus paused/stale rows where the status simply stays put.
  const partnerAssignIsUnassign =
    !selectedPartnerId &&
    !!job &&
    jobHasPartnerSet(job) &&
    (JOB_STATUSES_UNASSIGN_WHEN_PARTNER_CLEARED.includes(job.status) ||
      job.status === "on_hold" ||
      job.status === "unassigned");
  /**
   * Picking the partner is enough on a fixed-price job. Zero is a real answer:
   * a return visit to finish work already paid for is worth nothing new to
   * either side, and the old gate refused to assign anyone until someone typed
   * a price that would then have to be corrected back to zero.
   *
   * Hourly still needs its service and rate, because those are what the totals
   * are computed from — without them there is no number at all, not a zero.
   */
  const partnerAssignCanConfirm =
    partnerAssignIsUnassign ||
    (!!selectedPartnerId &&
      !!paDate.trim() &&
      (partnerAssignRateType === "hourly"
        ? !!partnerAssignServiceId &&
          Math.max(0.5, Number(partnerAssignBilledHours) || 0) > 0 &&
          Math.max(0, Number(partnerAssignClientHourlyRate) || 0) > 0
        : true));

  useEffect(() => {
    if (!job) return;
    const r2 = (v: unknown) => String(Math.round(Number(v ?? 0) * 100) / 100);
    setFinForm({
      client_price: r2(job.client_price),
      extras_amount: r2(job.extras_amount),
      partner_cost: r2(job.partner_cost),
      materials_cost: r2(job.materials_cost),
      partner_agreed_value: r2(job.partner_agreed_value),
      customer_deposit: r2(job.customer_deposit),
      customer_final_payment: r2(job.customer_final_payment),
    });
  }, [job?.id, job?.updated_at]);

  useEffect(() => {
    if (!job) return;
    setScopeDraft(job.scope ?? "");
    setScopeEditing(false);
    setScopeExpanded(false);
  }, [job?.id, job?.scope]);

  const scopeReadText = (scopeDraft.trim() || job?.scope?.trim() || "").trim();
  const scopeIsLong = useMemo(() => scopeTextNeedsCollapse(scopeReadText), [scopeReadText]);
  useEffect(() => {
    if (!scopeIsLong) setScopeExpanded(false);
  }, [scopeIsLong]);

  useEffect(() => {
    if (!job?.id) {
      setPrevJobNavId(null);
      setNextJobNavId(null);
      return;
    }
    setPrevJobNavId(getAdjacentJobId(job.id, "prev"));
    setNextJobNavId(getAdjacentJobId(job.id, "next"));
  }, [job?.id]);

  const goToPreviousJob = useCallback(() => {
    if (!prevJobNavId) {
      toast.message("Open jobs from the Jobs list to jump to the previous one.");
      return;
    }
    router.push(`/jobs/${prevJobNavId}`);
  }, [prevJobNavId, router]);

  const goToNextJob = useCallback(() => {
    if (!nextJobNavId) {
      toast.message("Open jobs from the Jobs list to jump to the next one.");
      return;
    }
    router.push(`/jobs/${nextJobNavId}`);
  }, [nextJobNavId, router]);

  useEffect(() => {
    if (!job) return;
    setAdditionalNotesDraft(job.additional_notes ?? "");
    setAdditionalNotesEditing(false);
  }, [job?.id, job?.additional_notes]);

  useEffect(() => {
    if (!canManageJobs && detailTab === 5) {
      setDetailTab(0);
    }
  }, [canManageJobs, detailTab]);

  /** Sem reclamação não há aba 6; se o estado ficou nela, volta pro começo. */
  useEffect(() => {
    if (detailTab === 6 && !temReclamacao) {
      setDetailTab(0);
    }
  }, [detailTab, temReclamacao]);

  /** Jobs in Final checks default to the Reports tab (office usually opens the card to review reports). */
  useEffect(() => {
    if (!job?.id) return;
    if (detailTabInitialisedForJobRef.current === job.id) return;
    detailTabInitialisedForJobRef.current = job.id;
    /**
     * Job parado por reclamação abre NA reclamação.
     * É a única coisa que importa naquele card enquanto ele estiver em hold, e
     * o escritório não deveria ter que procurar a aba para descobrir o que
     * aconteceu.
     */
    if (jobOnHoldPorReclamacao(job)) setDetailTab(6);
    else if (job.status === "final_check") setDetailTab(3);
  }, [job?.id, job?.status]);

  useEffect(() => {
    if (!job) return;
    setReportLinkDraft(job.report_link ?? "");
    setReportLinkEditing(false);
  }, [job?.id, job?.report_link]);

  const additionalNotesReadText = (additionalNotesDraft.trim() || job?.additional_notes?.trim() || "").trim();
  const reportLinkReadRaw = (reportLinkDraft.trim() || job?.report_link?.trim() || "").trim();
  const reportLinkReadHref = jobReportLinkHref(reportLinkReadRaw || null);

  const handleJobUpdate = useCallback(async (
    jobId: string,
    updates: Partial<Job>,
    opts?: { notifyPartner?: boolean; silent?: boolean; skipSelfBillSync?: boolean },
  ): Promise<Job | undefined> => {
    const current = jobRef.current;
    try {
      let payload: Partial<Job> = { ...updates };
      let didAutoFinalCheck = false;
      if (current && current.id === jobId) {
        const merged = { ...current, ...updates } as Job;
        const touchesMargin =
          updates.client_price !== undefined ||
          updates.partner_cost !== undefined ||
          updates.materials_cost !== undefined ||
          updates.extras_amount !== undefined;
        if (touchesMargin) {
          const derived = deriveStoredJobFinancials(merged);
          payload = { ...payload, ...derived };
        }
      }
      if (current && current.id === jobId && updates.partner_id != null && updates.partner_id !== "") {
        const mergedForGate = { ...current, ...payload } as Job;
        const block = getPartnerAssignmentBlockReason(mergedForGate);
        if (block) {
          toast.error(block);
          return undefined;
        }
      }
      if (current && current.id === jobId) {
        const mergedFull = { ...current, ...payload } as Job;
        if (shouldAutoAdvanceToFinalCheckAfterMerge(mergedFull, updates, current.status)) {
          didAutoFinalCheck = true;
          payload = {
            ...payload,
            status: "final_check",
            ...statusChangePartnerTimerPatch(mergedFull, "final_check"),
            ...statusChangeOfficeTimerPatch(mergedFull, "final_check"),
          };
        }
      }
      const updated = await updateJob(jobId, payload, { skipSelfBillSync: opts?.skipSelfBillSync });
      setJob(updated);
      if (didAutoFinalCheck) {
        toast.success("All reports validated — job moved to Final review.");
        void logAudit({
          entityType: "job",
          entityId: jobId,
          entityRef: updated.reference,
          action: "status_changed",
          fieldName: "status",
          oldValue: current?.status,
          newValue: "final_check",
          userId: profile?.id,
          userName: profile?.full_name,
        }).catch(() => {});
        if (updated.partner_id) {
          const statusLabel = statusConfig.final_check?.label ?? "Final review";
          notifyAssignedPartnerAboutJob({
            partnerId: updated.partner_id,
            job: updated,
            kind: "job_status_changed",
            statusLabel,
          });
          void notifyPartnerJobChange({
            jobId: updated.id,
            jobReference: updated.reference,
            kind: "status_changed",
            newStatusLabel: statusLabel,
            skipPush: true,
          });
        }
      } else if (!opts?.silent) {
        toast.success("Job updated");
      }

      const wantNotify =
        opts?.notifyPartner !== false &&
        !didAutoFinalCheck &&
        shouldNotifyPartnerForJobPatch(updates);
      if (wantNotify) {
        const prevPid = current?.id === jobId ? (current.partner_id ?? null) : null;
        const newPid = updated.partner_id ?? null;
        const partnerKeyTouched = updates.partner_id !== undefined;
        const SCHEDULE_KEYS = ["scheduled_date", "scheduled_start_at", "scheduled_end_at", "scheduled_finish_date"] as const;
        const scheduleChanged = SCHEDULE_KEYS.some(
          (k) => k in updates && (current?.[k] ?? null) !== (updated[k] ?? null),
        );
        if (partnerKeyTouched && prevPid && prevPid !== newPid) {
          // Do lado de quem sai, unassign e swap são a mesma notícia: "o job
          // foi cancelado" — sem motivo (dono, 24/08). O que acontece com o
          // job depois (outro parceiro, vitrine) não é assunto dele.
          notifyAssignedPartnerAboutJob({
            partnerId: prevPid,
            job: updated,
            kind: "job_cancelled_by_office",
          });
          void notifyPartnerJobChange({
            jobId: updated.id,
            jobReference: updated.reference,
            kind: "cancelled",
            newStatusLabel: "Cancelled",
            skipPush: true,
            silent: true,
            targetPartnerId: prevPid,
          });
        }
        if (newPid) {
          const assignedFresh = Boolean(partnerKeyTouched && newPid !== prevPid);
          notifyAssignedPartnerAboutJob({
            partnerId: newPid,
            job: updated,
            kind: assignedFresh ? "job_assigned" : "job_updated",
          });
          // Zendesk side conversation: only on FRESH assignment to this partner.
          // No-op server-side when the job didn't come from Zendesk.
          if (assignedFresh) {
            void notifyPartnerJobChange({
              jobId,
              jobReference: updated.reference,
              kind: "assigned",
              skipPush: true, // notifyAssignedPartnerAboutJob already pushed
            });
          } else {
            // Real reschedule (date/time changed without changing the partner):
            // rescheduled email + push to the partner.
            if (scheduleChanged) {
              void notifyPartnerJobChange({
                jobId,
                jobReference: updated.reference,
                kind: "rescheduled",
                oldDateLine: (current && formatJobScheduleLine(current)) || "Previously scheduled",
                oldTimeLine: null,
                newDateLine: formatJobScheduleLine(updated) || "New schedule",
                newTimeLine: null,
                skipPush: true, // notifyAssignedPartnerAboutJob already pushed
              });
            }
          }
        }
        // Remarcação só vira e-mail com parceiro alocado (dono, 10/11/2026):
        // sem parceiro o job ainda é rascunho nosso e a data troca por dentro.
        // Com parceiro, cliente (ou conta) e parceiro recebem os dois.
        if (scheduleChanged && newPid) {
          void notifyClientReschedule({
            jobId,
            oldDateLine: (current && formatJobScheduleLine(current)) || "Previously scheduled",
            newDateLine: formatJobScheduleLine(updated) || "New schedule",
          });
        }
      }
      return updated;
    } catch (err) {
      if (opts?.silent) throw err;
      toast.error(err instanceof Error ? err.message : "Failed to update");
      return undefined;
    }
  }, [profile?.id, profile?.full_name]);

  const handleResendPartnerEmail = useCallback(async () => {
    if (!job?.partner_id?.trim()) return;
    setResendingPartnerEmail(true);
    try {
      await notifyPartnerJobChange({
        jobId: job.id,
        jobReference: job.reference,
        kind: "assigned",
      });
    } finally {
      setResendingPartnerEmail(false);
    }
  }, [job?.id, job?.partner_id, job?.reference]);

  const handleQuickUnassignPartner = useCallback(async () => {
    if (!job?.partner_id?.trim()) return;
    const returnsToUnassigned = JOB_STATUSES_UNASSIGN_WHEN_PARTNER_CLEARED.includes(job.status);
    if (!returnsToUnassigned && job.status !== "on_hold" && job.status !== "unassigned") {
      toast.error(
        "Can't remove the partner at this stage. Move the job back a step first, or swap the partner instead.",
      );
      setSelectedPartnerId("");
      setPartnerModalOpen(true);
      return;
    }
    if (
      typeof window !== "undefined" &&
      !window.confirm(
        returnsToUnassigned
          ? "Remove this partner? The job will return to Unassigned."
          : "Remove this partner from the job?",
      )
    ) {
      return;
    }
    setSigningOffPartner(true);
    try {
      const updated = await handleJobUpdate(
        job.id,
        { partner_id: null, partner_name: null, partner_ids: [] },
        { silent: true },
      );
      if (updated) {
        toast.success(
          returnsToUnassigned ? "Partner removed. Job is back to Unassigned." : "Partner removed.",
        );
      }
    } finally {
      setSigningOffPartner(false);
    }
  }, [job?.id, job?.partner_id, job?.status, handleJobUpdate]);

  /**
   * Pergunta antes de disparar o Auto assign, dizendo para QUANTOS parceiros
   * vai. O push e o e-mail saem de verdade e não voltam, e até aqui o número
   * do disparo só aparecia depois, no toast. O dry run (GET) roda o mesmo
   * casamento sem escrever nada, então a pergunta pode ser feita antes de o
   * job ser tocado. `false` = não segue.
   */
  const confirmAutoAssignBroadcast = useCallback(async (jobId: string, jobReference: string): Promise<boolean> => {
    const res = await fetch(`/api/jobs/${encodeURIComponent(jobId)}/dispatch-auto-assign-invites`);
    const preview = (await res.json().catch(() => null)) as {
      ok?: boolean;
      partnerCount?: number;
      partnerNames?: string[];
      alreadyInvited?: boolean;
      error?: string;
    } | null;
    if (!res.ok || !preview?.ok) {
      toast.error(preview?.error ?? "Could not check which partners match this job");
      return false;
    }
    const count = preview.partnerCount ?? 0;
    if (count === 0) {
      toast.error("No matching partners for this job. Assign one by hand, or widen the partner's trades and area.");
      return false;
    }
    if (typeof window === "undefined") return true;
    const names = (preview.partnerNames ?? []).filter(Boolean);
    const shown = names.slice(0, 6).join(", ");
    const rest = names.length > 6 ? ` and ${names.length - 6} more` : "";
    return window.confirm(
      [
        preview.alreadyInvited
          ? `Send the offer again to the ${count} partner${count === 1 ? "" : "s"} already invited to ${jobReference}?`
          : `Send this job to ${count} partner${count === 1 ? "" : "s"}?`,
        shown ? `${shown}${rest}.` : "",
        `Each one gets a push and an email with an Accept link, and the first to accept takes ${jobReference}.`,
      ]
        .filter(Boolean)
        .join("\n\n"),
    );
  }, []);

  const handleQuickAutoAssign = useCallback(async () => {
    if (!job || jobHasPartnerSet(job)) return;
    setDispatchingAutoAssign(true);
    try {
      if (!(await confirmAutoAssignBroadcast(job.id, job.reference))) return;
      if (job.status !== "auto_assigning") {
        const updated = await handleJobUpdate(
          job.id,
          { status: "auto_assigning" },
          { silent: true },
        );
        if (!updated) return;
      }
      const res = await fetch(
        `/api/jobs/${encodeURIComponent(job.id)}/dispatch-auto-assign-invites`,
        { method: "POST" },
      );
      const body = (await res.json().catch(() => null)) as {
        ok?: boolean;
        partnerCount?: number;
        error?: string;
      } | null;
      if (res.ok) {
        const n = body?.partnerCount ?? 0;
        toast.success(
          n > 0
            ? `Auto assign — ${n} partner${n === 1 ? "" : "s"} invited`
            : "Auto assign — invites sent",
        );
      } else {
        toast.error(body?.error ?? "Could not send auto assign invites");
        const refreshed = await getJob(job.id).catch(() => null);
        if (refreshed) setJob(refreshed);
      }
    } catch {
      toast.error("Could not send auto assign invites");
    } finally {
      setDispatchingAutoAssign(false);
    }
  }, [job, handleJobUpdate, confirmAutoAssignBroadcast]);

  const handleCancelAutoAssign = useCallback(async () => {
    if (!job || job.status !== "auto_assigning" || jobHasPartnerSet(job)) return;
    if (
      typeof window !== "undefined" &&
      !window.confirm(
        "Cancel auto assign? Matched partners will no longer be able to accept this job from the offer.",
      )
    ) {
      return;
    }
    setCancellingAutoAssign(true);
    try {
      const updated = await handleJobUpdate(
        job.id,
        { status: "unassigned", ...clearAutoAssignQueuePatch() },
        { silent: true },
      );
      if (updated) {
        toast.success("Auto assign cancelled — job is Unassigned");
      }
    } finally {
      setCancellingAutoAssign(false);
    }
  }, [job, handleJobUpdate]);

  const openJobBillingTypeEdit = useCallback(() => {
    if (!job) return;
    setFixedRatesInlineOpen(false);
    setFixedInlineClientRate(String(Math.max(0, Number(job.client_price ?? 0))));
    setFixedInlinePartnerCost(String(Math.max(0, Number(job.partner_cost ?? 0))));
    setJobTypeEditTarget(job.job_type === "hourly" ? "hourly" : "fixed");
    setJobTypeEditCatalogId(job.catalog_service_id ?? "");
    setJobTypeEditFixedTitle(job.title ?? "");
    setJobAssignmentEditMode(job.status === "auto_assigning" ? "auto" : "manual");
    setJobTypeEditOpen(true);
  }, [job]);

  const jobAssignmentModePatch = useCallback(
    (
      current: Job,
      mode: "manual" | "auto",
    ): { patch: Partial<Job> & { auto_assign_invited_partner_ids?: string[] | null }; dispatchAutoAssign: boolean } | null => {
      if (jobHasPartnerSet(current)) return null;
      if (mode === "auto") {
        if (current.status === "auto_assigning") return { patch: {}, dispatchAutoAssign: false };
        return { patch: { status: "auto_assigning" }, dispatchAutoAssign: true };
      }
      if (current.status === "auto_assigning") {
        return { patch: { status: "unassigned", ...clearAutoAssignQueuePatch() }, dispatchAutoAssign: false };
      }
      return null;
    },
    [],
  );

  /**
   * "Service and assignment": troca o serviço e o modo de atribuição, e SÓ isso.
   *
   * Preço e Hourly/Fixed moram num lugar só, o Finance summary (dono, 10/11/2026:
   * "pra editar e ficar bom coloca pra editar price e hourly or fixed em um lugar
   * só ... pra evitar erro e duplicação"). Antes este modal também trocava o modo
   * e recalculava pelo catálogo puro, sem o Rate card da conta: o JOB-9831 da
   * Crestview virou £144 (2h a £72) com acordo de £90.
   */
  const handleSaveJobTypeEdit = useCallback(async () => {
    if (!job) return;
    const prev = job;
    const assignmentChange = jobAssignmentModePatch(job, jobAssignmentEditMode);
    if (assignmentChange?.dispatchAutoAssign && !(await confirmAutoAssignBroadcast(job.id, job.reference))) return;

    const patch: Partial<Job> = {};
    if (job.job_type === "hourly") {
      const service = catalogServicesJobType.find((c) => c.id === jobTypeEditCatalogId);
      if (!service) {
        toast.error("Select a Call Out type from Services.");
        return;
      }
      patch.catalog_service_id = service.id;
      patch.title = normalizeTypeOfWork(service.name) || service.name;
    } else {
      const titleTrim = jobTypeEditFixedTitle.trim();
      if (!titleTrim) {
        toast.error("Select type of work.");
        return;
      }
      const titleOut = normalizeTypeOfWork(titleTrim) || titleTrim;
      const matchedService = catalogServicesJobType.find((s) => {
        const a = (normalizeTypeOfWork(s.name) || s.name || "").trim().toLowerCase();
        const b = titleOut.trim().toLowerCase();
        return a === b || a.includes(b) || b.includes(a);
      });
      patch.title = titleOut;
      patch.catalog_service_id = matchedService?.id ?? job.catalog_service_id ?? null;
    }
    if (assignmentChange) Object.assign(patch, assignmentChange.patch);

    setSavingJobTypeEdit(true);
    try {
      const updated = await handleJobUpdate(job.id, patch, { silent: true });
      await logFieldChanges(
        "job",
        prev.id,
        prev.reference,
        prev as unknown as Record<string, unknown>,
        patch as Record<string, unknown>,
        profile?.id,
        profile?.full_name,
      );
      if (updated) {
        if (assignmentChange?.dispatchAutoAssign) {
          try {
            const res = await fetch(`/api/jobs/${encodeURIComponent(job.id)}/dispatch-auto-assign-invites`, {
              method: "POST",
            });
            if (res.ok) {
              toast.success("Auto assign · matched partners invited");
            } else {
              const body = (await res.json().catch(() => null)) as { error?: string } | null;
              toast.error(body?.error ?? "Could not send auto assign invites");
            }
          } catch {
            toast.error("Could not send auto assign invites");
          }
        } else if (assignmentChange?.patch.status === "unassigned" && prev.status === "auto_assigning") {
          toast.success("Switched to manual assign");
        }
        setJobTypeEditOpen(false);
        toast.success("Service updated");
      }
    } finally {
      setSavingJobTypeEdit(false);
    }
  }, [
    job,
    jobTypeEditCatalogId,
    jobTypeEditFixedTitle,
    catalogServicesJobType,
    jobAssignmentEditMode,
    jobAssignmentModePatch,
    confirmAutoAssignBroadcast,
    handleJobUpdate,
    profile?.id,
    profile?.full_name,
  ]);

  const handleSaveHourlyTimeEdit = useCallback(async () => {
    if (!job) return;
    const hours = Math.max(0, Math.floor(Number(hourlyEditHours) || 0));
    const minsRaw = Math.max(0, Math.floor(Number(hourlyEditMinutes) || 0));
    const mins = Math.min(59, minsRaw);
    const elapsedSeconds = Math.max(0, hours * 3600 + mins * 60);
    let patch: Partial<Job>;
    let billedHoursForApproval: number | null = null;
    if (job.job_type === "hourly") {
      const { clientRate, partnerRate } = resolveJobHourlyRates(job);
      const totals = computeHourlyTotals({
        elapsedSeconds,
        clientHourlyRate: clientRate,
        partnerHourlyRate: partnerRate,
      });
      billedHoursForApproval = totals.billedHours;
      patch = {
        timer_elapsed_seconds: elapsedSeconds,
        timer_last_started_at: job.timer_is_running ? new Date().toISOString() : job.timer_last_started_at,
        billed_hours: totals.billedHours,
        client_price: totals.clientTotal,
        partner_cost: totals.partnerTotal,
        customer_final_payment: Math.round(
          Math.max(0, totals.clientTotal + Number(job.extras_amount ?? 0) - Number(job.customer_deposit ?? 0)) * 100,
        ) / 100,
      };
    } else {
      patch = {
        timer_elapsed_seconds: elapsedSeconds,
        timer_last_started_at: job.timer_is_running ? new Date().toISOString() : job.timer_last_started_at,
      };
    }
    setSavingHourlyTimeEdit(true);
    try {
      const updated = await handleJobUpdate(job.id, patch, { silent: true });
      if (updated) {
        if (job.job_type === "hourly") {
          await bumpLinkedInvoiceAmountsToJobSchedule(updated);
          await syncSelfBillAfterJobChange(updated);
        }
        await refreshJobFinance();
        if (billedHoursForApproval != null) {
          setApprovalBilledHoursInput(String(billedHoursForApproval));
        }
        setHourlyTimeEditOpen(false);
        toast.success(job.job_type === "hourly" ? "Work time and pricing updated" : "Recorded time updated");
      }
    } finally {
      setSavingHourlyTimeEdit(false);
    }
  }, [job, hourlyEditHours, hourlyEditMinutes, handleJobUpdate, refreshJobFinance]);

  const handleSaveFixedInlineRates = useCallback(async () => {
    if (!job || job.job_type !== "fixed") return;
    const clientPrice = Math.max(0, Math.round((Number(fixedInlineClientRate) || 0) * 100) / 100);
    const partnerCost = Math.max(0, Math.round((Number(fixedInlinePartnerCost) || 0) * 100) / 100);
    const patch: Partial<Job> = {
      client_price: clientPrice,
      partner_cost: partnerCost,
      customer_final_payment: Math.round(
        Math.max(0, clientPrice + Number(job.extras_amount ?? 0) - Number(job.customer_deposit ?? 0)) * 100,
      ) / 100,
    };
    setSavingFixedInlineRates(true);
    try {
      const updated = await handleJobUpdate(job.id, patch, { silent: true });
      if (updated) {
        await bumpLinkedInvoiceAmountsToJobSchedule(updated);
        await syncSelfBillAfterJobChange(updated);
        await refreshJobFinance();
        setFixedRatesInlineOpen(false);
        toast.success("Fixed rates updated");
      }
    } finally {
      setSavingFixedInlineRates(false);
    }
  }, [job, fixedInlineClientRate, fixedInlinePartnerCost, handleJobUpdate, refreshJobFinance]);

  /** Writes the base amount for one side and hands back the updated job, so a
   *  single Save can chain base + extras without any of them reading a stale job. */
  const persistFinanceHubBase = useCallback(
    async (baseJob: Job, side: "client" | "partner", amount: number, extraPatch?: Partial<Job>): Promise<Job> => {
      const patchDoLado: Partial<Job> =
        side === "client"
          ? {
              client_price: amount,
              customer_final_payment:
                Math.round(
                  Math.max(0, amount + Number(baseJob.extras_amount ?? 0) - Number(baseJob.customer_deposit ?? 0)) * 100,
                ) / 100,
            }
          : {
              partner_cost: amount,
              /**
               * `partner_agreed_value` TAMBÉM, senão o número digitado não sai
               * do lugar na tela.
               *
               * Quem manda no que o parceiro recebe é o `partnerPaymentCap`, e
               * ele lê `partner_agreed_value` quando ela tem valor, caindo em
               * `partner_cost` só quando ela é zero. Esta modal escrevia só o
               * `partner_cost`: no JOB-9562 o dono digitou £135, o banco
               * gravou £135 em `partner_cost` e a tela seguiu mostrando os £45
               * do `partner_agreed_value` que a cobrança horária tinha posto
               * ali. Ele salvou de novo, e de novo, achando que era lentidão.
               *
               * Não é só tela: o self-bill lê o mesmo campo, então o parceiro
               * seria pago £45 por um trabalho que a casa acordou em £135.
               *
               * O formulário do Setup já fazia isto, com este comentário ao
               * lado: "o self-bill lê esta, então um valor velho pagou o valor
               * errado". A modal ficou para trás. Mesma fórmula nos dois, para
               * salvar por um caminho ou pelo outro dar no mesmo.
               */
              partner_agreed_value:
                Math.round((amount + Number(baseJob.materials_cost ?? 0)) * 100) / 100,
            };
      // Job por hora grava junto a taxa, o horário e os dois totais (19/10/2026).
      const patch: Partial<Job> = { ...patchDoLado, ...(extraPatch ?? {}) };
      const updated = await handleJobUpdate(baseJob.id, patch, { silent: true });
      if (!updated) return baseJob;

      /**
       * O valor já está gravado. O resto é RASTRO, e não pode segurar a tela.
       *
       * Estas quatro chamadas eram esperadas uma por uma, e cada uma fala
       * direto com o banco do navegador. O banco é remoto (Railway) e uma
       * consulta simples custa de 240ms a 740ms medidos daqui; a fila inteira,
       * somada ao `refreshJobFinance` do chamador, dava perto de um minuto de
       * roda girando. O dono viu "£45" na tela com £135 já salvo no banco e
       * concluiu, com razão, que não tinha ido.
       *
       * Nenhuma delas muda o que o painel de finanças mostra: o painel lê a
       * linha do JOB, que o `handleJobUpdate` acima já escreveu. Elas ajustam
       * o que vive ao lado (log de auditoria, valor da fatura ligada, self-bill
       * do parceiro, flags de pagamento).
       *
       * Então vão em PARALELO e SEM espera. Falha não some: cada uma avisa por
       * toast, porque fatura que não acompanhou o job é problema de dinheiro e
       * não pode virar silêncio.
       */
      const aoLado: Array<[string, Promise<unknown>]> = [
        ["audit log", logFieldChanges(
          "job",
          baseJob.id,
          baseJob.reference,
          baseJob as unknown as Record<string, unknown>,
          patch as Record<string, unknown>,
          profile?.id,
          profile?.full_name,
        )],
        ["linked invoice", bumpLinkedInvoiceAmountsToJobSchedule(updated)],
        ["partner self-bill", syncSelfBillAfterJobChange(updated)],
        ["payment flags", reconcileJobCustomerPaymentFlags(getSupabase(), updated.id)],
      ];
      for (const [nome, p] of aoLado) {
        void p.catch((e) => {
          console.error(`[finance] ${nome} não acompanhou a alteração:`, e);
          toast.error(`Saved, but the ${nome} did not follow. Check it.`);
        });
      }
      return updated;
    },
    [handleJobUpdate, profile?.id, profile?.full_name],
  );

  const saveAccessFeeFlags = useCallback(
    async (patch: Partial<Pick<Job, "in_ccz" | "has_free_parking">>) => {
      if (!job) return;
      setSavingAccessFees(true);
      try {
        const nextInCcz = patch.in_ccz !== undefined ? patch.in_ccz : job.in_ccz;
        const nextHasFreeParking = patch.has_free_parking !== undefined ? patch.has_free_parking : job.has_free_parking;
        const accessFin = patchJobFinancialsForAccessTransition(
          job,
          {
            in_ccz: nextInCcz,
            has_free_parking: nextHasFreeParking,
          },
          accessFees,
        );
        const updated = await handleJobUpdate(job.id, {
          ...patch,
          extras_amount: accessFin.extras_amount,
          customer_final_payment: accessFin.customer_final_payment,
        });
        if (updated) {
          await bumpLinkedInvoiceAmountsToJobSchedule(updated);
          await syncSelfBillAfterJobChange(updated);
          try {
            await reconcileJobCustomerPaymentFlags(getSupabase(), job.id);
          } catch {
            /* non-blocking */
          }
          await refreshJobFinance();
        }
      } finally {
        setSavingAccessFees(false);
      }
    },
    [job, handleJobUpdate, refreshJobFinance, accessFees],
  );

  const reportByPhase = useMemo(() => {
    const map = new Map<number, AppJobReportRow>();
    for (const row of appJobReports) {
      const prev = map.get(row.phase);
      const rowTs = new Date(row.uploaded_at ?? row.created_at ?? 0).getTime();
      const prevTs = prev ? new Date(prev.uploaded_at ?? prev.created_at ?? 0).getTime() : -1;
      if (!prev || rowTs >= prevTs) map.set(row.phase, row);
    }
    return map;
  }, [appJobReports]);

  const internalNotesEntries = useMemo<InternalJobNote[]>(() => {
    const raw = (job?.internal_notes ?? "").trim();
    if (!raw) return [];
    return raw
      .split("\n\n")
      .map((chunk) => chunk.trim())
      .filter(Boolean)
      .map((chunk) => {
        const m = chunk.match(/^\[([^\]]+)\]\s+(.+?):\s*([\s\S]+)$/);
        if (m) {
          return {
            iso: m[1].trim(),
            author: m[2].trim(),
            text: m[3].trim(),
          };
        }
        return {
          iso: "",
          author: "Team",
          text: chunk,
        };
      })
      .reverse();
  }, [job?.internal_notes]);

  const openPartnerReportPdf = useCallback(async (row: AppJobReportRow) => {
    if (!row.pdf_url?.trim()) {
      toast.error("This report has no PDF.");
      return;
    }
    setOpeningReportId(row.id);
    try {
      const signed = await createSignedJobReportPdfUrl(row.pdf_url, 60 * 60);
      if (!signed) {
        toast.error("Could not sign PDF URL.");
        return;
      }
      window.open(signed, "_blank", "noopener,noreferrer");
    } finally {
      setOpeningReportId(null);
    }
  }, []);

  const openPartnerReportImage = useCallback(async (rawUrl: string, key: string) => {
    setOpeningReportImageKey(key);
    try {
      const signed = await createSignedJobReportAssetUrl(rawUrl, 60 * 60);
      if (!signed) {
        toast.error("Could not sign image URL.");
        return;
      }
      window.open(signed, "_blank", "noopener,noreferrer");
    } finally {
      setOpeningReportImageKey(null);
    }
  }, []);

  const handleSaveFinancials = useCallback(async () => {
    if (!job) return;
    setSavingFin(true);
    try {
      const r2 = (s: string) => Math.round((parseFloat(s) || 0) * 100) / 100;
      let client_price = r2(finForm.client_price);
      const extras_amount = r2(finForm.extras_amount);
      let partner_cost = r2(finForm.partner_cost);
      const materials_cost = r2(finForm.materials_cost);
      // One number for what the partner gets. The old "Agreed partner payout"
      // field was a second place to say the same thing, and the two drifted:
      // the self-bill reads this one, so a stale value paid the wrong amount.
      const partner_agreed_value = Math.round((r2(finForm.partner_cost) + r2(finForm.materials_cost)) * 100) / 100;
      const customer_deposit = r2(finForm.customer_deposit);
      let customer_final_payment = r2(finForm.customer_final_payment);
      let billed_hours: number | undefined;
      const novasTaxas: { hourly_client_rate?: number; hourly_partner_rate?: number } = {};
      let virouFixo = false;
      const mexeuNoValor =
        Math.abs(r2(finForm.client_price) - (Number(job.client_price) || 0)) >= 0.01 ||
        Math.abs(r2(finForm.partner_cost) - (Number(job.partner_cost) || 0)) >= 0.01;
      if (
        job.job_type === "hourly" &&
        mexeuNoValor &&
        !job.internal_invoice_approved &&
        job.status !== "awaiting_payment" &&
        job.status !== "completed"
      ) {
        /**
         * Valor digitado num job por hora, antes do trabalho: sem perguntar, o OS
         * recalculava pelo timer (mínimo 1h) e o valor digitado sumia (JOB-9766,
         * 19/10/2026). Agora pergunta: vira preço fechado com esse valor, ou nada muda.
         */
        const ok = window.confirm(
          confirmacaoDoModoDeCobranca({
            para: "fixed",
            antes: { client: Number(job.client_price ?? 0), partner: Number(job.partner_cost ?? 0), hourly: true },
            depois: { client: client_price, partner: partner_cost },
            taxas: { client: Number(job.hourly_client_rate ?? 0), partner: Number(job.hourly_partner_rate ?? 0), horas: Number(job.billed_hours ?? 0) },
          }),
        );
        if (!ok) return;
        virouFixo = true;
      }
      if (job.job_type === "hourly" && !virouFixo) {
        const billedH = Number(job.billed_hours ?? 0);
        const approvedStage =
          job.internal_invoice_approved ||
          job.status === "awaiting_payment" ||
          job.status === "completed";
        const useBilledHoursSeconds = billedH > 0 && approvedStage;
        let { clientRate, partnerRate } = resolveJobHourlyRates(job);
        /**
         * Job por hora: o total é taxa × horas, então mudar o valor no campo e salvar
         * era desfeito pelo recálculo com a taxa antiga (dono, 18/10/2026: parceiro
         * para £40 voltava a £50). Valor editado vira a nova taxa: total ÷ horas faturadas.
         */
        const horasDaTaxa = billedH > 0 ? billedH : 1;
        const taxaDoTotal = (total: number) => Math.round((total / horasDaTaxa) * 100) / 100;
        if (Math.abs(r2(finForm.client_price) - (Number(job.client_price) || 0)) >= 0.01) {
          clientRate = taxaDoTotal(r2(finForm.client_price));
          novasTaxas.hourly_client_rate = clientRate;
        }
        if (Math.abs(r2(finForm.partner_cost) - (Number(job.partner_cost) || 0)) >= 0.01) {
          partnerRate = taxaDoTotal(r2(finForm.partner_cost));
          novasTaxas.hourly_partner_rate = partnerRate;
        }
        if (useBilledHoursSeconds) {
          const elapsedSeconds = Math.round(billedH * 3600);
          const totals = computeHourlyTotals({
            elapsedSeconds,
            clientHourlyRate: clientRate,
            partnerHourlyRate: partnerRate,
          });
          client_price = totals.clientTotal;
          partner_cost = totals.partnerTotal;
          customer_final_payment = Math.round(Math.max(0, client_price + extras_amount - customer_deposit) * 100) / 100;
          billed_hours = totals.billedHours;
        } else if (approvedStage && !useBilledHoursSeconds) {
          // Post-approval: do not overwrite stored totals with the office timer (e.g. legacy DB without billed_hours).
          client_price = r2(finForm.client_price);
          partner_cost = r2(finForm.partner_cost);
          customer_final_payment = r2(finForm.customer_final_payment);
          billed_hours = billedH > 0 ? billedH : undefined;
        } else {
          const elapsedSeconds = computeOfficeTimerElapsedSeconds(job);
          const totals = computeHourlyTotals({
            elapsedSeconds,
            clientHourlyRate: clientRate,
            partnerHourlyRate: partnerRate,
          });
          client_price = totals.clientTotal;
          partner_cost = totals.partnerTotal;
          customer_final_payment = Math.round(Math.max(0, client_price + extras_amount - customer_deposit) * 100) / 100;
          billed_hours = totals.billedHours;
        }
      }
      const newFields = {
        client_price,
        extras_amount,
        partner_cost,
        materials_cost,
        partner_agreed_value,
        customer_deposit,
        customer_final_payment,
        ...(billed_hours != null ? { billed_hours } : {}),
        ...novasTaxas,
        ...(virouFixo
          ? {
              job_type: "fixed" as const,
              billed_hours: null,
              customer_final_payment: Math.round(Math.max(0, client_price + extras_amount - customer_deposit) * 100) / 100,
            }
          : {}),
      };
      const updated = await handleJobUpdate(job.id, newFields);
      await logFieldChanges(
        "job", job.id, job.reference,
        job as unknown as Record<string, unknown>,
        newFields as Record<string, unknown>,
        profile?.id, profile?.full_name,
      );
      if (updated) {
        await bumpLinkedInvoiceAmountsToJobSchedule(updated);
        try {
          await reconcileJobCustomerPaymentFlags(getSupabase(), updated.id);
        } catch {
          /* non-blocking */
        }
        await refreshJobFinance();
      }
    } finally {
      setSavingFin(false);
    }
  }, [job, finForm, handleJobUpdate, profile?.id, profile?.full_name, refreshJobFinance]);

  const handleSaveLinkedProperty = useCallback(async () => {
    if (!job || !propertyEdit?.property_address?.trim()) {
      toast.error("Property address is required");
      return;
    }
    if (!propertyEdit.client_id?.trim()) {
      toast.error("Select a client");
      return;
    }
    const trimmed = propertyEdit.property_address.trim();
    const mergedInCcz = effectiveInCczForAddress(job.in_ccz, trimmed);
    const accessFin = patchJobFinancialsForAccessTransition(
      job,
      {
        property_address: trimmed,
        in_ccz: mergedInCcz,
      },
      accessFees,
    );
    setSavingProperty(true);
    try {
      const linkedClient = await getClient(propertyEdit.client_id);
      const canonicalClientName =
        linkedClient?.full_name?.trim() ||
        propertyEdit.client_name?.trim() ||
        job.client_name;
      const updated = await handleJobUpdate(job.id, {
        client_id: propertyEdit.client_id,
        client_name: canonicalClientName,
        property_address: trimmed,
        client_address_id: propertyEdit.client_address_id,
        in_ccz: mergedInCcz,
        extras_amount: accessFin.extras_amount,
        customer_final_payment: accessFin.customer_final_payment,
      });
      if (updated) {
        void avisarDadosNovosDoJob(job.id, [
          { campo: "address", antes: job.property_address ?? null, depois: trimmed },
          ...((job.client_id ?? "") !== propertyEdit.client_id
            ? [{ campo: "client" as const, antes: job.client_name ?? null, depois: canonicalClientName ?? null }]
            : []),
        ]);
        if (linkedClient?.id) {
          setJobHeaderLinkedClient({
            id: linkedClient.id,
            full_name: linkedClient.full_name?.trim() || canonicalClientName || "",
          });
        }
        await bumpLinkedInvoiceAmountsToJobSchedule(updated);
        try {
          await reconcileJobCustomerPaymentFlags(getSupabase(), job.id);
        } catch {
          /* non-blocking */
        }
        await refreshJobFinance();
      }
    } finally {
      setSavingProperty(false);
    }
  }, [job, propertyEdit, handleJobUpdate, refreshJobFinance, accessFees]);

  const handleSaveUnlinkedProperty = useCallback(async () => {
    if (!job || !unlinkedAddressDraft.trim()) {
      toast.error("Property address is required");
      return;
    }
    const trimmed = unlinkedAddressDraft.trim();
    const mergedInCcz = effectiveInCczForAddress(job.in_ccz, trimmed);
    const accessFin = patchJobFinancialsForAccessTransition(
      job,
      {
        property_address: trimmed,
        in_ccz: mergedInCcz,
      },
      accessFees,
    );
    setSavingUnlinkedAddress(true);
    try {
      const updated = await handleJobUpdate(job.id, {
        property_address: trimmed,
        in_ccz: mergedInCcz,
        extras_amount: accessFin.extras_amount,
        customer_final_payment: accessFin.customer_final_payment,
      });
      if (updated) {
        void avisarDadosNovosDoJob(job.id, [{ campo: "address", antes: job.property_address ?? null, depois: trimmed }]);
        await bumpLinkedInvoiceAmountsToJobSchedule(updated);
        try {
          await reconcileJobCustomerPaymentFlags(getSupabase(), job.id);
        } catch {
          /* non-blocking */
        }
        await refreshJobFinance();
      }
    } finally {
      setSavingUnlinkedAddress(false);
    }
  }, [job, unlinkedAddressDraft, handleJobUpdate, refreshJobFinance, accessFees]);

  useEffect(() => {
    if (!resumeJobOpen || resumeAction !== "cancel") return;
    setCancelPresetId(officeCancellationPresets[0]?.id ?? OFFICE_JOB_CANCELLATION_REASONS[0].id);
    setCancelDetail("");
  }, [resumeJobOpen, resumeAction, officeCancellationPresets]);

  const handleConfirmOfficeCancel = useCallback(async (): Promise<boolean> => {
    if (!job) return false;
    setCancellingJob(true);
    try {
      const result = await cancelJob.submit({
        jobId: job.id,
        presetId: cancelPresetId,
        detail: cancelDetail,
        presets: officeCancellationPresets,
      });
      if (!result.ok) return false;
      setJob(result.updated);
      void refreshJobFinance();
      setCancelJobOpen(false);
      setCancelDetail("");
      return true;
    } finally {
      setCancellingJob(false);
    }
  }, [job, cancelJob, cancelPresetId, cancelDetail, officeCancellationPresets, refreshJobFinance]);

  const handleStatusChange = useCallback(
    async (
      j: Job,
      newStatus: Job["status"],
      opts?: {
        skipHourlyRecalc?: boolean;
        silent?: boolean;
        skipSelfBillSync?: boolean;
        extraPatch?: Partial<Job>;
        /** Force approve da Final review: fecha sem o portão do relatório (dono, 19/10/2026). */
        forced?: boolean;
        /** Lança o motivo do portão em vez de mostrar um toast: quem chama mostra um só. */
        throwOnGate?: boolean;
      },
    ): Promise<Job | null> => {
    /**
     * Job pago não volta para Awaiting payment (dono, 21/10/2026, JOB-9747): o cartão
     * cobrou, o job fechou sozinho e, 7 s depois, o Finish work de uma aba aberta antes
     * do pagamento o devolveu para Awaiting payment. Confere o banco antes de escrever.
     */
    if (newStatus === "awaiting_payment") {
      const atual = await getJob(j.id).catch(() => null);
      if (atual && (atual.status === "completed" || (atual.finance_status ?? atual.payment_status) === "paid")) {
        setJob(atual);
        toast.info(`${j.reference} is already paid in full, so it stays closed.`);
        return null;
      }
    }
    const forceCloseFromAwaitingPayment = j.status === "awaiting_payment" && newStatus === "completed";
    if (!forceCloseFromAwaitingPayment && !opts?.forced) {
      const check = canAdvanceJob(j, newStatus, {
        customerPayments: customerPayments.map((p) => ({ type: p.type, amount: p.amount })),
        partnerPayments: partnerPayments.map((p) => ({ type: p.type, amount: p.amount })),
      });
      if (!check.ok) {
        const motivo = check.message ?? "Complete the current step before advancing.";
        if (opts?.throwOnGate) throw new Error(motivo);
        toast.error(motivo);
        return null;
      }
    }
    try {
      let selfBillId: string | undefined = j.self_bill_id ?? undefined;
      if (newStatus === "awaiting_payment" && j.partner_id?.trim()) {
        const partnerPaid = sumPartnerRecordedPayoutsForCap(partnerPayments);
        const partnerDue = Math.max(0, partnerPaymentCap(j) - partnerPaid);
        let primarySelfBillId = j.self_bill_id ?? null;
        try {
          /** Skip the listSelfBillsLinkedToJob round-trip when the job already points at a self-bill —
           *  the list was only used to *find* a candidate when none was set. */
          if (!primarySelfBillId) {
            const linkedSelfBills = await listSelfBillsLinkedToJob(j.reference, primarySelfBillId);
            if (linkedSelfBills.length > 0) {
              const pick =
                linkedSelfBills.find((s) => s.status === "accumulating") ??
                linkedSelfBills.find((s) => s.status === "pending_review") ??
                linkedSelfBills[linkedSelfBills.length - 1];
              primarySelfBillId = pick.id;
            }
          }
          const shouldCreateSelfBill =
            partnerSelfBillGrossAmount(j) > 0 || partnerDue > 0.02;
          if (!primarySelfBillId && shouldCreateSelfBill) {
            const selfBill = await createSelfBillFromJob({
              id: j.id,
              reference: j.reference,
              partner_name: j.partner_name ?? "Unassigned",
              partner_cost: j.partner_cost,
              materials_cost: j.materials_cost,
            });
            primarySelfBillId = selfBill.id;
          }
          if (primarySelfBillId) selfBillId = primarySelfBillId;
        } catch (e) {
          console.error("Self-bill link failed", e);
          toast.warning(
            e instanceof Error ? e.message : "Could not link weekly self-bill; use Finance or Link on this job.",
          );
        }
      }
      const hourlyPatch: Partial<Job> = {};
      if (j.job_type === "hourly" && !opts?.skipHourlyRecalc) {
        const billedH = Number(j.billed_hours ?? 0);
        /**
         * Review & approve already persists client/partner totals from the modal. If `billed_hours` is missing
         * (e.g. legacy DB strip) or zero, the timer path below would overwrite approved amounts and desync
         * the Finance summary from the updated invoice — skip recalculation when totals are already on the row.
         */
        const shouldSkipHourlyRecalc =
          j.internal_invoice_approved &&
          billedH <= 0 &&
          (Number(j.client_price) > 0.02 || Number(j.partner_cost) > 0.02);

        if (!shouldSkipHourlyRecalc) {
          const { clientRate, partnerRate } = resolveJobHourlyRates(j);
          // After approval, `billed_hours` is the confirmed total — do not overwrite with raw timer seconds
          // (timer can disagree with "Final billed hours" in the modal and would desync job vs invoice).
          const useBilledHoursSeconds =
            billedH > 0 &&
            (j.internal_invoice_approved ||
              j.status === "awaiting_payment" ||
              j.status === "completed");
          const elapsedSeconds = useBilledHoursSeconds
            ? Math.round(billedH * 3600)
            : computeOfficeTimerElapsedSeconds(j);
          const totals = computeHourlyTotals({
            elapsedSeconds,
            clientHourlyRate: clientRate,
            partnerHourlyRate: partnerRate,
          });
          const customerDeposit = Number(j.customer_deposit ?? 0);
          const customerFinal = Math.max(
            0,
            totals.clientTotal + Number(j.extras_amount ?? 0) - customerDeposit,
          );
          const derived = deriveStoredJobFinancials({
            ...j,
            client_price: totals.clientTotal,
            partner_cost: totals.partnerTotal,
          } as Job);
          Object.assign(hourlyPatch, {
            billed_hours: totals.billedHours,
            hourly_client_rate: clientRate,
            hourly_partner_rate: partnerRate,
            client_price: totals.clientTotal,
            partner_cost: totals.partnerTotal,
            customer_final_payment: customerFinal,
            ...derived,
          });
        }
      }
      const forcePaidPatch: Partial<Job> = forceCloseFromAwaitingPayment
        ? {
            finance_status: "paid",
            // Junto com finance_status, sempre: é a coluna que a checagem de
            // coerência lê, e escrever só uma deixou 16 jobs divergentes.
            payment_status: "paid",
            customer_deposit_paid: Number(j.customer_deposit ?? 0) > 0 ? true : j.customer_deposit_paid,
            customer_final_paid: true,
            partner_payment_1_paid: Number(j.partner_payment_1 ?? 0) > 0 ? true : j.partner_payment_1_paid,
            partner_payment_2_paid: Number(j.partner_payment_2 ?? 0) > 0 ? true : j.partner_payment_2_paid,
            partner_payment_3_paid: Number(j.partner_payment_3 ?? 0) > 0 ? true : j.partner_payment_3_paid,
            internal_notes: markJobAsForcePaidNote(j.internal_notes),
          }
        : {};

      const statusPatch: Partial<Job> = {
        status: newStatus,
        ...(selfBillId ? { self_bill_id: selfBillId } : {}),
        ...forcePaidPatch,
        ...hourlyPatch,
        ...statusChangePartnerTimerPatch(j, newStatus),
        ...statusChangeOfficeTimerPatch(j, newStatus),
        ...(opts?.extraPatch ?? {}),
      };
      const updated = await updateJob(j.id, statusPatch, { skipSelfBillSync: opts?.skipSelfBillSync });
      if (forceCloseFromAwaitingPayment) {
        const linked = await listInvoicesLinkedToJob(updated.reference, updated.invoice_id);
        await Promise.all(
          linked.map((inv) =>
            updateInvoice(inv.id, {
              status: "paid",
              paid_date: new Date().toISOString().slice(0, 10),
              collection_stage: "completed",
            }),
          ),
        );
      }
      void logAudit({ entityType: "job", entityId: j.id, entityRef: j.reference, action: "status_changed", fieldName: "status", oldValue: j.status, newValue: newStatus, userId: profile?.id, userName: profile?.full_name }).catch(() => {});
      setJob(updated);
      if (!opts?.silent) {
        toast.success(
          forceCloseFromAwaitingPayment
            ? "Job marked Completed & paid."
            : selfBillId && selfBillId !== j.self_bill_id
              ? "Self-bill linked. Job updated."
              : "Job updated",
        );
      }
      if (updated.partner_id && j.status !== newStatus) {
        const statusLabel = statusConfig[newStatus]?.label ?? newStatus;
        notifyAssignedPartnerAboutJob({
          partnerId: updated.partner_id,
          job: updated,
          kind: "job_status_changed",
          statusLabel,
        });
        // Map OS status → Zendesk email kind so the partner gets the right copy.
        const zdKind: "on_hold" | "resumed" | "completed" | "cancelled" | "status_changed" =
          newStatus === "on_hold"
            ? "on_hold"
            : newStatus === "cancelled"
              ? "cancelled"
              : j.status === "on_hold"
                ? "resumed"
                : newStatus === "completed"
                  ? "completed"
                  : "status_changed";
        const reason =
          newStatus === "on_hold"
            ? (updated.on_hold_complaint_description?.trim() || updated.on_hold_reason || null)
            : newStatus === "cancelled"
              ? (updated.cancellation_reason?.trim() || null)
              : null;
        void notifyPartnerJobChange({
          jobId: updated.id,
          jobReference: updated.reference,
          kind: zdKind,
          newStatusLabel: statusLabel,
          reason,
          skipPush: true,
        });
      }
      return updated;
    } catch (err) {
      if (!opts?.silent) {
        toast.error(err instanceof Error ? err.message : "Failed");
      }
      return null;
    }
  }, [profile?.id, profile?.full_name, customerPayments, partnerPayments]);

  const confirmPutOnHold = useCallback(async (override?: { presetId: string; complaintDesc: string }) => {
    if (!job) return null;
    // Log complaint (15/10/2026) chama com o motivo e a descrição prontos; o modal de pausa usa o estado.
    const presetId = override?.presetId ?? (putOnHoldPreset?.trim() || "");
    if (!presetId) {
      toast.error("Select an on-hold reason.");
      return null;
    }
    const complaintDesc = (override?.complaintDesc ?? putOnHoldComplaintDescription).trim();
    if (jobOnHoldComplaintDescriptionRequired(presetId) && !complaintDesc) {
      toast.error("Add a complaint description for the partner.");
      return null;
    }
    const reason = buildJobOnHoldReasonText(
      presetId,
      presetId === "other" ? putOnHoldReason : complaintDesc || putOnHoldReason,
      jobOnHoldPresets,
    ).trim();
    if (!reason) {
      toast.error("Add a short reason for on hold.");
      return null;
    }
    if (presetId === "other" && !putOnHoldReason.trim()) {
      toast.error("Add details for Other.");
      return null;
    }
    setPutOnHoldSaving(true);
    try {
      const extraPatch: Partial<Job> = {
        on_hold_previous_status: job.status,
        on_hold_at: new Date().toISOString(),
        on_hold_reason_preset_id: presetId,
        on_hold_complaint_description: complaintDesc || null,
        on_hold_reason: reason,
        ...onHoldScheduleSnapshotAndClearPatch(job),
      };
      const updated = await handleStatusChange(job, "on_hold", { extraPatch });
      if (updated) {
        void logAudit({
          entityType: "job",
          entityId: job.id,
          entityRef: job.reference,
          action: "updated",
          fieldName: "on_hold_reason",
          newValue: reason,
          userId: profile?.id,
          userName: profile?.full_name,
          metadata: { source: "put_on_hold_modal" },
        }).catch(() => {});
        setPutOnHoldOpen(false);
        setPutOnHoldReason("");
        setPutOnHoldComplaintDescription("");
        setPutOnHoldPreset(null);
        try {
          await bumpLinkedInvoiceAmountsToJobSchedule(updated);
        } catch {
          /* non-blocking */
        }
        try {
          await holdLinkedInvoicesForJob(getSupabase(), updated.reference);
        } catch (e) {
          console.error("hold linked invoices failed", e);
        }
      }
      return updated ?? null;
    } finally {
      setPutOnHoldSaving(false);
    }
  }, [job, putOnHoldReason, putOnHoldComplaintDescription, putOnHoldPreset, jobOnHoldPresets, handleStatusChange, profile?.id, profile?.full_name]);

  /** Log complaint: pausa como reclamação e, se vierem fotos do cliente, põe no journal. */
  const confirmLogComplaint = useCallback(
    async (input: { description: string; photos: File[]; partnerSeesPhotos: boolean }) => {
      if (!job) return;
      setLogComplaintSaving(true);
      try {
        const updated = await confirmPutOnHold({ presetId: "complaint", complaintDesc: input.description });
        if (!updated) return;
        if (input.photos.length > 0) {
          const form = new FormData();
          form.set("body", "Photos from the client.");
          form.set("visible", input.partnerSeesPhotos ? "1" : "0");
          input.photos.forEach((f) => form.append("photos[]", f));
          const res = await fetch(`/api/jobs/${job.id}/complaint-messages`, { method: "POST", body: form });
          if (!res.ok) toast.error("Complaint logged, but the photos did not upload. Add them in the journal.");
        }
        toast.success("Complaint logged. The partner was emailed.");
        setLogComplaintOpen(false);
      } finally {
        setLogComplaintSaving(false);
      }
    },
    [job, confirmPutOnHold],
  );

  const openResumeJobModal = useCallback(() => {
    if (!job || job.status !== "on_hold") return;
    const snapshotArrival = onHoldSnapshotArrivalYmd(job);
    const savedArrival = snapshotArrival ?? job.scheduled_date?.trim().slice(0, 10) ?? "";
    const today = formatLocalYmd(new Date());
    const tomorrowDate = new Date();
    tomorrowDate.setDate(tomorrowDate.getDate() + 1);
    const tomorrow = formatLocalYmd(tomorrowDate);
    let nextArrival = savedArrival.trim().slice(0, 10);
    if (!nextArrival) {
      nextArrival = resumeRequiresStrictFutureArrivalDate(snapshotArrival) ? tomorrow : today;
    } else if (resumeRequiresStrictFutureArrivalDate(snapshotArrival) && nextArrival <= today) {
      nextArrival = tomorrow;
    } else if (nextArrival < today) {
      nextArrival = today;
    }
    setResumeArrivalDate(nextArrival);
    const usesSlots = isOneOffScheduleUi;
    const startAt = job.on_hold_snapshot_scheduled_start_at ?? job.scheduled_start_at ?? null;
    const endAt = job.on_hold_snapshot_scheduled_end_at ?? job.scheduled_end_at ?? null;
    if (startAt) {
      const { hm } = utcIsoToUkWallClock(startAt);
      let time = hm;
      let wm = "";
      if (endAt) {
        const startMs = new Date(startAt).getTime();
        const endMs = new Date(endAt).getTime();
        wm = snapArrivalWindowMinutes(startMs, endMs);
      }
      if (usesSlots && time && wm) {
        const canon = canonicalArrivalSlotValues(time, wm);
        time = canon.from;
        wm = canon.mins;
      }
      setResumeArrivalTime(time);
      setResumeArrivalWindowMins(wm);
    } else {
      setResumeArrivalTime(usesSlots ? "09:00" : scheduleTime.trim());
      setResumeArrivalWindowMins(usesSlots ? "180" : "");
    }
    const finishYmd = (job.on_hold_snapshot_scheduled_finish_date ?? job.scheduled_finish_date ?? "").trim().slice(0, 10);
    setResumeExpectedFinishDate(isRecurringSeriesJob ? finishYmd : "");
    setResumeAction("reschedule");
    setResumeJobOpen(true);
  }, [job, scheduleTime, isOneOffScheduleUi, isRecurringSeriesJob]);

  const confirmResumeJob = useCallback(async () => {
    if (!job || job.status !== "on_hold") return;
    const snapYmd = onHoldSnapshotArrivalYmd(job);
    const gate = validateResumeArrivalDate({ snapshotYmd: snapYmd, selectedYmd: resumeArrivalDate });
    if (!gate.ok) {
      toast.error(gate.message);
      return;
    }
    if (!resumeArrivalTime.trim()) {
      toast.error("Set an arrival time.");
      return;
    }
    const wmTrim = resumeArrivalWindowMins.trim();
    const windowMins = wmTrim ? Number(wmTrim) : NaN;
    const hasWindow = Number.isFinite(windowMins) && windowMins > 0;
    if (job.partner_id?.trim() && !hasWindow) {
      toast.error("Choose an arrival window length when a partner is assigned.");
      return;
    }
    if (isOneOffScheduleUi && !hasWindow) {
      toast.error("Choose an arrival window length.");
      return;
    }
    const schedule = buildSchedulePatchForResume({
      arrivalDateYmd: resumeArrivalDate,
      arrivalTimeHm: resumeArrivalTime,
      arrivalWindowMins: resumeArrivalWindowMins,
      snapshotStartAt: job.on_hold_snapshot_scheduled_start_at,
      snapshotEndAt: job.on_hold_snapshot_scheduled_end_at,
      snapshotFinishDate: job.on_hold_snapshot_scheduled_finish_date,
      fallbackFinishDate: job.scheduled_finish_date,
      oneOff: isOneOffScheduleUi,
    });
    const arrY = resumeArrivalDate.trim().slice(0, 10);
    const finishY = isRecurringSeriesJob
      ? resumeExpectedFinishDate.trim().slice(0, 10) ||
        (schedule.scheduled_finish_date ?? "").toString().slice(0, 10)
      : (schedule.scheduled_finish_date ?? "").toString().slice(0, 10);
    if (isRecurringSeriesJob && finishY && finishY < arrY) {
      toast.error("Arrival date cannot be after the expected finish date.");
      return;
    }
    const prevRaw = (job.on_hold_previous_status ?? "in_progress").trim();
    const prev = jobStatusAfterResumeFromOnHold(prevRaw as Job["status"]);
    const timerBasis = { ...job, status: "on_hold" as Job["status"] };
    const patch: Partial<Job> = {
      status: prev,
      ...schedule,
      scheduled_finish_date: finishY || null,
      on_hold_previous_status: null,
      on_hold_at: null,
      on_hold_reason: null,
      on_hold_reason_preset_id: null,
      on_hold_complaint_description: null,
      on_hold_snapshot_scheduled_date: null,
      on_hold_snapshot_scheduled_start_at: null,
      on_hold_snapshot_scheduled_end_at: null,
      on_hold_snapshot_scheduled_finish_date: null,
      ...statusChangePartnerTimerPatch(timerBasis, prev),
      ...statusChangeOfficeTimerPatch(timerBasis, prev),
    };
    setResumeSaving(true);
    try {
      const updated = await handleJobUpdate(job.id, patch, { silent: true, notifyPartner: false });
      if (updated) {
        void logAudit({
          entityType: "job",
          entityId: job.id,
          entityRef: job.reference,
          action: "status_changed",
          fieldName: "status",
          oldValue: job.status,
          newValue: prev,
          userId: profile?.id,
          userName: profile?.full_name,
        }).catch(() => {});
        setResumeJobOpen(false);
        toast.success("Job resumed");
        try {
          await bumpLinkedInvoiceAmountsToJobSchedule(updated);
        } catch {
          /* non-blocking */
        }
        try {
          await releaseLinkedInvoicesForJob(getSupabase(), updated.reference);
        } catch (e) {
          console.error("release linked invoices failed", e);
        }
        if (updated.partner_id) {
          notifyAssignedPartnerAboutJob({
            partnerId: updated.partner_id,
            job: updated,
            kind: "job_status_changed",
            statusLabel: statusConfig[prev]?.label ?? prev,
          });
          // Resume always sets a (possibly new) arrival — email the partner
          // with old snapshot vs new schedule so they see the changed info.
          void notifyPartnerJobChange({
            jobId: updated.id,
            jobReference: updated.reference,
            kind: "rescheduled",
            oldDateLine:
              formatJobScheduleLine({
                scheduled_date: job.on_hold_snapshot_scheduled_date,
                scheduled_start_at: job.on_hold_snapshot_scheduled_start_at,
                scheduled_end_at: job.on_hold_snapshot_scheduled_end_at,
                scheduled_finish_date: job.on_hold_snapshot_scheduled_finish_date,
              }) || "Previously scheduled",
            oldTimeLine: null,
            newDateLine: formatJobScheduleLine(updated) || "New schedule",
            newTimeLine: null,
            skipPush: true,
          });
          void notifyClientReschedule({
            jobId: updated.id,
            oldDateLine:
              formatJobScheduleLine({
                scheduled_date: job.on_hold_snapshot_scheduled_date,
                scheduled_start_at: job.on_hold_snapshot_scheduled_start_at,
                scheduled_end_at: job.on_hold_snapshot_scheduled_end_at,
                scheduled_finish_date: job.on_hold_snapshot_scheduled_finish_date,
              }) || "Previously scheduled",
            newDateLine: formatJobScheduleLine(updated) || "New schedule",
          });
        }
      }
    } finally {
      setResumeSaving(false);
    }
  }, [
    job,
    resumeArrivalDate,
    resumeArrivalTime,
    resumeArrivalWindowMins,
    resumeExpectedFinishDate,
    isOneOffScheduleUi,
    isRecurringSeriesJob,
    handleJobUpdate,
    profile?.id,
    profile?.full_name,
  ]);

  /**
   * Abre a revisão final — a mesma, venha de onde vier.
   *
   * São quatro portas para este modal: o botão do topo, o ⋮ → Finish, o modal
   * de retomar, o `?action=approve` vindo do Beacon, e agora o botão da aba
   * Reports. Todas repetiam o mesmo bloco de setState, e o carregamento do
   * modal é chaveado em `validateCompleteOpen`, não em quem abriu: entrar por
   * uma porta ou por outra dá exatamente no mesmo.
   */
  const openFinalReview = useCallback(() => {
    setOwnerApprovalChecked(true);
    setValidateCompleteOpen(true);
  }, []);

  /**
   * Recarrega o job LOCAL além da árvore do servidor: o `job` desta tela vive
   * em useState, então `router.refresh()` sozinho não mostra o relatório que
   * acabou de ser salvo — a pessoa via a aba velha e apertava F5 na mão, que
   * era exatamente o que o modal existia pra evitar.
   */
  const recarregarJob = useCallback(() => {
    if (id) {
      void getJob(id).then((j) => {
        if (j) setJob(j);
      });
    }
    router.refresh();
  }, [id, router]);

  const openCompleteFromResumeModal = useCallback(() => {
    setResumeJobOpen(false);
    openFinalReview();
  }, [openFinalReview]);

  const handleResumeModalAction = useCallback(async () => {
    if (resumeAction === "cancel") {
      const cancelled = await handleConfirmOfficeCancel();
      if (cancelled) setResumeJobOpen(false);
      return;
    }
    if (resumeAction === "complete") {
      openCompleteFromResumeModal();
      return;
    }
    await confirmResumeJob();
  }, [resumeAction, handleConfirmOfficeCancel, openCompleteFromResumeModal, confirmResumeJob]);

  /** When the job is part of an active recurring series, intercept the
   *  update by routing through the RecurringEditScopeDialog. The user picks
   *  whether to apply this only / this and following / entire series. */
  const dispatchRecurrenceAware = useCallback(
    (j: Job, patch: Partial<Job>, actionLabel: string) => {
      if (j.recurrence_series_id && !j.recurrence_detached_at) {
        setRecurringScopePending({
          jobId: j.id,
          patch,
          sequenceIndex: j.recurrence_sequence_index ?? null,
          actionLabel,
        });
      } else {
        void handleJobUpdate(j.id, patch);
      }
    },
    [handleJobUpdate],
  );

  /** Shared with Details schedule strip and the ⋮ “Reschedule & confirm” modal — no network. */
  const buildSchedulePatchForInputs = useCallback(
    (
      j: Job,
      startDate: string,
      startTime: string,
      windowMinsStr: string,
      expectedFinishDate: string,
      opts?: { oneOff?: boolean },
    ): Partial<Job> | null => {
      const oneOff = opts?.oneOff === true;
      const d = startDate.trim();
      const tFrom = startTime.trim();
      const expectedTrim = expectedFinishDate.trim();
      const wm = windowMinsStr.trim();
      const windowMins = wm ? Number(wm) : NaN;
      const hasWindow = Number.isFinite(windowMins) && windowMins > 0;
      const arrivalDayForCompare = d || (typeof j.scheduled_date === "string" ? j.scheduled_date.trim().slice(0, 10) : "");

      if (!oneOff && expectedTrim && arrivalDayForCompare && expectedTrim < arrivalDayForCompare) {
        toast.error("Expected finish date must be on or after the arrival date.");
        return null;
      }

      if (!d) {
        return {
          scheduled_date: null,
          scheduled_start_at: null,
          scheduled_end_at: null,
          scheduled_finish_date: null,
        } as unknown as Partial<Job>;
      }

      if (!oneOff && !expectedTrim) {
        toast.error("Expected finish date is required when a start date is set.");
        return null;
      }

      const finishForPatch = oneOff ? null : expectedTrim;

      if (!tFrom) {
        return {
          scheduled_date: d,
          scheduled_start_at: null,
          scheduled_end_at: null,
          scheduled_finish_date: finishForPatch,
        } as unknown as Partial<Job>;
      }

      if (wm !== "" && !hasWindow) {
        toast.error("Choose a valid arrival window length.");
        return null;
      }

      const hasPartner = !!(j.partner_id?.trim());
      if (hasPartner && !hasWindow) {
        toast.error("Choose an arrival window length when a partner is assigned.");
        return null;
      }

      // Treat the form's date+time as UK wall-clock and persist as proper UTC.
      const scheduled_start_at = ukWallClockToUtcIso(d, tFrom);
      if (!scheduled_start_at) {
        toast.error("Invalid arrival date or time.");
        return null;
      }
      let scheduled_end_at: string | null = null;
      if (hasWindow) {
        const startMs = new Date(scheduled_start_at).getTime();
        const endMs = startMs + windowMins * 60_000;
        if (!(endMs > startMs)) {
          toast.error("Arrival window must end after the start time.");
          return null;
        }
        scheduled_end_at = new Date(endMs).toISOString();
      }

      return {
        scheduled_date: d,
        scheduled_start_at,
        scheduled_end_at,
        scheduled_finish_date: finishForPatch,
      } as Partial<Job>;
    },
    [],
  );

  const openQuickReschedule = useCallback(() => {
    if (!job) return;
    const agenda = inputsDaAgendaDoJob(job, isOneOffScheduleUi);
    setQrDate(agenda.date);
    setQrTime(agenda.time);
    setQrWindowMins(agenda.windowMins);
    setQrExpectedFinish(agenda.finish);
    setQrPartnerId(job.partner_id ?? "");
    setQrCatalogServiceId(job.catalog_service_id ?? "");
    setQrClientPrice(String(job.client_price ?? 0));
    setQrPartnerCost(String(job.partner_cost ?? 0));
    setQrNotify(!jobDataAConfirmar(job));
    setQrSemData(jobDataAConfirmar(job));
    setQuickRescheduleOpen(true);
  }, [job, isOneOffScheduleUi]);

  const confirmQuickReschedule = useCallback(async () => {
    if (!job) return;
    const effective = { ...job, partner_id: qrPartnerId?.trim() ? qrPartnerId.trim() : null } as Job;
    // Sem data: limpa a agenda e o parceiro; o job volta a "unassigned" e aparece como Date TBC.
    const schedulePatch = qrSemData
      ? ({ scheduled_date: null, scheduled_start_at: null, scheduled_end_at: null, scheduled_finish_date: null, status: "unassigned" } as unknown as Partial<Job>)
      : buildSchedulePatchForInputs(
      effective,
      qrDate,
      qrTime,
      qrWindowMins,
      isOneOffScheduleUi ? "" : qrExpectedFinish,
      { oneOff: isOneOffScheduleUi },
    );
    if (!schedulePatch) return;


    const svc = qrCatalogServiceId.trim()
      ? catalogServicesJobType.find((c) => c.id === qrCatalogServiceId.trim())
      : undefined;
    const titlePatch: Partial<Job> = {};
    if (qrCatalogServiceId.trim() && svc) {
      titlePatch.catalog_service_id = qrCatalogServiceId.trim();
      titlePatch.title = normalizeTypeOfWork(svc.name) || svc.name;
    }

    const pid = qrSemData ? "" : qrPartnerId.trim();
    const partnerRow = pid ? partners.find((p) => p.id === pid) : undefined;

    const merged: Partial<Job> = {
      ...schedulePatch,
      ...titlePatch,
      partner_id: pid || null,
      partner_name: partnerRow ? (partnerRow.company_name?.trim() || partnerRow.contact_name) : null,
    };

    if (job.recurrence_series_id && !job.recurrence_detached_at) {
      setRecurringScopePending({
        jobId: job.id,
        patch: merged,
        sequenceIndex: job.recurrence_sequence_index ?? null,
        actionLabel: "reschedule",
        notify: qrNotify,
      });
      setQuickRescheduleOpen(false);
      toast.success("Choose how to apply this change to the series.");
      return;
    }

    setQuickRescheduleSaving(true);
    try {
      const prev = job;
      const updated = await handleJobUpdate(job.id, merged, { silent: true, notifyPartner: qrNotify });
      if (!updated) return;
      await logFieldChanges(
        "job",
        prev.id,
        prev.reference,
        prev as unknown as Record<string, unknown>,
        merged as Record<string, unknown>,
        profile?.id,
        profile?.full_name,
      );
      try {
        await bumpLinkedInvoiceAmountsToJobSchedule(updated);
      } catch {
        /* non-blocking */
      }
      await syncSelfBillAfterJobChange(updated);
      try {
        await reconcileJobCustomerPaymentFlags(getSupabase(), updated.id);
      } catch {
        /* non-blocking */
      }
      await refreshJobFinance();
      setScheduleDate(qrSemData ? "" : qrDate.trim());
      setScheduleTime(qrSemData ? "" : qrTime.trim());
      setScheduleWindowMins(qrSemData ? "" : qrWindowMins.trim());
      setScheduleExpectedFinishDate(qrSemData || isOneOffScheduleUi ? "" : qrExpectedFinish.trim());
      setQuickRescheduleOpen(false);
      toast.success(
        qrSemData
          ? "Date removed: the job stays in Action required as Date TBC until the customer confirms a day."
          : !pid
            ? "Booking updated. No partner yet, so nobody was emailed."
            : qrNotify
              ? "Booking updated. Customer and partner notified."
              : "Booking updated silently. Nobody was notified.",
      );
    } finally {
      setQuickRescheduleSaving(false);
    }
  }, [
    job,
    qrDate,
    qrTime,
    qrWindowMins,
    qrExpectedFinish,
    qrPartnerId,
    qrCatalogServiceId,
    qrNotify,
    qrSemData,
    partners,
    catalogServicesJobType,
    buildSchedulePatchForInputs,
    isOneOffScheduleUi,
    handleJobUpdate,
    profile?.id,
    profile?.full_name,
    refreshJobFinance,
  ]);

  const jobMoneyClientCashContext = useMemo((): JobMoneyDrawerClientCashContext | undefined => {
    if (!job) return undefined;
    const sched = Number(job.customer_deposit ?? 0);
    const paid = customerPayments.filter((p) => p.type === "customer_deposit").reduce((s, p) => s + Number(p.amount), 0);
    return { depositScheduled: sched, depositRemaining: Math.max(0, sched - paid) };
  }, [job, customerPayments]);

  const jobCatalogService = useMemo(() => {
    if (!job || catalogServicesJobType.length === 0) return null;
    const byId = job.catalog_service_id?.trim();
    if (byId) {
      const hit = catalogServicesJobType.find((s) => s.id === byId);
      if (hit) return hit;
    }
    const titleOut = normalizeTypeOfWork(job.title || job.job_type || "") || job.job_type || job.title || "";
    const key = titleOut.trim().toLowerCase();
    if (!key) return null;
    return (
      catalogServicesJobType.find((s) => {
        const a = (normalizeTypeOfWork(s.name) || s.name || "").trim().toLowerCase();
        return a === key || a.includes(key) || key.includes(a);
      }) ?? null
    );
  }, [job, catalogServicesJobType]);

  const moneyDrawerCatalogAddonOptions = useMemo(() => {
    if (!jobCatalogService) return [];
    return resolveCatalogAddonChargeOptions(jobCatalogService, moneyDrawerAccountPrice);
  }, [jobCatalogService, moneyDrawerAccountPrice]);

  useEffect(() => {
    if (!moneyDrawerOpen) return;
    if (catalogServicesJobType.length > 0) return;
    let cancelled = false;
    listCatalogServicesForPicker()
      .then((rows) => {
        if (!cancelled) setCatalogServicesJobType(rows);
      })
      .catch(() => {
        if (!cancelled) setCatalogServicesJobType([]);
      });
    return () => {
      cancelled = true;
    };
  }, [moneyDrawerOpen, catalogServicesJobType.length]);

  useEffect(() => {
    const serviceId = jobCatalogService?.id?.trim();
    if (!moneyDrawerOpen || !serviceId || !job?.client_id?.trim()) {
      queueMicrotask(() => setMoneyDrawerAccountPrice(null));
      return;
    }
    let cancelled = false;
    void (async () => {
      try {
        const c = await getClient(job.client_id!.trim());
        const aid = c?.source_account_id?.trim();
        if (!aid) {
          if (!cancelled) setMoneyDrawerAccountPrice(null);
          return;
        }
        const row = await getAccountServicePrice(aid, serviceId).catch(() => null);
        if (!cancelled) setMoneyDrawerAccountPrice(row);
      } catch {
        if (!cancelled) setMoneyDrawerAccountPrice(null);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [moneyDrawerOpen, jobCatalogService?.id, job?.client_id]);

  const cczParkingFieldTooltipText = useMemo(() => {
    const lines = [
      `CCZ is only available for central London postcodes (TfL Congestion Charge / Zone 1 core: EC1–4, WC1–2, W1, SW1, SE1). Outside that list the control stays off. Inside the list you still choose whether to apply the ${formatCurrency(accessFees.cczFeeGbp)} fee — it is not turned on automatically.`,
    ];
    if (!cczEligibleAddress && job?.in_ccz) {
      lines.push(
        "This job has CCZ enabled in the database, but the current address is outside the central London postcode list — no CCZ surcharge is applied until you save an eligible address and turn CCZ on.",
      );
    }
    return lines.join("\n\n");
  }, [cczEligibleAddress, job?.in_ccz, accessFees.cczFeeGbp]);

  const handleMoneyDrawerSubmit = useCallback(
    async (payload: JobMoneySubmitPayload) => {
      if (!job) return;
      setMoneySubmitting(true);
      try {
        const linkedPartnerExtra =
          payload.flow === "client_extra" && payload.linkedPartnerExtra
            ? payload.linkedPartnerExtra
            : undefined;
        const linkedGroupId =
          linkedPartnerExtra
            ? (globalThis.crypto?.randomUUID?.() ?? `${Date.now()}`)
            : undefined;
        let workingJob: Job = job;
        const actions: JobMoneySubmitPayload[] = [payload];
        if (linkedPartnerExtra) {
          const p = linkedPartnerExtra;
          actions.push({
            flow: "partner_extra",
            amount: p.amount,
            paymentDate: payload.paymentDate,
            method: "other",
            note: `${p.extraType} — ${p.extraReason}`,
            extraType: p.extraType,
            extraReason: p.extraReason,
          });
        }

        for (const actionPayload of actions) {
          const reasonForSubmit =
            actionPayload.flow === "client_extra"
              ? encodeClientExtraReason(
                  actionPayload.extraReason ?? "",
                  Boolean(actionPayload.clientProofConfirmed),
                )
              : actionPayload.extraReason;
          const updated = await executeJobMoneyAction({
            job: workingJob,
            mode: actionPayload.flow,
            amount: actionPayload.amount,
            paymentDate: actionPayload.paymentDate,
            method: actionPayload.method,
            note: actionPayload.note,
            extraType: actionPayload.extraType,
            extraReason: reasonForSubmit,
            actorUserId: profile?.id ?? undefined,
            actorUserName: profile?.full_name ?? undefined,
            linkedGroupId,
            customerPayments,
            partnerPayments,
            ...(actionPayload.flow === "client_pay" && actionPayload.clientPayApplyAs
              ? { clientPayApplyAs: actionPayload.clientPayApplyAs }
              : {}),
            ...(actionPayload.paymentLedgerLabel?.trim()
              ? { paymentLedgerLabel: actionPayload.paymentLedgerLabel.trim() }
              : {}),
            ...(actionPayload.flow === "partner_extra" && actionPayload.partnerDeduction
              ? { partnerDeduction: true }
              : {}),
          });
          if (
            isJobExtraEntriesTableUnavailable() &&
            (actionPayload.flow === "client_extra" || actionPayload.flow === "partner_extra")
          ) {
            const localId = `local-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
            setExtraHistory((prev) => [
              {
                id: localId,
                idRaw: localId,
                side: actionPayload.flow === "client_extra" ? "client" : "partner",
                amount: actionPayload.amount,
                extraType: (() => {
                  const et = actionPayload.extraType?.trim() || "Extra";
                  if (
                    actionPayload.flow === "partner_extra" &&
                    actionPayload.partnerDeduction &&
                    !isJobExtraDiscountExtraType(et)
                  ) {
                    return `Discount — ${et}`;
                  }
                  return et;
                })(),
                reason: actionPayload.extraReason?.trim() || "",
                clientConfirmed:
                  actionPayload.flow === "client_extra"
                    ? Boolean(actionPayload.clientProofConfirmed)
                    : undefined,
                createdAt: new Date().toISOString(),
                userName: profile?.full_name ?? undefined,
                allocation: (() => {
                  const et = actionPayload.extraType?.trim() ?? "";
                  if (actionPayload.flow === "client_extra") {
                    const a = customerExtraLedgerAllocation(et);
                    return a === "materials" ? "materials" : a === "labour" ? "labour" : "extras";
                  }
                  return actionPayload.extraType?.trim().toUpperCase() === "MATERIALS"
                    ? "materials"
                    : actionPayload.partnerDeduction || isJobExtraDiscountExtraType(et)
                      ? partnerDiscountAllocationFromExtraType(et)
                      : "partner_cost";
                })(),
                linkedGroupId: linkedGroupId ?? null,
              },
              ...prev,
            ]);
          }
          if (actionPayload.flow === "client_extra") {
            const et = actionPayload.extraType?.trim() ?? "";
            const alloc = customerExtraLedgerAllocation(et);
            if (alloc === "extras" || alloc === "materials") {
              const delta = signedLedgerDisplayAmount(et, actionPayload.amount);
              setClientExtrasUiValue((v) => Math.round((v + delta) * 100) / 100);
            }
          } else if (actionPayload.flow === "partner_extra") {
            const et = actionPayload.extraType?.trim() ?? "";
            const typeUpper = et.toUpperCase();
            const isMaterials =
              typeUpper === "MATERIALS" || (isJobExtraDiscountExtraType(et) && typeUpper.includes("MATERIAL"));
            if (!isMaterials) {
              const delta =
                actionPayload.partnerDeduction
                  ? -Math.abs(Number(actionPayload.amount) || 0)
                  : signedLedgerDisplayAmount(et, actionPayload.amount);
              setPartnerExtrasUiValue((v) => Math.round((v + delta) * 100) / 100);
            }
            /* Materials line reads from job.materials_cost after save — do not fold into extra/ccz/parking breakdown. */
            if (!isMaterials) {
              const type: "ccz" | "parking" | "extra" =
                typeUpper === "CCZ"
                  ? "ccz"
                  : typeUpper === "PARKING"
                    ? "parking"
                    : "extra";
              const delta =
                actionPayload.partnerDeduction
                  ? -Math.abs(Number(actionPayload.amount) || 0)
                  : signedLedgerDisplayAmount(et, actionPayload.amount);
              setPartnerExtraBreakdownUi((prev) => ({
                ...prev,
                [type]: Math.round(((prev[type] ?? 0) + delta) * 100) / 100,
              }));
            }
          }
          workingJob = updated;
          setJob(updated);
          const fieldName =
            actionPayload.flow === "client_pay"
              ? "customer_payment"
              : actionPayload.flow === "client_extra"
                ? "customer_extra_charge"
                : actionPayload.flow === "partner_pay"
                  ? "partner_payment"
                  : "partner_extra_payout";
          void logAudit({
            entityType: "job",
            entityId: job.id,
            entityRef: job.reference,
            action: actionPayload.flow === "client_pay" || actionPayload.flow === "partner_pay" ? "payment" : "updated",
            fieldName,
            newValue: formatCurrency(actionPayload.amount),
            userId: profile?.id,
            userName: profile?.full_name,
            metadata: {
              mode: actionPayload.flow,
              method: actionPayload.method,
              date: actionPayload.paymentDate,
              ...(actionPayload.note.trim() ? { note: actionPayload.note.trim() } : {}),
              ...(actionPayload.extraType?.trim() ? { extra_type: actionPayload.extraType.trim() } : {}),
              ...(actionPayload.extraReason?.trim() ? { extra_reason: actionPayload.extraReason.trim() } : {}),
              ...(actionPayload.flow === "client_extra"
                ? { client_proof_confirmed: Boolean(actionPayload.clientProofConfirmed) }
                : {}),
              ...(linkedGroupId ? { linked_group_id: linkedGroupId } : {}),
              ...(actionPayload.flow === "client_pay" && actionPayload.clientPayApplyAs
                ? { client_pay_apply_as: actionPayload.clientPayApplyAs }
                : {}),
            },
          }).catch(() => {});
        }
        const toastMsg =
          payload.flow === "client_extra" && payload.linkedPartnerExtra
            ? "Client and partner extras added"
            : payload.flow === "client_pay"
              ? "Payment recorded"
              : payload.flow === "client_extra"
                ? isJobExtraDiscountExtraType(payload.extraType)
                  ? "Client discount saved"
                  : "Extra charge added"
                : payload.flow === "partner_pay"
                  ? "Payout recorded"
                  : payload.partnerDeduction || isJobExtraDiscountExtraType(payload.extraType)
                    ? "Partner deduction saved"
                    : "Extra payout added";
        /**
         * Extra somado, link de cobrança na mão.
         *
         * O link sai AQUI e não no formulário de propósito: `/pay/REF?amount=`
         * limita a cobrança ao saldo aberto no clique, e antes de o extra estar
         * salvo esse saldo ainda não o inclui. Um link copiado de um formulário
         * abandonado cobraria o valor antigo do cliente.
         *
         * Só para cobrança do cliente: desconto não se cobra, e extra de
         * parceiro é dinheiro que sai, não que entra.
         */
        const extraCobravel =
          payload.flow === "client_extra" &&
          !isJobExtraDiscountExtraType(payload.extraType) &&
          Number(payload.amount) > 0;
        const faturaDoExtra = extraCobravel
          ? ((job.invoice_id ? jobInvoices.find((i) => i.id === job.invoice_id) : undefined) ?? jobInvoices[0])
          : undefined;
        const linkDoExtra = faturaDoExtra?.reference
          ? invoicePayLinkForAmount(faturaDoExtra.reference, Number(payload.amount))
          : null;

        if (linkDoExtra) {
          toast.success(toastMsg, {
            duration: 12000,
            description: `Pay link for £${Number(payload.amount).toFixed(2)}`,
            action: {
              label: "Copy payment link",
              onClick: () => {
                void navigator.clipboard
                  .writeText(linkDoExtra)
                  .then(() => toast.success("Pay link copied"))
                  .catch(() => toast.error("Could not copy — the link is in the invoice screen"));
              },
            },
          });
        } else {
          toast.success(toastMsg);
        }
        setMoneyDrawerOpen(false);
        setMoneyDrawerFlow(null);
        setMoneyDrawerInitialExtraType(undefined);
        await refreshJobFinance();
      } catch (e) {
        const msg =
          e instanceof Error
            ? e.message
            : typeof e === "object" && e !== null && "message" in (e as object)
              ? String((e as { message: unknown }).message)
              : "Could not save";
        console.error("Job money action failed", e);
        toast.error(msg);
      } finally {
        setMoneySubmitting(false);
      }
    },
    [job, customerPayments, partnerPayments, profile?.id, profile?.full_name, refreshJobFinance],
  );

  const confirmDeletePayment = useCallback(async () => {
    if (!deletePaymentTarget || !job) return;
    setDeletingPayment(true);
    try {
      await deleteJobPayment(deletePaymentTarget.id);
      void logAudit({
        entityType: "job", entityId: job.id, entityRef: job.reference,
        action: "deleted",
        fieldName: "payment",
        oldValue: formatCurrency(deletePaymentTarget.amount),
        userId: profile?.id, userName: profile?.full_name,
        metadata: { payment_type: deletePaymentTarget.type },
      }).catch(() => {});
      await refreshJobFinance();
      toast.success("Payment removed");
    } catch {
      toast.error("Failed to remove payment");
    } finally {
      setDeletingPayment(false);
      setDeletePaymentTarget(null);
    }
  }, [deletePaymentTarget, job, profile?.id, profile?.full_name, refreshJobFinance]);

  const openFinanceHub = useCallback((side: "client" | "partner") => {
    setFinanceHubTab(side);
    setFinanceHubOpen(true);
  }, []);

  const bucketHasLedgerEntries = useCallback(
    (side: "client" | "partner", bucket: ExtraHistoryBucket) =>
      extraHistory
        .filter((row) => row.side === side)
        .some((row) => extraHistoryBucket(row.extraType) === bucket),
    [extraHistory],
  );

  const handleDeleteExtraEntry = useCallback(
    (entry: ExtraHistoryEntry) => {
      if (isFallbackExtraEntry(entry)) return;
      const hasLinkedPartner =
        entry.side === "client" &&
        Boolean(entry.linkedGroupId) &&
        extraHistory.some(
          (row) =>
            row.side === "partner" &&
            row.linkedGroupId &&
            row.linkedGroupId === entry.linkedGroupId &&
            !isFallbackExtraEntry(row),
        );
      setDeleteExtraTarget(entry);
      setDeleteLinkedPartnerAlso(hasLinkedPartner);
    },
    [extraHistory],
  );

  const confirmDeleteExtraEntry = useCallback(async () => {
    if (!deleteExtraTarget || !job) return;
    setConfirmingDeleteExtra(true);
    setDeletingExtraId(deleteExtraTarget.idRaw);
    try {
      const targets: ExtraHistoryEntry[] =
        deleteExtraTarget.side === "client" &&
        Boolean(deleteExtraTarget.linkedGroupId) &&
        deleteLinkedPartnerAlso
          ? extraHistory.filter(
              (row) =>
                row.linkedGroupId &&
                row.linkedGroupId === deleteExtraTarget.linkedGroupId &&
                !isFallbackExtraEntry(row),
            )
          : [deleteExtraTarget];

      let workingJob: Job = job;
      for (const entry of targets) {
        if (entry.side === "client") {
          const rawAlloc = entry.allocation ?? "extras";
          const allocation =
            rawAlloc === "materials" ? "materials" : rawAlloc === "labour" ? "labour" : "extras";
          const mag = Math.abs(Number(entry.amount));
          const discount = isJobExtraDiscountExtraType(entry.extraType);
          const patch = discount
            ? applyCustomerExtraPatch(workingJob, mag, allocation)
            : reverseCustomerExtraPatch(workingJob, mag, allocation);
          if (Object.keys(patch).length > 0) {
            const updated = await updateJob(workingJob.id, patch);
            await bumpLinkedInvoiceAmountsToJobSchedule(updated);
            await syncSelfBillAfterJobChange(updated);
            await reconcileJobCustomerPaymentFlags(getSupabase(), workingJob.id);
            workingJob = updated;
            setJob(updated);
          }
        } else {
          const allocation = entry.allocation === "materials" ? "materials" : "partner_cost";
          const mag = Math.abs(Number(entry.amount));
          const discount = isJobExtraDiscountExtraType(entry.extraType);
          const patch = discount
            ? applyPartnerExtraPatch(workingJob, mag, allocation)
            : reversePartnerExtraPatch(workingJob, mag, allocation);
          if (Object.keys(patch).length > 0) {
            const updated = await updateJob(workingJob.id, patch);
            await syncSelfBillAfterJobChange(updated);
            workingJob = updated;
            setJob(updated);
          }
        }

        if (!entry.idRaw.startsWith("local-")) {
          await softDeleteJobExtraEntry({
            id: entry.idRaw,
            deletedBy: profile?.id,
            deletedByName: profile?.full_name ?? undefined,
            reason: "Removed from job card extra history",
          });
        }

        void logAudit({
          entityType: "job",
          entityId: job.id,
          entityRef: job.reference,
          action: "deleted",
          fieldName: entry.side === "client" ? "customer_extra_charge" : "partner_extra_payout",
          oldValue: formatCurrency(entry.amount),
          userId: profile?.id,
          userName: profile?.full_name,
          metadata: {
            extra_entry_id: entry.idRaw,
            extra_type: entry.extraType,
            extra_reason: entry.reason,
            ...(entry.linkedGroupId ? { linked_group_id: entry.linkedGroupId } : {}),
            ...(deleteLinkedPartnerAlso && deleteExtraTarget.side === "client" ? { delete_linked_partner: true } : {}),
          },
        }).catch(() => {});
      }

      setExtraHistory((prev) => prev.filter((row) => !targets.some((target) => target.idRaw === row.idRaw)));
      await refreshJobFinance();
      toast.success(
        targets.length > 1
          ? "Client and linked partner extras removed"
          : "Extra removed",
      );
    } catch {
      toast.error("Could not remove extra");
    } finally {
      setDeletingExtraId(null);
      setConfirmingDeleteExtra(false);
      setDeleteExtraTarget(null);
      setDeleteLinkedPartnerAlso(false);
    }
  }, [
    deleteExtraTarget,
    job,
    deleteLinkedPartnerAlso,
    extraHistory,
    profile?.id,
    profile?.full_name,
    refreshJobFinance,
  ]);

  /** One extra, written on top of the job it is given and returned updated, so
   *  saving three edited extras in a row never reverses the previous one. */
  const persistExtraEntryEdit = useCallback(
    async (
      baseJob: Job,
      entry: ExtraHistoryEntry,
      newMag: number,
      reasonTrim: string,
      clientConfirmed: boolean,
    ): Promise<Job> => {
      const oldMag = Math.round(Math.abs(Number(entry.amount)) * 100) / 100;
      let workingJob: Job = baseJob;
      const discount = isJobExtraDiscountExtraType(entry.extraType);

      if (Math.abs(newMag - oldMag) >= 0.009) {
        if (entry.side === "client") {
          const allocation =
            entry.allocation === "materials"
              ? "materials"
              : entry.allocation === "labour"
                ? "labour"
                : customerExtraLedgerAllocation(entry.extraType);
          const reversePatch = discount
            ? applyCustomerExtraPatch(workingJob, oldMag, allocation)
            : reverseCustomerExtraPatch(workingJob, oldMag, allocation);
          if (Object.keys(reversePatch).length > 0) {
            workingJob = await updateJob(workingJob.id, reversePatch);
          }
          const applyPatch = discount
            ? reverseCustomerExtraPatch(workingJob, newMag, allocation)
            : applyCustomerExtraPatch(workingJob, newMag, allocation);
          if (Object.keys(applyPatch).length > 0) {
            workingJob = await updateJob(workingJob.id, applyPatch);
            await bumpLinkedInvoiceAmountsToJobSchedule(workingJob);
            await syncSelfBillAfterJobChange(workingJob);
            await reconcileJobCustomerPaymentFlags(getSupabase(), workingJob.id);
          }
        } else {
          const allocation =
            entry.allocation === "materials"
              ? "materials"
              : discount
                ? partnerDiscountAllocationFromExtraType(entry.extraType)
                : "partner_cost";
          const reversePatch = discount
            ? applyPartnerExtraPatch(workingJob, oldMag, allocation)
            : reversePartnerExtraPatch(workingJob, oldMag, allocation);
          if (Object.keys(reversePatch).length > 0) {
            workingJob = await updateJob(workingJob.id, reversePatch);
          }
          const applyPatch = discount
            ? reversePartnerExtraPatch(workingJob, newMag, allocation)
            : applyPartnerExtraPatch(workingJob, newMag, allocation);
          if (Object.keys(applyPatch).length > 0) {
            workingJob = await updateJob(workingJob.id, applyPatch);
            await syncSelfBillAfterJobChange(workingJob);
          }
        }
      }

      if (!entry.idRaw.startsWith("local-")) {
        const storedReason =
          entry.side === "client" ? encodeClientExtraReason(reasonTrim, clientConfirmed) : reasonTrim;
        await updateJobExtraEntry({ id: entry.idRaw, amount: newMag, reason: storedReason });
      }

      setExtraHistory((prev) =>
        prev.map((row) =>
          row.idRaw === entry.idRaw
            ? {
                ...row,
                amount: newMag,
                reason: reasonTrim,
                clientConfirmed: entry.side === "client" ? clientConfirmed : row.clientConfirmed,
              }
            : row,
        ),
      );

      void logAudit({
        entityType: "job",
        entityId: workingJob.id,
        entityRef: workingJob.reference,
        action: "updated",
        fieldName: entry.side === "client" ? "customer_extra_charge" : "partner_extra_payout",
        oldValue: formatCurrency(oldMag),
        newValue: formatCurrency(newMag),
        userId: profile?.id,
        userName: profile?.full_name,
        metadata: {
          extra_entry_id: entry.idRaw,
          extra_type: entry.extraType,
          extra_reason: reasonTrim,
        },
      }).catch(() => {});

      return workingJob;
    },
    [profile?.id, profile?.full_name],
  );

  useEffect(() => {
    if (!job?.id || !profile?.id) return;
    if (job.owner_id) return;
    if (ownerKeepUnassignedRef.current.has(job.id)) return;
    if (autoOwnerFillRef.current.has(job.id)) return;
    autoOwnerFillRef.current.add(job.id);
    (async () => {
      try {
        const updated = await updateJob(job.id, {
          owner_id: profile.id,
          owner_name: profile.full_name ?? undefined,
        });
        setJob(updated);
      } catch {
        // silent fallback: keeps UI stable even if owner autofill fails
      }
    })();
  }, [job?.id, job?.owner_id, profile?.id, profile?.full_name]);

  const handleSendReportAndInvoice = useCallback(async (opts?: {
    reviewSentAt?: string;
    reviewSendMethod?: "email" | "manual";
    jobOverride?: Job;
  }) => {
    const j = opts?.jobOverride ?? jobRef.current;
    if (!j) return;
    const gate = canSendReportAndRequestFinalPayment(j);
    if (!gate.ok) {
      toast.error(gate.message ?? "Cannot proceed");
      return;
    }
    const updated = await handleJobUpdate(
      j.id,
      buildJobReviewApprovalPatch({
        reviewSentAt: opts?.reviewSentAt,
        reviewSendMethod: opts?.reviewSendMethod,
      }),
      { notifyPartner: false },
    );
    if (!updated) return;
    try {
      const financeAnchorDate = resolveJobCompletionInstant(updated) ?? new Date();
      const [linked, dueForAnchor, linkedSelfBills] = await Promise.all([
        listInvoicesLinkedToJob(updated.reference, updated.invoice_id),
        getInvoiceDueDateIsoForClient(updated.client_id ?? null, financeAnchorDate, undefined, {
          jobKind: updated.job_kind ?? "one_off",
          scheduleJob: updated,
        }),
        updated.partner_id?.trim()
          ? listSelfBillsLinkedToJob(updated.reference, updated.self_bill_id ?? null)
          : Promise.resolve([] as Awaited<ReturnType<typeof listSelfBillsLinkedToJob>>),
      ]);
      const linkedSbForDue =
        updated.self_bill_id
          ? linkedSelfBills.find((s) => s.id === updated.self_bill_id)
          : linkedSelfBills[0];
      const weekEndForDue =
        linkedSbForDue?.week_end?.trim() && /^\d{4}-\d{2}-\d{2}$/.test(linkedSbForDue.week_end.trim())
          ? linkedSbForDue.week_end.trim()
          : getWeekBoundsForDate(financeAnchorDate).weekEnd;
      const partnerTermsForDue = updated.partner_id?.trim()
        ? await fetchPartnerPaymentTermsSafe(updated.partner_id)
        : null;
      const partnerDueForAnchor = updated.partner_id?.trim()
        ? computePartnerSelfBillDueIso(
            weekEndForDue,
            partnerTermsForDue,
            partnerPayoutStandardTerms,
            partnerPayoutReferenceYmd,
          )
        : null;
      const primaryInvoice =
        (updated.invoice_id ? linked.find((i) => i.id === updated.invoice_id) : undefined) ??
        linked.find((i) => i.invoice_kind === "combined" || i.invoice_kind === "weekly_batch") ??
        linked[0];
      const invoiceId = await createDocumentAsDraft("invoice", updated, {
        amount: jobCustomerTotal(updated),
        financeAnchorDate,
        dueDate: dueForAnchor,
      });
      const partnerPaid = sumPartnerRecordedPayoutsForCap(partnerPayments);
      const partnerDue = Math.max(0, partnerPaymentCap(updated) - partnerPaid);
      const selfBillHint =
        updated.self_bill_id ??
        linkedSelfBills.find((s) => s.status === "accumulating" || s.status === "pending_review" || s.status === "draft")?.id ??
        null;
      const selfBillId =
        updated.partner_id?.trim() && (partnerSelfBillGrossAmount(updated) > 0 || partnerDue > 0.02)
          ? await createDocumentAsDraft("selfbill", updated, { financeAnchorDate, selfBillIdHint: selfBillHint })
          : selfBillHint;
      const selfBillPrev = selfBillId ? linkedSelfBills.find((s) => s.id === selfBillId)?.status ?? "accumulating" : null;
      const invoicePrev = primaryInvoice?.status ?? "draft";
      let invoiceDone = false;
      let selfBillDone = false;
      try {
        if (invoiceId) {
          await finalizeDocument("invoice", invoiceId, {
            amount: jobCustomerTotal(updated),
            status: "pending",
            paid_date: undefined,
            collection_stage: "awaiting_final",
            due_date: dueForAnchor,
          });
          invoiceDone = true;
        }
        if (selfBillId && partnerDueForAnchor) {
          await finalizeDocument("selfbill", selfBillId, {
            status: "awaiting_payment",
            due_date: partnerDueForAnchor,
          });
          selfBillDone = true;
        } else if (selfBillId) {
          await finalizeDocument("selfbill", selfBillId, { status: "awaiting_payment" });
          selfBillDone = true;
        }
      } catch (error) {
        if (invoiceDone && invoiceId) {
          try { await finalizeDocument("invoice", invoiceId, { status: invoicePrev }); } catch { /* best effort */ }
        }
        if (selfBillDone && selfBillId && selfBillPrev) {
          try { await finalizeDocument("selfbill", selfBillId, { status: selfBillPrev }); } catch { /* best effort */ }
        }
        throw error;
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not finalize draft invoice/self-bill.");
      return;
    }
    const depositPaid = customerPayments.filter((p) => p.type === "customer_deposit").reduce((s, p) => s + Number(p.amount), 0);
    const finalPaid = customerPayments.filter((p) => p.type === "customer_final").reduce((s, p) => s + Number(p.amount), 0);
    const paid = depositPaid + finalPaid;
    // O cliente deve preço + extras − promoção da Fixfy (mig 313).
    const bill = jobCustomerTotal(updated);
    const dueAfter = Math.max(0, bill - paid);
    if (dueAfter > 0.02) {
      await handleStatusChange(updated, "awaiting_payment");
    } else {
      const completeCheck = canAdvanceJob(updated, "completed", {
        customerPayments: customerPayments.map((p) => ({ type: p.type, amount: p.amount })),
        partnerPayments: partnerPayments.map((p) => ({ type: p.type, amount: p.amount })),
      });
      if (completeCheck.ok) {
        await handleStatusChange(updated, "completed");
        toast.success("Report sent — no customer balance due; job marked completed.");
      } else {
        await handleStatusChange(updated, "awaiting_payment");
        toast.info(completeCheck.message ?? "Moved to Awaiting payment to settle partner / admin checks.");
      }
    }
  }, [
    handleJobUpdate,
    handleStatusChange,
    customerPayments,
    partnerPayments,
    createDocumentAsDraft,
    finalizeDocument,
  ]);

  const handleValidateAndComplete = useCallback(async (forced = false) => {
    const j = jobRef.current;
    if (!j) return;
    /**
     * Uma atestação, não duas. A segunda pedia que a pessoa jurasse que o
     * relatório chegou ao cliente, um fato que a API da Housekeep prova: o
     * modal agora mostra a hora vinda de `submitted_at` e o bloqueio de envio
     * continua onde sempre esteve, no passo 3.
     */
    if (!ownerApprovalChecked) {
      toast.error("Confirm the review attestation before finalising.");
      return;
    }
    setValidatingComplete(true);
    try {
      let current = j;
      if (current.status === "on_hold") {
        const timerBasis = { ...current, status: "on_hold" as Job["status"] };
        const unholdPatch: Partial<Job> = {
          status: "final_check",
          on_hold_previous_status: null,
          on_hold_at: null,
          on_hold_reason: null,
          on_hold_snapshot_scheduled_date: null,
          on_hold_snapshot_scheduled_start_at: null,
          on_hold_snapshot_scheduled_end_at: null,
          on_hold_snapshot_scheduled_finish_date: null,
          ...statusChangePartnerTimerPatch(timerBasis, "final_check"),
          ...statusChangeOfficeTimerPatch(timerBasis, "final_check"),
        };
        const unheld = await handleJobUpdate(current.id, unholdPatch, {
          notifyPartner: false,
          silent: true,
          skipSelfBillSync: true,
        });
        if (!unheld) {
          throw new Error("Could not move job out of On hold before approval.");
        }
        current = unheld;
      }

      /**
       * Extra lançado no Final review (17/10/2026). Horas extras num job por hora entram nas
       * horas faturadas abaixo; o resto (valor fechado, ou horas num job de preço fechado) vai
       * pelo mesmo caminho do "Add extra charge": razão de extras, job, fatura e self-bill.
       */
      const extraPendente = pendingFinalExtra;
      const horasExtrasNoHourly =
        extraPendente?.kind === "hours" && current.job_type === "hourly" ? Math.max(0, Number(extraPendente.hours) || 0) : 0;
      let extraAplicado = false;
      if (extraPendente && horasExtrasNoHourly === 0 && (extraPendente.clientAmount > 0 || extraPendente.partnerAmount > 0)) {
        const motivo = motivoDoExtra(extraPendente);
        const hoje = new Date().toISOString().slice(0, 10);
        const grupo = globalThis.crypto?.randomUUID?.() ?? `${Date.now()}`;
        const comum = {
          paymentDate: hoje,
          method: "other" as const,
          note: motivo,
          extraType: "Extra at final review",
          actorUserId: profile?.id ?? undefined,
          actorUserName: profile?.full_name ?? undefined,
          linkedGroupId: grupo,
          customerPayments,
          partnerPayments,
        };
        if (extraPendente.clientAmount > 0) {
          current = await executeJobMoneyAction({
            ...comum,
            job: current,
            mode: "client_extra",
            amount: extraPendente.clientAmount,
            extraReason: encodeClientExtraReason(motivo, true),
          });
        }
        if (extraPendente.partnerAmount > 0 && current.partner_id?.trim()) {
          current = await executeJobMoneyAction({
            ...comum,
            job: current,
            mode: "partner_extra",
            amount: extraPendente.partnerAmount,
            extraReason: motivo,
          });
        }
        extraAplicado = true;
        // Já gravado: sai do pendente agora, para um novo clique (depois de um erro adiante) não lançar de novo.
        setPendingFinalExtra(null);
        setJob(current);
        for (const [lado, valor] of [
          ["customer_extra_charge", extraPendente.clientAmount],
          ["partner_extra_payout", extraPendente.partnerAmount],
        ] as const) {
          if (valor <= 0) continue;
          void logAudit({
            entityType: "job",
            entityId: current.id,
            entityRef: current.reference,
            action: "updated",
            fieldName: lado,
            newValue: formatCurrency(valor),
            userId: profile?.id,
            userName: profile?.full_name,
            metadata: { mode: lado === "customer_extra_charge" ? "client_extra" : "partner_extra", source: "final_review", extra_reason: motivo, linked_group_id: grupo },
          }).catch(() => {});
        }
      }

      const r2 = (s: string) => Math.round((parseFloat(s) || 0) * 100) / 100;
      // Com extra aplicado agora o formulário está velho: o valor certo é o do job recarregado.
      const extrasFromForm = extraAplicado ? r2(String(current.extras_amount ?? 0)) : r2(finForm.extras_amount);
      const materialsFromForm = r2(finForm.materials_cost);
      const depositFromForm = r2(finForm.customer_deposit);

      /** One round-trip instead of 2–3 sequential updates (each updateJob did 2× getJob + self-bill sync). */
      const mergedApprovalPatch: Partial<Job> = {
        ...buildJobReviewApprovalPatch({
          submittedAt: current.report_1_approved_at ?? undefined,
        }),
        extras_amount: extrasFromForm,
        materials_cost: materialsFromForm,
        customer_deposit: depositFromForm,
      };

      if (current.job_type === "hourly") {
        const { clientRate, partnerRate } = resolveJobHourlyRates(current);
        const typedHours = Math.max(0, Number(approvalBilledHoursInput) || 0);
        const elapsedSeconds =
          (typedHours > 0
            ? Math.round(typedHours * 3600)
            : (officeTimerDisplaySeconds ?? computeOfficeTimerElapsedSeconds(current))) +
          Math.round(horasExtrasNoHourly * 3600);
        const totals = computeHourlyTotals({
          elapsedSeconds,
          clientHourlyRate: clientRate,
          partnerHourlyRate: partnerRate,
        });
        const customerFinal = Math.max(0, totals.clientTotal + extrasFromForm - depositFromForm);
        // Extra do parceiro já lançado continua no custo (antes o fechamento por hora o apagava).
        const partnerCostComExtras =
          Math.round((totals.partnerTotal + Math.max(0, Number(current.partner_extras_amount ?? 0))) * 100) / 100;
        const mergedForDerived = {
          ...current,
          client_price: totals.clientTotal,
          partner_cost: partnerCostComExtras,
          extras_amount: extrasFromForm,
          customer_deposit: depositFromForm,
        } as Job;
        Object.assign(mergedApprovalPatch, {
          billed_hours: totals.billedHours,
          hourly_client_rate: clientRate,
          hourly_partner_rate: partnerRate,
          client_price: totals.clientTotal,
          partner_cost: partnerCostComExtras,
          ...(Number(current.partner_agreed_value ?? 0) > 0 ? { partner_agreed_value: partnerCostComExtras } : {}),
          customer_final_payment: customerFinal,
          ...deriveStoredJobFinancials(mergedForDerived),
        });
      }

      /**
       * Velocidade (15/10/2026): os documentos do job são lidos JUNTO com o salvamento, não
       * depois. A referência não muda; se o salvamento mudar o self-bill do job (relink),
       * a leitura é refeita abaixo.
       */
      const wantsSelfBillEarly = !!current.partner_id?.trim();
      const docsAntes = { invoiceId: current.invoice_id ?? null, selfBillId: current.self_bill_id ?? null };
      const linkedDocsPromise = Promise.all([
        listInvoicesLinkedToJob(current.reference, current.invoice_id),
        wantsSelfBillEarly
          ? listSelfBillsLinkedToJob(current.reference, current.self_bill_id ?? null)
          : Promise.resolve([] as Awaited<ReturnType<typeof listSelfBillsLinkedToJob>>),
      ]);
      linkedDocsPromise.catch(() => {});

      const afterBatch = await handleJobUpdate(current.id, mergedApprovalPatch, {
        notifyPartner: false,
        silent: true,
        skipSelfBillSync: true,
      });
      if (!afterBatch) {
        throw new Error("Could not save approval and billing on the job.");
      }
      current = afterBatch;
      // A sincronização do self-bill roda uma vez só, depois da mudança de status (abaixo).

      /**
       * Cliente que paga no cartão (Fase 0, dono 09/10/2026): cobra o restante no cartão
       * salvo ANTES de sair de final check. Recusado = o job segue para Awaiting Payment
       * mesmo assim, com o chip "Card declined" (dono, 14/10/2026); o sistema tenta de
       * novo e, se o cliente pagar de outro jeito, a equipe lança o pagamento no job.
       */
      let paidByCardNow = 0;
      const cardJob = current as Job & { stripe_payment_method_id?: string | null; card_charge_status?: string | null; card_charge_hold?: boolean | null };
      if (cardJob.stripe_payment_method_id && cardJob.card_charge_status !== "charged" && !cardJob.card_charge_hold && !cardChargeHold) {
        const res = await fetch(`/api/jobs/${current.id}/card-charge`, { method: "POST" });
        const outcome = (await res.json().catch(() => null)) as
          | { status: "charged"; amountGbp: number; last4?: string | null }
          | { status: "refused" | "requires_action"; amountGbp: number; reason: string }
          | { status: "skipped"; reason: string }
          | null;
        if (outcome?.status === "refused" || outcome?.status === "requires_action") {
          toast.warning(
            `Card declined (£${outcome.amountGbp.toFixed(2)}): ${outcome.reason}. The job moves to Awaiting payment marked "Card declined". Record the payment on the job when the customer pays another way.`,
          );
        }
        if (outcome?.status === "charged") {
          paidByCardNow = outcome.amountGbp;
          toast.success(`£${outcome.amountGbp.toFixed(2)} charged to the saved card${outcome.last4 ? ` ending ${outcome.last4}` : ""}.`);
        }
      }

      const depositPaid = customerPayments.filter((p) => p.type === "customer_deposit").reduce((s, p) => s + Number(p.amount), 0);
      const finalPaid = customerPayments.filter((p) => p.type === "customer_final").reduce((s, p) => s + Number(p.amount), 0) + paidByCardNow;
      const billableForCollections = Math.max(jobCustomerTotal(current), customerScheduledTotal(current));
      const customerDue = Math.max(0, billableForCollections - (depositPaid + finalPaid));
      const partnerPaid = sumPartnerRecordedPayoutsForCap(partnerPayments);
      const partnerDue = Math.max(0, partnerPaymentCap(current) - partnerPaid);

      /** Single instant for invoice due date, weekly invoice week, and partner self-bill week (this approve action only). */
      const financeAnchorDate = resolveJobCompletionInstant(current) ?? new Date();
      /** Fase 1: a quinzena do parceiro também é a do dia da conclusão. */
      const selfBillAnchorDate = financeAnchorDate;
      const wantsSelfBill = !!current.partner_id?.trim();
      const selfBillIdBeforePartnerSection = current.self_bill_id ?? null;

      /** Read all linked documents before deciding draft/final transitions. */
      const invoiceDueYmd =
        approvalInvoiceDueYmd.trim() && /^\d{4}-\d{2}-\d{2}$/.test(approvalInvoiceDueYmd.trim())
          ? approvalInvoiceDueYmd.trim()
          : approvalComputedInvoiceDue;
      const partnerDueYmd =
        approvalPartnerDueYmd.trim() && /^\d{4}-\d{2}-\d{2}$/.test(approvalPartnerDueYmd.trim())
          ? approvalPartnerDueYmd.trim()
          : approvalComputedPartnerDue;

      const mudouDocs =
        (current.invoice_id ?? null) !== docsAntes.invoiceId || (current.self_bill_id ?? null) !== docsAntes.selfBillId || wantsSelfBill !== wantsSelfBillEarly;
      const [linked, linkedSelfBills] = mudouDocs
        ? await Promise.all([
            listInvoicesLinkedToJob(current.reference, current.invoice_id),
            wantsSelfBill
              ? listSelfBillsLinkedToJob(current.reference, current.self_bill_id ?? null)
              : Promise.resolve([] as Awaited<ReturnType<typeof listSelfBillsLinkedToJob>>),
          ])
        : await linkedDocsPromise;

      // Default path is internal; optional client email runs when `completionDelivery === "email"`.
      let primaryInvoiceId = current.invoice_id ?? null;
      if (!primaryInvoiceId && linked.length > 0) {
        const pick =
          linked.find((i) => i.invoice_kind === "combined" || i.invoice_kind === "weekly_batch") ?? linked[linked.length - 1];
        primaryInvoiceId = pick.id;
      }
      const primaryInvoiceRow = primaryInvoiceId ? linked.find((i) => i.id === primaryInvoiceId) : undefined;
      const invoiceForPaidCheck =
        primaryInvoiceRow ??
        linked.find((i) => i.invoice_kind === "combined" || i.invoice_kind === "weekly_batch") ??
        linked[0];
      // Fatura de entrada paga não fecha o job (17/10/2026): ver approvalInvoiceShowsPaid.
      const invoiceShowsPaidInDb =
        Boolean(invoiceForPaidCheck) &&
        invoiceForPaidCheck!.invoice_kind !== "deposit" &&
        (invoiceForPaidCheck!.status === "paid" || isInvoiceFullyPaidByAmount(invoiceForPaidCheck!));
      const customerDueForStatus = invoiceShowsPaidInDb ? 0 : customerDue;

      let primarySelfBillId = current.self_bill_id ?? null;
      /**
       * Job aprovado depois que o documento dele já foi PAGO (dono, 11/10/2026: "se a data
       * do pagamento já passou, fica pro próximo"). Documento pago não é recalculado, então
       * o job ficava pendurado nele e o parceiro nunca recebia. Solta o vínculo e deixa
       * `ensureWeeklySelfBillForJob` pôr o job na quinzena aberta. Documento vencido mas
       * ainda não pago segue como está: o valor dele reajusta.
       */
      const documentoJaPago =
        Boolean(primarySelfBillId) && linkedSelfBills.find((s) => s.id === primarySelfBillId)?.status === "paid";
      if (documentoJaPago) primarySelfBillId = null;
      if (!primarySelfBillId && !documentoJaPago && linkedSelfBills.length > 0) {
        const pick =
          linkedSelfBills.find((s) => s.status === "accumulating" || s.status === "pending_review") ??
          linkedSelfBills[linkedSelfBills.length - 1];
        primarySelfBillId = pick?.id ?? null;
      }
      const shouldCreateSelfBill = wantsSelfBill && (partnerSelfBillGrossAmount(current) > 0 || partnerDue > 0.02);

      /**
       * Job da cotação com entrada (17/10/2026): o `invoice_id` do job é a fatura da ENTRADA,
       * já paga. O saldo mora na fatura `final`; é nela que o valor devido vai. Antes a entrada
       * paga era sobrescrita com o saldo e voltava para pendente.
       */
      const faturaDoSaldo = linked.find(
        (i) => i.invoice_kind === "final" && i.status !== "cancelled" && i.status !== "paid",
      );
      const [draftInvoiceId, draftSelfBillId] = await Promise.all([
        faturaDoSaldo
          ? Promise.resolve(faturaDoSaldo.id)
          : createDocumentAsDraft("invoice", current, {
              amount: Math.max(customerDue, jobCustomerTotal(current)),
              financeAnchorDate,
              dueDate: invoiceDueYmd,
            }),
        shouldCreateSelfBill
          ? createDocumentAsDraft("selfbill", documentoJaPago ? { ...current, self_bill_id: undefined } : current, {
              financeAnchorDate: selfBillAnchorDate,
              selfBillIdHint: primarySelfBillId,
            })
          : Promise.resolve(primarySelfBillId),
      ]);

      const invoiceRowForFinalize =
        (draftInvoiceId ? linked.find((i) => i.id === draftInvoiceId) : undefined) ??
        linked.find((i) => i.id === primaryInvoiceId) ??
        linked.find((i) => i.invoice_kind === "combined" || i.invoice_kind === "weekly_batch") ??
        linked[0];
      const selfBillRowForFinalize = draftSelfBillId
        ? linkedSelfBills.find((s) => s.id === draftSelfBillId) ?? null
        : null;

      const previousInvoiceStatus = invoiceRowForFinalize?.status ?? "draft";
      const previousSelfBillStatus = selfBillRowForFinalize?.status ?? "accumulating";
      const finalInvoiceStatus: Invoice["status"] = customerDue <= 0.02 ? "paid" : "pending";
      let invoiceFinalized = false;
      let selfBillFinalized = false;
      try {
        // Fatura e self-bill são independentes: finalizam juntos (15/10/2026).
        const invoiceFinalizePromise = draftInvoiceId
          ? finalizeDocument("invoice", draftInvoiceId, {
              amount: Math.max(0, customerDue),
              status: finalInvoiceStatus,
              paid_date: finalInvoiceStatus === "paid" ? new Date().toISOString().slice(0, 10) : undefined,
              collection_stage: finalInvoiceStatus === "paid" ? "completed" : "awaiting_final",
              due_date: invoiceDueYmd,
            }).then(() => {
              invoiceFinalized = true;
            })
          : Promise.resolve();
        /**
         * Aprovar UM job não fecha mais o documento da quinzena (dono, 09/10/2026: um
         * documento por parceiro por quinzena). Antes, a aprovação passava a self-bill
         * inteira pra awaiting_payment no meio da quinzena e o próximo job abria outro
         * documento (a F&V chegou a 5 na quinzena 28/09 a 11/10). Quem fecha é o corte
         * (finance-promover). Aqui só o vencimento é acertado quando o documento segue aberto.
         */
        const selfBillFinalizePromise =
          draftSelfBillId && partnerDueYmd && (selfBillRowForFinalize?.status ?? "accumulating") === "accumulating"
            ? finalizeDocument("selfbill", draftSelfBillId, { status: "accumulating", due_date: partnerDueYmd }).then(() => {
                selfBillFinalized = true;
              })
            : Promise.resolve();
        const resultados = await Promise.allSettled([invoiceFinalizePromise, selfBillFinalizePromise]);
        const falha = resultados.find((r) => r.status === "rejected");
        if (falha) throw (falha as PromiseRejectedResult).reason;
      } catch (error) {
        if (invoiceFinalized && draftInvoiceId) {
          try {
            await finalizeDocument("invoice", draftInvoiceId, { status: previousInvoiceStatus });
          } catch {
            /* best-effort rollback */
          }
        }
        if (selfBillFinalized && draftSelfBillId) {
          try {
            await finalizeDocument("selfbill", draftSelfBillId, { status: previousSelfBillStatus });
          } catch {
            /* best-effort rollback */
          }
        }
        throw error;
      }

      const invoiceResult = { id: draftInvoiceId, markPaid: finalInvoiceStatus === "paid" };
      const resolvedSelfBillId = draftSelfBillId;

      if (invoiceResult.markPaid && invoiceResult.id) {
        // Ledger sync is downstream; nothing below reads from it — fire-and-forget.
        void syncJobAfterInvoicePaidToLedger(getSupabase(), invoiceResult.id, "Manual").catch((e) =>
          console.error("syncJobAfterInvoicePaidToLedger failed", e),
        );
      }

      /** Merge invoice_id + self_bill_id links into the status change PATCH — eliminates a separate round-trip. */
      const linkPatch: Partial<Job> = {};
      if (invoiceResult.id && invoiceResult.id !== current.invoice_id) {
        linkPatch.invoice_id = invoiceResult.id;
      }
      if (resolvedSelfBillId && resolvedSelfBillId !== selfBillIdBeforePartnerSection) {
        linkPatch.self_bill_id = resolvedSelfBillId;
      }

      // Never re-derive hourly totals from the office timer here — this flow already applied modal hours + rates,
      // and timer-based recalc would overwrite approved amounts (and desync the finance summary from the invoice).
      const statusOpts = {
        skipHourlyRecalc: current.job_type === "hourly",
        silent: true,
        skipSelfBillSync: true,
        extraPatch: linkPatch,
        forced,
        // O motivo do portão sobe como erro e vira UM toast com a causa real (19/10/2026):
        // antes saía "Could not move the job…" por cima e escondia o porquê.
        throwOnGate: true,
      };
      let approvalToast: string;
      if (forced && customerDueForStatus <= 0.02) {
        /**
         * Force approve com nada a receber do cliente (job zerado, ou já pago): fecha
         * direto como Paid, sem relatório (dono, 19/10/2026). O parceiro continua a
         * receber pelo self-bill, que já foi emitido acima.
         */
        const next = await handleStatusChange(current, "completed", {
          ...statusOpts,
          extraPatch: { ...linkPatch, finance_status: "paid", payment_status: "paid", customer_final_paid: true },
        });
        if (!next) throw new Error("Could not mark the job Paid after the force approve.");
        current = next;
        approvalToast =
          partnerDue > 0.02
            ? "Force approved. Nothing to collect from the client, job marked Paid. The partner is paid through the self-bill."
            : "Force approved. Job marked Paid.";
      } else if (customerDueForStatus > 0.02 || partnerDue > 0.02) {
        const next = await handleStatusChange(current, "awaiting_payment", statusOpts);
        if (!next) {
          throw new Error("Could not move the job to Awaiting payment after approval.");
        }
        current = next;
        approvalToast = "Approved. Job moved to Awaiting payment.";
      } else {
        const next = await handleStatusChange(current, "completed", statusOpts);
        if (!next) {
          throw new Error("Could not mark the job Completed after approval.");
        }
        current = next;
        approvalToast = "Approved. Job marked Completed & paid.";
      }
      /** Self-bill sync after status change — fire-and-forget to keep critical path lean. */
      if (current.self_bill_id) {
        void syncSelfBillAfterJobChange(current).catch(() => {});
      }
      if (completionDelivery === "email") {
        const wantInv = includeInvoiceInEmail && accountEmailPolicy.canIncludeInvoice;
        const wantRep = includeReportInEmail && accountEmailPolicy.canIncludeReport;
        // O modal fecha já; o e-mail segue em segundo plano e avisa quando terminar (15/10/2026).
        toast.success(`${approvalToast} Sending the client email…`);
        const jobIdEmail = current.id;
        void fetch(`/api/jobs/${jobIdEmail}/final-review-email`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ includeInvoice: wantInv, includeReport: wantRep }),
        })
          .then(async (res) => {
            const data = (await res.json().catch(() => ({}))) as { error?: string };
            if (!res.ok) {
              toast.error(data.error ?? "The job is finalised, but the client email could not be sent.", { duration: 10000 });
            } else {
              toast.success("Client email sent.");
            }
          })
          .catch(() => {
            toast.error("The job is finalised, but the client email could not be sent.", { duration: 10000 });
          });
      } else {
        toast.success(approvalToast);
      }
      /** Finance refresh fans out 4 reads; nothing in this handler depends on it — let it run while the modal closes. */
      void refreshJobFinance().catch(() => {});
      setValidateCompleteOpen(false);
      setOwnerApprovalChecked(false);
      setApprovalBilledHoursInput("");
      setCompletionDelivery(null);
      setIncludeInvoiceInEmail(true);
      setIncludeReportInEmail(true);
    } catch (err) {
      const detail =
        err instanceof Error
          ? err.message
          : postgrestFullErrorText(err) || "Failed to validate and complete job";
      toast.error(detail.trim() || "Failed to validate and complete job");
      console.error("handleValidateAndComplete", err);
    } finally {
      setValidatingComplete(false);
    }
  }, [
    handleJobUpdate,
    handleStatusChange,
    customerPayments,
    partnerPayments,
    ownerApprovalChecked,
    approvalBilledHoursInput,
    pendingFinalExtra,
    profile?.id,
    profile?.full_name,
    officeTimerDisplaySeconds,
    refreshJobFinance,
    createDocumentAsDraft,
    finalizeDocument,
    finForm.extras_amount,
    finForm.materials_cost,
    finForm.customer_deposit,
    completionDelivery,
    includeInvoiceInEmail,
    includeReportInEmail,
    accountEmailPolicy,
    approvalInvoiceDueYmd,
    approvalPartnerDueYmd,
    approvalComputedInvoiceDue,
    approvalComputedPartnerDue,
    cardChargeHold,
  ]);

  const billableRevenueForApproval = job ? jobCustomerBillableRevenueForCollections(job) : 0;
  const partnerCapForApproval = job ? partnerPaymentCap(job) : 0;

  const approvalModalElapsedSeconds = useMemo(() => {
    if (!job) return 0;
    return officeTimerDisplaySeconds ?? computeOfficeTimerElapsedSeconds(job);
  }, [job, officeTimerDisplaySeconds]);

  const approvalModalHourlyTotals = useMemo(() => {
    if (!job || job.job_type !== "hourly") return null;
    const { clientRate, partnerRate } = resolveJobHourlyRates(job);
    const typedHours = Math.max(0, Number(approvalBilledHoursInput) || 0);
    const horasExtras = pendingFinalExtra?.kind === "hours" ? Math.max(0, Number(pendingFinalExtra.hours) || 0) : 0;
    const elapsedSeconds =
      (typedHours > 0 ? Math.round(typedHours * 3600) : approvalModalElapsedSeconds) + Math.round(horasExtras * 3600);
    return computeHourlyTotals({
      elapsedSeconds,
      clientHourlyRate: clientRate,
      partnerHourlyRate: partnerRate,
    });
  }, [job, approvalModalElapsedSeconds, approvalBilledHoursInput, pendingFinalExtra]);

  /**
   * Extra pendente que soma valores (não horas num job por hora, que já entram nos totais
   * por hora acima): valor fechado em qualquer job, ou horas extras num job de preço fechado.
   */
  const extraAditivo = useMemo(() => {
    if (!pendingFinalExtra) return { client: 0, partner: 0 };
    if (pendingFinalExtra.kind === "hours" && job?.job_type === "hourly") return { client: 0, partner: 0 };
    return { client: pendingFinalExtra.clientAmount, partner: pendingFinalExtra.partnerAmount };
  }, [pendingFinalExtra, job?.job_type]);

  const approvalBillableRevenue = useMemo(() => {
    if (!job) return 0;
    if (job.job_type === "hourly" && approvalModalHourlyTotals) {
      // Visitas 2+ entram no que o cliente paga (19/10/2026); no preço fechado já vêm em jobCustomerTotal.
      return approvalModalHourlyTotals.clientTotal + Number(job.extras_amount ?? 0) + extraAditivo.client + precoDasVisitasExtras(job);
    }
    return billableRevenueForApproval + extraAditivo.client;
  }, [job, approvalModalHourlyTotals, billableRevenueForApproval, extraAditivo]);

  const approvalPartnerCostForDirect = useMemo(() => {
    if (!job) return 0;
    if (job.job_type === "hourly" && approvalModalHourlyTotals) {
      return approvalModalHourlyTotals.partnerTotal + Number(job.partner_extras_amount ?? 0) + extraAditivo.partner;
    }
    return Number(job.partner_cost ?? 0) + extraAditivo.partner;
  }, [job, approvalModalHourlyTotals, extraAditivo]);

  const approvalPartnerCap = useMemo(() => {
    if (!job) return 0;
    if (job.job_type === "hourly" && approvalModalHourlyTotals) {
      return (
        partnerPaymentCap({
          ...job,
          partner_cost: approvalModalHourlyTotals.partnerTotal + Number(job.partner_extras_amount ?? 0),
          // No fechamento por hora o valor combinado acompanha as horas (o finalise grava assim).
          partner_agreed_value: 0,
        }) + extraAditivo.partner
      );
    }
    return partnerCapForApproval + extraAditivo.partner;
  }, [job, approvalModalHourlyTotals, partnerCapForApproval, extraAditivo]);

  /** Valores de partida da janela "Add extra" do Final review. */
  const finalExtraConfig = useMemo(() => {
    if (!job) return null;
    const rates = job.job_type === "hourly" ? resolveJobHourlyRates(job) : null;
    const clienteBase = billableRevenueForApproval;
    const parceiroBase = partnerCapForApproval;
    const share = partnerShareOfJob({ clientTotal: clienteBase, partnerTotal: parceiroBase });
    const clientRate = rates?.clientRate || Number(job.hourly_client_rate ?? 0) || TAXA_CLIENTE_PADRAO_GBP;
    const partnerRate =
      rates?.partnerRate || Number(job.hourly_partner_rate ?? 0) || Math.round(clientRate * share * 100) / 100;
    return { clientRate, partnerRate, partnerShare: share };
  }, [job, billableRevenueForApproval, partnerCapForApproval]);

  /** Partner “extra payout” slice for the same cap shown in this modal (recorded extras or hourly delta). */
  const approvalPartnerExtrasSplit = useMemo(() => {
    if (!job) return { base: 0, extra: 0 };
    const hourlyBasis = job.job_type === "hourly" && approvalModalHourlyTotals ? approvalModalHourlyTotals.partnerTotal : null;
    return partnerCashOutDisplaySplit(job, approvalPartnerCap, hourlyBasis);
  }, [job, approvalPartnerCap, approvalModalHourlyTotals]);

  /** Client-side add-ons included in billable (field extras_amount; may include access fees). */
  const approvalClientExtrasAmount = useMemo(
    () => (job ? Math.round(Math.max(0, Number(job.extras_amount ?? 0)) * 100) / 100 : 0),
    [job?.extras_amount, job?.id],
  );

  /** Suggested partner_cost for ~40% gross margin on client_price + extras_amount (materials fixed). */
  const suggestedPartnerCost40ForFinForm = useMemo(() => {
    if (!job || job.job_type === "hourly") return null;
    const cp = parseFloat(finForm.client_price) || 0;
    const ex = parseFloat(finForm.extras_amount) || 0;
    const mat = parseFloat(finForm.materials_cost) || 0;
    if (cp + ex <= 0) return null;
    return suggestedPartnerCostForTargetMargin({
      clientPrice: cp,
      extrasAmount: ex,
      materialsCost: mat,
      targetMarginPercent: SUGGESTED_PARTNER_MARGIN_HINT_PCT,
    });
  }, [job?.id, job?.job_type, finForm.client_price, finForm.extras_amount, finForm.materials_cost]);

  const fixedSwitchPreview = useMemo(() => {
    if (!job || jobTypeEditTarget !== "fixed" || job.job_type !== "hourly") return null;
    const titleTrim = jobTypeEditFixedTitle.trim();
    if (!titleTrim) return null;
    const titleOut = normalizeTypeOfWork(titleTrim) || titleTrim;
    const matchedService = catalogServicesJobType.find((s) => {
      const a = (normalizeTypeOfWork(s.name) || s.name || "").trim().toLowerCase();
      const b = titleOut.trim().toLowerCase();
      return a === b || a.includes(b) || b.includes(a);
    });
    if (matchedService) {
      const hrs = resolveInitialBilledHours(matchedService.default_hours);
      const clientRate = Number(matchedService.hourly_rate) || 0;
      const partnerRate = partnerHourlyRateFromCatalogBundle(matchedService.partner_cost, matchedService.default_hours);
      const totals = computeHourlyTotals({
        elapsedSeconds: hrs * 3600,
        clientHourlyRate: clientRate,
        partnerHourlyRate: partnerRate,
      });
      const sale = totals.clientTotal;
      const cost = totals.partnerTotal;
      const margin = sale - cost;
      const marginPct = sale > 0 ? Math.round((margin / sale) * 1000) / 10 : 0;
      return { sale, cost, margin, marginPct };
    }
    const sale = Math.max(0, Number(job.client_price ?? 0));
    const cost = Math.max(0, Number(job.partner_cost ?? 0));
    const margin = sale - cost;
    const marginPct = sale > 0 ? Math.round((margin / sale) * 1000) / 10 : 0;
    return { sale, cost, margin, marginPct };
  }, [job, jobTypeEditTarget, jobTypeEditFixedTitle, catalogServicesJobType]);

  /** Must run before any early return — same render as other hooks. */
  const finalReviewSummarySnapshot: FinalReviewSummarySnapshot | null = useMemo(() => {
    if (!validateCompleteOpen || !job) return null;
    const phaseCountInner = normalizeTotalPhases(job.total_phases);
    const phaseIndexesInner = reportPhaseIndices(phaseCountInner);
    const rows = phaseIndexesInner.map((n) => ({
      n,
      uploaded: Boolean(job[`report_${n}_uploaded` as keyof Job]),
      approved: Boolean(job[`report_${n}_approved` as keyof Job]),
    }));
    const reportsOk = rows.length > 0 && rows.every((r) => r.uploaded && r.approved);
    const reportsDetail = reportsOk
      ? "All reports uploaded and approved"
      : rows
          .filter((r) => !r.uploaded || !r.approved)
          .map((r) => (!r.uploaded ? `Report ${r.n}: missing` : `Report ${r.n}: not approved`))
          .join(" · ") || "—";
    return {
      invoiceTo: finalReviewBillingLabel?.invoiceTo ?? job.client_name?.trim() ?? "—",
      linkedAccountName: finalReviewBillingLabel?.linkedAccountName ?? null,
      emailTo: finalReviewBillingLabel?.email ?? null,
      emailLoading: finalReviewBillingLoading,
      finalAmountLabel: formatCurrency(approvalBillableRevenue),
      reportsOk,
      reportsDetail,
    };
  }, [
    validateCompleteOpen,
    job,
    approvalBillableRevenue,
    finalReviewBillingLabel,
    finalReviewBillingLoading,
  ]);

  if (loading || !id) {
    return (
      <PageTransition>
        <div className="min-h-[60vh] flex items-center justify-center text-text-tertiary">Loading job…</div>
      </PageTransition>
    );
  }

  if (!job) {
    return (
      <PageTransition>
        <div className="min-h-[60vh] flex flex-col items-center justify-center gap-4 text-text-secondary">
          <p>Job not found.</p>
          <Button variant="outline" onClick={() => router.push("/jobs")}>Back to Jobs</Button>
        </div>
      </PageTransition>
    );
  }

  const displayStatus = effectiveJobStatusForDisplay(job);
  const onHoldBadge = jobOnHoldDisplayBadge(job);
  const config = onHoldBadge ?? (jobDataAConfirmar(job) ? DATE_TBC_BADGE : null) ?? statusConfig[displayStatus] ?? { label: displayStatus, variant: "default" as const };
  const statusColors = getStatusColors(displayStatus, job);
  /**
   * Ledger-derived sums of client/partner extras (excluding materials, which
   * is tracked separately in `materials_cost`). Used below as a defensive
   * floor so the Finance summary totals match the Extras breakdown even when
   * `job.extras_amount` / `partner_cost` / `partner_extras_amount` drift from
   * the `job_extra_entries` audit log.
   */
  const clientExtrasFromLedger = extraHistory.reduce((acc, row) => {
    if (row.side !== "client") return acc;
    return acc + extraHistorySignedAmount(row);
  }, 0);
  const partnerExtrasFromLedger = extraHistory.reduce((acc, row) => {
    if (row.side !== "partner") return acc;
    if (extraHistoryBucket(row.extraType) === "materials") return acc;
    return acc + extraHistorySignedAmount(row);
  }, 0);
  const clientExtrasFromLedgerRounded = Math.max(0, Math.round(clientExtrasFromLedger * 100) / 100);
  const partnerExtrasFromLedgerRounded = Math.round(partnerExtrasFromLedger * 100) / 100;
  const clientPriceClamp = Math.max(0, Number(job.client_price ?? 0));
  /** Same basis as linked invoice targets and `syncInvoicesFromJobCustomerPayments` (ticket + extras, schedule, hourly). */
  /**
   * Dinheiro das visitas 2+ (mig 161). `job.client_price` e `job.partner_cost`
   * são a VISITA 1; o que as outras visitas cobram e custam entra por aqui,
   * senão a tabela de visitas soma £70 e o Finance Summary insiste em £50.
   */
  const visitRollup = rollUpJobVisits(job, jobVisits);
  const extraVisitsClient = Math.max(0, Math.round((visitRollup.clientPriceTotal - Number(job.client_price ?? 0)) * 100) / 100);
  const extraVisitsPartner = Math.max(0, Math.round((visitRollup.partnerCostTotal - Number(job.partner_cost ?? 0)) * 100) / 100);
  const extraVisitsMaterials = Math.max(0, Math.round((visitRollup.materialsCostTotal - Number(job.materials_cost ?? 0)) * 100) / 100);
  const extraVisitsCount = Math.max(0, visitRollup.visitCount - 1);

  const billableRevenue = Math.max(
    jobCustomerBillableRevenueForCollections(job),
    clientPriceClamp + clientExtrasFromLedgerRounded,
  ) + extraVisitsClient;
  const partnerStoredExtras = Math.max(0, Number(job.partner_extras_amount ?? 0));
  /**
   * Bump partnerCap by any ledger extras that exceed `partner_extras_amount`
   * so Cash out — Partner reflects unsynced ledger rows (defensive against
   * legacy schemas where `partner_extras_amount` lags behind the entries).
   */
  const partnerLedgerExcessAgainstStored = Math.max(0, partnerExtrasFromLedgerRounded - partnerStoredExtras);
  const partnerCapBase =
    job.job_type === "hourly" && hourlyAutoBilling
      ? Math.max(partnerPaymentCap(job), hourlyAutoBilling.partnerTotal)
      : partnerPaymentCap(job);
  const partnerCap = partnerCapBase + partnerLedgerExcessAgainstStored;
  const hourlyPartnerLabourForCashOut =
    job.job_type === "hourly" && hourlyAutoBilling ? hourlyAutoBilling.partnerTotal : null;
  /**
   * Split using the ORIGINAL (un-bumped) cap so the base stays anchored to the
   * subcontract labour; ledger-excess extras are layered on top of the resulting
   * extra line so Base pay + Extras still equal the (bumped) cap.
   */
  const { base: partnerCashOutBase, extra: partnerCashOutExtraRaw } = partnerCashOutDisplaySplit(
    job,
    partnerCapBase,
    hourlyPartnerLabourForCashOut,
  );
  const partnerCashOutExtra = Math.round((partnerCashOutExtraRaw + partnerLedgerExcessAgainstStored) * 100) / 100;
  const partnerExtraFallback = Math.max(0, Number(job.partner_extras_amount ?? 0));
  const partnerExtraDisplay = Math.max(partnerCashOutExtra, partnerExtraFallback, partnerExtrasUiValue, partnerExtrasFromLedgerRounded);
  const hasPartnerExtra = partnerExtraDisplay > 0.02;
  const partnerExtraBreakdownTotal =
    Number(partnerExtraBreakdownUi.extra ?? 0) +
    Number(partnerExtraBreakdownUi.ccz ?? 0) +
    Number(partnerExtraBreakdownUi.parking ?? 0);
  const partnerExtraResidual = Math.max(0, Math.round((partnerExtraDisplay - partnerExtraBreakdownTotal) * 100) / 100);
  const partnerExtraLine = Math.round((Number(partnerExtraBreakdownUi.extra ?? 0) + partnerExtraResidual) * 100) / 100;
  const partnerMaterialsFromLedger = extraHistory.reduce((acc, row) => {
    if (row.side !== "partner") return acc;
    if (row.allocation !== "materials" && extraHistoryBucket(row.extraType) !== "materials") return acc;
    return acc + extraHistorySignedAmount(row);
  }, 0);
  const partnerMaterialsLedgerRounded = Math.max(0, Math.round(partnerMaterialsFromLedger * 100) / 100);
  const partnerHasMaterialsLedger = extraHistory.some(
    (row) =>
      row.side === "partner" &&
      (row.allocation === "materials" || extraHistoryBucket(row.extraType) === "materials"),
  );
  const partnerMaterialsLine = partnerHasMaterialsLedger
    ? partnerMaterialsLedgerRounded
    : Math.max(0, Number(job.materials_cost ?? 0));
  /**
   * O que ESTE self-bill contém: só a visita 1, que é o job. Visitas 2+ têm
   * parceiro próprio e documento próprio — misturar aqui faria o painel
   * prometer ao parceiro da visita 1 um valor que não é dele.
   */
  const partnerCashOutJobLine = Math.max(0, partnerCap + partnerMaterialsLine);
  /** Custo total do job com todas as visitas: painel e margem, nunca pagamento. */
  const partnerCashOutTotal = Math.max(0, partnerCashOutJobLine + extraVisitsPartner + extraVisitsMaterials);
  const directCost =
    (job.job_type === "hourly" && hourlyAutoBilling
      ? hourlyAutoBilling.partnerTotal + partnerMaterialsLine
      : partnerPaymentCap(job) + partnerMaterialsLine) + extraVisitsPartner + extraVisitsMaterials;
  const profit = billableRevenue - directCost;
  const marginPct = billableRevenue > 0 ? Math.round((profit / billableRevenue) * 1000) / 10 : 0;
  const marginAppearance = jobDetailMarginAppearance(marginPct);
  const markedPaidBy = extractLastMarkedPaidBy(job.internal_notes);
  /** Transfers to partner only — excludes legacy rows that recorded extra payout as a payment (those are cost, not cash out). */
  const partnerPaidTotal = sumPartnerRecordedPayoutsForCap(partnerPayments);
  const partnerPayRemaining = Math.max(0, partnerCashOutTotal - partnerPaidTotal);
  const partnerClawbackOwed =
    partnerCancellationClawbackOwedGbp(job) + officeCancellationPartnerClawbackGbp(job);
  const officePartnerCompensation = officeCancellationPartnerPayoutGbp(job);
  const officeClientCancelFee = Math.max(0, Number(job.cancellation_fee_client_gbp ?? 0));
  const partnerUsesClawbackUi = job.status === "cancelled" && partnerClawbackOwed > 0.02;
  const partnerUsesCompensationUi = job.status === "cancelled" && officePartnerCompensation > 0.02;
  /** Partner owes office after cancel — ledger stays positive (`partner_cancellation_fee` / snapshot); payout column shows minus. */
  const partnerCashOutSummaryAmount = partnerUsesClawbackUi
    ? -partnerClawbackOwed
    : partnerUsesCompensationUi
      ? officePartnerCompensation
      : partnerCashOutTotal;
  const partnerPayoutLedgerRows = partnerPayments.filter(
    (p) => p.type === "partner" && !isLegacyMisclassifiedPartnerPayment(p),
  );
  const partnerLegacyCostAsPayoutRows = partnerPayments.filter(
    (p) => p.type === "partner" && isLegacyMisclassifiedPartnerPayment(p),
  );
  const customerDepositPaid = customerPayments
    .filter((p) => p.type === "customer_deposit")
    .reduce((s, p) => s + Number(p.amount), 0);
  const customerFinalPaidSum = customerPayments
    .filter((p) => p.type === "customer_final")
    .reduce((s, p) => s + Number(p.amount), 0);
  const scheduledCustomerTotal = customerScheduledTotal(job);
  const customerScheduleMismatch = Math.abs(billableRevenue - scheduledCustomerTotal) > 0.02;
  // Use actual payment records sum — not boolean flags — so the UI stays live without a page reload.
  const customerPaidTotal = customerDepositPaid + customerFinalPaidSum;
  const amountDue =
    job.status === "cancelled" && officeClientCancelFee > 0.02
      ? Math.max(0, officeClientCancelFee - customerPaidTotal)
      : Math.max(0, billableRevenue - customerPaidTotal);
  const finalBalanceTotal = Math.max(0, Number(job.customer_final_payment ?? 0));
  /** `extras_amount` includes manual extras and access fees folded in by CCZ/parking toggles — split display so CCZ/parking stay positive lines, not double-counted under “Extra charges”. */
  const explicitExtras = Math.max(0, Number(job.extras_amount ?? 0));
  const effectiveExtrasAmountForDisplay = Math.max(explicitExtras, clientExtrasUiValue);
  const cczFeeNominal = effectiveCustomerInCcz ? accessFees.cczFeeGbp : 0;
  const parkingFeeNominal = job.has_free_parking === false ? accessFees.parkingFeeGbp : 0;
  const attributedAccessNominal = cczFeeNominal + parkingFeeNominal;
  const attributedAccessForExtrasLine = Math.min(attributedAccessNominal, effectiveExtrasAmountForDisplay);
  const extrasNetOfAccess = Math.max(0, Math.round((effectiveExtrasAmountForDisplay - attributedAccessForExtrasLine) * 100) / 100);
  const clientExtraHistory = extraHistory.filter((row) => row.side === "client");
  const partnerExtraHistory = extraHistory.filter((row) => row.side === "partner");
  const partnerExtraEntriesSignedTotal = partnerExtraHistory.reduce(
    (sum, row) => sum + extraHistorySignedAmount(row),
    0,
  );
  const clientItemizedExtras = clientExtraHistory.length > 0;
  const partnerItemizedExtras = partnerExtraHistory.length > 0;
  const clientExtraTypeTotals = clientExtraHistory.reduce(
    (acc, row) => {
      const bucket = extraHistoryBucket(row.extraType);
      acc[bucket] += extraHistorySignedAmount(row);
      return acc;
    },
    { extra: 0, ccz: 0, parking: 0, materials: 0 },
  );
  const partnerExtraTypeTotals = partnerExtraHistory.reduce(
    (acc, row) => {
      const bucket = extraHistoryBucket(row.extraType);
      acc[bucket] += extraHistorySignedAmount(row);
      return acc;
    },
    { extra: 0, ccz: 0, parking: 0, materials: 0 },
  );
  const clientExtraCczDisplay = Math.max(
    effectiveCustomerInCcz ? accessFees.cczFeeGbp : 0,
    Math.round(clientExtraTypeTotals.ccz * 100) / 100,
  );
  const clientExtraParkingDisplay = Math.max(
    job.has_free_parking === false ? accessFees.parkingFeeGbp : 0,
    Math.round(clientExtraTypeTotals.parking * 100) / 100,
  );
  const clientExtraMaterialsDisplay = clientItemizedExtras
    ? Math.round(clientExtraTypeTotals.materials * 100) / 100
    : Math.max(0, Math.round(clientExtraTypeTotals.materials * 100) / 100);
  const extrasNetOfAccessAndMaterials = Math.max(
    0,
    Math.round((extrasNetOfAccess - Math.max(0, clientExtraMaterialsDisplay)) * 100) / 100,
  );
  const clientExtraPlainDisplay = clientItemizedExtras
    ? Math.round(clientExtraTypeTotals.extra * 100) / 100
    : Math.max(
        extrasNetOfAccessAndMaterials,
        Math.round(clientExtraTypeTotals.extra * 100) / 100,
      );
  const partnerExtraUnifiedAmount = partnerItemizedExtras
    ? Math.round(partnerExtraEntriesSignedTotal * 100) / 100
    : Math.max(partnerExtraLine, Math.round(partnerExtraEntriesSignedTotal * 100) / 100);
  const partnerExtraPlainDisplay = partnerItemizedExtras
    ? Math.max(0, Math.round(partnerExtraTypeTotals.extra * 100) / 100)
    : Math.max(partnerExtraLine, Math.max(0, Math.round(partnerExtraTypeTotals.extra * 100) / 100));
  const partnerExtraCczDisplay = Math.max(
    Math.round(Number(partnerExtraBreakdownUi.ccz ?? 0) * 100) / 100,
    Math.max(0, Math.round(partnerExtraTypeTotals.ccz * 100) / 100),
  );
  const partnerExtraParkingDisplay = Math.max(
    Math.round(Number(partnerExtraBreakdownUi.parking ?? 0) * 100) / 100,
    Math.max(0, Math.round(partnerExtraTypeTotals.parking * 100) / 100),
  );
  const partnerNonMaterialsDeductionEntries = partnerExtraHistory.filter((row) => {
    if (!isPartnerNonMaterialsExtraRow(row)) return false;
    return extraHistorySignedAmount(row) < -0.02;
  });
  const partnerDeductionsTotal = Math.round(
    partnerNonMaterialsDeductionEntries.reduce((sum, row) => sum + extraHistorySignedAmount(row), 0) * 100,
  ) / 100;
  const hasPartnerDeductions = partnerDeductionsTotal < -0.02;
  const partnerExtrasAddsTotal = partnerItemizedExtras
    ? Math.round(
        partnerExtraHistory
          .filter((row) => isPartnerNonMaterialsExtraRow(row) && extraHistorySignedAmount(row) > 0.02)
          .reduce((sum, row) => sum + extraHistorySignedAmount(row), 0) * 100,
      ) / 100
    : Math.max(
        0,
        Math.round(
          (partnerExtraPlainDisplay + partnerExtraCczDisplay + partnerExtraParkingDisplay) * 100,
        ) / 100,
      );
  const partnerExtraTotalDisplay = partnerExtrasAddsTotal;
  /**
   * Locked partner "Base pay" — defensive against legacy schemas.
   *
   * `partnerCashOutBase` relies solely on `partner_extras_amount`. If that column is missing or
   * the `job_extra_entries` ledger hasn't been migrated, the recorded extras stay at 0 while
   * `partner_cost` grows, which would make Base pay drift upward on refresh.
   *
   * We subtract the MAX of every available "extras against partner_cost" source so the base
   * stays anchored to the original subcontract labour regardless of which source lags.
   */
  const partnerPartnerCostLedgerTotal = partnerExtraHistory
    .filter((row) => {
      const alloc = row.allocation ?? null;
      return alloc === "partner_cost" || alloc === null;
    })
    .reduce((sum, row) => sum + extraHistorySignedAmount(row), 0);
  const partnerExtrasEffectiveAgainstCost = Math.max(
    0,
    Math.round(Number(job.partner_extras_amount ?? 0) * 100) / 100,
    Math.max(0, Math.round(partnerPartnerCostLedgerTotal * 100) / 100),
    Math.max(0, Math.round(partnerExtrasUiValue * 100) / 100),
  );
  const partnerInitialBalance = Math.max(
    0,
    Math.round((partnerCap - Math.min(partnerExtrasEffectiveAgainstCost, partnerCap)) * 100) / 100,
  );
  const clientFallbackEntries: ExtraHistoryEntry[] = clientExtraHistory.length === 0
    ? ([
        { key: "Extras", amount: clientExtraPlainDisplay, allocation: "extras" as const },
        { key: "CCZ", amount: clientExtraCczDisplay, allocation: "extras" as const },
        { key: "Parking", amount: clientExtraParkingDisplay, allocation: "extras" as const },
        { key: "Materials", amount: clientExtraMaterialsDisplay, allocation: "materials" as const },
      ]
        .filter((row) => row.amount > 0.02)
        .map((row, idx) => ({
          id: `fallback-client-${idx}`,
          idRaw: `fallback-client-${idx}`,
          side: "client" as const,
          amount: row.amount,
          extraType: row.key,
          reason: "Derived from current totals. Itemized history is unavailable in this environment.",
          createdAt: "",
          allocation: row.allocation,
        })))
    : [];
  const partnerFallbackEntries: ExtraHistoryEntry[] = partnerExtraHistory.length === 0
    ? ([
        { key: "Extra", amount: partnerExtraPlainDisplay, allocation: "partner_cost" as const },
        { key: "CCZ", amount: partnerExtraCczDisplay, allocation: "partner_cost" as const },
        { key: "Parking", amount: partnerExtraParkingDisplay, allocation: "partner_cost" as const },
        { key: "Materials", amount: partnerMaterialsLine, allocation: "materials" as const },
      ]
        .filter((row) => row.amount > 0.02)
        .map((row, idx) => ({
          id: `fallback-partner-${idx}`,
          idRaw: `fallback-partner-${idx}`,
          side: "partner" as const,
          amount: row.amount,
          extraType: row.key,
          reason: "Derived from current totals. Itemized history is unavailable in this environment.",
          createdAt: "",
          allocation: row.allocation,
        })))
    : [];
  const getExtraManagerData = (side: "client" | "partner") => {
    const entries =
      side === "client"
        ? clientExtraHistory.length > 0
          ? clientExtraHistory
          : clientFallbackEntries
        : partnerExtraHistory.length > 0
          ? partnerExtraHistory
          : partnerFallbackEntries;
    const emptyText =
      side === "client"
        ? "No client charges or discounts recorded yet."
        : "No partner payouts or discounts recorded yet.";
    const groups: { key: ExtraHistoryBucket; label: string; entries: ExtraHistoryEntry[] }[] = [
      { key: "extra", label: "Labour", entries: [] },
      { key: "materials", label: "Materials", entries: [] },
      { key: "ccz", label: "Congestion charge", entries: [] },
      { key: "parking", label: "Parking", entries: [] },
    ];
    for (const entry of entries) {
      const bucket = extraHistoryBucket(entry.extraType);
      const g = groups.find((row) => row.key === bucket);
      if (g) g.entries.push(entry);
    }
    return { entries, groups, emptyText };
  };

  // Extras, one row at a time: the pencil turns the row itself into the editor,
  // so fixing an amount never means opening a second modal on top of this one.
  const clientBaseAmount = Math.max(0, Math.round(Number(job.client_price ?? 0) * 100) / 100);
  const financeHubEntries = getExtraManagerData(financeHubTab).entries;
  const financeHubLiveBase = financeHubTab === "client" ? clientBaseAmount : partnerInitialBalance;
  /**
   * Job por hora: o valor base é taxa × horas, e as horas saem do horário de entrada
   * e saída (mínimo 1h, depois de 30 em 30 min). Mexer aqui grava a taxa do lado
   * aberto e o horário, que vale para os dois lados.
   */
  const financeHubHourly = (() => {
    if (job.job_type !== "hourly") return null;
    const { clientRate, partnerRate } = resolveJobHourlyRates(job);
    const hhmm = (iso: string | null | undefined) =>
      iso
        ? new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "Europe/London" }).format(new Date(iso))
        : "";
    const liveStart = hhmm(job.partner_timer_started_at ?? job.scheduled_start_at) || "09:00";
    const segundosVivos =
      job.partner_timer_started_at && job.partner_timer_ended_at
        ? Math.max(0, (new Date(job.partner_timer_ended_at).getTime() - new Date(job.partner_timer_started_at).getTime()) / 1000)
        : computeOfficeTimerElapsedSeconds(job) || (Number(job.billed_hours ?? 0) > 0 ? Number(job.billed_hours) * 3600 : 3600);
    const [sh, sm] = liveStart.split(":").map(Number);
    const fimMin = (sh * 60 + sm + Math.round(segundosVivos / 60)) % (24 * 60);
    const liveEnd = job.partner_timer_ended_at
      ? hhmm(job.partner_timer_ended_at)
      : `${String(Math.floor(fimMin / 60)).padStart(2, "0")}:${String(fimMin % 60).padStart(2, "0")}`;
    const liveRate = financeHubTab === "client" ? clientRate : partnerRate;
    const rate = financeHubHourlyDraft.rate ?? String(liveRate);
    const start = financeHubHourlyDraft.start ?? liveStart;
    const end = financeHubHourlyDraft.end ?? liveEnd;
    const minutos = (t: string) => {
      const [h, m] = t.split(":").map(Number);
      return (h || 0) * 60 + (m || 0);
    };
    const segundos = Math.max(0, (minutos(end) - minutos(start)) * 60);
    const taxaCliente = financeHubTab === "client" ? Number(rate) || 0 : clientRate;
    const taxaParceiro = financeHubTab === "partner" ? Number(rate) || 0 : partnerRate;
    const totals = computeHourlyTotals({ elapsedSeconds: segundos, clientHourlyRate: taxaCliente, partnerHourlyRate: taxaParceiro });
    const dirty =
      (financeHubHourlyDraft.rate != null && Math.abs((Number(financeHubHourlyDraft.rate) || 0) - liveRate) >= 0.009) ||
      (financeHubHourlyDraft.start != null && financeHubHourlyDraft.start !== liveStart) ||
      (financeHubHourlyDraft.end != null && financeHubHourlyDraft.end !== liveEnd);
    return {
      rate, start, end, segundos, totals, dirty, taxaCliente, taxaParceiro,
      base: financeHubTab === "client" ? totals.clientTotal : totals.partnerTotal,
    };
  })();
  const financeHubBaseValue = financeHubHourly ? String(financeHubHourly.base) : financeHubBaseDraft ?? String(financeHubLiveBase);
  const financeHubExtraValue = (entry: ExtraHistoryEntry) => {
    const draft = financeHubExtraDrafts[entry.idRaw];
    return {
      amount: draft?.amount ?? String(Math.round(Math.abs(Number(entry.amount)) * 100) / 100),
      reason: draft?.reason ?? entry.reason,
    };
  };
  /** Total the user is looking at right now: it follows the fields, not the saved job. */
  const financeHubTotal =
    (Number(financeHubBaseValue) || 0) +
    financeHubEntries.reduce((sum, entry) => {
      const typed = Number(financeHubExtraValue(entry).amount) || 0;
      const sign = extraHistorySignedAmount(entry) < 0 ? -1 : 1;
      return sum + sign * Math.abs(typed);
    }, 0);
  const financeHubDirty =
    !!financeHubHourly?.dirty ||
    (financeHubBaseDraft != null &&
      Math.abs((Number(financeHubBaseDraft) || 0) - financeHubLiveBase) >= 0.009) ||
    financeHubEntries.some((entry) => {
      const draft = financeHubExtraDrafts[entry.idRaw];
      if (!draft || isFallbackExtraEntry(entry)) return false;
      const liveAmount = Math.round(Math.abs(Number(entry.amount)) * 100) / 100;
      const amountChanged =
        draft.amount != null && Math.abs((parseFloat(draft.amount) || 0) - liveAmount) >= 0.009;
      const reasonChanged = draft.reason != null && draft.reason.trim() !== entry.reason.trim();
      return amountChanged || reasonChanged;
    });
  const financeHubModoAtual: "fixed" | "hourly" = job.job_type === "hourly" ? "hourly" : "fixed";
  const financeHubTrocando = financeHubMode != null && financeHubMode !== financeHubModoAtual;
  /** Totais do modo novo, a partir dos campos da troca. */
  const financeHubSwitchTotals = (() => {
    if (!financeHubTrocando) return null;
    const r2 = (n: number) => Math.round(Math.max(0, n) * 100) / 100;
    if (financeHubMode === "hourly") {
      const horas = resolveInitialBilledHours(null, financeHubSwitch.hours);
      const cr = Number(financeHubSwitch.clientRate) || 0;
      const pr = Number(financeHubSwitch.partnerRate) || 0;
      return { client: r2(cr * horas), partner: r2(pr * horas), horas, cr, pr };
    }
    return { client: r2(Number(financeHubSwitch.client) || 0), partner: r2(Number(financeHubSwitch.partner) || 0), horas: 0, cr: 0, pr: 0 };
  })();
  const financeHubAnyDirty = financeHubDirty || financeHubTrocando;
  const escolherModoNoHub = async (modo: "fixed" | "hourly") => {
    if (modo === financeHubModoAtual) {
      setFinanceHubMode(null);
      return;
    }
    setFinanceHubMode(modo);
    setFinanceHubBaseDraft(null);
    setFinanceHubHourlyDraft({});
    const atualCliente = String(Math.max(0, Number(job.client_price ?? 0)));
    const atualParceiro = String(Math.max(0, Number(job.partner_cost ?? 0)));
    if (modo === "fixed") {
      setFinanceHubSwitch({ clientRate: "", partnerRate: "", hours: "", client: atualCliente, partner: atualParceiro, fonte: null });
      return;
    }
    setFinanceHubSwitchLoading(true);
    try {
      const t = await taxasPorHoraDoJob(job);
      setFinanceHubSwitch({
        clientRate: String(t.clientRate), partnerRate: String(t.partnerRate), hours: String(t.hours),
        client: atualCliente, partner: atualParceiro, fonte: t.fonte,
      });
    } catch {
      setFinanceHubSwitch({ clientRate: "", partnerRate: "", hours: "1", client: atualCliente, partner: atualParceiro, fonte: null });
      toast.error("Could not load the hourly rates. Type them in.");
    } finally {
      setFinanceHubSwitchLoading(false);
    }
  };
  const setFinanceHubExtraDraft = (entry: ExtraHistoryEntry, patch: { amount?: string; reason?: string }) =>
    setFinanceHubExtraDrafts((prev) => ({ ...prev, [entry.idRaw]: { ...prev[entry.idRaw], ...patch } }));
  const resetFinanceHubDrafts = () => {
    setFinanceHubBaseDraft(null);
    setFinanceHubHourlyDraft({});
    setFinanceHubExtraDrafts({});
    setFinanceHubMode(null);
    setFinanceHubNotify(true);
  };

  /** Extras as plain fields: no pencil, no edit mode, no second modal. Type it, hit Save. */
  const renderFinanceHubExtras = () => {
    const canEdit = job.status !== "cancelled" && job.status !== "deleted";
    if (financeHubEntries.length === 0) {
      return <p className="text-xs text-text-tertiary">No extras on this side.</p>;
    }
    return (
      <div className="max-h-[38vh] divide-y divide-border-light overflow-y-auto rounded-xl border border-border-light px-3 dark:divide-[#2f3642] dark:border-[#2f3642]">
        {financeHubEntries.map((entry) => {
          const locked = isFallbackExtraEntry(entry) || !canEdit;
          const value = financeHubExtraValue(entry);
          return (
            // Linha por extra (dono, 10/11/2026: "coloca em linha ao invés de
            // field, se tiver mais fica organizado"). O lápis abre os campos.
            (() => {
              const tipoBruto = String(entry.extraType ?? "").trim();
              const [tipoCurto, ...resto] = tipoBruto.split(/\s*[—–]\s*/);
              const detalhe = resto.join(": ").trim();
              const detalheUtil = detalhe && !/^extras?$/i.test(detalhe) ? detalhe : "";
              const desconto = /discount|refund|credit/i.test(tipoBruto) || Number(entry.amount) < 0;
              const editando = !locked && financeHubExtrasEditando.has(entry.id);
              const valorNum = Math.abs(Number(value.amount === "" ? entry.amount : value.amount) || 0);
              const motivo = isFallbackExtraEntry(entry)
                ? "From job totals, not itemized"
                : String(value.reason ?? "").replace(/\s*[—–]\s*/g, ": ").trim() || "No reason";
              const alternar = (on: boolean) =>
                setFinanceHubExtrasEditando((prev) => {
                  const n = new Set(prev);
                  if (on) n.add(entry.id);
                  else n.delete(entry.id);
                  return n;
                });
              return (
                <div key={entry.id} className="py-2.5">
                  <div className="flex items-start gap-3">
                    <span
                      className={cn(
                        "mt-0.5 inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-[11px] font-semibold",
                        desconto
                          ? "bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300"
                          : "bg-surface-hover text-text-secondary",
                      )}
                      title={tipoBruto}
                    >
                      {tipoCurto || "Extra"}
                    </span>
                    <div className="min-w-0 flex-1">
                      {editando ? (
                        <Input
                          value={value.reason}
                          onChange={(e) => setFinanceHubExtraDraft(entry, { reason: e.target.value })}
                          className="h-8 w-full text-sm"
                          placeholder="Reason"
                          aria-label={`${entry.extraType} reason`}
                          disabled={savingFinanceHub}
                          autoFocus
                        />
                      ) : (
                        <p className="text-sm leading-snug text-text-primary">{motivo}</p>
                      )}
                      {detalheUtil ? <p className="mt-0.5 text-[11px] text-text-tertiary">{detalheUtil}</p> : null}
                    </div>
                    {editando ? (
                      <Input
                        type="number"
                        min={0}
                        step="0.01"
                        value={value.amount}
                        onChange={(e) => setFinanceHubExtraDraft(entry, { amount: e.target.value })}
                        className="h-8 w-24 shrink-0 text-right text-sm font-semibold tabular-nums"
                        aria-label={`${entry.extraType} amount`}
                        disabled={savingFinanceHub}
                      />
                    ) : (
                      <span
                        className={cn(
                          "mt-0.5 shrink-0 text-sm font-semibold tabular-nums",
                          desconto ? "text-red-600 dark:text-red-400" : "text-text-primary",
                        )}
                      >
                        {desconto ? "−" : "+"}
                        {formatCurrency(valorNum)}
                      </span>
                    )}
                    <div className="flex shrink-0 items-center">
                      {!locked ? (
                        <button
                          type="button"
                          onClick={() => alternar(!editando)}
                          disabled={savingFinanceHub}
                          className="flex h-7 w-7 items-center justify-center rounded-md text-text-tertiary transition-colors hover:bg-surface-hover hover:text-text-primary disabled:opacity-30"
                          title={editando ? "Done" : "Edit this extra"}
                          aria-label={editando ? "Done editing" : "Edit extra"}
                        >
                          {editando ? <Check className="h-3.5 w-3.5" /> : <Pencil className="h-3.5 w-3.5" />}
                        </button>
                      ) : null}
                      <button
                        type="button"
                        onClick={() => handleDeleteExtraEntry(entry)}
                        disabled={locked || savingFinanceHub || deletingExtraId === entry.idRaw}
                        className="flex h-7 w-7 items-center justify-center rounded-md text-text-tertiary transition-colors hover:bg-red-50 hover:text-red-600 disabled:opacity-30 dark:hover:bg-red-950/40"
                        title="Remove this extra"
                        aria-label="Remove extra"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })()
          );
        })}
      </div>
    );
  };

  /** The whole modal saves at once: base first, then every extra the user touched. */
  /** Manda o aviso de preço novo e diz na tela o que saiu e o que não saiu. */
  const avisarPrecoNovo = async (
    atual: Job,
    anterior: Job,
    antes: { client: number; partner: number },
    depois: { client: number; partner: number },
  ) => {
    try {
      const res = await fetch(`/api/jobs/${encodeURIComponent(atual.id)}/notify-price-change`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          antes,
          depois,
          billing: atual.job_type === "hourly" ? "hourly" : "fixed",
          taxas:
            atual.job_type === "hourly"
              ? {
                  antes: anterior.job_type === "hourly"
                    ? { client: Number(anterior.hourly_client_rate ?? 0), partner: Number(anterior.hourly_partner_rate ?? 0) }
                    : null,
                  depois: { client: Number(atual.hourly_client_rate ?? 0), partner: Number(atual.hourly_partner_rate ?? 0) },
                  horas: Number(atual.billed_hours ?? 0) || null,
                }
              : undefined,
        }),
      });
      const body = (await res.json().catch(() => null)) as
        | { client?: { ok: boolean; skipped?: string; error?: string }; partner?: { ok: boolean; skipped?: string; error?: string }; error?: string }
        | null;
      if (!res.ok) {
        toast.error(`Price saved, but the email did not go: ${body?.error ?? res.status}`);
        return;
      }
      const lados: string[] = [];
      if (body?.client?.ok) lados.push("client");
      if (body?.partner?.ok) lados.push("partner");
      if (lados.length) toast.success(`New price emailed to the ${lados.join(" and ")}`);
      for (const [nome, r] of [["client", body?.client], ["partner", body?.partner]] as const) {
        if (r && !r.ok && r.error) toast.error(`The ${nome} price email failed: ${r.error}`);
      }
    } catch {
      toast.error("Price saved, but the email did not go.");
    }
  };

  const saveFinanceHub = async () => {
    if (!job) return;
    const side = financeHubTab;
    const entries = financeHubEntries;
    const liveBase = side === "client" ? clientBaseAmount : partnerInitialBalance;

    const baseAmount =
      financeHubBaseDraft == null ? liveBase : Math.max(0, Math.round((Number(financeHubBaseDraft) || 0) * 100) / 100);
    if (financeHubBaseDraft != null && !Number.isFinite(Number(financeHubBaseDraft))) {
      toast.error(side === "client" ? "Base price must be a number." : "Base pay must be a number.");
      return;
    }
    const horaSujo = !!financeHubHourly?.dirty;
    const baseDirty = horaSujo || Math.abs(baseAmount - liveBase) >= 0.009;

    const dirtyExtras: { entry: ExtraHistoryEntry; amount: number; reason: string }[] = [];
    for (const entry of entries) {
      const draft = financeHubExtraDrafts[entry.idRaw];
      if (!draft || isFallbackExtraEntry(entry)) continue;
      const liveAmount = Math.round(Math.abs(Number(entry.amount)) * 100) / 100;
      const amount =
        draft.amount == null ? liveAmount : Math.round((parseFloat(draft.amount) || 0) * 100) / 100;
      const reason = (draft.reason ?? entry.reason).trim();
      const reasonChanged =
        entry.side === "client"
          ? encodeClientExtraReason(reason, entry.clientConfirmed ?? true) !==
            encodeClientExtraReason(entry.reason, entry.clientConfirmed ?? true)
          : reason !== entry.reason.trim();
      if (Math.abs(amount - liveAmount) < 0.009 && !reasonChanged) continue;
      if (amount <= 0) {
        toast.error(`${entry.extraType}: enter an amount above zero, or remove the line.`);
        return;
      }
      if (!reason) {
        toast.error(`${entry.extraType}: add a reason.`);
        return;
      }
      dirtyExtras.push({ entry, amount, reason });
    }

    if (!baseDirty && dirtyExtras.length === 0 && !financeHubTrocando) {
      setFinanceHubOpen(false);
      return;
    }

    /** O que o cliente paga (base + extras) e o que o parceiro recebe, antes e depois. */
    const valoresDoJob = (j: Job) => ({
      client: Math.round((Number(j.client_price ?? 0) + Number(j.extras_amount ?? 0)) * 100) / 100,
      partner: Math.round(Number(j.partner_cost ?? 0) * 100) / 100,
    });
    const antes = valoresDoJob(job);

    // Trocar Hourly/Fixed muda o que os dois lados recebem: sempre pergunta, com o antes e o depois.
    const troca = financeHubTrocando ? financeHubSwitchTotals : null;
    if (troca) {
      if (financeHubMode === "hourly" && !(troca.cr > 0)) {
        toast.error("Set the client rate per hour.");
        return;
      }
      if (
        !window.confirm(
          confirmacaoDoModoDeCobranca({
            para: financeHubMode === "hourly" ? "hourly" : "fixed",
            antes: { client: Number(job.client_price ?? 0), partner: Number(job.partner_cost ?? 0), hourly: job.job_type === "hourly" },
            depois: { client: troca.client, partner: troca.partner },
            taxas: financeHubMode === "hourly"
              ? { client: troca.cr, partner: troca.pr, horas: troca.horas }
              : job.job_type === "hourly"
                ? { client: Number(job.hourly_client_rate ?? 0), partner: Number(job.hourly_partner_rate ?? 0), horas: Number(job.billed_hours ?? 0) }
                : undefined,
          }),
        )
      ) {
        return;
      }
    }

    setSavingFinanceHub(true);
    try {
      let current: Job = job;
      if (troca) {
        const extrasCliente = Number(current.extras_amount ?? 0);
        const sinal = Number(current.customer_deposit ?? 0);
        current = await persistFinanceHubBase(current, "client", troca.client, {
          job_type: financeHubMode === "hourly" ? "hourly" : "fixed",
          hourly_client_rate: financeHubMode === "hourly" ? troca.cr : current.hourly_client_rate ?? null,
          hourly_partner_rate: financeHubMode === "hourly" ? troca.pr : current.hourly_partner_rate ?? null,
          billed_hours: financeHubMode === "hourly" ? troca.horas : null,
          customer_final_payment: Math.round(Math.max(0, troca.client + extrasCliente - sinal) * 100) / 100,
          partner_cost: troca.partner,
          partner_agreed_value: Math.round((troca.partner + Number(current.materials_cost ?? 0)) * 100) / 100,
        });
      } else if (horaSujo && financeHubHourly) {
        const h = financeHubHourly;
        if (h.segundos <= 0) {
          toast.error("Leave time must be after arrival.");
          setSavingFinanceHub(false);
          return;
        }
        const ymd = String(current.scheduled_date ?? "").slice(0, 10) || new Date().toISOString().slice(0, 10);
        const clientTotal = h.totals.clientTotal;
        const partnerTotal = h.totals.partnerTotal;
        current = await persistFinanceHubBase(current, side, h.base, {
          hourly_client_rate: h.taxaCliente,
          hourly_partner_rate: h.taxaParceiro,
          billed_hours: h.totals.billedHours,
          partner_timer_started_at: ukWallClockToUtcIso(ymd, h.start),
          partner_timer_ended_at: ukWallClockToUtcIso(ymd, h.end),
          client_price: clientTotal,
          customer_final_payment:
            Math.round(Math.max(0, clientTotal + Number(current.extras_amount ?? 0) - Number(current.customer_deposit ?? 0)) * 100) / 100,
          partner_cost: partnerTotal,
          partner_agreed_value: Math.round((partnerTotal + Number(current.materials_cost ?? 0)) * 100) / 100,
        });
      } else if (baseDirty) current = await persistFinanceHubBase(current, side, baseAmount);
      for (const row of dirtyExtras) {
        current = await persistExtraEntryEdit(
          current,
          row.entry,
          row.amount,
          row.reason,
          row.entry.clientConfirmed ?? true,
        );
      }
      setJob(current);
      setFinanceHubBaseDraft(null);
      setFinanceHubExtraDrafts({});
      setFinanceHubMode(null);
      setFinanceHubOpen(false);
      toast.success(troca ? (financeHubMode === "hourly" ? "Job is now hourly" : "Job is now fixed price") : "Finances updated");

      /**
       * Preço mudou: avisa cliente (ou a conta) e parceiro, com o antigo riscado,
       * como a remarcação (dono, 10/11/2026). Cada lado só recebe o próprio valor;
       * quem não mudou não recebe nada. Sem espera: o valor já está salvo.
       */
      const depois = valoresDoJob(current);
      const mudouCliente = Math.abs(depois.client - antes.client) >= 0.01;
      const mudouParceiro = Math.abs(depois.partner - antes.partner) >= 0.01;
      if (financeHubNotify && (mudouCliente || mudouParceiro)) {
        void avisarPrecoNovo(current, job, antes, depois);
      }
      /**
       * A recarga do financeiro vem DEPOIS de fechar a modal, e sem espera.
       *
       * `setJob(current)` já colocou o valor novo na tela: o painel lê a linha
       * do job. Segurar a modal aberta por mais uma leitura completa do
       * financeiro era pedir ao dono que olhasse a roda girar para ver um
       * número que ele acabou de digitar.
       */
      void refreshJobFinance().catch((e) => console.error("[finance] refresh falhou:", e));
    } catch {
      toast.error("Could not save the finances");
    } finally {
      setSavingFinanceHub(false);
    }
  };

  let finalSplitRemain = finalBalanceTotal;
  const finalExtraCharges = Math.min(extrasNetOfAccess, finalSplitRemain);
  finalSplitRemain = Math.max(0, finalSplitRemain - finalExtraCharges);
  const finalCczLine = Math.min(cczFeeNominal, finalSplitRemain);
  finalSplitRemain = Math.max(0, finalSplitRemain - finalCczLine);
  const finalParkingLine = Math.min(parkingFeeNominal, finalSplitRemain);
  finalSplitRemain = Math.max(0, finalSplitRemain - finalParkingLine);
  const matsCap = Math.max(0, Number(job.materials_cost ?? 0));
  const finalMaterials = Math.min(matsCap, finalSplitRemain);
  finalSplitRemain = Math.max(0, finalSplitRemain - finalMaterials);
  const finalLabour = finalSplitRemain;

  const statusActions = getJobStatusActions(job);
  /**
   * "Done" da visita 1 na tabela de visitas. A visita 1 é o job, então quem
   * fecha ela é a mesma transição do topo (Job completed -> final_check), com
   * as regras de `handleStatusChange` intactas. Sem essa ação disponível no
   * estágio atual, a linha não mostra botão.
   */
  const primaryVisitDoneAction = statusActions.find((a) => a.status === "final_check" && !a.special);
  /**
   * Job ainda em campo mostra "Done" na visita 1 mesmo quando a barra de topo
   * oferece outra coisa (em `scheduled` ela oferece "Start Job"): marcar a
   * visita como feita é dizer que o trabalho aconteceu. `handleStatusChange`
   * roda `canAdvanceJob` e recusa com mensagem se o estágio não permitir, então
   * o botão não fura regra nenhuma.
   */
  const primaryVisitDoneTarget: Job["status"] | null =
    primaryVisitDoneAction
      ? "final_check"
      : (["scheduled", "late", "in_progress"] as const).includes(job.status as "scheduled")
        ? "final_check"
        : null;
  /** Primary bar: keep cancel out of the strip — it lives under ⋮. */
  const inlineStatusActions = statusActions.filter((a) => a.status !== "cancelled" && a.primary);
  /** On hold, Reopen e afins moram no ⋮ (dono, 07/11/2026): no topo fica só o passo principal. */
  const menuStatusActions = statusActions.filter((a) => a.status !== "cancelled" && !a.primary);
  const runStatusAction = (action: (typeof statusActions)[number]) => {
    if (action.special === "put_on_hold") {
      setPutOnHoldReason("");
      setPutOnHoldPreset(null);
      setPutOnHoldOpen(true);
      return;
    }
    if (action.special === "resume_job") {
      openResumeJobModal();
      return;
    }
    if (action.special === "send_report_invoice") {
      openFinalReview();
      return;
    }
    if (job.status === "need_attention" && action.status === "completed") {
      // Validar um job em atenção começa sem atestado marcado:
      // é o único caminho em que ninguém ainda revisou nada.
      setOwnerApprovalChecked(false);
      setValidateCompleteOpen(true);
      return;
    }
    void handleStatusChange(job, action.status as Job["status"]).then((updated) => {
      if (updated && action.status === "final_check") setDetailTab(3);
    });
  };
  const showCancelInJobMoreMenu = statusActions.some((a) => a.status === "cancelled");
  const phaseCount = normalizeTotalPhases(job.total_phases);
  /** V2 reports progress: counts only the reports the partner has actually
   *  submitted (denominator = 0/1/2). Pre-mig-162 jobs without V2 payloads
   *  fall back to the legacy phase counters. */
  const v2FinalSubmitted = !!(job.final_report && Object.keys(job.final_report).length > 0);
  /** Reports tab tracks final report only (start report hidden from office UI). */
  const v2SubmittedCount = v2FinalSubmitted ? 1 : 0;
  const v2ApprovedCount = v2FinalSubmitted && job.final_report_approved_at ? 1 : 0;
  const reportsValidatedCount = v2SubmittedCount > 0
    ? v2ApprovedCount
    : reportPhaseIndices(phaseCount).filter((n) => Boolean(job[`report_${n}_approved` as keyof Job])).length;
  const reportsTotalCount = v2SubmittedCount > 0 ? v2SubmittedCount : phaseCount;
  const reportsProgressPercent =
    reportsTotalCount > 0 ? Math.min(100, Math.round((reportsValidatedCount / reportsTotalCount) * 100)) : 0;
  const displayPhase = phaseCount === 2 ? (job.report_2_uploaded ? 2 : 1) : 1;
  const primaryInvoiceForBadge = job.invoice_id
    ? jobInvoices.find((inv) => inv.id === job.invoice_id) ?? jobInvoices[0]
    : jobInvoices[0];
  const clientPaidInFull =
    amountDue <= 0.02 ||
    Boolean(job.customer_final_paid) ||
    (primaryInvoiceForBadge != null &&
      (primaryInvoiceForBadge.status === "paid" ||
        invoiceBalanceDueWithJobCustomerPaid(primaryInvoiceForBadge, customerPaidTotal) <= 0.02));
  const invoiceSendGate = canSendJobInvoiceEmail({
    invoice: primaryInvoiceForBadge ?? null,
    canIncludeInvoice: financeBillingContact?.canIncludeInvoice ?? true,
    documentEmail: financeBillingContact?.documentEmail,
    mode: financeBillingContact?.mode,
    loading: financeBillingLoading,
    loadError: financeBillingLoadError,
  });
  const headerBillingEmail = jobHeaderContact?.email?.trim() || "";
  const resolvedBillingEmail = financeBillingContact?.documentEmail?.trim() || "";
  const showHeaderBillingMismatch =
    !financeBillingLoading &&
    !financeBillingLoadError &&
    !!headerBillingEmail &&
    !resolvedBillingEmail;
  const showEndCustomerBillingHint =
    !financeBillingLoading &&
    !financeBillingLoadError &&
    financeBillingContact?.mode === "end_client" &&
    !resolvedBillingEmail;
  const selfBillSendGate = canSendJobSelfBillEmail({
    selfBill: jobSelfBill,
    partnerEmail: partners.find((p) => p.id === job.partner_id)?.email ?? null,
  });
  /** Invoice + self-bill stay “Draft” on this job until Review & approve (same gate as finalize in FinalReviewModal). */
  const financeDocsAwaitingJobApproval = !job.internal_invoice_approved;
  const financeDocDraftBadge = {
    label: "Draft" as const,
    className: "border-slate-500/35 bg-slate-500/10 text-slate-700 dark:text-slate-300",
  };
  const financeDocSentBadge = {
    label: "Sent" as const,
    className: "border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  };
  const financeDocCancelledBadge = {
    label: "Cancelled" as const,
    className: "border-rose-500/35 bg-rose-500/10 text-rose-700 dark:text-rose-300",
  };
  const selfBillDbDraftStatuses = new Set<SelfBill["status"]>(["draft", "accumulating", "pending_review"]);
  const invoiceLifecycleBadge: { label: "Draft" | "Sent" | "Cancelled"; className: string } | null =
    primaryInvoiceForBadge
      ? primaryInvoiceForBadge.status === "cancelled"
        ? financeDocCancelledBadge
        : primaryInvoiceForBadge.status === "draft"
          ? financeDocDraftBadge
          : financeDocSentBadge
      : null;
  /**
   * Um documento por parceiro, cada um com o que ESTE job põe nele (22/10/2026).
   * O selo do cabeçalho sai dos documentos vivos: rejeitado ou cancelado só manda
   * quando não sobra nenhum vivo (SB-14546 rejeitado da Fixfy pintava "Cancelled"
   * por cima do SB-14535 da F&V, que está aberto).
   */
  const selfBillRows = selfBillPanelRows({
    primary: jobSelfBill,
    visitDocs: visitSelfBills,
    visits: jobVisits,
    primaryJobLine: partnerCashOutJobLine,
    primaryPartnerName: job.partner_name,
  });
  const selfBillHeader = selfBillHeaderSource(selfBillRows);
  const selfBillLifecycleBadge: { label: "Draft" | "Sent" | "Cancelled"; className: string } | null = !selfBillHeader
    ? null
    : selfBillHeader.kind === "all_dead"
      ? financeDocCancelledBadge
      : job.status === "on_hold" || financeDocsAwaitingJobApproval || selfBillDbDraftStatuses.has(selfBillHeader.status)
        ? financeDocDraftBadge
        : financeDocSentBadge;
  const flowStep = jobFlowActiveStepIndex(job.status);
  const previousStageStatus = getPreviousJobStatus(job);
  const canReverseStage =
    Boolean(previousStageStatus) &&
    flowStep > 0 &&
    job.status !== "cancelled" &&
    job.status !== "completed";
  const reportsApproved = allConfiguredReportsApproved(job);
  const phaseIndexes = reportPhaseIndices(phaseCount);
  const reportMediaUrls = extractReportMediaUrls(job.report_notes);
  const hasRecordedWorkTime = Number(job.timer_elapsed_seconds ?? 0) > 0 || (job.job_type === "hourly" && hourlyBilledSeconds > 0);
  const timeSpentLabel = job.job_type === "hourly"
    ? formatOfficeTimer(hourlyWorkDisplaySeconds)
    : officeTimerDisplaySeconds != null
      ? formatOfficeTimer(officeTimerDisplaySeconds)
      : partnerLiveActiveMs != null
        ? formatPartnerLiveTimer(partnerLiveActiveMs)
        : formatOfficeTimer(Number(job.timer_elapsed_seconds ?? 0) || 0);
  const progressTimerActiveVisual =
    job.timer_is_running ||
    (partnerLiveActiveMs != null && !job.partner_timer_ended_at && officeTimerDisplaySeconds == null);
  const progressTimerPausedBadge =
    (job.partner_timer_is_paused && !job.partner_timer_ended_at && officeTimerDisplaySeconds == null) ||
    job.status === "on_hold" ||
    (officeTimerDisplaySeconds != null &&
      !job.timer_is_running &&
      job.status === "scheduled" &&
      Number(job.timer_elapsed_seconds ?? 0) > 0);
  const progressTimerSubline =
    officeTimerDisplaySeconds != null
      ? job.timer_is_running
        ? "Running"
        : job.status === "on_hold"
          ? "On Hold"
          : job.status === "scheduled" && Number(job.timer_elapsed_seconds ?? 0) > 0
            ? "Paused"
            : "Saved"
      : partnerLiveActiveMs != null
        ? job.partner_timer_ended_at
          ? "Ended"
          : "Live"
        : hasRecordedWorkTime
          ? "Recorded"
          : "Not started";
  const attestationDisplayName = profile?.full_name?.trim() || job.owner_name?.trim() || "Victor";
  const ownerAttestationText = `I, ${attestationDisplayName}, confirm I checked this report and I take full responsibility for report and payment approval for this job.`;
  const forcedPaidBySystemOwner = isJobForcePaid(job.internal_notes);
  const jobStatusContext = buildJobDetailStatusContext(job, { forcedPaidBySystemOwner });
  const customerPaidPct = billableRevenue > 0 ? Math.max(0, Math.min(100, (customerPaidTotal / billableRevenue) * 100)) : 100;
  const partnerPaidPct = partnerCap > 0 ? Math.max(0, Math.min(100, (partnerPaidTotal / partnerCap) * 100)) : 100;

  const invoicePastDueUnpaid = jobInvoices.some(
    (inv) =>
      inv.status !== "paid" &&
      inv.status !== "cancelled" &&
      inv.due_date &&
      invoiceBalanceDue(inv) > 0.02 &&
      new Date(String(inv.due_date).slice(0, 10)) < new Date(new Date().toISOString().slice(0, 10)),
  );
  const healthPaymentOverdue = amountDue > 0.02 && (invoicePastDueUnpaid || job.status === "awaiting_payment");
  const healthMissingPartner = !job.partner_id?.trim();
  const healthMissingScope = !(job.scope?.trim());
  const healthBarColorClass = statusColors.healthBarClass;
  const onHoldCalendarDays =
    job.status === "on_hold" && job.on_hold_at
      ? Math.max(0, differenceInCalendarDays(new Date(), parseISO(job.on_hold_at)))
      : 0;

  const approvalMaterialsCost = Number(job.materials_cost ?? 0);
  // As visitas 2+ entram na receita (acima) e o custo delas sai aqui: o parceiro de cada
  // visita é pago no self-bill dele, mas a margem do job é uma só (19/10/2026).
  const approvalProfit =
    approvalBillableRevenue - approvalPartnerCostForDirect - approvalMaterialsCost - extraVisitsPartner - extraVisitsMaterials;
  const approvalMarginPct = approvalBillableRevenue > 0 ? Math.round((approvalProfit / approvalBillableRevenue) * 10000) / 100 : 0;

  const approvalAmountDue = Math.max(0, approvalBillableRevenue - customerPaidTotal);
  /** Matches the main finance card: partner takes labour cap + materials reimbursement (same basis as partnerSelfBillGrossAmount). */
  const approvalPartnerGross = Math.max(0, approvalPartnerCap + approvalMaterialsCost);
  const approvalPartnerPayRemaining = Math.max(0, approvalPartnerGross - partnerPaidTotal);
  /** Quadro de valores da Final review (19/10/2026): por hora ou preço fechado, linha a linha. */
  const finalReviewBreakdown: FinalReviewBreakdown = (() => {
    const horasDoJob = job.job_type === "hourly" && approvalModalHourlyTotals ? approvalModalHourlyTotals : null;
    const taxas = horasDoJob ? resolveJobHourlyRates(job) : null;
    const clientExtras = Math.max(0, Number(job.extras_amount ?? 0)) + extraAditivo.client;
    const visitsClient = extraVisitsClient;
    return {
      type: horasDoJob ? "hourly" : "fixed",
      hours: horasDoJob?.billedHours ?? null,
      clientRate: taxas?.clientRate ?? null,
      partnerRate: taxas?.partnerRate ?? null,
      clientBase: Math.max(0, Math.round((approvalBillableRevenue - clientExtras - visitsClient) * 100) / 100),
      partnerBase: approvalPartnerExtrasSplit.base,
      clientExtras,
      partnerExtras: approvalPartnerExtrasSplit.extra,
      partnerMaterials: approvalMaterialsCost,
      visitsCount: extraVisitsCount,
      visitsClient,
      visitsPartner: Math.round((extraVisitsPartner + extraVisitsMaterials) * 100) / 100,
      clientTotal: approvalBillableRevenue,
      partnerTotal: approvalPartnerGross,
      margin: approvalProfit,
      marginPct: approvalMarginPct,
    };
  })();
  const approvalPrimaryInvoice = job.invoice_id
    ? jobInvoices.find((i) => i.id === job.invoice_id) ??
      jobInvoices.find((i) => i.invoice_kind === "combined" || i.invoice_kind === "weekly_batch") ??
      jobInvoices[0] ??
      null
    : jobInvoices.find((i) => i.invoice_kind === "combined" || i.invoice_kind === "weekly_batch") ?? jobInvoices[0] ?? null;
  /**
   * Fatura de entrada paga não quer dizer job pago (17/10/2026): no fluxo da cotação o
   * `invoice_id` do job é a entrada, e com ela paga a janela mostrava "To receive £0" com o
   * saldo ainda em aberto. Só conta a fatura do saldo ou a única do job.
   */
  const approvalInvoiceShowsPaid =
    Boolean(approvalPrimaryInvoice) &&
    approvalPrimaryInvoice.invoice_kind !== "deposit" &&
    (approvalPrimaryInvoice.status === "paid" || isInvoiceFullyPaidByAmount(approvalPrimaryInvoice));
  const approvalEffectiveCustomerDue = approvalInvoiceShowsPaid ? 0 : approvalAmountDue;
  const approvalCustomerPaidPct =
    approvalBillableRevenue > 0 ? Math.max(0, Math.min(100, (customerPaidTotal / approvalBillableRevenue) * 100)) : 100;
  const approvalPartnerPaidPct =
    approvalPartnerCap > 0 ? Math.max(0, Math.min(100, (partnerPaidTotal / approvalPartnerCap) * 100)) : 100;

  const jobBillingDetailsBody = (
    <div className="max-h-[min(72vh,620px)] space-y-4 overflow-y-auto pr-1 text-sm">
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        <div className="rounded-lg border border-emerald-200/70 bg-emerald-50/30 p-3 space-y-2">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-emerald-700">Client (money in)</p>
          <div className="space-y-1.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-text-secondary">Total billable</span>
              <span className="font-semibold tabular-nums text-emerald-700">{formatCurrency(billableRevenue)}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-text-secondary">Deposit scheduled</span>
              <span className="font-semibold tabular-nums">{formatCurrency(Number(job.customer_deposit ?? 0))}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-text-secondary">Final balance scheduled</span>
              <span className="font-semibold tabular-nums">{formatCurrency(Number(job.customer_final_payment ?? 0))}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-text-secondary">Extras (manual)</span>
              <span className={cn("font-semibold tabular-nums", extrasNetOfAccess > 0.02 ? "text-emerald-700" : "text-text-tertiary")}>
                {extrasNetOfAccess > 0.02 ? `+${formatCurrency(extrasNetOfAccess)}` : formatCurrency(0)}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-text-secondary">CCZ + Parking</span>
              <span className={cn("font-semibold tabular-nums", attributedAccessNominal > 0.02 ? "text-emerald-700" : "text-text-tertiary")}>
                {attributedAccessNominal > 0.02 ? `+${formatCurrency(attributedAccessNominal)}` : formatCurrency(0)}
              </span>
            </div>
            <div className="border-t border-emerald-200/70 pt-1.5 flex items-center justify-between">
              <span className="text-text-secondary">Collected</span>
              <span className="font-semibold tabular-nums">{formatCurrency(customerPaidTotal)}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-text-secondary">Still due</span>
              <span className={cn("font-bold tabular-nums", amountDue > 0.02 ? "text-red-600" : "text-emerald-700")}>
                {formatCurrency(amountDue)}
              </span>
            </div>
          </div>
        </div>

        <div className="rounded-lg border border-rose-200/70 bg-rose-50/30 p-3 space-y-2">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-rose-700">Partner (money out)</p>
          <div className="space-y-1.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-text-secondary">
                {partnerUsesClawbackUi
                  ? "Cancellation clawback (partner owes)"
                  : partnerUsesCompensationUi
                    ? "Cancellation compensation (Fixfy pays)"
                    : "Partner total (incl. materials)"}
              </span>
              {partnerUsesCompensationUi && !partnerUsesClawbackUi ? (
                /* Editável: era o único número do job que, uma vez salvo no
                   modal de cancelamento, só saía do sistema por SQL. */
                <CompensacaoEditavel
                  jobId={job.id}
                  valor={officePartnerCompensation}
                  onSalvo={() => void refreshJobFinance()}
                />
              ) : (
                <span className="font-semibold tabular-nums text-rose-700">
                  {partnerUsesClawbackUi
                    ? formatCurrencyPrecise(-partnerClawbackOwed)
                    : formatCurrency(partnerCashOutTotal)}
                </span>
              )}
            </div>
            {!partnerUsesClawbackUi && !partnerUsesCompensationUi ? (
              <>
            <div className="flex items-center justify-between">
              <span className="text-text-secondary">Base labour</span>
              <span className="font-semibold tabular-nums">-{formatCurrency(partnerCashOutBase)}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-text-secondary">Total Extras</span>
              <span className={cn("font-semibold tabular-nums", partnerExtraTotalDisplay > 0.02 ? "text-rose-700" : "text-text-tertiary")}>
                {partnerExtraTotalDisplay > 0.02 ? `-${formatCurrency(partnerExtraTotalDisplay)}` : formatCurrency(0)}
              </span>
            </div>
            {hasPartnerDeductions ? (
              <div className="flex items-center justify-between">
                <span className="text-text-secondary">Deductions</span>
                <span className="font-semibold tabular-nums text-emerald-700">
                  {formatSignedCurrency(partnerDeductionsTotal)}
                </span>
              </div>
            ) : null}
            <div className="flex items-center justify-between">
              <span className="text-text-secondary">Materials</span>
              <span className="font-semibold tabular-nums">-{formatCurrency(Math.max(0, Number(job.materials_cost ?? 0)))}</span>
            </div>
              </>
            ) : null}
            <div className="border-t border-rose-200/70 pt-1.5 flex items-center justify-between">
              <span className="text-text-secondary">Paid out</span>
              <span className="font-semibold tabular-nums">{formatCurrency(partnerPaidTotal)}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-text-secondary">{partnerUsesClawbackUi ? "Clawback (payout −)" : "Still due"}</span>
              <span className={cn("font-bold tabular-nums", partnerUsesClawbackUi || partnerPayRemaining > 0.02 ? "text-amber-700" : "text-emerald-700")}>
                {partnerUsesClawbackUi ? formatCurrencyPrecise(-partnerClawbackOwed) : formatCurrency(partnerPayRemaining)}
              </span>
            </div>
          </div>
        </div>
      </div>

      <div className="rounded-lg border border-border-light bg-card p-3 space-y-2">
        <p className="text-[10px] font-semibold uppercase tracking-wide text-text-secondary">Profit & Loss</p>
        <div className="space-y-1.5 text-xs">
          <div className="flex items-center justify-between">
            <span className="text-text-secondary">Revenue (client)</span>
            <span className="font-semibold tabular-nums text-emerald-700">{formatCurrency(billableRevenue)}</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-text-secondary">Direct costs (partner + materials)</span>
            <span className="font-semibold tabular-nums text-red-600">-{formatCurrency(directCost)}</span>
          </div>
          <div className="border-t border-border-light pt-1.5 flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-text-secondary">Net profit / margin</span>
            <span className={cn("text-base font-bold tabular-nums", profit >= 0 ? "text-emerald-700" : "text-red-600")}>
              {formatCurrency(profit)}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-text-tertiary">Margin %</span>
            <span className={cn("font-semibold tabular-nums", marginPct >= 0 ? "text-amber-700" : "text-red-600")}>
              {marginPct}%
            </span>
          </div>
        </div>
      </div>

      {quoteLineBreakdown && (
        <div className="rounded-md border border-border-light bg-surface-hover/30 p-3 space-y-2">
          <p className="text-[10px] font-semibold text-text-tertiary uppercase tracking-wide">Client quote lines</p>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <div className="rounded-md border border-border bg-card px-2 py-2">
              <p className="text-[10px] text-text-tertiary uppercase">Labour</p>
              <p className="text-sm font-semibold tabular-nums">{formatCurrency(quoteLineBreakdown.totals.labour)}</p>
            </div>
            <div className="rounded-md border border-border bg-card px-2 py-2">
              <p className="text-[10px] text-text-tertiary uppercase">Materials</p>
              <p className="text-sm font-semibold tabular-nums">{formatCurrency(quoteLineBreakdown.totals.materials)}</p>
            </div>
            <div className="rounded-md border border-border bg-card px-2 py-2">
              <p className="text-[10px] text-text-tertiary uppercase">Other</p>
              <p className="text-sm font-semibold tabular-nums">{formatCurrency(quoteLineBreakdown.totals.other)}</p>
            </div>
          </div>
        </div>
      )}

      {customerScheduleMismatch ? (
        <p className="text-xs text-amber-700 dark:text-amber-300">
          Scheduled deposit + final ({formatCurrency(scheduledCustomerTotal)}) differs from billable total (
          {formatCurrency(billableRevenue)}). Adjust deposit/final on the Setup tab if needed.
        </p>
      ) : null}
    </div>
  );

  /** Nota interna: grava no job (internal_notes, como sempre) e na Command history. */
  const publishInternalNote = async () => {
    if (!job || !internalNoteDraft.trim()) return;
    const note = internalNoteDraft.trim();
    const stamp = new Date().toISOString();
    const author = profile?.full_name?.trim() || profile?.email?.trim() || "User";
    const line = `[${stamp}] ${author}: ${note}`;
    const prev = (job.internal_notes ?? "").trim();
    const combined = prev ? `${prev}\n\n${line}` : line;
    setSavingInternalNote(true);
    try {
      const updated = await handleJobUpdate(job.id, { internal_notes: combined }, { silent: true, notifyPartner: false });
      if (updated) {
        await logAudit({
          entityType: "job",
          entityId: job.id,
          entityRef: job.reference,
          action: "note",
          fieldName: "internal_note",
          newValue: note,
          userId: profile?.id,
          userName: profile?.full_name,
          metadata: { source: "command_history", at: stamp },
        }).catch(() => {});
        setInternalNoteDraft("");
        setHistoryReload((n) => n + 1);
        setHistoryOpen(true);
      }
    } finally {
      setSavingInternalNote(false);
    }
  };

  /** Notas antigas que só existem no texto do job (antes do audit): entram na linha do tempo. */
  const legacyNoteLogs: AuditLog[] = internalNotesEntries
    .filter((e) => e.iso)
    .map((e, i) => ({
      id: `legacy-note-${i}-${e.iso}`,
      entity_type: "job",
      entity_id: job?.id ?? "",
      action: "note",
      field_name: "internal_note",
      new_value: e.text,
      user_name: e.author,
      created_at: e.iso,
      metadata: { legacy: true },
    }));

  return (
    <PageTransition>
      <div className="w-full pb-4">
        <div className="w-full overflow-hidden rounded-xl border border-border bg-card shadow-sm">
          <div className={cn("h-[3px] w-full shrink-0", healthBarColorClass)} aria-hidden />

          {/* ── TOP BAR ── */}
          <div className="border-b border-border-light px-4 py-3">
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
              <div className="flex min-w-0 flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-8 w-8 shrink-0 p-0"
                  aria-label="Previous job"
                  title={prevJobNavId ? "Previous job in list" : "No previous job — open from Jobs list"}
                  disabled={!prevJobNavId}
                  onClick={() => goToPreviousJob()}
                  icon={<ChevronLeft className="h-3.5 w-3.5" />}
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  loading={refreshingJob}
                  className="h-8 w-8 shrink-0 p-0"
                  icon={<RefreshCw className="h-3.5 w-3.5" />}
                  onClick={() => void refreshJobFinance()}
                  title="Reload job, payments, and documents from the server"
                  aria-label="Refresh job"
                />
                <h1 className="m-0 font-display text-[20px] font-bold leading-none tracking-tight text-text-primary tabular-nums">{job.reference}</h1>
                <ZendeskTicketBadge
                  source={job.external_source}
                  ref={job.external_ref}
                  jobId={job.id}
                  zendeskSubdomain={process.env.NEXT_PUBLIC_ZENDESK_SUBDOMAIN ?? null}
                />
                <div className="flex min-w-0 max-w-full flex-wrap items-center gap-1">
                  <Badge variant={config.variant} dot={config.dot} size="sm" className={cn(statusColors.topBadgeClass || undefined, onHoldBadge?.className)}>
                    {config.label}
                  </Badge>
                  <JobScheduleTimingChip job={job} />
                  {jobStatusContext ? <JobDetailStatusContextChip ctx={jobStatusContext} /> : null}
                </div>
                {/* Late e Overdue dizem o mesmo (data passou): fica só o Late (dono, 19/10/2026). */}
                {displayStatus !== "late" ? <JobOverdueBadge job={job} size="sm" /> : null}
                <JobCardRefusedBadge job={job} size="sm" showHistory />
              </div>
              <div className="flex flex-wrap items-center justify-end gap-1.5">
                {/* O status Unassigned / Auto assigning já diz que falta parceiro: o chip só aparece fora deles (dono, 09/11/2026). */}
                {healthMissingPartner && job.status !== "unassigned" && job.status !== "auto_assigning" ? (
                  <span className="text-[10px] font-medium rounded-full px-2 py-0.5 border border-amber-500/45 bg-amber-500/10 text-amber-900 dark:text-amber-100">
                    {jobPartnerListKind(job) === "auto_assign" ? "⏳ Auto assigning" : "⚠ No partner"}
                  </span>
                ) : null}
                {healthMissingScope ? (
                  <span className="text-[10px] font-medium rounded-full px-2 py-0.5 border border-amber-500/45 bg-amber-500/10 text-amber-900 dark:text-amber-100">
                    ⚠ No scope
                  </span>
                ) : null}
            {inlineStatusActions.map((action, idx) => {
              const completeGreenClass =
                "border-emerald-600/45 bg-emerald-600 text-white hover:bg-emerald-700 shadow-sm dark:border-emerald-700/55 dark:bg-emerald-600 dark:hover:bg-emerald-500";
              const holdDarkRedClass =
                "border-red-950/40 bg-red-950/[0.08] text-red-950 hover:bg-red-950/12 dark:border-red-900/55 dark:bg-red-950/45 dark:text-red-50 dark:hover:bg-red-950/55";
              const variant =
                action.destructive ? "danger" : action.primary && action.tone !== "success" ? "primary" : "outline";
              const toneClass = action.tone === "success" ? completeGreenClass : action.tone === "hold" ? holdDarkRedClass : undefined;
              return (
                <Button
                  key={`${action.special ?? action.status}-${idx}`}
                  variant={variant}
                  className={cn(toneClass, "h-8 px-2.5 text-xs")}
                  size="sm"
                  icon={<action.icon className="h-3.5 w-3.5" />}
                  onClick={() => runStatusAction(action)}
                >
                  {action.label}
                </Button>
              );
            })}
            {job.status !== "cancelled" && job.status !== "deleted" && job.status !== "on_hold" ? (
              <Button
                variant="outline"
                size="sm"
                className="h-8 border-red-700/35 px-2.5 text-xs text-red-800 hover:bg-red-50 dark:text-red-200 dark:hover:bg-red-950/40"
                icon={<MessageSquareWarning className="h-3.5 w-3.5" />}
                onClick={() => setLogComplaintOpen(true)}
              >
                Log complaint
              </Button>
            ) : null}
                <JobActionsMenu
                  iconOnly
                  groups={[
                    {
                      key: "client",
                      label: "Client payment",
                      icon: Wallet,
                      items: [
                        ...(isAdmin
                          ? [{
                              key: "client_pay",
                              label: "Record payment received",
                              hint: "Bank, cash or card already taken",
                              icon: Plus,
                              disabled: job.status === "cancelled" || job.status === "deleted",
                              onSelect: () => {
                                setMoneyDrawerInitialExtraType(undefined);
                                setMoneyDrawerFlow("client_pay");
                                setMoneyDrawerOpen(true);
                              },
                            }]
                          : []),
                        ...(!clientPaidInFull
                          ? [
                              {
                                key: "request_email",
                                label: "Request payment by email",
                                hint: "Invoice PDF with a Stripe link",
                                icon: Mail,
                                disabled: !invoiceSendGate.ok || financeBillingLoading || loadingInvoices || jobInvoices.length === 0,
                                title: invoiceSendGate.ok ? "No invoice on this job yet" : invoiceSendGate.reason,
                                onSelect: () => void handleOpenRequestPaymentModal({ initialPercent: 100 }),
                              },
                              {
                                key: "copy_link",
                                label: "Copy payment link",
                                hint: "Full open balance",
                                icon: Copy,
                                disabled: !(primaryInvoiceForBadge ?? jobInvoices[0])?.reference,
                                title: "No invoice linked to this job yet",
                                onSelect: () => {
                                  const inv = primaryInvoiceForBadge ?? jobInvoices[0];
                                  if (inv?.reference) void copyInvoicePayLink(inv.reference);
                                },
                              },
                              {
                                key: "partial",
                                label: "Request partial payment",
                                hint: "Pick a %, then copy or email",
                                icon: Percent,
                                disabled: loadingInvoices || jobInvoices.length === 0,
                                title: "No invoice linked to this job yet",
                                onSelect: () => void handleOpenRequestPaymentModal({ initialPercent: 50, allowWithoutEmail: true }),
                              },
                            ]
                          : []),
                        {
                          key: "client_extra",
                          label: "Add extra charge",
                          hint: "Raises what the client pays",
                          icon: Plus,
                          disabled: job.status === "cancelled" || job.status === "deleted",
                          onSelect: () => {
                            setMoneyDrawerInitialExtraType("Labour");
                            setMoneyDrawerFlow("client_extra");
                            setMoneyDrawerOpen(true);
                          },
                        },
                        {
                          key: "client_discount",
                          label: "Add discount",
                          icon: MinusCircle,
                          disabled: job.status === "cancelled" || job.status === "deleted",
                          onSelect: () => {
                            setMoneyDrawerInitialExtraType("Discount — labour");
                            setMoneyDrawerFlow("client_extra");
                            setMoneyDrawerOpen(true);
                          },
                        },
                        ...(isAdmin && customerPaidTotal > 0.02
                          ? [{
                              key: "refund",
                              label: "Refund client",
                              hint: "Back to the card, or record a bank transfer",
                              icon: Undo2,
                              danger: true,
                              onSelect: () => setRefundOpen(true),
                            }]
                          : []),
                      ],
                    },
                    {
                      key: "partner",
                      label: "Partner",
                      icon: HardHat,
                      items: [
                        ...(isAdmin
                          ? [{
                              key: "partner_pay",
                              label: "Record partner payment",
                              hint: "Money already paid to the partner",
                              icon: Send,
                              disabled: !job.partner_id?.trim() || job.status === "cancelled",
                              title: "Assign a partner first",
                              onSelect: () => {
                                setMoneyDrawerFlow("partner_pay");
                                setMoneyDrawerOpen(true);
                              },
                            }]
                          : []),
                        {
                          key: "partner_extra",
                          label: "Add partner charge",
                          hint: "Raises what the partner gets",
                          icon: Plus,
                          disabled: !job.partner_id?.trim() || job.status === "cancelled",
                          title: "Assign a partner first",
                          onSelect: () => {
                            setMoneyDrawerInitialExtraType("Labour");
                            setMoneyDrawerFlow("partner_extra");
                            setMoneyDrawerOpen(true);
                          },
                        },
                        {
                          key: "partner_deduction",
                          label: "Add deduction",
                          icon: MinusCircle,
                          disabled: !job.partner_id?.trim() || job.status === "cancelled",
                          title: "Assign a partner first",
                          onSelect: () => {
                            setMoneyDrawerInitialExtraType("Discount — labour");
                            setMoneyDrawerFlow("partner_extra");
                            setMoneyDrawerOpen(true);
                          },
                        },
                        {
                          key: "partner_swap",
                          label: job.partner_id ? "Swap partner" : "Assign partner",
                          icon: UserRoundCog,
                          disabled: signingOffPartner || dispatchingAutoAssign || cancellingAutoAssign,
                          onSelect: () => setPartnerModalOpen(true),
                        },
                        ...(job.partner_id?.trim()
                          ? [{
                              key: "partner_resend",
                              label: "Resend job email",
                              icon: Mail,
                              disabled: signingOffPartner || savingPartner || resendingPartnerEmail,
                              onSelect: () => void handleResendPartnerEmail(),
                            }]
                          : []),
                      ],
                    },
                    {
                      key: "schedule",
                      label: "Schedule",
                      icon: Calendar,
                      items: [
                        ...(canOpenQuickReschedule
                          ? [{
                              key: "reschedule",
                              label: "Reschedule",
                              icon: Calendar,
                              onSelect: () => void openQuickReschedule(),
                            }]
                          : []),
                        ...(JOB_DETAIL_MULTI_VISITS_UI_ENABLED
                          ? [{
                              key: "add_visit",
                              label: "Add visit",
                              icon: CalendarPlus,
                              onSelect: () => {
                                setDetailTab(0);
                                setVisitOpenCreateSignal((k) => k + 1);
                              },
                            }]
                          : []),
                      ],
                    },
                    {
                      key: "job",
                      label: "Job",
                      icon: Briefcase,
                      items: [
                        ...(job.status !== "cancelled" && job.status !== "deleted" && job.status !== "completed"
                          ? [{
                              key: "finish",
                              label: "Complete job",
                              hint: "Review report and send invoice",
                              icon: CheckCircle2,
                              onSelect: () => openFinalReview(),
                            }]
                          : []),
                        ...menuStatusActions.map((action) => ({
                          key: `status_${action.special ?? action.status}`,
                          label: action.label,
                          icon: action.icon,
                          onSelect: () => runStatusAction(action),
                        })),
                        ...(showCancelInJobMoreMenu
                          ? [{
                              key: "cancel",
                              label: "Cancel job",
                              icon: XCircle,
                              danger: true,
                              onSelect: () => setCancelJobOpen(true),
                            }]
                          : []),
                      ],
                    },
                  ]}
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-8 w-8 shrink-0 p-0"
                  aria-label="Next job"
                  title={nextJobNavId ? "Next job in list" : "No next job — open from Jobs list"}
                  disabled={!nextJobNavId}
                  onClick={() => goToNextJob()}
                  icon={<ChevronRight className="h-3.5 w-3.5" />}
                />
              </div>
            </div>
          </div>

        <div className="space-y-0">
        {/* Status context (on hold reason, cancellation, paid, lost) — compact chip in header next to badge */}

        {job.status !== "cancelled" && job.status !== "deleted" ? (
          <section className="border-b border-border-light bg-card/30" aria-label="Work time and job progress">
            <div className="px-4 py-3">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0 flex items-baseline gap-2">
                  <p className="truncate text-sm font-semibold text-text-primary">
                    {JOB_FLOW_STEPS[flowStep]?.label ?? "Progress"}
                  </p>
                  <span className="shrink-0 text-[10px] font-medium tabular-nums text-text-tertiary">
                    Step {Math.min(flowStep + 1, JOB_FLOW_STEPS.length)} of {JOB_FLOW_STEPS.length}
                  </span>
                  {canReverseStage ? (
                    <button
                      type="button"
                      className="inline-flex items-center gap-1.5 rounded-full border border-border bg-transparent px-2.5 py-1 text-xs text-text-tertiary transition-colors hover:border-warning hover:bg-warning-light hover:text-[var(--warn-ink)]"
                      onClick={() => {
                        if (!previousStageStatus) return;
                        void handleStatusChange(job, previousStageStatus);
                      }}
                      title="Go back one stage"
                    >
                      <ChevronLeft className="h-[11px] w-[11px]" />
                      Back stage
                    </button>
                  ) : null}
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  {/* Sem tempo nenhum ("Not started · 0s") o chip não diz nada: some. */}
                  {progressTimerSubline === "Not started" ? null : (
                  <div
                    className={cn(
                      "inline-flex max-w-[11rem] items-center gap-1 rounded-md border border-border-light bg-card/80 px-1.5 py-0.5",
                      progressTimerActiveVisual && "border-emerald-500/25 bg-emerald-500/10",
                    )}
                  >
                    <Timer className="h-3 w-3 shrink-0 text-text-tertiary" strokeWidth={2} aria-hidden />
                    <span className="truncate text-[10px] text-text-secondary">{progressTimerSubline}</span>
                    <span className="text-[11px] font-bold tabular-nums text-text-primary">{timeSpentLabel}</span>
                    {canEditWorkTime ? (
                      <button
                        type="button"
                        className="ml-0.5 shrink-0 rounded p-0.5 text-text-tertiary transition-colors hover:bg-surface-hover hover:text-primary"
                        onClick={openWorkTimeEditor}
                        title={
                          job.job_type === "hourly"
                            ? "Edit work time (updates pricing)"
                            : "Edit recorded time"
                        }
                        aria-label="Edit work time"
                      >
                        <Pencil className="h-3 w-3" />
                      </button>
                    ) : null}
                  </div>
                  )}
                  {progressTimerPausedBadge ? (
                    <Badge variant="warning" size="sm" className="h-5 px-1 text-[9px]">
                      Paused
                    </Badge>
                  ) : null}
                  <span className="rounded-full border border-emerald-500/25 bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
                    {Math.round(((flowStep + 1) / JOB_FLOW_STEPS.length) * 100)}% complete
                  </span>
                </div>
              </div>
              <ol
                className="mt-1.5 flex w-full items-start gap-0 overflow-x-auto pb-1 [scrollbar-width:thin] md:grid md:grid-cols-6 md:overflow-visible"
                role="list"
              >
                {JOB_FLOW_STEPS.map((step, idx) => {
                  const done = statusColors.completedAllSteps || flowStep > idx;
                  const current = flowStep === idx;
                  const currentOrCompletedActive = statusColors.completedAllSteps || current;
                  const Icon = step.icon;
                  const isOnHoldStep = (step.statuses as readonly string[]).includes("on_hold");
                  const isAwaitingPayStep = (step.statuses as readonly string[]).includes("awaiting_payment");
                  const onHoldStuck = isOnHoldStep && job.status === "on_hold" && onHoldCalendarDays > 2;
                  const payStepOverdue = isAwaitingPayStep && healthPaymentOverdue;
                  const dotClass = payStepOverdue
                    ? "border-red-600 bg-red-50 text-red-700 dark:bg-red-950/35 dark:text-red-300"
                    : onHoldStuck
                      ? "border-amber-500 bg-amber-500/15 text-amber-800 dark:text-amber-200"
                      : currentOrCompletedActive
                        ? statusColors.activeStepDotClass
                        : done
                          ? "border-emerald-600 bg-emerald-600 text-white"
                          : "border-border bg-muted/60 text-text-tertiary";
                  const labelClass = payStepOverdue
                    ? "text-red-600 dark:text-red-400 font-semibold"
                    : onHoldStuck
                      ? "text-amber-700 dark:text-amber-300 font-semibold"
                      : currentOrCompletedActive
                        ? statusColors.activeStepLabelClass
                        : done
                          ? "text-emerald-800 dark:text-emerald-300/90 font-medium"
                          : "text-text-tertiary font-medium";
                  return (
                    <li
                      key={step.label}
                      className="relative flex min-w-[3.5rem] flex-1 flex-col items-center px-0.5 text-center md:min-w-0"
                      aria-current={current ? "step" : undefined}
                    >
                      {idx > 0 ? (
                        <div
                          className="absolute left-0 top-[11px] hidden h-px w-1/2 -translate-x-1/2 bg-border md:block"
                          aria-hidden
                        />
                      ) : null}
                      <div className="relative z-[1] flex flex-col items-center gap-0.5">
                        {done && !(isAwaitingPayStep && payStepOverdue) && !onHoldStuck ? (
                          <span
                            className={cn(
                              "flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-full border-2 border-emerald-600 bg-emerald-600 text-white shadow-sm",
                            )}
                          >
                            <Check className="h-2.5 w-2.5" strokeWidth={2.5} aria-hidden />
                          </span>
                        ) : (
                          <span
                            className={cn(
                              "flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-full border-2 transition-colors",
                              dotClass,
                            )}
                          >
                            <Icon className="h-2.5 w-2.5 shrink-0" strokeWidth={2} aria-hidden />
                          </span>
                        )}
                        <span className={cn("max-w-[5.5rem] text-[10px] leading-tight text-balance sm:max-w-none", labelClass)}>
                          {step.label}
                        </span>
                        {onHoldStuck ? (
                          <span className="text-[9px] font-medium text-amber-700 dark:text-amber-400">{onHoldCalendarDays}d parado</span>
                        ) : payStepOverdue ? (
                          <span className="text-[9px] font-medium text-red-600 dark:text-red-400">Payment overdue</span>
                        ) : null}
                      </div>
                    </li>
                  );
                })}
              </ol>
            </div>
          </section>
        ) : (
          <p className="mx-3 mb-3 text-sm text-text-tertiary">This job was cancelled — workflow stopped.</p>
        )}

        {/* ── Job amount / margin (compact metrics bar) ── */}
        <div className="grid min-h-0 grid-cols-2 divide-x divide-y divide-border-light border-b border-border-light bg-surface-hover/30 px-1 py-2 dark:bg-surface-secondary/20 lg:grid-cols-4 lg:divide-y-0">
          <div className="flex min-w-0 flex-col justify-center border-border-light px-3 py-3 sm:px-4 lg:border-r">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-text-secondary">Job Amount</p>
            <p className="text-2xl font-bold tabular-nums leading-tight tracking-tight text-text-primary">{formatCurrency(billableRevenue)}</p>
            <p className="mt-0.5 text-[10px] text-text-tertiary leading-none">Incl. extras</p>
          </div>
          <div className="flex min-w-0 flex-col justify-center border-border-light px-3 py-3 sm:px-4 lg:border-r">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-text-secondary">Partner Cost</p>
            <p className="text-2xl font-bold tabular-nums leading-tight tracking-tight text-text-secondary">{formatCurrency(partnerCapBase)}</p>
          </div>
          <div className="flex min-w-0 flex-col justify-center border-border-light px-3 py-3 sm:px-4 lg:border-r">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-text-secondary">Margin</p>
            <p
              className={cn(
                "text-2xl font-bold tabular-nums leading-tight tracking-tight",
                profit >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-red-600 dark:text-red-400",
              )}
            >
              {formatCurrency(profit)}
            </p>
            <p className="mt-0.5 text-[10px] text-text-tertiary leading-none">After partner + materials</p>
          </div>
          <div className="flex min-w-0 flex-col justify-center px-3 py-3 sm:px-4">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-text-secondary">Margin %</p>
            <p className={cn("text-2xl font-bold tabular-nums tracking-tight", marginAppearance.pctClass)}>{marginPct}%</p>
          </div>
        </div>

        {/* ── MAIN GRID (sidebar stacks below main until lg) ── */}
        <div className="grid min-h-0 grid-cols-1 lg:grid-cols-[minmax(0,1fr)_342px] lg:items-stretch">
          {/* ═══ LEFT — operational column ═══ */}
          <div className="min-h-0 min-w-0 space-y-3 border-border-light p-3 sm:p-4 lg:border-r">

            {/* MAP + CLIENT + SCHEDULE */}
            <div className="overflow-hidden rounded-xl border border-border-light bg-white shadow-sm ring-1 ring-black/[0.04] dark:border-[#2b313d] dark:bg-[#141922] dark:ring-white/[0.03]">
              <div className="grid min-h-0 grid-cols-1 bg-white dark:bg-[#141922] sm:grid-cols-2 sm:divide-x sm:divide-border-light dark:sm:divide-[#2b313d]">
                <div className="relative min-h-[200px] w-full min-w-0 border-b border-border-light bg-gradient-to-b from-sky-50/50 to-surface-hover/40 sm:min-h-[240px] sm:border-b-0">
                  <LocationMiniMap
                    address={job.property_address}
                    className="flex h-full min-h-[200px] w-full min-w-0 flex-col sm:min-h-[240px]"
                    mapHeight="100%"
                    showAddressBelowMap={false}
                    lazy
                  />
                </div>
                <div className="flex min-w-0 flex-col gap-3 p-4">
                  <div className="mb-3 flex items-start justify-between gap-2">
                    {(() => {
                      const JobTypeIcon = getJobTypeIcon(job.title ?? "");
                      const typePillClass = getJobTypePillClass(job.title ?? "");
                      return job.title?.trim() ? (
                        <div className="flex min-w-0 flex-nowrap items-center gap-1.5 [&>*]:shrink-0 [&>*]:whitespace-nowrap">
                          <p
                            className={cn("inline-flex h-7 min-w-0 !shrink items-center gap-1.5 rounded-md border border-transparent px-2.5 text-xs font-bold leading-none", typePillClass)}
                            title={job.title.trim()}
                          >
                            <JobTypeIcon className="h-[11px] w-[11px] shrink-0" />
                            <span className="truncate">{job.title.trim()}</span>
                          </p>
                          {!isHousekeepJobDetail ? (
                            <>
                              <span
                                className={cn(
                                  "inline-flex h-7 items-center gap-1 rounded-md border border-border bg-surface-hover px-2.5 text-xs font-semibold leading-none text-text-secondary dark:border-[#2f3440] dark:bg-[#1a202a]",
                                  job.job_type === "hourly" && "border-[#7c3aed]/40 bg-[#f5f3ff] text-[#5b21b6]",
                                )}
                              >
                                {job.job_type === "hourly" ? <Clock className="h-3 w-3 shrink-0" /> : <Lock className="h-3 w-3 shrink-0" />}
                                {pricingModeLabel(job.job_type === "hourly" ? "hourly" : "fixed")}
                              </span>
                              {/* "Hourly (min 1 hour)" repete o Smart Price (ou contradiz o Fixed): só faixa de verdade (EPC, FRA) vira chip. */}
                              {job.catalog_band_label?.trim() && !/^hourly\b/i.test(job.catalog_band_label.trim()) ? (
                                <span className={"inline-flex h-7 items-center gap-1 rounded-md border border-border bg-surface-hover px-2.5 text-xs font-semibold leading-none text-text-secondary dark:border-[#2f3440] dark:bg-[#1a202a]"}>{job.catalog_band_label.trim()}</span>
                              ) : null}
                              <span
                                className={cn(
                                  "inline-flex h-7 items-center gap-1 rounded-md border border-border bg-surface-hover px-2.5 text-xs font-semibold leading-none text-text-secondary dark:border-[#2f3440] dark:bg-[#1a202a]",
                                  jobScheduleKindLabel === "Recurring" && "border-primary/35 bg-primary/10 text-primary",
                                )}
                              >
                                {jobScheduleKindLabel === "Recurring" ? "Recurring" : "One-off"}
                              </span>
                              {jobPartnerListKind(job) === "auto_assign" ? (
                                <Badge variant="info" dot size="sm" className="h-7 text-[11px] font-semibold normal-case">
                                  Auto assign
                                </Badge>
                              ) : null}
                            </>
                          ) : null}
                          <div className="relative" ref={jobEditMenuRef}>
                            <button
                              type="button"
                              className={cn(
                                "flex h-[26px] w-[26px] items-center justify-center rounded-full border border-border bg-surface-hover text-text-tertiary transition-colors hover:border-primary/35 hover:bg-primary-light/60 hover:text-primary dark:border-[#2f3440] dark:bg-[#1a202a] dark:hover:border-primary/45 dark:hover:bg-primary/15 dark:hover:text-primary",
                                (jobEditMenuOpen || clientEditAccordionOpen) && "border-primary/35 bg-primary-light/60 text-primary",
                              )}
                              disabled={job.status === "cancelled"}
                              onClick={() => setJobEditMenuOpen((o) => !o)}
                              title="Edit job"
                              aria-label="Edit job"
                              aria-haspopup="menu"
                              aria-expanded={jobEditMenuOpen}
                            >
                              <Pencil className="h-3 w-3" />
                            </button>
                            {jobEditMenuOpen ? (
                              <div
                                role="menu"
                                className="absolute right-0 top-full z-50 mt-1 w-60 rounded-xl border border-border-light bg-card p-1 shadow-lg dark:border-border"
                              >
                                <button
                                  type="button"
                                  role="menuitem"
                                  className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] font-medium text-text-primary hover:bg-surface-hover"
                                  onClick={() => {
                                    setJobEditMenuOpen(false);
                                    openJobBillingTypeEdit();
                                  }}
                                >
                                  <Briefcase className="h-4 w-4 shrink-0 text-text-secondary" />
                                  Service and assignment
                                </button>
                                <button
                                  type="button"
                                  role="menuitem"
                                  className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] font-medium text-text-primary hover:bg-surface-hover"
                                  onClick={() => {
                                    setJobEditMenuOpen(false);
                                    setClientEditAccordionOpen((o) => !o);
                                  }}
                                >
                                  <UserRoundCog className="h-4 w-4 shrink-0 text-text-secondary" />
                                  {clientEditAccordionOpen ? "Close client and address" : "Client and address"}
                                </button>
                                {canOpenQuickReschedule ? (
                                  <button
                                    type="button"
                                    role="menuitem"
                                    className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] font-medium text-text-primary hover:bg-surface-hover"
                                    onClick={() => {
                                      setJobEditMenuOpen(false);
                                      void openQuickReschedule();
                                    }}
                                  >
                                    <Calendar className="h-4 w-4 shrink-0 text-text-secondary" />
                                    Date and arrival
                                  </button>
                                ) : null}
                              </div>
                            ) : null}
                          </div>
                        </div>
                      ) : (
                        <p className="text-sm font-medium text-text-tertiary">No service title</p>
                      );
                    })()}
                  </div>
                  <div>
                    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                      {(() => {
                        const linkedName = jobHeaderLinkedClient?.full_name?.trim() || "";
                        const displayName =
                          linkedName || job.client_name?.trim() || "—";
                        const clientId = job.client_id?.trim() || "";
                        if (clientId) {
                          return (
                            <Link
                              href={`/clients?clientId=${encodeURIComponent(clientId)}`}
                              className="text-sm font-semibold leading-tight text-text-primary hover:text-primary hover:underline"
                              title="Open client card"
                            >
                              {displayName}
                            </Link>
                          );
                        }
                        return (
                          <p className="text-sm font-semibold leading-tight text-text-primary">{displayName}</p>
                        );
                      })()}
                      {jobHeaderAccount ? (
                        <span
                          title={`Account: ${jobHeaderAccount.label}`}
                          className="inline-flex max-w-full min-w-0 items-center gap-1.5 rounded-md border border-border-light bg-surface-hover/90 px-2 py-0.5 text-xs font-semibold text-text-primary shadow-sm dark:border-[#2b313d] dark:bg-[#1a202a]/90"
                        >
                          {jobHeaderAccount.logoUrl ? (
                            <img
                              src={jobHeaderAccount.logoUrl}
                              alt=""
                              width={16}
                              height={16}
                              className="h-3.5 w-3.5 shrink-0 rounded object-contain sm:h-4 sm:w-4"
                              loading="lazy"
                            />
                          ) : (
                            <Building2 className="h-3 w-3 shrink-0 text-text-tertiary opacity-70" aria-hidden />
                          )}
                          <span className="min-w-0 truncate normal-case tracking-normal">{jobHeaderAccount.label}</span>
                        </span>
                      ) : null}
                    </div>
                    {job.property_address?.trim() ? (
                      <a
                        href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(job.property_address.trim())}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        title="Open in Google Maps"
                        className="mt-1 inline-flex items-start gap-1 text-xs leading-snug text-text-tertiary underline-offset-2 hover:text-primary hover:underline"
                      >
                        <MapPin className="mt-px h-3 w-3 shrink-0" aria-hidden />
                        <span className="line-clamp-4">{job.property_address}</span>
                      </a>
                    ) : null}
                    {jobHeaderContact && (jobHeaderContact.phone || jobHeaderContact.email) ? (
                      <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] leading-snug">
                        {jobHeaderContact.phone ? (
                          // O número abre a conversa no Atendimento lateral (7983), não o WhatsApp de fora.
                          <button
                            type="button"
                            onClick={() => {
                              if (!abrirConversaNoAtendimento(jobHeaderContact.phone, job.client_name || "Client")) {
                                toast.error("This number does not look like a WhatsApp number");
                              }
                            }}
                            className="inline-flex min-w-0 items-center gap-1 font-medium text-text-secondary hover:text-text-primary hover:underline"
                            title="Open the conversation in Atendimento"
                          >
                            <JobHeaderWhatsAppIcon className="h-3 w-3 shrink-0 text-[#25D366]" />
                            {jobHeaderContact.phone}
                          </button>
                        ) : null}
                        {jobHeaderContact.email ? (
                          <a
                            href={`mailto:${jobHeaderContact.email}`}
                            className="min-w-0 max-w-[min(100%,14rem)] truncate text-text-tertiary hover:text-primary hover:underline"
                          >
                            {jobHeaderContact.email}
                          </a>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                  {(() => {
                    const displayDate =
                      scheduleDate.trim() ||
                      job.scheduled_date?.slice(0, 10) ||
                      job.scheduled_start_at?.slice(0, 10) ||
                      "";
                    // Form state is in UK wall-clock; convert to UTC ISO so the
                    // UK-timezone formatters render the same hours back.
                    const uiStartUtcIso =
                      displayDate && scheduleTime.trim()
                        ? ukWallClockToUtcIso(displayDate, scheduleTime.trim())
                        : "";
                    const startIso = uiStartUtcIso || job.scheduled_start_at?.trim() || "";
                    const windowValue = Number(scheduleWindowMins);
                    const hasWindow = Number.isFinite(windowValue) && windowValue > 0;
                    const windowLabel =
                      ARRIVAL_WINDOW_OPTIONS.find((opt) => opt.value === scheduleWindowMins)?.label ??
                      (hasWindow ? `${Math.round(windowValue / 60)}h` : "No");
                    const rangeFromStored =
                      job.scheduled_start_at && job.scheduled_end_at
                        ? formatArrivalTimeRange(job.scheduled_start_at, job.scheduled_end_at)
                        : null;
                    const rangeFromUi =
                      hasWindow && uiStartUtcIso
                        ? formatArrivalTimeRange(
                            uiStartUtcIso,
                            new Date(new Date(uiStartUtcIso).getTime() + windowValue * 60_000).toISOString(),
                          )
                        : null;
                    const agreedArrivalRange = rangeFromStored || rangeFromUi;
                    const slotId =
                      scheduleTime.trim() && scheduleWindowMins.trim()
                        ? matchArrivalSlot(scheduleTime.trim(), scheduleWindowMins)
                        : null;
                    const slotLabel = slotId ? ARRIVAL_SLOTS.find((s) => s.id === slotId)?.label : null;
                    /**
                     * A janela GRAVADA ganha do rótulo do slot.
                     *
                     * Visto ao vivo no JOB-9463 (19/08): a plataforma marcou
                     * 12:00–16:00, o OS gravou 12:00–16:00, e esta tela
                     * mostrava "01PM–03PM". O culpado é o `nearestArrivalSlot`,
                     * que hidrata o seletor encaixando 12:00/240min no slot
                     * mais próximo (13:00/120) — bom para preencher um
                     * dropdown, péssimo como VERDADE na tela: quem briefa o
                     * parceiro por aqui manda ele chegar fora da janela que o
                     * cliente recebeu. Slot só aparece quando não há janela
                     * gravada nenhuma.
                     */
                    const arrivalDisplay = agreedArrivalRange ?? slotLabel;
                    /**
                     * Com visitas extras, "visit date" tem que ser a próxima que
                     * vem, não a primeira que aconteceu: quem abre o card quer
                     * saber quando alguém pisa lá de novo.
                     */
                    const nextVisit = nextVisitLine(job, jobVisits, Date.now());
                    const nextIsExtra = !!nextVisit && nextVisit.visitIndex > 1;
                    return (
                      <div className="border-t border-[#e8e5e0] py-2.5 dark:border-[#2b313d]">
                        <div className="mt-1 grid grid-cols-3 overflow-hidden rounded-lg border border-border bg-surface-secondary">
                          {[
                            {
                              key: "start",
                              icon: Calendar,
                              label: "Visit",
                              value: displayDate ? formatDate(displayDate) : "Not set",
                            },
                            {
                              key: "finish",
                              icon: CalendarPlus,
                              label: "Expected finish",
                              value: scheduleFinishDisplayYmd ? formatDate(scheduleFinishDisplayYmd) : "Not set",
                            },
                            {
                              key: "arrival",
                              icon: Clock,
                              label: "Arrival",
                              value: arrivalDisplay
                                ? arrivalDisplay
                                : startIso
                                  ? `${formatHourMinuteAmPm(new Date(startIso))} · ${windowLabel} window`
                                  : "Not set",
                            },
                          ].map((cell, i) => (
                            <div
                              key={cell.key}
                              className={cn(
                                "min-w-0 px-3 py-2",
                                i > 0 && "border-l border-border",
                              )}
                            >
                              <p className="flex items-center gap-1 text-[11px] text-text-tertiary">
                                <cell.icon className="h-3 w-3 shrink-0" aria-hidden />
                                {cell.label}
                              </p>
                              <p className="mt-0.5 truncate text-[13px] font-semibold text-text-primary" title={cell.value}>
                                {cell.value}
                              </p>
                            </div>
                          ))}
                        </div>
                        {nextIsExtra && nextVisit ? (
                          <button
                            type="button"
                            onClick={() => {
                              // Visitas moram no Details (19/10/2026): abre e rola até a seção.
                              setDetailTab(0);
                              queueMicrotask(() => document.getElementById("job-visits")?.scrollIntoView({ behavior: "smooth", block: "center" }));
                            }}
                            className="mt-1.5 flex items-center gap-2 text-sm text-text-secondary transition-colors hover:text-primary dark:text-[#d2d8e2]"
                            title="Show the visits"
                          >
                            <Layers className="h-[13px] w-[13px] shrink-0 text-text-tertiary dark:text-text-tertiary" />
                            <span>
                              <span className="font-medium">Next: visit {nextVisit.visitIndex}</span>
                              {nextVisit.scheduledDate ? ` · ${formatDate(nextVisit.scheduledDate)}` : ""}
                              {nextVisit.partnerName ? (
                                <span className="text-text-tertiary dark:text-text-tertiary"> · {nextVisit.partnerName}</span>
                              ) : null}
                            </span>
                          </button>
                        ) : null}
                      </div>
                    );
                  })()}
                  {!isHousekeepJobDetail ? (
                    <>
                        <div className="grid grid-cols-2 overflow-hidden rounded-lg border border-border bg-surface-secondary">
                          {[
                            {
                              key: "ccz",
                              label: "Congestion charge",
                              on: effectiveCustomerInCcz,
                              fee: accessFees.cczFeeGbp,
                              disabled: job.status === "cancelled" || savingAccessFees || (!cczEligibleAddress && !job.in_ccz),
                              onToggle: () => {
                                if (cczEligibleAddress) void saveAccessFeeFlags({ in_ccz: !Boolean(job.in_ccz) });
                                else if (job.in_ccz) void saveAccessFeeFlags({ in_ccz: false });
                              },
                              hint: cczParkingFieldTooltipText,
                            },
                            {
                              key: "parking",
                              label: "Parking",
                              on: job.has_free_parking === false,
                              fee: accessFees.parkingFeeGbp,
                              disabled: job.status === "cancelled" || savingAccessFees,
                              onToggle: () => void saveAccessFeeFlags({ has_free_parking: !Boolean(job.has_free_parking) }),
                              hint: null,
                            },
                          ].map((t, i) => (
                            <button
                              key={t.key}
                              type="button"
                              role="switch"
                              aria-checked={t.on}
                              aria-label={`${t.label} fee`}
                              disabled={t.disabled}
                              title={t.hint ?? undefined}
                              onClick={t.onToggle}
                              className={cn(
                                "flex h-9 min-w-0 items-center gap-2 px-3 text-left transition-colors hover:bg-surface-hover disabled:cursor-not-allowed disabled:opacity-55",
                                i > 0 && "border-l border-border",
                              )}
                            >
                              <span className="text-[12px] font-medium text-text-tertiary">{t.label}</span>
                              <span
                                className={cn(
                                  "ml-auto text-[12px] font-semibold tabular-nums",
                                  t.on ? "text-[var(--ok)]" : "text-text-tertiary",
                                )}
                              >
                                {t.on ? `+${formatCurrency(t.fee)}` : "No fee"}
                              </span>
                              <span
                                className={cn(
                                  "relative h-4 w-7 shrink-0 rounded-full transition-colors",
                                  t.on ? "bg-[var(--ok)]" : "bg-[var(--line-2)]",
                                )}
                                aria-hidden
                              >
                                <span
                                  className={cn(
                                    "absolute left-0.5 top-0.5 h-3 w-3 rounded-full bg-white shadow transition-transform",
                                    t.on && "translate-x-3",
                                  )}
                                />
                              </span>
                            </button>
                          ))}
                        </div>
                      {job.job_type === "hourly" && hourlyTimeEditOpen ? (
                        <div className="mt-2.5 flex flex-wrap items-center gap-2">
                          <Input
                            type="number"
                            min={0}
                            value={hourlyEditHours}
                            onChange={(e) => setHourlyEditHours(e.target.value)}
                            className="h-8 w-14 text-center text-sm"
                          />
                          <span className="text-xs text-text-secondary">h</span>
                          <Input
                            type="number"
                            min={0}
                            max={59}
                            value={hourlyEditMinutes}
                            onChange={(e) => setHourlyEditMinutes(e.target.value)}
                            className="h-8 w-14 text-center text-sm"
                          />
                          <span className="text-xs text-text-secondary">m</span>
                          <Button
                            type="button"
                            size="sm"
                            className="h-8 px-3 text-xs"
                            loading={savingHourlyTimeEdit}
                            onClick={() => void handleSaveHourlyTimeEdit()}
                          >
                            Save
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="h-8 px-3 text-xs"
                            disabled={savingHourlyTimeEdit}
                            onClick={() => setHourlyTimeEditOpen(false)}
                          >
                            Cancel
                          </Button>
                        </div>
                      ) : null}
                      {job.job_type === "fixed" && fixedRatesInlineOpen ? (
                        <div className="mt-2 rounded-lg border border-border bg-surface-secondary p-3 dark:border-[#2b313d] dark:bg-[#161c26]">
                          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                            <div>
                              <label className="mb-1 block text-[11px] font-medium text-text-secondary">Client rate £</label>
                              <Input
                                type="number"
                                min={0}
                                step="0.01"
                                value={fixedInlineClientRate}
                                onChange={(e) => setFixedInlineClientRate(e.target.value)}
                                className="h-9 text-sm"
                              />
                            </div>
                            <div>
                              <label className="mb-1 block text-[11px] font-medium text-text-secondary">Partner Cost £</label>
                              <Input
                                type="number"
                                min={0}
                                step="0.01"
                                value={fixedInlinePartnerCost}
                                onChange={(e) => setFixedInlinePartnerCost(e.target.value)}
                                className="h-9 text-sm"
                              />
                            </div>
                          </div>
                          <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                            <Button
                              type="button"
                              size="sm"
                              variant="primary"
                              className="h-9"
                              loading={savingFixedInlineRates}
                              onClick={() => void handleSaveFixedInlineRates()}
                            >
                              Update rates
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              className="h-9"
                              disabled={savingFixedInlineRates}
                              onClick={() => setFixedRatesInlineOpen(false)}
                            >
                              Cancel
                            </Button>
                          </div>
                          <p className="mt-2 text-[10px] text-text-tertiary">This will update the invoice amount</p>
                        </div>
                      ) : null}
                    </>
                  ) : null}
                </div>
              </div>
              {clientEditAccordionOpen ? (
                <div style={{ borderTop: "0.5px solid #E4E4E8", background: "#FAFAFB" }}>
                  <div className={cn("space-y-2 px-3 py-2", job.status === "cancelled" && "pointer-events-none opacity-50")}>
                    {job.client_id && propertyEdit ? (
                      <>
                        <ClientAddressPicker
                          value={propertyEdit}
                          onChange={setPropertyEdit}
                          labelClient="Client"
                          labelAddress="Property address"
                          jobCurrentAddressOnly
                          clientNameInputClassName={cn(
                            JOB_DETAIL_INLINE_INPUT_FIELD_CLASS,
                            "px-3 text-sm outline-none",
                          )}
                        />
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          loading={savingProperty}
                          disabled={job.status === "cancelled"}
                          onClick={handleSaveLinkedProperty}
                        >
                          Save client & address
                        </Button>
                      </>
                    ) : (
                      <div className="space-y-2">
                        <AddressAutocomplete
                          value={unlinkedAddressDraft}
                          onChange={setUnlinkedAddressDraft}
                          onSelect={(p) => setUnlinkedAddressDraft(p.full_address)}
                          label="Property address"
                          placeholder="Type address or postcode…"
                          fieldClassName={cn(JOB_DETAIL_INLINE_INPUT_FIELD_CLASS, "px-3")}
                        />
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          loading={savingUnlinkedAddress}
                          onClick={handleSaveUnlinkedProperty}
                        >
                          Save address
                        </Button>
                      </div>
                    )}
                  </div>
                </div>
              ) : null}
            </div>

            {/* Scope / photos / reports / financial — tabbed */}
            <div className="overflow-hidden rounded-xl border border-border-light bg-surface-secondary shadow-sm dark:border-[#2b313d] dark:bg-[#141922]">
              <div className="flex flex-wrap border-b border-border-light bg-surface-secondary dark:border-[#2b313d] dark:bg-[#141922]">
                {(
                  [
                    { label: "Details", index: 0 as const },
                    { label: "Documents", index: 2 as const },
                    { label: "Reports", index: 3 as const },
                    ...(temReclamacao ? [{ label: "Complaint", index: 6 as const }] : []),
                    ...(canManageJobs ? [{ label: "Settings", index: 5 as const }] : []),
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.label}
                    type="button"
                    onClick={() => setDetailTab(tab.index)}
                    className={cn(
                      "min-w-0 flex-1 px-1.5 py-2.5 text-center text-[12px] font-semibold transition-colors sm:px-2",
                      detailTab === tab.index
                        ? "border-b-2 border-primary text-primary"
                        : "border-b-2 border-transparent text-text-secondary hover:text-text-primary",
                    )}
                  >
                    {tab.label}
                  </button>
                ))}
                <span className="inline-flex items-center px-2">
                  <FixfyHintIcon label="Job details" text={{
                    0: "Review the scope of work and service details.",
                    1: "Review the primary visit and any additional visits linked to this job.",
                    2: "Review documents and files linked to this job.",
                    3: "Review completion reports and their approval status.",
                    4: "Review job financial details.",
                    5: "Manage job configuration and operational settings.",
                    6: "Review the complaint and the actions needed to resolve it.",
                  }[detailTab] ?? "Review information linked to this job."} />
                </span>
              </div>
              <div className="p-3 space-y-3 bg-surface-secondary dark:bg-[#161c26]">
              {detailTab === 0 ? (
              <div className="space-y-3">
              <div className="space-y-1.5 border-t border-border pt-2">
                <div className="flex items-center justify-between gap-2">
                  <JobCardTitleWithHint
                    title="Scope"
                    hint="Scope is required before assigning a partner. Site photos are on the Site photos tab."
                    titleClassName="text-xs font-semibold text-text-primary"
                  />
                  {!scopeEditing ? (
                    <button
                      type="button"
                      onClick={() => setScopeEditing(true)}
                      className="flex h-[26px] w-[26px] items-center justify-center rounded-full border border-border bg-surface-hover text-text-tertiary transition-colors hover:border-primary/35 hover:bg-primary-light/60 hover:text-primary dark:border-[#2f3440] dark:bg-[#1a202a] dark:hover:border-primary/45 dark:hover:bg-primary/15 dark:hover:text-primary"
                      title="Edit scope"
                      aria-label="Edit scope"
                    >
                      <Pencil className="h-3 w-3" />
                    </button>
                  ) : null}
                </div>
                {!scopeEditing ? (
                  scopeReadText ? (
                    <div className="relative">
                      <div
                        className={cn(
                          "text-sm leading-relaxed text-text-primary whitespace-pre-wrap",
                          scopeIsLong && !scopeExpanded && "overflow-hidden pb-10",
                        )}
                        style={
                          scopeIsLong && !scopeExpanded
                            ? { maxHeight: JOB_SCOPE_COLLAPSED_MAX_HEIGHT }
                            : undefined
                        }
                      >
                        {scopeReadText}
                      </div>
                      {scopeIsLong && !scopeExpanded ? (
                        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 flex justify-center bg-gradient-to-t from-card from-35% via-card/85 to-transparent pt-12 pb-0.5 dark:from-[#141922] dark:via-[#141922]/85">
                          <button
                            type="button"
                            className="pointer-events-auto inline-flex items-center gap-1.5 rounded-full border border-primary/30 bg-card px-4 py-1.5 text-xs font-semibold text-primary shadow-md ring-1 ring-primary/10 transition-colors hover:border-primary/50 hover:bg-primary-light/60 dark:border-primary/40 dark:bg-[#1a202a] dark:hover:bg-primary/15"
                            onClick={() => setScopeExpanded(true)}
                          >
                            See more
                            <ChevronDown className="h-4 w-4 shrink-0 animate-bounce" aria-hidden />
                          </button>
                        </div>
                      ) : null}
                      {scopeIsLong && scopeExpanded ? (
                        <div className="mt-2 flex justify-center">
                          <button
                            type="button"
                            className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface-hover px-4 py-1.5 text-xs font-semibold text-text-secondary transition-colors hover:border-border hover:bg-muted/80 hover:text-text-primary dark:border-[#2f3440] dark:bg-[#1a202a]"
                            onClick={() => setScopeExpanded(false)}
                          >
                            See less
                            <ChevronDown className="h-4 w-4 shrink-0 rotate-180" aria-hidden />
                          </button>
                        </div>
                      ) : null}
                    </div>
                  ) : (
                    <p className="text-sm text-text-tertiary italic">No scope yet — use the pencil to add one.</p>
                  )
                ) : (
                  <>
                    <textarea
                      value={scopeDraft}
                      onChange={(e) => setScopeDraft(e.target.value)}
                      rows={6}
                      placeholder="Describe what the partner is expected to do…"
                      className={cn(JOB_DETAIL_MULTILINE_FIELD_CLASS, "min-h-[140px]")}
                      autoFocus
                    />
                    <div className="flex flex-wrap gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        loading={savingScope}
                        onClick={async () => {
                          if (!job) return;
                          setSavingScope(true);
                          try {
                            await handleJobUpdate(job.id, { scope: scopeDraft.trim() || undefined });
                            setScopeEditing(false);
                          } finally {
                            setSavingScope(false);
                          }
                        }}
                      >
                        Save scope
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={savingScope}
                        onClick={() => {
                          setScopeDraft(job.scope ?? "");
                          setScopeEditing(false);
                        }}
                      >
                        Cancel
                      </Button>
                    </div>
                  </>
                )}
              </div>

              {/*
                As fotos do local moram AQUI, logo abaixo do escopo, e não numa
                aba própria (dono, 09/09/2026). Escopo e foto são a mesma
                pergunta — "o que é este trabalho" — e separá-las em duas abas
                obrigava a ir e voltar para responder uma coisa só.
              */}
              <div className="space-y-1.5 pt-2 border-t border-border">
              <div className="space-y-2">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="text-xs font-medium text-text-secondary">Site reference photos</p>
                  {job ? (
                    <p className="text-[11px] text-text-tertiary tabular-nums">
                      {coerceJobImagesArray(job.images).length}/{JOB_SITE_PHOTOS_MAX}
                    </p>
                  ) : null}
                </div>
                <div className="flex flex-wrap gap-2 items-start">
                  {job && coerceJobImagesArray(job.images).map((url, i) => (
                    <div key={`${url}-${i}`} className="relative shrink-0 group">
                      <a href={url} target="_blank" rel="noopener noreferrer" className="block rounded-lg overflow-hidden border border-border-light ring-1 ring-black/5">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={url} alt="" className="h-16 w-16 object-cover sm:h-[4.5rem] sm:w-[4.5rem]" />
                      </a>
                      <button
                        type="button"
                        className="absolute -top-1 -right-1 h-6 w-6 rounded-full bg-card border border-border text-xs text-text-tertiary hover:text-red-600 hover:border-red-200"
                        title="Remove photo"
                        onClick={async () => {
                          if (!job) return;
                          const next = coerceJobImagesArray(job.images).filter((_, j) => j !== i);
                          await handleJobUpdate(job.id, { images: next }, { silent: true });
                        }}
                      >
                        ×
                      </button>
                    </div>
                  ))}
                  {job && coerceJobImagesArray(job.images).length < JOB_SITE_PHOTOS_MAX ? (
                  <label className="inline-flex items-center justify-center h-16 w-16 sm:h-[4.5rem] sm:w-[4.5rem] rounded-lg border border-dashed border-border bg-surface-hover/50 cursor-pointer hover:border-primary/40 transition-colors">
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/gif"
                      multiple
                      className="hidden"
                      disabled={sitePhotoUploading || !job}
                      onChange={async (e) => {
                        const files = e.target.files ? Array.from(e.target.files) : [];
                        if (!files.length || !job) return;
                        const current = coerceJobImagesArray(job.images);
                        const room = JOB_SITE_PHOTOS_MAX - current.length;
                        if (room <= 0) {
                          toast.error(`Maximum ${JOB_SITE_PHOTOS_MAX} photos per job.`);
                          e.target.value = "";
                          return;
                        }
                        const take = files.slice(0, room);
                        if (files.length > take.length) {
                          toast.message(`Only ${take.length} photo(s) added (limit ${JOB_SITE_PHOTOS_MAX} per job).`);
                        }
                        setSitePhotoUploading(true);
                        try {
                          const urls = await uploadQuoteInviteImages(take, `job/${job.id}`);
                          const next = [...current, ...urls];
                          await handleJobUpdate(job.id, { images: next }, { silent: true });
                          toast.success(take.length === 1 ? "Photo added" : `${take.length} photos added`);
                        } catch (err) {
                          toast.error(getErrorMessage(err, "Upload failed"));
                        } finally {
                          setSitePhotoUploading(false);
                          e.target.value = "";
                        }
                      }}
                    />
                    {sitePhotoUploading ? (
                      <span className="text-[10px] text-text-tertiary">…</span>
                    ) : (
                      <ImagePlus className="h-5 w-5 text-text-tertiary" aria-hidden />
                    )}
                  </label>
                  ) : null}
                </div>
              </div>
              </div>

              <div className="space-y-1.5 pt-2 border-t border-border">
                <div className="flex items-center justify-between gap-2">
                  <JobCardTitleWithHint
                    title="Report link (optional)"
                    hint="External URL — Google Drive, Notion, shared doc. Not shown to the client."
                    titleClassName="text-xs font-semibold text-text-primary"
                  />
                  <div className="flex items-center gap-2">
                    {!reportLinkEditing && reportLinkReadHref ? (
                      <a
                        href={reportLinkReadHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                      >
                        Open link
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    ) : null}
                    {!reportLinkEditing ? (
                      <button
                        type="button"
                        onClick={() => setReportLinkEditing(true)}
                        className="flex h-[26px] w-[26px] items-center justify-center rounded-full border border-border bg-surface-hover text-text-tertiary transition-colors hover:border-primary/35 hover:bg-primary-light/60 hover:text-primary dark:border-[#2f3440] dark:bg-[#1a202a] dark:hover:border-primary/45 dark:hover:bg-primary/15 dark:hover:text-primary"
                        title="Edit report link"
                        aria-label="Edit report link"
                      >
                        <Pencil className="h-3 w-3" />
                      </button>
                    ) : null}
                  </div>
                </div>
                {!reportLinkEditing ? (
                  reportLinkReadRaw ? (
                    reportLinkReadHref ? (
                      <a
                        href={reportLinkReadHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="block truncate text-sm text-primary hover:underline"
                        title={reportLinkReadRaw}
                      >
                        {reportLinkReadRaw}
                      </a>
                    ) : (
                      <p className="truncate text-sm text-text-primary" title={reportLinkReadRaw}>{reportLinkReadRaw}</p>
                    )
                  ) : (
                    <p className="text-sm text-text-tertiary italic">No report link yet — use the pencil to add one.</p>
                  )
                ) : (
                  <>
                    <Input
                      type="url"
                      value={reportLinkDraft}
                      onChange={(e) => setReportLinkDraft(e.target.value)}
                      placeholder="https://…"
                      className={cn(JOB_DETAIL_INLINE_INPUT_FIELD_CLASS, "h-auto min-h-0")}
                      autoFocus
                    />
                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        loading={savingReportLink}
                        onClick={async () => {
                          if (!job) return;
                          setSavingReportLink(true);
                          try {
                            await handleJobUpdate(job.id, { report_link: reportLinkDraft.trim() || null });
                            setReportLinkEditing(false);
                          } finally {
                            setSavingReportLink(false);
                          }
                        }}
                      >
                        Save report link
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={savingReportLink}
                        onClick={() => {
                          setReportLinkDraft(job.report_link ?? "");
                          setReportLinkEditing(false);
                        }}
                      >
                        Cancel
                      </Button>
                      {jobReportLinkHref(reportLinkDraft) ? (
                        <a
                          href={jobReportLinkHref(reportLinkDraft)!}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline"
                        >
                          Open link
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      ) : null}
                    </div>
                  </>
                )}
              </div>
              </div>
              ) : null}

              {/* Sempre montada (só escondida): o "Add visit" do menu manda um sinal
                  que a aba lê ao montar; remontar a cada troca reabriria o formulário. */}
              {/* Visitas dentro do Details (dono, 19/10/2026): quase todo job tem uma só, então
                  é uma linha; com mais de uma, viram cartões. Fica montada para o "Add visit" do menu. */}
              {JOB_DETAIL_MULTI_VISITS_UI_ENABLED ? (
                <div hidden={detailTab !== 0} id="job-visits" className="mt-3 space-y-1.5 border-t border-border pt-2">
                  <p className="m-0 text-xs font-semibold text-text-primary">Visits</p>
                  <VisitsTab
                    job={job}
                    openCreateSignal={visitOpenCreateSignal}
                    onEditPrimarySchedule={canOpenQuickReschedule ? openQuickReschedule : undefined}
                    onChangePrimaryPartner={() => setPartnerModalOpen(true)}
                    onEditPrimaryValues={() => openFinanceHub("client")}
                    onVisitsChanged={() => setVisitsRefreshKey((n) => n + 1)}
                    onCompletePrimary={
                      primaryVisitDoneTarget
                        ? async () => {
                            const updated = await handleStatusChange(job, primaryVisitDoneTarget);
                            return !!updated;
                          }
                        : undefined
                    }
                    completePrimaryLabel={primaryVisitDoneAction?.label ?? "Mark visit 1 done"}
                    onFinishJob={() => {
                      /**
                       * Fechar o trabalho pela tabela de visitas é o mesmo
                       * caminho do topo: leva para Final checks quando ainda
                       * não está lá (com `canAdvanceJob` valendo) e abre a
                       * revisão. Job já em Final checks em diante só abre.
                       */
                      void (async () => {
                        if (jobStatusRank(job.status) < 40) {
                          const updated = await handleStatusChange(job, "final_check");
                          if (!updated) return;
                        }
                        openFinalReview();
                      })();
                    }}
                    onJobChanged={() => void refreshJobFinance()}
                    onJobStatusBumpRequested={(suggestedStatus) => {
                      void handleStatusChange(job, suggestedStatus);
                    }}
                  />
                </div>
              ) : null}

              {detailTab === 2 && job ? <JobDocumentsPanel job={job} onUpdate={handleJobUpdate} /> : null}

              {detailTab === 3 ? (
            <>
            {/* Fixfy visual system: navy labels, inset card, coral for pending, emerald for validated success feedback. */}
            <div
              className="rounded-[12px] overflow-hidden bg-white"
              style={{ border: "0.5px solid #E4E4E8", boxShadow: "0 1px 3px rgba(2,0,64,0.04)" }}
            >
              <div
                className="flex flex-wrap items-center justify-between gap-3 px-[18px] py-[14px]"
                style={{ background: "#FAFAFB", borderBottom: "0.5px solid #E4E4E8" }}
              >
                <p
                  className="text-[11px] font-medium uppercase flex items-center gap-1.5"
                  style={{ color: "#020040", letterSpacing: "0.6px" }}
                >
                  <FileText className="h-3.5 w-3.5" /> Reports
                </p>
                <div className="flex items-center gap-2 shrink-0">
                  <Progress
                    value={reportsProgressPercent}
                    size="sm"
                    color={reportsProgressPercent === 100 ? "emerald" : "primary"}
                    className="w-24 min-w-[6rem]"
                  />
                  <span
                    className="text-[11px] font-semibold tabular-nums"
                    style={{ color: "#020040" }}
                  >
                    {reportsProgressPercent}%
                  </span>
                </div>
              </div>

              <div className="p-[18px] space-y-[14px]">
              {/* O painel do link é ferramenta, não ação principal: o botão de
                  preencher vive no rodapé da aba, um só, para não haver dois
                  "Upload report" na mesma tela. */}
              <PartnerReportLinkPanel
                jobId={job.id}
                hasPartner={!!job.partner_id}
                isZendeskLinked={job.external_source === "zendesk" && !!job.external_ref}
                bothReportsSubmitted={v2FinalSubmitted}
              />
              <ClientWebReportLink
                jobId={job.id}
                hasReport={v2FinalSubmitted || !!(job.start_report && Object.keys(job.start_report).length > 0)}
              />
              {/* Partner who never opens the app: the office types the report
                  here so the PDF and Stefane get the same payload as always.
                  With a final report on the job it reopens as edit — fields
                  prefilled, saved photos kept, new files appended. A start
                  report without `source` came live from the partner app and is
                  never rewritten. */}
              <FillReportModal
                open={fillReportOpen}
                onClose={() => setFillReportOpen(false)}
                jobId={job.id}
                jobReference={job.reference}
                jobTitle={job.title}
                catalogServiceId={job.catalog_service_id ?? null}
                scheduledDate={job.scheduled_date ?? null}
                startAlreadySubmitted={
                  !!job.start_report_submitted &&
                  typeof (job.start_report as Record<string, unknown> | null)?.source !== "string"
                }
                existingStart={(job.start_report as Record<string, unknown> | null) ?? null}
                existingFinal={v2FinalSubmitted ? ((job.final_report as Record<string, unknown> | null) ?? null) : null}
                timerStartedAt={job.partner_timer_started_at ?? null}
                timerEndedAt={job.partner_timer_ended_at ?? null}
                onSubmitted={recarregarJob}
              />
              {/* A nota vem antes dos cards porque a conta é das duas metades
                  juntas, e antes do Approve porque é lá que ela serve. */}
              <ReportHealthCard
                jobUuid={job.id}
                jobTitle={job.title ?? null}
                startReport={job.start_report}
                finalReport={job.final_report}
                finalReportSubmitted={job.final_report_submitted ?? null}
                timerStartedAt={job.partner_timer_started_at ?? null}
                timerEndedAt={job.partner_timer_ended_at ?? null}
                reportLink={job.report_link ?? null}
              />
              <JobReportV2Card
                jobId={job.id}
                kind="final"
                rawReport={job.final_report}
                rawStartReport={job.start_report}
                approvedAt={job.final_report_approved_at ?? null}
                onApprovalChange={recarregarJob}
                timerStartedAt={job.partner_timer_started_at ?? null}
                timerEndedAt={job.partner_timer_ended_at ?? null}
              />
              {/* Stefane: o estado do envio na plataforma de origem. Só estado —
                  a ação de enviar vive no passo 3 da revisão final, para não
                  haver dois botões "approve" a dois centímetros um do outro. */}
              <StefaneReportButton jobId={job.id} onEnviado={recarregarJob} />
              <JobPartnerMediaCard jobId={job.id} />
              <JobOnHoldSubmissionCard jobId={job.id} />

              {/* A única ação principal da aba, e o que ela diz depende do que
                  falta: sem relatório, preencher; com relatório, revisar e
                  aprovar — que é a mesma revisão do botão do topo. */}
              <div
                className="flex flex-wrap items-center justify-between gap-2 pt-[12px]"
                style={{ borderTop: "0.5px solid #E4E4E8" }}
              >
                <p className="text-[11px]" style={{ color: "#6B6B70" }}>
                  {v2FinalSubmitted
                    ? `${v2ApprovedCount}/${v2SubmittedCount} final report validated`
                    : "No final report yet."}
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  {v2FinalSubmitted ? (
                    <>
                      {/* Reabre o modal preenchido: corrige um typo, junta a foto
                          que chegou depois, sem refazer o relatório. */}
                      <button
                        type="button"
                        onClick={() => setFillReportOpen(true)}
                        className="inline-flex items-center gap-1.5 rounded-[6px] bg-white px-[12px] py-[7px] text-[12px] font-medium cursor-pointer"
                        style={{ color: "#020040", border: "0.5px solid #D8D8DD" }}
                      >
                        Edit report
                      </button>
                      {/* Awaiting payment e onde o job fica quando o trabalho
                          acabou e o relatorio ainda nao chegou na plataforma do
                          cliente. Ate agora reenviar so existia dentro da
                          revisao final, que ja tinha sido fechada — a pessoa
                          via o job parado e nao tinha por onde insistir. */}
                      {job.status === "awaiting_payment" ? (
                        <button
                          type="button"
                          disabled={reenviandoRelatorio}
                          onClick={() => void reenviarRelatorioExterno()}
                          className="inline-flex items-center gap-1.5 rounded-[6px] bg-white px-[12px] py-[7px] text-[12px] font-medium cursor-pointer disabled:opacity-50"
                          style={{ color: "#020040", border: "0.5px solid #D8D8DD" }}
                        >
                          <RefreshCw className={cn("h-3.5 w-3.5", reenviandoRelatorio && "animate-spin")} />
                          {reenviandoRelatorio ? "Sending…" : "Try again"}
                        </button>
                      ) : null}
                      <JobReportV2DownloadButton jobId={job.id} reference={job.reference} rawFinalReport={job.final_report} />
                      {/* Ver e guardar: as duas coisas que esta aba faz agora.
                          Decidir se o relatório serve é da nota da IA acima, e
                          terminar o job é do Finish work no cabeçalho. */}
                      <JobReportPhotosZipButton jobId={job.id} reference={job.reference} />
                      {/*
                        O botao de finalizar saiu daqui (17/08). Ele chamava
                        `openFinalReview`, exatamente o mesmo handler do botao do
                        cabecalho, entao eram duas portas para a mesma sala. Duas
                        portas iguais na mesma tela nao dao escolha, dao duvida:
                        a pessoa para para descobrir se sao a mesma coisa.

                        Fica um lugar so para terminar o trabalho, e ele e o do
                        cabecalho, que e onde moram as acoes de status do job.
                        Este card volta a ser o que ele e: o relatorio.
                      */}
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setFillReportOpen(true)}
                      className="inline-flex items-center gap-1.5 rounded-[6px] px-[14px] py-[7px] text-[12px] font-semibold text-white cursor-pointer"
                      style={{ background: "#020040" }}
                    >
                      <PencilLine className="h-3.5 w-3.5" />
                      Upload report
                    </button>
                  )}
                </div>
              </div>
              </div>
            </div>
            </>
            ) : null}


            {/*
              A aba da reclamação: o que o cliente disse, e o que o parceiro
              respondeu, um embaixo do outro. Antes essas duas metades moravam
              em lugares diferentes — a queixa num campo do topo, a resposta
              perdida na aba Reports entre relatórios e fotos — e ninguém
              conseguia ler a história de uma vez.
            */}
            {detailTab === 6 && job ? (
              <div className="p-4">
                <JobComplaintJournal job={job} zendeskSubdomain={process.env.NEXT_PUBLIC_ZENDESK_SUBDOMAIN ?? null} />
              </div>
            ) : null}

            {canManageJobs && detailTab === 5 ? (
            <div className="space-y-3">
            <details className="group rounded-xl border border-border-light bg-card overflow-hidden" open>
              <summary className="flex items-center justify-between p-3 cursor-pointer select-none">
                <p className="text-[10px] font-semibold text-text-tertiary uppercase tracking-wide">Zendesk ticket</p>
                <ChevronDown className="h-4 w-4 text-text-tertiary transition-transform group-open:rotate-180" />
              </summary>
              <div className="px-3 pb-3 space-y-4 border-t border-border-light pt-3">
                <JobZendeskLinkCard
                  embedded
                  jobId={job.id}
                  externalSource={job.external_source}
                  externalRef={job.external_ref}
                  zendeskSubdomain={process.env.NEXT_PUBLIC_ZENDESK_SUBDOMAIN ?? null}
                  onChanged={() => router.refresh()}
                />
                <JobZendeskStatus
                  jobId={job.id}
                  zendeskSubdomain={process.env.NEXT_PUBLIC_ZENDESK_SUBDOMAIN ?? null}
                />
              </div>
            </details>

            {/* Money stays admin: manage_jobs opens Setup for the Zendesk link only. */}
            {isAdmin && (
            <details className="group rounded-xl border border-border-light bg-card overflow-hidden" open>
              <summary className="flex items-center justify-between p-3 cursor-pointer select-none">
                <p className="text-[10px] font-semibold text-text-tertiary uppercase tracking-wide">Financial setup</p>
                <ChevronDown className="h-4 w-4 text-text-tertiary transition-transform group-open:rotate-180" />
              </summary>
              <div className="px-3 pb-3 space-y-3 border-t border-border-light pt-3">
                {customerScheduleMismatch && (
                  <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 flex gap-2 text-xs text-amber-900 dark:text-amber-100">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                    Deposit + final ({formatCurrency(scheduledCustomerTotal)}) ≠ billable total ({formatCurrency(billableRevenue)}). Align below.
                  </div>
                )}
                {hourlyAutoBilling && (
                  <div className="rounded-xl border border-sky-500/35 bg-sky-500/10 p-3 text-xs text-sky-900 dark:text-sky-100 space-y-1">
                    <p className="font-semibold">Hourly auto-billing active</p>
                    <p>
                      Logged: {formatOfficeTimer(computeOfficeTimerElapsedSeconds(job))} · Billed: {hourlyAutoBilling.billedHours}h
                      (minimum 1h, then 30-minute increments).
                    </p>
                    <p>
                      Client total: {formatCurrency(hourlyAutoBilling.clientTotal)} · Partner total: {formatCurrency(hourlyAutoBilling.partnerTotal)}
                    </p>
                    <p className="text-sky-800/80 dark:text-sky-200/80">
                      Rates: client {formatCurrency(Number(job.hourly_client_rate) || 0)}/h · partner {formatCurrency(Number(job.hourly_partner_rate) || 0)}/h.
                      Rates and Hourly or Fixed are edited in Finance summary.
                    </p>
                  </div>
                )}
                <div className="rounded-lg border border-emerald-200/80 bg-emerald-50/50 p-3 space-y-3 shadow-sm dark:border-emerald-500/25 dark:bg-emerald-950/20">
                  <FinSetupSectionTitle hint="Amounts billed to the client — not paid directly to the partner. Use Charge or discount in Finance summary for line-item extras.">
                    Cash in — client
                  </FinSetupSectionTitle>
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                    <div>
                      <FinSetupFieldLabel
                        label="Job price"
                        hint="Edited in Finance summary, the one place for price and Hourly or Fixed."
                      />
                      <button
                        type="button"
                        className="flex h-9 w-full items-center justify-between rounded-lg border border-border-light bg-surface-hover/40 px-3 text-sm tabular-nums text-text-primary hover:border-primary/40 dark:border-[#2f3642]"
                        onClick={() => openFinanceHub("client")}
                      >
                        {formatCurrency(Number(finForm.client_price) || 0)}
                        <Pencil className="h-3.5 w-3.5 text-text-tertiary" />
                      </button>
                    </div>
                    <div>
                      <FinSetupFieldLabel
                        label="Add-ons & extras"
                        hint="Extra charges for the client (e.g. parking, CCZ). Matches Total Extras on Finance summary."
                      />
                      <Input
                        type="number"
                        min={0}
                        step="0.01"
                        value={finForm.extras_amount}
                        onChange={(e) => {
                          const price = parseFloat(finForm.client_price) || 0;
                          const extras = parseFloat(e.target.value) || 0;
                          const dep = parseFloat(finForm.customer_deposit) || 0;
                          const autoFinal = String(Math.round(Math.max(0, price + extras - dep) * 100) / 100);
                          setFinForm((f) => ({ ...f, extras_amount: e.target.value, customer_final_payment: autoFinal }));
                        }}
                      />
                    </div>
                  </div>
                  <div className="space-y-3 border-t border-emerald-200/60 pt-3 dark:border-emerald-500/20">
                    <FinSetupSectionTitle hint="Deposit and final payment should add up to the total charged to the customer.">
                      Payment schedule
                    </FinSetupSectionTitle>
                    <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                      <div>
                        <FinSetupFieldLabel label="Deposit" hint="Amount the customer pays upfront." />
                        <Input
                          type="number"
                          min={0}
                          step="0.01"
                          value={finForm.customer_deposit}
                          onChange={(e) => {
                            const price = parseFloat(finForm.client_price) || 0;
                            const extras = parseFloat(finForm.extras_amount) || 0;
                            const dep = parseFloat(e.target.value) || 0;
                            const autoFinal = String(Math.round(Math.max(0, price + extras - dep) * 100) / 100);
                            setFinForm((f) => ({ ...f, customer_deposit: e.target.value, customer_final_payment: autoFinal }));
                          }}
                        />
                      </div>
                      <div>
                        <FinSetupFieldLabel
                          label="Final payment"
                          hint="Usually auto from job price + add-ons minus deposit. Change only for a custom split."
                        />
                        <Input
                          type="number"
                          min={0}
                          step="0.01"
                          value={finForm.customer_final_payment}
                          onChange={(e) => setFinForm((f) => ({ ...f, customer_final_payment: e.target.value }))}
                        />
                      </div>
                    </div>
                  </div>
                </div>

                <div className="rounded-lg border border-rose-200/80 bg-rose-50/45 p-3 space-y-3 shadow-sm dark:border-rose-500/25 dark:bg-rose-950/20">
                  <FinSetupSectionTitle hint="What this job costs you — partner labour and materials. Feeds Cash out — partner and self-bill.">
                    Cash out — partner
                  </FinSetupSectionTitle>
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                    <div>
                      <FinSetupFieldLabel
                        label="Partner payout"
                        hint="Edited in Finance summary, the one place for price and Hourly or Fixed."
                      />
                      <button
                        type="button"
                        className="flex h-9 w-full items-center justify-between rounded-lg border border-border-light bg-surface-hover/40 px-3 text-sm tabular-nums text-text-primary hover:border-primary/40 dark:border-[#2f3642]"
                        onClick={() => openFinanceHub("partner")}
                      >
                        {formatCurrency(Number(finForm.partner_cost) || 0)}
                        <Pencil className="h-3.5 w-3.5 text-text-tertiary" />
                      </button>
                      {suggestedPartnerCost40ForFinForm != null && (
                        <p className="mt-1.5 text-[10px] leading-snug text-text-tertiary">
                          ~{SUGGESTED_PARTNER_MARGIN_HINT_PCT}% margin hint:{" "}
                          <span className="font-semibold tabular-nums text-text-secondary">
                            {formatCurrency(suggestedPartnerCost40ForFinForm)}
                          </span>{" "}
                          <button
                            type="button"
                            className="font-medium text-primary hover:underline"
                            onClick={() =>
                              setFinForm((f) => ({ ...f, partner_cost: String(suggestedPartnerCost40ForFinForm) }))
                            }
                          >
                            Apply
                          </button>
                        </p>
                      )}
                    </div>
                    <div>
                      <FinSetupFieldLabel
                        label="Materials cost"
                        hint="Materials you pay for on this job. Included on the partner self-bill."
                      />
                      <Input
                        type="number"
                        min={0}
                        step="0.01"
                        value={finForm.materials_cost}
                        onChange={(e) => setFinForm((f) => ({ ...f, materials_cost: e.target.value }))}
                      />
                    </div>
                  </div>
                </div>

                                <Button type="button" size="sm" variant="primary" loading={savingFin} onClick={handleSaveFinancials}>Save</Button>
              </div>
            </details>
            )}
            </div>
            ) : null}
              </div>
            </div>

            {/* Mesmo cabeçalho do Billing documents: linha em cima, ícone e título. */}
            <div className="flex flex-col gap-3 border-t border-border-light pt-4 dark:border-[#2f3642]">
              <button
                type="button"
                onClick={() => setHistoryOpen((v) => !v)}
                aria-expanded={historyOpen}
                className="m-0 flex w-full items-center gap-1.5 text-left text-[12px] font-semibold text-text-primary"
              >
                <History className="h-3.5 w-3.5 text-primary" aria-hidden />
                History
                <FixfyHintIcon text="Everything done on this job: status, dates, money, messages and instalments. Latest first." />
                <ChevronDown
                  className={cn("ml-auto h-3.5 w-3.5 text-text-tertiary transition-transform", !historyOpen && "-rotate-90")}
                  aria-hidden
                />
              </button>
              {historyOpen ? (
                <>
                  <div className="rounded-xl border border-border bg-card px-3 py-2.5">
                    <div className="flex items-start gap-3">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--nav-bg,#020040)] text-[12px] font-semibold text-white">
                        {(profile?.full_name?.trim() || "U").charAt(0).toUpperCase()}
                      </span>
                      <textarea
                        value={internalNoteDraft}
                        onChange={(e) => setInternalNoteDraft(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                            e.preventDefault();
                            void publishInternalNote();
                          }
                        }}
                        rows={2}
                        placeholder="Write a note for the team"
                        className="min-h-[44px] w-full resize-y border-0 bg-transparent p-0 pt-1.5 text-[13px] text-text-primary outline-none placeholder:text-text-tertiary"
                      />
                    </div>
                    <div className="mt-2 flex items-center justify-between gap-2 border-t border-border-light pt-2">
                      <span className="text-[11px] text-text-tertiary">Only the team sees notes.</span>
                      <Button
                        type="button"
                        size="sm"
                        className="h-7 px-3 text-xs"
                        loading={savingInternalNote}
                        disabled={!internalNoteDraft.trim()}
                        onClick={() => void publishInternalNote()}
                      >
                        Post
                      </Button>
                    </div>
                  </div>
                  <AuditTimeline
                    entityType="job"
                    entityId={job.id}
                    deferUntilVisible
                    previewCount={3}
                    reloadKey={historyReload}
                    extraLogs={legacyNoteLogs}
                  />
                </>
              ) : null}
            </div>

          </div>

          {/* ═══ RIGHT — partner + financial (fixed width on lg) ═══ */}
          <div className="min-h-0 min-w-0 w-full space-y-3 p-3 sm:p-4 lg:w-[352px] lg:shrink-0">

            {/* PRIMARY PARTNER */}
            <div className="rounded-lg border border-border-light bg-card p-2 space-y-2">
              <p className="text-[11px] font-semibold text-text-tertiary uppercase tracking-wide">Primary partner</p>
              <div className="flex min-w-0 flex-col gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  {job.partner_id?.trim() ? (
                    <Avatar
                      src={partners.find((p) => p.id === job.partner_id)?.avatar_url}
                      name={job.partner_name || "Partner"}
                      size="sm"
                      className="h-8 w-8 shrink-0 border border-border-light ring-0"
                    />
                  ) : (
                    <div
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-border-light bg-surface-hover"
                      aria-hidden
                    >
                      <UserX className="h-4 w-4 text-text-tertiary" />
                    </div>
                  )}
                  {job.partner_name ? (
                    <div className="group/partner-name relative min-w-0 flex-1">
                      <p className="truncate text-xs font-bold text-text-primary cursor-default">{job.partner_name}</p>
                      {job.partner_id ? (
                        <span
                          role="tooltip"
                          className="pointer-events-none invisible absolute left-0 top-full z-10 mt-0.5 whitespace-nowrap rounded bg-[#1a1a1a] px-2 py-0.5 text-[10px] font-normal leading-snug text-white opacity-0 shadow-md transition-opacity group-hover/partner-name:visible group-hover/partner-name:opacity-100"
                        >
                          ID: {job.partner_id}
                        </span>
                      ) : null}
                    </div>
                  ) : jobPartnerListKind(job) === "auto_assign" ? (
                    <Badge variant="info" dot className="max-w-full truncate text-[10px] font-medium normal-case">
                      Auto assign
                    </Badge>
                  ) : (
                    <p className="min-w-0 truncate text-xs font-medium text-text-tertiary">Unassigned</p>
                  )}
                  {job.partner_id?.trim() ? (
                    <button
                      type="button"
                      aria-label="Unassign partner"
                      title="Remove partner — job returns to Unassigned"
                      disabled={signingOffPartner || savingPartner}
                      onClick={() => void handleQuickUnassignPartner()}
                      className={cn(
                        "ml-auto flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-border-light bg-surface-hover text-text-tertiary transition-colors",
                        "hover:border-primary/30 hover:bg-primary-light/80 hover:text-primary",
                        "dark:hover:bg-primary/10",
                        "disabled:pointer-events-none disabled:opacity-45",
                      )}
                    >
                      <UserX className="h-3.5 w-3.5" strokeWidth={2} aria-hidden />
                    </button>
                  ) : null}
                </div>
                <div className="flex w-full min-w-0 flex-col gap-1.5">
                  {!jobHasPartnerSet(job) && job.status === "auto_assigning" ? (
                    <Button
                      size="sm"
                      variant="outline"
                      loading={cancellingAutoAssign}
                      disabled={
                        signingOffPartner ||
                        savingPartner ||
                        dispatchingAutoAssign ||
                        cancellingAutoAssign
                      }
                      className="h-auto min-w-0 w-full rounded-md border-amber-500/35 bg-amber-500/5 px-3 py-1.5 text-xs font-medium text-amber-800 hover:bg-amber-500/10 dark:text-amber-200"
                      onClick={() => void handleCancelAutoAssign()}
                    >
                      Cancel auto assign
                    </Button>
                  ) : !jobHasPartnerSet(job) ? (
                    <Button
                      size="sm"
                      variant="outline"
                      loading={dispatchingAutoAssign}
                      disabled={
                        signingOffPartner ||
                        savingPartner ||
                        dispatchingAutoAssign ||
                        cancellingAutoAssign
                      }
                      className="h-auto min-w-0 w-full rounded-md border-border-light px-3 py-1.5 text-xs font-medium text-text-secondary hover:bg-surface-hover"
                      onClick={() => void handleQuickAutoAssign()}
                    >
                      Auto assign
                    </Button>
                  ) : null}
                  {!job.partner_id ? (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={signingOffPartner || dispatchingAutoAssign || cancellingAutoAssign}
                      className="h-auto min-w-0 w-full rounded-md border-primary/35 bg-primary-light/70 px-3 py-1.5 text-xs font-medium text-primary hover:bg-primary-light dark:border-primary/45 dark:bg-primary/10 dark:hover:bg-primary/15"
                      onClick={() => setPartnerModalOpen(true)}
                    >
                      Assign
                    </Button>
                  ) : null}
                </div>
              </div>
            </div>

            <div className="rounded-lg border border-border-light bg-card p-2 space-y-2">
              <p className="text-[11px] font-semibold text-text-tertiary uppercase tracking-wide">Job owner</p>
              {canManageJobs ? (
                <JobOwnerSelect
                  value={job.owner_id}
                  fallbackName={job.owner_name}
                  users={assignableUsers}
                  disabled={savingOwner}
                  emptyLabel="Unassigned"
                  onChange={async (ownerId) => {
                    const owner = ownerId ? assignableUsers.find((u) => u.id === ownerId) : undefined;
                    if (!ownerId && job.id) ownerKeepUnassignedRef.current.add(job.id);
                    else if (job.id) ownerKeepUnassignedRef.current.delete(job.id);
                    setSavingOwner(true);
                    try {
                      await handleJobUpdate(job.id, {
                        owner_id: ownerId ?? null,
                        owner_name: owner?.full_name ?? null,
                      });
                      if (!ownerId) toast.success("Job owner cleared");
                    } finally {
                      setSavingOwner(false);
                    }
                  }}
                />
              ) : job.owner_name ? (
                <div className="flex items-center gap-2">
                  <Avatar name={job.owner_name} size="sm" className="h-7 w-7 text-[9px]" />
                  <p className="text-xs font-medium text-text-primary">{job.owner_name}</p>
                  <Badge variant="outline" size="sm" className="h-5 text-[10px]">
                    Owner
                  </Badge>
                </div>
              ) : (
                <div className="flex items-center gap-2 text-text-tertiary">
                  <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-border-light bg-surface-hover">
                    <UserX className="h-3.5 w-3.5" aria-hidden />
                  </div>
                  <p className="text-sm italic">Unassigned</p>
                </div>
              )}
            </div>

            {/* FINANCIAL COMPLETION */}
            <div className="rounded-lg border border-border-light bg-card p-3 shadow-sm space-y-2.5 dark:border-[#2b313d] dark:bg-[#141922]">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] font-semibold text-text-tertiary uppercase tracking-wide flex items-center gap-1">
                  <CreditCard className="h-3 w-3" /> Finance summary
                </p>
                <button
                  type="button"
                  className="text-text-tertiary transition-colors hover:text-text-primary"
                  title="Edit job finances"
                  aria-label="Edit job finances"
                  onClick={() => openFinanceHub("client")}
                >
                  <Pencil className="h-3.5 w-3.5" />
                </button>
              </div>

              {/* CLIENT cash in */}
              <div className="rounded-lg border border-border bg-card p-2.5">
                <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 pb-1 text-xs">
                  <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                    <span className="text-[12px] font-semibold text-text-primary">Income</span>
                    <Badge variant={amountDue > 0.02 ? "warning" : "success"} size="sm" className="h-5 text-[10px]">
                      {amountDue > 0.02 ? "Pending" : "Settled"}
                    </Badge>
                  </div>
                  <span
                    className="text-sm font-bold tabular-nums text-text-primary shrink-0"
                    title="Extra charge / CCZ / parking change this total and the invoice. Record Payment only reduces amount due."
                  >
                    {formatCurrency(billableRevenue)}
                  </span>
                </div>
                <div className="divide-y divide-border/60">
                  <FinLedgerRow label="Base price" amount={formatCurrency(Math.max(0, Number(job.client_price ?? 0)))} />
                  {extraVisitsCount > 0 && extraVisitsClient > 0.005 ? (
                    <FinLedgerRow label={`Extra visits · ${extraVisitsCount}`} amount={`+${formatCurrency(extraVisitsClient)}`} />
                  ) : null}
                  {clientExtraPlainDisplay > 0.02 ? <FinLedgerRow label="Extra labour" amount={`+${formatCurrency(clientExtraPlainDisplay)}`} /> : null}
                  {clientExtraCczDisplay > 0.02 ? <FinLedgerRow label="Congestion charge" amount={`+${formatCurrency(clientExtraCczDisplay)}`} /> : null}
                  {clientExtraParkingDisplay > 0.02 ? <FinLedgerRow label="Parking" amount={`+${formatCurrency(clientExtraParkingDisplay)}`} /> : null}
                  {clientExtraMaterialsDisplay > 0.02 ? <FinLedgerRow label="Materials" amount={`+${formatCurrency(clientExtraMaterialsDisplay)}`} /> : null}
                  <FinLedgerRow label="Client pays" amount={formatCurrency(billableRevenue)} strong />
                  {(job.customer_deposit ?? 0) > 0 && !customerPayments.some((cp) => cp.type === "customer_deposit") ? (
                    <FinLedgerRow
                      label="Deposit asked"
                      meta={job.customer_deposit_paid ? "Marked paid" : "Not paid yet"}
                      amount={formatCurrency(job.customer_deposit ?? 0)}
                      tone="muted"
                    />
                  ) : null}
                  {customerPayments.map((p) => {
                    const ledgerTag = parseJobPaymentLedgerLabel(p.note);
                    const noteRest = jobPaymentNoteWithoutLedgerPrefix(p.note).replace(/ · req [A-Za-z0-9-]+$/, "");
                    const isRefund = Number(p.amount) < 0;
                    const scheduleTag = isRefund ? "Refund" : p.type === "customer_deposit" ? "Deposit" : "Balance";
                    return (
                      <FinLedgerRow
                        key={p.id}
                        label={
                          <PaymentDetailHover payment={p}>
                            {isRefund ? `Refunded${p.payment_method === "stripe" ? " to card · Stripe" : ""}` : finPaymentMethodLabel(p.payment_method, "client")}
                          </PaymentDetailHover>
                        }
                        meta={[formatBritishDate(p.payment_date), ledgerTag ?? scheduleTag, p.bank_reference ? `Ref ${p.bank_reference}` : "", noteRest]
                          .filter(Boolean)
                          .join(" · ")}
                        amount={isRefund ? `+${formatCurrencyPrecise(Math.abs(Number(p.amount)))}` : formatCurrencyPrecise(-Number(p.amount))}
                        tone={isRefund ? "out" : "in"}
                        onRemove={isAdmin ? () => setDeletePaymentTarget({ id: p.id, amount: Number(p.amount), type: p.type }) : undefined}
                      />
                    );
                  })}
                </div>
                <FinBalanceBanner
                  total={billableRevenue}
                  paid={customerPaidTotal}
                  due={Math.max(0, amountDue)}
                  paidVerb="Received"
                  dueText="still to pay"
                />
                {(() => {
                  // Avulso também mostra: o plano do cliente numa fatura só (mig 326).
                  const primaryInv =
                    (job.invoice_id ? jobInvoices.find((i) => i.id === job.invoice_id) : undefined) ??
                    jobInvoices[0];
                  if (!primaryInv || primaryInv.status === "cancelled") return null;
                  return (
                    <div className="mt-2">
                      <JobPaymentPlanPanel
                        kind="client"
                        jobId={job.id}
                        jobRef={job.reference}
                        entityId={primaryInv.id}
                        totalAmount={Number(primaryInv.amount ?? billableRevenue)}
                        amountPaid={customerPaidTotal}
                        canEdit={primaryInv.status !== "paid"}
                        onUpdated={async () => {
                          // Avulso: plano do cliente liga/desliga o parcelado do parceiro, que espelha as parcelas.
                          if (!isRecurringSeriesJob && (job.job_kind ?? "one_off") === "one_off") {
                            const temPlano = (await listInstallmentsForInvoice(primaryInv.id)).some((i) => i.status !== "cancelled");
                            const ligado = job.partner_paid_in_instalments === true;
                            try {
                              if (temPlano !== ligado) await setJobPartnerInstalments(job.id, temPlano);
                              else if (ligado && job.self_bill_id) await refreshSelfBillPayoutState(job.self_bill_id);
                            } catch (e) {
                              toast.error(getErrorMessage(e, "Partner instalments could not be updated"));
                            }
                          }
                          await refreshJobFinance();
                        }}
                      />
                    </div>
                  );
                })()}
              </div>

              {/* Cash out (partner payout) */}
              <div className="rounded-lg border border-border bg-card p-2.5">
                <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 pb-1 text-xs">
                  <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                    <span className="text-[12px] font-semibold text-text-primary">Expenses</span>
                    <Badge
                      variant={
                        partnerUsesClawbackUi
                          ? partnerClawbackOwed > 0.02
                            ? "warning"
                            : "success"
                          : partnerPayRemaining > 0.02
                            ? "warning"
                            : "success"
                      }
                      size="sm"
                      className="h-5 text-[10px]"
                    >
                      {partnerUsesClawbackUi
                        ? partnerClawbackOwed > 0.02
                          ? "Pending"
                          : "Settled"
                        : partnerPayRemaining > 0.02
                          ? "Pending"
                          : "Settled"}
                    </Badge>
                  </div>
                  <span
                    className="text-sm font-bold tabular-nums text-text-primary shrink-0"
                    title="Labour + materials and cancellation clawback (−) when applicable."
                  >
                    {formatCurrencyPrecise(partnerCashOutSummaryAmount)}
                  </span>
                </div>
                {partnerUsesClawbackUi ? (
                  <p className="mb-1.5 text-[10px] text-text-tertiary leading-snug">
                    Negative total = partner owes you (cancellation fee). Stored as a positive GBP snapshot for Finance /
                    self-bill follow-up.
                  </p>
                ) : null}
                <div className="divide-y divide-border/60">
                  <FinLedgerRow label="Base pay" amount={formatCurrency(partnerInitialBalance)} />
                  {extraVisitsCount > 0 && extraVisitsPartner > 0.005 ? (
                    <FinLedgerRow label={`Extra visits · ${extraVisitsCount}`} amount={`+${formatCurrency(extraVisitsPartner)}`} />
                  ) : null}
                  {partnerExtraPlainDisplay > 0.02 ? <FinLedgerRow label="Extra labour" amount={`+${formatCurrency(partnerExtraPlainDisplay)}`} /> : null}
                  {partnerExtraCczDisplay > 0.02 ? <FinLedgerRow label="Congestion charge" amount={`+${formatCurrency(partnerExtraCczDisplay)}`} /> : null}
                  {partnerExtraParkingDisplay > 0.02 ? <FinLedgerRow label="Parking" amount={`+${formatCurrency(partnerExtraParkingDisplay)}`} /> : null}
                  {partnerMaterialsLine > 0.02 ? <FinLedgerRow label="Materials" amount={`+${formatCurrency(partnerMaterialsLine)}`} /> : null}
                  {hasPartnerDeductions
                    ? partnerNonMaterialsDeductionEntries.map((entry) => (
                        <FinLedgerRow
                          key={entry.id}
                          label={`Deduction · ${entry.extraType}`}
                          amount={formatSignedCurrency(extraHistorySignedAmount(entry))}
                          tone="in"
                        />
                      ))
                    : null}
                  <FinLedgerRow label="Partner gets" amount={formatCurrencyPrecise(partnerCashOutSummaryAmount)} strong />
                  {partnerPayoutLedgerRows.map((p) => {
                    const ledgerTag = parseJobPaymentLedgerLabel(p.note);
                    const noteRest = jobPaymentNoteWithoutLedgerPrefix(p.note);
                    return (
                      <FinLedgerRow
                        key={p.id}
                        label={<PaymentDetailHover payment={p}>{finPaymentMethodLabel(p.payment_method, "partner")}</PaymentDetailHover>}
                        meta={[formatBritishDate(p.payment_date), ledgerTag, p.bank_reference ? `Ref ${p.bank_reference}` : "", noteRest]
                          .filter(Boolean)
                          .join(" · ")}
                        amount={formatCurrencyPrecise(-Number(p.amount))}
                        tone="out"
                        onRemove={isAdmin ? () => setDeletePaymentTarget({ id: p.id, amount: Number(p.amount), type: p.type }) : undefined}
                      />
                    );
                  })}
                </div>
                  <div className="mt-1">
                      {partnerLegacyCostAsPayoutRows.length > 0 ? (
                        <div className="space-y-1">
                          <p className="text-[10px] font-semibold text-text-tertiary uppercase tracking-wide pt-1">
                            Cost adjustment (legacy)
                          </p>
                          {partnerLegacyCostAsPayoutRows.map((p) => {
                            const noteRest = jobPaymentNoteWithoutLedgerPrefix(p.note);
                            return (
                              <div
                                key={p.id}
                                className="flex items-start justify-between gap-2 rounded-lg bg-surface-hover/40 px-2.5 py-2 border border-orange-500/20"
                              >
                                <div className="min-w-0">
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    <Badge variant="warning" size="sm">
                                      Extra cost
                                    </Badge>
                                    <span className="text-[10px] text-text-tertiary">
                                      ·{" "}
                                      {formatBritishDate(p.payment_date)}
                                    </span>
                                  </div>
                                  {noteRest ? <p className="text-[10px] text-text-tertiary truncate">{noteRest}</p> : null}
                                </div>
                                <div className="flex flex-nowrap items-center gap-1.5 shrink-0">
                                  <span
                                    className="text-sm font-semibold tabular-nums text-orange-700 dark:text-orange-400"
                                    title="Positive partner cost (legacy row)"
                                  >
                                    +{formatCurrencyPrecise(Number(p.amount))}
                                  </span>
                                  {isAdmin && (
                                    <button
                                      onClick={() =>
                                        setDeletePaymentTarget({ id: p.id, amount: Number(p.amount), type: p.type })
                                      }
                                      className="text-text-tertiary hover:text-red-500 transition-colors"
                                    >
                                      <X className="h-3 w-3" />
                                    </button>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      ) : null}
                  </div>
                {partnerCashOutTotal > 0.02 && !partnerUsesClawbackUi ? (
                  <FinBalanceBanner
                    total={partnerCashOutSummaryAmount}
                    paid={partnerPaidTotal}
                    due={Math.max(0, partnerPayRemaining)}
                    paidVerb="Paid"
                    dueText="still to pay the partner"
                  />
                ) : null}
                {partnerUsesClawbackUi ? (
                  <div className="mt-1.5 flex items-center justify-between gap-2 rounded-lg bg-[var(--warning-light)] px-2.5 py-2 text-[12px] text-[var(--warn-ink)]">
                    <span className="font-medium">{partnerClawbackOwed > 0.02 ? "Partner owes us (clawback)" : "No clawback recorded"}</span>
                    <span className="font-semibold tabular-nums">{formatCurrencyPrecise(partnerClawbackOwed > 0.02 ? -partnerClawbackOwed : 0)}</span>
                  </div>
                ) : null}
                {/* Parceiro: série, ou avulso parcelado (self-bill próprio). No balde da quinzena, plano dividiria o balde inteiro. */}
                {(showsJobPaymentPlan || job.partner_paid_in_instalments === true) &&
                job.self_bill_id?.trim() &&
                job.partner_id?.trim() &&
                job.status !== "cancelled" ? (
                  <div className="mt-2">
                    <JobPaymentPlanPanel
                      kind="partner"
                      entityId={job.self_bill_id}
                      totalAmount={Math.max(0, Number(jobSelfBill?.net_payout ?? partnerCashOutTotal))}
                      amountPaid={partnerPaidTotal}
                      canEdit={
                        job.partner_paid_in_instalments !== true &&
                        (!jobSelfBill || !["paid", "payout_sent"].includes(jobSelfBill.status))
                      }
                      onUpdated={refreshJobFinance}
                    />
                  </div>
                ) : null}
              </div>

              {/* Net margin */}
              <div className="space-y-1.5 border-t border-border-light pt-2 dark:border-[#2f3642]">
                <div className="flex items-end justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-1">
                      <p className="text-[10px] font-semibold uppercase tracking-wide text-text-secondary">Net margin</p>
                      {marginAppearance.low ? (
                        <span className="group relative inline-flex">
                          <span
                            tabIndex={0}
                            aria-label="Margin below target — click for details"
                            className="inline-flex h-[14px] w-[14px] items-center justify-center rounded-full bg-red-100 text-red-600 text-[10px] font-bold leading-none dark:bg-red-950/50 dark:text-red-400"
                          >
                            !
                          </span>
                          <span
                            role="tooltip"
                            className="pointer-events-none invisible absolute bottom-full left-1/2 z-[60] mb-1 w-52 -translate-x-1/2 whitespace-pre-wrap rounded bg-[#1a1a1a] px-2 py-1.5 text-[10px] leading-snug text-white opacity-0 shadow-lg transition-opacity group-hover:visible group-hover:opacity-100 group-focus-within:visible group-focus-within:opacity-100"
                          >
                            Net margin is below {JOB_DETAIL_HEALTHY_MARGIN_PCT}% — review the partner cost or raise the client price before approving.
                          </span>
                        </span>
                      ) : null}
                    </div>
                    <p className="text-xl font-bold tabular-nums tracking-tight text-text-primary">{formatCurrency(profit)}</p>
                  </div>
                  <p className={cn("text-xl font-bold tabular-nums tracking-tight", marginAppearance.pctClass)}>{marginPct}%</p>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-tertiary dark:bg-[#2a3038]">
                  <div
                    className={cn("h-full rounded-full transition-all", marginAppearance.barClass)}
                    style={{ width: `${Math.max(0, Math.min(100, marginPct))}%` }}
                  />
                </div>
                {(quoteLineBreakdown || (job.customer_final_payment ?? 0) > 0.02 || customerScheduleMismatch) ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="mt-1 h-9 w-full rounded-lg text-xs font-medium"
                    onClick={() => setJobBillingDetailsOpen(true)}
                  >
                    View full billing details
                  </Button>
                ) : null}
              </div>

              {/* Fully paid */}
              {/* Uma fonte só: o que foi lançado. A marca do job sozinha não diz que entrou dinheiro. */}
              {amountDue <= 0.02 && customerPaidTotal > 0.02 ? (
                <div className="flex items-center gap-1.5 rounded-lg bg-[var(--success-light)] px-2.5 py-2 text-[12px] font-medium text-[var(--ok-ink)]">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                  Job fully paid
                </div>
              ) : job.customer_final_paid ? (
                <div className="flex items-center gap-1.5 rounded-lg bg-[var(--warning-light)] px-2.5 py-2 text-[12px] font-medium text-[var(--warn-ink)]">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                  Marked as paid, but no payment is recorded
                  <FixfyHintIcon text="The job is flagged as paid, yet no payment line exists. Record the payment received (Actions › Client payment) so the numbers match, or the flag is wrong." />
                </div>
              ) : null}
              {markedPaidBy ? (
                <div className="rounded-md border border-sky-200 bg-sky-50 px-2 py-1.5 dark:border-sky-500/35 dark:bg-sky-950/20">
                  <p className="text-[11px] font-medium text-sky-800 dark:text-sky-200">Marked as paid by {markedPaidBy}</p>
                </div>
              ) : null}
            </div>

            {/* Billing documents — client invoice vs partner self-bill */}
            <div className="space-y-2 border-t border-border-light pt-3 dark:border-[#2f3642]">
              <p className="m-0 flex items-center gap-1.5 text-[12px] font-semibold text-text-primary">
                <FileText className="h-3.5 w-3.5 text-primary" aria-hidden />
                Billing documents
                <FixfyHintIcon text="Invoice the client. Self-bill the partner." />
              </p>

            <div className="rounded-xl border border-border bg-card p-2.5 space-y-2 shadow-sm">
              <div className="flex items-center gap-2">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-[var(--success-light)] text-[var(--ok)]">
                  <Building2 className="h-3.5 w-3.5" aria-hidden />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <p className="m-0 text-[12px] font-semibold text-text-primary">Client invoice</p>
                    {invoiceLifecycleBadge ? (
                      <span className={cn("inline-flex rounded-full border px-2 py-0.5 text-[10px] font-semibold", invoiceLifecycleBadge.className)}>
                        {invoiceLifecycleBadge.label}
                      </span>
                    ) : (
                      <span className="inline-flex rounded-full border border-amber-500/40 bg-amber-500/10 px-2 py-0.5 text-[10px] font-semibold text-amber-800 dark:text-amber-300">
                        Not created
                      </span>
                    )}
                    <FixfyHintIcon
                      text={[
                        "Money in. We invoice the client.",
                        financeBillingContact
                          ? `Billing goes to: ${financeBillingContact.mode === "account" ? "this account" : "the end customer"}.`
                          : "",
                        showEndCustomerBillingHint
                          ? `End customer billing uses the client email, not Finance > Billing email. Edit ${job.client_name?.trim() || "this client"} under Accounts > Clients.`
                          : "",
                      ]
                        .filter(Boolean)
                        .join("\n\n")}
                    />
                  </div>
                </div>
              </div>
              <div className="space-y-2">
                {loadingInvoices ? (
                  <p className="text-xs text-text-tertiary">Loading…</p>
                ) : jobInvoices.length === 0 ? (
                  <p className="text-xs text-text-tertiary">
                    No invoices linked yet. They appear when finance raises an invoice for this job reference (or when a job is created with auto-invoice).
                  </p>
                ) : (
                  // O sinal primeiro: é o que se cobra agora.
                  [...jobInvoices].sort((a, b) => Number(b.invoice_kind === "deposit") - Number(a.invoice_kind === "deposit")).map((inv) => {
                      // Sinal e saldo de cotação aceita: cada um diz o que é (JOB-9773, 20/10/2026).
                      const faturaDoSinal = jobInvoices.find((i) => i.invoice_kind === "deposit" && i.status !== "cancelled");
                      const totalDasFaturas = jobInvoices.filter((i) => i.status !== "cancelled").reduce((n, i) => n + Number(i.amount || 0), 0);
                      const rotulo = rotuloDaFaturaDoJob(inv, {
                        temSinal: !!faturaDoSinal,
                        percentualDoSinal: faturaDoSinal && totalDasFaturas > 0 ? (Number(faturaDoSinal.amount) / totalDasFaturas) * 100 : null,
                        statusDoJob: job.status,
                      });
                      const stripePaid = inv.stripe_payment_status === "paid";
                      const invOpen = expandedInvoiceIds.has(inv.id);
                      const canEditInvoiceDueDate = inv.status !== "paid" && inv.status !== "cancelled";
                      const dueDraft =
                        invoiceDueDateDrafts[inv.id] ??
                        (inv.due_date ? String(inv.due_date).slice(0, 10) : "");
                      const duePrev = inv.due_date ? String(inv.due_date).slice(0, 10) : "";
                      // Sem a seta: a linha inteira abre e fecha. A seta comia
                      // um terço da largura do card no estreito, e a linha já
                      // era o alvo natural do clique.
                      const toggleInv = () =>
                        setExpandedInvoiceIds((prev) => {
                          const next = new Set(prev);
                          if (next.has(inv.id)) next.delete(inv.id);
                          else next.add(inv.id);
                          return next;
                        });
                      return (
                        <div key={inv.id} className="rounded-lg border border-emerald-200/70 bg-white/80 p-2.5 shadow-sm dark:border-emerald-500/20 dark:bg-[#101621]/80">
                          <div className="flex items-start gap-2">
                            <div className="min-w-0 flex-1 space-y-2">
                              {!invOpen ? (
                                <div
                                  role="button"
                                  tabIndex={0}
                                  aria-expanded={false}
                                  aria-label="Show invoice details"
                                  onClick={toggleInv}
                                  onKeyDown={(e) => {
                                    if (e.key === "Enter" || e.key === " ") toggleInv();
                                  }}
                                  className="flex cursor-pointer flex-wrap items-center justify-between gap-x-2 gap-y-1.5 pt-0.5"
                                >
                                  <div className="min-w-0">
                                    <p className="text-xs font-semibold text-text-primary truncate">
                                      {rotulo.nome ? <span className="mr-1 text-text-secondary">{rotulo.nome} ·</span> : null}
                                      {inv.reference}
                                    </p>
                                    {rotulo.vencimento ? (
                                      <p className="text-[10px] text-text-tertiary mt-0.5">{rotulo.vencimento}</p>
                                    ) : inv.due_date ? (
                                      <p className="text-[10px] text-text-tertiary mt-0.5">Due {formatDate(inv.due_date)}</p>
                                    ) : null}
                                  </div>
                                  <div className="ml-auto flex min-w-0 items-center gap-1.5">
                                    <p className="truncate text-lg font-bold tabular-nums text-primary tracking-tight">
                                      {formatCurrency(inv.amount)}
                                    </p>
                                    {/* O clique do PDF não pode expandir a linha;
                                        o onClick do Button não recebe o evento,
                                        então quem segura a propagação é o span. */}
                                    <span className="shrink-0" onClick={(e) => e.stopPropagation()}>
                                      <Button
                                        type="button"
                                        size="sm"
                                        variant="outline"
                                        icon={<FileText className="h-3 w-3" />}
                                        title="Download receipt PDF"
                                        onClick={() =>
                                          window.open(`/api/invoices/${inv.id}/pdf`, "_blank", "noopener,noreferrer")
                                        }
                                      >
                                        PDF
                                      </Button>
                                    </span>
                                  </div>
                                </div>
                              ) : (
                                <>
                                  <div
                                    role="button"
                                    tabIndex={0}
                                    aria-expanded
                                    aria-label="Hide invoice details"
                                    onClick={toggleInv}
                                    onKeyDown={(e) => {
                                      if (e.key === "Enter" || e.key === " ") toggleInv();
                                    }}
                                    className="flex cursor-pointer items-center justify-between gap-2"
                                  >
                                    <p className="text-xs font-semibold text-text-primary truncate">{inv.reference}</p>
                                    <Badge
                                      variant={
                                        inv.status === "paid"
                                          ? "success"
                                          : inv.status === "partially_paid"
                                            ? "info"
                                            : "warning"
                                      }
                                      size="sm"
                                    >
                                      {inv.status === "partially_paid" ? "Partial" : inv.status}
                                    </Badge>
                                  </div>
                                  <p className="text-sm font-bold tabular-nums">{formatCurrency(inv.amount)}</p>
                                  <div className="space-y-1.5 pt-0.5">
                                    <p className="text-[10px] font-semibold text-text-tertiary uppercase tracking-wide">
                                      Due date
                                    </p>
                                    {canEditInvoiceDueDate ? (
                                      <div className="flex flex-wrap items-center gap-2">
                                        <Input
                                          type="date"
                                          className="w-full min-w-[9.5rem] max-w-[11rem]"
                                          value={dueDraft}
                                          onChange={(e) =>
                                            setInvoiceDueDateDrafts((d) => ({ ...d, [inv.id]: e.target.value }))
                                          }
                                          aria-label={`Invoice due date (${inv.reference})`}
                                        />
                                        <Button
                                          type="button"
                                          size="sm"
                                          variant="secondary"
                                          loading={savingInvoiceDueDateId === inv.id}
                                          disabled={
                                            savingInvoiceDueDateId === inv.id || dueDraft.trim() === duePrev
                                          }
                                          onClick={() => void saveInvoiceDueDate(inv, dueDraft)}
                                        >
                                          Save
                                        </Button>
                                      </div>
                                    ) : (
                                      <p className="text-sm text-text-secondary">
                                        {inv.due_date ? formatDate(inv.due_date) : "—"}
                                      </p>
                                    )}
                                  </div>
                                  {(inv.status === "partially_paid" || invoiceAmountPaid(inv) > 0.02) && inv.status !== "paid" ? (
                                    <p className="text-[11px] text-text-tertiary">
                                      Paid {formatCurrency(invoiceAmountPaid(inv))} · Due {formatCurrency(invoiceBalanceDue(inv))}
                                    </p>
                                  ) : null}
                                  <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
                                    <Button
                                      type="button"
                                      size="sm"
                                      variant="outline"
                                      icon={<FileText className="h-3 w-3" />}
                                      onClick={() =>
                                        window.open(`/api/invoices/${inv.id}/pdf`, "_blank", "noopener,noreferrer")
                                      }
                                    >
                                      Receipt PDF
                                    </Button>
                                    {inv.status !== "paid" && inv.status !== "cancelled" ? (
                                      <>
                                        <Button
                                          size="sm"
                                          variant="outline"
                                          icon={<Copy className="h-3 w-3" />}
                                          title="Copy Stripe link charging the full open balance"
                                          onClick={() => void copyInvoicePayLink(inv.reference)}
                                        >
                                          Copy pay link
                                        </Button>
                                        <Button
                                          size="sm"
                                          variant="outline"
                                          icon={<Copy className="h-3 w-3" />}
                                          title="Copy Stripe link charging 50% of the open balance"
                                          onClick={() => void copyInvoicePayLink(inv.reference, 50)}
                                        >
                                          Copy deposit link
                                        </Button>
                                      </>
                                    ) : null}
                                    <Badge variant={stripePaid ? "success" : "default"} size="sm">Stripe: {inv.stripe_payment_status ?? "none"}</Badge>
                                    {inv.stripe_payment_link_url && (
                                      <>
                                        <Button size="sm" variant="outline" icon={<CreditCard className="h-3 w-3" />} onClick={() => window.open(invoicePayLinkForClient(inv.reference, inv.stripe_payment_link_url), "_blank", "noopener,noreferrer")}>Pay link</Button>
                                        <Button size="sm" variant="secondary" loading={syncingInvoiceId === inv.id} icon={<RefreshCw className="h-3 w-3" />} onClick={() => void handleStripeInvoiceSync(inv)}>Sync</Button>
                                      </>
                                    )}
                                  </div>
                                </>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })
                )}
              </div>

              <div className="space-y-1">
                {financeBillingLoading ? (
                  <p className="text-[11px] leading-snug text-text-tertiary">Loading billing contact…</p>
                ) : financeBillingLoadError ? (
                  <p className="text-[11px] leading-snug text-amber-800 dark:text-amber-300">{financeBillingLoadError}</p>
                ) : financeBillingContact?.documentEmail?.trim() ? (
                  <p className="text-[11px] leading-snug text-text-secondary">
                    Sends to{" "}
                    <span className="font-medium text-text-primary">{financeBillingContact.documentEmail.trim()}</span>
                    <span className="text-text-tertiary">
                      {" "}
                      ({financeBillingContact.mode === "account" ? "This account" : "End customer"})
                    </span>
                  </p>
                ) : null}
                {showHeaderBillingMismatch ? (
                  <p className="text-[11px] leading-snug text-amber-800 dark:text-amber-300">
                    Client card shows {headerBillingEmail}, but billing could not resolve a send address. Confirm the
                    email is on the client linked to this job, or retry after saving in /clients.
                  </p>
                ) : null}
                {!clientPaidInFull && !invoiceSendGate.ok && !financeBillingLoading ? (
                  <p className="text-[11px] leading-snug text-amber-800 dark:text-amber-300">{invoiceSendGate.reason}</p>
                ) : null}
              </div>
            </div>

            <div className="rounded-xl border border-border bg-card p-2.5 space-y-2 shadow-sm">
              <div className="flex items-center gap-2">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-primary text-white">
                  <HardHat className="h-3.5 w-3.5" aria-hidden />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <p className="m-0 text-[12px] font-semibold text-text-primary">Partner self-bill</p>
                    {selfBillLifecycleBadge ? (
                      <span className={cn("inline-flex rounded-full border px-2 py-0.5 text-[10px] font-semibold", selfBillLifecycleBadge.className)}>
                        {selfBillLifecycleBadge.label}
                      </span>
                    ) : null}
                    <FixfyHintIcon text="Money out. We pay the partner through the self-bill." />
                  </div>
                </div>
                {job.partner_id?.trim() ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    loading={refreshingJob || loadingSelfBill}
                    className="h-7 w-7 shrink-0 p-0"
                    icon={<RefreshCw className="h-3.5 w-3.5" />}
                    onClick={() => void refreshJobFinance().then(() => toast.success("Partner finance synced"))}
                    title="Sync: reload job finance and recalculate self-bill totals"
                    aria-label="Sync partner finance"
                  />
                ) : null}
              </div>
              {!job.partner_id?.trim() ? (
                <p className="text-[10px] text-text-tertiary leading-snug -mt-1">Assign a partner on this job to use self billing.</p>
              ) : null}
              {visitSelfBills.length > 0 ? (
                /* Um documento por parceiro: cada bloco leva o nome de quem
                   recebe e as visitas deste job que estão nele. */
                <div className="space-y-3">
                  {selfBillRows.map((row) => {
                    const sb = row.selfBillId === jobSelfBill?.id ? jobSelfBill : visitSelfBills.find((x) => x.id === row.selfBillId);
                    if (!sb) return null;
                    const ehV1 = sb.id === jobSelfBill?.id;
                    const parte = jobShareOfVisitSelfBill(jobVisits, sb.id);
                    return (
                      <div key={row.selfBillId} className="space-y-1">
                        <p className="text-[10px] font-semibold uppercase tracking-wide text-text-tertiary">
                          {row.partnerName}
                          {row.visitsLabel ? ` · ${row.visitsLabel}` : ""}
                        </p>
                        {row.dead ? (
                          <DeadSelfBillLine row={row} />
                        ) : ehV1 ? (
                          <JobDetailSelfBillPanel
                            sb={sb}
                            job={job}
                            jobLineGross={partnerCashOutJobLine}
                            sameDocVisits={parte}
                          />
                        ) : (
                          <JobDetailSelfBillPanel
                            sb={sb}
                            job={job}
                            jobLineGross={parte.gross}
                            visitScope={{
                              label: row.partnerName,
                              labour: parte.labour,
                              materials: parte.materials,
                              pending: parte.pending,
                            }}
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : !job.partner_id?.trim() ? null : loadingSelfBill ? (
                <p className="text-xs text-text-tertiary">Loading…</p>
              ) : jobSelfBill ? (
                selfBillRows[0]?.dead ? (
                  <DeadSelfBillLine row={selfBillRows[0]} />
                ) : (
                  <JobDetailSelfBillPanel
                    sb={jobSelfBill}
                    job={job}
                    jobLineGross={partnerCashOutJobLine}
                    sameDocVisits={jobShareOfVisitSelfBill(jobVisits, jobSelfBill.id)}
                  />
                )
              ) : (
                <div className="space-y-2">
                  <p className="text-xs text-text-tertiary">
                    This job is not linked to a weekly self bill yet. New jobs with a partner usually link automatically; you can attach it now.
                  </p>
                  <Button
                    size="sm"
                    variant="outline"
                    loading={linkingSelfBill}
                    onClick={async () => {
                      if (!job) return;
                      setLinkingSelfBill(true);
                      try {
                        await createSelfBillFromJob({
                          id: job.id,
                          reference: job.reference,
                          partner_name: job.partner_name,
                          partner_cost: job.partner_cost,
                          materials_cost: job.materials_cost,
                        });
                        const j2 = await getJob(job.id);
                        if (j2) {
                          setJob(j2);
                          await loadJobSelfBill(j2);
                        }
                        toast.success("Linked to this week’s self bill");
                      } catch (e) {
                        toast.error(e instanceof Error ? e.message : "Could not link self bill");
                      } finally {
                        setLinkingSelfBill(false);
                      }
                    }}
                  >
                    Link weekly self bill
                  </Button>
                </div>
              )}

            </div>

            </div>

          </div>
        </div>
        </div>
      </div>
      </div>

      <FinalReviewModal
        isOpen={validateCompleteOpen}
        reviewSummary={finalReviewSummarySnapshot}
        onClose={() => {
          if (validatingComplete) return;
          setValidateCompleteOpen(false);
          setOwnerApprovalChecked(false);
          setApprovalBilledHoursInput("");
          setApprovalInvoiceDueYmd("");
          setApprovalPartnerDueYmd("");
          setApprovalPartnerTerms(null);
          setApprovalDueDatesLoading(false);
          setCompletionDelivery(null);
          setIncludeInvoiceInEmail(true);
          setIncludeReportInEmail(true);
        }}
        jobId={job.reference}
        jobUuid={job.id}
        jobTitle={job.title ?? ""}
        clientName={job.client_name ?? ""}
        partnerName={job.partner_name ?? ""}
        currentUserName={attestationDisplayName}
        jobValue={approvalBillableRevenue}
        partnerPayout={approvalPartnerGross}
        breakdown={finalReviewBreakdown}
        extra={
          finalExtraConfig
            ? {
                pending: pendingFinalExtra,
                onChange: setPendingFinalExtra,
                defaults: finalExtraConfig,
                base: {
                  client: Math.max(0, approvalBillableRevenue - (pendingFinalExtra?.clientAmount ?? 0)),
                  partner: Math.max(0, approvalPartnerGross - (pendingFinalExtra?.partnerAmount ?? 0)),
                },
              }
            : null
        }
        margin={approvalProfit}
        marginPct={Math.max(0, approvalMarginPct)}
        received={customerPaidTotal}
        paidOut={partnerPaidTotal}
        clientOutstanding={approvalEffectiveCustomerDue}
        cardCharge={
          job && (job as Job & { stripe_payment_method_id?: string | null }).stripe_payment_method_id &&
          (job as Job & { card_charge_status?: string | null }).card_charge_status !== "charged"
            ? {
                amountGbp: approvalEffectiveCustomerDue,
                brand: savedCard?.brand ?? null,
                last4: savedCard?.last4 ?? null,
                onHold: cardChargeHold,
                onHoldChange: setCardChargeHold,
              }
            : null
        }
        partnerOutstanding={approvalPartnerPayRemaining}
        invoiceStatus={job.invoice_id ? "issued" : "pending"}
        selfBillStatus={job.self_bill_id ? "issued" : "pending"}
        invoiceReference={approvalPrimaryInvoice?.reference ?? null}
        selfBillReference={jobSelfBill?.reference ?? null}
        rawFinalReport={job.final_report}
        rawStartReport={job.start_report}
        timerStartedAt={job.partner_timer_started_at ?? null}
        timerEndedAt={job.partner_timer_ended_at ?? null}
        onEditReport={() => {
          setValidateCompleteOpen(false);
          setFillReportOpen(true);
        }}
        reports={[
          {
            id: "final-report",
            name: "Final report",
            uploaded:
              v2FinalSubmitted ||
              phaseIndexes.some((n) => Boolean(job[`report_${n}_uploaded` as keyof Job])),
            approved: reportsApproved,
          },
        ]}
        confirmed={ownerApprovalChecked}
        onConfirmedChange={setOwnerApprovalChecked}
        completionDelivery={completionDelivery}
        onCompletionDeliveryChange={setCompletionDelivery}
        includeInvoiceInEmail={includeInvoiceInEmail}
        onIncludeInvoiceInEmailChange={setIncludeInvoiceInEmail}
        includeReportInEmail={includeReportInEmail}
        onIncludeReportInEmailChange={setIncludeReportInEmail}
        accountEmailPolicy={accountEmailPolicy}
        submitting={validatingComplete}
        onVisitRemoved={() => {
          setVisitsRefreshKey((k) => k + 1);
          void refreshJobFinance();
        }}
        onApprove={(o) => {
          void handleValidateAndComplete(o?.forced ?? false);
        }}
        paymentSchedule={{
          invoiceDueYmd: approvalInvoiceDueYmd,
          onInvoiceDueYmdChange: (v) => {
            setApprovalInvoiceDueYmd(v);
            setApprovalInvoiceDueSource(inferInvoiceDueDateSource(v, approvalComputedInvoiceDue));
          },
          invoiceDueSource: approvalInvoiceDueSource,
          partnerDueYmd: approvalPartnerDueYmd,
          onPartnerDueYmdChange: (v) => {
            setApprovalPartnerDueYmd(v);
            setApprovalPartnerDueSource(
              inferPartnerDueDateSource(
                v,
                approvalWeekEndYmd,
                approvalPartnerTerms,
                partnerPayoutStandardTerms,
                partnerPayoutReferenceYmd,
              ),
            );
          },
          partnerDueSource: approvalPartnerDueSource,
          showPartner: Boolean(job.partner_id?.trim()),
          partnerTermsLabel: approvalPartnerTerms,
          orgStandardTerms: partnerPayoutStandardTerms,
          orgPayoutReferenceYmd: partnerPayoutReferenceYmd,
          loading: approvalDueDatesLoading,
        }}
        hourlySlot={
          job.job_type === "hourly" ? (
            <div
              className="rounded-[10px] flex items-end gap-3"
              style={{
                background: "#FAFAFB",
                border: "0.5px solid #E4E4E7",
                padding: "10px 12px",
              }}
            >
              <div className="flex-1">
                <label
                  className="block text-[10px] font-medium uppercase mb-1"
                  style={{ color: "#6B6B70", letterSpacing: "0.5px" }}
                >
                  Final billed hours
                </label>
                <Input
                  type="number"
                  min={0}
                  step="0.5"
                  value={approvalBilledHoursInput}
                  onChange={(e) => setApprovalBilledHoursInput(e.target.value)}
                  className="h-9 text-sm"
                />
              </div>
              <p className="text-[11px] pb-[9px]" style={{ color: "#6B6B70" }}>
                Confirm before finalise
              </p>
            </div>
          ) : null
        }
      />


      <LogComplaintModal
        open={logComplaintOpen}
        reference={job.reference}
        saving={logComplaintSaving}
        onClose={() => setLogComplaintOpen(false)}
        onConfirm={(input) => void confirmLogComplaint(input)}
      />

      <Modal
        open={putOnHoldOpen}
        onClose={() => {
          if (!putOnHoldSaving) {
            setPutOnHoldOpen(false);
            setPutOnHoldReason("");
            setPutOnHoldComplaintDescription("");
            setPutOnHoldPreset(null);
          }
        }}
        title="Put job on hold"
        subtitle={job.reference}
        size="md"
      >
        <div className="p-4 space-y-4">
          <p className="text-sm text-text-secondary">
            The job leaves the on-site step until you resume. Current schedule is saved for the resume flow; add a reason for your team and the audit trail.
          </p>
          <div>
            <Select
              label="Reason preset"
              value={putOnHoldPreset ?? ""}
              options={putOnHoldReasonOptions}
              onChange={(e) => {
                const preset = e.target.value;
                setPutOnHoldPreset(preset || null);
                if (!preset) return;
                const row = jobOnHoldPresets.find((p) => p.id === preset);
                if (preset === "other") {
                  setPutOnHoldReason("");
                  putOnHoldReasonRef.current?.focus();
                  return;
                }
                if (preset === "complaint") {
                  setPutOnHoldReason(row?.label ?? "Complaint");
                  return;
                }
                setPutOnHoldReason(row?.label ?? preset);
                setPutOnHoldComplaintDescription("");
              }}
              className="mb-3 h-10"
            />
            {putOnHoldPreset === "complaint" ? (
              <div className="mb-3">
                <label className="block text-xs font-medium text-text-secondary mb-1.5">
                  Complaint description * <span className="font-normal text-text-tertiary">(sent to partner)</span>
                </label>
                <textarea
                  value={putOnHoldComplaintDescription}
                  onChange={(e) => setPutOnHoldComplaintDescription(e.target.value)}
                  rows={4}
                  placeholder="What did the customer report? This appears in the partner email."
                  className="w-full rounded-lg border border-border bg-card px-3 py-2 text-sm text-text-primary placeholder:text-text-tertiary focus:outline-none focus:ring-2 focus:ring-primary/15 resize-y min-h-[88px]"
                />
              </div>
            ) : null}
            {putOnHoldPreset === "other" || !putOnHoldPreset ? (
              <div>
                <label className="block text-xs font-medium text-text-secondary mb-1.5">
                  {putOnHoldPreset === "other" ? "Details *" : "Notes (optional)"}
                </label>
                <textarea
                  ref={putOnHoldReasonRef}
                  value={putOnHoldReason}
                  onChange={(e) => setPutOnHoldReason(e.target.value)}
                  rows={3}
                  placeholder={putOnHoldPreset === "other" ? "Why is this job on hold?" : "Internal notes if needed"}
                  className="w-full rounded-lg border border-border bg-card px-3 py-2 text-sm text-text-primary placeholder:text-text-tertiary focus:outline-none focus:ring-2 focus:ring-primary/15 resize-y min-h-[72px]"
                />
              </div>
            ) : null}
          </div>
          <div className="flex flex-wrap gap-2 justify-end pt-1">
            <Button
              variant="ghost"
              size="sm"
              disabled={putOnHoldSaving}
              onClick={() => {
                setPutOnHoldOpen(false);
                setPutOnHoldReason("");
                setPutOnHoldComplaintDescription("");
                setPutOnHoldPreset(null);
              }}
            >
              Back
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="border-red-950/40 bg-red-950/[0.08] text-red-950 hover:bg-red-950/12 dark:border-red-900/55 dark:bg-red-950/45 dark:text-red-50 dark:hover:bg-red-950/55"
              loading={putOnHoldSaving}
              onClick={() => void confirmPutOnHold()}
            >
              Put on hold
            </Button>
          </div>
        </div>
      </Modal>

      <Modal
        open={resumeJobOpen}
        onClose={() => {
          if (!resumeSaving) setResumeJobOpen(false);
        }}
        title="Resume job"
        subtitle={job.reference}
        size="md"
      >
        <div className="p-4 space-y-4">
          {job.on_hold_at ? (
            <div className="rounded-lg border border-border-light bg-surface-hover/50 px-3 py-2 space-y-1 text-xs text-text-secondary">
              <p>
                <span className="font-semibold text-text-primary">Time on hold:</span>{" "}
                {(() => {
                  try {
                    const t = parseISO(job.on_hold_at!);
                    return Number.isNaN(t.getTime()) ? "—" : formatDistanceStrict(t, new Date(), { addSuffix: false });
                  } catch {
                    return "—";
                  }
                })()}
              </p>
              {job.on_hold_reason?.trim() ? (
                <p>
                  <span className="font-semibold text-text-primary">Reason:</span> {job.on_hold_reason.trim()}
                </p>
              ) : (
                <p className="text-text-tertiary italic">No reason recorded.</p>
              )}
              {job.on_hold_complaint_description?.trim() ? (
                <p>
                  <span className="font-semibold text-text-primary">Complaint:</span>{" "}
                  <span className="whitespace-pre-wrap">{job.on_hold_complaint_description.trim()}</span>
                </p>
              ) : null}
            </div>
          ) : null}
          <p className="text-sm text-text-secondary">
            Choose what you want to do with this on-hold job.
          </p>
          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
            <Button
              variant={resumeAction === "reschedule" ? "primary" : "outline"}
              size="sm"
              className="min-h-[2.25rem] w-full flex-1 basis-0 sm:min-h-8 sm:w-auto"
              disabled={resumeSaving}
              onClick={() => setResumeAction("reschedule")}
            >
              Reschedule
            </Button>
            <Button
              variant={resumeAction === "complete" ? "outline" : "outline"}
              size="sm"
              disabled={resumeSaving}
              onClick={() => setResumeAction("complete")}
              className={cn(
                "min-h-[2.25rem] w-full flex-1 basis-0 sm:min-h-8 sm:w-auto",
                resumeAction === "complete" &&
                  "border-emerald-600/50 bg-emerald-500/10 text-emerald-700 hover:bg-emerald-500/20 dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-300",
              )}
            >
              Complete
            </Button>
            <Button
              variant={resumeAction === "cancel" ? "danger" : "outline"}
              size="sm"
              disabled={resumeSaving}
              className="min-h-[2.25rem] w-full flex-1 basis-0 sm:min-h-8 sm:w-auto"
              onClick={() => setResumeAction("cancel")}
            >
              Cancel
            </Button>
          </div>
          {resumeAction === "reschedule" ? (
            <>
              <p className="text-xs text-text-tertiary">
                If the saved arrival date is no longer in the future, choose a valid date/time before resuming.
              </p>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {isOneOffScheduleUi ? (
                  <div
                    className={cn(
                      "flex min-w-0 flex-col gap-2 sm:col-span-2 sm:flex-row sm:items-end sm:gap-3",
                      resumeSaving && "pointer-events-none opacity-60",
                    )}
                  >
                    <div className="w-full shrink-0 sm:w-[9.5rem]">
                      <label className="block text-xs font-medium text-text-secondary mb-1.5">
                        Start Date *
                      </label>
                      <Input
                        type="date"
                        value={resumeArrivalDate}
                        disabled={resumeSaving}
                        onChange={(e) => {
                          const v = e.target.value;
                          setResumeArrivalDate(v);
                          if (isRecurringSeriesJob && resumeExpectedFinishDate.trim() && v && resumeExpectedFinishDate < v) {
                            setResumeExpectedFinishDate(v);
                          }
                        }}
                        className="h-10 w-full"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <ArrivalSlotPicker
                        rowLayout
                        arrivalFrom={resumeArrivalTime}
                        arrivalWindowMins={resumeArrivalWindowMins}
                        onPick={(from, mins) => {
                          setResumeArrivalTime(from);
                          setResumeArrivalWindowMins(mins);
                        }}
                      />
                    </div>
                  </div>
                ) : (
                  <div>
                    <label className="block text-xs font-medium text-text-secondary mb-1.5">Arrival Date *</label>
                    <Input
                      type="date"
                      value={resumeArrivalDate}
                      disabled={resumeSaving}
                      onChange={(e) => {
                        const v = e.target.value;
                        setResumeArrivalDate(v);
                        if (isRecurringSeriesJob && resumeExpectedFinishDate.trim() && v && resumeExpectedFinishDate < v) {
                          setResumeExpectedFinishDate(v);
                        }
                      }}
                      className="h-10"
                    />
                  </div>
                )}
                {isOneOffScheduleUi ? (
                  <div className="sm:col-span-2">
                    {(() => {
                      const preview = jobModalClientArrivalPreview(
                        resumeArrivalDate,
                        resumeArrivalTime,
                        resumeArrivalWindowMins,
                        { useArrivalSlots: isOneOffScheduleUi },
                      );
                      return preview ? (
                        <p className="mt-2 text-[11px] font-medium text-text-secondary">{preview}</p>
                      ) : null;
                    })()}
                  </div>
                ) : (
                  <>
                    <div>
                      <TimeSelect
                        label="Arrival time"
                        value={resumeArrivalTime}
                        disabled={resumeSaving}
                        onChange={(v) => setResumeArrivalTime(v)}
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-text-secondary">Window</label>
                      <Select
                        className="h-10"
                        value={resumeArrivalWindowMins}
                        disabled={resumeSaving}
                        onChange={(e) => setResumeArrivalWindowMins(e.target.value)}
                        options={[...ARRIVAL_WINDOW_OPTIONS]}
                      />
                    </div>
                  </>
                )}
                {isRecurringSeriesJob ? (
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-text-secondary mb-1.5">
                      Expected Finish Date{resumeArrivalDate.trim() ? <span className="text-red-600"> *</span> : null}
                    </label>
                    <Input
                      type="date"
                      value={resumeExpectedFinishDate}
                      min={resumeArrivalDate.trim() ? resumeArrivalDate.trim() : undefined}
                      disabled={resumeSaving || !resumeArrivalDate.trim()}
                      title={!resumeArrivalDate.trim() ? "Set the arrival date first" : undefined}
                      onChange={(e) => {
                        const min = resumeArrivalDate.trim();
                        const v = e.target.value;
                        if (min && v && v < min) return;
                        setResumeExpectedFinishDate(v);
                      }}
                      className="h-10"
                    />
                  </div>
                ) : null}
              </div>
            </>
          ) : null}
          {resumeAction === "cancel" ? (
            <div className="rounded-lg border border-red-500/20 bg-red-500/5 p-3 space-y-3">
              <p className="text-xs text-red-700 dark:text-red-300">
                The assigned partner will be notified with this reason.
              </p>
              <div>
                <label className="block text-xs font-medium text-text-secondary mb-1.5">Reason</label>
                <select
                  value={cancelPresetId}
                  onChange={(e) => setCancelPresetId(e.target.value)}
                  className="w-full h-10 rounded-lg border border-border bg-card text-sm text-text-primary px-3"
                  disabled={cancellingJob}
                >
                  {officeCancellationPresets.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-text-secondary mb-1.5">
                  {officeCancellationDetailRequired(cancelPresetId) ? "Details (required)" : "Additional details (optional)"}
                </label>
                <textarea
                  value={cancelDetail}
                  onChange={(e) => setCancelDetail(e.target.value)}
                  rows={3}
                  placeholder={officeCancellationDetailRequired(cancelPresetId) ? "Describe why this job is being cancelled…" : "Optional context for the partner or internal record…"}
                  className="w-full rounded-lg border border-border bg-card px-3 py-2 text-sm text-text-primary placeholder:text-text-tertiary focus:outline-none focus:ring-2 focus:ring-primary/15 resize-y min-h-[72px]"
                  disabled={cancellingJob}
                />
              </div>
            </div>
          ) : null}
          {resumeAction === "complete" ? (
            <div className="rounded-lg border border-emerald-500/20 bg-emerald-500/5 px-3 py-2 text-xs text-emerald-700 dark:text-emerald-300">
              Continue to the existing completion validation flow.
            </div>
          ) : null}
          {!jobHasPartnerSet(job) && (job.status === "unassigned" || job.status === "auto_assigning") ? (
            <div className="space-y-2 border-t border-border-light pt-3">
              <p className="text-xs font-medium text-text-secondary">Partner assignment</p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <button
                  type="button"
                  disabled={savingJobTypeEdit}
                  onClick={() => setJobAssignmentEditMode("manual")}
                  className={cn(
                    "text-left rounded-lg border px-2.5 py-2 text-sm transition-colors min-w-0",
                    jobAssignmentEditMode === "manual"
                      ? "border-success bg-success-light text-success"
                      : "border-border bg-card text-text-secondary",
                  )}
                >
                  <p className="font-medium">Manual assign</p>
                  <p className="text-xs opacity-80">Pick a partner from the sidebar</p>
                </button>
                <button
                  type="button"
                  disabled={savingJobTypeEdit}
                  onClick={() => setJobAssignmentEditMode("auto")}
                  className={cn(
                    "text-left rounded-lg border px-2.5 py-2 text-sm transition-colors min-w-0",
                    jobAssignmentEditMode === "auto"
                      ? "border-success bg-success-light text-success"
                      : "border-border bg-card text-text-secondary",
                  )}
                >
                  <p className="font-medium">Auto assign</p>
                  <p className="text-xs opacity-80">Invite matched partners — first accept wins</p>
                </button>
              </div>
            </div>
          ) : null}
          <div className="flex flex-wrap gap-2 justify-end pt-1">
            <Button
              variant="ghost"
              size="sm"
              disabled={resumeSaving || cancellingJob}
              onClick={() => setResumeJobOpen(false)}
            >
              Back
            </Button>
            <Button
              variant={resumeAction === "cancel" ? "danger" : "primary"}
              size="sm"
              loading={(resumeAction === "reschedule" && resumeSaving) || (resumeAction === "cancel" && cancellingJob)}
              onClick={() => void handleResumeModalAction()}
            >
              {resumeAction === "reschedule" ? "Reschedule & Resume" : resumeAction === "cancel" ? "Cancel Job" : "Final Review"}
            </Button>
          </div>
        </div>
      </Modal>

      <CancelJobModal
        jobId={job.id}
        jobReference={job.reference}
        jobHint={job}
        isOpen={cancelJobOpen}
        onClose={() => setCancelJobOpen(false)}
        onCancelled={(updated) => {
          setJob(updated);
          void refreshJobFinance();
        }}
      />

      <Modal
        open={jobBillingDetailsOpen}
        onClose={() => setJobBillingDetailsOpen(false)}
        title="Full billing details"
        subtitle={job.reference}
        size="lg"
        scrollBody
      >
        <div className="p-4">{jobBillingDetailsBody}</div>
      </Modal>

      <Modal
        open={jobTypeEditOpen}
        onClose={() => {
          if (savingJobTypeEdit) return;
          setJobTypeEditOpen(false);
        }}
        title="Service and assignment"
        subtitle={job.reference || undefined}
        size="md"
      >
        <div className="p-4 space-y-4">
          <p className="text-xs text-text-tertiary leading-snug">
            Price and Hourly or Fixed are edited in one place: the pencil on Finance summary.
          </p>
          {job.job_type === "hourly" ? (
            <div className={cn(loadingJobTypeCatalog && "opacity-70 pointer-events-none")}>
              <ServiceCatalogSelect
                label="Call Out type *"
                emptyOptionLabel="Select from Services..."
                catalog={catalogServicesJobType}
                value={jobTypeEditCatalogId}
                disabled={savingJobTypeEdit}
                onChange={(id) => setJobTypeEditCatalogId(id)}
              />
            </div>
          ) : (
            <TypeOfWorkPicker
              label="Type Of Work *"
              catalog={catalogServicesJobType}
              value={jobTypeEditFixedTitle}
              currentFallback={job?.title}
              disabled={savingJobTypeEdit}
              onChange={(name) => setJobTypeEditFixedTitle(name)}
            />
          )}
          <div className="flex flex-wrap gap-2 justify-end pt-1">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={savingJobTypeEdit}
              onClick={() => setJobTypeEditOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              size="sm"
              loading={savingJobTypeEdit}
              disabled={
                savingJobTypeEdit ||
                (jobTypeEditTarget === "hourly" && (!jobTypeEditCatalogId || loadingJobTypeCatalog)) ||
                (jobTypeEditTarget === "fixed" && !jobTypeEditFixedTitle.trim())
              }
              onClick={() => void handleSaveJobTypeEdit()}
            >
              Save
            </Button>
          </div>
        </div>
      </Modal>

      <Modal
        open={financeHubOpen}
        onClose={() => {
          if (savingFinanceHub) return;
          setFinanceHubOpen(false);
          resetFinanceHubDrafts();
        }}
        title="Edit job finances"
        size="md"
      >
        <div className="space-y-4 p-4">
          {/* Hourly ou Fixed: só aqui (dono, 10/11/2026). */}
          <div className="flex items-center justify-between gap-3">
            <span className="text-[10px] font-semibold uppercase tracking-wide text-text-tertiary">Billing</span>
            <div className="flex rounded-lg border border-border-light bg-surface-hover/30 p-0.5 dark:border-[#2f3642]" role="radiogroup" aria-label="Billing">
              {(["fixed", "hourly"] as const).map((modo) => {
                const ativo = (financeHubMode ?? financeHubModoAtual) === modo;
                return (
                  <button
                    key={modo}
                    type="button"
                    role="radio"
                    aria-checked={ativo}
                    disabled={savingFinanceHub || financeHubSwitchLoading || job.status === "cancelled" || job.status === "deleted"}
                    onClick={() => void escolherModoNoHub(modo)}
                    className={cn(
                      "inline-flex items-center gap-1 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors disabled:opacity-60",
                      ativo ? "bg-card text-text-primary shadow-sm" : "text-text-secondary hover:text-text-primary",
                    )}
                  >
                    {modo === "hourly" ? <Clock className="h-3 w-3" /> : <Lock className="h-3 w-3" />}
                    {pricingModeLabel(modo)}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex rounded-lg border border-border-light bg-surface-hover/30 p-0.5 dark:border-[#2f3642]">
            {(["client", "partner"] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                disabled={savingFinanceHub}
                onClick={() => {
                  setFinanceHubTab(tab);
                  resetFinanceHubDrafts();
                }}
                className={cn(
                  "flex-1 rounded-md px-3 py-2 text-xs font-semibold transition-colors disabled:opacity-60",
                  financeHubTab !== tab
                    ? "text-text-secondary hover:text-text-primary"
                    : tab === "client"
                      ? "bg-emerald-600 text-white shadow-sm"
                      : "bg-rose-600 text-white shadow-sm",
                )}
              >
                {tab === "client" ? "Cash in — client" : "Cash out — partner"}
              </button>
            ))}
          </div>

          {financeHubTrocando && financeHubSwitchTotals ? (
            <div className={cn("space-y-3 rounded-lg border border-primary/30 bg-primary/5 p-3", financeHubSwitchLoading && "opacity-60 pointer-events-none")}>
              <p className="m-0 text-[10px] font-semibold uppercase tracking-wide text-text-tertiary">
                Switch to {pricingModeLabel(financeHubMode === "hourly" ? "hourly" : "fixed")}
              </p>
              {financeHubMode === "hourly" ? (
                <>
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-text-secondary">Client £/h</label>
                      <Input type="number" min={0} step="0.01" className="h-9 text-sm tabular-nums" value={financeHubSwitch.clientRate}
                        onChange={(e) => setFinanceHubSwitch((d) => ({ ...d, clientRate: e.target.value }))} disabled={savingFinanceHub} />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-text-secondary">Partner £/h</label>
                      <Input type="number" min={0} step="0.01" className="h-9 text-sm tabular-nums" value={financeHubSwitch.partnerRate}
                        onChange={(e) => setFinanceHubSwitch((d) => ({ ...d, partnerRate: e.target.value }))} disabled={savingFinanceHub} />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-text-secondary">Hours booked</label>
                      <Input type="number" min={0.5} step="0.5" className="h-9 text-sm tabular-nums" value={financeHubSwitch.hours}
                        onChange={(e) => setFinanceHubSwitch((d) => ({ ...d, hours: e.target.value }))} disabled={savingFinanceHub} />
                    </div>
                  </div>
                  <p className="m-0 text-[11px] text-text-tertiary">
                    {financeHubSwitchLoading
                      ? "Loading the rates…"
                      : financeHubSwitch.fonte === "account"
                        ? "Rates from this account's rate card."
                        : financeHubSwitch.fonte === "catalog"
                          ? "Rates from the catalogue. This account has no agreed rate for this service."
                          : "Type the rates for this job."}{" "}
                    The final amount follows the time on site.
                  </p>
                </>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-text-secondary">Client price £</label>
                    <Input type="number" min={0} step="0.01" className="h-9 text-sm tabular-nums" value={financeHubSwitch.client}
                      onChange={(e) => setFinanceHubSwitch((d) => ({ ...d, client: e.target.value }))} disabled={savingFinanceHub} />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-text-secondary">Partner pay £</label>
                    <Input type="number" min={0} step="0.01" className="h-9 text-sm tabular-nums" value={financeHubSwitch.partner}
                      onChange={(e) => setFinanceHubSwitch((d) => ({ ...d, partner: e.target.value }))} disabled={savingFinanceHub} />
                  </div>
                </div>
              )}
              <div className="space-y-1 border-t border-border-light pt-2 text-xs dark:border-[#2f3642]">
                <div className="flex justify-between">
                  <span className="text-text-secondary">
                    Client base{financeHubMode === "hourly" ? ` · ${financeHubSwitchTotals.horas}h × ${formatCurrency(financeHubSwitchTotals.cr)}` : ""}
                  </span>
                  <span className="tabular-nums">
                    <span className="mr-2 text-text-tertiary line-through">{formatCurrency(Number(job.client_price ?? 0))}</span>
                    <strong>{formatCurrency(financeHubSwitchTotals.client)}</strong>
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-text-secondary">
                    Partner base{financeHubMode === "hourly" ? ` · ${financeHubSwitchTotals.horas}h × ${formatCurrency(financeHubSwitchTotals.pr)}` : ""}
                  </span>
                  <span className="tabular-nums">
                    <span className="mr-2 text-text-tertiary line-through">{formatCurrency(Number(job.partner_cost ?? 0))}</span>
                    <strong>{formatCurrency(financeHubSwitchTotals.partner)}</strong>
                  </span>
                </div>
              </div>
            </div>
          ) : financeHubHourly ? (
            <div className="space-y-2 rounded-lg border border-border-light bg-surface-hover/30 p-3 dark:border-[#2f3642]">
              <div className="flex items-baseline justify-between gap-2">
                <p className="m-0 text-[10px] font-semibold uppercase tracking-wide text-text-tertiary">Charged by the hour</p>
                <span className="text-[11px] tabular-nums text-text-tertiary">
                  {financeHubHourly.totals.billedHours}h billed · min 1h, then every 30 min
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-text-secondary">Arrived</label>
                  <Input
                    type="time"
                    value={financeHubHourly.start}
                    onChange={(e) => setFinanceHubHourlyDraft((d) => ({ ...d, start: e.target.value }))}
                    className="h-9 text-sm tabular-nums"
                    disabled={savingFinanceHub}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-text-secondary">Left</label>
                  <Input
                    type="time"
                    value={financeHubHourly.end}
                    onChange={(e) => setFinanceHubHourlyDraft((d) => ({ ...d, end: e.target.value }))}
                    className="h-9 text-sm tabular-nums"
                    disabled={savingFinanceHub}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-text-secondary">
                    {financeHubTab === "client" ? "Client £/h" : "Partner £/h"}
                  </label>
                  <Input
                    type="number"
                    min={0}
                    step="0.01"
                    value={financeHubHourly.rate}
                    onChange={(e) => setFinanceHubHourlyDraft((d) => ({ ...d, rate: e.target.value }))}
                    className="h-9 text-sm tabular-nums"
                    disabled={savingFinanceHub}
                  />
                </div>
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="text-text-secondary">
                  {financeHubTab === "client" ? "Base price" : "Base pay"} · {financeHubHourly.totals.billedHours}h × {formatCurrency(Number(financeHubHourly.rate) || 0)}
                </span>
                <span className="font-semibold tabular-nums">{formatCurrency(financeHubHourly.base)}</span>
              </div>
              <p className="m-0 text-[11px] text-text-tertiary">The times apply to client and partner.</p>
            </div>
          ) : (
          <div className="flex flex-wrap items-center gap-2">
            <JobCardTitleWithHint
              className="min-w-0 flex-1"
              title={financeHubTab === "client" ? "Base price" : "Base pay"}
              hint={
                financeHubTab === "client"
                  ? "Agreed with the client, before extras"
                  : "Agreed with the partner, before extras"
              }
              titleClassName="text-[10px] font-semibold uppercase tracking-wide text-text-tertiary"
            />
            <Input
              type="number"
              min={0}
              step="0.01"
              value={financeHubBaseValue}
              onChange={(e) => setFinanceHubBaseDraft(e.target.value)}
              className="h-9 w-24 shrink-0 text-sm tabular-nums"
              aria-label={financeHubTab === "client" ? "Base price" : "Base pay"}
              disabled={savingFinanceHub || job.status === "cancelled" || job.status === "deleted"}
            />
            <span className="w-3.5 shrink-0" aria-hidden />
          </div>
          )}

          <div className="space-y-2">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-text-tertiary">Extras</p>
            {renderFinanceHubExtras()}
          </div>

          <div className="flex items-center justify-between gap-2 border-t border-border-light pt-3 dark:border-[#2f3642]">
            <span className="text-xs font-semibold uppercase tracking-wide text-text-secondary">Total</span>
            <span className="text-lg font-bold tabular-nums">{formatCurrency(Math.max(0, financeHubTrocando && financeHubSwitchTotals ? (financeHubTab === "client" ? financeHubSwitchTotals.client + Number(job.extras_amount ?? 0) : financeHubSwitchTotals.partner) : financeHubTotal))}</span>
          </div>

          {financeHubAnyDirty ? (
            <label className="flex items-start gap-2 rounded-lg border border-border-light bg-surface-hover/30 px-3 py-2 text-xs text-text-secondary dark:border-[#2f3642]">
              <input
                type="checkbox"
                className="mt-0.5"
                checked={financeHubNotify}
                disabled={savingFinanceHub}
                onChange={(e) => setFinanceHubNotify(e.target.checked)}
              />
              <span>
                Email the new price, with the old one crossed out, to the client (or account) and to the partner. Each side only sees its own amount.
              </span>
            </label>
          ) : null}

          <div className="flex justify-end gap-2">
            <Button
              variant="ghost"
              size="sm"
              disabled={savingFinanceHub}
              onClick={() => {
                setFinanceHubOpen(false);
                resetFinanceHubDrafts();
              }}
            >
              Cancel
            </Button>
            <Button size="sm" loading={savingFinanceHub} disabled={!financeHubAnyDirty || financeHubSwitchLoading} onClick={() => void saveFinanceHub()}>
              Save
            </Button>
          </div>
        </div>
      </Modal>

      <Modal
        open={!!deleteExtraTarget}
        onClose={() => {
          if (confirmingDeleteExtra) return;
          setDeleteExtraTarget(null);
          setDeleteLinkedPartnerAlso(false);
        }}
        title="Remove extra entry"
      >
        <div className="p-4 space-y-3">
          {deleteExtraTarget ? (
            <>
              <p className="text-sm text-text-secondary">
                Remove this extra entry from the job?
              </p>
              <div className="rounded-lg border border-border-light bg-surface-hover/40 px-3 py-2">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-text-tertiary">
                  {deleteExtraTarget.extraType}
                </p>
                {deleteExtraTarget.reason ? (
                  <p className="text-xs text-text-secondary">{deleteExtraTarget.reason}</p>
                ) : null}
                <p className="text-sm font-semibold tabular-nums text-text-primary mt-1">
                  +{formatCurrency(deleteExtraTarget.amount)}
                </p>
              </div>
              {deleteExtraTarget.side === "client" &&
              deleteExtraTarget.linkedGroupId &&
              extraHistory.some(
                (row) =>
                  row.side === "partner" &&
                  row.linkedGroupId &&
                  row.linkedGroupId === deleteExtraTarget.linkedGroupId &&
                  !isFallbackExtraEntry(row),
              ) ? (
                <label className="inline-flex items-start gap-2 text-xs text-text-secondary">
                  <input
                    type="checkbox"
                    checked={deleteLinkedPartnerAlso}
                    onChange={(e) => setDeleteLinkedPartnerAlso(e.target.checked)}
                    className="mt-0.5"
                  />
                  <span>Also remove linked partner extra from the same action.</span>
                </label>
              ) : null}
            </>
          ) : null}
          <div className="flex justify-end gap-2 pt-1">
            <Button
              variant="ghost"
              size="sm"
              disabled={confirmingDeleteExtra}
              onClick={() => {
                setDeleteExtraTarget(null);
                setDeleteLinkedPartnerAlso(false);
              }}
            >
              Cancel
            </Button>
            <Button
              variant="danger"
              size="sm"
              loading={confirmingDeleteExtra}
              onClick={() => void confirmDeleteExtraEntry()}
            >
              Remove extra
            </Button>
          </div>
        </div>
      </Modal>

      {/* DELETE PAYMENT CONFIRMATION MODAL */}
      <JobRefundModal
        open={refundOpen}
        jobId={job.id}
        jobReference={job.reference}
        clientName={job.client_name}
        onClose={() => setRefundOpen(false)}
        onDone={refreshJobFinance}
      />

      <Modal
        open={!!deletePaymentTarget}
        onClose={() => setDeletePaymentTarget(null)}
        title="Remove payment"
      >
        <div className="p-4 space-y-4">
          <p className="text-sm text-text-secondary">
            Are you sure you want to remove this payment record?
          </p>
          {deletePaymentTarget && (
            <div className="rounded-xl border border-border-light bg-surface-hover/40 px-4 py-3 space-y-1">
              <p className="text-xs text-text-tertiary capitalize">
                {deletePaymentTarget.type === "customer_deposit" ? "Deposit" : deletePaymentTarget.type === "customer_final" ? "Final balance" : "Partner payment"}
              </p>
              <p className="text-lg font-bold tabular-nums text-text-primary">{formatCurrency(deletePaymentTarget.amount)}</p>
            </div>
          )}
          <p className="text-xs text-text-tertiary">This will update the Amount due immediately.</p>
          <div className="flex gap-2 justify-end pt-1">
            <Button variant="ghost" size="sm" onClick={() => setDeletePaymentTarget(null)}>Cancel</Button>
            <Button variant="danger" size="sm" loading={deletingPayment} onClick={() => void confirmDeletePayment()}>
              Remove payment
            </Button>
          </div>
        </div>
      </Modal>

      <JobMoneyDrawer
        open={moneyDrawerOpen}
        flow={moneyDrawerFlow}
        onClose={() => {
          setMoneyDrawerOpen(false);
          setMoneyDrawerFlow(null);
          setMoneyDrawerInitialExtraType(undefined);
        }}
        onSubmit={handleMoneyDrawerSubmit}
        submitting={moneySubmitting}
        stripeInvoices={jobInvoices}
        clientCashContext={jobMoneyClientCashContext}
        initialExtraType={moneyDrawerInitialExtraType}
        partnerExtraPresets={partnerExtraPresets}
        partnerDeductionPresets={partnerDeductionPresets}
        catalogAddonOptions={moneyDrawerCatalogAddonOptions}
      />

      <Modal
        open={partnerModalOpen}
        onClose={() => {
          setPartnerModalOpen(false);
          setPartnerPickerOpen(false);
          setPartnerPickerSearch("");
        }}
        title={job.partner_id ? "Change partner" : "Assign partner"}
        scrollBody
      >
        <div className="p-4 space-y-4">
          <p className="text-xs text-text-tertiary">
            Select the partner responsible for this job. You need a property address, scope of work, and a scheduled date (and times) on this job before assigning.
          </p>
          <div ref={partnerPickerRef} className="relative">
            <label className="block text-xs font-medium text-text-secondary mb-1.5">Partner</label>
            <button
              type="button"
              disabled={loadingPartners}
              onClick={() => setPartnerPickerOpen((o) => !o)}
              className={`w-full flex items-center gap-3 rounded-xl border border-border bg-card px-3 py-2.5 text-left text-sm shadow-sm transition-all duration-200 hover:border-primary/25 hover:bg-surface-hover/80 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary/35 ${partnerPickerOpen ? "ring-2 ring-primary/15 border-primary/30" : ""}`}
            >
              {selectedPartnerId ? (
                <>
                  <Avatar
                    name={partners.find((p) => p.id === selectedPartnerId)?.company_name?.trim() || partners.find((p) => p.id === selectedPartnerId)?.contact_name || "Partner"}
                    size="sm"
                    className="shrink-0"
                  />
                  <span className="flex-1 text-text-primary font-medium truncate">
                    {partners.find((p) => p.id === selectedPartnerId)?.company_name?.trim() || partners.find((p) => p.id === selectedPartnerId)?.contact_name || "Partner"}
                  </span>
                </>
              ) : (
                <>
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-border-light bg-surface-hover">
                    <UserX className="h-4 w-4 text-text-tertiary" aria-hidden />
                  </div>
                  <span className="flex-1 text-text-tertiary">Unassigned</span>
                </>
              )}
              <ChevronDown className={`h-4 w-4 text-text-tertiary transition-transform shrink-0 ${partnerPickerOpen ? "rotate-180" : ""}`} />
            </button>
            {partnerPickerOpen && (
              <div
                className="mt-1.5 w-full max-h-[min(50vh,360px)] min-h-0 flex flex-col rounded-xl border border-border bg-card shadow-lg ring-1 ring-black/5 dark:ring-white/10 overflow-hidden"
                role="listbox"
                aria-label="Partners"
              >
                <div className="shrink-0 p-2 border-b border-border-light bg-surface-hover/40">
                  <div className="relative">
                    <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-text-tertiary pointer-events-none" aria-hidden />
                    <input
                      ref={partnerPickerSearchInputRef}
                      type="search"
                      value={partnerPickerSearch}
                      onChange={(e) => setPartnerPickerSearch(e.target.value)}
                      onKeyDown={(e) => e.stopPropagation()}
                      placeholder="Search name, trade, location…"
                      className="w-full h-9 pl-8 pr-3 rounded-lg border border-border bg-card text-sm text-text-primary placeholder:text-text-tertiary focus:outline-none focus:ring-2 focus:ring-primary/15"
                      autoComplete="off"
                      aria-label="Filter partners"
                    />
                  </div>
                </div>
                <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain py-1 [-webkit-overflow-scrolling:touch]">
                  <button
                    type="button"
                    className={`flex w-full items-center gap-3 px-3 py-2.5 text-left text-sm transition-colors hover:bg-surface-hover ${!selectedPartnerId ? "bg-primary/8" : ""}`}
                    onClick={() => {
                      setSelectedPartnerId("");
                      setPartnerPickerOpen(false);
                      queueMicrotask(() => partnerCostSectionRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" }));
                    }}
                  >
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-border-light bg-surface-hover">
                      <UserX className="h-3.5 w-3.5 text-text-tertiary" aria-hidden />
                    </div>
                    <span className="flex-1 font-medium text-text-secondary">Unassigned</span>
                    {!selectedPartnerId && <Check className="h-4 w-4 text-primary shrink-0" />}
                  </button>
                  <div className="mx-2 h-px bg-border-light" />
                  {partnersFilteredForPicker.length === 0 ? (
                    <p className="px-3 py-6 text-center text-sm text-text-tertiary">
                      {partnerPickerSearch.trim() ? "No partners match your search." : "No partners loaded."}
                    </p>
                  ) : (
                    partnersFilteredForPicker.map(({ partner: p, matched }) => {
                      const name = p.company_name?.trim() || p.contact_name || "Partner";
                      const isSel = selectedPartnerId === p.id;
                      return (
                        <button
                          key={p.id}
                          type="button"
                          className={`flex w-full items-center gap-3 px-3 py-2.5 text-left text-sm transition-colors hover:bg-surface-hover ${isSel ? "bg-primary/8" : ""}`}
                          onClick={() => {
                            setSelectedPartnerId(p.id);
                            setPartnerPickerOpen(false);
                            if (partnerAssignRateType === "hourly") {
                              partnerAssignApplyResolvedRef.current = "partner";
                            }
                            queueMicrotask(() => partnerCostSectionRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" }));
                          }}
                        >
                          <Avatar name={name} size="sm" className="shrink-0" />
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2">
                              <p className="font-medium text-text-primary truncate">{name}</p>
                              {matched ? (
                                <span className="shrink-0 rounded-full border border-emerald-500/35 bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                                  Matched
                                </span>
                              ) : null}
                            </div>
                            <p className="text-[11px] text-text-tertiary truncate">
                              {formatPartnerPrimaryTradeLabel(p, catalogServicesJobType)}
                            </p>
                          </div>
                          {isSel && <Check className="h-4 w-4 text-primary shrink-0" />}
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            )}
          </div>
          {selectedPartnerId ? (
            <div className="space-y-3 border-t border-border-light pt-3">
              <div className="flex items-baseline justify-between gap-2">
                <p className="text-xs font-semibold text-text-primary">Date and arrival</p>
                {(() => {
                  const a = inputsDaAgendaDoJob(job, isOneOffScheduleUi);
                  const mudou =
                    a.date !== paDate.trim() ||
                    a.time !== paTime.trim() ||
                    a.windowMins !== paWindowMins.trim() ||
                    (!isOneOffScheduleUi && a.finish !== paFinish.trim());
                  return mudou ? (
                    <span className="text-[11px] font-medium text-amber-700 dark:text-amber-300">
                      Changed. The job card updates on confirm.
                    </span>
                  ) : (
                    <span className="text-[11px] text-text-tertiary">Confirm with the partner</span>
                  );
                })()}
              </div>
              {isOneOffScheduleUi ? (
                <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:items-end sm:gap-3">
                  <div className="w-full shrink-0 sm:w-[9.5rem]">
                    <label className="mb-1.5 block text-xs font-medium text-text-secondary">Date *</label>
                    <Input type="date" className="h-10 w-full" value={paDate} onChange={(e) => setPaDate(e.target.value)} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <ArrivalSlotPicker
                      rowLayout
                      arrivalFrom={paTime}
                      arrivalWindowMins={paWindowMins}
                      onPick={(from, mins) => {
                        setPaTime(from);
                        setPaWindowMins(mins);
                      }}
                    />
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-text-secondary">Arrival date *</label>
                    <Input
                      type="date"
                      className="h-10"
                      value={paDate}
                      onChange={(e) => {
                        const v = e.target.value;
                        setPaDate(v);
                        if (paFinish.trim() && v && paFinish < v) setPaFinish(v);
                      }}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-text-secondary">Expected finish</label>
                    <Input type="date" className="h-10" value={paFinish} min={paDate || undefined} onChange={(e) => setPaFinish(e.target.value)} />
                  </div>
                  <div>
                    <TimeSelect label="Arrival time" value={paTime} onChange={(v) => setPaTime(v)} />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-text-secondary">Window</label>
                    <Select
                      className="h-10"
                      value={paWindowMins}
                      onChange={(e) => setPaWindowMins(e.target.value)}
                      options={[...ARRIVAL_WINDOW_OPTIONS]}
                    />
                  </div>
                </div>
              )}
              {isOneOffScheduleUi
                ? (() => {
                    const preview = jobModalClientArrivalPreview(paDate, paTime, paWindowMins, { useArrivalSlots: true });
                    return preview ? <p className="text-[11px] font-medium text-text-secondary">{preview}</p> : null;
                  })()
                : null}
              {!paDate.trim() ? (
                <p className="text-[11px] text-text-tertiary">Pick the date to assign.</p>
              ) : null}
            </div>
          ) : null}
          <div ref={partnerCostSectionRef} className="space-y-3 border-t border-border-light pt-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-text-secondary">Rate & cost</p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setPartnerAssignRateType("fixed")}
                className={cn(
                  "inline-flex min-h-9 min-w-0 flex-1 shrink items-center justify-center rounded-full border-[1.5px] px-2 py-2 text-xs font-bold transition-colors",
                  partnerAssignRateType === "fixed"
                    ? "border-[#333] bg-surface-secondary text-text-primary dark:border-[#6b7280] dark:bg-[#1f2631] dark:text-[#e5e7eb]"
                    : "border-border-light bg-card text-text-tertiary hover:border-[#333]/60 hover:text-text-primary",
                )}
              >
                Fixed
              </button>
              <button
                type="button"
                onClick={() => {
                  setPartnerAssignRateType("hourly");
                  const service =
                    catalogServicesJobType.find((s) => s.id === partnerAssignServiceId) ??
                    catalogServicesJobType.find((s) => s.id === (job?.catalog_service_id ?? ""));
                  if (service) {
                    applyPartnerAssignHourlyFromCatalog(
                      service,
                      partnerAssignPresetId || job?.catalog_pricing_preset_id,
                    );
                  }
                }}
                className={cn(
                  "inline-flex min-h-9 min-w-0 flex-1 shrink items-center justify-center rounded-full border-[1.5px] px-2 py-2 text-xs font-bold transition-colors",
                  partnerAssignRateType === "hourly"
                    ? "border-[#7c3aed] bg-[#f5f3ff] text-[#5b21b6] dark:border-[#8b5cf6] dark:bg-[#2a2148] dark:text-[#c4b5fd]"
                    : "border-border-light bg-card text-text-tertiary hover:border-[#7c3aed]/60 hover:text-text-primary",
                )}
              >
                Hourly
              </button>
            </div>
            {partnerAssignRateType === "hourly" ? (
              <div className={cn("space-y-2", loadingJobTypeCatalog && "opacity-70 pointer-events-none")}>
                <ServiceCatalogSelect
                  label="Service"
                  emptyOptionLabel="Select service…"
                  compactOptionLabels
                  catalog={catalogServicesJobType}
                  value={partnerAssignServiceId}
                  onChange={(_id, service) => {
                    if (!service) {
                      setPartnerAssignServiceId("");
                      setPartnerAssignPresetId("");
                      setPartnerAssignClientHourlyRate("");
                      setPartnerAssignPartnerHourlyRate("");
                      return;
                    }
                    applyPartnerAssignHourlyFromCatalog(service);
                  }}
                />
                {partnerAssignHourlyPresetOptions.length > 0 ? (
                  <Select
                    label="Price band"
                    value={partnerAssignPresetId}
                    onChange={(e) => {
                      const id = e.target.value;
                      if (!partnerAssignService) {
                        setPartnerAssignPresetId(id);
                        return;
                      }
                      applyPartnerAssignHourlyFromCatalog(partnerAssignService, id);
                    }}
                    options={[
                      { value: "", label: "Default" },
                      ...partnerAssignHourlyPresetOptions.map((p) => ({
                        value: p.id,
                        label: p.label,
                      })),
                    ]}
                  />
                ) : null}
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <label className="flex flex-col gap-1 text-xs text-text-secondary">
                    <span>Client rate £/h</span>
                    <Input
                      type="number"
                      min={0}
                      step="0.01"
                      value={partnerAssignClientHourlyRate}
                      onChange={(e) => setPartnerAssignClientHourlyRate(e.target.value)}
                      className="h-9"
                    />
                  </label>
                  <label className="flex flex-col gap-1 text-xs text-text-secondary">
                    <span>Partner rate £/h</span>
                    <Input
                      type="number"
                      min={0}
                      step="0.01"
                      value={partnerAssignPartnerHourlyRate}
                      onChange={(e) => setPartnerAssignPartnerHourlyRate(e.target.value)}
                      className="h-9"
                    />
                  </label>
                  <label className="flex flex-col gap-1 text-xs text-text-secondary">
                    <span>Min hours</span>
                    <Input
                      type="number"
                      min={0.5}
                      step="0.5"
                      value={partnerAssignBilledHours}
                      onChange={(e) => setPartnerAssignBilledHours(e.target.value)}
                      className="h-9"
                    />
                  </label>
                </div>
                {partnerAssignHourlyPreview ? (
                  <div className="grid grid-cols-3 gap-2 rounded-lg border border-border-light bg-surface-hover/40 px-2.5 py-2">
                    <div>
                      <p className="text-[10px] font-semibold uppercase tracking-wide text-text-tertiary">Client</p>
                      <p className="text-sm font-semibold tabular-nums text-text-primary">
                        {formatCurrency(partnerAssignHourlyPreview.clientTotal)}
                      </p>
                      <p className="text-[10px] text-text-tertiary tabular-nums">
                        {partnerAssignHourlyPreview.billedHours}h × {formatCurrency(Math.max(0, Number(partnerAssignClientHourlyRate) || 0))}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] font-semibold uppercase tracking-wide text-text-tertiary">Partner</p>
                      <p className="text-sm font-semibold tabular-nums text-text-primary">
                        {formatCurrency(partnerAssignHourlyPreview.partnerTotal)}
                      </p>
                      <p className="text-[10px] text-text-tertiary tabular-nums">
                        {partnerAssignHourlyPreview.billedHours}h × {formatCurrency(Math.max(0, Number(partnerAssignPartnerHourlyRate) || 0))}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] font-semibold uppercase tracking-wide text-text-tertiary">Margin</p>
                      <p
                        className={cn(
                          "text-sm font-semibold tabular-nums",
                          partnerAssignHourlyPreview.clientTotal - partnerAssignHourlyPreview.partnerTotal >= 0
                            ? "text-emerald-600 dark:text-emerald-400"
                            : "text-red-600 dark:text-red-400",
                        )}
                      >
                        {formatCurrency(
                          partnerAssignHourlyPreview.clientTotal - partnerAssignHourlyPreview.partnerTotal,
                        )}
                      </p>
                      <p
                        className={cn(
                          "text-[10px] font-medium tabular-nums",
                          partnerAssignHourlyPreview.clientTotal > 0 &&
                            ((partnerAssignHourlyPreview.clientTotal - partnerAssignHourlyPreview.partnerTotal) /
                              partnerAssignHourlyPreview.clientTotal) *
                              100 >=
                              20
                            ? "text-emerald-600 dark:text-emerald-400"
                            : "text-amber-600 dark:text-amber-400",
                        )}
                      >
                        {partnerAssignHourlyPreview.clientTotal > 0
                          ? `${Math.round(
                              ((partnerAssignHourlyPreview.clientTotal - partnerAssignHourlyPreview.partnerTotal) /
                                partnerAssignHourlyPreview.clientTotal) *
                                1000,
                            ) / 10}%`
                          : "—"}
                      </p>
                    </div>
                  </div>
                ) : null}
              </div>
            ) : (
              <div className="space-y-2">
                {partnerAssignFixedPresetOptions.length > 0 ? (
                  <Select
                    label="Rate"
                    value={partnerAssignPresetId}
                    onChange={(e) => {
                      const id = e.target.value;
                      setPartnerAssignPresetId(id);
                      const band = partnerAssignFixedPresetOptions.find((b) => b.id === id);
                      if (band) {
                        if (Number(band.fixed_price) > 0) setPartnerAssignFixedClientPrice(String(band.fixed_price));
                        if (Number(band.partner_cost) > 0) setPartnerAssignFixedCost(String(band.partner_cost));
                      }
                    }}
                    options={[
                      { value: "", label: "Custom fixed price" },
                      ...partnerAssignFixedPresetOptions.map((b) => ({ value: b.id, label: b.label })),
                    ]}
                  />
                ) : null}
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <label className="flex flex-col gap-1 text-xs text-text-secondary">
                    <span>Client price £</span>
                    <Input
                      type="number"
                      min={0}
                      step="0.01"
                      value={partnerAssignFixedClientPrice}
                      onChange={(e) => setPartnerAssignFixedClientPrice(e.target.value)}
                      className="h-9"
                    />
                  </label>
                  <label className="flex flex-col gap-1 text-xs text-text-secondary">
                    <span>Partner cost £</span>
                    <Input
                      type="number"
                      min={0}
                      step="0.01"
                      value={partnerAssignFixedCost}
                      onChange={(e) => setPartnerAssignFixedCost(e.target.value)}
                      className="h-9"
                    />
                  </label>
                </div>
                {Math.max(0, Number(partnerAssignFixedClientPrice) || 0) > 0 ||
                Math.max(0, Number(partnerAssignFixedCost) || 0) > 0 ? (
                  <div className="grid grid-cols-3 gap-2 rounded-lg border border-border-light bg-surface-hover/40 px-2.5 py-2">
                    <div>
                      <p className="text-[10px] font-semibold uppercase tracking-wide text-text-tertiary">Client</p>
                      <p className="text-sm font-semibold tabular-nums text-text-primary">
                        {formatCurrency(Math.max(0, Number(partnerAssignFixedClientPrice) || 0))}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] font-semibold uppercase tracking-wide text-text-tertiary">Partner</p>
                      <p className="text-sm font-semibold tabular-nums text-text-primary">
                        {formatCurrency(Math.max(0, Number(partnerAssignFixedCost) || 0))}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] font-semibold uppercase tracking-wide text-text-tertiary">Margin</p>
                      {(() => {
                        const client = Math.max(0, Number(partnerAssignFixedClientPrice) || 0);
                        const partner = Math.max(0, Number(partnerAssignFixedCost) || 0);
                        const margin = client - partner;
                        const pct = client > 0 ? Math.round((margin / client) * 1000) / 10 : 0;
                        return (
                          <>
                            <p
                              className={cn(
                                "text-sm font-semibold tabular-nums",
                                margin >= 0
                                  ? "text-emerald-600 dark:text-emerald-400"
                                  : "text-red-600 dark:text-red-400",
                              )}
                            >
                              {formatCurrency(margin)}
                            </p>
                            <p
                              className={cn(
                                "text-[10px] font-medium tabular-nums",
                                pct >= 20
                                  ? "text-emerald-600 dark:text-emerald-400"
                                  : "text-amber-600 dark:text-amber-400",
                              )}
                            >
                              {client > 0 ? `${pct}%` : "—"}
                            </p>
                          </>
                        );
                      })()}
                    </div>
                  </div>
                ) : null}
              </div>
            )}
            <div className="space-y-2.5 rounded-lg border border-border-light bg-surface-hover/30 p-2.5">
              {partnerAssignShowCashExtras ||
              Number(partnerAssignExtraInputs.extra) > 0 ||
              Number(partnerAssignExtraInputs.materials) > 0 ? (
                <div className="grid grid-cols-2 gap-2">
                  {([
                    { key: "extra", label: "Extra labour" },
                    { key: "materials", label: "Materials" },
                  ] as const).map((row) => (
                    <label key={row.key} className="flex flex-col gap-1 text-xs text-text-secondary">
                      <span>{row.label}</span>
                      <Input
                        type="number"
                        min={0}
                        step="0.01"
                        value={partnerAssignExtraInputs[row.key]}
                        onChange={(e) =>
                          setPartnerAssignExtraInputs((prev) => ({
                            ...prev,
                            [row.key]: e.target.value,
                          }))
                        }
                        className="h-8 text-xs"
                        placeholder="Optional"
                      />
                    </label>
                  ))}
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setPartnerAssignShowCashExtras(true)}
                  className="text-[11px] font-medium text-text-tertiary hover:text-text-secondary"
                >
                  + Extra labour or materials
                </button>
              )}
              <div
                className={cn(
                  "grid grid-cols-2 gap-2",
                  (partnerAssignShowCashExtras ||
                    Number(partnerAssignExtraInputs.extra) > 0 ||
                    Number(partnerAssignExtraInputs.materials) > 0) &&
                    "border-t border-border-light pt-2.5",
                )}
              >
                {([
                  { key: "ccz", label: "Congestion charge", fee: accessFees.cczFeeGbp },
                  { key: "parking", label: "Parking", fee: accessFees.parkingFeeGbp },
                ] as const).map((row) => {
                  const active = Number(partnerAssignExtraInputs[row.key]) > 0;
                  return (
                    <button
                      key={row.key}
                      type="button"
                      onClick={() =>
                        setPartnerAssignExtraInputs((prev) => ({
                          ...prev,
                          [row.key]: active ? "" : String(row.fee),
                        }))
                      }
                      aria-pressed={active}
                      className={cn(
                        "flex items-center justify-between gap-2 rounded-md border px-2.5 py-1.5 text-left text-xs transition-colors",
                        active
                          ? "border-success bg-success-light text-success dark:border-emerald-500/50 dark:bg-emerald-950/30 dark:text-emerald-200"
                          : "border-border-light bg-card text-text-secondary hover:border-primary/30",
                      )}
                    >
                      <div className="min-w-0">
                        <p className="font-medium leading-tight">{row.label}</p>
                        <p className="text-[10px] leading-tight opacity-80 tabular-nums">
                          {active ? `+${formatCurrency(row.fee)}` : `${formatCurrency(row.fee)} fee`}
                        </p>
                      </div>
                      <span
                        className={cn(
                          "flex-shrink-0 h-5 w-9 rounded-full border p-0.5 transition-colors",
                          active ? "border-success bg-success" : "border-border bg-border-light",
                        )}
                      >
                        <span
                          className={cn(
                            "block h-3.5 w-3.5 rounded-full bg-white shadow-sm transition-transform",
                            active && "translate-x-3.5",
                          )}
                        />
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
            <p className="text-right text-sm font-semibold text-text-primary">Partner total: {formatCurrency(partnerAssignTotal)}</p>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => { setPartnerModalOpen(false); setPartnerPickerOpen(false); }}
              disabled={savingPartner}
            >
              Cancel
            </Button>
            <Button
              size="sm"
              variant="primary"
              loading={savingPartner || loadingPartners}
              disabled={!partnerAssignCanConfirm}
              className="w-full rounded-lg py-2.5 font-semibold disabled:opacity-50"
              onClick={async () => {
                const selected = partners.find((p) => p.id === selectedPartnerId);
                setSavingPartner(true);
                try {
                  const extrasCombined = partnerAssignExtrasTotal;
                  const materialsExtra = partnerAssignMaterialsTotal;
                  const partnerPatch: Partial<Job> = {
                    partner_id: selectedPartnerId || null,
                    partner_name: selectedPartnerId
                      ? (selected?.company_name?.trim() || selected?.contact_name || null)
                      : null,
                    partner_ids: selectedPartnerId ? [selectedPartnerId] : [],
                  };
                  if (selectedPartnerId) {
                    if (partnerAssignRateType === "hourly" && partnerAssignService) {
                      const billedHours = Math.max(0.5, Number(partnerAssignBilledHours) || 0);
                      const clientRate = Math.max(0, Number(partnerAssignClientHourlyRate) || 0);
                      const partnerRate = Math.max(0, Number(partnerAssignPartnerHourlyRate) || 0);
                      const hourlyTotals = partnerAssignHourlyPreview;
                      const titleOut =
                        normalizeTypeOfWork(partnerAssignService.name) || partnerAssignService.name;
                      partnerPatch.job_type = "hourly";
                      partnerPatch.rate_basis = null;
                      partnerPatch.catalog_service_id = partnerAssignService.id;
                      partnerPatch.catalog_pricing_preset_id = partnerAssignPresetId || null;
                      partnerPatch.title = titleOut;
                      partnerPatch.hourly_client_rate = clientRate;
                      partnerPatch.hourly_partner_rate = partnerRate;
                      partnerPatch.billed_hours = billedHours;
                      if (hourlyTotals) {
                        partnerPatch.client_price = hourlyTotals.clientTotal;
                        partnerPatch.partner_cost = hourlyTotals.partnerTotal;
                      }
                      const deposit = Math.max(0, Number(job.customer_deposit) || 0);
                      const extrasAmount = Math.max(0, Number(job.extras_amount) || 0);
                      partnerPatch.customer_final_payment = Math.round(
                        Math.max(0, (hourlyTotals?.clientTotal ?? 0) + extrasAmount - deposit) * 100,
                      ) / 100;
                    } else {
                      partnerPatch.job_type = "fixed";
                      // O band fixed escolhido vira o acordo gravado: Half Day
                      // e Daily Rate são o que o parceiro lê no email/portal.
                      const fixedBand = partnerAssignFixedPresetOptions.find(
                        (b) => b.id === partnerAssignPresetId,
                      );
                      partnerPatch.catalog_pricing_preset_id = fixedBand ? fixedBand.id : null;
                      partnerPatch.rate_basis = fixedBand
                        ? /half\s*day/i.test(fixedBand.label)
                          ? "half_day"
                          : /daily|day\s*rate/i.test(fixedBand.label)
                            ? "daily"
                            : "fixed"
                        : null;
                      partnerPatch.partner_cost = partnerAssignBaseCost;
                      const clientPrice = Math.round(Math.max(0, Number(partnerAssignFixedClientPrice) || 0) * 100) / 100;
                      partnerPatch.client_price = clientPrice;
                      partnerPatch.hourly_client_rate = null;
                      partnerPatch.hourly_partner_rate = null;
                      partnerPatch.billed_hours = null;
                      const deposit = Math.max(0, Number(job.customer_deposit) || 0);
                      const extrasAmount = Math.max(0, Number(job.extras_amount) || 0);
                      partnerPatch.customer_final_payment =
                        Math.round(Math.max(0, clientPrice + extrasAmount - deposit) * 100) / 100;
                    }
                    partnerPatch.partner_cost = Math.round((Number(partnerPatch.partner_cost ?? 0) + extrasCombined) * 100) / 100;
                    partnerPatch.partner_extras_amount = extrasCombined;
                    partnerPatch.materials_cost = materialsExtra;
                    partnerPatch.partner_agreed_value = Math.round((Number(partnerPatch.partner_cost ?? 0) + materialsExtra) * 100) / 100;
                  }
                  if (selectedPartnerId) {
                    // Data e chegada confirmadas aqui: se mudaram, o job card muda junto.
                    const agendaPatch = buildSchedulePatchForInputs(
                      { ...job, partner_id: selectedPartnerId } as Job,
                      paDate,
                      paTime,
                      paWindowMins,
                      isOneOffScheduleUi ? "" : paFinish,
                      { oneOff: isOneOffScheduleUi },
                    );
                    if (!agendaPatch) return;
                    const AGENDA = ["scheduled_date", "scheduled_start_at", "scheduled_end_at", "scheduled_finish_date"] as const;
                    for (const k of AGENDA) {
                      if (k in agendaPatch && (agendaPatch[k] ?? null) !== (job[k] ?? null)) {
                        (partnerPatch as Record<string, unknown>)[k] = agendaPatch[k] ?? null;
                      }
                    }
                    Object.assign(partnerPatch, partnerAssignStatusPatch(job.status));
                  }
                  if (
                    !selectedPartnerId &&
                    JOB_STATUSES_UNASSIGN_WHEN_PARTNER_CLEARED.includes(job.status)
                  ) {
                    partnerPatch.status = "unassigned";
                  }
                  const prevPartnerId = job.partner_id ?? null;
                  const savedJob = await handleJobUpdate(job.id, partnerPatch);
                  if (!selectedPartnerId && savedJob) {
                    toast.success(
                      partnerPatch.status === "unassigned"
                        ? "Partner removed. Job is back to Unassigned."
                        : "Partner removed.",
                    );
                  }
                  if (selectedPartnerId && savedJob) {
                    setScheduleDate(paDate.trim());
                    setScheduleTime(paTime.trim());
                    setScheduleWindowMins(paWindowMins.trim());
                    setScheduleExpectedFinishDate(isOneOffScheduleUi ? "" : paFinish.trim());
                  }
                  if (selectedPartnerId) {
                    setPartnerExtrasUiValue(extrasCombined);
                    setPartnerExtraBreakdownUi({
                      extra: partnerAssignExtraBreakdown.extra,
                      ccz: partnerAssignExtraBreakdown.ccz,
                      parking: partnerAssignExtraBreakdown.parking,
                    });
                    toast.success(`${selected?.company_name?.trim() || selected?.contact_name || "Partner"} assigned · ${formatCurrency(partnerAssignTotal)} partner cost`);
                    // Fire Zendesk notify only when handleJobUpdate didn't
                    // already fire it. handleJobUpdate fires kind="assigned"
                    // on a FRESH partner change; on same-partner re-confirm
                    // it stays silent, so we fire here to honour the operator's
                    // explicit "Assign & confirm" intent (re-deliver the
                    // Job booked side conv).
                    // Without this guard the partner gets the "Job booked"
                    // email twice on every partner change.
                    if (selectedPartnerId === prevPartnerId) {
                      void notifyPartnerJobChange({
                        jobId: job.id,
                        jobReference: job.reference,
                        kind: "assigned",
                        skipPush: true,
                        silent: true,
                      });
                    }
                  }
                  setPartnerModalOpen(false);
                } finally {
                  setSavingPartner(false);
                }
              }}
            >
              {partnerAssignIsUnassign ? "Unassign Partner" : "Assign & Confirm"}
            </Button>
          </div>
        </div>
      </Modal>

      <Modal
        open={quickRescheduleOpen}
        onClose={() => {
          if (!quickRescheduleSaving) setQuickRescheduleOpen(false);
        }}
        title="Reschedule"
        subtitle={job.reference}
        size="md"
      >
        <div className="space-y-4 p-4">
          <p className="text-xs text-text-tertiary leading-snug">
            Confirm the visit date, assigned partner, service (type of work), and labour amounts. Saving updates the job, linked invoices, and self-bill where applicable; the partner is notified on the usual rules (assignment vs reschedule).
          </p>
          {job.job_type === "hourly" ? (
            <p className="rounded-md border border-amber-500/25 bg-amber-500/8 px-2.5 py-1.5 text-[11px] text-amber-900 dark:text-amber-200">
              Hourly job: client and partner totals below should match your billed labour; adjust in Finance after if timers override these.
            </p>
          ) : null}
          <label className="flex cursor-pointer select-none items-start gap-2.5 rounded-lg border border-border-light bg-surface-hover px-3 py-2.5">
            <input
              type="checkbox"
              className="mt-0.5 h-3.5 w-3.5 accent-primary"
              checked={qrSemData}
              disabled={quickRescheduleSaving}
              onChange={(e) => {
                setQrSemData(e.target.checked);
                if (e.target.checked) {
                  setQrPartnerId("");
                  setQrNotify(false);
                }
              }}
            />
            <span className="min-w-0">
              <span className="block text-sm font-medium text-text-primary">Date to be confirmed</span>
              <span className="block text-xs leading-snug text-text-tertiary">
                The customer will tell us the new day. The job leaves the schedule (no date, no partner) and stays in Action required as <strong>Date TBC</strong>.
              </span>
            </span>
          </label>
          <div className={cn("grid grid-cols-1 gap-3 sm:grid-cols-2", qrSemData && "hidden")}>
            {isOneOffScheduleUi ? (
              <div
                className={cn(
                  "flex min-w-0 flex-col gap-2 sm:col-span-2 sm:flex-row sm:items-end sm:gap-3",
                  quickRescheduleSaving && "pointer-events-none opacity-60",
                )}
              >
                <div className="w-full shrink-0 sm:w-[9.5rem]">
                  <label className="mb-1.5 block text-xs font-medium text-text-secondary">Start Date *</label>
                  <Input
                    type="date"
                    className="h-10 w-full"
                    value={qrDate}
                    disabled={quickRescheduleSaving}
                    onChange={(e) => {
                      const v = e.target.value;
                      setQrDate(v);
                      if (isRecurringSeriesJob && qrExpectedFinish.trim() && v && qrExpectedFinish < v) {
                        setQrExpectedFinish(v);
                      }
                    }}
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <ArrivalSlotPicker
                    rowLayout
                    arrivalFrom={qrTime}
                    arrivalWindowMins={qrWindowMins}
                    onPick={(from, mins) => {
                      setQrTime(from);
                      setQrWindowMins(mins);
                    }}
                  />
                </div>
              </div>
            ) : (
              <div>
                <label className="mb-1 block text-xs font-medium text-text-secondary">Arrival Date *</label>
                <Input
                  type="date"
                  className="h-10"
                  value={qrDate}
                  disabled={quickRescheduleSaving}
                  onChange={(e) => {
                    const v = e.target.value;
                    setQrDate(v);
                    if (isRecurringSeriesJob && qrExpectedFinish.trim() && v && qrExpectedFinish < v) {
                      setQrExpectedFinish(v);
                    }
                  }}
                />
              </div>
            )}
            {isOneOffScheduleUi ? (
              <div className="sm:col-span-2">
                {(() => {
                  const preview = jobModalClientArrivalPreview(qrDate, qrTime, qrWindowMins, {
                    useArrivalSlots: isOneOffScheduleUi,
                  });
                  return preview ? (
                    <p className="text-[11px] font-medium text-text-secondary">{preview}</p>
                  ) : null;
                })()}
              </div>
            ) : (
              <>
                <div>
                  <TimeSelect
                    label="Arrival time"
                    value={qrTime}
                    disabled={quickRescheduleSaving}
                    onChange={(v) => setQrTime(v)}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-text-secondary">Window</label>
                  <Select
                    className="h-10"
                    value={qrWindowMins}
                    disabled={quickRescheduleSaving}
                    onChange={(e) => setQrWindowMins(e.target.value)}
                    options={[...ARRIVAL_WINDOW_OPTIONS]}
                  />
                </div>
              </>
            )}
            {!isOneOffScheduleUi ? (
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-text-secondary">
                  Expected Finish Date{qrDate.trim() ? <span className="text-red-600"> *</span> : null}
                </label>
                <Input
                  type="date"
                  className="h-10"
                  value={qrExpectedFinish}
                  min={isRecurringSeriesJob && qrDate.trim() ? qrDate.trim() : undefined}
                  disabled={quickRescheduleSaving || (isRecurringSeriesJob && !qrDate.trim())}
                  title={
                    isRecurringSeriesJob && !qrDate.trim()
                      ? "Set the arrival date first"
                      : isRecurringSeriesJob && qrDate.trim()
                        ? `On or after ${qrDate.trim()}`
                        : undefined
                  }
                  onChange={(e) => {
                    const min = isRecurringSeriesJob ? qrDate.trim() : "";
                    const v = e.target.value;
                    if (min && v && v < min) return;
                    setQrExpectedFinish(v);
                  }}
                />
              </div>
            ) : null}
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-text-secondary">Partner</label>
            <select
              className="h-10 w-full rounded-lg border border-border-light bg-surface px-3 text-sm"
              value={qrPartnerId}
              disabled={quickRescheduleSaving || loadingPartners || qrSemData}
              onChange={(e) => setQrPartnerId(e.target.value)}
            >
              <option value="">— No Partner —</option>
              {partners.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.company_name?.trim() || p.contact_name} · {formatPartnerPrimaryTradeLabel(p, catalogServicesJobType)}
                </option>
              ))}
            </select>
          </div>
          <div className={cn(loadingJobTypeCatalog && "pointer-events-none opacity-60")}>
            <ServiceCatalogSelect
              label="Type Of Work (Services)"
              emptyOptionLabel="Keep current / not linked to catalog"
              catalog={catalogServicesJobType}
              value={qrCatalogServiceId}
              disabled={quickRescheduleSaving}
              compactOptionLabels
              onChange={(id) => setQrCatalogServiceId(id)}
            />
          </div>
          <p className="text-[11px] text-text-tertiary">
            Price is changed on the Finance summary pencil, or when assigning the partner.
          </p>
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border-light pt-2">
            <label className="flex cursor-pointer select-none items-center gap-2 text-xs text-text-secondary">
              <input
                type="checkbox"
                className="h-3.5 w-3.5 accent-primary"
                checked={qrNotify}
                disabled={quickRescheduleSaving}
                onChange={(e) => setQrNotify(e.target.checked)}
              />
              Notify customer &amp; partner
            </label>
            <div className="flex gap-2">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={quickRescheduleSaving}
                onClick={() => setQuickRescheduleOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                size="sm"
                loading={quickRescheduleSaving}
                onClick={() => void confirmQuickReschedule()}
              >
                Confirm &amp; Update
              </Button>
            </div>
          </div>
        </div>
      </Modal>

      {/* mig 158: scope picker for recurring-job edits. */}
      <RecurringEditScopeDialog
        open={!!recurringScopePending}
        onClose={() => setRecurringScopePending(null)}
        actionLabel={recurringScopePending?.actionLabel ?? "change"}
        sequenceIndex={recurringScopePending?.sequenceIndex ?? null}
        onConfirm={async (scope: RecurrenceEditScope) => {
          if (!recurringScopePending) return;
          const before = job;
          const patch = recurringScopePending.patch;
          try {
            const { updated, detached } = await applyEditScope(
              recurringScopePending.jobId,
              patch,
              scope,
            );
            const note = scope === "this_only"
              ? "Visit detached and updated"
              : scope === "this_and_following"
                ? `Updated ${updated} visits (this + following)`
                : `Updated ${updated} visits across the series`;
            toast.success(detached ? `${note} (detached)` : note);
            setRecurringScopePending(null);
            // Refresh from the canonical handler so derived state stays in sync.
            // Empty patch skips partner notify — fire reschedule/assign email here.
            const refreshed = await handleJobUpdate(recurringScopePending.jobId, {}, { silent: true });
            if (refreshed?.partner_id && before) {
              const SCHEDULE_KEYS = [
                "scheduled_date",
                "scheduled_start_at",
                "scheduled_end_at",
                "scheduled_finish_date",
              ] as const;
              const partnerChanged = (before.partner_id ?? null) !== (refreshed.partner_id ?? null);
              const scheduleChanged = SCHEDULE_KEYS.some(
                (k) => k in patch && (before[k] ?? null) !== (refreshed[k] ?? null),
              );
              if (recurringScopePending.notify === false) {
                /* remarcação silenciosa: escolha explícita no modal */
              } else if (partnerChanged) {
                notifyAssignedPartnerAboutJob({
                  partnerId: refreshed.partner_id,
                  job: refreshed,
                  kind: "job_assigned",
                });
                void notifyPartnerJobChange({
                  jobId: refreshed.id,
                  jobReference: refreshed.reference,
                  kind: "assigned",
                  skipPush: true,
                });
              } else if (scheduleChanged) {
                notifyAssignedPartnerAboutJob({
                  partnerId: refreshed.partner_id,
                  job: refreshed,
                  kind: "job_updated",
                });
                void notifyPartnerJobChange({
                  jobId: refreshed.id,
                  jobReference: refreshed.reference,
                  kind: "rescheduled",
                  oldDateLine: formatJobScheduleLine(before) || "Previously scheduled",
                  oldTimeLine: null,
                  newDateLine: formatJobScheduleLine(refreshed) || "New schedule",
                  newTimeLine: null,
                  skipPush: true,
                });
                void notifyClientReschedule({
                  jobId: refreshed.id,
                  oldDateLine: formatJobScheduleLine(before) || "Previously scheduled",
                  newDateLine: formatJobScheduleLine(refreshed) || "New schedule",
                });
              }
            }
          } catch (e) {
            toast.error(e instanceof Error ? e.message : "Failed to apply change");
          }
        }}
      />

      <RequestPaymentPercentModal
        open={requestPaymentModalOpen}
        onClose={() => setRequestPaymentModalOpen(false)}
        invoice={primaryInvoiceForBadge ?? null}
        recipientEmail={financeBillingContact?.documentEmail ?? null}
        billingModeLabel={
          financeBillingContact?.mode === "account"
            ? "This account"
            : financeBillingContact?.mode === "end_client"
              ? "End customer"
              : undefined
        }
        loading={sendingInvoiceEmail}
        initialPercent={requestPaymentInitialPercent}
        onConfirm={(pct) => void handleSendJobInvoiceEmail(pct)}
        onCopyLink={(pct) => {
          const inv = primaryInvoiceForBadge ?? jobInvoices[0];
          if (!inv?.reference) {
            toast.error("No invoice linked to this job yet.");
            return;
          }
          void copyInvoicePayLink(inv.reference, pct < 100 ? pct : undefined);
          setRequestPaymentModalOpen(false);
        }}
      />
    </PageTransition>
  );
}
