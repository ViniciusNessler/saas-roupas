const { getClickhouseClient } = require('../../config/db');

// Queries equivalentes às do MySQL, adaptadas para a sintaxe do ClickHouse.
// Mesmos JOINs e o mesmo SQL da versão MySQL; muda só o nome das funções de data
// (formatDateTime aqui, DATE_FORMAT lá). As saídas são comparadas entre os bancos em bench-report.js.
const queries = {
  // Datas fixas, as mesmas da versão MySQL.
  'faturamento-loja-ultimo-mes': `
    SELECT l.nome as loja, SUM(v.valor_total) as faturamento, COUNT(*) as qtd_vendas
    FROM vendas v JOIN lojas l ON v.loja_id=l.id
    WHERE v.data_venda >= '2026-06-01 00:00:00' AND v.data_venda < '2026-07-01 00:00:00'
    GROUP BY l.nome ORDER BY faturamento DESC`,

  'ranking-vendedores-loja': `
    SELECT loja, vendedor, faturamento,
           RANK() OVER (PARTITION BY loja ORDER BY faturamento DESC) as posicao
    FROM (SELECT l.nome as loja, ve.nome as vendedor, SUM(v.valor_total) as faturamento
          FROM vendas v
          JOIN vendedores ve ON v.vendedor_id=ve.id
          JOIN lojas l ON v.loja_id=l.id
          GROUP BY l.nome, ve.id, ve.nome) t
    ORDER BY loja, posicao`,

  'produtos-acima-media-categoria': `
    SELECT p.nome as produto, p.categoria as categoria, r.receita as receita
    FROM (SELECT produto_id, SUM(valor_total) as receita FROM vendas GROUP BY produto_id) r
    JOIN produtos p ON p.id=r.produto_id
    JOIN (SELECT p2.categoria as categoria, AVG(r2.receita) as media
          FROM (SELECT produto_id, SUM(valor_total) as receita FROM vendas GROUP BY produto_id) r2
          JOIN produtos p2 ON p2.id=r2.produto_id
          GROUP BY p2.categoria) m ON m.categoria=p.categoria
    WHERE r.receita > m.media
    ORDER BY categoria, receita DESC`,

  'vendedores-ticket-trimestre': `
    WITH trimestre AS (
      SELECT vendedor_id, COUNT(*) as qtd_vendas, SUM(valor_total) as faturamento
      FROM vendas
      WHERE data_venda >= '2026-04-01 00:00:00' AND data_venda < '2026-07-01 00:00:00'
      GROUP BY vendedor_id
      HAVING SUM(valor_total) / COUNT(*) > (
        SELECT SUM(valor_total) / COUNT(*) FROM vendas
        WHERE data_venda >= '2026-04-01 00:00:00' AND data_venda < '2026-07-01 00:00:00'))
    SELECT ve.nome as vendedor, t.qtd_vendas as qtd_vendas, t.faturamento as faturamento
    FROM trimestre t JOIN vendedores ve ON ve.id=t.vendedor_id
    ORDER BY faturamento DESC`,

  'produtos-vendedores-distintos-mes': `
    SELECT formatDateTime(data_venda,'%Y-%m') as mes,
           COUNT(DISTINCT produto_id) as produtos_distintos, COUNT(DISTINCT vendedor_id) as vendedores_ativos
    FROM vendas GROUP BY mes ORDER BY mes`,

  'vendas-faixa-valor': `
    SELECT l.nome as loja,
           SUM(CASE WHEN v.valor_total < 150 THEN 1 ELSE 0 END) as faixa_baixa,
           SUM(CASE WHEN v.valor_total >= 150 AND v.valor_total < 400 THEN 1 ELSE 0 END) as faixa_media,
           SUM(CASE WHEN v.valor_total >= 400 THEN 1 ELSE 0 END) as faixa_alta
    FROM vendas v JOIN lojas l ON v.loja_id=l.id
    GROUP BY l.nome ORDER BY loja`,
};

async function executar(slug) {
  const sql = queries[slug];
  if (!sql) throw new Error(`Relatório '${slug}' não encontrado`);
  const client = getClickhouseClient();
  const result = await client.query({ query: sql, format: 'JSONEachRow' });
  return result.json();
}

module.exports = { executar, slugs: Object.keys(queries), queries };
