import { describe, expect, it } from 'vitest';
import { rotuloParcelaDaConta, tituloDaConta } from './rotulos';

// S20 · E1: o título da conta a pagar de compra é "Pedido N · Fornecedor X"; despesa manual fica como está.
describe('título da conta a pagar', () => {
  it('parcela de compra: "Pedido N · Fornecedor X" e a posição "1/2"', () => {
    const c = { descricao: 'Pedido 7 · parcela 1', pedido_numero: 7, fornecedor_nome: 'Atelier Sol', parcela_numero: 1, parcelas_total: 2 };
    expect(tituloDaConta(c)).toBe('Pedido 7 · Atelier Sol');
    expect(rotuloParcelaDaConta(c)).toBe('parcela 1/2');
  });

  it('nome comprido do fornecedor não é truncado', () => {
    const nome = 'Confecções Maria das Graças e Filhos de Todos os Santos Ltda';
    expect(tituloDaConta({ descricao: 'x', pedido_numero: 12, fornecedor_nome: nome })).toBe(`Pedido 12 · ${nome}`);
  });

  it('despesa manual e conta sem pedido seguem com a descrição (ou "Conta")', () => {
    expect(tituloDaConta({ descricao: 'Luz', pedido_numero: null, fornecedor_nome: null })).toBe('Luz');
    expect(tituloDaConta({ descricao: null })).toBe('Conta');
    expect(rotuloParcelaDaConta({ descricao: 'Luz' })).toBeNull();
  });

  it('pedido sem fornecedor legível mostra só o número', () => {
    expect(tituloDaConta({ descricao: 'x', pedido_numero: 3, fornecedor_nome: null })).toBe('Pedido 3');
  });
});
