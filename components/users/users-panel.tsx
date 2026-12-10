"use client";

import { useState } from "react";
import Link from "next/link";
import { Plus, Upload } from "lucide-react";
import type { administracao } from "@aloca/contracts";

import { type AcoesDaImportacao, ServiceImportDialog } from "@/components/import/service-import-dialog";
import { InfoNote } from "@/components/shared/info-note";
import { Notice } from "@/components/shared/notice";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

import { NewRoleDialog } from "./new-role-dialog";
import { type AcoesDePapeis, RolesTab } from "./roles-tab";
import { explicacoesUsuarios } from "./user-data";
import { type AcoesDeUsuarios, UserDialog } from "./user-dialog";
import { UsersTab } from "./users-tab";

type Aba = "usuarios" | "papeis" | "historico";

export type AcoesDaAdministracao = AcoesDeUsuarios & AcoesDePapeis & { importacao: AcoesDaImportacao };

/** O que a página leu do banco; nulo para quem não consulta a Administração. */
export type DadosDaAdministracao = {
  usuarios: administracao.UsuarioDaLista[];
  papeis: administracao.PapelDaLista[];
  podeEditar: boolean;
} | null;

function SemAcesso() {
  return (
    <>
      <h1 className="text-[24px] leading-[30px] font-semibold tracking-[-0.24px] text-foreground">Sem acesso a esta tela</h1>
      <Notice tom="atencao" titulo="Seus papéis não têm acesso à Administração.">
        <span className="block">Se precisar, peça acesso ao administrador.</span>
        <Button type="button" variant="outline" size="sm" className="mt-2" asChild>
          <Link href="/">Ir para o início</Link>
        </Button>
      </Notice>
    </>
  );
}

/** Usuários, papéis e o histórico de alterações, pelo banco (UC48 a UC50). */
export function UsersPanel({
  abaInicial,
  historico,
  dados,
  acoes,
}: {
  abaInicial?: string;
  /** O histórico de alterações, lido do banco pela página (UC50). */
  historico?: React.ReactNode;
  dados: DadosDaAdministracao;
  acoes: AcoesDaAdministracao;
}) {
  const [aba, setAba] = useState<Aba>(abaInicial === "papeis" || abaInicial === "historico" ? abaInicial : "usuarios");
  const [editando, setEditando] = useState<administracao.UsuarioDaLista | "novo" | null>(null);
  const [novoPapel, setNovoPapel] = useState(false);
  const [importando, setImportando] = useState(false);
  const [senha, setSenha] = useState<{ nome: string; senha: string } | null>(null);

  if (!dados) return <SemAcesso />;
  const { usuarios, papeis, podeEditar } = dados;

  return (
    <>
      {senha ? (
        <div role="status" className="mb-4">
          <Notice tom="ok" titulo={`Senha de ${senha.nome}: entregue à pessoa, que a troca no Perfil. Ela aparece só agora.`}>
            <b className="font-mono text-[15px]">{senha.senha}</b>
          </Notice>
        </div>
      ) : null}

      <div className="flex flex-wrap items-start justify-between gap-5">
        <div className="flex flex-col">
          <h1 className="flex items-center gap-2 text-[24px] leading-[30px] font-semibold tracking-[-0.24px] text-foreground">
            Usuários e papéis
            <InfoNote assunto="usuários e papéis" texto={explicacoesUsuarios.tela} />
          </h1>
          <p className="max-w-[640px] pt-1 text-sm text-muted-foreground">Servidores do D.A.A com acesso ao sistema. O login usa a conta institucional.</p>
        </div>

        {podeEditar ? (
          aba === "usuarios" ? (
            <div className="flex items-center gap-2">
              <Button type="button" variant="outline" onClick={() => setImportando(true)}>
                <Upload />
                Importar planilha
              </Button>
              <Button type="button" onClick={() => setEditando("novo")}>
                <Plus />
                Novo usuário
              </Button>
            </div>
          ) : aba === "papeis" ? (
            <Button type="button" onClick={() => setNovoPapel(true)}>
              <Plus />
              Novo papel
            </Button>
          ) : null
        ) : null}
      </div>

      <Tabs value={aba} onValueChange={(v) => setAba(v as Aba)}>
        <TabsList className="max-w-full justify-start overflow-x-auto">
          <TabsTrigger value="usuarios">Usuários</TabsTrigger>
          <TabsTrigger value="papeis">Papéis e permissões</TabsTrigger>
          <TabsTrigger value="historico">Histórico de alterações</TabsTrigger>
        </TabsList>
        <TabsContent value="usuarios">
          <UsersTab usuarios={usuarios} podeEditar={podeEditar} onEditar={setEditando} />
        </TabsContent>
        <TabsContent value="papeis">
          <RolesTab papeis={papeis} podeEditar={podeEditar} acoes={acoes} />
        </TabsContent>
        <TabsContent value="historico">{historico}</TabsContent>
      </Tabs>

      {editando ? (
        <UserDialog usuario={editando === "novo" ? null : editando} papeis={papeis} acoes={acoes} onSenha={setSenha} onFechar={() => setEditando(null)} />
      ) : null}
      {novoPapel ? <NewRoleDialog papeis={papeis} acoes={acoes} onFechar={() => setNovoPapel(false)} /> : null}
      {importando ? <ServiceImportDialog cadastro="usuarios" acoes={acoes.importacao} onFechar={() => setImportando(false)} /> : null}
    </>
  );
}
