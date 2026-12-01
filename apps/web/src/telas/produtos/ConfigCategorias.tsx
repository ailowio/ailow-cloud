import { useState } from 'react';
import { ActionIcon } from '@mantine/core';
import { IconSettings } from '@tabler/icons-react';
import type { Api } from '../../api/endpoints';
import { type AbaGerenciar, GerenciarProdutos } from './GerenciarProdutos';

const ROTULO_BOTAO: Record<AbaGerenciar, string> = {
  categorias: 'Configurar categorias',
  tamanhos: 'Configurar tamanhos',
  cores: 'Configurar cores',
  eixos: 'Configurar eixos',
  medidas: 'Configurar medidas',
};

/**
 * Engrenagem de configuração do "Novo produto" (S10; ADR 017): abre o pop-up de gerenciar produtos (categorias,
 * tamanhos, cores e eixos), na aba do passo em que a pessoa está. Ao fechar, `aoFechar` avisa para a tela buscar de novo
 * (o assistente não perde o que já foi preenchido).
 */
export function BotaoConfigCategorias(props: { api: Api; aoFechar: () => void; aba?: AbaGerenciar }) {
  const inicial = props.aba ?? 'categorias';
  const [aberto, setAberto] = useState(false);
  return (
    <>
      <ActionIcon variant="default" size={48} aria-label={ROTULO_BOTAO[inicial]} onClick={() => setAberto(true)}>
        <IconSettings aria-hidden />
      </ActionIcon>
      {aberto && (
        <GerenciarProdutos
          api={props.api}
          abaInicial={inicial}
          aoFechar={() => {
            setAberto(false);
            props.aoFechar();
          }}
        />
      )}
    </>
  );
}
