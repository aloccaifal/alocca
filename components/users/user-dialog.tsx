"use client";

import { useState } from "react";
import type { administracao } from "@aloca/contracts";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import type { Resultado } from "@/lib/server/resultado";

import { Recusa, useGravacao } from "../classes/class-data-dialogs";

type Usuario = administracao.UsuarioDaLista;

export type AcoesDeUsuarios = {
  incluirUsuario: (pedido: administracao.IncluirUsuario) => Promise<Resultado<administracao.UsuarioComSenha>>;
  alterarUsuario: (pedido: administracao.AlterarUsuario) => Promise<Resultado<Usuario>>;
  desativarUsuario: (id: number) => Promise<Resultado<Usuario>>;
  reativarUsuario: (id: number) => Promise<Resultado<Usuario>>;
  redefinirSenha: (id: number) => Promise<Resultado<administracao.UsuarioComSenha>>;
};

/**
 * Cadastrar ou alterar uma conta (UC48). O login não muda depois. A senha que o sistema gera aparece uma
 * vez só, em `onSenha`: quem cadastrou a entrega à pessoa, que a troca no Perfil.
 */
export function UserDialog({
  usuario,
  papeis,
  acoes,
  onSenha,
  onFechar,
}: {
  /** Nulo: conta nova. */
  usuario: Usuario | null;
  papeis: administracao.PapelDaLista[];
  acoes: AcoesDeUsuarios;
  onSenha: (senha: { nome: string; senha: string }) => void;
  onFechar: () => void;
}) {
  const { gravando, recusa, gravar } = useGravacao();
  const [nome, setNome] = useState(usuario?.nome ?? "");
  const [login, setLogin] = useState(usuario?.login ?? "");
  const [email, setEmail] = useState(usuario?.email ?? "");
  const [ramal, setRamal] = useState(usuario?.ramal ?? "");
  const [marcados, setMarcados] = useState<number[]>(usuario?.papeis.map((p) => p.id) ?? []);
  const [ativo, setAtivo] = useState(usuario?.ativo ?? true);

  const alternar = (id: number, marcado: boolean) =>
    setMarcados((atual) => (marcado ? [...new Set([...atual, id])] : atual.filter((p) => p !== id)));

  async function salvar() {
    const dados = { nome: nome.trim(), email: email.trim(), ramal: ramal.trim() || null, papelIds: [...marcados].sort((a, b) => a - b) };
    if (!usuario) {
      const r = await gravar(() => acoes.incluirUsuario({ ...dados, login: login.trim() }));
      if (!r.ok) return;
      onSenha({ nome: r.dados.usuario.nome, senha: r.dados.senha });
      return onFechar();
    }
    const r = await gravar(() => acoes.alterarUsuario({ id: usuario.id, ...dados }));
    if (!r.ok) return;
    if (ativo !== usuario.ativo) {
      const situacao = await gravar(() => (ativo ? acoes.reativarUsuario(usuario.id) : acoes.desativarUsuario(usuario.id)));
      if (!situacao.ok) return;
    }
    onFechar();
  }

  async function redefinir() {
    if (!usuario) return;
    const r = await gravar(() => acoes.redefinirSenha(usuario.id));
    if (r.ok) {
      onSenha({ nome: r.dados.usuario.nome, senha: r.dados.senha });
      onFechar();
    }
  }

  return (
    <Dialog open onOpenChange={(aberto) => !aberto && onFechar()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{usuario ? `Alterar ${usuario.nome}` : "Novo usuário"}</DialogTitle>
          <DialogDescription>
            {usuario ? "O usuário (login) não muda: ele identifica a pessoa na entrada e no histórico." : "Servidor do D.A.A com acesso ao sistema."}
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-3.5">
          <div className="grid gap-1.5">
            <Label htmlFor="usu-nome">Nome</Label>
            <Input id="usu-nome" placeholder="Nome completo" value={nome} onChange={(e) => setNome(e.target.value)} />
          </div>
          <div className="grid gap-3.5 sm:grid-cols-2">
            <div className="grid gap-1.5">
              <Label htmlFor="usu-login">Usuário</Label>
              <Input id="usu-login" placeholder="nome.sobrenome" value={login} disabled={Boolean(usuario)} onChange={(e) => setLogin(e.target.value)} />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="usu-ramal">Ramal</Label>
              <Input id="usu-ramal" placeholder="Ex.: 2145" value={ramal} onChange={(e) => setRamal(e.target.value)} />
            </div>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="usu-email">E-mail</Label>
            <Input id="usu-email" type="email" placeholder="nome@ifal.edu.br" value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          <fieldset className="grid gap-2.5">
            <legend className="pb-1 text-[12.5px] font-medium text-foreground">Papéis</legend>
            {papeis.map((p) => (
              <Label key={p.id} htmlFor={`usu-papel-${p.id}`} className="flex items-start gap-2.5 font-normal">
                <Checkbox
                  id={`usu-papel-${p.id}`}
                  checked={marcados.includes(p.id)}
                  onCheckedChange={(v) => alternar(p.id, v === true)}
                  className="mt-0.5"
                />
                <span className="flex flex-col">
                  <b className="text-sm font-semibold text-foreground">{p.nome}</b>
                  {p.descricao ? <span className="text-[12.5px] text-muted-foreground">{p.descricao}</span> : null}
                </span>
              </Label>
            ))}
          </fieldset>
          {usuario ? (
            <>
              <Separator className="my-1" />
              <Label htmlFor="usuario-ativo" className="flex items-center gap-2.5 font-normal">
                <Checkbox id="usuario-ativo" checked={ativo} onCheckedChange={(v) => setAtivo(v === true)} />
                Usuário ativo
              </Label>
            </>
          ) : null}
          {recusa ? <Recusa>{recusa.motivo}</Recusa> : null}
        </div>
        <DialogFooter className="flex-wrap gap-2">
          {usuario ? (
            <Button type="button" variant="ghost" className="mr-auto" disabled={gravando} onClick={() => void redefinir()}>
              Redefinir senha
            </Button>
          ) : null}
          <Button type="button" variant="outline" onClick={onFechar}>
            Cancelar
          </Button>
          <Button type="button" disabled={gravando || !nome.trim() || !email.trim() || (!usuario && !login.trim())} onClick={() => void salvar()}>
            {usuario ? "Salvar" : "Cadastrar usuário"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
