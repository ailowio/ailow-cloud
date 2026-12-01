import { beforeEach, describe, expect, it, vi } from 'vitest';

const show = vi.fn();
const clean = vi.fn();
vi.mock('@mantine/notifications', () => ({ notifications: { show, clean } }));

const { avisarErro } = await import('./avisos');

describe('avisarErro', () => {
  beforeEach(() => {
    show.mockClear();
    clean.mockClear();
  });

  it('padrão continua 6 s, vermelho, um toast por vez', () => {
    avisarErro('falhou');
    expect(clean).toHaveBeenCalledTimes(1);
    expect(show).toHaveBeenCalledWith({ message: 'falhou', color: 'red', autoClose: 6000 });
  });

  it('VN-A4 / D-V4: duração opcional (5 s para o aviso de estoque)', () => {
    avisarErro('Peça sem estoque — chame o Dono', 5000);
    expect(show).toHaveBeenCalledWith({ message: 'Peça sem estoque — chame o Dono', color: 'red', autoClose: 5000 });
  });
});
