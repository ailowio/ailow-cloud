import { useContext, useState } from 'react';
import { flushSync } from 'react-dom';
import { Button, Stack, Text } from '@mantine/core';
import { IconFileText, IconPrinter, IconReceipt2 } from '@tabler/icons-react';
import type { Venda } from '@ailow/shared';
import type { Api } from '../../api/endpoints';
import { Modal } from '../../componentes/navegacao';
import { SessaoContexto } from '../../componentes/sessao';
import { fecharModal } from '../config/comum';
import { FolhaImpressao } from './FolhaImpressao';
import { type FormatoImpressao, imprimirNoFormato, rotuloDoFormato } from './impressao';

/** "Imprimir" -> escolha A4 | Térmica 80 mm -> folha própria no papel (VP-C3 / D-V10). */
export function BotaoImprimir(props: { api: Api; venda: Venda }) {
  const sessao = useContext(SessaoContexto);
  const [escolhendo, setEscolhendo] = useState(false);
  const [loja, setLoja] = useState<string | null>(null);
  const [imprimindo, setImprimindo] = useState(false);

  async function escolher(f: FormatoImpressao) {
    // GET /empresa é só do Dono: o Vendedor imprime sem o nome da loja.
    const nome = sessao?.perfil === 'dono' ? await props.api.empresa().then((e) => e.nome).catch(() => null) : null;
    flushSync(() => {
      setLoja(nome);
      setImprimindo(true);
    });
    imprimirNoFormato(f, () => {
      setImprimindo(false);
      setEscolhendo(false);
    });
  }

  return (
    <>
      <Button h={48} variant="default" leftSection={<IconPrinter aria-hidden />} onClick={() => setEscolhendo(true)}>
        Imprimir
      </Button>
      <Modal opened={escolhendo} onClose={() => setEscolhendo(false)} title="Imprimir comprovante" closeButtonProps={fecharModal}>
        <Stack gap="sm">
          <Text c="dimmed">Escolha o papel.</Text>
          {(['a4', 'termica'] as const).map((f) => (
            <Button
              key={f}
              h={72}
              variant="default"
              leftSection={f === 'a4' ? <IconFileText size={32} stroke={1.75} aria-hidden /> : <IconReceipt2 size={32} stroke={1.75} aria-hidden />}
              onClick={() => void escolher(f)}
              data-formato={f}
            >
              {rotuloDoFormato(f)}
            </Button>
          ))}
        </Stack>
      </Modal>
      {imprimindo && <FolhaImpressao venda={props.venda} loja={loja} />}
    </>
  );
}
