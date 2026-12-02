import { describe, expect, it } from 'vitest';
import { tituloDaConta } from './rotulos';

// S22 · E4: o título da conta de venda é "Venda N · cliente"; sem cliente, "Sem cliente".
describe('título da conta de venda (S22 · E4)', () => {
  it('venda com cliente', () => {
    expect(tituloDaConta({ descricao: 'Venda 7', venda_numero: 7, cliente_nome: 'Maria Souza' })).toBe('Venda 7 · Maria Souza');
  });
  it('venda sem cliente', () => {
    expect(tituloDaConta({ descricao: 'Venda 7', venda_numero: 7, cliente_nome: null })).toBe('Venda 7 · Sem cliente');
    expect(tituloDaConta({ descricao: 'Venda 7', venda_numero: 7 })).toBe('Venda 7 · Sem cliente');
  });
  it('receita manual e parcela de compra seguem como antes', () => {
    expect(tituloDaConta({ descricao: 'Sinal de encomenda', venda_numero: null })).toBe('Sinal de encomenda');
    expect(tituloDaConta({ descricao: null })).toBe('Conta');
    expect(tituloDaConta({ descricao: 'x', pedido_numero: 3, fornecedor_nome: 'Atelier' })).toBe('Pedido 3 · Atelier');
  });
});
