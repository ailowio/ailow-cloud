import { describe, expect, it } from 'vitest';
import {
  adicionarLinha,
  iniciarDivisao,
  mensagemDivisao,
  pagamentosDaVenda,
  removerLinha,
  resumoDivisao,
  type LinhaDivisao,
} from './pagamento-divisao';

const L = (id: string, forma: LinhaDivisao['forma'], texto: string): LinhaDivisao => ({ id, forma, texto });

describe('pagamento da venda (D-V8)', () => {
  it('1 forma leva o total inteiro, sem digitar valor', () => {
    expect(pagamentosDaVenda(9900, 'pix', null)).toEqual([{ forma: 'pix', valor: 9900 }]);
  });

  it('sem forma escolhida, não há pagamento; total zero não gera pagamento', () => {
    expect(pagamentosDaVenda(9900, null, null)).toEqual([]);
    expect(pagamentosDaVenda(0, 'pix', null)).toEqual([]);
    expect(pagamentosDaVenda(null, 'pix', null)).toEqual([]);
  });

  it('dividido: cada linha vira um pagamento com o valor digitado', () => {
    const linhas = [L('a', 'pix', '40,00'), L('b', 'dinheiro', '59,00')];
    expect(pagamentosDaVenda(9900, 'pix', linhas)).toEqual([
      { forma: 'pix', valor: 4000 },
      { forma: 'dinheiro', valor: 5900 },
    ]);
  });

  it('a última linha em branco sugere o que falta', () => {
    const linhas = [L('a', 'pix', '40,00'), L('b', 'dinheiro', '')];
    const r = resumoDivisao(9900, linhas);
    expect(r.valores).toEqual([4000, 5900]);
    expect(r.fecha).toBe(true);
    expect(pagamentosDaVenda(9900, 'pix', linhas)[1]).toEqual({ forma: 'dinheiro', valor: 5900 });
  });

  it('linha do meio em branco ou valor inválido não fecha', () => {
    expect(resumoDivisao(9900, [L('a', 'pix', ''), L('b', 'dinheiro', '10,00')]).fecha).toBe(false);
    expect(resumoDivisao(9900, [L('a', 'pix', 'abc'), L('b', 'dinheiro', '')]).fecha).toBe(false);
    expect(resumoDivisao(9900, [L('a', 'pix', '0'), L('b', 'dinheiro', '')]).fecha).toBe(false);
  });

  it('falta e passou', () => {
    const falta = resumoDivisao(9900, [L('a', 'pix', '40,00'), L('b', 'dinheiro', '10,00')]);
    expect(falta).toMatchObject({ soma: 5000, falta: 4900, passou: 0, fecha: false });
    const passou = resumoDivisao(9900, [L('a', 'pix', '60,00'), L('b', 'dinheiro', '50,00')]);
    expect(passou).toMatchObject({ soma: 11000, falta: 0, passou: 1100, fecha: false });
  });

  it('mensagens claras: falta, passou, fecha', () => {
    expect(mensagemDivisao(resumoDivisao(9900, [L('a', 'pix', '40,00'), L('b', 'dinheiro', '10,00')]))).toMatch(/^Falta R\$\s49,00/);
    expect(mensagemDivisao(resumoDivisao(9900, [L('a', 'pix', '60,00'), L('b', 'dinheiro', '50,00')]))).toMatch(/^Passou R\$\s11,00/);
    expect(mensagemDivisao(resumoDivisao(9900, [L('a', 'pix', '40,00'), L('b', 'dinheiro', '59,00')]))).toBeNull();
  });

  it('iniciar a divisão: 1ª linha com a forma escolhida e a 2ª com outra forma', () => {
    const linhas = iniciarDivisao('pix', () => 'x');
    expect(linhas).toHaveLength(2);
    expect(linhas[0]).toMatchObject({ forma: 'pix', texto: '' });
    expect(linhas[1]!.forma).not.toBe('pix');
    expect(iniciarDivisao(null, () => 'x')[0]!.forma).toBe('dinheiro');
  });

  it('adicionar linha: fixa o sugerido da última e usa uma forma ainda não usada', () => {
    const duas = [L('a', 'pix', '40,00'), L('b', 'dinheiro', '')];
    const tres = adicionarLinha(9900, duas, () => 'c');
    expect(tres).toHaveLength(3);
    expect(tres[1]).toMatchObject({ id: 'b', texto: '59,00' });
    expect(tres[2]).toMatchObject({ id: 'c', forma: 'debito', texto: '' });
  });

  it('remover linha: com 1 sobrando, volta ao caminho de 1 forma', () => {
    const duas = [L('a', 'pix', '40,00'), L('b', 'dinheiro', '')];
    expect(removerLinha(duas, 'b')).toEqual({ linhas: null, forma: 'pix' });
    const tres = [...duas, L('c', 'debito', '')];
    expect(removerLinha(tres, 'b').linhas).toHaveLength(2);
  });
});
