import { randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createPool } from '../src/db.js';
import {
  Cliente,
  type EmpresaDeTeste,
  PIN_VENDEDOR,
  Relogio,
  adminPool,
  appDeTeste,
  loginAdmin,
  novoAparelho,
  prepararEmpresa,
  semearAdmin,
} from './helpers.js';

// S07 / G2 / D-G2 / D-G6 / ADR 021: CPF, aniversário e endereço do cliente. Só afirmamos sobre ids criados aqui (L-0008).
interface Ficha {
  id: string;
  nome: string;
  celular: string;
  cpf: string | null;
  nascimento: string | null;
  cep: string | null;
  logradouro: string | null;
  numero: string | null;
  complemento: string | null;
  bairro: string | null;
  cidade: string | null;
  uf: string | null;
  criado_em: string;
}

const CPF = '529.982.247-25';
const EXTRAS = {
  cpf: CPF,
  nascimento: '1990-05-17',
  cep: '01310-100',
  logradouro: 'Avenida Paulista',
  numero: '1000',
  complemento: 'Sala 12',
  bairro: 'Bela Vista',
  cidade: 'São Paulo',
  uf: 'SP',
};

describe('Clientes: dados extras (API)', () => {
  let pool: pg.Pool;
  let owner: pg.Pool;
  let app: FastifyInstance;
  let adminCli: Cliente;
  const relogio = new Relogio();

  interface Lado {
    dados: EmpresaDeTeste;
    dono: Cliente;
    vendedor: Cliente;
  }
  async function montar(nome: string): Promise<Lado> {
    const p = await prepararEmpresa(app, adminCli, nome);
    const vendedor = await novoAparelho(app, p.empresa);
    const r = await vendedor.post('/acesso/pin', { usuario_id: p.vendedorId, pin: PIN_VENDEDOR });
    if (r.statusCode !== 200) throw new Error(`PIN do vendedor falhou: ${r.statusCode}`);
    return { dados: p.empresa, dono: p.dono, vendedor };
  }

  let seq = 0;
  const celularNovo = (): string => `219${String(30_000_000 + ++seq).padStart(8, '0')}`;
  const nomeNovo = () => `Extra ${randomUUID().slice(0, 8)}`;

  async function criar(cli: Cliente, extra: Record<string, unknown> = {}) {
    const corpo = { nome: nomeNovo(), celular: celularNovo(), ...extra };
    const res = await cli.post('/clientes', corpo);
    if (res.statusCode !== 201) throw new Error(`criar cliente falhou: ${res.statusCode} ${res.body}`);
    return { ...corpo, id: (res.json() as { id: string }).id };
  }
  const ficha = async (cli: Cliente, id: string) => (await cli.get(`/clientes/${id}`)).json() as Ficha;
  const naLista = async (cli: Cliente, nome: string) => {
    const r = await cli.get(`/clientes?q=${encodeURIComponent(nome)}`);
    return ((r.json() as { clientes: Ficha[] }).clientes).find((c) => c.nome === nome);
  };

  let a: Lado;
  let b: Lado;

  beforeAll(async () => {
    pool = createPool(process.env.DATABASE_URL_TEST as string, 12);
    owner = adminPool();
    app = await appDeTeste(pool, relogio);
    adminCli = await loginAdmin(app, relogio, await semearAdmin(pool));
    a = await montar('Cli Extra A');
    b = await montar('Cli Extra B');
  });

  afterAll(async () => {
    await app.close();
    await pool.end();
    await owner.end();
  });

  it('criar só com nome + celular: todos os dados extras vêm null', async () => {
    const c = await criar(a.dono);
    expect(await ficha(a.dono, c.id)).toMatchObject({
      cpf: null,
      nascimento: null,
      cep: null,
      logradouro: null,
      numero: null,
      complemento: null,
      bairro: null,
      cidade: null,
      uf: null,
    });
  });

  it('criar já com todos os dados: a ficha devolve normalizado e completo', async () => {
    const c = await criar(a.dono, EXTRAS);
    expect(await ficha(a.dono, c.id)).toMatchObject({
      cpf: '52998224725',
      nascimento: '1990-05-17',
      cep: '01310100',
      logradouro: 'Avenida Paulista',
      numero: '1000',
      complemento: 'Sala 12',
      bairro: 'Bela Vista',
      cidade: 'São Paulo',
      uf: 'SP',
    });
  });

  it('editar com todos os campos e ler de volta; editar de novo só nome/celular preserva os extras; null apaga', async () => {
    const c = await criar(a.dono);
    const novoNome = nomeNovo();
    const res = await a.dono.put(`/clientes/${c.id}`, { nome: novoNome, celular: c.celular, ...EXTRAS });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ id: c.id, nome: novoNome, cpf: '52998224725', nascimento: '1990-05-17', uf: 'SP', cep: '01310100' });
    expect(await ficha(a.dono, c.id)).toMatchObject({ cpf: '52998224725', cidade: 'São Paulo', complemento: 'Sala 12' });

    // corpo sem os extras (cliente antigo da tela) não apaga nada
    const so = await a.dono.put(`/clientes/${c.id}`, { nome: novoNome, celular: c.celular });
    expect(so.statusCode).toBe(200);
    expect(await ficha(a.dono, c.id)).toMatchObject({ cpf: '52998224725', nascimento: '1990-05-17' });

    // null explícito apaga só aquele campo
    const apaga = await a.dono.put(`/clientes/${c.id}`, { nome: novoNome, celular: c.celular, cpf: null, complemento: '' });
    expect(apaga.statusCode).toBe(200);
    expect(await ficha(a.dono, c.id)).toMatchObject({ cpf: null, complemento: null, nascimento: '1990-05-17', cidade: 'São Paulo' });
  });

  it('a edição só de dados extras gera auditoria; repetir os mesmos valores não', async () => {
    const c = await criar(a.dono);
    await a.dono.put(`/clientes/${c.id}`, { nome: c.nome, celular: c.celular, cpf: CPF });
    await a.dono.put(`/clientes/${c.id}`, { nome: c.nome, celular: c.celular, cpf: '52998224725' });
    const r = await owner.query('SELECT tipo FROM eventos_acesso WHERE alvo_id = $1 ORDER BY id', [c.id]);
    expect(r.rows.map((x) => x.tipo)).toEqual(['cliente_criado', 'cliente_editado']);
  });

  describe('validação', () => {
    it.each([
      ['CPF com dígito errado', { cpf: '529.982.247-26' }],
      ['CPF todo igual', { cpf: '111.111.111-11' }],
      ['nascimento futuro', { nascimento: '2999-01-01' }],
      ['nascimento antes de 1900', { nascimento: '1899-12-31' }],
      ['UF inexistente', { uf: 'XX' }],
      ['CEP curto', { cep: '1234' }],
      ['campo desconhecido', { rg: '123' }],
    ])('criar com %s ⇒ 400', async (_n, extra) => {
      const res = await a.dono.post('/clientes', { nome: nomeNovo(), celular: celularNovo(), ...extra });
      expect(res.statusCode).toBe(400);
    });

    it.each([
      ['CPF inválido', { cpf: '123.456.789-00' }],
      ['nascimento futuro', { nascimento: '2999-12-31' }],
      ['UF inválida', { uf: 'ZZ' }],
    ])('editar com %s ⇒ 400 e nada muda', async (_n, extra) => {
      const c = await criar(a.dono, { cpf: CPF });
      const res = await a.dono.put(`/clientes/${c.id}`, { nome: c.nome, celular: c.celular, ...extra });
      expect(res.statusCode).toBe(400);
      expect((await ficha(a.dono, c.id)).cpf).toBe('52998224725');
    });
  });

  describe('lista mascara, ficha completa (D-G2)', () => {
    it('a lista devolve ***.456.789-** e nunca o CPF inteiro; a ficha devolve completo', async () => {
      const c = await criar(a.dono, { cpf: '123.456.789-09' });
      const item = await naLista(a.dono, c.nome);
      expect(item?.cpf).toBe('***.456.789-**');
      const bruto = JSON.stringify((await a.dono.get(`/clientes?q=${encodeURIComponent(c.nome)}`)).json());
      expect(bruto).not.toContain('12345678909');
      expect(bruto).not.toContain('123.456.789-09');
      expect((await ficha(a.dono, c.id)).cpf).toBe('12345678909');
    });

    it('cliente sem CPF vem com cpf null na lista', async () => {
      const c = await criar(a.dono);
      expect((await naLista(a.dono, c.nome))?.cpf).toBeNull();
    });

    it('a lista de inativos (Dono) também mascara', async () => {
      const c = await criar(a.dono, { cpf: CPF });
      await a.dono.post(`/clientes/${c.id}/inativar`, {});
      const r = (await a.dono.get(`/clientes?situacao=inativos&q=${encodeURIComponent(c.nome)}`)).json() as { clientes: Ficha[] };
      expect(r.clientes.find((x) => x.id === c.id)?.cpf).toBe('***.982.247-**');
    });
  });

  describe('permissões como hoje', () => {
    it('o Vendedor cria com extras, lê e edita', async () => {
      const c = await criar(a.vendedor, EXTRAS);
      expect((await ficha(a.vendedor, c.id)).cpf).toBe('52998224725');
      const res = await a.vendedor.put(`/clientes/${c.id}`, { nome: c.nome, celular: c.celular, cidade: 'Campinas' });
      expect(res.statusCode).toBe(200);
      expect((await ficha(a.dono, c.id)).cidade).toBe('Campinas');
    });
  });

  describe('excluir apaga o dado pessoal (RF-CLI-04: não há anonimização, a linha sai)', () => {
    it('depois de excluir, nenhum dos campos novos existe mais no banco', async () => {
      const c = await criar(a.dono, EXTRAS);
      expect((await a.dono.delete(`/clientes/${c.id}`)).statusCode).toBe(204);
      expect((await a.dono.get(`/clientes/${c.id}`)).statusCode).toBe(404);
      const r = await owner.query('SELECT count(*)::int AS n FROM clientes WHERE id = $1', [c.id]);
      expect(r.rows[0].n).toBe(0);
    });

    it('inativar mantém os dados (reativável) e não os expõe na lista padrão', async () => {
      const c = await criar(a.dono, EXTRAS);
      await a.dono.post(`/clientes/${c.id}/inativar`, {});
      expect(await naLista(a.dono, c.nome)).toBeUndefined();
      expect((await ficha(a.dono, c.id)).cpf).toBe('52998224725');
    });
  });

  describe('isolamento entre empresas', () => {
    it('a outra empresa não vê nem edita o cliente, e o mesmo CPF pode existir nas duas', async () => {
      const c = await criar(a.dono, EXTRAS);
      expect((await b.dono.get(`/clientes/${c.id}`)).statusCode).toBe(404);
      const res = await b.dono.put(`/clientes/${c.id}`, { nome: c.nome, celular: c.celular, cpf: '111.444.777-35' });
      expect(res.statusCode).toBe(404);
      expect((await ficha(a.dono, c.id)).cpf).toBe('52998224725');
      const dele = await criar(b.dono, { cpf: CPF });
      expect((await ficha(b.dono, dele.id)).cpf).toBe('52998224725');
    });

    it('o mesmo CPF em dois clientes da mesma empresa é aceito (ADR 021: sem unicidade)', async () => {
      await criar(a.dono, { cpf: CPF });
      const outro = await a.dono.post('/clientes', { nome: nomeNovo(), celular: celularNovo(), cpf: CPF });
      expect(outro.statusCode).toBe(201);
    });
  });
});
