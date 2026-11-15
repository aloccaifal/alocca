import { beforeEach, describe, expect, it } from "vitest"

import { conferirLinhas, lerPlanilha, linhasValidas } from "../import/spreadsheet"

import { configUsuarios } from "./user-import"
import { papeisAtuais, resetarUsuarios, usuariosAtuais } from "./user-store"

beforeEach(() => {
  resetarUsuarios();
});

/** Planilha escrita como o ImportDialog lê: cabeçalho, linhas, conferência. */
function conferir(texto: string) {
  const cfg = configUsuarios();
  const lida = lerPlanilha(texto, cfg);
  if (!lida.linhas) throw new Error(lida.erro ?? "a planilha não abriu");
  return conferirLinhas(cfg, lida.linhas);
}

const CABECALHO = "Nome *,Usuário *,Ramal,Papéis *,Situação"

describe("a planilha de usuários", () => {
  it("lê os papéis separados por ponto e vírgula e grava a conta nova", () => {
    const conferidas = conferir(
      [
        CABECALHO,
        "Ana Ribeiro,ana.ribeiro,2145,alocação; mapeamento,ativo",
        "Caio Souza,caio.souza,2146,mapeamento,inativo",
      ].join("\n"),
    );

    const validas = linhasValidas(conferidas);
    expect(validas.map((l) => l.papeis)).toEqual([
      ["alocação", "mapeamento"],
      ["mapeamento"],
    ]);
    expect(validas[1].ativo).toBe(false);

    configUsuarios().gravar(validas, "contas.csv");
    expect(usuariosAtuais().map((u) => u.login)).toContain("ana.ribeiro");
    expect(usuariosAtuais().find((u) => u.login === "caio.souza")?.ativo).toBe(false);
  });

  it("diz que atualiza quem já tinha conta", () => {
    const conferidas = conferir(
      [CABECALHO, "Paulo Lima,paulo.lima,2131,alocação,ativo"].join("\n"),
    );
    expect(conferidas[0].resultado.acao).toBe("atualiza");
    expect(conferidas[0].resultado.nota).toBe("já tinha conta");
  });

  it("barra linha sem papel e papel que não existe", () => {
    const conferidas = conferir(
      [
        CABECALHO,
        "Sem Papel,sem.papel,2100,,ativo",
        "Papel Falso,papel.falso,2101,coordenacao,ativo",
      ].join("\n"),
    );
    expect(conferidas[0].resultado.problema).toBe("Nenhum papel na linha");
    expect(conferidas[1].resultado.problema).toContain("não cadastrado");
  });

  it("barra o login repetido dentro da própria planilha", () => {
    const conferidas = conferir(
      [
        CABECALHO,
        "Ana Ribeiro,ana.ribeiro,2145,alocação,ativo",
        "Ana Ribeiro Bis,ana.ribeiro,2146,alocação,ativo",
      ].join("\n"),
    );
    expect(conferidas[1].resultado.problema).toContain("repetido na planilha");
  });

  it("aceita o nome do papel em outra caixa e grava o nome cadastrado", () => {
    const conferidas = conferir(
      [CABECALHO, "Ana Ribeiro,ana.ribeiro,2145,Mapeamento,ativo"].join("\n"),
    );
    const validas = linhasValidas(conferidas);
    expect(validas.length).toBe(1);

    configUsuarios().gravar(validas, "contas.csv");
    const gravada = usuariosAtuais().find((u) => u.login === "ana.ribeiro");
    expect(gravada?.papeis).toEqual([papeisAtuais()[1].nome]);
  });
});
