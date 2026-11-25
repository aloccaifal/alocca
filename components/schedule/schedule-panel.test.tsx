import type { horario } from "@aloca/contracts";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { TooltipProvider } from "@/components/ui/tooltip";
import type { ConversionContext } from "@/lib/official-schedule/converter";

import { SchedulePanel } from "./schedule-panel";

vi.mock("@/lib/official-schedule/reading", () => ({ readLocalPdf: vi.fn() }));

beforeAll(() => {
  HTMLElement.prototype.hasPointerCapture = vi.fn(() => false);
  HTMLElement.prototype.releasePointerCapture = vi.fn();
  HTMLElement.prototype.scrollIntoView = vi.fn();
});
afterEach(cleanup);

const semestre = { codigo: "2026.2", inicio: "2026-08-03", fim: "2026-12-18" };
const contexto: ConversionContext = { courses: [], classes: [], timeSlots: { Manhã: [], Tarde: [], Noite: [] }, subjectsOutside: [] };

const aula: horario.AulaImportada = {
  schoolClass: "914C",
  turno: "Manhã",
  courseAcronym: "DS",
  courseName: "Desenvolvimento de Sistemas",
  nivel: "Técnico integrado",
  dia: "Segunda",
  order: 1,
  inicio: "07:00",
  fim: "07:50",
  disciplina: "Matemática",
  docente: null,
  lab: null,
};

const resultado: horario.ResultadoDaImportacao = {
  versao: 3,
  turmas: 1,
  mantidas: 10,
  encerradas: 0,
  novas: 1,
  inicio: "2026-08-10",
  pendencias: [],
  mudancas: [{ tipo: "incluida", turma: { id: 1, nome: "914C Manhã" }, disciplina: "Matemática", antes: null, depois: "Segunda, 1ª aula", aulaId: 4 }],
  eventualidadesSemOcorrencia: [],
};

const acoesFalsas = () => ({
  lerPlanilha: vi.fn<(dados: FormData) => Promise<unknown>>(async () => ({
    ok: true as const,
    dados: { lessons: [aula], problemas: [{ linha: 4, valores: { turma: "999X", disciplina: "Artes" }, problema: "Turma sem curso cadastrado." }], linhas: 2 },
  })),
  previa: vi.fn<(payload: unknown) => Promise<unknown>>(async () => ({ ok: true as const, dados: resultado })),
  importar: vi.fn<(payload: unknown) => Promise<unknown>>(async () => ({ ok: true as const, dados: resultado })),
});

const versoes: horario.VersaoDoHorario[] = [
  { versionNumber: 2, arquivo: "horario_v2.pdf", formato: "pdf", em: "2026-08-05T13:00:00.000Z", por: "Marina Costa" },
  { versionNumber: 1, arquivo: "horario.xlsx", formato: "planilha", em: "2026-08-01T13:00:00.000Z", por: "Marina Costa" },
];

function desenhar(props: Partial<React.ComponentProps<typeof SchedulePanel>> = {}) {
  const acoes = acoesFalsas();
  render(
    <TooltipProvider>
      <SchedulePanel semestre={semestre} contexto={contexto} versoes={versoes} acoes={acoes as never} {...props} />
    </TooltipProvider>,
  );
  return acoes;
}

function soltar(nome: string) {
  const campo = document.querySelector('input[type="file"]') as HTMLInputElement;
  fireEvent.change(campo, { target: { files: [new File(["x"], nome)] } });
}

const aba = (nome: string) => {
  const gatilho = screen.getByRole("tab", { name: nome });
  fireEvent.mouseDown(gatilho, { button: 0 });
  fireEvent.click(gatilho);
};

describe("SchedulePanel: versões do banco", () => {
  it("lista as versões do semestre com o arquivo, o formato, quando e quem", () => {
    desenhar();
    const v2 = screen.getByRole("row", { name: /horario_v2\.pdf/ });
    expect(within(v2).getByText("PDF")).toBeTruthy();
    expect(within(v2).getByText("versão 2")).toBeTruthy();
    expect(v2.textContent).toContain("05/08/2026");
    expect(v2.textContent).toContain("por Marina Costa");
    expect(within(screen.getByRole("row", { name: /horario\.xlsx/ })).getByText("Planilha")).toBeTruthy();
  });

  it("sem versão, diz isso; com a leitura recusada, mostra o motivo", () => {
    desenhar({ versoes: [] });
    expect(screen.getByText("Nenhuma versão importada neste semestre.")).toBeTruthy();
    cleanup();
    desenhar({ versoes: null, erro: "Sem permissão para consultar o horário oficial." });
    expect(screen.getByText("Sem permissão para consultar o horário oficial.")).toBeTruthy();
  });

  it("a aba das mudanças diz que elas aparecem logo depois de importar", () => {
    desenhar();
    aba("Nova versão do horário");
    expect(screen.getByText("Nenhuma importação nesta visita")).toBeTruthy();
  });
});

describe("SchedulePanel: arquivo", () => {
  it("oferece a planilha modelo do horário pelo serviço", () => {
    desenhar();
    expect(screen.getByRole("link", { name: "Baixar planilha modelo" }).getAttribute("href")).toBe("/api/planilhas-modelo/horario-oficial");
  });

  it("o PDF abre a conferência do PDF", () => {
    desenhar();
    soltar("HORARIO.pdf");
    expect(screen.getByRole("button", { name: "Processar PDF" })).toBeTruthy();
  });

  it("recusa o que não é PDF nem planilha, dizendo o que aceita", () => {
    desenhar();
    soltar("horario.docx");
    expect(screen.getByText(/Envie o PDF do horário oficial ou a planilha modelo/)).toBeTruthy();
  });

  it("sem semestre, avisa que a importação não tem onde gravar", () => {
    desenhar({ semestre: null });
    expect(screen.getByText(/Nenhum semestre de trabalho/)).toBeTruthy();
  });
});

describe("SchedulePanel: planilha lida no servidor", () => {
  it("lê no servidor, mostra o que entra e o que não entra, a prévia, e grava ao confirmar", async () => {
    const acoes = desenhar();
    soltar("horario.xlsx");
    fireEvent.click(screen.getByRole("button", { name: "Ler planilha" }));
    expect(await screen.findByText("Turma sem curso cadastrado.")).toBeTruthy();
    expect((acoes.lerPlanilha.mock.calls[0][0].get("arquivo") as File).name).toBe("horario.xlsx");
    expect(screen.getByText("1 linha não pode entrar.")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Ver prévia" }));
    expect(await screen.findByText("Prévia da versão 3: nada foi gravado ainda.")).toBeTruthy();
    expect(acoes.previa.mock.calls[0][0]).toMatchObject({ formato: "planilha", escopo: "parcial", arquivo: "horario.xlsx", semesterCode: "2026.2", lessons: [aula] });
    expect(acoes.importar).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Confirmar e gravar" }));
    expect(await screen.findByText("Versão 3 registrada.")).toBeTruthy();
    expect(acoes.importar.mock.calls[0][0]).toEqual(acoes.previa.mock.calls[0][0]);

    aba("Nova versão do horário");
    expect(screen.getByRole("row", { name: /Matemática/ }).textContent).toContain("Segunda, 1ª aula");
  });

  it("a recusa da leitura aparece e a planilha não segue", async () => {
    const acoes = desenhar();
    acoes.lerPlanilha.mockResolvedValueOnce({ ok: false, motivo: "A planilha não tem a coluna Turma." } as never);
    soltar("horario.csv");
    fireEvent.click(screen.getByRole("button", { name: "Ler planilha" }));
    expect(await screen.findByText("A planilha não tem a coluna Turma.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Ver prévia" })).toBeNull();
  });

  it("a recusa da gravação fica na prévia", async () => {
    const acoes = desenhar();
    acoes.importar.mockResolvedValueOnce({ ok: false, motivo: "O semestre 2026.2 já foi encerrado." } as never);
    soltar("horario.xlsx");
    fireEvent.click(screen.getByRole("button", { name: "Ler planilha" }));
    fireEvent.click(await screen.findByRole("button", { name: "Ver prévia" }));
    fireEvent.click(await screen.findByRole("button", { name: "Confirmar e gravar" }));
    expect(await screen.findByText("O semestre 2026.2 já foi encerrado.")).toBeTruthy();
    await waitFor(() => expect(screen.queryByText(/registrada/)).toBeNull());
  });
});
