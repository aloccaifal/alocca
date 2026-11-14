import {
  CODIGO_SALA,
  andarDoCodigo,
  blocosAtuais,
  catalogoAtual,
  cursosAtuais,
  disciplinasForaAtuais,
  importarCatalogo,
  importarCursos,
  importarDisciplinasFora,
  importarSalas,
  salasAtuais,
} from "./registry-store"
import type { NivelCurso } from "./registry-data"
import type { SituacaoSala, TipoSala } from "../allocation/rooms-data"
import type { Turma } from "../classes/classes-data"
import {
  normalizarTitulo,
  repetidaAntes,
  textoPl,
  type ConfigImportacao,
} from "../import/spreadsheet"

/**
 * As planilhas que o cadastro aceita. Cada uma descreve colunas, lê a linha bruta
 * e diz o que aconteceria com ela — inclusive o que não pode, com o motivo que a
 * pessoa lê na prévia antes de confirmar.
 */

const TIPO_POR_TEXTO: Record<string, TipoSala> = {
  "sala convencional": "Sala convencional",
  laboratorio: "Laboratório",
}

const SITUACAO_POR_TEXTO: Record<string, SituacaoSala> = {
  "": "Ativa",
  ativa: "Ativa",
  desativada: "Desativada",
}

const NIVEL_POR_TEXTO: Record<string, string> = {
  "tecnico integrado": "Técnico integrado",
  subsequente: "Subsequente",
  proeja: "PROEJA",
  superior: "Superior",
}

export type LinhaSala = {
  cod: string
  sigla: string
  nomeBloco: string
  tipo: TipoSala | null
  tipoTxt: string
  lab: string
  situacao: SituacaoSala | null
  situacaoTxt: string
}

export function configSalas(turmas: Turma[]): ConfigImportacao<LinhaSala> {
  return {
    titulo: "Importar blocos e salas por planilha",
    arquivoModelo: "modelo_blocos_e_salas.csv",
    chave: "o código da sala",
    instrucoes: [
      "Uma linha por sala. Um bloco que ainda não existe é criado com a sigla e o nome informados.",
      "As cadeiras não entram nesta planilha: a capacidade da sala vem da vistoria.",
    ],
    campos: [
      { chave: "cod", titulo: "Código da sala", obrigatorio: true, instrucao: "BLOCO-ANDAR-NÚMERO. Andar T para térreo.", exemplo: "BPRI-1-03" },
      { chave: "sigla", titulo: "Sigla do bloco", obrigatorio: true, instrucao: "A mesma do início do código.", exemplo: "BPRI" },
      { chave: "nomeBloco", titulo: "Nome do bloco", instrucao: "Obrigatório só quando o bloco ainda não existe.", exemplo: "Bloco Principal" },
      { chave: "tipo", titulo: "Tipo", obrigatorio: true, instrucao: "Sala convencional ou Laboratório.", exemplo: "Sala convencional" },
      { chave: "lab", titulo: "Nome no horário oficial", instrucao: "Só laboratórios: o nome que aparece no horário, para a associação automática.", exemplo: "" },
      { chave: "sit", titulo: "Situação", instrucao: "Ativa ou Desativada. Vazio: Ativa.", exemplo: "Ativa" },
    ],
    exemplo: [
      { cod: "BPRI-1-03", sigla: "BPRI", nomeBloco: "", tipo: "Sala convencional", lab: "", sit: "Ativa" },
      { cod: "BPRI-2-21", sigla: "BPRI", nomeBloco: "", tipo: "Sala convencional", lab: "", sit: "" },
      { cod: "BCUL-T-01", sigla: "BCUL", nomeBloco: "Bloco de Cultura", tipo: "Sala convencional", lab: "", sit: "Ativa" },
      { cod: "BINF-1-02", sigla: "BINF", nomeBloco: "", tipo: "Laboratório", lab: "LAB. 1-02 (40)", sit: "Ativa" },
      { cod: "BEXT-T-01", sigla: "BEXT", nomeBloco: "", tipo: "Sala convencional", lab: "", sit: "" },
      { cod: "BPRI-1-24", sigla: "BPRI", nomeBloco: "", tipo: "Sala convencional", lab: "", sit: "Desativada" },
      { cod: "BPRI-2-21", sigla: "BPRI", nomeBloco: "", tipo: "Auditório", lab: "", sit: "" },
    ],
    ler: (b) => {
      const cod = textoPl(b.cod).toUpperCase()
      return {
        cod,
        sigla: textoPl(b.sigla).toUpperCase(),
        nomeBloco: textoPl(b.nomeBloco),
        tipo: TIPO_POR_TEXTO[normalizarTitulo(b.tipo)] ?? null,
        tipoTxt: textoPl(b.tipo),
        lab: textoPl(b.lab),
        situacao: SITUACAO_POR_TEXTO[normalizarTitulo(b.sit)] ?? null,
        situacaoTxt: textoPl(b.sit),
      }
    },
    validar: (l, i, todas) => {
      if (!CODIGO_SALA.test(l.cod)) return { problema: `Código fora do padrão BLOCO-ANDAR-NÚMERO: ${l.cod || "vazio"}` }
      if (l.cod.split("-")[0] !== l.sigla)
        return { problema: `O código começa com ${l.cod.split("-")[0]}, mas a sigla do bloco é ${l.sigla || "vazia"}` }
      const blocoExiste = Boolean(blocosAtuais()[l.sigla])
      const blocoNaPlanilha = todas.slice(0, i).some((x) => x.sigla === l.sigla && x.nomeBloco)
      if (!blocoExiste && !l.nomeBloco && !blocoNaPlanilha)
        return { problema: `Bloco ${l.sigla} não cadastrado: informe o nome do bloco para criá-lo` }
      if (!l.tipo) return { problema: `Tipo inválido: ${l.tipoTxt || "vazio"} (use Sala convencional ou Laboratório)` }
      if (!l.situacao) return { problema: `Situação inválida: ${l.situacaoTxt || "vazio"} (use Ativa ou Desativada)` }
      const repetida = repetidaAntes(todas, i, (x) => x.cod)
      if (repetida) return { problema: `Sala repetida na planilha (linha ${repetida})` }

      const existente = salasAtuais().find((s) => s.codigo === l.cod)
      if (existente && existente.situacao === "Ativa" && l.situacao === "Desativada") {
        const donos = turmas.filter((t) => t.sala === l.cod)
        if (donos.length)
          return { problema: `A sala é de referência da ${donos.map((t) => t.codigo).join(", ")}: troque a sala antes de desativar` }
      }
      const nota: string[] = []
      if (!blocoExiste && l.nomeBloco) nota.push(`cria o bloco ${l.nomeBloco}`)
      if (existente) {
        if (existente.tipo !== l.tipo) nota.push(`tipo: ${existente.tipo} → ${l.tipo}`)
        if (existente.situacao !== l.situacao) nota.push(l.situacao === "Ativa" ? "reativa" : "desativa")
        if (l.tipo === "Laboratório" && (existente.lab ?? "") !== l.lab) nota.push(`nome no horário: ${l.lab || "vazio"}`)
        if (!nota.length) nota.push("sem mudança")
      } else {
        nota.push("sem capacidade até a vistoria")
      }
      return { acao: existente ? "atualiza" : "inclui", nota: nota.join("; ") }
    },
    colunas: ["Código da sala", "Bloco", "Andar", "Tipo", "Situação"],
    celulas: (l) => [
      l.cod,
      `${l.sigla}${l.nomeBloco ? ` · ${l.nomeBloco}` : ""}`,
      CODIGO_SALA.test(l.cod) ? andarDoCodigo(l.cod) : "",
      l.tipo ?? l.tipoTxt,
      l.situacao ?? l.situacaoTxt,
    ],
    gravar: (linhas) => {
      importarSalas(
        linhas.map((l) => ({
          codigo: l.cod,
          bloco: l.sigla,
          nomeBloco: l.nomeBloco || undefined,
          tipo: l.tipo!,
          lab: l.lab,
          situacao: l.situacao!,
        })),
      )
    },
  }
}

export type LinhaCurso = {
  sigla: string
  nome: string
  nivel: string | null
  nivelTxt: string
  bloco: string
}

export function configCursos(): ConfigImportacao<LinhaCurso> {
  return {
    titulo: "Importar cursos por planilha",
    arquivoModelo: "modelo_cursos.csv",
    chave: "a sigla do curso",
    instrucoes: ["Uma linha por curso. O bloco de referência pesa na ordem das sugestões de sala."],
    campos: [
      { chave: "sigla", titulo: "Sigla", obrigatorio: true, instrucao: "Código curto do curso.", exemplo: "ADM" },
      { chave: "nome", titulo: "Nome", obrigatorio: true, instrucao: "Nome do curso, como no horário oficial.", exemplo: "Administração" },
      { chave: "nivel", titulo: "Nível de ensino", obrigatorio: true, instrucao: "Técnico integrado, Subsequente, PROEJA ou Superior.", exemplo: "Técnico integrado" },
      { chave: "bloco", titulo: "Bloco de referência", instrucao: "Sigla do bloco. Vazio: sem bloco de referência.", exemplo: "BPRI" },
    ],
    exemplo: [
      { sigla: "ADM", nome: "Administração", nivel: "Subsequente", bloco: "BPRI" },
      { sigla: "ELEJA", nome: "Eletrotécnica PROEJA", nivel: "PROEJA", bloco: "BELE" },
      { sigla: "QUI", nome: "Química", nivel: "Técnico integrado", bloco: "BQUI" },
      { sigla: "GEO", nome: "Geoprocessamento", nivel: "Pós-graduação", bloco: "" },
      { sigla: "MEC", nome: "Mecânica", nivel: "Técnico integrado", bloco: "BMEC" },
    ],
    ler: (b) => ({
      sigla: textoPl(b.sigla).toUpperCase(),
      nome: textoPl(b.nome),
      nivel: NIVEL_POR_TEXTO[normalizarTitulo(b.nivel)] ?? null,
      nivelTxt: textoPl(b.nivel),
      bloco: textoPl(b.bloco).toUpperCase(),
    }),
    validar: (l, i, todas) => {
      if (!l.sigla) return { problema: "Sigla não informada" }
      if (!l.nome) return { problema: "Nome não informado" }
      if (!l.nivel) return { problema: `Nível de ensino inválido: ${l.nivelTxt || "vazio"}` }
      if (l.bloco && !blocosAtuais()[l.bloco]) return { problema: `Bloco ${l.bloco} não cadastrado` }
      const repetida = repetidaAntes(todas, i, (x) => x.sigla)
      if (repetida) return { problema: `Sigla repetida na planilha (linha ${repetida})` }
      const outro = cursosAtuais().find((c) => c.sigla !== l.sigla && c.nome.toLowerCase() === l.nome.toLowerCase())
      if (outro) return { problema: `Já existe o curso ${outro.nome} com a sigla ${outro.sigla}` }
      const existente = cursosAtuais().find((c) => c.sigla === l.sigla)
      const nota: string[] = []
      if (existente) {
        if (existente.nome !== l.nome) nota.push(`nome: ${existente.nome} → ${l.nome}`)
        if (existente.nivel !== l.nivel) nota.push(`nível: ${existente.nivel} → ${l.nivel}`)
        if ((existente.bloco ?? "") !== l.bloco) nota.push(`bloco: ${existente.bloco ?? "nenhum"} → ${l.bloco || "nenhum"}`)
      }
      return { acao: existente ? "atualiza" : "inclui", nota: existente ? nota.join("; ") || "sem mudança" : "" }
    },
    colunas: ["Sigla", "Nome", "Nível de ensino", "Bloco de referência"],
    celulas: (l) => [l.sigla, l.nome, l.nivel ?? l.nivelTxt, l.bloco || "nenhum"],
    gravar: (linhas) => {
      importarCursos(
        linhas.map((l) => ({
          sigla: l.sigla,
          nome: l.nome,
          nivel: l.nivel as NivelCurso,
          bloco: l.bloco,
        })),
      )
    },
  }
}

export function configCatalogo(): ConfigImportacao<{ nome: string }> {
  return {
    titulo: "Importar catálogo de vistoria por planilha",
    arquivoModelo: "modelo_catalogo_vistoria.csv",
    chave: "o nome do item",
    instrucoes: ["Uma linha por item. Item já cadastrado não é duplicado."],
    campos: [{ chave: "nome", titulo: "Item de vistoria", obrigatorio: true, instrucao: "Ex.: Projetor, Caixa de som.", exemplo: "Projetor" }],
    exemplo: [
      { nome: "Projetor" },
      { nome: "Caixa de som" },
      { nome: "Projetor" },
    ],
    ler: (b) => ({ nome: textoPl(b.nome) }),
    validar: (l, i, todas) => {
      if (!l.nome) return { problema: "Nome não informado" }
      const repetida = repetidaAntes(todas, i, (x) => x.nome.toLowerCase())
      if (repetida) return { problema: `Item repetido na planilha (linha ${repetida})` }
      const existe = catalogoAtual().some((c) => c.nome.toLowerCase() === l.nome.toLowerCase())
      return { acao: existe ? "atualiza" : "inclui", nota: existe ? "já está no catálogo" : "" }
    },
    colunas: ["Item de vistoria"],
    celulas: (l) => [l.nome],
    gravar: (linhas) => importarCatalogo(linhas.map((l) => l.nome)),
  }
}

export function configForaDaSala(): ConfigImportacao<{ disc: string }> {
  return {
    titulo: "Importar disciplinas fora da sala por planilha",
    arquivoModelo: "modelo_disciplinas_fora_da_sala.csv",
    chave: "o nome da disciplina",
    instrucoes: ["Uma linha por disciplina. A aula dessas disciplinas não toma a sala de referência da turma."],
    campos: [{ chave: "disc", titulo: "Disciplina", obrigatorio: true, exemplo: "Educação Física" }],
    exemplo: [{ disc: "Arte" }, { disc: "Estudo das Artes" }, { disc: "Arte" }],
    ler: (b) => ({ disc: textoPl(b.disc) }),
    validar: (l, i, todas) => {
      if (!l.disc) return { problema: "Disciplina não informada" }
      const repetida = repetidaAntes(todas, i, (x) => x.disc.toLowerCase())
      if (repetida) return { problema: `Disciplina repetida na planilha (linha ${repetida})` }
      const existe = disciplinasForaAtuais().some((d) => d.toLowerCase() === l.disc.toLowerCase())
      return { acao: existe ? "atualiza" : "inclui", nota: existe ? "já estava na lista" : "" }
    },
    colunas: ["Disciplina"],
    celulas: (l) => [l.disc],
    gravar: (linhas) => importarDisciplinasFora(linhas.map((l) => l.disc)),
  }
}
