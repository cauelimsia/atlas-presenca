// Monta o cartão. Só recebe estado e horário dos agentes: nome de projeto, branch e
// título de conversa não chegam até aqui, então não têm como vazar para o Discord.
import { FRASES, type Cena, type Humor } from './frases'

export type Agente = {
  state: 'working' | 'blocked' | 'waiting' | 'done'
  stateStartedAt: number
  /** Identificador interno do terminal; serve para medir o trabalho e não vai para o cartão. */
  terminalId?: string | null
}
export type Resumo = { humor: Humor; trabalhando: number; esperando: number; prontos: number }
export type Cartao = {
  /** 3 = "Assistindo": os agentes trabalham, você olha. */
  type: 3
  details: string
  details_url: string
  state?: string
  status_display_type: 2
  timestamps: { start: number }
  assets: { large_image: string; large_text: string; large_url: string; small_image: string; small_text: string; small_url: string }
  buttons?: { label: string; url: string }[]
}

const MINUTO = 60_000
export const SITE = 'https://atlascompanyia.com.br/'
/** GIF só funciona no cartão por endereço externo; recurso enviado ao portal do Discord é parado. */
/** Arte nova sai com nome novo: o Discord guarda cópia da imagem pelo endereço. */
const VERSAO: Partial<Record<Cena, string>> = { trabalhando: '-v2', esperando: '-v3', pronto: '-v2', parado: '-v2' }
export const animacao = (cena: Cena) => `${SITE}presenca/${cena}${VERSAO[cena] ?? ''}.gif`
export const TROCA_FRASE_MS = 5 * MINUTO
export const PRONTO_RECENTE_MS = 10 * MINUTO
/** Sem nenhum agente trabalhando por este tempo, o cartão sai do perfil. */
export const SUMIR_MS = 30 * MINUTO

export const EQUIPE_MIN = 3
export const CAOS_MIN = 6
/** Comemoração: dura pouco e não se repete a cada entrega. */
export const FESTA_MS = 45_000
export const ENTRE_FESTAS_MS = 10 * MINUTO
/** Trabalho mínimo para contar como entrega; resposta curta não conta. */
export const ENTREGA_MIN_MS = 2 * MINUTO
/** Quantidades do dia com festa maior, que não espera o intervalo entre festas. */
export const MARCOS: readonly number[] = [10, 25, 50, 100]
export const MARCO_MS = 2 * MINUTO

const LEGENDA: Record<Cena, string> = {
  trabalhando: 'Trabalhando',
  esperando: 'Esperando resposta',
  pronto: 'Terminou',
  parado: 'Descansando',
  equipe: 'Equipe completa',
  caos: 'Caos controlado',
  madrugada: 'Virando a noite',
  festa: 'Comemorando',
  marco: 'Marco do dia'
}

export const ehCena = (valor: unknown): valor is Cena => typeof valor === 'string' && Object.hasOwn(LEGENDA, valor)

export function escolherCena({ humor, trabalhando }: Resumo, hora: number, festa: false | 'festa' | 'marco' = false): Cena {
  if (festa) return festa
  if (humor !== 'trabalhando') return humor
  if (hora < 5) return 'madrugada'
  return trabalhando >= CAOS_MIN ? 'caos' : trabalhando >= EQUIPE_MIN ? 'equipe' : 'trabalhando'
}

/** Entregas do dia: agente que terminou depois de trabalhar de verdade. O horário em que terminou identifica a entrega. */
export type Placar = { dia: string; vistos: number[] }

const diaLocal = (ms: number) => {
  const d = new Date(ms)
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`
}

export function lerPlacar(guardado: unknown): Placar {
  const p = guardado as Partial<Placar> | null
  return p && typeof p.dia === 'string' && Array.isArray(p.vistos)
    ? { dia: p.dia, vistos: p.vistos.filter((v) => typeof v === 'number') }
    : { dia: '', vistos: [] }
}

/** Trabalho de cada terminal desde a última resposta. Tempo parado esperando pessoa não entra. */
export type Trabalho = Map<string, { somado: number; desde: number | null }>

/** Atualiza as medidas e devolve só os agentes que terminaram com trabalho suficiente. */
export function medirTrabalho(trabalho: Trabalho, agentes: readonly Agente[]): Agente[] {
  const entregues: Agente[] = []
  const abertos = new Set<string>()
  for (const a of agentes) {
    if (!a.terminalId) continue
    abertos.add(a.terminalId)
    const t = trabalho.get(a.terminalId) ?? { somado: 0, desde: null }
    if (t.desde !== null && a.stateStartedAt !== t.desde) {
      t.somado += Math.max(0, a.stateStartedAt - t.desde)
      t.desde = null
    }
    if (a.state === 'working') t.desde = a.stateStartedAt
    if (a.state === 'done') {
      if (t.somado >= ENTREGA_MIN_MS) entregues.push(a)
      t.somado = 0
    }
    trabalho.set(a.terminalId, t)
  }
  for (const id of trabalho.keys()) if (!abertos.has(id)) trabalho.delete(id)
  return entregues
}

export function marcoBatido(antes: number, depois: number): boolean {
  return MARCOS.some((m) => antes < m && depois >= m)
}

export function somarEntregas(placar: Placar, agentes: readonly Agente[], agora: number): { placar: Placar; novas: number } {
  const dia = diaLocal(agora)
  const antes = placar.dia === dia ? placar.vistos : []
  const vistos = new Set(antes)
  for (const a of agentes) if (a.state === 'done' && diaLocal(a.stateStartedAt) === dia) vistos.add(a.stateStartedAt)
  return { placar: { dia, vistos: [...vistos] }, novas: vistos.size - antes.length }
}

/** Segunda linha do cartão. Agente esperando resposta tem prioridade sobre o placar: as duas coisas não cabem na coluna lateral. */
export function linhaDeEstado(resumo: Resumo, entregas = 0): string | undefined {
  const hoje = `${entregas} ${entregas === 1 ? 'entrega' : 'entregas'} hoje`
  const { trabalhando, esperando } = resumo
  if (trabalhando && esperando) return `${trabalhando} ${trabalhando === 1 ? 'agente' : 'agentes'}, ${esperando} esperando`
  if (!entregas) return contagem(resumo)
  if (trabalhando) return `${trabalhando} ${trabalhando === 1 ? 'agente' : 'agentes'}, ${hoje}`
  if (esperando) return `${esperando} esperando, ${hoje}`
  return hoje
}

export function resumir(agentes: readonly Agente[], agora: number): Resumo {
  const trabalhando = agentes.filter((a) => a.state === 'working').length
  const esperando = agentes.filter((a) => a.state === 'waiting' || a.state === 'blocked').length
  const prontos = agentes.filter((a) => a.state === 'done' && agora - a.stateStartedAt < PRONTO_RECENTE_MS).length
  const humor = trabalhando ? 'trabalhando' : esperando ? 'esperando' : prontos ? 'pronto' : 'parado'
  return { humor, trabalhando, esperando, prontos }
}

export function contagem({ trabalhando, esperando, prontos }: Resumo): string | undefined {
  const partes: string[] = []
  const soma = (n: number, um: string, varios: string) => {
    if (!n) return
    const nome = partes.length ? '' : n === 1 ? 'agente ' : 'agentes '
    partes.push(`${n} ${nome}${n === 1 ? um : varios}`)
  }
  soma(trabalhando, 'trabalhando', 'trabalhando')
  soma(esperando, 'esperando', 'esperando')
  if (!trabalhando) soma(prontos, 'terminou', 'terminaram')
  return partes.length ? partes.join(', ') : undefined
}

export function escolherFrase(cena: Cena, agora: number, pulos = 0): string {
  const lista = FRASES[cena]
  return lista[(Math.floor(agora / TROCA_FRASE_MS) + pulos) % lista.length]
}

export function linkValido(link: string): boolean {
  try {
    return new URL(link).protocol === 'https:'
  } catch {
    return false
  }
}

export function montarCartao(
  resumo: Resumo,
  dados: { agora: number; inicio: number; pulos?: number; entregas?: number; festa?: false | 'festa' | 'marco'; cena?: Cena; link?: string; textoLink?: string }
): Cartao {
  const cena = dados.cena ?? escolherCena(resumo, new Date(dados.agora).getHours(), dados.festa)
  const state = linhaDeEstado(resumo, dados.entregas)
  const texto = dados.textoLink?.trim()
  return {
    type: 3,
    details_url: SITE,
    details: escolherFrase(cena, dados.agora, dados.pulos),
    ...(state ? { state } : {}),
    // Na lista de amigos aparece a frase, e não o nome do aplicativo.
    status_display_type: 2,
    timestamps: { start: Math.floor(Math.min(dados.inicio, dados.agora) / 1000) },
    assets: {
      large_image: animacao(cena),
      large_text: LEGENDA[cena],
      large_url: SITE,
      small_image: 'atlas',
      small_text: 'Atlas Company',
      small_url: SITE
    },
    ...(texto && dados.link && linkValido(dados.link)
      ? { buttons: [{ label: texto.slice(0, 32), url: dados.link }] }
      : {})
  }
}
