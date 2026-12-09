#!/usr/bin/env bash
# E2E no navegador (S13c, PRD §10, RNF-04/05): Playwright 360×640 contra a stack EFÊMERA.
# A suíte roda no Chromium; os 4 fluxos críticos e o leitor de QR rodam também no WebKit.
# A stack tem Postgres em
# contêiner, migrações, empresa descartável com um Dono, API construída e o web construído servido pelo
# `vite preview` (o proxy deixa app e API na mesma origem, como o proxy HTTPS da S14).
# Mesmo ambiente de scripts/contrato.sh e scripts/carga.sh (scripts/lib/ambiente-efemero.sh). Segredos descartáveis.
# Uso:
#   bash scripts/e2e.sh            # suíte no Chromium; os 4 fluxos (+ leitor de QR) também no WebKit:
#                                  # nova venda (RNF-04), receber compra, ponto, cancelar venda
#   E2E_CANARIO=1 bash scripts/e2e.sh   # depois dos 4 fluxos, prova que o E2E reprova (L-0006): refaz a venda com
#                                       # limite de 1 toque e EXIGE falha; se passar, o script falha.
# Variáveis: PORTA_API, PORTA_PG, PORTA_WEB. Na 1ª vez local: npx playwright install chromium-headless-shell webkit
set -euo pipefail
cd "$(dirname "$0")/.."

PORTA_API="${PORTA_API:-3004}"
PORTA_PG="${PORTA_PG:-15434}"
PORTA_WEB="${PORTA_WEB:-4174}"
BANCO="ailow-e2e-db-${PORTA_PG}" # inclui a porta: duas execuções em portas diferentes não se destroem
WEB_PID=""

# shellcheck source=lib/ambiente-efemero.sh
source "scripts/lib/ambiente-efemero.sh"
limpar() {
  [ -n "${WEB_PID}" ] && { kill "${WEB_PID}" 2>/dev/null || true; }
  ambiente_limpar
}
trap limpar EXIT

ambiente_variaveis
ambiente_subir_postgres
ambiente_migrar_e_semear
ambiente_subir_api

echo "== Web construído na porta ${PORTA_WEB}"
npm run build -w @ailow/web >/dev/null
(cd apps/web && API_URL="${ALVO_LOCAL}" exec npx --no-install vite preview --port "${PORTA_WEB}" --strictPort --host 127.0.0.1) >/dev/null 2>&1 &
WEB_PID=$!
for _ in $(seq 1 30); do
  curl -fs "http://127.0.0.1:${PORTA_WEB}/health" >/dev/null 2>&1 && break
  sleep 1
done
curl -fs "http://127.0.0.1:${PORTA_WEB}/health" >/dev/null # prova que app e API estão na mesma origem

export E2E_BASE_URL="http://127.0.0.1:${PORTA_WEB}"
export E2E_EMAIL="dono@contrato.test" E2E_SENHA="${CONTRATO_SENHA}"

echo "== Playwright: suíte no Chromium; fluxos críticos e leitor de QR também no WebKit"
npm run e2e -w @ailow/web

if [ "${E2E_CANARIO:-0}" = "1" ]; then
  echo "== Canário (L-0006): a venda com limite de 1 toque TEM de reprovar em CADA motor (Chromium e WebKit)"
  for motor in chromium webkit; do
    saida="$(mktemp)"
    status=0
    E2E_LIMITE_TOQUES=1 npm run e2e -w @ailow/web -- venda-toques --project="${motor}" >"${saida}" 2>&1 || status=$?
    if [ "${status}" -eq 0 ]; then
      echo "CANÁRIO FALHOU (${motor}): o E2E passou com limite de 1 toque; ele não está medindo o que diz medir" >&2
      rm -f "${saida}"
      exit 1
    fi
    # Reprovar não basta (ex.: navegador não instalado também sai ≠ 0): tem de ser a asserção do limite de toques.
    if ! grep -q "toBeLessThanOrEqual" "${saida}"; then
      echo "CANÁRIO FALHOU (${motor}): reprovou, mas não pelo limite de toques (veja a saída abaixo)" >&2
      tail -n 30 "${saida}" >&2
      rm -f "${saida}"
      exit 1
    fi
    rm -f "${saida}"
  done
  echo "canário ok: o E2E reprovou nos dois motores"
fi
