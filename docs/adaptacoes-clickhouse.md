# Adaptações para o ClickHouse

O que precisou mudar nos repositórios para a mesma aplicação rodar sobre o ClickHouse.

## 1. Modelagem

| Aspecto | MySQL | ClickHouse |
|---|---|---|
| Engine de tabela | InnoDB (padrão) | MergeTree |
| Id automático | `AUTO_INCREMENT` | Gerado pela aplicação (`MAX(id)+1`) |
| Chave estrangeira | Suportada e validada | Não existe; a referência é só lógica |
| Tipos numéricos | `INT`, `DECIMAL(10,2)` | `UInt32`, `Decimal(10,2)`, para os resultados saírem iguais |
| Ordenação de `vendas` | Pelo `PRIMARY KEY` (id) | `ORDER BY (data_venda, id)`, pensando nas consultas por período |
| Datas | `DATETIME` | `DateTime` |

## 2. INSERT

- MySQL: INSERT comum; o id volta em `result.insertId`.
- ClickHouse: não há `AUTO_INCREMENT`, então a aplicação consulta `MAX(id)+1` antes de cada INSERT.
  Com concorrência isso pode colidir; para o protótipo serve, num sistema real seria UUID.
- Na 26.8 o padrão é `async_insert=1` com espera da confirmação: o insert entra num buffer e só
  retorna quando o buffer é gravado (algumas dezenas de ms). Mantive o padrão como medição principal
  e meço também `insert_direto` (`async_insert=0`), que grava sem passar pelo buffer.

## 3. UPDATE

- MySQL: `UPDATE tabela SET col=val WHERE id=?`, aplicado na hora.
- ClickHouse: `ALTER TABLE tabela UPDATE col=val WHERE id=?` é uma mutation, que reescreve as
  partes afetadas. Por padrão é assíncrona; o protótipo usa `mutations_sync=1`, então a chamada só
  volta depois de aplicada.
- Colunas da chave de ordenação (`ORDER BY`) não podem ser alteradas por mutation
  (`Cannot UPDATE key column`). Como `vendas` é ordenada por `(data_venda, id)`, mudar a data de uma
  venda exige apagar e inserir de novo a linha (`VendaChRepo.update`). O update comum (quantidade,
  preço, loja, vendedor, produto) só mexe em colunas fora da chave.
- UPDATE leve (26.8): `UPDATE vendas SET ... WHERE id = ?` grava um *patch part* só com as colunas
  alteradas; a junção com os dados originais acontece na leitura e depois nos merges. Exige
  `enable_block_number_column = 1` e `enable_block_offset_column = 1` na tabela (já estão no
  `migrate-clickhouse.js`). Ativado com `CH_UPDATE_MODE=leve`.

## 4. DELETE

O ClickHouse tem duas formas, e as duas foram medidas:

- `ALTER TABLE tabela DELETE WHERE id=?` (mutation, `mutations_sync=1`): reescreve as partes que
  contêm a linha.
- `DELETE FROM tabela WHERE id=?` (DELETE leve, desde a 23.3): só marca a linha numa máscara oculta
  (`_row_exists`); a remoção física fica para os merges. Aparece no log como `delete_leve`.

O modo é escolhido por `CH_DELETE_MODE` (vazio = mutation, `leve` ou `async`). No MySQL é o
`DELETE FROM tabela WHERE id=?` de sempre.

## 5. Relatórios

Os seis relatórios usam o mesmo SQL nos dois bancos: os mesmos JOINs, CTE, função de janela,
`CASE WHEN` e `COUNT(DISTINCT ...)`. A única troca é a função de data:

| MySQL | ClickHouse |
|---|---|
| `DATE_FORMAT(dt, '%Y-%m')` | `formatDateTime(dt, '%Y-%m')` |

A saída de cada relatório é comparada linha a linha entre os bancos em `scripts/bench-report.js`.

## 6. Onde fica cada parte

```
backend/src/repositories/mysql/        implementação MySQL (6 arquivos)
backend/src/repositories/clickhouse/   implementação ClickHouse (os mesmos 6)
backend/scripts/migrate-mysql.js       DDL com chave estrangeira e AUTO_INCREMENT
backend/scripts/migrate-clickhouse.js  DDL com MergeTree, sem chave estrangeira
```

Controllers, services, rotas e frontend são os mesmos nas duas versões.

## 7. O que isso muda na medição

- Insert unitário: o ClickHouse é feito para lotes, e um registro por vez é o pior caso dele.
- Update e delete pontuais: as mutations reescrevem partes inteiras da tabela, então crescem com o
  volume. O UPDATE leve e o DELETE leve existem para aliviar isso.
- Relatórios: o ClickHouse lê só as colunas usadas.
- Por isso a pergunta do TCC não é "qual é melhor", e sim a partir de quantas alterações por
  relatório usar o ClickHouse como banco único deixa de compensar.
