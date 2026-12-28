# Atlas Presença

Plugin do [Orca](https://github.com/stablyai/orca) que mostra no seu perfil do Discord o que os seus agentes de IA estão fazendo, com cenas animadas e frases bem-humoradas.

*An Orca plugin that shows what your AI coding agents are up to on your Discord profile, with animated pixel scenes. Card text is in Brazilian Portuguese; edit `src/frases.ts` to translate it.*

![Agentes trabalhando](https://atlascompanyia.com.br/presenca/trabalhando-v2.gif)
![Muitos agentes ao mesmo tempo](https://atlascompanyia.com.br/presenca/caos.gif)
![Entrega feita](https://atlascompanyia.com.br/presenca/festa.gif)

## O que aparece

A cena muda com o que está acontecendo: agentes trabalhando, equipe grande, caos, madrugada, entrega nova, alguém esperando resposta e tudo parado.

**O que nunca aparece:** nome de projeto, branch, título de conversa ou nome do computador. O cartão só recebe contagens.

## Instalar

1. Crie um aplicativo no [portal de desenvolvedor do Discord](https://discord.com/developers/applications) e copie o ID dele.
2. Envie as imagens da pasta `imagens/` como Art Assets, com os mesmos nomes.
3. Baixe este repositório e adicione a pasta como plugin de desenvolvimento no Orca.
4. Nas configurações do plugin, cole o ID do aplicativo.

Precisa do Orca 1.4.310 ou mais novo e do Discord aberto no mesmo computador.

## Personalizar

- `src/frases.ts`: as frases, com até 28 caracteres para não cortar na lateral do Discord.
- `src/cartao.ts`: o cartão e o endereço dos GIFs, que ficam no site da Atlas.
- Botão do cartão: texto e link nas configurações.

## Testar

```bash
orca plugin check .
orca plugin test .
```

## Créditos

A conexão com o Discord em `src/discord/` vem de [orca-discord-presence](https://github.com/jondmarien/orca-discord-presence), de Jonathan Marien, sob licença MIT (`src/discord/LICENSE`).

Feito pela [Atlas Company](https://atlascompanyia.com.br). Licença MIT.
