import { describe, expect, it } from 'vitest';
import { montarParcelasParaApi, redividirParcelas, resumoContasAPagar } from './receber-parcelas';

// S35 · D12 (D-G19): acrescentar/remover parcela redivide o total entre todas (resto de centavos na última);
// as datas de cada parcela não mudam.
describe('redividirParcelas (S35 · D12)', () => {
  const l = (valorTexto: string, vencimento: string) => ({ id: vencimento, valorTexto, vencimento });

  it('R$ 96 em 2 parcelas: 48,00 + 48,00, datas intactas', () => {
    const r = redividirParcelas(9600, [l('96,00', '2026-12-02'), l('', '2027-01-02')]);
    expect(r.map((x) => x.valorTexto)).toEqual(['48,00', '48,00']);
    expect(r.map((x) => x.vencimento)).toEqual(['2026-12-02', '2027-01-02']);
  });

  it('R$ 100 em 3: 33,33 + 33,33 + 33,34 (resto na última); edição manual some na redivisão', () => {
    const r = redividirParcelas(10000, [l('70,00', '2026-12-02'), l('30,00', '2027-01-02'), l('', '2027-02-02')]);
    expect(r.map((x) => x.valorTexto)).toEqual(['33,33', '33,33', '33,34']);
  });

  it('total inválido ou lista vazia: devolve as linhas como estão', () => {
    const linhas = [l('10,00', '2026-12-02')];
    expect(redividirParcelas(-1, linhas)).toBe(linhas);
    expect(redividirParcelas(Number.NaN, linhas)).toBe(linhas);
    expect(redividirParcelas(1000, [])).toEqual([]);
  });
});

// F02: Receber pedido com N parcelas — soma fecha o total (parcelasFecham) e o resumo fala em contas a pagar.
describe('receber-parcelas (F02)', () => {
  it('uma parcela no total: ok e "Gera 1 conta a pagar"', () => {
    const r = montarParcelasParaApi(9000, [{ valorTexto: '90,00', vencimento: '2026-11-30' }]);
    expect(r).toEqual({
      ok: true,
      parcelas: [{ valor_centavos: 9000, vencimento: '2026-11-30' }],
    });
    expect(resumoContasAPagar(1)).toBe('Gera 1 conta a pagar');
  });

  it('três parcelas que fecham: ok e "Gera 3 contas a pagar"', () => {
    const r = montarParcelasParaApi(9000, [
      { valorTexto: '30,00', vencimento: '2026-11-30' },
      { valorTexto: '30,00', vencimento: '2026-12-30' },
      { valorTexto: '30,00', vencimento: '2027-01-30' },
    ]);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.parcelas).toHaveLength(3);
    expect(resumoContasAPagar(3)).toBe('Gera 3 contas a pagar');
  });

  it('soma divergente: erro parcelas_divergem', () => {
    expect(
      montarParcelasParaApi(9000, [
        { valorTexto: '50,00', vencimento: '2026-11-30' },
        { valorTexto: '30,00', vencimento: '2026-12-30' },
      ]),
    ).toEqual({ ok: false, erro: 'parcelas_divergem' });
  });

  it('valor inválido ou vencimento vazio: parcela_invalida', () => {
    expect(montarParcelasParaApi(9000, [{ valorTexto: 'abc', vencimento: '2026-11-30' }])).toEqual({
      ok: false,
      erro: 'parcela_invalida',
    });
    expect(montarParcelasParaApi(9000, [{ valorTexto: '90,00', vencimento: '' }])).toEqual({
      ok: false,
      erro: 'parcela_invalida',
    });
  });

  it('vencimentos iguais: vencimentos_duplicados', () => {
    expect(
      montarParcelasParaApi(9000, [
        { valorTexto: '45,00', vencimento: '2026-11-30' },
        { valorTexto: '45,00', vencimento: '2026-11-30' },
      ]),
    ).toEqual({ ok: false, erro: 'vencimentos_duplicados' });
  });
});
