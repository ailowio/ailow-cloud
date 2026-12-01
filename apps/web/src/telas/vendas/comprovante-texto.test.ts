import { describe, expect, it } from 'vitest';
import type { Venda } from '@ailow/shared';
import { textoDaVenda } from './comprovante-texto';

const venda = {
  numero: 7,
  criado_em: '2026-12-01T15:00:00.000Z',
  total_centavos: 17000,
  desconto_centavos: 1000,
  pagamentos: [{ forma: 'pix', valor_centavos: 17000 }],
  itens: [{ nome: 'Vestido', quantidade: 2, tamanho: 'M', cor: 'Azul', preco_unitario_centavos: 9000 }],
} as unknown as Venda;

describe('textoDaVenda (comprovante do WhatsApp, compartilhado entre Comprovante e DetalheVenda)', () => {
  it('traz tamanho, cor, desconto, total e forma de pagamento', () => {
    const t = textoDaVenda(venda);
    expect(t).toContain('2× Vestido');
    expect(t).toContain('Tamanho: M · Cor: Azul');
    expect(t).toContain('Desconto: -R$');
    expect(t).toContain('Pix');
    expect(t).toContain('Agradecemos a preferência!');
  });
});
