import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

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

// A extração usa pdfjs e Web Worker, que não existem no jsdom: mockamos o leitor e cobrimos o
// roteamento — o que a pessoa solta no drop-zone decide qual conferência abre.
const leitura = vi.hoisted(() => ({ sucesso: null as unknown }))
vi.mock("@/lib/horario-oficial/leitura", () => ({
  lerPdfLocal: async () => leitura.sucesso,
}))

const extracaoPdf = {
  totalPaginas: 1,
  paginas: [{ pagina: 1, titulo: "QUÍMICA - 711C", blocos: [], pendencias: [] }],
  arquivo: { nome: "HORARIO.pdf", bytes: 10, sha256: "a".repeat(64) },
}

function soltarArquivo(nome: string, tipo: string) {
  const campo = document.querySelector('input[type="file"]') as HTMLInputElement
  fireEvent.change(campo, { target: { files: [new File(["x"], nome, { type: tipo })] } })
}

describe("SchedulePanel: um drop-zone, dois caminhos", () => {
  afterEach(() => {
    cleanup()
    leitura.sucesso = null
  })

  it("solta o PDF e abre a conferência do PDF, sem falar em planilha", async () => {
    leitura.sucesso = extracaoPdf
    renderPainel()

    soltarArquivo("HORARIO_2026.pdf", "application/pdf")

    // O fluxo é dentro da aba, não um modal por cima da tela.
    await waitFor(() => expect(screen.getByRole("button", { name: "Processar PDF" })).toBeTruthy())
    expect(screen.queryByRole("dialog")).toBeNull()
  })

  it("solta o CSV e segue pelo caminho da planilha", async () => {
    renderPainel()

    soltarArquivo("horario.csv", "text/csv")

    await waitFor(() => expect(screen.getByText(/horario\.csv/)).toBeTruthy())
    expect(screen.queryByRole("button", { name: "Processar PDF" })).toBeNull()
  })

  it("recusa o que não é PDF nem CSV, dizendo o que aceita", async () => {
    renderPainel()

    soltarArquivo("horario.xlsx", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")

    await waitFor(() =>
      expect(screen.getByText(/PDF do horário oficial ou um CSV/)).toBeTruthy(),
    )
  })
})
