/**
 * Valores do cabeçalho enquanto não existe sessão nem modelo de semestre.
 * Vêm do protótipo: Figma 107:127 (cabeçalho do Início) e 142:2 (Usuários,
 * que lista os papéis reais do sistema).
 *
 * Este é o ponto único onde trocar pelos dados reais quando o better-auth e o
 * semestre do banco chegarem: o AppHeader lê daqui e mais nada sabe a origem.
 */

export const semestre = {
  atual: "2026.1",
  /** Opções que aparecem no Select. */
  opcoes: ["2026.1", "2026.2"],
  /** Linha miúda ao lado do valor. */
  anoLetivoTecnico: "2026.1/2026.2",
}

export const usuario = {
  nome: "Paulo Henrique Lima",
  /** Iniciais do círculo do avatar. */
  iniciais: "PL",
  /**
   * Papel mostrado como "papel: X". Cada conta tem um papel só; trocar papel é
   * ação de quem administra, na tela Usuários e papéis.
   */
  papelAtual: "alocação",
}
