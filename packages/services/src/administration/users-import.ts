/**
 * Importação de usuários por planilha modelo (RF096; RN45, RN46; RNF015).
 *
 * A linha passa por `incluirUsuario`, `alterarUsuario`, `desativarUsuario` e
 * `reativarUsuario`, como na tela: o e-mail institucional é obrigatório, o
 * login e o e-mail não se repetem, e nenhuma mudança deixa o sistema sem quem
 * altere a Administração. A conta nova recebe a senha gerada pelo sistema, que
 * aparece uma vez só, no resultado da gravação; a prévia não a mostra.
 */
import { schema } from "@aloca/database"
import { eq, sql } from "drizzle-orm"

import { chaveDoNome } from "../common"
import { type Importacao, problema } from "../imports/engine"
import { opcao, texto } from "../imports/values"
import { alterarUsuario, desativarUsuario, incluirUsuario, reativarUsuario } from "./users"

interface LinhaDoUsuario {
  nome: string
  login: string
  email: string
  ramal: string | null
  papeis: string[]
  ativo: boolean
}

export const importacaoDeUsuarios: Importacao<LinhaDoUsuario> = {
  cadastro: "usuarios",
  arquivo: "modelo_usuarios.xlsx",
  chave: "o mesmo usuário",
  async instrucoes(ctx) {
    const papeis = await ctx.db.select({ nome: schema.papel.nome }).from(schema.papel).orderBy(schema.papel.nome)
    return [
      `Uma linha por servidor do D.A.A com acesso ao sistema. Papéis cadastrados: ${papeis.map((p) => p.nome).join(", ")}.`,
      "A conta nova recebe uma senha gerada pelo sistema, que aparece uma vez só, depois da gravação. A pessoa a troca no Perfil.",
    ]
  },
  campos: { nome: "Nome", login: "Usuário", email: "E-mail", ramal: "Ramal", papelIds: "Papéis" },

  ler(valores) {
    const nome = texto(valores.nome)
    if (!nome) problema("Nome não informado")
    const papeis = texto(valores.papeis)
      .split(/[;,]/)
      .map((p) => p.trim())
      .filter(Boolean)
    if (papeis.length === 0) problema("Informe ao menos um papel")
    return {
      nome,
      login: texto(valores.login).toLowerCase(),
      email: texto(valores.email).toLowerCase(),
      ramal: texto(valores.ramal) || null,
      papeis,
      ativo: opcao(valores.situacao, { ativo: true, inativo: false }, true, (t) => `Situação inválida: ${t} (use Ativo ou Inativo)`),
    }
  },

  repetida(valores) {
    const login = texto(valores.login).toLowerCase()
    return login ? { chave: login, mensagem: "Usuário repetido na planilha" } : null
  },

  async aplicar(ctx, linha) {
    const papeis = await ctx.db.select({ id: schema.papel.id, nome: schema.papel.nome }).from(schema.papel)
    // A mesma chave que impede dois papéis de mesmo nome: "Gestor (leitura)" e "Gestor (edição)" são dois papéis.
    const papelIds = linha.papeis.map((nome) => {
      const papel = papeis.find((p) => chaveDoNome(p.nome) === chaveDoNome(nome))
      if (!papel) problema(`Papel não cadastrado: ${nome}`)
      return papel.id
    })
    const dados = { nome: linha.nome, email: linha.email, ramal: linha.ramal, papelIds }

    const [usuario] = await ctx.db
      .select()
      .from(schema.usuario)
      .where(sql`lower(${schema.usuario.login}) = ${linha.login}`)
    if (!usuario) {
      const { usuario: novo, senha } = await incluirUsuario(ctx, { ...dados, login: linha.login })
      if (!linha.ativo) await desativarUsuario(ctx, { id: novo.id })
      return { acao: "inclui", nota: linha.ativo ? null : "inativo", senha: { login: novo.login, nome: novo.nome, senha } }
    }

    const atuais = await ctx.db
      .select({ id: schema.papel.id, nome: schema.papel.nome })
      .from(schema.usuarioPapel)
      .innerJoin(schema.papel, eq(schema.papel.id, schema.usuarioPapel.papelId))
      .where(eq(schema.usuarioPapel.usuarioId, usuario.id))
    const nomesDos = (ids: number[]) => papeis.filter((p) => ids.includes(p.id)).map((p) => p.nome).sort((a, b) => a.localeCompare(b)).join(", ")
    const antes = nomesDos(atuais.map((p) => p.id))
    const depois = nomesDos(papelIds)

    const notas: string[] = []
    if (usuario.nome !== linha.nome) notas.push(`nome: ${usuario.nome} → ${linha.nome}`)
    if (usuario.email.toLowerCase() !== linha.email) notas.push(`e-mail: ${usuario.email} → ${linha.email}`)
    if ((usuario.ramal ?? null) !== linha.ramal) notas.push(`ramal: ${usuario.ramal ?? "vazio"} → ${linha.ramal ?? "vazio"}`)
    if (antes !== depois) notas.push(`papéis: ${antes || "nenhum"} → ${depois}`)
    const mudaramOsDados = notas.length > 0
    // Reativa antes de mudar os papéis, e desativa depois: a conta que volta pode ser a que administra.
    if (linha.ativo && !usuario.ativo) {
      await reativarUsuario(ctx, { id: usuario.id })
      notas.push("reativa")
    }
    if (mudaramOsDados) await alterarUsuario(ctx, { id: usuario.id, ...dados })
    if (!linha.ativo && usuario.ativo) {
      await desativarUsuario(ctx, { id: usuario.id })
      notas.push("desativa")
    }
    return notas.length ? { acao: "atualiza", nota: notas.join("; ") } : { acao: "sem_mudanca" }
  },
}
