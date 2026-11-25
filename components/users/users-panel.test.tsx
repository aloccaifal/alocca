import type { administracao } from "@aloca/contracts";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { TooltipProvider } from "@/components/ui/tooltip";

import { UsersPanel } from "./users-panel";

beforeAll(() => {
  HTMLElement.prototype.hasPointerCapture = vi.fn(() => false);
  HTMLElement.prototype.releasePointerCapture = vi.fn();
  HTMLElement.prototype.scrollIntoView = vi.fn();
});
afterEach(cleanup);

const consulta = Object.fromEntries(
  ["semestres", "cadastros", "vistoria", "horario_oficial", "alocacao", "disponibilidade_e_reservas", "mapa_de_salas", "administracao"].map((a) => [a, "consultar"]),
) as administracao.PapelDaLista["permissoes"];

const papeis: administracao.PapelDaLista[] = [
  { id: 1, nome: "Administrador", descricao: "Tudo", permissoes: { ...consulta, administracao: "consultar_e_alterar" }, usuarios: [{ id: 4, nome: "Bia Souza", ativo: true }], fixo: true },
  { id: 2, nome: "Reservas", descricao: "Faz reservas", permissoes: { ...consulta, administracao: "sem_acesso" }, usuarios: [], fixo: false },
];

const usuarios: administracao.UsuarioDaLista[] = [
  { id: 4, nome: "Bia Souza", login: "bia.souza", email: "bia@ifal.edu.br", ramal: "2130", ativo: true, papeis: [{ id: 1, nome: "Administrador" }] },
  { id: 5, nome: "Caio Lima", login: "caio.lima", email: "caio@ifal.edu.br", ramal: null, ativo: false, papeis: [{ id: 2, nome: "Reservas" }] },
];

const ok = <T,>(dados: T) => ({ ok: true as const, dados });

const acoesFalsas = () => ({
  incluirUsuario: vi.fn(async () => ok({ usuario: usuarios[0], senha: "Senha-123" })),
  alterarUsuario: vi.fn(async () => ok(usuarios[0])),
  desativarUsuario: vi.fn(async () => ok(usuarios[0])),
  reativarUsuario: vi.fn(async () => ok(usuarios[1])),
  redefinirSenha: vi.fn(async () => ok({ usuario: usuarios[1], senha: "Nova-456" })),
  incluirPapel: vi.fn(async () => ok(papeis[1])),
  alterarPapel: vi.fn(async () => ok(papeis[1])),
  excluirPapel: vi.fn(async () => ok(undefined)),
  definirPermissao: vi.fn(async () => ok(papeis[1])),
  importacao: { previa: vi.fn(), importar: vi.fn() },
});

function painel(props: Partial<React.ComponentProps<typeof UsersPanel>> = {}) {
  const acoes = acoesFalsas();
  render(
    <TooltipProvider>
      <UsersPanel dados={{ usuarios, papeis, podeEditar: true }} acoes={acoes} {...props} />
    </TooltipProvider>,
  );
  return acoes;
}

const linha = (texto: string) => screen.getAllByRole("row").find((r) => r.textContent?.includes(texto)) as HTMLElement;

describe("UsersPanel: histórico de alterações", () => {
  it("a aba do histórico abre pela URL e mostra o que a página leu do banco", () => {
    painel({ abaInicial: "historico", historico: <p>tabela do histórico</p> });
    expect(screen.getByRole("tab", { name: "Histórico de alterações" }).getAttribute("aria-selected")).toBe("true");
    expect(screen.getByText("tabela do histórico")).toBeTruthy();
  });

  it("na aba do histórico não há botão de incluir", () => {
    painel({ abaInicial: "historico", historico: <p>tabela do histórico</p> });
    expect(screen.queryByRole("button", { name: /Novo usuário|Novo papel/ })).toBeNull();
  });
});

describe("UsersPanel: usuários do banco", () => {
  it("mostra cada conta com login, ramal, papéis e situação", () => {
    painel();
    const bia = linha("Bia Souza");
    expect(within(bia).getByText("bia.souza")).toBeTruthy();
    expect(within(bia).getByText("2130")).toBeTruthy();
    expect(within(bia).getByText("Administrador")).toBeTruthy();
    expect(within(bia).getByText("Ativo")).toBeTruthy();
    expect(within(linha("Caio Lima")).getByText("Inativo")).toBeTruthy();
  });

  it("novo usuário manda os dados e os papéis pelo id, e mostra a senha gerada uma vez", async () => {
    const acoes = painel();
    fireEvent.click(screen.getByRole("button", { name: "Novo usuário" }));
    fireEvent.change(screen.getByLabelText("Nome"), { target: { value: "Dani Melo" } });
    fireEvent.change(screen.getByLabelText("Usuário"), { target: { value: "dani.melo" } });
    fireEvent.change(screen.getByLabelText("E-mail"), { target: { value: "dani@ifal.edu.br" } });
    fireEvent.click(screen.getByRole("checkbox", { name: /Reservas/ }));
    fireEvent.click(screen.getByRole("button", { name: "Cadastrar usuário" }));
    await waitFor(() =>
      expect(acoes.incluirUsuario).toHaveBeenCalledWith({ nome: "Dani Melo", login: "dani.melo", email: "dani@ifal.edu.br", ramal: null, papelIds: [2] }),
    );
    expect(await screen.findByText("Senha-123")).toBeTruthy();
  });

  it("editar troca os papéis e os dados, e desativa quando desmarca ativo", async () => {
    const acoes = painel();
    fireEvent.click(within(linha("Bia Souza")).getByRole("button", { name: "Editar" }));
    fireEvent.click(screen.getByRole("checkbox", { name: /Reservas/ }));
    fireEvent.click(screen.getByRole("checkbox", { name: "Usuário ativo" }));
    fireEvent.click(screen.getByRole("button", { name: "Salvar" }));
    await waitFor(() => expect(acoes.desativarUsuario).toHaveBeenCalledWith(4));
    expect(acoes.alterarUsuario).toHaveBeenCalledWith({ id: 4, nome: "Bia Souza", email: "bia@ifal.edu.br", ramal: "2130", papelIds: [1, 2] });
  });

  it("a recusa do serviço fica no diálogo", async () => {
    const acoes = painel();
    acoes.alterarUsuario.mockResolvedValueOnce({ ok: false, motivo: "Pelo menos uma conta ativa precisa poder alterar a Administração." } as never);
    fireEvent.click(within(linha("Bia Souza")).getByRole("button", { name: "Editar" }));
    fireEvent.click(screen.getByRole("checkbox", { name: /Administrador/ }));
    fireEvent.click(screen.getByRole("checkbox", { name: /Reservas/ }));
    fireEvent.click(screen.getByRole("button", { name: "Salvar" }));
    expect(await screen.findByText("Pelo menos uma conta ativa precisa poder alterar a Administração.")).toBeTruthy();
  });

  it("redefinir senha mostra a senha nova", async () => {
    const acoes = painel();
    fireEvent.click(within(linha("Caio Lima")).getByRole("button", { name: "Editar" }));
    fireEvent.click(screen.getByRole("button", { name: "Redefinir senha" }));
    expect(await screen.findByText("Nova-456")).toBeTruthy();
    expect(acoes.redefinirSenha).toHaveBeenCalledWith(5);
  });

  it("Importar planilha abre a importação de usuários do serviço", () => {
    painel();
    fireEvent.click(screen.getByRole("button", { name: "Importar planilha" }));
    expect(screen.getByRole("link", { name: "Baixar planilha modelo" }).getAttribute("href")).toBe("/api/planilhas-modelo/usuarios");
  });
});

describe("UsersPanel: papéis e permissões do banco", () => {
  it("a matriz mostra o nível de cada papel em cada área, e a célula fixa", () => {
    painel({ abaInicial: "papeis" });
    expect(screen.getByRole("combobox", { name: "Reservas, Cadastros" }).textContent).toContain("Consultar");
    expect(screen.queryByRole("combobox", { name: "Administrador, Administração" })).toBeNull();
    expect(screen.getByText("fixo, para ninguém perder o acesso")).toBeTruthy();
  });

  it("mudar uma célula grava a permissão pelo serviço", async () => {
    const acoes = painel({ abaInicial: "papeis" });
    fireEvent.click(screen.getByRole("combobox", { name: "Reservas, Cadastros" }));
    fireEvent.click(screen.getByRole("option", { name: "Consultar e alterar" }));
    await waitFor(() => expect(acoes.definirPermissao).toHaveBeenCalledWith({ papelId: 2, area: "cadastros", nivel: "consultar_e_alterar" }));
  });

  it("novo papel copia as permissões de outro, se escolhido", async () => {
    const acoes = painel({ abaInicial: "papeis" });
    fireEvent.click(screen.getByRole("button", { name: "Novo papel" }));
    fireEvent.change(screen.getByLabelText("Nome do papel"), { target: { value: "Vistoria" } });
    fireEvent.click(screen.getByRole("button", { name: "Criar papel" }));
    await waitFor(() => expect(acoes.incluirPapel).toHaveBeenCalledWith({ nome: "Vistoria", descricao: null, base: { tipo: "consultar" } }));
  });

  it("excluir papel pede confirmação e mostra a recusa do serviço", async () => {
    const acoes = painel({ abaInicial: "papeis" });
    acoes.excluirPapel.mockResolvedValueOnce({ ok: false, motivo: "O papel ainda tem usuários." } as never);
    fireEvent.click(within(linha("Faz reservas")).getByRole("button", { name: "Excluir" }));
    fireEvent.click(screen.getByRole("button", { name: "Excluir papel" }));
    expect(await screen.findByText("O papel ainda tem usuários.")).toBeTruthy();
    expect(acoes.excluirPapel).toHaveBeenCalledWith(2);
  });

  it("quem só consulta vê a matriz sem editar e sem botões de incluir", () => {
    painel({ abaInicial: "papeis", dados: { usuarios, papeis, podeEditar: false } });
    expect(screen.queryByRole("combobox", { name: "Reservas, Cadastros" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Novo papel" })).toBeNull();
  });
});

describe("UsersPanel: sem acesso", () => {
  it("quem não consulta a Administração vê que não tem acesso", () => {
    painel({ dados: null });
    expect(screen.getByRole("heading", { name: "Sem acesso a esta tela" })).toBeTruthy();
  });
});
