/**
 * Gatilho das rotinas que moravam no n8n da nuvem (Railway pretty-fulfillment, desligado
 * em 07/12/2026 para cortar custo): chama a rota do OS com o segredo do worker. A regra
 * mora na rota; aqui e so o relogio (scripts/workers/rotinas.mts).
 *
 *   npx tsx scripts/workers/chamar-rota.mts --rota=/api/internal/jobs/remedial-sweep --metodo=POST --ensaio
 *   npx tsx scripts/workers/chamar-rota.mts --rota=/api/internal/jobs/remedial-sweep --metodo=POST
 *
 * --ensaio acrescenta ?dry-run=1 (a rota so lista). Sem ele, a rota executa de verdade.
 * Precisa de MASTER_OS_BASE_URL (ou NEXT_PUBLIC_APP_URL) e INTERNAL_SYNC_SECRET; na Vercel a
 * rota confere com WORKERS_SECRET (src/lib/internal-secret.ts).
 */
import { loadEnvLocal } from "../load-env-local.mjs";

loadEnvLocal();

const arg = (nome: string) => process.argv.find((a) => a.startsWith(`--${nome}=`))?.split("=").slice(1).join("=");

const rota = arg("rota");
const metodo = (arg("metodo") ?? "POST").toUpperCase();
const ensaio = process.argv.includes("--ensaio");
const base = (process.env.MASTER_OS_BASE_URL || process.env.NEXT_PUBLIC_APP_URL || "https://app.getfixfy.com").replace(/\/$/, "");
const segredo = process.env.INTERNAL_SYNC_SECRET?.trim();

if (!rota?.startsWith("/api/")) {
  console.error("[chamar-rota] falta --rota=/api/...");
  process.exit(1);
}
if (metodo !== "GET" && metodo !== "POST") {
  console.error(`[chamar-rota] metodo ${metodo} nao suportado (GET ou POST)`);
  process.exit(1);
}
if (!segredo) {
  console.error("[chamar-rota] INTERNAL_SYNC_SECRET vazia: nada a fazer");
  process.exit(1);
}

const url = `${base}${rota}${ensaio ? (rota.includes("?") ? "&" : "?") + "dry-run=1" : ""}`;
const inicio = Date.now();
const r = await fetch(url, {
  method: metodo,
  headers: { "x-internal-secret": segredo },
  signal: AbortSignal.timeout(280_000),
});
const texto = await r.text();
const segundos = ((Date.now() - inicio) / 1000).toFixed(1);

// So o resumo: a resposta pode trazer nome de cliente e o log do Railway e para operar, nao para ler.
let resumo = texto.slice(0, 300);
try {
  const corpo = JSON.parse(texto) as Record<string, unknown>;
  resumo = Object.entries(corpo)
    .map(([k, v]) => `${k}=${Array.isArray(v) ? `[${v.length}]` : v !== null && typeof v === "object" ? "{...}" : String(v).slice(0, 60)}`)
    .join(" ");
} catch {
  // resposta nao e JSON: fica o comeco do texto
}

const linha = `[chamar-rota] ${metodo} ${rota}${ensaio ? " (ensaio)" : ""} · HTTP ${r.status} · ${segundos}s · ${resumo}`;
if (!r.ok) {
  console.error(linha);
  process.exit(1);
}
console.log(linha);
