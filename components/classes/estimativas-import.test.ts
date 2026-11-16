import { describe, expect, it } from "vitest"

import { configEstimativas } from "./estimativas-import"
import { resetarTurmas, turmaPorId, turmasAtuais } from "./store"

const cfg = () => {
  resetarTurmas()
  return configEstimativas(turmasAtuais());
};

const confere = (brutas: Record<string, string>[]) => {
  const c = cfg();
  const lidas = brutas.map((b) => c.ler(b));
  return lidas.map((l, i) => c.validar(l, i, lidas));
};

describe("import config for estimativas de alunos", () => {
  it("matches the class by name without caring about case", () => {
    const [r] = confere([{ turma: "912c", alunos: "40" }]);
    expect(r.acao).toBe("atualiza");
  })

  it("refuses a class the semester does not have", () => {
    const [r] = confere([{ turma: "999Z", alunos: "40" }]);
    expect(r.problema).toBe("Turma não encontrada no semestre");
  })

  it("asks for the estimate when the cell came empty", () => {
    const [r] = confere([{ turma: "912C", alunos: "" }]);
    expect(r.problema).toBe("Estimativa de alunos não informada");
  })

  it("refuses an estimate that is not a number above zero", () => {
    const [r] = confere([{ turma: "912C", alunos: "zero" }]);
    expect(r.problema).toBe("A estimativa de alunos deve ser um número maior que zero.");
  })

  it("flags a class repeated inside the sheet", () => {
    const [outra, repetida] = confere([
      { turma: "912C", alunos: "40" },
      { turma: "912C", alunos: "41" },
    ]);
    expect(outra.problema).toBeUndefined();
    expect(repetida.problema).toBe("Turma repetida na planilha (linha 2)");
  })

  it("says the row changes nothing when the number is already that", () => {
    const comAlunos = turmasAtuais().find((t) => t.alunos)!;
    const [r] = confere([{ turma: comAlunos.codigo, alunos: String(comAlunos.alunos) }]);
    expect(r.nota).toBe("Sem mudança");
  })

  it("names the estimate the class has today on a row that changes it", () => {
    const comAlunos = turmasAtuais().find((t) => t.alunos)!;
    const [r] = confere([{ turma: comAlunos.codigo, alunos: "99" }]);
    expect(r.nota).toBe(`Hoje: ${comAlunos.alunos}`);
  })

  it("writes every valid row through the store", () => {
    const c = cfg();
    const alvo = turmasAtuais().find((t) => t.alunos !== 37)!;
    const lidas = [{ turma: alvo.codigo, alunos: "37" }].map((b) => c.ler(b));
    const validas = lidas.filter((l) => !c.validar(l, 0, lidas).problema);
    c.gravar(validas, "levantamento.csv");
    expect(turmaPorId(alvo.id)!.alunos).toBe(37);
  });
})
