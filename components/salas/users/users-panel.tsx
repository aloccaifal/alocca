"use client";

import { useState } from "react";
import Link from "next/link";
import { Plus, Upload } from "lucide-react";

import { EditRolesDialog } from "@/components/salas/users/edit-roles-dialog";
import { EntityDialog } from "@/components/salas/entity-dialog";
import { ImportDialog } from "@/components/salas/import/import-dialog";
import { InfoNote } from "@/components/salas/info-note";
import { NewRoleDialog } from "@/components/salas/users/new-role-dialog";
import { Notice } from "@/components/salas/notice";
import { RolesTab } from "@/components/salas/users/roles-tab";
import { UsersTab } from "@/components/salas/users/users-tab";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

import { AREA_ADMIN, explicacoesUsuarios, type Usuario } from "./user-data";
import { configUsuarios } from "./user-import";
import {
  cadastrarUsuario,
  papeisAtuais,
  salvarPapeis,
  useAvisoUsuario,
  usePode,
  usuarioLogado,
  useUsuarios,
} from "./user-store";

type Aba = "usuarios" | "papeis";

/**
 * A tela fechada para quem não pode nem ver as contas. Melhor dizer o papel que
 * a pessoa está usando e quem resolve do que uma tabela que não responde.
 */
function SemAcesso({ papeis }: { papeis: string[] }) {
  const lista = papeis.join(", ") || "nenhum";
  const titulo =
    papeis.length === 1
      ? `Seu papel (${lista}) não tem acesso a administração.`
      : `Seus papéis (${lista}) não têm acesso a administração.`;
  return (
    <>
      <h1 className="text-[24px] leading-[30px] font-semibold tracking-[-0.24px] text-foreground">
        Sem acesso a esta tela
      </h1>
      <Notice tom="atencao" titulo={titulo}>
        <span className="block">Se precisar, peça acesso ao administrador.</span>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="mt-2"
          asChild
        >
          <Link href="/">Ir para o início</Link>
        </Button>
      </Notice>
    </>
  );
}

/**
 * As contas do sistema e o que cada uma pode fazer. Uma aba lista as contas e
 * troca os papéis de cada uma; a outra é a matriz que define esses papéis.
 * Quem administra começa por aqui porque nada mais funciona para quem ficou de
 * fora — e é aqui que se devolve o acesso.
 */
export function UsersPanel({ abaInicial }: { abaInicial?: string }) {
  const aviso = useAvisoUsuario();
  useUsuarios();
  const podeVer = usePode(AREA_ADMIN, "C");
  const podeEditar = usePode(AREA_ADMIN, "A");
  const [aba, setAba] = useState<Aba>(
    abaInicial === "papeis" ? "papeis" : "usuarios",
  );
  const [editando, setEditando] = useState<Usuario | null>(null);
  const [novo, setNovo] = useState(false);
  const [novoPapel, setNovoPapel] = useState(false);
  const [novosPapeis, setNovosPapeis] = useState<string[]>([]);
  const [importando, setImportando] = useState(false);

  if (!podeVer) return <SemAcesso papeis={usuarioLogado()?.papeis ?? []} />;

  function abrirNovo() {
    setNovosPapeis([]);
    setNovo(true);
  }

  return (
    <>
      {aviso ? (
        <div role="status" className="mb-4">
          <Notice tom="ok" titulo="A tela de usuários gravou.">
            {aviso}
          </Notice>
        </div>
      ) : null}

      <div className="flex flex-wrap items-start justify-between gap-5">
        <div className="flex flex-col">
          <h1 className="flex items-center gap-2 text-[24px] leading-[30px] font-semibold tracking-[-0.24px] text-foreground">
            Usuários e papéis
            <InfoNote assunto="usuários e papéis" texto={explicacoesUsuarios.tela} />
          </h1>
          <p className="max-w-[640px] pt-1 text-sm text-muted-foreground">
            Servidores do D.A.A com acesso ao sistema. O login usa a conta
            institucional.
          </p>
        </div>

        {podeEditar ? (
          aba === "usuarios" ? (
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setImportando(true)}
              >
                <Upload />
                Importar planilha
              </Button>
              <Button type="button" onClick={abrirNovo}>
                <Plus />
                Novo usuário
              </Button>
            </div>
          ) : (
            <Button type="button" onClick={() => setNovoPapel(true)}>
              <Plus />
              Novo papel
            </Button>
          )
        ) : null}
      </div>

      <Tabs value={aba} onValueChange={(v) => setAba(v as Aba)}>
        <TabsList>
          <TabsTrigger value="usuarios">Usuários</TabsTrigger>
          <TabsTrigger value="papeis">Papéis e permissões</TabsTrigger>
        </TabsList>

        <TabsContent value="usuarios">
          <UsersTab podeEditar={podeEditar} onEditarPapeis={setEditando} />
        </TabsContent>

        <TabsContent value="papeis">
          <RolesTab />
        </TabsContent>
      </Tabs>

      {editando ? (
        <EditRolesDialog
          usuario={editando}
          papeis={papeisAtuais()}
          onSalvar={(papeis, ativo) => {
            const r = salvarPapeis(editando.login, papeis, ativo);
            if (r.ok) setEditando(null);
            return r.motivo || null;
          }}
          onFechar={() => setEditando(null)}
        />
      ) : null}

      {novo ? (
        <EntityDialog
          titulo="Novo usuário"
          descricao="Servidor do D.A.A com acesso ao sistema pela conta institucional."
          botao="Cadastrar usuário"
          campos={[
            { id: "nome", rotulo: "Nome", dica: "Nome completo" },
            {
              id: "login",
              rotulo: "Usuário",
              dica: "nome.sobrenome",
              ajuda: "Login da conta institucional.",
            },
            { id: "ramal", rotulo: "Ramal", opcional: true, dica: "Ex.: 2145" },
          ]}
          onSalvar={(v) => {
            const r = cadastrarUsuario({
              nome: v.nome,
              login: v.login,
              ramal: v.ramal ?? "",
              papeis: novosPapeis,
            });
            if (r.ok) setNovo(false);
            return r.motivo || null;
          }}
          onFechar={() => setNovo(false)}
        >
          <fieldset className="grid gap-2.5">
            <legend className="pb-1 text-[12.5px] font-medium text-foreground">
              Papéis
            </legend>
            {papeisAtuais().map((p) => (
              <Label
                key={p.nome}
                htmlFor={`novo-papel-${p.nome}`}
                className="flex items-start gap-2.5 font-normal"
              >
                <Checkbox
                  id={`novo-papel-${p.nome}`}
                  checked={novosPapeis.includes(p.nome)}
                  onCheckedChange={(marcado) =>
                    setNovosPapeis((atual) =>
                      marcado
                        ? [...new Set([...atual, p.nome])]
                        : atual.filter((x) => x !== p.nome),
                    )
                  }
                  className="mt-0.5"
                />
                <span className="flex flex-col">
                  <b className="text-sm font-semibold text-foreground">
                    {p.nome}
                  </b>
                  <span className="text-[12.5px] text-muted-foreground">
                    {p.descricao}
                  </span>
                </span>
              </Label>
            ))}
          </fieldset>
        </EntityDialog>
      ) : null}

      {novoPapel ? (
        <NewRoleDialog onFechar={() => setNovoPapel(false)} />
      ) : null}

      {importando ? (
        <ImportDialog
          cfg={configUsuarios()}
          onFechar={() => setImportando(false)}
          onGravado={() => setImportando(false)}
        />
      ) : null}
    </>
  );
}
