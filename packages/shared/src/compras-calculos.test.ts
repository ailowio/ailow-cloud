import { describe, expect, it } from 'vitest';
import {
  linkPedidoWhatsApp,
  normalizarCnpj,
  parcelasFecham,
  textoDoPedido,
  totalDoPedido,
} from './compras-calculos.js';

// RF-COM-03/04, RN-01/11. Totais feitos na mão: 2 × R$ 45,00 = R$ 90,00.

describe('total do pedido (RN-01)', () => {
  it('soma quantidade × custo em centavos', () => {
    expect(totalDoPedido([{ quantidade: 2, custoCentavos: 4500 }])).toEqual({ ok: true, totalCentavos: 9000 });
  });

  it('sem itens não fecha', () => {
    expect(totalDoPedido([])).toEqual({ ok: false, erro: 'sem_itens' });
  });
});

describe('parcelas do recebimento (RN-11)', () => {
  it('duas parcelas somam o total', () => {
    expect(parcelasFecham(9000, [5000, 4000])).toEqual({ ok: true });
  });

  it('parcela que não fecha o total é recusada (a mais ou a menos)', () => {
    expect(parcelasFecham(9000, [9001])).toEqual({ ok: false, erro: 'parcelas_divergem' });
    expect(parcelasFecham(9000, [8999])).toEqual({ ok: false, erro: 'parcelas_divergem' });
  });

  it('sem parcelas ou valor zero é recusado', () => {
    expect(parcelasFecham(9000, [])).toEqual({ ok: false, erro: 'sem_parcelas' });
    expect(parcelasFecham(9000, [0])).toEqual({ ok: false, erro: 'parcela_invalida' });
  });
});

describe('texto e link do WhatsApp (RF-COM-03)', () => {
  // D-G12/D6: o formato do texto do pedido mudou (produto, cor, tamanho, valores, total); as asserções antigas foram trocadas.
  const NOME_LONGO = 'Vestido Midi Plissado de Viscose com Forro e Cinto Removível Coleção Verão';
  const itens = [
    { codigo: '0001-M-PRE', nome: 'Camiseta Básica', cor: 'Preto', tamanho: 'M', quantidade: 2, custoUnitarioCentavos: 4500 },
    { codigo: '0002-G-BRA', nome: NOME_LONGO, cor: 'Off White', tamanho: 'G', quantidade: 1, custoUnitarioCentavos: 12090 },
    { codigo: '0003-U-AZU', nome: 'Boné', cor: 'Azul', tamanho: 'U', quantidade: 10, custoUnitarioCentavos: 1999 },
  ];

  it('cada item vira um bloco: produto em negrito, cor · tamanho · código, qtd × unitário e subtotal; total em negrito', () => {
    const texto = textoDoPedido({ numero: 3, loja: 'Marcant Modas', data: '2026-12-02', itens });
    expect(texto).toBe(
      [
        '\u{1F4CB} *Pedido de compra 3*\nMarcant Modas · 02/12/2026',
        '*Camiseta Básica*\nPreto · M · 0001-M-PRE\n2 × R$ 45,00\nSubtotal: R$ 90,00',
        `*${NOME_LONGO}*\nOff White · G · 0002-G-BRA\n1 × R$ 120,90\nSubtotal: R$ 120,90`,
        '*Boné*\nAzul · U · 0003-U-AZU\n10 × R$ 19,99\nSubtotal: R$ 199,90',
        '*Total: R$ 410,80*\nPode confirmar o recebimento deste pedido? Obrigado! \u{1F64F}',
      ].join('\n\n'),
    );
  });

  it('sem loja nem data só o título; sem nome de produto cai para o código', () => {
    const texto = textoDoPedido({
      numero: 1,
      itens: [{ codigo: '0001-M-PRE', nome: '', cor: 'Preto', tamanho: 'M', quantidade: 1, custoUnitarioCentavos: 100 }],
    });
    expect(texto.startsWith('\u{1F4CB} *Pedido de compra 1*\n\n')).toBe(true);
    expect(texto).toContain('*0001-M-PRE*\nPreto · M · 0001-M-PRE');
  });

  it('o emoji do título é 1 code point abaixo de U+1F9FE (aparelhos antigos)', () => {
    const emoji = [...textoDoPedido({ numero: 1, itens })][0] ?? '';
    expect(emoji.codePointAt(0)).toBeGreaterThan(0x1f000);
    expect(emoji.codePointAt(0)).toBeLessThan(0x1f9fe);
    expect([...emoji]).toHaveLength(1);
  });

  it('o link wa.me decodifica para o mesmo texto', () => {
    const texto = textoDoPedido({ numero: 3, loja: 'Marcant Modas', data: '2026-12-02', itens });
    const link = linkPedidoWhatsApp('11987654321', texto);
    expect(link.startsWith('https://wa.me/5511987654321?text=')).toBe(true);
    expect(decodeURIComponent(link.split('?text=')[1] ?? '')).toBe(texto);
    expect(link).toBe(`https://wa.me/5511987654321?text=${encodeURIComponent(texto)}`);
  });
});

describe('CNPJ opcional', () => {
  it('aceita máscara e devolve 14 dígitos', () => {
    expect(normalizarCnpj('12.345.678/0001-95')).toBe('12345678000195');
  });

  it('vazio vira null; tamanho errado também', () => {
    expect(normalizarCnpj('')).toBeNull();
    expect(normalizarCnpj('123')).toBeNull();
  });
});
