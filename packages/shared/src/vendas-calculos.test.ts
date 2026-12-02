import { describe, expect, it } from 'vitest';
import {
  calcularFechamento,
  celularSuspeito,
  linkComprovanteWhatsApp,
  textoDoComprovante,
  totaisDaVenda,
} from './vendas-calculos.js';

// RN-01/02/05/07, RF-VEN-05/06/07/09. Os totais abaixo foram feitos na mão (TEST-07): 8.990 × 10% = 899.

describe('fechamento da venda (RN-02)', () => {
  const umaPeca = [{ precoCentavos: 8990, quantidade: 1 }];

  it('10% de R$ 89,90 vira R$ 8,99 de desconto e o Pix fecha em R$ 80,91', () => {
    expect(calcularFechamento(umaPeca, { tipo: 'percentual', percentual: 10 }, [8091])).toEqual({
      ok: true,
      subtotalCentavos: 8990,
      descontoCentavos: 899,
      totalCentavos: 8091,
    });
  });

  it('desconto em reais (R$ 10,00) sai do subtotal e duas formas somam o total', () => {
    expect(calcularFechamento(umaPeca, { tipo: 'valor', centavos: 1000 }, [4000, 3990])).toEqual({
      ok: true,
      subtotalCentavos: 8990,
      descontoCentavos: 1000,
      totalCentavos: 7990,
    });
  });

  it('sem desconto, o total é a soma das peças (2 × R$ 89,90)', () => {
    expect(calcularFechamento([{ precoCentavos: 8990, quantidade: 2 }], { tipo: 'nenhum' }, [17980])).toEqual({
      ok: true,
      subtotalCentavos: 17980,
      descontoCentavos: 0,
      totalCentavos: 17980,
    });
  });

  it('1% de R$ 0,50 não gera centavo (trunca; nunca ponto flutuante)', () => {
    expect(calcularFechamento([{ precoCentavos: 50, quantidade: 1 }], { tipo: 'percentual', percentual: 1 }, [50])).toEqual({
      ok: true,
      subtotalCentavos: 50,
      descontoCentavos: 0,
      totalCentavos: 50,
    });
  });

  it('os totais existem antes de o pagamento fechar a conta', () => {
    expect(totaisDaVenda(umaPeca, { tipo: 'nenhum' })).toEqual({
      ok: true,
      subtotalCentavos: 8990,
      descontoCentavos: 0,
      totalCentavos: 8990,
    });
  });

  it('desconto de 100% fecha com total zero e sem pagamento', () => {
    expect(calcularFechamento(umaPeca, { tipo: 'percentual', percentual: 100 }, [])).toEqual({
      ok: true,
      subtotalCentavos: 8990,
      descontoCentavos: 8990,
      totalCentavos: 0,
    });
  });

  it('recusa desconto maior que o subtotal (o total não fica negativo)', () => {
    expect(calcularFechamento(umaPeca, { tipo: 'valor', centavos: 8991 }, [])).toEqual({
      ok: false,
      erro: 'desconto_acima_do_subtotal',
    });
  });

  it('recusa pagamento que não soma o total, inclusive a falta de um centavo', () => {
    expect(calcularFechamento(umaPeca, { tipo: 'nenhum' }, [8989])).toEqual({ ok: false, erro: 'pagamentos_divergem' });
    expect(calcularFechamento(umaPeca, { tipo: 'nenhum' }, [8991])).toEqual({ ok: false, erro: 'pagamentos_divergem' });
    expect(calcularFechamento(umaPeca, { tipo: 'nenhum' }, [])).toEqual({ ok: false, erro: 'pagamentos_divergem' });
  });

  it('total zero não aceita pagamento, e carrinho vazio não fecha', () => {
    expect(calcularFechamento(umaPeca, { tipo: 'percentual', percentual: 100 }, [1])).toEqual({
      ok: false,
      erro: 'pagamentos_divergem',
    });
    expect(calcularFechamento([], { tipo: 'nenhum' }, [])).toEqual({ ok: false, erro: 'sem_itens' });
  });
});

describe('celular suspeito no relatório (RF-VEN-09, D8)', () => {
  it('marca número com o final todo igual ou em sequência', () => {
    expect(celularSuspeito('11911111111')).toBe(true);
    expect(celularSuspeito('99999999999')).toBe(true);
    expect(celularSuspeito('11912345678')).toBe(true);
    expect(celularSuspeito('11987654321')).toBe(true);
  });

  it('não marca um celular comum', () => {
    expect(celularSuspeito('11987651234')).toBe(false);
    expect(celularSuspeito('21998877665')).toBe(false);
  });
});

describe('texto do comprovante (RF-VEN-07)', () => {
  it('leva o número da venda, a peça e o total em reais, sem dado a mais', () => {
    const texto = textoDoComprovante({
      numero: 12,
      itens: [{ nome: 'Tomara que caia', quantidade: 1, tamanho: 'M', cor: 'Vermelho', totalCentavos: 8990 }],
      totalCentavos: 8990,
    });
    expect(texto).toContain('Venda 12');
    expect(texto).toContain('Tomara que caia');
    expect(texto).toContain('R$ 89,90');
    expect(texto).not.toContain('custo');
  });

  it('o link do WhatsApp abre a conversa com esse texto', () => {
    const link = linkComprovanteWhatsApp('11987651234', 'Venda 12');
    expect(link.startsWith('https://wa.me/5511987651234?text=')).toBe(true);
    expect(decodeURIComponent(link.split('text=')[1] ?? '')).toBe('Venda 12');
  });
});

// D-V11 muda o formato do texto (VP-C1); D-V5: "Tamanho: M · Cor: Vermelho" por item.
describe('comprovante formatado para o WhatsApp (VP-C1, D-V11, D-V5)', () => {
  const um = {
    numero: 12,
    data: '2026-12-01',
    itens: [{ nome: 'Tomara que caia', quantidade: 1, tamanho: 'M', cor: 'Vermelho', totalCentavos: 8990 }],
    totalCentavos: 8990,
    pagamentos: [{ forma: 'pix' as const, valorCentavos: 8990 }],
  };

  // D-G12/C3-C4: formato novo (blocos por item separados por linha em branco, nome em negrito, sem traços).
  it('1 item: cabeçalho padrão, venda e data, item em bloco, totais, forma e agradecimento', () => {
    expect(textoDoComprovante(um)).toBe(
      [
        '📋 *Comprovante de compra*\nVenda 12 · 01/12/2026',
        '*Tomara que caia*\nVermelho · M · 1 × R$ 89,90\nSubtotal do item: R$ 89,90',
        'Subtotal: R$ 89,90\n*Total: R$ 89,90*',
        '*Pagamento*\nPix: R$ 89,90',
        'Agradecemos a preferência! 🙏',
      ].join('\n\n'),
    );
  });

  it('3 itens (um com nome longo): cada item em bloco próprio, separado por linha em branco, nome em negrito', () => {
    const texto = textoDoComprovante({
      ...um,
      itens: [
        { nome: 'Calcinha Renda Plus', quantidade: 3, tamanho: 'GG', cor: 'Preto', totalCentavos: 8970 },
        { nome: 'Sutiã', quantidade: 1, tamanho: '42', cor: 'Nude', totalCentavos: 5990 },
        { nome: 'Meia', quantidade: 2, totalCentavos: 2000 },
      ],
      totalCentavos: 16960,
      pagamentos: [{ forma: 'pix', valorCentavos: 16960 }],
    });
    const blocos = texto.split('\n\n');
    expect(blocos).toContain('*Calcinha Renda Plus*\nPreto · GG · 3 × R$ 29,90\nSubtotal do item: R$ 89,70');
    expect(blocos).toContain('*Sutiã*\nNude · 42 · 1 × R$ 59,90\nSubtotal do item: R$ 59,90');
    expect(blocos).toContain('*Meia*\n2 × R$ 10,00\nSubtotal do item: R$ 20,00');
    // o preço da Calcinha não encosta no próximo item: há uma linha em branco entre os dois.
    expect(texto).toContain('Subtotal do item: R$ 89,70\n\n*Sutiã*');
    expect(texto).toContain('*Total: R$ 169,60*');
    expect(texto).not.toMatch(/-{5,}/);
  });

  it('o emoji do título é um emoji Unicode de 1 code point (sem variação), e o link o devolve igual', () => {
    const texto = textoDoComprovante(um);
    const emoji = [...texto][0] ?? '';
    expect(emoji).toMatch(/^\p{Extended_Pictographic}$/u);
    expect(emoji.codePointAt(0)).toBeLessThan(0x1f9fe); // repertório anterior ao Unicode 11 (🧾 chegava como "?")
    const link = linkComprovanteWhatsApp('11987651234', texto);
    const codificado = link.split('text=')[1] ?? '';
    expect(codificado).toMatch(/^%F0%9F%93%8B/); // UTF-8 do emoji, nunca "?" literal
    expect(codificado).not.toContain('?');
    expect(decodeURIComponent(codificado)).toBe(texto);
    const bytes = (s: string) => [...new TextEncoder().encode(s)];
    expect(bytes(decodeURIComponent(codificado))).toEqual(bytes(texto));
  });

  it('com o nome da loja, ele vira o título em negrito', () => {
    const texto = textoDoComprovante({ ...um, loja: 'Boutique Flor' });
    expect(texto.split('\n')[0]).toBe('📋 *Boutique Flor*'); // D-G12/C3-C4: emoji do título
    expect(texto).not.toContain('Comprovante de compra');
  });

  it('2 itens: um bloco por item, na ordem, com o valor de cada um', () => {
    const texto = textoDoComprovante({
      ...um,
      itens: [
        { nome: 'Vestido', quantidade: 2, tamanho: 'P', cor: 'Azul', totalCentavos: 20000 },
        { nome: 'Cinto', quantidade: 1, tamanho: 'Único', cor: 'Preto', totalCentavos: 4990 },
      ],
      totalCentavos: 24990,
      pagamentos: [{ forma: 'dinheiro', valorCentavos: 24990 }],
    });
    // D-G12/C3-C4: formato do item.
    expect(texto).toContain('*Vestido*\nAzul · P · 2 × R$ 100,00\nSubtotal do item: R$ 200,00');
    expect(texto).toContain('*Cinto*\nPreto · Único · 1 × R$ 49,90\nSubtotal do item: R$ 49,90');
    expect(texto.indexOf('Vestido')).toBeLessThan(texto.indexOf('Cinto'));
    expect(texto).toContain('*Total: R$ 249,90*');
  });

  it('com desconto, mostra a linha do desconto antes do total; sem desconto, não mostra', () => {
    const com = textoDoComprovante({ ...um, descontoCentavos: 1000, totalCentavos: 7990, pagamentos: [{ forma: 'pix', valorCentavos: 7990 }] });
    expect(com).toContain('Desconto: -R$ 10,00');
    expect(com.indexOf('Desconto')).toBeLessThan(com.indexOf('*Total'));
    expect(textoDoComprovante(um)).not.toContain('Desconto');
    expect(textoDoComprovante({ ...um, descontoCentavos: 0 })).not.toContain('Desconto');
  });

  it('2 formas de pagamento: uma linha por forma, com rótulo em português', () => {
    const texto = textoDoComprovante({
      ...um,
      pagamentos: [
        { forma: 'debito', valorCentavos: 5000 },
        { forma: 'credito', valorCentavos: 3990 },
      ],
    });
    expect(texto).toContain('Débito: R$ 50,00\nCrédito: R$ 39,90');
  });

  it('nome com acento e emoji passa inteiro, e o link do WhatsApp decodifica de volta para o mesmo texto', () => {
    const texto = textoDoComprovante({
      ...um,
      loja: 'Ateliê da Zé 💐',
      itens: [{ nome: 'Saia plissada ação ✨', quantidade: 1, tamanho: 'G', cor: 'Verde-água', totalCentavos: 8990 }],
    });
    expect(texto).toContain('Ateliê da Zé 💐');
    expect(texto).toContain('*Saia plissada ação ✨*'); // D-G12/C3-C4: nome em negrito
    const link = linkComprovanteWhatsApp('11987651234', texto);
    expect(link).not.toContain('\n');
    expect(decodeURIComponent(link.split('text=')[1] ?? '')).toBe(texto);
  });

  it('sem custo e sem dado a mais', () => {
    expect(textoDoComprovante(um)).not.toMatch(/custo/i);
  });
});
