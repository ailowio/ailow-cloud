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

  // D-G19/C6: acrescentar redivide o total entre TODAS as linhas (resto de centavos na última).
  it('adicionar linha: redivide o total igualmente e usa uma forma ainda não usada', () => {
    const duas = [L('a', 'pix', '40,00'), L('b', 'dinheiro', '')];
    const tres = adicionarLinha(10000, duas, () => 'c');
    expect(tres).toHaveLength(3);
    expect(tres.map((l) => l.texto)).toEqual(['33,33', '33,33', '33,34']);
    expect(tres[1]).toMatchObject({ id: 'b' });
    expect(tres[2]).toMatchObject({ id: 'c', forma: 'debito' });
    expect(resumoDivisao(10000, tres).fecha).toBe(true);
  });

  it('adicionar a 2ª e a 3ª linha redistribui a cada vez, mesmo com valor editado à mão', () => {
    const uma = iniciarDivisao('pix', () => 'x', 10000);
    expect(uma.map((l) => l.texto)).toEqual(['50,00', '50,00']);
    const editada = [{ ...uma[0]!, texto: '70,00' }, uma[1]!];
    expect(adicionarLinha(10000, editada, () => 'z').map((l) => l.texto)).toEqual(['33,33', '33,33', '33,34']);
  });

  it('R$ 96 em 2 formas dá 48,00 e 48,00', () => {
    expect(iniciarDivisao('pix', () => 'x', 9600).map((l) => l.texto)).toEqual(['48,00', '48,00']);
  });

  it('remover linha redivide o total entre as que sobram', () => {
    let n = 0;
    const id = () => `id${n++}`;
    const tres = adicionarLinha(10000, iniciarDivisao('pix', id, 10000), id);
    const x = removerLinha(tres, tres[0]!.id, 10000);
    expect(x.linhas!.map((l) => l.texto)).toEqual(['50,00', '50,00']);
  });

  it('remover linha: com 1 sobrando, volta ao caminho de 1 forma', () => {
    const duas = [L('a', 'pix', '40,00'), L('b', 'dinheiro', '')];
    expect(removerLinha(duas, 'b')).toEqual({ linhas: null, forma: 'pix' });
    const tres = [...duas, L('c', 'debito', '')];
    expect(removerLinha(tres, 'b').linhas).toHaveLength(2);
  });
});
