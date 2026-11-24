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

vi.mock("@/lib/official-schedule/actions", () => ({
  importarHorarioAction: vi.fn(),
  lerHorarioDoBancoAction: vi.fn(),
}));
import { resetOfficialSchedule } from "./schedule-store";

afterEach(() => {
  cleanup();
  resetarTurmas();
  resetarCadastro();
  resetOfficialSchedule();
});

const renderPanel = (props: Parameters<typeof SchedulePanel>[0] = {}) =>
  render(
    <TooltipProvider>
      <SchedulePanel {...props} />
    </TooltipProvider>,
  );

const chip = (name: string | RegExp) => {
  const button = screen.getByRole("button", { name });
  fireEvent.click(button);
  return button;
};

describe("SchedulePanel", () => {
  it("lists the imports the semester already has", () => {
    renderPanel();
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
    renderPanel();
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
    renderPanel();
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
    const spreadsheet = screen.getByRole("row", {
      name: /horario_oficial_exemplo\.csv/,
    });
    expect(spreadsheet.textContent).toContain("versão 3");
    // A planilha modelo não tem páginas, como o PDF.
    expect(spreadsheet.textContent).not.toContain("página");
  });

  it("shows the changes of the last version and where each conflict goes", () => {
    renderPanel({ initialTab: "versao" });
    expect(document.body.textContent).toContain("mudanças nesta versão");
    chip(/^Em conflito/);

    const row = screen.getByRole("row", { name: /912C/ });
    expect(row.textContent).toContain("Em conflito");
    expect(row.querySelector("a")?.getAttribute("href")).toBe(
      "/alocacao/encaixes",
    );
  });

  it("filters the changes by class", () => {
    renderPanel({ initialTab: "versao" });
    fireEvent.change(screen.getByLabelText("Buscar turma ou disciplina"), {
      target: { value: "sociologia" },
    });
    const codes = [...document.querySelectorAll("tbody tr")].map(
      (tr) => tr.textContent,
    );
    expect(codes.length).toBe(1);
    expect(codes[0]).toContain("Sociologia");
  });
});

// A extração usa pdfjs e Web Worker, que não existem no jsdom: mockamos o leitor e cobrimos o
// roteamento — o que a pessoa solta no drop-zone decide qual conferência abre.
const reading = vi.hoisted(() => ({ success: null as unknown }))
vi.mock("@/lib/official-schedule/reading", () => ({
  readLocalPdf: async () => reading.success,
}))

const pdfExtraction = {
  totalPages: 1,
  paginas: [{ pagina: 1, title: "QUÍMICA - 711C", blocks: [], pending: [] }],
  arquivo: { nome: "HORARIO.pdf", bytes: 10, sha256: "a".repeat(64) },
}

function dropFile(name: string, type: string) {
  const field = document.querySelector('input[type="file"]') as HTMLInputElement
  fireEvent.change(field, { target: { files: [new File(["x"], name, { type })] } })
}

describe("SchedulePanel: um drop-zone, dois caminhos", () => {
  afterEach(() => {
    cleanup()
    reading.success = null
  })

  it("solta o PDF e abre a conferência do PDF, sem falar em planilha", async () => {
    reading.success = pdfExtraction
    renderPanel()

    dropFile("HORARIO_2026.pdf", "application/pdf")

    // O fluxo é dentro da aba, não um modal por cima da tela.
    await waitFor(() => expect(screen.getByRole("button", { name: "Processar PDF" })).toBeTruthy())
    expect(screen.queryByRole("dialog")).toBeNull()
  })

  it("solta o CSV e segue pelo caminho da planilha", async () => {
    renderPanel()

    dropFile("horario.csv", "text/csv")

    await waitFor(() => expect(screen.getByText(/horario\.csv/)).toBeTruthy())
    expect(screen.queryByRole("button", { name: "Processar PDF" })).toBeNull()
  })

  it("recusa o que não é PDF nem CSV, dizendo o que aceita", async () => {
    renderPanel()

    dropFile("horario.xlsx", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")

    await waitFor(() =>
      expect(screen.getByText(/PDF do horário oficial ou um CSV/)).toBeTruthy(),
    )
  })
})
