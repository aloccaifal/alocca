import { deflateRawSync } from "node:zlib"

import { schema } from "@aloca/database"
import { importacao as c } from "@aloca/contracts"
import { eq } from "drizzle-orm"
import ExcelJS from "exceljs"
import { describe, expect, it } from "vitest"

import { EntradaInvalida } from "../../src/errors"
import { importar, planilhaModelo, previaDaImportacao } from "../../src/imports/imports"
import { conferirZip, lerPlanilha, normalizarTitulo, registrosDoCsv } from "../../src/imports/spreadsheet"
import { incluirCurso } from "../../src/registry/courses"
import { dataDaCelula } from "../../src/imports/values"
import { recusa, usarBancoDeDemonstracao } from "../support"
import { csv, resultados, xlsx } from "./support"

const { emTransacao, contextoDe } = usarBancoDeDemonstracao()

describe("planilha modelo (RF088)", () => {
  it("has the Instruções and Dados sheets, with the titles and one example line that the import reads back", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "paulo.lima")
      const [{ id: semestreId }] = await db.select({ id: schema.semestre.id }).from(schema.semestre).where(eq(schema.semestre.codigo, "2026.2"))
      for (const cadastro of c.CADASTROS_IMPORTAVEIS) {
        const modelo = await planilhaModelo(ctx, { cadastro, semestreId })
        expect(modelo.tipo).toBe(c.TIPO_XLSX)
        expect(modelo.nome).toMatch(/^modelo_.+\.xlsx$/)
        const livro = new ExcelJS.Workbook()
        await livro.xlsx.load(new Uint8Array(modelo.conteudo).buffer)
        expect(livro.worksheets.map((a) => a.name)).toEqual(["Instruções", "Dados"])
        const lidas = await lerPlanilha(modelo.conteudo, c.COLUNAS_DA_PLANILHA[cadastro])
        expect(lidas).toHaveLength(1)
        expect(lidas[0].linha).toBe(2)
        for (const coluna of c.COLUNAS_DA_PLANILHA[cadastro]) expect(String(lidas[0].valores[coluna.chave] ?? "")).toBe(coluna.exemplo)
      }
    })
  })

  it("explains the semester of the school days and the roles of the users", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "paulo.lima")
      const [{ id: semestreId }] = await db.select({ id: schema.semestre.id }).from(schema.semestre).where(eq(schema.semestre.codigo, "2026.2"))
      const textos = async (cadastro: c.CadastroImportavel) => {
        const livro = new ExcelJS.Workbook()
        await livro.xlsx.load(new Uint8Array((await planilhaModelo(ctx, { cadastro, semestreId })).conteudo).buffer)
        return livro.getWorksheet("Instruções")!.getColumn(1).values.join("\n")
      }
      expect(await textos("dias-sem-aula")).toContain("do semestre 2026.2 (03/08/2026 a 18/12/2026)")
      expect(await textos("usuarios")).toContain("Papéis cadastrados: Administrador, alocação, mapeamento.")
      expect(await textos("salas")).toContain("Uma linha com o código da sala que já existe no sistema atualiza o registro, sem duplicar.")
    })
  })

  it("is downloaded by whoever can see the area, and asks for the semester of the school days", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "joana.prado")
      expect((await planilhaModelo(ctx, { cadastro: "cursos" })).nome).toBe("modelo_cursos.xlsx")
      await recusa(planilhaModelo(ctx, { cadastro: "usuarios" }), "sem_permissao")
      const erro = (await recusa(planilhaModelo(ctx, { cadastro: "dias-sem-aula" }), "entrada_invalida")) as EntradaInvalida
      expect(erro.campos).toEqual({ semestreId: ["Escolha o semestre."] })
    })
  })
})

describe("leitura da planilha (RNF009)", () => {
  it("reads CSV in UTF-8, with semicolons or commas, quotes and accents", async () => {
    const colunas = c.COLUNAS_DA_PLANILHA["disciplinas-fora-da-sala"]
    const comBom = await lerPlanilha(csv([["Disciplina *"], ["Educação Física"], ['Arte "livre"; e música']]), colunas)
    expect(comBom.map((l) => [l.linha, l.valores.disciplina])).toEqual([
      [2, "Educação Física"],
      [3, 'Arte "livre"; e música'],
    ])
    const comVirgula = await lerPlanilha(csv([["Item de vistoria", "Situação"], ["Projetor", "Fora do formulário"]], ","), c.COLUNAS_DA_PLANILHA["itens-vistoria"])
    expect(comVirgula[0].valores).toEqual({ item: "Projetor", situacao: "Fora do formulário" })
    expect(registrosDoCsv('a;"b\n""c""";d\r\ne;f')).toEqual([
      ["a", 'b\n"c"', "d"],
      ["e", "f"],
    ])
  })

  it("matches the titles without accents, capitals or the asterisk, ignores unknown columns and empty lines", async () => {
    const planilha = await xlsx("itens-vistoria", [["Projetor", "no formulario", "x"], [null, null, null], ["Quadro", null, null]], {
      titulos: ["ITEM DE VISTORIA", "situacao (opcional)", "Outra coluna"],
      aba: "dados",
    })
    const lidas = await lerPlanilha(planilha, c.COLUNAS_DA_PLANILHA["itens-vistoria"])
    expect(lidas.map((l) => [l.linha, l.valores])).toEqual([
      [2, { item: "Projetor", situacao: "no formulario" }],
      [4, { item: "Quadro", situacao: null }],
    ])
  })

  it("takes the saved result of a formula, without running it, and the Excel dates", async () => {
    const livro = new ExcelJS.Workbook()
    const aba = livro.addWorksheet("Dados")
    aba.addRow(["Data *", "Motivo *"])
    aba.addRow([new Date(Date.UTC(2026, 8, 7)), { formula: 'CONCATENATE("Indepen","dência")', result: "Independência" }])
    const lidas = await lerPlanilha(Buffer.from(await livro.xlsx.writeBuffer()), c.COLUNAS_DA_PLANILHA["dias-sem-aula"])
    expect(dataDaCelula(lidas[0].valores.data)).toBe("2026-09-07")
    expect(lidas[0].valores.motivo).toBe("Independência")
    expect([dataDaCelula("07/09/2026"), dataDaCelula("2026-09-07"), dataDaCelula(46272), dataDaCelula("31/02/2026"), dataDaCelula("amanhã")]).toEqual([
      "2026-09-07",
      "2026-09-07",
      "2026-09-07",
      null,
      null,
    ])
  })

  it("refuses a file that is not a spreadsheet, the old XLS, CSV out of UTF-8, missing columns and no lines", async () => {
    const colunas = c.COLUNAS_DA_PLANILHA.salas
    const motivo = async (bytes: Uint8Array) => {
      const erro = await lerPlanilha(bytes, colunas).then(
        () => null,
        (e: unknown) => e,
      )
      expect(erro).toBeInstanceOf(EntradaInvalida)
      return (erro as EntradaInvalida).campos.arquivo[0]
    }
    expect(await motivo(Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]))).toBe(
      "Salve a planilha como XLSX ou CSV: o formato XLS antigo não é aceito.",
    )
    expect(await motivo(Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x00, 0x01]))).toBe("Não foi possível ler a planilha. Confira se ela é XLSX ou CSV em UTF-8.")
    expect(await motivo(Buffer.from("Código da sala;Tipo\nBPRI-1-03;Laborat\xf3rio", "latin1"))).toBe(
      "Salve o CSV em UTF-8, para os acentos chegarem certos.",
    )
    expect(await motivo(csv([["Código da sala", "Tipo"], ["BPRI-1-03", "Sala convencional"]]))).toBe(
      "A planilha não tem a coluna Sigla do bloco. Use a planilha modelo, sem mudar os títulos da linha 1.",
    )
    expect(await motivo(await xlsx("salas", []))).toBe("A planilha não tem linhas preenchidas abaixo dos títulos.")
    expect(await motivo(csv([[""], ["BPRI-1-03"]]))).toBe("A linha 1 da aba Dados precisa ter os títulos das colunas.")
  })

  it("refuses a small XLSX that opens far beyond the limit, before ExcelJS, even when it hides its parts", async () => {
    const motivo = async (bytes: Uint8Array) => {
      const erro = await lerPlanilha(bytes, c.COLUNAS_DA_PLANILHA.salas).then(
        () => null,
        (e: unknown) => e,
      )
      expect(erro).toBeInstanceOf(EntradaInvalida)
      return (erro as EntradaInvalida).campos.arquivo[0]
    }
    // Um zip de dezenas de KB com uma parte que abre em 40 MB.
    const aberta = Buffer.alloc(40 * 1024 * 1024)
    const bomba = zipCom("xl/worksheets/sheet1.xml", aberta)
    expect(bomba.length).toBeLessThan(c.TAMANHO_MAXIMO_DA_PLANILHA)
    expect(await motivo(bomba)).toBe("A planilha fica grande demais ao abrir: divida em partes.")
    // O fim do zip diz que não há partes, mas o JSZip do ExcelJS as acharia pela assinatura.
    expect(await motivo(zipCom("xl/worksheets/sheet1.xml", aberta, 0))).toBe("A planilha fica grande demais ao abrir: divida em partes.")
    expect(await motivo(zipCom("xl/worksheets/sheet1.xml", Buffer.from("<x/>"), 0))).toBe(
      "Não foi possível ler a planilha. Confira se ela é XLSX ou CSV em UTF-8.",
    )
  })

  it("refuses disk numbers that would make the zip reader look for another directory", () => {
    const normal = zipCom("xl/worksheets/sheet1.xml", Buffer.from("<x/>"))
    expect(() => conferirZip(normal)).not.toThrow()
    // Com 0xffff num dos números de disco, o JSZip do ExcelJS leria o diretório zip64, não este.
    for (const campo of [4, 6]) {
      const comDisco = Buffer.from(normal)
      comDisco.writeUInt16LE(0xffff, comDisco.length - 22 + campo)
      expect(() => conferirZip(comDisco)).toThrow(EntradaInvalida)
    }
  })

  it("normalizes long titles in linear time, as it did with the regular expression", () => {
    expect(
      ["Código da sala (BLOCO-ANDAR-NÚMERO) *", "Situação (opcional)", "a (b) c (d", "(x (y) z)", "a (b\nc) d", "x (y)\nz (w)"].map(normalizarTitulo),
    ).toEqual(["codigo da sala", "situacao", "a c (d", "z)", "a (b c) d", "x z"])
    const titulo = "(".repeat(200_000) + "x"
    const antes = performance.now()
    expect(normalizarTitulo(titulo)).toBe(titulo)
    expect(performance.now() - antes).toBeLessThan(500)
  })

  it("picks the CSV separator outside the quotes, and gives no date for an Excel number too large", () => {
    expect(registrosDoCsv('Item de vistoria,Situação,"Notas; internas; extras"\nProjetor,Fora do formulário,x')).toEqual([
      ["Item de vistoria", "Situação", "Notas; internas; extras"],
      ["Projetor", "Fora do formulário", "x"],
    ])
    expect(dataDaCelula(1_000_000_000)).toBeNull()
  })
})

/**
 * Um zip com uma parte só, compactada: o XLSX que pesa pouco e abre em muito
 * mais. `declaradas` é a contagem de partes que o fim do zip diz ter.
 */
function zipCom(nome: string, conteudo: Buffer, declaradas = 1) {
  const dados = deflateRawSync(conteudo, { level: 9 })
  const caminho = Buffer.from(nome)
  const local = Buffer.alloc(30)
  local.writeUInt32LE(0x04034b50, 0)
  local.writeUInt16LE(20, 4)
  local.writeUInt16LE(8, 8)
  local.writeUInt32LE(dados.length, 18)
  local.writeUInt32LE(conteudo.length, 22)
  local.writeUInt16LE(caminho.length, 26)
  const central = Buffer.alloc(46)
  central.writeUInt32LE(0x02014b50, 0)
  central.writeUInt16LE(20, 4)
  central.writeUInt16LE(20, 6)
  central.writeUInt16LE(8, 10)
  central.writeUInt32LE(dados.length, 20)
  central.writeUInt32LE(conteudo.length, 24)
  central.writeUInt16LE(caminho.length, 28)
  const fim = Buffer.alloc(22)
  fim.writeUInt32LE(0x06054b50, 0)
  fim.writeUInt16LE(declaradas, 8)
  fim.writeUInt16LE(declaradas, 10)
  fim.writeUInt32LE(46 + caminho.length, 12)
  fim.writeUInt32LE(30 + caminho.length + dados.length, 16)
  return Buffer.concat([local, caminho, dados, central, caminho, fim])
}

describe("prévia e gravação (RF089; RN43)", () => {
  const salas = () =>
    xlsx("salas", [
      ["BPRI-2-21", "BPRI", null, "Sala convencional", null, null],
      ["BCUL-T-01", "BCUL", "Bloco de Cultura", "Sala convencional", null, "Ativa"],
      ["BEXT-T-01", "BEXT", null, "Sala convencional", null, null],
    ])

  it("shows line by line what enters and why the others do not, without writing anything", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "joana.prado")
      const antes = await db.select().from(schema.registroHistorico)
      const previa = await previaDaImportacao(ctx, { cadastro: "salas", arquivo: await salas() })
      expect(previa).toMatchObject({ cadastro: "salas", titulo: "Blocos e salas", totais: { inclui: 2, atualiza: 0, sem_mudanca: 0, com_problema: 1 } })
      expect(previa.colunas.map((col) => col.titulo)).toEqual(["Código da sala", "Sigla do bloco", "Nome do bloco", "Tipo", "Nome no horário oficial", "Situação"])
      expect(previa.linhas[1].valores).toMatchObject({ codigo: "BCUL-T-01", nomeDoBloco: "Bloco de Cultura", situacao: "Ativa" })
      expect(resultados(previa)).toEqual([
        [2, "inclui", "sem capacidade até a vistoria"],
        [3, "inclui", "cria o Bloco de Cultura; sem capacidade até a vistoria"],
        [4, "problema", "Bloco BEXT não cadastrado: informe o nome do bloco para criá-lo"],
      ])
      // Nada foi gravado: nem a sala, nem o bloco, nem o histórico.
      expect(await db.select().from(schema.sala).where(eq(schema.sala.codigo, "BPRI-2-21"))).toEqual([])
      expect(await db.select().from(schema.bloco).where(eq(schema.bloco.sigla, "BCUL"))).toEqual([])
      expect(await db.select().from(schema.registroHistorico)).toHaveLength(antes.length)
    })
  })

  it("writes only the confirmed lines of the same spreadsheet, with the detail in the history", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "joana.prado")
      const arquivo = await salas()
      const previa = await previaDaImportacao(ctx, { cadastro: "salas", arquivo })
      const resultado = await importar(ctx, { cadastro: "salas", arquivo, assinatura: previa.assinatura, linhas: [3] })
      expect(resultado).toEqual({ totais: { inclui: 1, atualiza: 0, sem_mudanca: 0 }, recusadas: [], senhas: [] })
      expect(await db.select().from(schema.sala).where(eq(schema.sala.codigo, "BPRI-2-21"))).toEqual([])
      const [sala] = await db.select().from(schema.sala).where(eq(schema.sala.codigo, "BCUL-T-01"))
      expect(sala).toMatchObject({ andar: 0, tipo: "convencional", situacao: "ativa" })
      const historico = await db.select().from(schema.registroHistorico).where(eq(schema.registroHistorico.entidade, "sala"))
      expect(historico.find((h) => h.registroId === String(sala.id))).toMatchObject({
        usuarioId: ctx.usuario.id,
        acao: "inclusao",
        detalhe: "Importação por planilha: blocos e salas",
      })
    })
  })

  it("refuses to write a spreadsheet other than the one in the preview (RN43)", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "joana.prado")
      const previa = await previaDaImportacao(ctx, { cadastro: "salas", arquivo: await salas() })
      const outra = await xlsx("salas", [["BPRI-2-22", "BPRI", null, "Sala convencional", null, null]])
      const erro = await recusa(importar(ctx, { cadastro: "salas", arquivo: outra, assinatura: previa.assinatura, linhas: [2] }), "regra")
      expect(erro.message).toBe("A planilha, o cadastro ou o semestre não são os mesmos da prévia. Valide de novo antes de gravar.")
      expect(erro.regra).toBe("RN43")
    })
  })

  it("ties the write to the register and the semester of the preview (RN43)", async () => {
    await emTransacao(async (db) => {
      const joana = await contextoDe(db, "joana.prado")
      const arquivo = await salas()
      const previa = await previaDaImportacao(joana, { cadastro: "salas", arquivo })
      await recusa(importar(joana, { cadastro: "cursos", arquivo, assinatura: previa.assinatura, linhas: [2] }), "regra")

      const marina = await contextoDe(db, "marina.costa")
      const [doSemestre, outro] = await Promise.all(
        ["2026.2", "2026.1"].map(async (codigo) => (await db.select().from(schema.semestre).where(eq(schema.semestre.codigo, codigo)))[0].id),
      )
      const usos = await xlsx("usos-fixos", [["Uso fixo", "BPRI-T-05", "Noite", "Ensaios do coral do campus", null]])
      const conferida = await previaDaImportacao(marina, { cadastro: "usos-fixos", semestreId: doSemestre, arquivo: usos })
      const erro = await recusa(
        importar(marina, { cadastro: "usos-fixos", semestreId: outro, arquivo: usos, assinatura: conferida.assinatura, linhas: [2] }),
        "regra",
      )
      expect(erro.regra).toBe("RN43")
    })
  })

  it("reports a confirmed line that the spreadsheet does not have", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "joana.prado")
      const arquivo = await salas()
      const previa = await previaDaImportacao(ctx, { cadastro: "salas", arquivo })
      const resultado = await importar(ctx, { cadastro: "salas", arquivo, assinatura: previa.assinatura, linhas: [2, 9] })
      expect(resultado.recusadas).toEqual([{ linha: 9, problema: "A linha não está na planilha, ou está vazia." }])
    })
  })

  it("leaves out, with the reason, a confirmed line that stopped fitting after the preview", async () => {
    await emTransacao(async (db) => {
      const ctx = await contextoDe(db, "joana.prado")
      const arquivo = await xlsx("cursos", [
        ["ADM", "Administração", "Subsequente", "BPRI"],
        ["MEC", "Mecânica", "Técnico integrado", null],
      ])
      const previa = await previaDaImportacao(ctx, { cadastro: "cursos", arquivo })
      expect(previa.totais.inclui).toBe(2)
      // Outra pessoa cadastra Mecânica com outra sigla enquanto a prévia está aberta.
      await incluirCurso(ctx, { sigla: "MECA", nome: "Mecânica", nivel: "superior" })
      const resultado = await importar(ctx, { cadastro: "cursos", arquivo, assinatura: previa.assinatura, linhas: [2, 3] })
      expect(resultado.totais.inclui).toBe(1)
      expect(resultado.recusadas).toEqual([{ linha: 3, problema: "Já existe um curso com esse nome." }])
    })
  })

  it("is done only by whoever can change the area of the register, with the errors by field", async () => {
    await emTransacao(async (db) => {
      const arquivo = await salas()
      const joana = await contextoDe(db, "joana.prado")
      const semAcesso = { ...joana, permissoes: { ...joana.permissoes, cadastros: "sem_acesso" as const } }
      await recusa(planilhaModelo(semAcesso, { cadastro: "salas" }), "sem_permissao")
      await recusa(previaDaImportacao(semAcesso, { cadastro: "salas", arquivo }), "sem_permissao")
      const soConsulta = { ...joana, permissoes: { ...joana.permissoes, cadastros: "consultar" as const } }
      await recusa(previaDaImportacao(soConsulta, { cadastro: "salas", arquivo }), "sem_permissao")
      const previa = await previaDaImportacao(joana, { cadastro: "salas", arquivo })
      await recusa(importar(soConsulta, { cadastro: "salas", arquivo, assinatura: previa.assinatura, linhas: [2] }), "sem_permissao")

      const invalida = (await recusa(
        previaDaImportacao(joana, { cadastro: "outro" as c.CadastroImportavel, arquivo: "planilha" as unknown as Buffer }),
        "entrada_invalida",
      )) as EntradaInvalida
      expect(Object.keys(invalida.campos).sort()).toEqual(["arquivo", "cadastro"])
      const vazia = (await recusa(previaDaImportacao(joana, { cadastro: "salas", arquivo: Buffer.alloc(0) }), "entrada_invalida")) as EntradaInvalida
      expect(vazia.campos).toEqual({ arquivo: ["A planilha está vazia."] })
      const grande = (await recusa(
        previaDaImportacao(joana, { cadastro: "salas", arquivo: Buffer.alloc(c.TAMANHO_MAXIMO_DA_PLANILHA + 1) }),
        "entrada_invalida",
      )) as EntradaInvalida
      expect(grande.campos).toEqual({ arquivo: ["A planilha passa de 2 MB: divida em partes."] })
      const semLinhas = (await recusa(
        importar(joana, { cadastro: "salas", arquivo, assinatura: "abc", linhas: [] }),
        "entrada_invalida",
      )) as EntradaInvalida
      expect(semLinhas.campos).toEqual({ assinatura: ["Valide a planilha antes de gravar."], linhas: ["Nenhuma linha válida para gravar."] })
    })
  })

  it("accepts the File that the form sends", async () => {
    await emTransacao(async (db) => {
      const arquivo = new File([await salas()], "salas.xlsx", { type: c.TIPO_XLSX })
      const previa = await previaDaImportacao(await contextoDe(db, "joana.prado"), { cadastro: "salas", arquivo })
      expect(previa.totais.inclui).toBe(2)
    })
  })
})
