import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { TooltipProvider } from "@/components/ui/tooltip";

import type { SalaDaVistoria } from "./inspection-logic";
import { InspectionPanel } from "./inspection-panel";

afterEach(cleanup);

const blocos = [
  { id: 1, sigla: "BPRI", nome: "Bloco Principal" },
  { id: 2, sigla: "BQUI", nome: "Bloco de Química" },
];

const sala = (id: number, codigo: string, extra: Partial<SalaDaVistoria> = {}): SalaDaVistoria => ({
  id,
  codigo,
  bloco: blocos.find((b) => codigo.startsWith(b.sigla))!,
  capacidade: 30,
  defeitos: [],
  ultimaVistoria: "2026-03-10",
  situacao: "concluida",
  ...extra,
});

const salas = [
  sala(1, "BPRI-1-10"),
  sala(2, "BPRI-1-11", { situacao: "rascunho" }),
  sala(3, "BPRI-1-12", { situacao: "pendente", capacidade: null, ultimaVistoria: null }),
  sala(4, "BQUI-1-01", { defeitos: ["Projetor"] }),
];

const renderPainel = () =>
  render(
    <TooltipProvider>
      <InspectionPanel salas={salas} blocos={blocos} />
    </TooltipProvider>,
  );

const chip = (nome: string | RegExp) => fireEvent.click(screen.getByRole("button", { name: nome }));

const codigosNaTabela = () =>
  [...document.querySelectorAll("tbody tr td:first-child")].map((td) => td.textContent ?? "");

describe("InspectionPanel: do banco", () => {
  it("mostra o andamento de cada bloco no semestre", () => {
    renderPainel();
    expect(screen.getByRole("button", { name: /^Bloco Principal/ }).textContent).toContain("1 de 3 salas");
    expect(screen.getByRole("button", { name: /^Bloco de Química/ }).textContent).toContain("1 de 1 salas");
  });

  it("Pendentes mostra as salas sem vistoria concluída, inclusive a em andamento", () => {
    renderPainel();
    chip(/^Pendentes/);
    expect(codigosNaTabela()).toEqual(["BPRI-1-11", "BPRI-1-12"]);
  });

  it("a sala sem cadeiras pede a vistoria", () => {
    renderPainel();
    chip(/Sem cadeiras informadas/);
    const linha = screen.getByRole("row", { name: /BPRI-1-12/ });
    expect(linha.textContent).toContain("Vistoriar");
    expect(linha.textContent).toContain("não informada");
    expect(linha.textContent).toContain("pendente");
  });

  it("a sala com rascunho oferece continuar, e a concluída, rever", () => {
    renderPainel();
    chip(/^Em andamento/);
    expect(codigosNaTabela()).toEqual(["BPRI-1-11"]);
    expect(screen.getByRole("link", { name: "Continuar" }).getAttribute("href")).toBe("/preparacao/vistoria/BPRI-1-11");
    chip(/^Todas/);
    expect(screen.getByRole("row", { name: /BPRI-1-10/ }).textContent).toContain("feita em 10/03/2026");
  });

  it("o bloco escolhido mostra as salas dele, com os defeitos", () => {
    renderPainel();
    fireEvent.click(screen.getByRole("button", { name: /^Bloco de Química/ }));
    expect(codigosNaTabela()).toEqual(["BQUI-1-01"]);
    expect(screen.getByText("Projetor")).toBeTruthy();
  });

  it("acha a sala pelo código", () => {
    renderPainel();
    fireEvent.change(screen.getByLabelText("Buscar sala pelo código"), { target: { value: "1-12" } });
    expect(codigosNaTabela()).toEqual(["BPRI-1-12"]);
  });
});
