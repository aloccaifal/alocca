import { beforeEach, describe, expect, it } from "vitest";

import type { Sala } from "../allocation/rooms-data";
import type { Turma } from "../classes/classes-data";
import { registrarIndisponibilidade, resetarCadastro, salasAtuais } from "../registry/registry-store";

import { conferirLinhas, lerPlanilha } from "../import/spreadsheet";

import {
  configDiasSemAula,
  registrosHerdaveis,
  revisarHeranca,
  semestreAnterior,
} from "./semester-logic";
import { resetarSemestres } from "./semester-store";

beforeEach(() => {
  resetarCadastro();
  resetarSemestres();
});

const turmas = [
  { id: "1", codigo: "3A", curso: "INFO-V", turno: "Manhã", nivel: "Técnico", sala: "BPRI-1-03" },
  { id: "2", codigo: "914C", curso: "INFO-V", turno: "Manhã", nivel: "Técnico", sala: null },
] as Turma[];

const vazio = {
  turmas: [] as Turma[],
  salas: [] as Sala[],
  usos: [],
  destinacoes: [],
  disciplinasFora: [] as string[],
};

const datasNovas = { inicio: "2026-08-03", fim: "2026-12-18" };

describe("o que pode ser herdado", () => {
  it("só leva a sala de referência dentro do ano letivo do técnico", () => {
    const salas = salasAtuais();
    expect(
      registrosHerdaveis({ ...vazio, salas, turmas, mesmoAnoLetivo: false }).turmas,
    ).toEqual([]);
    expect(
      registrosHerdaveis({ ...vazio, salas, turmas, mesmoAnoLetivo: true }).turmas.map(
        (r) => r.detalhe,
      ),
    ).toEqual(["3A · Manhã → BPRI-1-03"]);
  });

  it("traz usos, destinações, disciplinas fora e vistorias de salas ativas", () => {
    const salas = salasAtuais();
    const registros = registrosHerdaveis({
      ...vazio,
      salas,
      usos: [{ sala: "BPRI-1-03", turno: "Tarde", atividade: "Reunião de colegiado" }],
      destinacoes: [{ sala: "BINF-1-02", turno: "Noite", curso: "ENFERM-V" }],
      disciplinasFora: ["Estágio supervisionado"],
      mesmoAnoLetivo: true,
    });
    expect(registros.usosFixos.map((r) => r.detalhe)).toEqual([
      "BPRI-1-03 · Tarde · Reunião de colegiado",
    ]);
    expect(registros.destinacoes.map((r) => r.detalhe)).toEqual(["BINF-1-02 · Noite · ENFERM-V"]);
    expect(registros.disciplinasFora.map((r) => r.detalhe)).toEqual(["Estágio supervisionado"]);
    // BPRI-1-03 é a sala do fixture sem vistoria feita; as demais têm.
    expect(registros.vistorias.some((r) => r.sala === "BPRI-1-03")).toBe(false);
    expect(registros.vistorias.every((r) => r.detalhe.includes("vistoria de"))).toBe(true);
  });
});

describe("a revisão", () => {
  it("deixa de fora sala desativada", () => {
    const salas = salasAtuais().map((s) =>
      s.codigo === "BPRI-1-03" ? { ...s, situacao: "Desativada" as const } : s,
    );
    const registros = registrosHerdaveis({ ...vazio, salas, turmas, mesmoAnoLetivo: true });
    const { aceitos, recusas } = revisarHeranca(registros.turmas, { ...datasNovas, salas });
    expect(aceitos).toEqual([]);
    expect(recusas[0].motivo).toBe("Sala desativada ou ausente do cadastro.");
  });

  it("deixa de fora sala indisponível nas datas do semestre novo", () => {
    registrarIndisponibilidade("BPRI-1-03", {
      de: "2026-08-01",
      ate: "2026-09-30",
      motivo: "Reforma",
    });
    const salas = salasAtuais();
    const registros = registrosHerdaveis({ ...vazio, salas, turmas, mesmoAnoLetivo: true });
    const { recusas } = revisarHeranca(registros.turmas, { ...datasNovas, salas });
    expect(recusas[0].motivo).toBe("Sala indisponível nas datas do novo semestre.");
  });

  it("a janela de obra antes do semestre novo não barra a herança", () => {
    registrarIndisponibilidade("BPRI-1-03", {
      de: "2026-04-01",
      ate: "2026-04-30",
      motivo: "Pintura",
    });
    const salas = salasAtuais();
    const registros = registrosHerdaveis({ ...vazio, salas, turmas, mesmoAnoLetivo: true });
    const { aceitos } = revisarHeranca(registros.turmas, { ...datasNovas, salas });
    expect(aceitos).toHaveLength(1);
  });

  it("duas escolhas na mesma sala e turno se recusam entre si", () => {
    const salas = salasAtuais();
    const registros = registrosHerdaveis({
      ...vazio,
      salas,
      usos: [
        { sala: "BPRI-1-04", turno: "Manhã", atividade: "Projeto social" },
        { sala: "BPRI-1-04", turno: "Manhã", atividade: "Cursa de música" },
      ],
      mesmoAnoLetivo: true,
    });
    const { aceitos, recusas } = revisarHeranca(registros.usosFixos, { ...datasNovas, salas });
    expect(aceitos).toHaveLength(1);
    expect(recusas[0].motivo).toBe("A sala já tem outro uso selecionado neste turno.");
  });

  it("a destinação cede a sala à turma do mesmo curso, e ao outro curso não", () => {
    const salas = salasAtuais();
    const registros = registrosHerdaveis({
      ...vazio,
      salas,
      turmas,
      destinacoes: [
        { sala: "BPRI-1-03", turno: "Manhã", curso: "INFO-V" },
        { sala: "BPRI-1-03", turno: "Manhã", curso: "ELET-V" },
      ],
      mesmoAnoLetivo: true,
    });
    const { aceitos, recusas } = revisarHeranca(
      [...registros.turmas, ...registros.destinacoes],
      { ...datasNovas, salas },
    );
    expect(aceitos.map((r) => r.detalhe)).toEqual([
      "3A · Manhã → BPRI-1-03",
      "BPRI-1-03 · Manhã · INFO-V",
    ]);
    expect(recusas).toEqual([
      {
        registro: "BPRI-1-03 · Manhã · ELET-V",
        motivo: "A sala já tem outro uso selecionado neste turno.",
      },
    ]);
  });

  it("turma sem sala de referência fica de fora", () => {
    const semSala = {
      chave: "turmas" as const,
      sala: "",
      turno: "Manhã",
      nome: "914C",
      detalhe: "914C · Manhã → sem sala",
    };
    const { recusas } = revisarHeranca([semSala], { ...datasNovas, salas: salasAtuais() });
    expect(recusas[0].motivo).toBe("Turma sem sala de referência na origem.");
  });
});

describe("a planilha de dias sem aula", () => {
  it("aponta data errada, motivo faltando e dia fora dos semestres", () => {
    const cfg = configDiasSemAula();
    const leitura = lerPlanilha(
      ["Data,Motivo", "2026-05-04,Dia do Trabalho", "banana,Festa junina", "2027-09-07,Independência", "2026-06-11,"].join("\n"),
      cfg,
    );
    expect("erro" in leitura).toBe(false);
    const conferidas = conferirLinhas(cfg, (leitura as { linhas: never[] }).linhas as never);
    expect(conferidas.map((c) => c.resultado.problema ?? c.resultado.acao)).toEqual([
      "inclui",
      "Data inválida: use aaaa-mm-dd",
      "Data fora dos semestres cadastrados",
      "Motivo não informado",
    ]);
  });

  it("marca como atualização o dia já cadastrado", () => {
    const cfg = configDiasSemAula();
    const leitura = lerPlanilha("Data,Motivo\n2026-05-01,Dia do Trabalho\n", cfg);
    const conferidas = conferirLinhas(cfg, (leitura as { linhas: never[] }).linhas as never);
    expect(conferidas[0].resultado).toMatchObject({ acao: "atualiza" });
  });
});

describe("o semestre anterior", () => {
  it("é o vizinho imediato em código", () => {
    expect(
      semestreAnterior("2026.2", [{ codigo: "2026.2" }, { codigo: "2026.1" }, { codigo: "2025.2" }]),
    ).toBe("2026.1");
    expect(semestreAnterior("2026.1", [{ codigo: "2025.2" }])).toBe("2025.2");
    expect(semestreAnterior("2020.1", [{ codigo: "2026.1" }])).toBeNull();
  });
});
