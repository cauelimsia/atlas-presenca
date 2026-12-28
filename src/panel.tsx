import { atom, Button, Callout, Card, Heading, Input, plugin, read, Row, set, Stack, Switch, Text, type PanelContext } from 'orca'
import type { Conexao, Estado } from './protocol'

const estado = atom<Estado | null>(null)
const novoId = atom('')

const AVISO: Record<Exclude<Conexao, 'conectado'>, { titulo: string; texto: string }> = {
  'sem-id': { titulo: 'Falta o ID do aplicativo', texto: 'Crie o aplicativo no portal do Discord e cole o número abaixo.' },
  'sem-discord': { titulo: 'Sem conexão com o Discord', texto: 'Abra o Discord do computador. Tento de novo a cada minuto.' },
  recusado: { titulo: 'O Discord recusou o cartão', texto: 'Tento de novo a cada minuto.' },
  pausado: { titulo: 'Presença pausada', texto: 'Nada aparece no seu perfil.' },
  descansando: { titulo: 'Fora do ar por falta de atividade', texto: 'Volta sozinha quando um agente começar a trabalhar.' }
}

export function setup(ctx: PanelContext): void {
  ctx.subscriptions.push(plugin.on('presenca.mudou', (novo) => set(estado, novo)))
  void plugin.request('presenca.estado').then((novo) => set(estado, novo))
}

async function salvarId(): Promise<void> {
  set(estado, await plugin.request('presenca.definirId', { id: read(novoId) }))
}

export default function Panel() {
  const e = read(estado)
  if (!e) return <Text muted>Carregando...</Text>
  const aviso = e.conexao === 'conectado' ? null : AVISO[e.conexao]
  return (
    <Stack gap="md">
      <Heading>Atlas Presença</Heading>
      <Switch
        label="Mostrar no Discord"
        checked={e.ativo}
        onChange={async (ativo) => set(estado, await plugin.request('presenca.ativar', { ativo }))}
      />
      {aviso ? (
        <Callout title={aviso.titulo} tone="warning">
          <Text>{aviso.texto}</Text>
          {e.erro ? <Text muted size="xs">{e.erro}</Text> : null}
        </Callout>
      ) : null}
      {e.conexao === 'sem-id' ? (
        <Row gap="xs">
          <Input label="ID do aplicativo" value={read(novoId)} maxLength={20} onChange={(v) => set(novoId, v)} />
          <Button onPress={salvarId}>Salvar</Button>
        </Row>
      ) : null}
      {e.frase ? (
        <Card title="Atlas Company" description={e.conexao === 'conectado' ? 'No ar agora' : 'Prévia'}>
          <Text>{e.frase}</Text>
          {e.contagem ? <Text muted>{e.contagem}</Text> : null}
        </Card>
      ) : null}
      {e.frase ? (
        <Button variant="ghost" onPress={async () => set(estado, await plugin.request('presenca.trocar'))}>
          Trocar a frase
        </Button>
      ) : null}
      <Text muted size="xs">
        O Discord recebe só a frase, a contagem de agentes e de entregas e o tempo. Nome de projeto nunca sai daqui.
      </Text>
    </Stack>
  )
}
