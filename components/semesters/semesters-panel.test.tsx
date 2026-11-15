import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { TooltipProvider } from "@/components/ui/tooltip";

import { resetarCadastro } from "../registry/registry-store";

import { SemestersPanel } from "./semesters-panel";
import {
  resetarSemestres,
  semestresAtuais,
  diasSemAulaAtuais,
} from "./semester-store";

beforeEach(() => {
  resetarCadastro();
  resetarSemestres();
});

/* Radix Select: pointer capture e scrollIntoView não existem no jsdom. */
beforeAll(() => {
  HTMLElement.prototype.hasPointerCapture = vi.fn(() => false);
  HTMLElement.prototype.releasePointerCapture = vi.fn();
  HTMLElement.prototype.scrollIntoView = vi.fn();
});

function painel() {
  return render(
    <TooltipProvider>
      <SemestersPanel />
    </TooltipProvider>,
  );
}

const linha = (codigo: string) =>
  screen.getAllByRole("row").find((r) => r.textContent?.includes(codigo))!;

describe("a lista de semestres", () => {
  it("mostra cada semestre com situação, datas e ano letivo", () => {
    painel();
    expect(linha("2026.1").textContent).toContain("Semestre de trabalho");
    expect(linha("2026.1").textContent).toContain("2026.1/2026.2");
    expect(linha("2026.2").textContent).toContain("Em preparação");
    expect(linha("2026.2").textContent).toContain("03/08/2026");
    expect(linha("2025.1").textContent).toContain("Encerrado");
  });

  it("cria semestre novo e avisa na tela", () => {
    painel();
    fireEvent.click(screen.getByRole("button", { name: "Criar semestre" }));
    const caixa = screen.getByRole("dialog");
    fireEvent.change(within(caixa).getByLabelText("Semestre"), {
      target: { value: "2027.1" },
    });
    fireEvent.change(within(caixa).getByLabelText("Data de início"), {
      target: { value: "2027-02-08" },
    });
    fireEvent.change(within(caixa).getByLabelText("Data de término"), {
      target: { value: "2027-07-05" },
    });
    fireEvent.click(
      within(caixa).getByRole("button", { name: "Criar semestre" }),
    );

    expect(semestresAtuais().some((s) => s.codigo === "2027.1")).toBe(true);
    expect(document.body.textContent).toContain("Semestre 2027.1 criado");
  });

  it("mostra na caixa a recusa de data que invade outro semestre", () => {
    painel();
    fireEvent.click(screen.getByRole("button", { name: "Criar semestre" }));
    const caixa = screen.getByRole("dialog");
    fireEvent.change(within(caixa).getByLabelText("Semestre"), {
      target: { value: "2027.1" },
    });
    fireEvent.change(within(caixa).getByLabelText("Data de início"), {
      target: { value: "2026-03-02" },
    });
    fireEvent.change(within(caixa).getByLabelText("Data de término"), {
      target: { value: "2026-06-15" },
    });
    fireEvent.click(
      within(caixa).getByRole("button", { name: "Criar semestre" }),
    );

    expect(document.body.textContent).toContain(
      "coincidem com o semestre 2026.1",
    );
    expect(screen.queryByRole("dialog")).not.toBeNull();
  });

  it("trava a exclusão do semestre de trabalho e diz por quê", () => {
    painel();
    const excluir = within(linha("2026.1"))
      .getAllByRole("button")
      .find((b) => b.textContent === "Excluir")!;
    expect(excluir.hasAttribute("disabled")).toBe(true);
    expect(excluir.getAttribute("title")).toBe("É o semestre de trabalho.");
  });

  it("exclui o semestre em preparação e desfaz o ano letivo do par", () => {
    painel();
    fireEvent.click(
      within(linha("2026.2"))
        .getAllByRole("button")
        .find((b) => b.textContent === "Excluir")!,
    );
    fireEvent.click(screen.getByRole("button", { name: "Excluir semestre" }));
    expect(semestresAtuais().some((s) => s.codigo === "2026.2")).toBe(false);
  });
});

describe("o ano letivo do técnico", () => {
  it("define o par com o semestre vizinho ainda sem ano", () => {
    painel();
    // 2026.2 está sem par, mas o vizinho 2026.1 já tem ano: é preciso cadastrar o seguinte.
    fireEvent.click(screen.getByRole("button", { name: "Criar semestre" }));
    const criar = screen.getByRole("dialog");
    fireEvent.change(within(criar).getByLabelText("Semestre"), {
      target: { value: "2027.1" },
    });
    fireEvent.change(within(criar).getByLabelText("Data de início"), {
      target: { value: "2027-02-08" },
    });
    fireEvent.change(within(criar).getByLabelText("Data de término"), {
      target: { value: "2027-07-05" },
    });
    fireEvent.click(
      within(criar).getByRole("button", { name: "Criar semestre" }),
    );

    fireEvent.click(
      within(linha("2026.2")).getByRole("button", { name: "Definir" }),
    );
    const caixa = screen.getByRole("dialog");
    fireEvent.click(
      within(caixa).getByLabelText("Outro semestre do ano letivo"),
    );
    fireEvent.click(screen.getByRole("option", { name: "2027.1" }));
    fireEvent.click(screen.getByRole("button", { name: "Definir ano letivo" }));

    expect(document.body.textContent).toContain(
      "Ano letivo 2026.2/2027.1 definido",
    );
  });

  it("diz o que falta quando não há semestre vizinho para parear", () => {
    painel();
    fireEvent.click(
      within(linha("2026.2")).getByRole("button", { name: "Definir" }),
    );
    expect(document.body.textContent).toContain(
      "cadastre antes o semestre anterior ou o seguinte",
    );
  });

  it("desfaz o ano letivo sem tirar os semestres da lista", () => {
    painel();
    fireEvent.click(
      within(linha("2026.1")).getByRole("button", { name: "Desfazer" }),
    );
    expect(
      semestresAtuais().find((s) => s.codigo === "2026.1")?.ano,
    ).toBeNull();
    expect(document.body.textContent).toContain(
      "Os dois semestres continuam cadastrados",
    );
  });
});

describe("os dias sem aula", () => {
  it("lista os dias do semestre de trabalho com o dia da semana", () => {
    painel();
    expect(document.body.textContent).toContain("Dias sem aula de 2026.1");
    expect(document.body.textContent).toContain("Carnaval");
    expect(document.body.textContent).toContain("Sexta");
  });

  it("marca dia novo e recusa dia já marcado", () => {
    painel();
    fireEvent.click(
      screen.getByRole("button", { name: "Marcar dia sem aula" }),
    );
    let caixa = screen.getByRole("dialog");
    fireEvent.change(within(caixa).getByLabelText("Data"), {
      target: { value: "2026-09-07" },
    });
    fireEvent.change(within(caixa).getByLabelText("Motivo"), {
      target: { value: "Independência do Brasil" },
    });
    fireEvent.click(
      within(caixa).getByRole("button", { name: "Marcar dia sem aula" }),
    );
    expect(diasSemAulaAtuais().some((d) => d.data === "2026-09-07")).toBe(true);

    fireEvent.click(
      screen.getByRole("button", { name: "Marcar dia sem aula" }),
    );
    caixa = screen.getByRole("dialog");
    fireEvent.change(within(caixa).getByLabelText("Data"), {
      target: { value: "2026-05-01" },
    });
    fireEvent.change(within(caixa).getByLabelText("Motivo"), {
      target: { value: "Outro motivo" },
    });
    fireEvent.click(
      within(caixa).getByRole("button", { name: "Marcar dia sem aula" }),
    );
    expect(document.body.textContent).toContain(
      "Este dia já está marcado como dia sem aula.",
    );
  });

  it("desmarca dia pela lista", () => {
    painel();
    const linhaTiradentes = screen
      .getAllByRole("row")
      .find((r) => r.textContent?.includes("Tiradentes"))!;
    fireEvent.click(
      within(linhaTiradentes).getByRole("button", { name: "Desmarcar" }),
    );
    expect(diasSemAulaAtuais().some((d) => d.data === "2026-04-21")).toBe(
      false,
    );
  });

  it("importa dias por planilha sem duplicar", () => {
    painel();
    fireEvent.click(screen.getByRole("button", { name: /Importar dias/ }));
    fireEvent.click(
      screen.getByRole("button", { name: "Usar a planilha de exemplo" }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Validar planilha" }));
    expect(document.body.textContent).toContain("Data repetida na planilha");

    const gravar = screen
      .getAllByRole("button")
      .find((b) =>
        /^Gravar \d+ (linha válida|linhas válidas)$/.test(b.textContent ?? ""),
      );
    fireEvent.click(gravar!);
    expect(diasSemAulaAtuais().some((d) => d.data === "2026-06-11")).toBe(true);
  });
});

describe("preparar o semestre que vem", () => {
  it("mostra o que existe no semestre anterior, grupo por grupo", () => {
    painel();
    fireEvent.click(
      within(linha("2026.2")).getByRole("button", { name: "Preparar" }),
    );
    const caixa = screen.getByRole("dialog");
    expect(caixa.textContent).toContain("Do semestre 2026.1 para 2026.2");
    expect(caixa.textContent).toContain("Salas de referência do técnico");
    expect(caixa.textContent).toContain("Vistorias das salas");
  });

  it("diz que a sala de referência não passa fora do ano letivo", () => {
    painel();
    fireEvent.click(
      within(linha("2026.2")).getByRole("button", { name: "Preparar" }),
    );
    // 2026.2 não tem ano letivo: a sala de referência fica retida.
    expect(document.body.textContent).toContain(
      "não formam o ano letivo do técnico",
    );
  });

  it("revisa e confirma, deixando de fora a sala que não pode", () => {
    painel();
    fireEvent.click(
      within(linha("2026.2")).getByRole("button", { name: "Preparar" }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Revisar" }));
    expect(document.body.textContent).toMatch(/registros entram no 2026\.2/);

    fireEvent.click(
      screen.getByRole("button", { name: "Confirmar preparação" }),
    );
    expect(
      semestresAtuais().find((s) => s.codigo === "2026.2")?.heranca,
    ).not.toBeNull();
    expect(document.body.textContent).toContain(
      "Preparação do 2026.2 confirmada",
    );
  });

  it("depois de preparada a caixa abre como Rever e o chip conta o que entrou", () => {
    painel();
    fireEvent.click(
      within(linha("2026.2")).getByRole("button", { name: "Preparar" }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Revisar" }));
    fireEvent.click(
      screen.getByRole("button", { name: "Confirmar preparação" }),
    );

    expect(
      within(linha("2026.2")).getByRole("button", { name: "Rever preparação" }),
    );
    expect(linha("2026.2").textContent).toMatch(/registro[s]? herdado/);
    expect(
      within(linha("2026.2"))
        .getAllByRole("button")
        .find((b) => b.textContent === "Excluir")!
        .getAttribute("title"),
    ).toBe("A preparação deste semestre já foi confirmada.");
  });
});
