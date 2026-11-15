import { beforeEach, describe, expect, it } from "vitest";

import {
  alterarSemestre,
  criarSemestre,
  confirmarPreparacao,
  desmarcarDiaSemAula,
  desfazerAnoLetivo,
  excluirSemestre,
  importarDiasSemAula,
  marcarDiaSemAula,
  motivoNaoExcluir,
  paresDisponiveis,
  resetarSemestres,
  semestresAtuais,
  vincularAnoLetivo,
  diasSemAulaAtuais,
} from "./semester-store";

beforeEach(() => resetarSemestres());

const codigo = () => semestresAtuais().map((s) => s.codigo);

describe("criar semestre", () => {
  it("recusa código fora do formato", () => {
    expect(criarSemestre({ codigo: "2026-3", inicio: "2027-02-08", fim: "2027-07-05" })).toMatchObject({
      ok: false,
      motivo: "O semestre se escreve como 2026.1 ou 2026.2.",
    });
  });

  it("recusa término antes do início", () => {
    expect(
      criarSemestre({ codigo: "2027.1", inicio: "2027-07-05", fim: "2027-02-08" }).motivo,
    ).toMatch(/término posterior/);
  });

  it("recusa datas que coincidem com outro semestre", () => {
    const r = criarSemestre({ codigo: "2027.1", inicio: "2026-03-01", fim: "2026-06-01" });
    expect(r).toMatchObject({ ok: false });
    expect(r.motivo).toContain("coincidem com o semestre 2026.1");
  });

  it("recusa datas fora da ordem dos semestres", () => {
    const r = criarSemestre({ codigo: "2027.1", inicio: "2026-01-05", fim: "2026-01-30" });
    expect(r.motivo).toMatch(/não seguem a ordem/);
    expect(r.motivo).toContain("2026.2");
  });

  it("recuta semestre já cadastrado", () => {
    expect(criarSemestre({ codigo: "2026.1", inicio: "2026-02-09", fim: "2026-07-10" }).motivo).toBe(
      "Este semestre já está cadastrado.",
    );
  });

  it("cria em preparação, e com par define o ano letivo dos dois", () => {
    criarSemestre({ codigo: "2027.1", inicio: "2027-02-08", fim: "2027-07-05" });
    expect(semestresAtuais().find((s) => s.codigo === "2027.1")).toMatchObject({
      situacao: "Em preparação",
      ano: null,
    });

    criarSemestre({ codigo: "2027.2", inicio: "2027-08-02", fim: "2027-12-15", par: "2027.1" });
    const dois = semestresAtuais();
    expect(dois.find((s) => s.codigo === "2027.2")?.ano).toBe("2027.1/2027.2");
    expect(dois.find((s) => s.codigo === "2027.1")?.ano).toBe("2027.1/2027.2");
  });
});

describe("ano letivo do técnico", () => {
  it("só oferece o semestre vizinho ainda sem par", () => {
    expect(paresDisponiveis("2026.2").map((s) => s.codigo)).toEqual([]);
    criarSemestre({ codigo: "2027.1", inicio: "2027-02-08", fim: "2027-07-05" });
    expect(paresDisponiveis("2027.1").map((s) => s.codigo)).toEqual(["2026.2"]);
  });

  it("vincula e desfaz deixando os dois semestres", () => {
    criarSemestre({ codigo: "2027.1", inicio: "2027-02-08", fim: "2027-07-05" });
    expect(vincularAnoLetivo("2026.2", "2027.1").aviso).toBe("Ano letivo 2026.2/2027.1 definido.");
    desfazerAnoLetivo("2026.2");
    expect(codigo()).toContain("2027.1");
    expect(semestresAtuais().find((s) => s.codigo === "2027.1")?.ano).toBeNull();
  });

  it("recusa par longe no tempo", () => {
    expect(vincularAnoLetivo("2026.2", "2025.1").motivo).toMatch(/anterior ou o seguinte/);
  });
});

describe("excluir semestre", () => {
  it("bloqueia o semestre de trabalho e o encerrado", () => {
    expect(motivoNaoExcluir(semestresAtuais().find((s) => s.codigo === "2026.1")!)).toBe(
      "É o semestre de trabalho.",
    );
    expect(motivoNaoExcluir(semestresAtuais().find((s) => s.codigo === "2025.2")!)).toMatch(
      /histórico/,
    );
  });

  it("deixa o outro semestre sem ano letivo quando o par sai", () => {
    criarSemestre({ codigo: "2027.1", inicio: "2027-02-08", fim: "2027-07-05", par: "2026.2" });
    expect(excluirSemestre("2027.1").ok).toBe(true);
    expect(semestresAtuais().find((s) => s.codigo === "2026.2")?.ano).toBeNull();
  });

  it("não deixa excluir semestre já preparado", () => {
    confirmarPreparacao("2026.2", { origem: "2026.1", escolhas: {}, recusas: [] });
    expect(motivoNaoExcluir(semestresAtuais().find((s) => s.codigo === "2026.2")!)).toBe(
      "A preparação deste semestre já foi confirmada.",
    );
  });
});

describe("datas do semestre", () => {
  it("edita início e término", () => {
    expect(alterarSemestre("2026.2", { inicio: "2026-08-10", fim: "2026-12-20" }).ok).toBe(true);
    expect(semestresAtuais().find((s) => s.codigo === "2026.2")).toMatchObject({
      inicio: "2026-08-10",
      fim: "2026-12-20",
    });
  });

  it("recusa semestre inexistente", () => {
    expect(alterarSemestre("2030.1", { inicio: "2030-02-01", fim: "2030-06-01" }).motivo).toBe(
      "O semestre 2030.1 não está cadastrado.",
    );
  });
});

describe("dias sem aula", () => {
  it("marca, ordena e desmarca", () => {
    marcarDiaSemAula("2026-09-07", "Independência do Brasil");
    const setembro = diasSemAulaAtuais().find((d) => d.data === "2026-09-07");
    expect(setembro?.motivo).toBe("Independência do Brasil");

    desmarcarDiaSemAula("2026-09-07");
    expect(diasSemAulaAtuais().some((d) => d.data === "2026-09-07")).toBe(false);
  });

  it("recusa data fora do formato, motivo vazio e dia repetido", () => {
    expect(marcarDiaSemAula("07/09/2026", "x").motivo).toBe("A data se escreve 2026-05-04.");
    expect(marcarDiaSemAula("2026-09-07", "  ").motivo).toBe("Diga o motivo do dia sem aula.");
    expect(marcarDiaSemAula("2026-05-01", "x").motivo).toMatch(/já está marcado/);
  });

  it("importa sem duplicar dia já marcado", () => {
    const novos = importarDiasSemAula([
      { data: "2026-05-01", motivo: "Dia do Trabalho" },
      { data: "2026-06-11", motivo: "Festa junina" },
    ]);
    expect(novos).toBe(1);
    expect(diasSemAulaAtuais().filter((d) => d.data === "2026-06-11")).toHaveLength(1);
  });
});

describe("preparação", () => {
  it("grava escolhas e recusas no semestre em preparação", () => {
    const r = confirmarPreparacao("2026.2", {
      origem: "2026.1",
      escolhas: { turmas: ["3A · manhã → BPRI-1-03"] },
      recusas: [{ registro: "BPRI-1-05 · manhã · Biblioteca", motivo: "Sala desativada." }],
    });
    expect(r.ok).toBe(true);
    expect(semestresAtuais().find((s) => s.codigo === "2026.2")?.heranca).toMatchObject({
      origem: "2026.1",
      recusas: [{ motivo: "Sala desativada." }],
    });
  });

  it("recusa preparar o semestre de trabalho", () => {
    expect(confirmarPreparacao("2026.1", { origem: "2025.2", escolhas: {}, recusas: [] }).motivo).toBe(
      "Só se prepara o semestre que está em preparação.",
    );
  });
});
