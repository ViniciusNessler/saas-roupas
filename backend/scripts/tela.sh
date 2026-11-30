#!/bin/bash
# Sobe a aplicação (backend + tela) com UM banco, para demonstração:
#   bash scripts/tela.sh mysql        ou        bash scripts/tela.sh clickhouse
# Para o outro banco (como no estudo, um de cada vez), sobe o escolhido, ajusta o rótulo da tela
# e deixa backend (porta 3001) e tela (porta 5173) rodando em segundo plano.
# Para trocar de banco, rode de novo com o outro nome. Para parar tudo: bash scripts/tela.sh parar
set -e
DB="$1"
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$ROOT"

pkill -f "node src/index.js" 2>/dev/null || true
pkill -f "vite --host" 2>/dev/null || true
sleep 1
if [ "$DB" = parar ]; then docker compose stop >/dev/null 2>&1; echo "Tudo parado."; exit 0; fi
if [ "$DB" != mysql ] && [ "$DB" != clickhouse ]; then echo "uso: bash scripts/tela.sh mysql|clickhouse|parar"; exit 1; fi

OUTRO=mysql; [ "$DB" = mysql ] && OUTRO=clickhouse
echo "Parando $OUTRO e subindo $DB..."
docker compose stop "$OUTRO" >/dev/null 2>&1 || true
docker compose up -d "$DB" >/dev/null
for i in $(seq 1 90); do
  [ "$(docker inspect -f '{{.State.Health.Status}}' "saas-$DB" 2>/dev/null)" = healthy ] && break; sleep 2
done

sed -i "s/^VITE_DB_LABEL=.*/VITE_DB_LABEL=$DB/" frontend/.env
(cd backend && DB_ADAPTER=$DB setsid nohup node src/index.js > /tmp/backend.log 2>&1 < /dev/null &)
(cd frontend && setsid nohup npx vite --host 0.0.0.0 --port 5173 > /tmp/frontend.log 2>&1 < /dev/null &)
for i in $(seq 1 30); do curl -s -o /dev/null localhost:5173/ && curl -s -o /dev/null localhost:3001/api/lojas && break; sleep 1; done
echo "Pronto: tela em http://localhost:5173 usando $DB ($(curl -s localhost:3001/api/vendas | grep -o '"id"' | wc -l) vendas na lista)."
