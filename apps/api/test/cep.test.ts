import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app.js';
import { createPool } from '../src/db.js';
import {
  Cliente,
  LIMITE_LOGIN_FOLGADO,
  PIN_VENDEDOR,
  Relogio,
  TEST_PEPPER,
  TEST_TOTP_CHAVE,
  loginAdmin,
  novoAparelho,
  prepararEmpresa,
  semearAdmin,
} from './helpers.js';

// S08 / G3 / D-G13: GET /cep/{cep} consulta o ViaCEP pela nossa API. Nenhum teste faz rede: o `fetch` é injetado.
type Resposta = { status: number; corpo?: unknown; erro?: Error; demora?: boolean };

describe('CEP pelo ViaCEP (API)', () => {
  let pool: pg.Pool;
  let app: FastifyInstance;
  let dono: Cliente;
  let vendedor: Cliente;
  const chamadas: string[] = [];
  let proxima: Resposta;
  let substituto: typeof fetch | undefined;

  const fetchFalso: typeof fetch = async (entrada, init) => {
    chamadas.push(String(entrada));
    if (proxima.erro) throw proxima.erro;
    if (proxima.demora) {
      // Nunca responde: só o AbortController da API encerra (timeout).
      await new Promise((_, rejeitar) => {
        init?.signal?.addEventListener('abort', () => rejeitar(init.signal?.reason ?? new Error('abortado')));
      });
    }
    return new Response(JSON.stringify(proxima.corpo ?? {}), {
      status: proxima.status,
      headers: { 'content-type': 'application/json' },
    });
  };

  beforeAll(async () => {
    pool = createPool(process.env.DATABASE_URL_TEST as string, 6);
    const relogio = new Relogio();
    app = await buildApp({
      pool,
      authPepper: TEST_PEPPER,
      totpChave: TEST_TOTP_CHAVE,
      limiteLogin: LIMITE_LOGIN_FOLGADO,
      cookieSecure: true,
      agora: relogio.fn,
      viacepUrl: 'https://viacep.exemplo.test/ws',
      viacepTimeoutMs: 150,
      fetchImpl: (entrada, init) => (substituto ?? fetchFalso)(entrada, init),
    });
    await app.ready();
    const adminCli = await loginAdmin(app, relogio, await semearAdmin(pool));
    const p = await prepararEmpresa(app, adminCli, 'Cep Loja');
    dono = p.dono;
    vendedor = await novoAparelho(app, p.empresa);
    const r = await vendedor.post('/acesso/pin', { usuario_id: p.vendedorId, pin: PIN_VENDEDOR });
    if (r.statusCode !== 200) throw new Error(`PIN do vendedor falhou: ${r.statusCode}`);
  });

  afterAll(async () => {
    await app.close();
    await pool.end();
  });

  beforeEach(() => {
    chamadas.length = 0;
    substituto = undefined;
    proxima = { status: 200, corpo: {} };
  });

  const PAULISTA = {
    cep: '01310-100',
    logradouro: 'Avenida Paulista',
    complemento: 'de 612 a 1510 - lado par',
    unidade: '',
    bairro: 'Bela Vista',
    localidade: 'São Paulo',
    uf: 'SP',
    ibge: '3550308',
  };

  it('Dono: devolve o endereço mapeado (localidade vira cidade) e chama só /{cep}/json/ na URL configurada', async () => {
    proxima = { status: 200, corpo: PAULISTA };
    const res = await dono.get('/cep/01310100');
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({
      cep: '01310100',
      logradouro: 'Avenida Paulista',
      bairro: 'Bela Vista',
      cidade: 'São Paulo',
      uf: 'SP',
    });
    expect(chamadas).toEqual(['https://viacep.exemplo.test/ws/01310100/json/']);
  });

  it('Vendedor também consulta (200)', async () => {
    proxima = { status: 200, corpo: PAULISTA };
    expect((await vendedor.get('/cep/01310100')).statusCode).toBe(200);
  });

  it('aceita o CEP com hífen e normaliza para 8 dígitos na chamada externa', async () => {
    proxima = { status: 200, corpo: PAULISTA };
    const res = await dono.get('/cep/01310-100');
    expect(res.statusCode).toBe(200);
    expect(chamadas).toEqual(['https://viacep.exemplo.test/ws/01310100/json/']);
  });

  it('campos vazios do ViaCEP (CEP geral de cidade pequena) viram null', async () => {
    proxima = { status: 200, corpo: { cep: '12345-000', logradouro: '', bairro: '', localidade: 'Cidadezinha', uf: 'SP' } };
    const res = await dono.get('/cep/12345000');
    expect(res.json()).toEqual({ cep: '12345000', logradouro: null, bairro: null, cidade: 'Cidadezinha', uf: 'SP' });
  });

  it('CEP inexistente ({"erro": true}) vira 404 com mensagem clara', async () => {
    proxima = { status: 200, corpo: { erro: true } };
    const res = await dono.get('/cep/99999999');
    expect(res.statusCode).toBe(404);
    expect(res.json()).toMatchObject({ erro: 'cep_nao_encontrado', mensagem: expect.stringContaining('CEP') });
  });

  it('CEP inexistente com "erro": "true" (texto) também é 404', async () => {
    proxima = { status: 200, corpo: { erro: 'true' } };
    expect((await dono.get('/cep/99999999')).statusCode).toBe(404);
  });

  it.each(['1234567', '123456789', '0131A100', 'abcdefgh', '0131010O'])('CEP malformado %s: 400 sem chamar o ViaCEP', async (cep) => {
    const res = await dono.get(`/cep/${encodeURIComponent(cep)}`);
    expect(res.statusCode).toBe(400);
    expect(chamadas).toEqual([]);
  });

  it('ViaCEP lento (acima do timeout) vira 503 com a mensagem de preenchimento manual', async () => {
    proxima = { status: 200, demora: true };
    const inicio = Date.now();
    const res = await dono.get('/cep/01310100');
    expect(res.statusCode).toBe(503);
    expect(res.json()).toEqual({
      erro: 'cep_indisponivel',
      mensagem: 'Não deu para buscar o CEP agora; preencha o endereço à mão',
    });
    expect(Date.now() - inicio).toBeLessThan(2000);
  });

  it('ViaCEP com erro 5xx vira 503', async () => {
    proxima = { status: 502, corpo: { qualquer: 'coisa' } };
    const res = await dono.get('/cep/01310100');
    expect(res.statusCode).toBe(503);
    expect(res.json()).toMatchObject({ erro: 'cep_indisponivel' });
  });

  it('falha de rede (fetch lança) vira 503', async () => {
    proxima = { status: 200, erro: new TypeError('fetch failed') };
    expect((await dono.get('/cep/01310100')).statusCode).toBe(503);
  });

  it('resposta que não é JSON válido vira 503', async () => {
    substituto = async () => new Response('<html>manutenção</html>', { status: 200 });
    expect((await dono.get('/cep/01310100')).statusCode).toBe(503);
  });

  it('sem sessão: 401 e o ViaCEP nem é chamado', async () => {
    const res = await new Cliente(app).get('/cep/01310100');
    expect(res.statusCode).toBe(401);
    expect(chamadas).toEqual([]);
  });

  it('só o CEP sai do sistema: a chamada externa não leva cookie nem cabeçalho de sessão', async () => {
    proxima = { status: 200, corpo: PAULISTA };
    const capturado: RequestInit[] = [];
    substituto = async (entrada, init) => {
      capturado.push(init ?? {});
      return fetchFalso(entrada, init);
    };
    const res = await dono.get('/cep/01310100');
    expect(res.statusCode).toBe(200);
    const cab = JSON.stringify(capturado[0]?.headers ?? {}).toLowerCase();
    expect(cab).not.toContain('cookie');
    expect(cab).not.toContain('authorization');
    expect(capturado[0]?.body).toBeUndefined();
  });
});
