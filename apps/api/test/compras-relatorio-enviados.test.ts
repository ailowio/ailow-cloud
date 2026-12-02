import { randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createPool } from '../src/db.js';
import { Cliente, type EmpresaDeTeste, Relogio, adminPool, appDeTeste, loginAdmin, prepararEmpresa, semearAdmin } from './helpers.js';

// S34 · D10, D14, D-G5: o relatório de compras traz também os pedidos ENVIADOS (a receber), com status e a lista de
// pedidos do mês; o total recebido não muda por causa deles. Relógio fixo em 2026-11-11 (L-0045/L-0049).
const MES = '2026-11-01';
const OUTRO_MES = '2026-10-01';

interface Lado {
  dados: EmpresaDeTeste;
  dono: Cliente;
  categoria: string;
}

interface Rel {
  pedidos: number;
  total_centavos: number;
  a_receber: { pedidos: number; total_centavos: number };
  pedidos_lista: { id: string; numero: number; status: string; total_centavos: number; fornecedor_nome: string; itens_linhas: number; itens_pecas: number }[];
}

describe('Compras: relatório com enviados (S34)', () => {
  let pool: pg.Pool;
  let owner: pg.Pool;
  let app: FastifyInstance;
  const relogio = new Relogio();
  let seq = 0;
  const zap = () => `119${String(50_000_000 + ++seq).padStart(8, '0')}`;
  let adminCli: Cliente;
  let a: Lado;
  let b: Lado;

  async function montar(nome: string, admin: Cliente): Promise<Lado> {
    const p = await prepararEmpresa(app, admin, nome);
    const cat = await p.dono.post('/categorias', { nome: 'Sutiã', atributos: ['Bojo'], tipo: 'produto' });
    if (cat.statusCode !== 201) throw new Error(`categoria falhou: ${cat.statusCode} ${cat.body}`);
    return { dados: p.empresa, dono: p.dono, categoria: (cat.json() as { id: string }).id };
  }

  async function peca(lado: Lado): Promise<string> {
    const res = await lado.dono.post('/produtos', {
      nome: `Peça ${randomUUID().slice(0, 8)}`,
      categoria_id: lado.categoria,
      porte: 'slim',
      atributos: ['Bojo'],
      fornecedor: 'Texto antigo',
      custo_centavos: 4500,
      preco_centavos: 8990,
      skus: [{ tamanho: 'M', cor: 'Preto', estoque_inicial: 2, estoque_minimo: 1 }],
    });
    if (res.statusCode !== 201) throw new Error(`produto falhou: ${res.statusCode} ${res.body}`);
    return (res.json() as { skus: { id: string }[] }).skus[0]?.id as string;
  }

  /** Cria um pedido (qtd × R$ 45,00) e leva até o status pedido. */
  async function pedido(lado: Lado, qtd: number, ate: 'rascunho' | 'enviado' | 'recebido'): Promise<{ id: string; total: number }> {
    const f = await lado.dono.post('/fornecedores', { nome: `Forne ${randomUUID().slice(0, 6)}`, whatsapp: zap(), cnpj: null });
    const res = await lado.dono.post('/compras', {
      fornecedor_id: (f.json() as { id: string }).id,
      itens: [{ sku_id: await peca(lado), quantidade: qtd, custo_centavos: 4500 }],
    });
    if (res.statusCode !== 201) throw new Error(`pedido falhou: ${res.statusCode} ${res.body}`);
    const { id, total_centavos } = res.json() as { id: string; total_centavos: number };
    if (ate !== 'rascunho') await lado.dono.post(`/compras/${id}/enviar`);
    if (ate === 'recebido') {
      const rec = await lado.dono.post(`/compras/${id}/receber`, { parcelas: [{ valor_centavos: total_centavos, vencimento: '2026-11-30' }] });
      if (rec.statusCode !== 200) throw new Error(`receber falhou: ${rec.statusCode} ${rec.body}`);
    }
    return { id, total: total_centavos };
  }

  const relatorio = async (lado: Lado, data = MES) => (await lado.dono.get(`/compras/relatorio?periodo=mes&data=${data}`)).json() as Rel;

  beforeAll(async () => {
    pool = createPool(process.env.DATABASE_URL_TEST as string, 8);
    owner = adminPool();
    app = await appDeTeste(pool, relogio);
    adminCli = await loginAdmin(app, relogio, await semearAdmin(pool));
    a = await montar('Relatório enviados A', adminCli);
    b = await montar('Relatório enviados B', adminCli);
  });
  afterAll(async () => {
    await app.close();
    await pool.end();
    await owner.end();
  });

  it('pedido enviado aparece na lista com status enviado e no total a receber; o total recebido não muda', async () => {
    const loja = await montar('Relatório enviados 1', adminCli);
    const rec = await pedido(loja, 2, 'recebido');
    const antes = await relatorio(loja);
    expect(antes).toMatchObject({ pedidos: 1, total_centavos: rec.total, a_receber: { pedidos: 0, total_centavos: 0 } });

    const env = await pedido(loja, 3, 'enviado');
    await pedido(loja, 1, 'rascunho');
    const depois = await relatorio(loja);
    expect(depois.pedidos).toBe(1);
    expect(depois.total_centavos).toBe(rec.total);
    expect(depois.a_receber).toEqual({ pedidos: 1, total_centavos: env.total });
    expect(depois.pedidos_lista.map((p) => [p.id, p.status]).sort()).toEqual(
      [
        [rec.id, 'recebido'],
        [env.id, 'enviado'],
      ].sort(),
    );
    expect(depois.pedidos_lista.find((p) => p.id === env.id)).toMatchObject({ itens_linhas: 1, itens_pecas: 3, total_centavos: env.total });
  });

  it('o enviado entra pelo mês de enviado_em, não aparece em outro mês', async () => {
    const env = await pedido(a, 1, 'enviado');
    expect((await relatorio(a)).pedidos_lista.map((p) => p.id)).toContain(env.id);
    expect((await relatorio(a, OUTRO_MES)).pedidos_lista.map((p) => p.id)).not.toContain(env.id);
  });

  it('a empresa B não vê pedido enviado da A', async () => {
    const env = await pedido(a, 1, 'enviado');
    const relB = await relatorio(b);
    expect(relB.pedidos_lista.map((p) => p.id)).not.toContain(env.id);
  });
});
