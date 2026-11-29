import type { cadastros, vistoria } from "@aloca/contracts";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const push = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, replace: vi.fn(), prefetch: vi.fn(), back: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/preparacao/vistoria/BPRI-1-11",
}));

import { TooltipProvider } from "@/components/ui/tooltip";

import { RoomInspection } from "./inspection-form";

afterEach(() => {
  cleanup();
  push.mockClear();
});

const sala: cadastros.SalaDaLista = {
  id: 11,
  codigo: "BPRI-1-11",
  bloco: { id: 1, sigla: "BPRI", nome: "Bloco Principal" },
  andar: 1,
  tipo: "convencional",
  nomeNoHorario: null,
  situacao: "ativa",
  indisponibilidade: null,
  capacidade: 30,
  defeitos: [],
  ultimaVistoria: "2026-03-10",
};

const itens: vistoria.ItemDoCatalogo[] = [
  { id: 5, nome: "Projetor", noFormulario: true, ordem: 1 },
  { id: 6, nome: "Quadro", noFormulario: true, ordem: 2 },
];

const vistoriaSalva = (extra: Partial<vistoria.Vistoria> = {}): vistoria.Vistoria => ({
  id: 9,
  salaId: 11,
  codigoDaSala: "BPRI-1-11",
  semestre: { id: 2, codigo: "2026.2" },
  situacao: "rascunho",
  data: null,
  cadeirasPresentes: 28,
  cadeirasComProblema: 1,
  cadeirasNaoVerificadas: 0,
  cadeirasEmCondicoes: 27,
  observacoes: "duas sem encosto",
  concluidaEm: null,
  itens: [{ itemVistoriaId: 5, item: "Projetor", totalPresente: 1, comProblema: 1, naoVerificados: 0, emCondicoes: 0, problema: "lâmpada fraca" }],
  ...extra,
});

const ok = <T,>(dados: T) => ({ ok: true as const, dados });

function desenhar(formulario: Partial<vistoria.FormularioDaVistoria> = {}, somenteLeitura = false) {
  const acoes = {
    salvar: vi.fn<(contagem: unknown) => Promise<unknown>>(async () => ok(vistoriaSalva())),
    concluir: vi.fn(async () => ok({ vistoria: vistoriaSalva({ situacao: "concluida" }), capacidadeAntes: 30, capacidadeDepois: 29 })),
    descartar: vi.fn(async () => ok(undefined)),
  };
  render(
    <TooltipProvider>
      <RoomInspection sala={sala} semestre="2026.2" formulario={{ vistoria: null, capacidadeAtual: 30, itens, ...formulario }} acoes={acoes as never} somenteLeitura={somenteLeitura} />
    </TooltipProvider>,
  );
  return acoes;
}

const preencher = (rotulo: string, valor: string) => fireEvent.change(screen.getByLabelText(rotulo), { target: { value: valor } });

describe("RoomInspection: do banco", () => {
  it("quem só consulta vê a contagem sem poder mudar nem gravar", () => {
    desenhar({}, true);
    expect(screen.getByText("Só consulta.")).toBeTruthy();
    expect((screen.getByLabelText("Total presente") as HTMLInputElement).matches(":disabled")).toBe(true);
    expect(screen.queryByRole("button", { name: "Salvar rascunho" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Concluir vistoria" })).toBeNull();
    expect(screen.queryByRole("link", { name: "Cancelar" })).toBeNull();
  });

  it("abre com a sala, o semestre e os itens do catálogo, com a capacidade de hoje", () => {
    desenhar();
    expect(screen.getByRole("heading", { name: "Vistoria da BPRI-1-11 · 2026.2" })).toBeTruthy();
    expect((screen.getByLabelText("Total presente") as HTMLInputElement).value).toBe("30");
    expect(screen.getByText("Projetor")).toBeTruthy();
    expect(screen.getByText("Quadro")).toBeTruthy();
  });

  it("concluir manda as cadeiras e cada item pelo id, e volta à lista", async () => {
    const acoes = desenhar();
    preencher("Total presente", "32");
    preencher("Com problema", "2");
    preencher("Total presente de Projetor", "1");
    preencher("Total presente de Quadro", "1");
    fireEvent.click(screen.getByRole("button", { name: "Concluir vistoria" }));
    await waitFor(() => expect(push).toHaveBeenCalledWith("/preparacao/vistoria"));
    expect(acoes.concluir).toHaveBeenCalledWith({
      salaId: 11,
      cadeirasPresentes: 32,
      cadeirasComProblema: 2,
      cadeirasNaoVerificadas: 0,
      observacoes: "",
      itens: [
        { itemVistoriaId: 5, totalPresente: 1, comProblema: 0, naoVerificados: 0, problema: null },
        { itemVistoriaId: 6, totalPresente: 1, comProblema: 0, naoVerificados: 0, problema: null },
      ],
    });
  });

  it("o rascunho do semestre reabre com o que foi contado, e pode ser descartado", async () => {
    const acoes = desenhar({ vistoria: vistoriaSalva() });
    expect((screen.getByLabelText("Total presente") as HTMLInputElement).value).toBe("28");
    expect((screen.getByLabelText("Problema observado em projetor") as HTMLInputElement).value).toBe("lâmpada fraca");
    expect(screen.getByText("Rascunho salvo.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Descartar rascunho" }));
    await waitFor(() => expect(acoes.descartar).toHaveBeenCalledWith(11));
  });

  it("salvar rascunho guarda o que foi contado, até com unidade não verificada", async () => {
    const acoes = desenhar();
    preencher("Total presente de Projetor", "2");
    preencher("Projetor não verificados", "1");
    expect((screen.getByRole("button", { name: "Concluir vistoria" }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Salvar rascunho" }));
    await waitFor(() => expect(acoes.salvar).toHaveBeenCalled());
    expect(acoes.salvar.mock.calls[0][0]).toMatchObject({ itens: [{ itemVistoriaId: 5, totalPresente: 2, naoVerificados: 1 }, { itemVistoriaId: 6, totalPresente: 0 }] });
  });

  it("a recusa do serviço aparece e a tela fica", async () => {
    const acoes = desenhar();
    acoes.concluir.mockResolvedValueOnce({ ok: false, motivo: "O semestre 2026.1 já foi encerrado." } as never);
    fireEvent.click(screen.getByRole("button", { name: "Concluir vistoria" }));
    expect(await screen.findByText("O semestre 2026.1 já foi encerrado.")).toBeTruthy();
    expect(push).not.toHaveBeenCalled();
  });

  it("a vistoria já concluída no semestre diz quando, e pode ser refeita", () => {
    desenhar({ vistoria: vistoriaSalva({ situacao: "concluida", data: "2026-09-01" }) });
    expect(screen.getByText("Vistoria concluída em 01/09/2026.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Descartar rascunho" })).toBeNull();
  });
});
