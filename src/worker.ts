// Lê o estado dos agentes no Orca e envia o cartão ao Discord deste computador.
import type { OrcaWorkerApi } from 'orca/worker'
import {
  ehCena,
  ENTRE_FESTAS_MS,
  FESTA_MS,
  lerPlacar,
  MARCO_MS,
  marcoBatido,
  medirTrabalho,
  montarCartao,
  resumir,
  somarEntregas,
  SUMIR_MS,
  type Agente,
  type Resumo,
  type Trabalho
} from './cartao'
import { isPlausibleApplicationId } from './discord/app-id'
import { createDiscordClient, type DiscordClient } from './discord/client'
import type { Cena } from './frases'
import type { Conexao, Estado } from './protocol'

const RELOGIO_MS = 60_000
const JUNTAR_EVENTOS_MS = 1_500
/** Intervalo mínimo entre envios causados por eventos. */
const ENTRE_ENVIOS_MS = 15_000
const SESSAO = 'sessao'
const PLACAR = 'placar'
const PREVIA_MS = 2 * 60_000

let encerrar: (() => Promise<void>) | null = null

export default async function activate(orca: OrcaWorkerApi): Promise<void> {
  let cliente: DiscordClient | null = null
  let idDoCliente = ''
  let ultimoEnvio = ''
  let ultimoEnvioEm = 0
  let pulos = 0
  let parado = false
  let rodando: Promise<void> | null = null
  let repetir = false
  let agendado: ReturnType<typeof setTimeout> | undefined
  let agendadoPara = 0
  let estado: Estado = { conexao: 'sem-id', ativo: true, applicationId: '', frase: null, contagem: null, erro: null }

  const abertura = Date.now()
  const guardada = (await orca.storage.get(SESSAO)) as { inicio?: unknown; atividade?: unknown } | null
  let inicio = typeof guardada?.inicio === 'number' ? guardada.inicio : abertura
  let atividade = typeof guardada?.atividade === 'number' ? guardada.atividade : abertura
  // Voltou depois de uma pausa longa: é outra sessão.
  if (abertura - atividade >= SUMIR_MS) inicio = atividade = abertura

  let placar = lerPlacar(await orca.storage.get(PLACAR))
  const trabalho: Trabalho = new Map()
  let festaEm = -Infinity
  let marcoEm = -Infinity
  let previa: { cena: Cena; ate: number } | null = null

  async function lerAgentes(): Promise<Agente[]> {
    const { workspaces } = await orca.host.call('workspace.list', { includeStatus: true })
    const listas = await Promise.all(
      workspaces
        .filter((w) => w.status?.state !== 'inactive')
        .map((w) =>
          orca.host.call('agents.list', { workspaceId: w.id }).then(
            (r) => r.agents.map(({ state, stateStartedAt, terminalId }) => ({ state, stateStartedAt, terminalId })),
            // Um projeto fechado no meio da leitura não derruba os outros.
            () => [] as Agente[]
          )
        )
    )
    return listas.flat()
  }

  async function desconectar(): Promise<void> {
    const antigo = cliente
    cliente = null
    ultimoEnvio = ''
    await antigo?.close()
  }

  async function conectar(id: string): Promise<DiscordClient> {
    if (cliente?.isConnected() && idDoCliente === id) return cliente
    await desconectar()
    const novo = createDiscordClient({
      clientId: id,
      connectAttempts: 1,
      onClose: () => {
        if (cliente === novo) {
          cliente = null
          ultimoEnvio = ''
        }
      }
    })
    await novo.connect()
    cliente = novo
    idDoCliente = id
    return novo
  }

  function publicar(novo: Estado): void {
    const mudou = JSON.stringify(novo) !== JSON.stringify(estado)
    estado = novo
    if (!mudou) return
    orca.panels.post('presenca.mudou', estado)
    void orca.host
      .call('statusBar.update', {
        id: 'presenca',
        text: estado.conexao === 'conectado' ? 'Discord' : 'Discord: ' + ROTULO[estado.conexao],
        tooltip: estado.frase ?? 'Atlas Presença'
      })
      .catch(() => {})
  }

  async function passo(forcar: boolean): Promise<void> {
    const agora = Date.now()
    const cfg = await orca.settings.get()
    const ativo = cfg.ativo !== false
    const applicationId = typeof cfg.applicationId === 'string' ? cfg.applicationId.trim() : ''
    const base = { ativo, applicationId, frase: null, contagem: null, erro: null }

    if (!ativo || !isPlausibleApplicationId(applicationId)) {
      // Sem leitura durante a pausa, o tempo parado contaria como trabalho.
      trabalho.clear()
      await desconectar()
      return publicar({ ...base, conexao: ativo ? 'sem-id' : 'pausado' })
    }

    const agentes = await lerAgentes()
    if (previa && agora >= previa.ate) previa = null
    const cena = previa?.cena
    const resumo = cena ? exemplo(cena) : resumir(agentes, agora)
    const soma = somarEntregas(placar, medirTrabalho(trabalho, agentes), agora)
    if (soma.novas) {
      const depois = soma.placar.vistos.length
      if (marcoBatido(depois - soma.novas, depois)) marcoEm = agora
      placar = soma.placar
      await orca.storage.set(PLACAR, placar)
      if (agora - festaEm >= ENTRE_FESTAS_MS) festaEm = agora
    } else placar = soma.placar
    const festa = agora - marcoEm < MARCO_MS ? 'marco' : agora - festaEm < FESTA_MS ? 'festa' : false
    if (previa) agendar(previa.ate - agora)
    else if (festa) agendar(festa === 'marco' ? marcoEm + MARCO_MS - agora : festaEm + FESTA_MS - agora)

    if (!cena && resumo.trabalhando) {
      if (agora - atividade >= SUMIR_MS) inicio = agora
      atividade = agora
      await orca.storage.set(SESSAO, { inicio, atividade })
    }
    if (!cena && agora - atividade >= SUMIR_MS) {
      await desconectar()
      return publicar({ ...base, conexao: 'descansando' })
    }

    const cartao = montarCartao(resumo, {
      agora,
      inicio,
      pulos,
      entregas: placar.vistos.length,
      festa,
      cena,
      link: typeof cfg.link === 'string' ? cfg.link.trim() : '',
      textoLink: typeof cfg.textoLink === 'string' ? cfg.textoLink : ''
    })
    const visivel = { ...base, frase: cartao.details, contagem: cartao.state ?? null }
    let ligado: DiscordClient
    try {
      ligado = await conectar(applicationId)
    } catch (erro) {
      return publicar({ ...visivel, conexao: 'sem-discord', erro: mensagem(erro) })
    }
    const envio = JSON.stringify(cartao)
    if (envio !== ultimoEnvio) {
      const falta = ultimoEnvioEm + ENTRE_ENVIOS_MS - agora
      // Trabalhando e esperando alternam em segundos; o último estado sai no fim do intervalo.
      if (!forcar && falta > 0) return agendar(falta)
      ultimoEnvioEm = agora
      try {
        await ligado.setActivity(cartao)
        ultimoEnvio = envio
      } catch (erro) {
        return publicar({ ...visivel, conexao: 'recusado', erro: mensagem(erro) })
      }
    }
    publicar({ ...visivel, conexao: 'conectado' })
  }

  /** Um passo por vez; pedido que chega no meio roda logo depois. */
  async function atualizar(forcar = false): Promise<void> {
    if (parado) return
    if (rodando) {
      if (forcar) {
        await rodando
        return atualizar(true)
      }
      repetir = true
      return rodando
    }
    rodando = passo(forcar)
      .catch((erro) => orca.log('erro ao atualizar: ' + mensagem(erro)))
      .finally(() => {
        rodando = null
        if (repetir) {
          repetir = false
          agendar(JUNTAR_EVENTOS_MS)
        }
      })
    return rodando
  }

  function agendar(ms: number): void {
    const quando = Date.now() + ms
    if (parado || (agendado && agendadoPara <= quando)) return
    clearTimeout(agendado)
    agendadoPara = quando
    agendado = setTimeout(() => {
      agendado = undefined
      void atualizar()
    }, ms)
  }

  async function ativar(ativo: boolean): Promise<Estado> {
    await orca.settings.set('ativo', ativo)
    await atualizar(true)
    return estado
  }
  async function trocar(): Promise<Estado> {
    pulos += 1
    await atualizar(true)
    return estado
  }

  orca.panels.handle('presenca.estado', () => estado)
  orca.panels.handle('presenca.ativar', ({ ativo }) => ativar(ativo))
  orca.panels.handle('presenca.trocar', trocar)
  orca.panels.handle('presenca.definirId', async ({ id }) => {
    await orca.settings.set('applicationId', id.trim())
    await atualizar(true)
    return estado
  })
  // Só para conferir uma cena no Discord sem esperar que ela aconteça; volta sozinha.
  orca.panels.handle('presenca.previa', async ({ cena }) => {
    previa = ehCena(cena) ? { cena, ate: Date.now() + PREVIA_MS } : null
    await atualizar(true)
    return estado
  })
  orca.commands.register('presenca.alternar', async () => {
    const novo = await ativar(!estado.ativo)
    return novo.ativo ? 'Presença ligada' : 'Presença pausada'
  })
  orca.commands.register('presenca.trocar', async () => (await trocar()).frase ?? 'O cartão não está no ar')
  orca.events.on('agent.status.changed', () => agendar(JUNTAR_EVENTOS_MS))
  orca.events.on('workspace.removed', () => agendar(JUNTAR_EVENTOS_MS))
  orca.settings.onDidChange(() => agendar(300))

  const relogio = setInterval(() => void atualizar(), RELOGIO_MS)
  encerrar = async () => {
    parado = true
    clearInterval(relogio)
    clearTimeout(agendado)
    await rodando
    await desconectar()
  }
  await atualizar(true)
}

const ROTULO: Record<Conexao, string> = {
  conectado: 'no ar',
  'sem-id': 'falta o ID',
  'sem-discord': 'fechado',
  recusado: 'recusou',
  pausado: 'pausado',
  descansando: 'descansando'
}

function exemplo(cena: Cena): Resumo {
  const n = { equipe: 3, caos: 6 }[cena as string] ?? 1
  if (cena === 'esperando') return { humor: cena, trabalhando: 0, esperando: 1, prontos: 0 }
  if (cena === 'pronto') return { humor: cena, trabalhando: 0, esperando: 0, prontos: 1 }
  if (cena === 'parado') return { humor: cena, trabalhando: 0, esperando: 0, prontos: 0 }
  return { humor: 'trabalhando', trabalhando: n, esperando: 0, prontos: 0 }
}

function mensagem(erro: unknown): string {
  return erro instanceof Error ? erro.message : String(erro)
}

export async function deactivate(): Promise<void> {
  await encerrar?.()
  encerrar = null
}
