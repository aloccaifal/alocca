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
import { importarHorarioAction, lerHorarioDoBancoAction } from "@/lib/official-schedule/actions";

const semestre = { codigo: "2026.2", inicio: "2026-08-03", fim: "2026-12-18" };
const faixa = (ordem: number, inicio: string, fim: string) => ({ id: ordem, ordem, inicio, fim });
const turnos = [
  {
    id: 1,
    nome: "Manhã",
    faixas: [faixa(1, "07:00", "07:50"), faixa(2, "07:50", "08:40"), faixa(3, "08:40", "09:30"), faixa(4, "09:50", "10:40"), faixa(5, "10:40", "11:30"), faixa(6, "11:30", "12:20")],
  },
];

afterEach(() => {
  vi.resetAllMocks();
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

  it("grava as linhas válidas no banco, pela mesma importação do PDF, e mostra a versão nova", async () => {
    vi.mocked(importarHorarioAction).mockResolvedValue({
      ok: true,
      dados: { versao: 3, inicio: "2026-04-20", mantidas: 0, encerradas: 0, novas: 3, turmas: 1, pendencias: [] },
    } as never);
    vi.mocked(lerHorarioDoBancoAction).mockResolvedValue({ ok: false, motivo: "x" });
    renderPanel({ turnos, semestre });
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
    const payload = vi.mocked(importarHorarioAction).mock.calls[0][0];
    expect(payload).toMatchObject({ formato: "planilha", escopo: "parcial", arquivo: "horario_oficial_exemplo.csv" });
    expect(payload.lessons[0]).toMatchObject({
      schoolClass: "914C",
      turno: "Manhã",
      courseAcronym: "DS",
      dia: "Segunda",
      order: 1,
      inicio: "07:00",
      fim: "07:50",
      disciplina: "Matemática",
      docente: "Helena Duarte",
      lab: null,
    });
    const spreadsheet = screen.getByRole("row", {
      name: /horario_oficial_exemplo\.csv/,
    });
    expect(spreadsheet.textContent).toContain("versão 3");
    // A planilha modelo não tem páginas, como o PDF.
    expect(spreadsheet.textContent).not.toContain("página");
  });

  it("a recusa do serviço fica na tela e não muda nada", async () => {
    vi.mocked(importarHorarioAction).mockResolvedValue({ ok: false, motivo: "A data fica depois do fim do semestre 2026.1." });
    renderPanel({ turnos, semestre });
    fireEvent.click(screen.getByRole("button", { name: "Usar planilha de exemplo" }));
    fireEvent.click(screen.getByRole("button", { name: "Importar" }));
    fireEvent.click(screen.getByRole("button", { name: /Gravar \d+ linhas válidas/ }));
    expect(await screen.findByText("A data fica depois do fim do semestre 2026.1.")).toBeTruthy();
    expect(turmasAtuais().some((t) => t.codigo === "914C")).toBe(false);
    expect(screen.getByRole("button", { name: /Gravar \d+ linhas válidas/ })).toBeTruthy();
  });

  it("sem semestre de trabalho, a planilha não grava e diz onde marcar um", () => {
    renderPanel({ turnos, semestre: null });
    fireEvent.click(screen.getByRole("button", { name: "Usar planilha de exemplo" }));
    fireEvent.click(screen.getByRole("button", { name: "Importar" }));
    expect((screen.getByRole("button", { name: /Gravar \d+ linhas válidas/ }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText(/Nenhum semestre de trabalho/)).toBeTruthy();
  });

  it("a planilha grava no semestre de trabalho do banco", async () => {
    vi.mocked(importarHorarioAction).mockResolvedValue({ ok: false, motivo: "recusada" });
    renderPanel({ turnos, semestre });
    fireEvent.click(screen.getByRole("button", { name: "Usar planilha de exemplo" }));
    fireEvent.click(screen.getByRole("button", { name: "Importar" }));
    fireEvent.click(screen.getByRole("button", { name: /Gravar \d+ linhas válidas/ }));
    await screen.findByText("recusada");
    expect(vi.mocked(importarHorarioAction).mock.calls[0][0]).toMatchObject({ semesterCode: "2026.2", semesterStart: "2026-08-03" });
  });

  it("sem as faixas de horário do banco, a planilha não grava e diz por quê", () => {
    renderPanel({ turnos: null, semestre });
    fireEvent.click(screen.getByRole("button", { name: "Usar planilha de exemplo" }));
    fireEvent.click(screen.getByRole("button", { name: "Importar" }));
    expect((screen.getByRole("button", { name: /Gravar \d+ linhas válidas/ }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText(/precisa das faixas de horário do semestre/)).toBeTruthy();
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
