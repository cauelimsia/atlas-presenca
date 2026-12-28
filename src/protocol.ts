// Contrato entre o painel e o worker.
export {}

export type Conexao = 'conectado' | 'sem-id' | 'sem-discord' | 'recusado' | 'pausado' | 'descansando'
export type Estado = {
  conexao: Conexao
  ativo: boolean
  applicationId: string
  frase: string | null
  contagem: string | null
  erro: string | null
}

declare module 'orca' {
  interface PluginRequests {
    'presenca.estado': { output: Estado }
    'presenca.ativar': { input: { ativo: boolean }; output: Estado }
    'presenca.trocar': { output: Estado }
    'presenca.previa': { input: { cena: string }; output: Estado }
    'presenca.definirId': { input: { id: string }; output: Estado }
  }
  interface PluginPanelEvents {
    'presenca.mudou': Estado
  }
}
