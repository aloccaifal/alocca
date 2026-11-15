import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { TooltipProvider } from "@/components/ui/tooltip";

import { UsersPanel } from "./users-panel";
import {
  criarPapel,
  definirPermissao,
  permissoesAtuais,
  papeisAtuais,
  resetarUsuarios,
  salvarPapeis,
  usuariosAtuais,
} from "./user-store";

beforeEach(() => {
  resetarUsuarios();
});

/* Radix Select: pointer capture e scrollIntoView não existem no jsdom. */
beforeAll(() => {
  HTMLElement.prototype.hasPointerCapture = vi.fn(() => false);
  HTMLElement.prototype.releasePointerCapture = vi.fn();
  HTMLElement.prototype.scrollIntoView = vi.fn();
});

function painel(aba?: string) {
  return render(
    <TooltipProvider>
      <UsersPanel abaInicial={aba} />
    </TooltipProvider>,
  );
}

const linha = (texto: string) =>
  screen.getAllByRole("row").find((r) => r.textContent?.includes(texto))!;

/** Radix Select: abre o gatilho e escolhe a opção pelo rótulo. */
function escolher(gatilho: string, opcao: string) {
  fireEvent.click(screen.getByRole("combobox", { name: gatilho }));
  fireEvent.click(screen.getByRole("option", { name: opcao }));
}

const aviso = () => document.querySelector("[role=status]")?.textContent ?? "";

describe("a lista de usuários", () => {
  it("mostra cada conta com login, ramal, papéis e situação", () => {
    painel();
    const paulo = linha("Paulo Henrique Lima");
    expect(paulo.textContent).toContain("paulo.lima");
    expect(paulo.textContent).toContain("2130");
    expect(paulo.textContent).toContain("alocação");
    expect(paulo.textContent).toContain("Administrador");
    expect(paulo.textContent).toContain("Ativo");
    expect(linha("Rogério Alves").textContent).toContain("Inativo");
  });

  it("mostra as iniciais da conta no círculo, primeira e última palavra", () => {
    painel();
    expect(linha("Paulo Henrique Lima").textContent).toContain("PL");
    expect(linha("Marina Costa").textContent).toContain("MC");
  });

  it("troca os papéis de uma conta e avisa que gravou", () => {
    painel();
    fireEvent.click(within(linha("Marina Costa")).getByRole("button", { name: "Editar papéis" }));
    const caixa = screen.getByRole("dialog", { name: "Papéis de Marina Costa" });
    fireEvent.click(within(caixa).getByRole("checkbox", { name: /mapeamento/ }));
    fireEvent.click(within(caixa).getByRole("button", { name: "Salvar" }));

    expect(
      usuariosAtuais().find((u) => u.login === "marina.costa")?.papeis,
    ).toEqual(["alocação", "mapeamento"]);
    expect(aviso()).toContain("Papéis de Marina Costa salvos");
  });

  it("não deixa conta sem papel e diz por quê", () => {
    painel();
    fireEvent.click(within(linha("Marina Costa")).getByRole("button", { name: "Editar papéis" }));
    const caixa = screen.getByRole("dialog", { name: "Papéis de Marina Costa" });
    fireEvent.click(within(caixa).getByRole("checkbox", { name: /^alocação/ }));
    fireEvent.click(within(caixa).getByRole("button", { name: "Salvar" }));

    expect(screen.getByText("Marque ao menos um papel.")).toBeTruthy();
    expect(
      usuariosAtuais().find((u) => u.login === "marina.costa")?.papeis,
    ).toEqual(["alocação"]);
  });

  it("desativa a conta quando o usuário ativo é desmarcado", () => {
    painel();
    fireEvent.click(within(linha("Marina Costa")).getByRole("button", { name: "Editar papéis" }));
    const caixa = screen.getByRole("dialog", { name: "Papéis de Marina Costa" });
    fireEvent.click(within(caixa).getByRole("checkbox", { name: "Usuário ativo" }));
    fireEvent.click(within(caixa).getByRole("button", { name: "Salvar" }));

    expect(usuariosAtuais().find((u) => u.login === "marina.costa")?.ativo).toBe(false);
  });

  it("cadastra conta nova e recusa login que já existe", () => {
    painel();
    fireEvent.click(screen.getByRole("button", { name: "Novo usuário" }));
    const caixa = screen.getByRole("dialog", { name: "Novo usuário" });
    fireEvent.change(within(caixa).getByLabelText("Nome"), {
      target: { value: "Ana Ribeiro" },
    });
    fireEvent.change(within(caixa).getByLabelText("Usuário"), {
      target: { value: "paulo.lima" },
    });
    fireEvent.click(within(caixa).getByRole("checkbox", { name: /alocação/ }));
    fireEvent.click(within(caixa).getByRole("button", { name: "Cadastrar usuário" }));

    expect(screen.getByText("Já existe o usuário paulo.lima.")).toBeTruthy();
    expect(usuariosAtuais().some((u) => u.login === "ana.ribeiro")).toBe(false);
  });

  it("não cadastra sem marcar papel", () => {
    painel();
    fireEvent.click(screen.getByRole("button", { name: "Novo usuário" }));
    const caixa = screen.getByRole("dialog", { name: "Novo usuário" });
    fireEvent.change(within(caixa).getByLabelText("Nome"), {
      target: { value: "Ana Ribeiro" },
    });
    fireEvent.change(within(caixa).getByLabelText("Usuário"), {
      target: { value: "ana.ribeiro" },
    });
    fireEvent.click(within(caixa).getByRole("button", { name: "Cadastrar usuário" }));

    expect(screen.getByText("Marque ao menos um papel.")).toBeTruthy();
  });
});

describe("a matriz de permissões", () => {
  it("muda o que o papel pode fazer na área", () => {
    painel("papeis");
    escolher("alocação, Vistoria", "Consultar e alterar");
    expect(permissoesAtuais()["Vistoria"]["alocação"]).toBe("CA");
    expect(aviso()).toContain("alocação em Vistoria");
  });

  it("tira o acesso quando escolhe sem acesso", () => {
    painel("papeis");
    escolher("alocação, Alocação", "Sem acesso");
    expect(permissoesAtuais()["Alocação"]["alocação"]).toBe("");
  });

  it("mantém fixa a Administração do papel Administrador", () => {
    painel("papeis");
    expect(screen.getAllByText("fixo, para ninguém perder o acesso").length).toBe(1);
    expect(
      screen.queryByRole("combobox", { name: "Administrador, Administração" }),
    ).toBeNull();
    expect(permissoesAtuais()["Administração"].Administrador).toBe("CA");
  });

  it("conta quantos usuários têm cada papel no cabeçalho", () => {
    painel("papeis");
    expect(linha("Área").textContent).toContain("2 usuários");
    expect(linha("Área").textContent).toContain("3 usuários");
  });

  it("lista os papéis com descrição e quem os tem", () => {
    painel("papeis");
    const alocacao = linha("Aloca turmas");
    expect(alocacao.textContent).toContain("Paulo, Marina");
  });

  it("não exclui papel que ainda tem usuário, e diz o que fazer", () => {
    painel("papeis");
    fireEvent.click(within(linha("Mantém cadastros de salas")).getByRole("button", { name: "Excluir" }));
    const caixa = screen.getByRole("dialog", { name: "Excluir o papel mapeamento?" });
    expect(caixa.textContent).toContain("Tire o papel desses usuários antes de excluir");
    fireEvent.click(within(caixa).getByRole("button", { name: "Voltar" }));
    expect(papeisAtuais().some((p) => p.nome === "mapeamento")).toBe(true);
  });

  it("cria papel a partir de só consulta e depois o exclui", () => {
    painel("papeis");
    fireEvent.click(screen.getByRole("button", { name: "Novo papel" }));
    const caixa = screen.getByRole("dialog", { name: "Novo papel" });
    fireEvent.change(within(caixa).getByLabelText("Nome do papel"), {
      target: { value: "consulta" },
    });
    fireEvent.change(within(caixa).getByLabelText(/^Descrição/), {
      target: { value: "Enxerga o mapa, não muda nada." },
    });
    fireEvent.click(within(caixa).getByRole("button", { name: "Criar papel" }));

    expect(papeisAtuais().map((p) => p.nome)).toContain("consulta");
    expect(permissoesAtuais()["Cadastros"].consulta).toBe("C");
    expect(permissoesAtuais()["Administração"].consulta).toBe("");

    fireEvent.click(within(linha("Enxerga o mapa")).getByRole("button", { name: "Excluir" }));
    const confirmacao = screen.getByRole("dialog", { name: "Excluir o papel consulta?" });
    fireEvent.click(within(confirmacao).getByRole("button", { name: "Excluir papel" }));
    expect(papeisAtuais().map((p) => p.nome)).not.toContain("consulta");
    expect(permissoesAtuais()["Cadastros"].consulta).toBeUndefined();
  });

  it("recusa papel com nome repetido", () => {
    painel("papeis");
    fireEvent.click(screen.getByRole("button", { name: "Novo papel" }));
    const caixa = screen.getByRole("dialog", { name: "Novo papel" });
    fireEvent.change(within(caixa).getByLabelText("Nome do papel"), {
      target: { value: "Mapeamento" },
    });
    fireEvent.click(within(caixa).getByRole("button", { name: "Criar papel" }));
    expect(screen.getByText(/Já existe um papel com o nome/)).toBeTruthy();
  });

  it("mostra a matriz só para consulta para quem vê Administração mas não altera", () => {
    criarPapel({ nome: "consulta", descricao: "Enxerga, não muda.", base: "nada" });
    definirPermissao("Administração", "consulta", "C");
    salvarPapeis("paulo.lima", ["consulta"], true);
    painel("papeis");

    expect(
      screen.getByText(
        "Só quem tem permissão de alterar a Administração muda papéis e permissões.",
      ),
    ).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Novo papel" })).toBeNull();
    expect(screen.queryByRole("combobox", { name: "mapeamento, Vistoria" })).toBeNull();
    expect(screen.getAllByText("Consultar").length).toBeGreaterThan(0);
  });

  it("fecha a tela para quem não tem nenhum acesso a administração", () => {
    salvarPapeis("paulo.lima", ["mapeamento"], true);
    painel();

    expect(
      screen.getByRole("heading", { name: "Sem acesso a esta tela", level: 1 }),
    ).toBeTruthy();
    expect(
      screen.getByText("Seu papel (mapeamento) não tem acesso a administração."),
    ).toBeTruthy();
    expect(screen.getByText("Ir para o início")).toBeTruthy();
    expect(screen.queryByRole("tab", { name: "Usuários" })).toBeNull();
  });
});
