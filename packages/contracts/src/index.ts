/**
 * Contratos das operações dos serviços (plano dos serviços, S1).
 *
 * Esquemas Zod de entrada e tipos de saída de cada operação. Valem para o
 * formulário (React Hook Form), para o serviço, que valida de novo a entrada, e
 * depois para as rotas da API. Não têm código de servidor: as telas importam
 * este pacote, mas não o banco.
 *
 * Os campos de cada cadastro partem dos esquemas que o banco gera do próprio
 * schema (`@aloca/database/validation`), para não haver uma segunda lista de campos.
 */
import { z } from "zod"

// Mensagens do Zod em português, como em @aloca/database/validation.
z.config(z.locales.ptBR())

export * from "./access"
export * as administracao from "./administration"
export * as alocacao from "./allocation"
export * as cadastros from "./registry"
export * from "./common"
export * as disponibilidade from "./availability"
export * as documentos from "./documents"
export * as historico from "./history"
export * as horario from "./schedule"
export * as importacao from "./imports"
export * as mapa from "./map"
export * as semestres from "./semesters"
export * from "./session"
export * as vistoria from "./inspection"
export { z }
