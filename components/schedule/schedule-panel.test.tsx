import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { TooltipProvider } from "@/components/ui/tooltip";

import { turmasAtuais, resetarTurmas } from "../classes/store";
import { resetarCadastro } from "../registry/registry-store";

import { SchedulePanel } from "./schedule-panel";
import { resetarHorarioOficial } from "./schedule-store";

afterEach(() => {
  cleanup();
  resetarTurmas();
  resetarCadastro();
  resetarHorarioOficial();
});

const renderPainel = (props: Parameters<typeof SchedulePanel>[0] = {}) =>
  render(
    <TooltipProvider>
      <SchedulePanel {...props} />
    </TooltipProvider>,
  );

const chip = (nome: string | RegExp) => {
  const botao = screen.getByRole("button", { name: nome });
  fireEvent.click(botao);
  return botao;
};

describe("SchedulePanel", () => {
  it("lists the imports the semester already has", () => {
    renderPainel();
    const v2 = screen.getByRole("row", {
      name: /horario_oficial_2026\.1-2026\.2_v2\.pdf/,
    });
    expect(v2.textContent).toContain("185 páginas");
    expect(v2.textContent).toContain("Marina Costa");
    expect(v2.textContent).toContain("versão 2");
    expect(
      screen.getByRole("row", { name: /horario_oficial_2026\.1-2026\.2\.pdf/ })
        .textContent,
    ).toContain("versão 1");
  });

  it("shows what the sheet would change before writing any of it", () => {
    renderPainel();
    fireEvent.click(
      screen.getByRole("button", { name: "Usar planilha de exemplo" }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Importar" }));

    expect(document.body.textContent).toContain("Dia inválido");
    expect(document.body.textContent).toContain("não associado a uma sala");
    expect(document.body.textContent).toMatch(/914C: \d+ aulas \(turma nova\)/);
    expect(turmasAtuais().some((t) => t.codigo === "914C")).toBe(false);
  });

  it("writes the valid rows and shows the new version of the schedule", async () => {
    renderPainel();
    fireEvent.click(
      screen.getByRole("button", { name: "Usar planilha de exemplo" }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Importar" }));
    fireEvent.click(
      screen.getByRole("button", { name: /Gravar \d+ linhas válidas/ }),
    );

    await waitFor(() =>
      expect(turmasAtuais().some((t) => t.codigo === "914C")).toBe(true),
    );
    const planilha = screen.getByRole("row", {
      name: /horario_oficial_exemplo\.csv/,
    });
    expect(planilha.textContent).toContain("versão 3");
    // A planilha modelo não tem páginas, como o PDF.
    expect(planilha.textContent).not.toContain("página");
  });

  it("shows the changes of the last version and where each conflict goes", () => {
    renderPainel({ abaInicial: "versao" });
    expect(document.body.textContent).toContain("mudanças nesta versão");
    chip(/^Em conflito/);

    const linha = screen.getByRole("row", { name: /912C/ });
    expect(linha.textContent).toContain("Em conflito");
    expect(linha.querySelector("a")?.getAttribute("href")).toBe(
      "/alocacao/encaixes",
    );
  });

  it("filters the changes by class", () => {
    renderPainel({ abaInicial: "versao" });
    fireEvent.change(screen.getByLabelText("Buscar turma ou disciplina"), {
      target: { value: "sociologia" },
    });
    const codigos = [...document.querySelectorAll("tbody tr")].map(
      (tr) => tr.textContent,
    );
    expect(codigos.length).toBe(1);
    expect(codigos[0]).toContain("Sociologia");
  });
});
