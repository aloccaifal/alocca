import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { TooltipProvider } from "@/components/ui/tooltip";

import { salas, blocos as blocosCadastro } from "../allocation/rooms-data";
import {
  resetarCadastro,
  salvarRascunhoVistoria,
} from "../registry/registry-store";

import { InspectionPanel } from "./inspection-panel";

afterEach(() => {
  cleanup();
  resetarCadastro();
});

const renderPainel = () =>
  render(
    <TooltipProvider>
      <InspectionPanel />
    </TooltipProvider>,
  );

const chip = (nome: string | RegExp) => {
  const botao = screen.getByRole("button", { name: nome });
  fireEvent.mouseDown(botao, { button: 0 });
  fireEvent.click(botao);
  return botao;
};

const codigosNaTabela = () =>
  [...document.querySelectorAll("tbody tr td:first-child")].map(
    (td) => td.textContent ?? "",
  );

/*
 * A lista embaixo mostra um bloco por vez; o card do bloco é o que escolhe qual.
 */
const bloco = (sigla: string) => {
  const cartao = screen.getByRole("button", {
    name: new RegExp(`^${blocosCadastro[sigla]}`),
  });
  fireEvent.click(cartao);
  return cartao;
};

describe("InspectionPanel", () => {
  it("shows how far each block got", () => {
    renderPainel();
    expect(document.body.textContent).toContain("de");
    expect(document.body.textContent).toContain("Bloco Principal");
  });

  it("lists only the rooms that were never measured under Pendentes", () => {
    renderPainel();
    chip(/^Pendentes/);
    const codigos = codigosNaTabela();
    expect(codigos.length).toBeGreaterThan(0);
    expect(
      codigos.every((c) => !salas.find((s) => s.codigo === c)?.vistoria),
    ).toBe(true);
  });

  it("asks for the inspection of a room that has no capacity yet", () => {
    renderPainel();
    const pendente = salas.find(
      (s) => s.cadeiras == null && s.situacao === "Ativa",
    )!;
    bloco(pendente.bloco);
    chip(/Sem cadeiras informadas/);
    const linha = screen.getByRole("row", {
      name: new RegExp(pendente.codigo),
    });
    expect(linha.textContent).toContain("Vistoriar");
    expect(linha.textContent).toContain("não informada");
  });

  it("offers to continue a room whose draft was saved", () => {
    salvarRascunhoVistoria("BPRI-1-11", {
      cadeirasTotal: 40,
      cadeirasProblema: 0,
      observacoes: "",
      itens: {},
    });
    renderPainel();
    chip(/^Em andamento/);
    expect(codigosNaTabela()).toEqual(["BPRI-1-11"]);
    expect(document.body.textContent).toContain("Continuar");
    expect(document.body.textContent).toContain("rascunho de");
  });

  it("finds a room by its code", () => {
    renderPainel();
    fireEvent.change(screen.getByLabelText("Buscar sala pelo código"), {
      target: { value: "bqui" },
    });
    expect(codigosNaTabela().every((c) => c.startsWith("BQUI"))).toBe(true);
  });
});
