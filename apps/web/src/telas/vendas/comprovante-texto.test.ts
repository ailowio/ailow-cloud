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
    // D-G12/C3-C4: formato novo do item (nome em negrito; "cor · tamanho · qtd × preço").
    expect(t).toContain('*Vestido*');
    expect(t).toContain('Azul · M · 2 × R$ 90,00');
    expect(t).toContain('Desconto: -R$');
    expect(t).toContain('Pix');
    expect(t).toContain('Agradecemos a preferência!');
  });

  it('a data é a do dia em São Paulo, não a do UTC (venda às 22:30 do dia 01/12)', () => {
    const t = textoDaVenda({ ...venda, criado_em: '2026-12-02T01:30:00.000Z' } as Venda);
    expect(t).toContain('01/12/2026');
    expect(t).not.toContain('02/12/2026');
  });
});
