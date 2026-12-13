"use client";

import { AtendimentoLateral } from "@/app/(dashboard)/inbox/painel-lateral";
import { INBOX_E_CRM_NO_AR } from "@/lib/modulos-pausados";
import { cn } from "@/lib/utils";
import { useSidebar } from "@/hooks/use-sidebar";
import { useProfile } from "@/hooks/use-profile";
import { Avatar } from "@/components/ui/avatar";
import { motion, AnimatePresence } from "framer-motion";
import { Sun, X, Check, Minus } from "lucide-react";
import { ClockCounterClockwise, List, MagnifyingGlass, SignOut, Sparkle } from "@phosphor-icons/react";
import type { Style } from "@/hooks/use-theme";
import { NotificationsMenu } from "@/components/layout/notifications-menu";
import { Badge } from "@/components/ui/badge";
import { jobStatusBadgeVariant, jobStatusLabel } from "@/lib/job-status-ui";
import Link from "next/link";
import { useTheme } from "@/hooks/use-theme";
import { useState, useEffect, useRef, useCallback, type RefObject } from "react";
import { useRouter, usePathname } from "next/navigation";
import { getSupabase } from "@/services/base";

// ── Global Search ────────────────────────────────────────────────────────────

/** "52054" ou "#52054" vira o número do ticket; qualquer outra coisa, null. */
export function zendeskTicketDaBusca(q: string): string | null {
  const m = q.trim().match(/^#?(\d{4,9})$/);
  return m ? m[1] : null;
}

type SearchResult = {
  id: string;
  type: "job" | "quote" | "request";
  title: string;
  subtitle: string;
  href: string;
  /** Raw status for jobs — shown as a badge on the result row. */
  status?: string;
};

function GlobalSearch() {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const mobileInputRef = useRef<HTMLInputElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const router = useRouter();
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const search = useCallback(async (q: string) => {
    if (q.trim().length < 2) { setResults([]); setLoading(false); return; }
    setLoading(true);
    try {
      const supabase = getSupabase();
      const term = `%${q.trim()}%`;
      // Número de ticket do Zendesk (com ou sem #): acha o que está ligado a ele.
      const ticket = zendeskTicketDaBusca(q);
      const porTicket = ticket ? `,external_ref.eq.${ticket}` : "";
      const jobOr = `reference.ilike.${term},title.ilike.${term},client_name.ilike.${term},property_address.ilike.${term}${porTicket}`;
      const quoteOr = `reference.ilike.${term},title.ilike.${term},client_name.ilike.${term},property_address.ilike.${term},postcode.ilike.${term}${porTicket}`;
      const requestOr = `reference.ilike.${term},client_name.ilike.${term},property_address.ilike.${term},postcode.ilike.${term},service_type.ilike.${term},description.ilike.${term}${porTicket}`;
      const [{ data: jobs }, { data: quotes }, { data: requests }] = await Promise.all([
        supabase
          .from("jobs")
          .select("id, reference, title, client_name, status, property_address, external_ref")
          .or(jobOr)
          .is("deleted_at", null)
          .limit(5),
        supabase
          .from("quotes")
          .select("id, reference, title, client_name, status, property_address, postcode, external_ref")
          .or(quoteOr)
          .is("deleted_at", null)
          .limit(5),
        supabase
          .from("service_requests")
          .select("id, reference, client_name, status, property_address, postcode, service_type, description, external_ref")
          .or(requestOr)
          .is("deleted_at", null)
          .limit(5),
      ]);
      type RowBase = { id: string; reference: string; client_name: string; status: string; external_ref?: string | null };
      type JobRow = RowBase & { title: string; property_address?: string | null };
      type QuoteRow = RowBase & { title: string; property_address?: string | null; postcode?: string | null };
      type RequestRow = RowBase & {
        property_address?: string | null;
        postcode?: string | null;
        service_type?: string | null;
        description?: string | null;
      };
      const addrLine = (property_address?: string | null, postcode?: string | null) => {
        const a = (property_address ?? "").trim();
        const p = (postcode ?? "").trim();
        if (a && p) return `${a} · ${p}`;
        return a || p || "";
      };
      const viaTicket = (ref?: string | null) => (ticket && String(ref ?? "") === ticket ? `Zendesk #${ticket}` : null);
      const mapped: SearchResult[] = [
        ...((jobs ?? []) as JobRow[]).map((j) => ({
          id: j.id,
          type: "job" as const,
          title: `${j.reference} – ${j.title}`,
          subtitle: [viaTicket(j.external_ref), j.client_name, addrLine(j.property_address, null) || null].filter(Boolean).join(" · "),
          href: `/jobs/${j.id}`,
          status: j.status,
        })),
        ...((quotes ?? []) as QuoteRow[]).map((q2) => ({
          id: q2.id, type: "quote" as const,
          title: `${q2.reference} – ${q2.title}`,
          subtitle: [viaTicket(q2.external_ref), q2.client_name, addrLine(q2.property_address, q2.postcode) || null, q2.status].filter(Boolean).join(" · "),
          href: `/quotes?quoteId=${q2.id}`,
        })),
        ...((requests ?? []) as RequestRow[]).map((r) => ({
          id: r.id, type: "request" as const,
          title: `${r.reference} – ${(r.service_type ?? "").trim() || "Request"}`,
          subtitle: [viaTicket(r.external_ref), r.client_name, addrLine(r.property_address, r.postcode) || null, r.status].filter(Boolean).join(" · "),
          href: `/requests?requestId=${r.id}`,
        })),
      ];
      setResults(mapped);
    } catch {
      setResults([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (query.trim().length < 2) { setResults([]); return; }
    debounceRef.current = setTimeout(() => search(query), 280);
    return () => { if (debounceRef.current) clearTimeout(debounceRef.current); };
  }, [query, search]);

  // Close on outside click
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  // ⌘K shortcut
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        if (window.matchMedia("(min-width: 768px)").matches) {
          inputRef.current?.focus();
          setOpen(true);
        } else {
          setMobileOpen(true);
          setTimeout(() => mobileInputRef.current?.focus(), 50);
        }
      }
      if (e.key === "Escape") {
        setOpen(false);
        setMobileOpen(false);
        inputRef.current?.blur();
        mobileInputRef.current?.blur();
      }
    };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, []);

  useEffect(() => {
    if (!mobileOpen) return;
    const t = setTimeout(() => mobileInputRef.current?.focus(), 50);
    return () => clearTimeout(t);
  }, [mobileOpen]);

  const typeIcon = (type: SearchResult["type"]) => {
    const colors: Record<SearchResult["type"], string> = {
      job: "bg-primary/20 text-primary",
      quote: "bg-emerald-400/20 text-emerald-500",
      request: "bg-amber-400/20 text-amber-500",
    };
    const labels: Record<SearchResult["type"], string> = { job: "J", quote: "Q", request: "R" };
    return (
      <span className={`text-[10px] font-bold ${colors[type]}`}>
        {labels[type]}
      </span>
    );
  };

  const typeLabel = (type: SearchResult["type"]) =>
    type === "job" ? "Job" : type === "quote" ? "Quote" : "Request";

  const closeSearch = () => {
    setOpen(false);
    setMobileOpen(false);
  };

  const pickResult = (href: string) => {
    closeSearch();
    setQuery("");
    router.push(href);
  };

  const resultsBody =
    query.trim().length < 2 ? null : loading ? (
      <div className="px-4 py-6 text-sm text-text-tertiary text-center">Searching…</div>
    ) : results.length === 0 ? (
      <div className="px-4 py-6 text-sm text-text-tertiary text-center">
        No results for <strong>&quot;{query}&quot;</strong>
      </div>
    ) : (
      <ul className="max-h-[min(60vh,20rem)] divide-y divide-border-light overflow-y-auto py-1">
        {results.map((r) => (
          <li key={`${r.type}-${r.id}`}>
            <button
              className="flex w-full items-center gap-3 px-3 py-2.5 text-left transition-colors hover:bg-surface-hover"
              onMouseDown={(e) => {
                e.preventDefault();
                pickResult(r.href);
              }}
            >
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-surface-tertiary">
                {typeIcon(r.type)}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-text-primary">{r.title}</p>
                {r.subtitle ? (
                  <p className="truncate text-[11px] text-text-tertiary">{r.subtitle}</p>
                ) : null}
              </div>
              <div className="flex shrink-0 flex-col items-end gap-1">
                {r.type === "job" && r.status ? (
                  <Badge variant={jobStatusBadgeVariant(r.status)} size="sm" className="h-5 text-[10px]">
                    {jobStatusLabel(r.status)}
                  </Badge>
                ) : null}
                <span className="rounded bg-surface-hover px-1.5 py-0.5 text-[10px] text-text-tertiary">
                  {typeLabel(r.type)}
                </span>
              </div>
            </button>
          </li>
        ))}
      </ul>
    );

  const searchInput = (ref: RefObject<HTMLInputElement | null>, autoFocus?: boolean) => (
    <div className="relative flex items-center">
      <MagnifyingGlass className="pointer-events-none absolute left-3 h-[13px] w-[13px] text-text-secondary" />
      <input
        ref={ref}
        autoFocus={autoFocus}
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setOpen(true);
        }}
        onFocus={() => {
          if (query.trim().length >= 2) setOpen(true);
        }}
        placeholder="Search"
        className="h-10 w-full rounded-lg border border-fx-line bg-surface pl-9 pr-10 text-[13px] text-text-primary shadow-sm placeholder:text-text-tertiary focus:border-text-tertiary focus:outline-none focus:ring-[3px] focus:ring-text-primary/10"
      />
      {query ? (
        <button
          type="button"
          onClick={() => {
            setQuery("");
            setResults([]);
            ref.current?.focus();
          }}
          className="absolute right-2.5 text-text-tertiary transition-colors hover:text-text-primary"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      ) : null}
    </div>
  );

  return (
    <>
      {/* Desktop */}
      <div ref={containerRef} className="relative hidden md:block">
        <div className="relative flex items-center">
          <MagnifyingGlass className="pointer-events-none absolute left-3 h-[13px] w-[13px] text-text-secondary" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setOpen(true);
            }}
            onFocus={() => {
              if (query.trim().length >= 2) setOpen(true);
            }}
            placeholder="Search"
            className="h-[27px] w-full max-w-96 rounded-lg border border-fx-line bg-surface-secondary pl-8 pr-16 text-[12px] text-text-primary placeholder:text-text-tertiary transition-all hover:border-fx-line-2 focus:border-text-tertiary focus:outline-none focus:ring-[3px] focus:ring-text-primary/10"
          />
          {query ? (
            <button
              type="button"
              onClick={() => {
                setQuery("");
                setResults([]);
                inputRef.current?.focus();
              }}
              className="absolute right-2.5 text-text-tertiary transition-colors hover:text-text-primary"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          ) : (
            <kbd className="absolute right-2 select-none rounded-sm border border-fx-line bg-fx-paper px-1 py-px font-mono text-[9px] text-text-tertiary">
              ⌘K
            </kbd>
          )}
        </div>

        {open && query.trim().length >= 2 ? (
          <div className="absolute left-0 top-full z-50 mt-1.5 w-[min(100vw-2rem,420px)] overflow-hidden rounded-xl border border-border bg-surface shadow-2xl">
            {resultsBody}
            <div className="flex items-center gap-3 border-t border-border-light px-3 py-1.5 text-[10px] text-text-tertiary">
              <span>
                <kbd className="rounded border border-border bg-surface-hover px-1">↵</kbd> open
              </span>
              <span>
                <kbd className="rounded border border-border bg-surface-hover px-1">Esc</kbd> close
              </span>
            </div>
          </div>
        ) : null}
      </div>

      {/* Mobile */}
      <button
        type="button"
        onClick={() => setMobileOpen(true)}
        className="flex h-[27px] w-[27px] items-center justify-center rounded-lg text-text-secondary transition-colors hover:bg-surface-tertiary md:hidden"
        aria-label="Search"
      >
        <MagnifyingGlass className="h-5 w-5" />
      </button>

      {mobileOpen ? (
        <div className="fixed inset-0 z-[60] md:hidden">
          <button
            type="button"
            className="absolute inset-0 bg-black/40"
            aria-label="Close search"
            onClick={closeSearch}
          />
          <div className="absolute inset-x-0 top-0 border-b border-fx-line bg-surface p-3 shadow-lg">
            <div className="flex items-center gap-2">
              <div className="min-w-0 flex-1">{searchInput(mobileInputRef, true)}</div>
              <button
                type="button"
                onClick={closeSearch}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-text-secondary hover:bg-surface-tertiary"
                aria-label="Close"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {resultsBody ? <div className="mt-2 overflow-hidden rounded-xl border border-border-light">{resultsBody}</div> : null}
          </div>
        </div>
      ) : null}
    </>
  );
}

// ── Style menu (the OS is light only) ───────────────────────────────────────────

function ThemeMenu() {
  const { style, setStyle } = useTheme();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const styleOptions: { value: Style; label: string; icon: typeof Sun | typeof Sparkle }[] = [
    { value: "default", label: "Default", icon: Sparkle },
    { value: "minimal", label: "Minimal", icon: Minus },
  ];

  const Row = ({
    active,
    label,
    Icon,
    onClick,
  }: {
    active: boolean;
    label: string;
    Icon: typeof Sun | typeof Sparkle;
    onClick: () => void;
  }) => (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-[13px] transition-colors",
        active
          ? "bg-surface-tertiary text-text-primary font-medium"
          : "text-text-secondary hover:bg-surface-tertiary hover:text-text-primary",
      )}
    >
      <Icon className="h-4 w-4 shrink-0" />
      <span className="flex-1 text-left">{label}</span>
      {active && <Check className="h-3.5 w-3.5 shrink-0 text-primary" />}
    </button>
  );

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="relative flex h-[27px] w-[27px] items-center justify-center rounded-lg text-text-secondary transition-colors hover:bg-surface-tertiary hover:text-text-primary"
        title="Style"
        aria-haspopup="menu"
        aria-expanded={open}
      >
        <Sparkle className="h-[15px] w-[15px]" />
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -4, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4, scale: 0.98 }}
            transition={{ duration: 0.12 }}
            className="absolute right-0 z-50 mt-2 w-52 rounded-lg border border-border bg-surface p-1.5 shadow-elevated"
            role="menu"
          >
            <p className="fx-kk px-2 pb-1 pt-1">Style</p>
            {styleOptions.map((o) => (
              <Row
                key={o.value}
                active={style === o.value}
                label={o.label}
                Icon={o.icon}
                onClick={() => setStyle(o.value)}
              />
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// ── Header ───────────────────────────────────────────────────────────────────

export function Header() {
  const pathname = usePathname();
  const { toggleMobile } = useSidebar();
  const { profile } = useProfile();
  const activityLogActive = pathname === "/activity" || pathname.startsWith("/activity/");
  const displayName = profile?.full_name || "User";
  const displayRole = profile?.role
    ? profile.role.charAt(0).toUpperCase() + profile.role.slice(1)
    : "";

  const handleSignOut = () => {
    window.location.assign("/auth/sign-out");
  };

  return (
    <motion.header
      initial={{ opacity: 0, y: -4 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, delay: 0.1 }}
      className={cn(
        "z-20 flex h-12 shrink-0 items-center justify-between gap-2 border-b border-fx-line bg-surface px-3 transition-all duration-300 sm:gap-3 sm:px-6",
      )}
    >
      <div className="flex min-w-0 items-center gap-2 sm:gap-4">
        <button
          onClick={toggleMobile}
          className="lg:hidden h-[27px] w-[27px] rounded-lg flex items-center justify-center text-text-secondary hover:bg-surface-tertiary transition-colors"
        >
          <List className="h-5 w-5" />
        </button>
        <GlobalSearch />
      </div>

      <div className="flex shrink-0 items-center gap-0.5 sm:gap-2">
        <ThemeMenu />
        <Link
          href="/activity"
          className={cn(
            "hidden h-[27px] w-[27px] items-center justify-center rounded-lg transition-colors sm:flex",
            activityLogActive
              ? "bg-primary/15 text-primary"
              : "text-text-secondary hover:bg-surface-tertiary hover:text-text-primary",
          )}
          title="Audit log"
          aria-label="Audit log"
        >
          <ClockCounterClockwise className="h-[15px] w-[15px]" />
        </Link>
        {/* Pausado em 13/12/2026: o painel puxava a caixa inteira a cada 30 s. */}
        {INBOX_E_CRM_NO_AR ? <AtendimentoLateral /> : null}
        <NotificationsMenu />
        <div className="mx-0.5 hidden h-6 w-px bg-border sm:mx-1 sm:block" />
        <div className="flex items-center gap-2.5 pl-1">
          <div className="text-right hidden sm:block">
            <p className="text-[12px] font-semibold text-text-primary leading-tight">{displayName}</p>
            {displayRole && (
              <p className="text-[10px] text-text-tertiary">{displayRole}</p>
            )}
          </div>
          <Avatar name={displayName} size="sm" className="!h-[29px] !w-[29px]" />
        </div>
        <button
          type="button"
          onClick={handleSignOut}
          className="h-[27px] w-[27px] rounded-lg flex items-center justify-center text-text-tertiary hover:bg-danger-light hover:text-red-500 transition-colors"
          title="Sign out"
        >
          <SignOut className="h-[15px] w-[15px]" />
        </button>
      </div>
    </motion.header>
  );
}