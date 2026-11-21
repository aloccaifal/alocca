/**
 * Contratos das operações dos serviços (plano dos serviços, S1).
 *
 * Esquemas Zod de entrada e tipos de saída de cada operação. Valem para o
 * formulário (React Hook Form), para o serviço, que valida de novo a entrada, e
 * depois para as rotas da API. Não têm código de servidor: as telas importam
 * este pacote, mas não o banco.
 *
 * Os campos de cada cadastro partem dos esquemas que o banco gera do próprio
 * schema (`@aloca/banco/validacao`), para não haver uma segunda lista de campos.
 */
import { z } from "zod"

// Mensagens do Zod em português, como em @aloca/banco/validacao.
z.config(z.locales.ptBR())

export * from "./acesso"
export * as administracao from "./administracao"
export * from "./comum"
export * as historico from "./historico"
export * from "./sessao"
export { z }
