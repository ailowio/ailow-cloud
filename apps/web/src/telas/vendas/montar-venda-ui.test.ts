import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const fonte = readFileSync(new URL('./MontarVenda.tsx', import.meta.url), 'utf8');
const vendas = readFileSync(new URL('./Vendas.tsx', import.meta.url), 'utf8');

describe('MontarVenda UI (V03)', () => {
  it('paginação padrão continua 5', () => {
    expect(fonte).toMatch(/POR_PAGINA_PADRAO\s*=\s*5/);
  });

  it('D-V3: uma linha Escanear · Novo produto (dono) · Gerenciar · Finalizar; Catálogo sai da grade', () => {
    expect(fonte).toContain("id: 'novo-produto'");
    expect(fonte).toContain("rotulo: 'Novo produto'");
    expect(fonte).toContain('IconPlus');
    expect(fonte).toMatch(/perfil\s*===\s*'dono'/);
    expect(fonte).toMatch(/densidade="compacta"/);
    expect(fonte).toMatch(/cols=\{dono \? 4 : 3\}/);
    const ids = [...fonte.matchAll(/id:\s*'([^']+)'/g)].map((m) => m[1]);
    expect(ids.filter((id) => ['escanear', 'novo-produto', 'catalogo', 'gerenciar', 'fechar'].includes(id as string))).toEqual([
      'escanear',
      'novo-produto',
      'gerenciar',
      'fechar',
    ]);
    expect(fonte).toContain('WizardCatalogo');
    expect(fonte).toMatch(/id:\s*'fechar'[\s\S]*?destaque:\s*true/);
  });

  it('D-V3 / SU1: barra Catálogo | Lista | Filtros acima da busca (componente único); Catálogo embute o assistente', () => {
    // SU1: o SegmentedControl e os ícones saíram daqui para o componente BarraVisaoBusca (usado via BarraProdutos).
    expect(fonte).toContain('<BarraProdutos');
    expect(fonte).toMatch(/embutido/);
    expect(fonte.indexOf('<BarraProdutos')).toBeLessThan(fonte.indexOf('label="Buscar"'));
    const barra = readFileSync(new URL('../../componentes/BarraVisaoBusca.tsx', import.meta.url), 'utf8');
    expect(barra).toContain('SegmentedControl');
    expect(barra).toContain('IconList');
    expect(barra).toContain('IconLayoutGrid');
    expect(barra.indexOf("value: 'catalogo'")).toBeLessThan(barra.indexOf("value: 'lista'"));
  });

  it('Novo produto abre no fluxo da venda sem desmontar o carrinho (estado em Vendas)', () => {
    expect(vendas).toContain('NovoProduto');
    expect(vendas).toContain('criandoProduto');
    expect(vendas).toMatch(/useState<ItemVenda\[\]>\(\[\]\)/);
  });

  it('busca vazia usa sugestões e CartaoPecaVenda (amostra no card)', () => {
    expect(fonte).toContain('sugestoesVenda');
    expect(fonte).toContain('CartaoPecaVenda');
    expect(fonte).toContain('amostraDaCor');
  });

  it('VN-A4 / D-V4: aviso de estoque é toast de 5 s (avisarErro), sem Alert no fim da lista', () => {
    expect(fonte).toMatch(/DURACAO_AVISO_MS\s*=\s*5000/);
    expect(fonte).toMatch(/avisarErro\(mensagem,\s*DURACAO_AVISO_MS\)/);
    expect(fonte).not.toMatch(/setAviso|MENSAGEM_SEM_ESTOQUE/);
  });

  it('Buscar não tem autoFocus (teclado só ao tocar no campo)', () => {
    expect(fonte).toMatch(/label="Buscar"/);
    expect(fonte).not.toMatch(/\bautoFocus\b/);
  });
});
