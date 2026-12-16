# Registros da coleta do artigo

Arquivos gerados pelo `backend/scripts/run-study.sh` na coleta analisada no artigo (26/11/2026), com o código da tag
[`coleta-final`](https://github.com/ViniciusNessler/saas-roupas/tree/coleta-final). Quatro volumes (50 mil, 250 mil,
1 milhão e 5 milhões de vendas), 3 execuções de aquecimento e 30 medições por operação.

| Arquivo | Conteúdo |
|---|---|
| `bench_<banco>_<volume>.jsonl` | Uma linha por execução: operação, início, fim, duração em ms e status (as 3 primeiras de cada operação são o aquecimento) |
| `resumo.csv` | Por banco, operação e volume: n, média, desvio padrão, coeficiente de variação, mínimo, quartis, mediana, intervalo interquartil, percentil 95 e máximo |
| `comparativo.csv` | Por operação e volume: medianas dos dois bancos, razão, teste de Mann-Whitney e delta de Cliff |
| `validacao.txt` | Conferência dos dados carregados e das saídas dos 6 relatórios nos dois bancos, erros e falhas HTTP |
| `dataset_<banco>_<volume>.json` | Impressão digital dos dados carregados (contagens, somas, maior id, datas extremas) |
| `out_<banco>_<volume>_<relatório>.json` | Saída de cada relatório, usada na comparação linha a linha |
| `ambiente.txt`, `config_mysql.txt`, `config_clickhouse.txt` | Máquina, versões e configurações efetivas lidas dos servidores |
| `plano_<banco>_<volume>.txt` | Planos de execução (EXPLAIN) dos relatórios |
| `patches_pendentes_<volume>.txt` | Partes de correção do UPDATE leve ainda não mescladas quando os relatórios foram medidos de novo |
| `carga.csv`, `meta.json`, `falhas_http.txt` | Tempo de carga, parâmetros da coleta e registro de falhas |
| `graficos/` | Gráficos gerados a partir dos resumos |

Para refazer os resumos a partir dos registros: `node backend/scripts/bench-report.js resultados/coleta-final`.
