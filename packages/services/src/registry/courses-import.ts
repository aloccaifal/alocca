/**
 * Importação de cursos por planilha modelo (RF094; RN44). A linha passa por
 * `incluirCurso` e `alterarCurso`, como na tela: a sigla acha o curso, e o
 * nome não se repete.
 */
import { type Executor, schema } from "@aloca/database"
import { cadastros } from "@aloca/contracts"
import { eq } from "drizzle-orm"

import { type Importacao, problema } from "../imports/engine"
import { opcao, texto } from "../imports/values"
import { alterarCurso, incluirCurso } from "./courses"

interface LinhaDoCurso {
  sigla: string
  nome: string
  nivel: cadastros.NivelDeEnsino
  bloco: string | null
}

const NIVEIS: Record<string, cadastros.NivelDeEnsino> = {
  "tecnico integrado": "tecnico_integrado",
  subsequente: "subsequente",
  proeja: "proeja",
  superior: "superior",
}

export const importacaoDeCursos: Importacao<LinhaDoCurso> = {
  cadastro: "cursos",
  arquivo: "modelo_cursos.xlsx",
  chave: "a sigla do curso",
  instrucoes: () => ["Uma linha por curso. O bloco de referência pesa na ordem das sugestões de sala."],
  campos: { sigla: "Sigla", nome: "Nome", nivel: "Nível de ensino", blocoReferenciaId: "Bloco de referência" },

  ler(valores) {
    const sigla = texto(valores.sigla).toUpperCase()
    if (!sigla) problema("Sigla não informada")
    const nome = texto(valores.nome)
    if (!nome) problema("Nome não informado")
    return {
      sigla,
      nome,
      nivel: opcao(valores.nivel, NIVEIS, undefined, (t) => `Nível de ensino inválido: ${t || "vazio"} (use Técnico integrado, Subsequente, PROEJA ou Superior)`),
      bloco: texto(valores.blocoDeReferencia).toUpperCase() || null,
    }
  },

  repetida(valores) {
    const sigla = texto(valores.sigla).toUpperCase()
    return sigla ? { chave: sigla, mensagem: "Sigla repetida na planilha" } : null
  },

  async aplicar(ctx, linha) {
    let blocoReferenciaId: number | null = null
    if (linha.bloco) {
      const [bloco] = await ctx.db.select({ id: schema.bloco.id }).from(schema.bloco).where(eq(schema.bloco.sigla, linha.bloco))
      if (!bloco) problema(`Bloco ${linha.bloco} não cadastrado`)
      blocoReferenciaId = bloco.id
    }
    const dados = { nome: linha.nome, nivel: linha.nivel, blocoReferenciaId }
    const [curso] = await ctx.db.select().from(schema.curso).where(eq(schema.curso.sigla, linha.sigla))
    if (!curso) {
      await incluirCurso(ctx, { sigla: linha.sigla, ...dados })
      return { acao: "inclui" }
    }

    const notas: string[] = []
    if (curso.nome !== linha.nome) notas.push(`nome: ${curso.nome} → ${linha.nome}`)
    if (curso.nivel !== linha.nivel) {
      notas.push(`nível: ${cadastros.ROTULO_DO_NIVEL_DE_ENSINO[curso.nivel]} → ${cadastros.ROTULO_DO_NIVEL_DE_ENSINO[linha.nivel]}`)
    }
    if (curso.blocoReferenciaId !== blocoReferenciaId) notas.push(`bloco de referência: ${await siglaDoBloco(ctx.db, curso.blocoReferenciaId)} → ${linha.bloco ?? "nenhum"}`)
    if (notas.length === 0) return { acao: "sem_mudanca" }
    await alterarCurso(ctx, { id: curso.id, ...dados })
    return { acao: "atualiza", nota: notas.join("; ") }
  },
}

async function siglaDoBloco(db: Executor, id: number | null) {
  if (id === null) return "nenhum"
  const [bloco] = await db.select({ sigla: schema.bloco.sigla }).from(schema.bloco).where(eq(schema.bloco.id, id))
  return bloco?.sigla ?? "nenhum"
}
