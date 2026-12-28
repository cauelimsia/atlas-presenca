import { assert, test } from 'orca/testing'
import { contagem, escolherCena, escolherFrase, ENTREGA_MIN_MS, lerPlacar, linhaDeEstado, marcoBatido, medirTrabalho, montarCartao, PRONTO_RECENTE_MS, resumir, somarEntregas, TROCA_FRASE_MS, type Agente, type Trabalho } from './cartao'
import { FRASES, type Cena } from './frases'

const T = 1_800_000_000_000
const ag = (state: 'working' | 'waiting' | 'blocked' | 'done', ha = 0) => ({ state, stateStartedAt: T - ha })

test('o humor segue o estado mais ativo', () => {
  assert.equal(resumir([ag('done'), ag('waiting'), ag('working')], T).humor, 'trabalhando')
  assert.equal(resumir([ag('done'), ag('blocked')], T).humor, 'esperando')
  assert.equal(resumir([ag('done')], T).humor, 'pronto')
  assert.equal(resumir([ag('done', PRONTO_RECENTE_MS)], T).humor, 'parado')
  assert.equal(resumir([], T).humor, 'parado')
})

test('contagem com singular e plural', () => {
  const c = (...l: Parameters<typeof resumir>[0]) => contagem(resumir(l, T))
  assert.equal(c(ag('working')), '1 agente trabalhando')
  assert.equal(c(ag('working'), ag('working'), ag('waiting')), '2 agentes trabalhando, 1 esperando')
  assert.equal(c(ag('done'), ag('done')), '2 agentes terminaram')
  assert.equal(c(), undefined)
})

test('a frase troca a cada 5 minutos e no botão', () => {
  const a = escolherFrase('trabalhando', T)
  assert.equal(escolherFrase('trabalhando', T + 1000), a)
  assert.equal(escolherFrase('trabalhando', T + TROCA_FRASE_MS) !== a, true)
  assert.equal(escolherFrase('trabalhando', T, 1) !== a, true)
})

test('toda frase cabe no Discord e não se repete', () => {
  for (const humor of Object.keys(FRASES) as Cena[]) {
    assert.equal(new Set(FRASES[humor]).size, FRASES[humor].length)
    for (const f of FRASES[humor]) assert.equal(f.length >= 2 && f.length <= 28, true)
  }
})

const varios = (n: number) => resumir(Array.from({ length: n }, () => ag('working')), T)

test('a cena segue a quantidade, a hora e a festa', () => {
  assert.deepEqual([1, 2, 3, 5, 6, 9].map((n) => escolherCena(varios(n), 14)), ['trabalhando', 'trabalhando', 'equipe', 'equipe', 'caos', 'caos'])
  assert.deepEqual([23, 0, 4, 5].map((h) => escolherCena(varios(6), h)), ['caos', 'madrugada', 'madrugada', 'caos'])
  assert.equal(escolherCena(resumir([ag('waiting')], T), 2), 'esperando')
  assert.equal(escolherCena(varios(1), 2, 'festa'), 'festa')
  assert.equal(escolherCena(varios(1), 2, 'marco'), 'marco')
})

test('o placar conta cada entrega uma vez e zera no dia seguinte', () => {
  const um = somarEntregas(lerPlacar(null), [ag('done'), ag('done', 5), ag('working')], T)
  assert.equal(um.novas, 2)
  const dois = somarEntregas(um.placar, [ag('done'), ag('done', 9)], T + 1000)
  assert.equal(dois.novas, 1)
  assert.equal(dois.placar.vistos.length, 3)
  const amanha = somarEntregas(dois.placar, [ag('done')], T + 86_400_000)
  assert.equal(amanha.novas, 0)
  assert.equal(amanha.placar.vistos.length, 0)
  assert.deepEqual(lerPlacar({ dia: 1, vistos: 'x' }), { dia: '', vistos: [] })
})

test('só conta como entrega quem trabalhou o mínimo, sem o tempo de espera', () => {
  const t: Trabalho = new Map()
  const passo = (state: Agente['state'], stateStartedAt: number) => medirTrabalho(t, [{ terminalId: 'a', state, stateStartedAt }]).length
  const M = ENTREGA_MIN_MS
  assert.equal(passo('done', 0), 0) // já estava pronto quando o plugin abriu
  assert.equal(passo('working', 10), 0)
  assert.equal(passo('done', 10 + M - 1), 0)
  passo('working', 2 * M)
  assert.equal(passo('done', 3 * M), 1)
  assert.equal(passo('done', 3 * M), 0) // a mesma resposta não conta de novo
  passo('working', 4 * M)
  passo('waiting', 4 * M + 5)
  passo('working', 20 * M)
  assert.equal(passo('done', 20 * M + 5), 0)
  passo('working', 30 * M)
  passo('waiting', 30 * M + M / 2)
  passo('working', 40 * M)
  assert.equal(passo('done', 40 * M + M / 2), 1)
  medirTrabalho(t, [])
  assert.equal(t.size, 0)
})

test('marco só na passagem', () => {
  assert.deepEqual([[9, 10], [10, 11], [8, 12], [24, 25], [0, 1]].map(([a, d]) => marcoBatido(a, d)), [true, false, true, true, false])
})

test('a linha com entregas cabe na coluna', () => {
  assert.equal(linhaDeEstado(resumir([ag('working'), ag('working'), ag('waiting')], T), 12), '2 agentes, 1 esperando')
  assert.equal(linhaDeEstado(varios(1), 0), '1 agente trabalhando')
  assert.equal(linhaDeEstado(varios(1), 1), '1 agente, 1 entrega hoje')
  assert.equal(linhaDeEstado(varios(3), 12), '3 agentes, 12 entregas hoje')
  assert.equal(linhaDeEstado(resumir([ag('waiting')], T), 2), '1 esperando, 2 entregas hoje')
  assert.equal(linhaDeEstado(resumir([], T), 4), '4 entregas hoje')
})

test('botão só com link https', () => {
  const r = resumir([ag('working')], T)
  const com = (link: string) => montarCartao(r, { agora: T, inicio: T, link, textoLink: 'Ver' }).buttons
  assert.deepEqual(com('https://exemplo.com'), [{ label: 'Ver', url: 'https://exemplo.com' }])
  assert.equal(com('http://exemplo.com'), undefined)
  assert.equal(com(''), undefined)
})
