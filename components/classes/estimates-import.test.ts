import { describe, expect, it, vi } from "vitest";

import { casarTurmas, configEstimativas } from "./estimates-import";

const turmas = [
  { id: 1, nome: "211C Manhã" },
  { id: 2, nome: "912C Noite" },
  { id: 3, nome: "311C Manhã" },
  { id: 4, nome: "311C Noite" },
];

const gravarNoServidor = vi.fn();

const cfg = () => configEstimativas(turmas, gravarNoServidor);

const confere = (brutas: Record<string, string>[]) => {
  const c = cfg();
  const lidas = brutas.map((b) => c.ler(b));
  return lidas.map((l, i) => c.validar(l, i, lidas));
};

describe("casarTurmas", () => {
  it("casa o código sem turno, sem diferenciar caixa", () => {
    const [r] = casarTurmas([{ turma: "211c", alunos: 30 }], turmas);
    expect(r).toMatchObject({ turmaId: 1, alunos: 30 });
  });

  it("casa o nome com o turno, sem acento nem caixa", () => {
    const [a, b] = casarTurmas(
      [
        { turma: "211C Manhã", alunos: 30 },
        { turma: "311c manha", alunos: 20 },
      ],
      turmas,
    );
    expect(a.turmaId).toBe(1);
    expect(b.turmaId).toBe(3);
  });

  it("recusa o nome que o semestre não tem", () => {
    const [r] = casarTurmas([{ turma: "999Z", alunos: 30 }], turmas);
    expect(r.turmaId).toBeUndefined();
    expect(r.motivo).toBe("Turma não encontrada no semestre.");
  });

  it("recusa o código que existe em dois turnos", () => {
    const [r] = casarTurmas([{ turma: "311C", alunos: 30 }], turmas);
    expect(r.turmaId).toBeUndefined();
    expect(r.motivo).toBe("Turma ambígua: informe o turno (ex.: 211C Manhã).");
  });

  it("recusa o turno que a turma não tem", () => {
    const [r] = casarTurmas([{ turma: "211C Noite", alunos: 30 }], turmas);
    expect(r.motivo).toBe("Turma não encontrada no semestre.");
  });
});

describe("import config for estimativas de alunos", () => {
  it("casa a turma pelo código sem diferenciar caixa", () => {
    const [r] = confere([{ turma: "912c", alunos: "40" }]);
    expect(r.problema).toBeUndefined();
    expect(r.acao).toBe("atualiza");
  });

  it("recusa a turma que o semestre não tem", () => {
    const [r] = confere([{ turma: "999Z", alunos: "40" }]);
    expect(r.problema).toBe("Turma não encontrada no semestre.");
  });

  it("recusa a turma ambígua", () => {
    const [r] = confere([{ turma: "311C", alunos: "40" }]);
    expect(r.problema).toBe("Turma ambígua: informe o turno (ex.: 211C Manhã).");
  });

  it("pede a estimativa quando a célula veio vazia", () => {
    const [r] = confere([{ turma: "912C", alunos: "" }]);
    expect(r.problema).toBe("Estimativa de alunos não informada");
  });

  it("recusa estimativa que não é número acima de zero", () => {
    const [r] = confere([{ turma: "912C", alunos: "zero" }]);
    expect(r.problema).toBe("A estimativa de alunos deve ser um número maior que zero.");
  });

  it("aponta a turma repetida na planilha", () => {
    const [outra, repetida] = confere([
      { turma: "912C", alunos: "40" },
      { turma: "912C Noite", alunos: "41" },
    ]);
    expect(outra.problema).toBeUndefined();
    expect(repetida.problema).toBe("Turma repetida na planilha (linha 2)");
  });

  it("grava pelo servidor as linhas válidas e conta as gravadas e as recusadas", async () => {
    gravarNoServidor.mockResolvedValueOnce({
      ok: true,
      dados: { gravadas: 1, recusadas: [{ turma: "912C", motivo: "Sem permissão." }] },
    });
    const c = cfg();
    const lidas = [{ turma: "211c", alunos: "37" }].map((b) => c.ler(b));
    const retorno = await c.gravar(lidas, "levantamento.csv");
    expect(gravarNoServidor).toHaveBeenCalledWith([{ turma: "211c", alunos: 37 }]);
    expect(retorno).toEqual({
      mensagem: "1 gravada.",
      recusadas: [{ linha: "912C", motivo: "Sem permissão." }],
    });
  });

  it("devolve o motivo quando o servidor recusa tudo", async () => {
    gravarNoServidor.mockResolvedValueOnce({ ok: false, motivo: "Sem permissão." });
    const c = cfg();
    const lidas = [{ turma: "211C", alunos: "37" }].map((b) => c.ler(b));
    expect(await c.gravar(lidas, "x.csv")).toEqual({ erro: "Sem permissão." });
  });
});
