// As frases do cartão. Pode editar à vontade: até 28 caracteres para não cortar na
// coluna lateral do Discord, e sem nome de cliente.
export type Humor = 'trabalhando' | 'esperando' | 'pronto' | 'parado'
/** Cada cena tem um GIF com o mesmo nome em atlascompanyia.com.br/presenca/. */
export type Cena = Humor | 'equipe' | 'caos' | 'madrugada' | 'festa' | 'marco'

export const FRASES: Record<Cena, readonly string[]> = {
  trabalhando: [
    'Eles trabalham, eu tomo café',
    'Gerente de quem não existe',
    'Eles digitam, eu concordo',
    'Cara de quem entendeu tudo',
    'Delegar também é talento',
    'O mundo pesa, mas tem ajuda',
    'Supervisão com convicção',
    'git commit -m "agora vai"',
    'Na minha máquina funciona',
    'Conflito que eu mesmo criei',
    'Subindo na sexta, com fé'
  ],
  esperando: [
    'O robô quer minha opinião',
    'Só falta eu apertar Enter',
    'O gargalo da operação sou eu',
    'Fingi que não vi a pergunta',
    'Lendo a pergunta de novo'
  ],
  pronto: [
    'Vou dizer que foi difícil',
    'Eles fizeram, eu assino',
    'Deu certo de primeira? Hum',
    'Agora é achar o que quebrou',
    'Missão cumprida, café frio',
    'Era só um ponto e vírgula'
  ],
  parado: [
    'Encarando o terminal',
    'Silêncio estranho por aqui',
    'O mundo numa mão só',
    'Pensando no próximo pedido',
    'Pausa nada técnica',
    'TODO: tirar este TODO'
  ],
  equipe: [
    'Reunião que virou código',
    'Contratei todo mundo: eu',
    'Time grande, café pouco',
    'Eles trabalham, eu tomo café',
    'Gerente de quem não existe',
    'Conflito que eu mesmo criei'
  ],
  caos: [
    'Tudo sob controle. Eu acho',
    'O servidor pediu férias',
    'Quem mandou abrir mais um?',
    'Se pegar fogo, é feature',
    'Muitos robôs, um só chefe',
    'Ninguém entra, ninguém sai'
  ],
  madrugada: [
    'Só mais um deploy',
    'Amanhã eu durmo',
    'O bug também não dorme',
    'Café às três da manhã',
    'Prometi que era o último',
    'A lua revisa meu código'
  ],
  festa: [
    'Mais uma entregue!',
    'Pode soltar o confete',
    'Funcionou, ninguém mexe',
    'Entregou, a festa é nossa'
  ],
  marco: [
    'Marco do dia batido!',
    'Hoje rendeu, pode anotar',
    'Troféu para os robôs'
  ]
}
