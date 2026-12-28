// Worker inteiro contra um Discord de mentira: um pipe local que fala o mesmo protocolo.
import net from 'node:net'
import os from 'node:os'
import path from 'node:path'
import { assert, mockHost, mountWorker, test } from 'orca/testing'
import { createFrameDecoder, encodeFrame } from './discord/ipc'
import { animacao } from './cartao'
import * as main from './worker'

const ID = '123456789012345678'
const NOME = process.pid + '-' + Date.now()
const PIPE = process.platform === 'win32' ? '\\\\.\\pipe\\atlas-presenca-' + NOME : path.join(os.tmpdir(), 'ap-' + NOME)

async function discordFalso() {
  const recebidos: any[] = []
  const abertos = new Set<net.Socket>()
  const servidor = net.createServer((s) => {
    abertos.add(s)
    const ler = createFrameDecoder((op: number, dados: any) => {
      recebidos.push(dados)
      if (op === 0) s.write(encodeFrame(1, { cmd: 'DISPATCH', evt: 'READY', data: {} }))
      else if (op === 1) s.write(encodeFrame(1, { cmd: dados.cmd, nonce: dados.nonce, evt: null, data: {} }))
    })
    s.on('data', (parte) => ler.push(parte))
    s.on('error', () => {})
  })
  await new Promise<void>((ok) => servidor.listen(PIPE, ok))
  return {
    atividades: () => recebidos.filter((r) => r.cmd === 'SET_ACTIVITY').map((r) => r.args.activity),
    fechar: () =>
      new Promise<void>((ok) => {
        servidor.close(() => ok())
        for (const s of abertos) s.destroy()
      })
  }
}

const UM_AGENTE = [{ terminalId: 't', title: 'CONVERSA SECRETO', agent: 'claude', state: 'working', stateStartedAt: Date.now() }]

function host(settings: Record<string, any> = {}, agents: any[] = UM_AGENTE) {
  return mockHost({
    settings: { applicationId: ID, ...settings },
    results: {
      'workspace.list': {
        workspaces: [
          { id: 'w1', kind: 'folder', name: 'CLIENTE SECRETO', project: 'PROJETO SECRETO', path: 'C:/SECRETO', branch: 'SECRETO', hostId: null }
        ],
        truncated: false
      },
      'agents.list': {
        agents
      },
      'statusBar.update': { ok: true }
    }
  } as any)
}

test('envia o cartão, não vaza nomes, pausa e limpa ao sair', async () => {
  process.env.ORCA_PRESENCE_DISCORD_IPC = PIPE
  const discord = await discordFalso()
  const worker = await mountWorker(main as any, { host: host() })
  const e = await worker.request('presenca.estado')
  assert.equal(e.erro, null)
  assert.equal(e.conexao, 'conectado')
  const [cartao] = discord.atividades()
  assert.equal(cartao.state, '1 agente trabalhando')
  assert.equal(cartao.type, 3)
  const esperada = new Date().getHours() < 5 ? 'madrugada' : 'trabalhando'
  assert.equal(cartao.assets.large_image, `https://atlascompanyia.com.br/presenca/${esperada === 'trabalhando' ? 'trabalhando-v2' : esperada}.gif`)
  assert.equal(cartao.assets.large_url, 'https://atlascompanyia.com.br/')
  assert.equal(cartao.status_display_type, 2)
  assert.equal(JSON.stringify(discord.atividades()).includes('SECRETO'), false)

  const outra = await worker.request('presenca.trocar')
  assert.equal(outra.frase !== e.frase, true)
  assert.equal(discord.atividades().at(-1).details, outra.frase)

  await worker.request('presenca.previa', { cena: 'caos' })
  assert.equal(discord.atividades().at(-1).assets.large_image, 'https://atlascompanyia.com.br/presenca/caos.gif')
  await worker.request('presenca.previa', { cena: '' })
  assert.equal(discord.atividades().at(-1).assets.large_image, cartao.assets.large_image)

  assert.equal((await worker.request('presenca.ativar', { ativo: false })).conexao, 'pausado')
  assert.equal(discord.atividades().at(-1), null)
  assert.equal((await worker.request('presenca.ativar', { ativo: true })).conexao, 'conectado')
  assert.deepEqual(worker.refusals, [])
  await worker.deactivate()
  assert.equal(discord.atividades().at(-1), null)
  await discord.fechar()
})

const agente = (id: string, state: string, ha = 0) => ({ terminalId: id, title: 'x', agent: 'claude', state, stateStartedAt: Date.now() - ha })
const gif = animacao

test('entrega de verdade vira festa; resposta curta e a de antes de abrir não', async () => {
  process.env.ORCA_PRESENCE_DISCORD_IPC = PIPE
  const discord = await discordFalso()
  const agentes: any[] = [agente('a', 'working', 5 * 60_000), agente('b', 'done'), agente('c', 'working', 1_000)]
  const worker = await mountWorker(main as any, { host: host({}, agentes) })
  const ultimo = () => discord.atividades().at(-1)
  try {
    assert.equal(ultimo().state, '2 agentes trabalhando')
    agentes[2] = agente('c', 'done')
    await worker.request('presenca.trocar')
    assert.equal(ultimo().state, '1 agente trabalhando')
    assert.equal(ultimo().assets.large_image === gif('festa'), false)
    agentes[0] = agente('a', 'done')
    await worker.request('presenca.trocar')
    assert.equal(ultimo().state, '1 entrega hoje')
    assert.equal(ultimo().assets.large_image, gif('festa'))
  } finally {
    await worker.deactivate()
    await discord.fechar()
  }
})

test('a décima entrega do dia mostra o marco', async () => {
  process.env.ORCA_PRESENCE_DISCORD_IPC = PIPE
  const discord = await discordFalso()
  const agentes: any[] = Array.from({ length: 10 }, (_, i) => agente('t' + i, 'working', 5 * 60_000 + i))
  const worker = await mountWorker(main as any, { host: host({}, agentes) })
  try {
    // Horários diferentes: é o horário que identifica cada entrega.
    for (let i = 0; i < 10; i++) agentes[i] = agente('t' + i, 'done', i)
    await worker.request('presenca.trocar')
    assert.equal(discord.atividades().at(-1).state, '10 entregas hoje')
    assert.equal(discord.atividades().at(-1).assets.large_image, gif('marco'))
  } finally {
    await worker.deactivate()
    await discord.fechar()
  }
})

test('a cena troca sozinha quando agentes entram e saem', async () => {
  process.env.ORCA_PRESENCE_DISCORD_IPC = PIPE
  const discord = await discordFalso()
  const agentes: any[] = [agente('a', 'working')]
  const worker = await mountWorker(main as any, { host: host({}, agentes) })
  const noite = new Date().getHours() < 5
  try {
    for (const [n, cena] of [[1, 'trabalhando'], [3, 'equipe'], [6, 'caos'], [4, 'equipe']] as const) {
      agentes.length = 0
      for (let i = 0; i < n; i++) agentes.push(agente('t' + i, 'working'))
      await worker.request('presenca.trocar')
      assert.equal(discord.atividades().at(-1).assets.large_image, gif(noite ? 'madrugada' : cena))
    }
    agentes.push(agente('z', 'waiting'))
    await worker.request('presenca.trocar')
    assert.equal(discord.atividades().at(-1).state, '4 agentes, 1 esperando')
  } finally {
    await worker.deactivate()
    await discord.fechar()
  }
})

test('sem ID não conecta e sem Discord avisa', async () => {
  process.env.ORCA_PRESENCE_DISCORD_IPC = PIPE + '-inexistente'
  const semId = await mountWorker(main as any, { host: host({ applicationId: '' }) })
  assert.equal((await semId.request('presenca.estado')).conexao, 'sem-id')
  await semId.deactivate()
  const fechado = await mountWorker(main as any, { host: host() })
  assert.equal((await fechado.request('presenca.estado')).conexao, 'sem-discord')
  await fechado.deactivate()
})
