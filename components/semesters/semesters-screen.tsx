"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Plus, Upload } from "lucide-react";
import { semestres as c } from "@aloca/contracts";

import { type AcoesDaImportacao, ServiceImportDialog } from "@/components/import/service-import-dialog";
import { InfoNote } from "@/components/shared/info-note";
import { Notice } from "@/components/shared/notice";
import { SectionCard } from "@/components/shared/section-card";
import { SectionTitle } from "@/components/shared/section-title";
import { StatusChip } from "@/components/shared/status-chip";
import { Button } from "@/components/ui/button";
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { Resultado } from "@/lib/server/resultado";

import { nomeDiaSemana, rotuloData } from "../calendar/calendar-logic";
import { Recusa, useGravacao } from "../classes/class-data-dialogs";
import { explicacoesSemestres } from "./semester-data";

type Semestre = c.SemestreDaLista;

export type AcoesDosSemestres = {
  importacao: AcoesDaImportacao;
  incluir: (pedido: c.IncluirSemestre) => Promise<Resultado<Semestre>>;
  alterar: (pedido: c.AlterarSemestre) => Promise<Resultado<Semestre>>;
  excluir: (id: number) => Promise<Resultado<void>>;
  formarAnoLetivo: (pedido: { semestreId: number; outroSemestreId: number }) => Promise<Resultado<Semestre>>;
  desfazerAnoLetivo: (id: number) => Promise<Resultado<Semestre>>;
  tornarDeTrabalho: (id: number) => Promise<Resultado<Semestre>>;
  reabrir: (id: number) => Promise<Resultado<Semestre>>;
  marcarDia: (pedido: c.MarcarDiaSemAula) => Promise<Resultado<c.DiaSemAula>>;
  desmarcarDia: (id: number) => Promise<Resultado<void>>;
};

type Aberto =
  | { tipo: "criar" }
  | { tipo: "editar"; semestre: Semestre }
  | { tipo: "par"; semestre: Semestre }
  | { tipo: "excluir"; semestre: Semestre }
  | { tipo: "trabalho"; semestre: Semestre }
  | { tipo: "reabrir"; semestre: Semestre }
  | { tipo: "dia" }
  | { tipo: "importar"; semestreId: number };

const TOM: Record<c.Situacao, "ok" | "info" | "neutro"> = { de_trabalho: "ok", em_preparacao: "info", encerrado: "neutro" };

const seletor =
  "h-9 rounded-md border border-input bg-background px-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring";

function diaCurto(iso: string) {
  const nome = nomeDiaSemana(iso).split("-")[0];
  return nome.charAt(0).toUpperCase() + nome.slice(1);
}

/**
 * Os semestres do banco (UC01, UC02, UC45). Eles são criados um por vez: o próximo entra em preparação,
 * herda do anterior o que ainda vale e, quando chega a hora, vira o semestre de trabalho.
 */
export function SemestersScreen({
  semestres,
  dias,
  diasDe,
  hoje,
  acoes,
}: {
  semestres: Semestre[];
  /** Os dias sem aula do semestre `diasDe`. */
  dias: c.DiaSemAula[];
  diasDe: number | null;
  hoje: string;
  acoes: AcoesDosSemestres;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [aberto, setAberto] = useState<Aberto | null>(null);
  const { gravando, recusa, gravar } = useGravacao();
  const fechar = () => setAberto(null);

  const trabalho = semestres.find((s) => s.situacao === "de_trabalho");
  // O próximo a entrar é o primeiro em preparação depois do de trabalho, e não o mais novo da lista:
  // com dois em preparação, o aviso sugeria preparar o mais distante.
  const emPreparacao = semestres
    .filter((s) => s.situacao === "em_preparacao" && (!trabalho || s.inicio > trabalho.inicio))
    .sort((a, b) => a.inicio.localeCompare(b.inicio))[0];
  const doDia = semestres.find((s) => s.id === diasDe);

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-5">
        <div className="flex flex-col">
          <h1 className="flex items-center gap-2 text-[24px] leading-[30px] font-semibold tracking-[-0.24px] text-foreground">
            Semestres e ano letivo
            <InfoNote assunto="ano letivo" texto={explicacoesSemestres.anoLetivo} />
          </h1>
          <p className="max-w-[640px] pt-1 text-sm text-muted-foreground">{explicacoesSemestres.tela}</p>
        </div>
        <Button type="button" onClick={() => setAberto({ tipo: "criar" })}>
          <Plus />
          Criar semestre
        </Button>
      </div>

      {!trabalho ? (
        <Notice tom="atencao" titulo="Nenhum semestre é o de trabalho.">
          As telas de alocação, reservas e agenda precisam de um. Crie o semestre, prepare-o e torne-o o de trabalho.
        </Notice>
      ) : hoje > trabalho.fim ? (
        <Notice tom="atencao" titulo={`O semestre de trabalho ${trabalho.codigo} terminou em ${rotuloData(trabalho.fim)}.`}>
          {emPreparacao
            ? `Prepare o ${emPreparacao.codigo} com o que vem do ${trabalho.codigo} e torne-o o de trabalho.`
            : `Crie o próximo semestre, prepare-o com o que vem do ${trabalho.codigo} e torne-o o de trabalho. Até lá, nada muda de hoje em diante.`}
        </Notice>
      ) : null}

      <SectionCard>
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead>Semestre</TableHead>
              <TableHead>Início</TableHead>
              <TableHead>Fim</TableHead>
              <TableHead>Ano letivo do técnico</TableHead>
              <TableHead>Situação</TableHead>
              <TableHead>
                <span className="sr-only">Ações</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {semestres.map((s) => (
              <TableRow key={s.id}>
                <TableCell className="font-semibold">{s.codigo}</TableCell>
                <TableCell>{rotuloData(s.inicio)}</TableCell>
                <TableCell>{rotuloData(s.fim)}</TableCell>
                <TableCell>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {s.anoLetivo ? (
                      <span className="text-[13px]">{s.anoLetivo.nome}</span>
                    ) : (
                      <StatusChip tom="atencao">Sem ano letivo</StatusChip>
                    )}
                    {s.anoLetivo ? (
                      <Button type="button" variant="ghost" size="sm" disabled={gravando} onClick={() => void gravar(() => acoes.desfazerAnoLetivo(s.id))}>
                        Desfazer ano letivo
                      </Button>
                    ) : (
                      <Button type="button" variant="ghost" size="sm" onClick={() => setAberto({ tipo: "par", semestre: s })}>
                        Definir ano letivo
                      </Button>
                    )}
                  </div>
                </TableCell>
                <TableCell>
                  <StatusChip tom={TOM[s.situacao]}>{c.ROTULO_DA_SITUACAO[s.situacao]}</StatusChip>
                </TableCell>
                <TableCell>
                  <div className="flex flex-wrap justify-end gap-1">
                    {s.situacao === "em_preparacao" ? (
                      <>
                        <Button asChild variant="outline" size="sm">
                          <Link href={`/preparacao/semestres/${s.codigo}/preparar`}>{s.herancaAplicadaEm ? "Rever preparação" : "Preparar"}</Link>
                        </Button>
                        <Button type="button" size="sm" onClick={() => setAberto({ tipo: "trabalho", semestre: s })}>
                          Tornar de trabalho
                        </Button>
                      </>
                    ) : null}
                    {s.situacao !== "encerrado" ? (
                      <Button type="button" variant="outline" size="sm" onClick={() => setAberto({ tipo: "editar", semestre: s })}>
                        Editar
                      </Button>
                    ) : (
                      <Button type="button" variant="outline" size="sm" onClick={() => setAberto({ tipo: "reabrir", semestre: s })}>
                        Reabrir
                      </Button>
                    )}
                    <Button
                      type="button"
                      variant="destructive"
                      size="sm"
                      disabled={Boolean(s.motivoParaNaoExcluir)}
                      title={s.motivoParaNaoExcluir ?? undefined}
                      onClick={() => setAberto({ tipo: "excluir", semestre: s })}
                    >
                      Excluir
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        {semestres.length === 0 ? <p className="px-6 py-5 text-sm text-muted-foreground">Nenhum semestre cadastrado.</p> : null}
        {recusa ? (
          <div className="px-4 pb-4">
            <Recusa>{recusa.motivo}</Recusa>
          </div>
        ) : null}
      </SectionCard>

      {doDia ? (
        <SectionCard>
          <SectionTitle
            titulo={`Dias sem aula de ${doDia.codigo}`}
            info={{ assunto: "dia sem aula", texto: explicacoesSemestres.diaSemAula }}
            acao={
              <div className="flex flex-wrap items-end gap-2">
                <label className="flex flex-col gap-1 text-xs font-medium">
                  Dias sem aula de
                  <select
                    className={seletor}
                    value={doDia.id}
                    onChange={(e) => router.replace(`${pathname}?semestre=${e.target.value}`, { scroll: false })}
                  >
                    {semestres.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.codigo}
                      </option>
                    ))}
                  </select>
                </label>
                <Button type="button" variant="outline" size="sm" onClick={() => setAberto({ tipo: "importar", semestreId: doDia.id })}>
                  <Upload />
                  Importar dias sem aula
                </Button>
                <Button type="button" size="sm" onClick={() => setAberto({ tipo: "dia" })}>
                  <Plus />
                  Marcar dia sem aula
                </Button>
              </div>
            }
          />
          {dias.length === 0 ? (
            <p className="px-6 pb-5 text-sm text-muted-foreground">Nenhum dia sem aula cadastrado neste semestre.</p>
          ) : (
            <Table>
              <TableBody>
                {dias.map((d) => (
                  <TableRow key={d.id}>
                    <TableCell className="w-[16%] font-mono text-[13px]">{rotuloData(d.data)}</TableCell>
                    <TableCell className="w-[18%]">{diaCurto(d.data)}</TableCell>
                    <TableCell>{d.motivo}</TableCell>
                    <TableCell className="w-[120px] text-right">
                      <Button type="button" variant="ghost" size="sm" disabled={gravando} onClick={() => void gravar(() => acoes.desmarcarDia(d.id))}>
                        Desmarcar
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </SectionCard>
      ) : null}

      {aberto?.tipo === "criar" || aberto?.tipo === "editar" ? (
        <SemestreDialog semestre={aberto.tipo === "editar" ? aberto.semestre : null} semestres={semestres} acoes={acoes} onFechar={fechar} />
      ) : null}
      {aberto?.tipo === "par" ? <ParDialog semestre={aberto.semestre} semestres={semestres} acoes={acoes} onFechar={fechar} /> : null}
      {aberto?.tipo === "excluir" ? (
        <Confirmar
          titulo={`Excluir o semestre ${aberto.semestre.codigo}?`}
          texto={explicacoesSemestres.exclusao}
          botao="Excluir semestre"
          destrutivo
          fazer={() => acoes.excluir(aberto.semestre.id)}
          onFechar={fechar}
        />
      ) : null}
      {aberto?.tipo === "trabalho" ? (
        <Confirmar
          titulo={`Tornar o ${aberto.semestre.codigo} o semestre de trabalho?`}
          texto={`As telas passam a usar o ${aberto.semestre.codigo}.${trabalho ? ` O ${trabalho.codigo} será encerrado e fica só para consulta.` : ""}`}
          botao={`Tornar ${aberto.semestre.codigo} o de trabalho`}
          fazer={() => acoes.tornarDeTrabalho(aberto.semestre.id)}
          onFechar={fechar}
        />
      ) : null}
      {aberto?.tipo === "reabrir" ? (
        <Confirmar
          titulo={`Reabrir o semestre ${aberto.semestre.codigo}?`}
          texto={textoDeReabrir(aberto.semestre, trabalho)}
          botao={`Reabrir ${aberto.semestre.codigo}`}
          fazer={() => acoes.reabrir(aberto.semestre.id)}
          onFechar={fechar}
        />
      ) : null}
      {aberto?.tipo === "dia" ? <DiaDialog acoes={acoes} onFechar={fechar} /> : null}
      {aberto?.tipo === "importar" ? (
        <ServiceImportDialog cadastro="dias-sem-aula" semestreId={aberto.semestreId} acoes={acoes.importacao} onFechar={fechar} />
      ) : null}
    </>
  );
}

/** O que reabrir faz com o semestre de trabalho de agora: o mais novo volta à preparação, o mais antigo encerra. */
function textoDeReabrir(reaberto: Semestre, trabalho: Semestre | undefined): string {
  if (!trabalho) return `O ${reaberto.codigo} volta a ser o semestre de trabalho. Nada do que ele tem é apagado.`;
  const destino = c.indiceDoSemestre(trabalho.codigo) > c.indiceDoSemestre(reaberto.codigo) ? "volta a ficar em preparação" : "fica encerrado";
  return `O ${reaberto.codigo} volta a ser o semestre de trabalho, e o ${trabalho.codigo} ${destino}. Nada do que os dois têm é apagado.`;
}

function SemestreDialog({
  semestre,
  semestres,
  acoes,
  onFechar,
}: {
  semestre: Semestre | null;
  semestres: Semestre[];
  acoes: AcoesDosSemestres;
  onFechar: () => void;
}) {
  const { gravando, recusa, gravar } = useGravacao();
  const [codigo, setCodigo] = useState(semestre?.codigo ?? "");
  const [inicio, setInicio] = useState(semestre?.inicio ?? "");
  const [fim, setFim] = useState(semestre?.fim ?? "");
  const [par, setPar] = useState("");
  const pronto = Boolean(codigo.trim() && inicio && fim);

  return (
    <Dialog open onOpenChange={(v) => !v && onFechar()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{semestre ? `Editar o semestre ${semestre.codigo}` : "Criar semestre"}</DialogTitle>
          <DialogDescription>
            {semestre
              ? "O código não muda: ele é o que aparece em cada tela."
              : "O semestre entra em preparação, com as faixas de horário do anterior. Depois, prepare-o e torne-o o de trabalho."}
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="grid gap-1.5">
            <Label htmlFor="sem-codigo">Semestre</Label>
            <Input id="sem-codigo" placeholder="2027.1" value={codigo} disabled={Boolean(semestre)} onChange={(e) => setCodigo(e.target.value)} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="sem-inicio">Início</Label>
            <Input id="sem-inicio" type="date" value={inicio} onChange={(e) => setInicio(e.target.value)} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="sem-fim">Término</Label>
            <Input id="sem-fim" type="date" value={fim} onChange={(e) => setFim(e.target.value)} />
          </div>
        </div>
        {!semestre ? (
          <div className="grid gap-1.5">
            <Label htmlFor="sem-par">Ano letivo do técnico com</Label>
            <select id="sem-par" className={seletor} value={par} onChange={(e) => setPar(e.target.value)}>
              <option value="">Definir depois</option>
              {semestres
                .filter((s) => !s.anoLetivo)
                .map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.codigo}
                  </option>
                ))}
            </select>
          </div>
        ) : null}
        {recusa ? <Recusa>{recusa.motivo}</Recusa> : null}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onFechar}>
            Cancelar
          </Button>
          <Button
            type="button"
            disabled={gravando || !pronto}
            onClick={async () => {
              const r = await gravar(() =>
                semestre
                  ? acoes.alterar({ id: semestre.id, inicio, fim })
                  : acoes.incluir({ codigo: codigo.trim(), inicio, fim, parId: par ? Number(par) : null }),
              );
              if (r.ok) onFechar();
            }}
          >
            {semestre ? "Salvar" : "Criar"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ParDialog({
  semestre,
  semestres,
  acoes,
  onFechar,
}: {
  semestre: Semestre;
  semestres: Semestre[];
  acoes: AcoesDosSemestres;
  onFechar: () => void;
}) {
  const { gravando, recusa, gravar } = useGravacao();
  const opcoes = semestres.filter((s) => s.id !== semestre.id && !s.anoLetivo);
  const [outro, setOutro] = useState("");

  return (
    <Dialog open onOpenChange={(v) => !v && onFechar()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Ano letivo do técnico · {semestre.codigo}</DialogTitle>
          <DialogDescription>Os dois semestres passam a dividir a sala de referência das turmas do técnico.</DialogDescription>
        </DialogHeader>
        {opcoes.length ? (
          <div className="grid gap-1.5">
            <Label htmlFor="sem-outro">Outro semestre do ano letivo</Label>
            <select id="sem-outro" className={seletor} value={outro} onChange={(e) => setOutro(e.target.value)}>
              <option value="">Escolha o semestre</option>
              {opcoes.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.codigo}
                </option>
              ))}
            </select>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">Cadastre antes o semestre anterior ou o seguinte, ainda sem ano letivo.</p>
        )}
        {recusa ? <Recusa>{recusa.motivo}</Recusa> : null}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onFechar}>
            Cancelar
          </Button>
          {opcoes.length ? (
            <Button
              type="button"
              disabled={gravando || !outro}
              onClick={async () => {
                const r = await gravar(() => acoes.formarAnoLetivo({ semestreId: semestre.id, outroSemestreId: Number(outro) }));
                if (r.ok) onFechar();
              }}
            >
              Definir
            </Button>
          ) : null}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function Confirmar({
  titulo,
  texto,
  botao,
  destrutivo = false,
  fazer,
  onFechar,
}: {
  titulo: string;
  texto: string;
  botao: string;
  destrutivo?: boolean;
  fazer: () => Promise<Resultado<unknown>>;
  onFechar: () => void;
}) {
  const { gravando, recusa, gravar } = useGravacao();
  return (
    <Dialog open onOpenChange={(v) => !v && onFechar()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{titulo}</DialogTitle>
          <DialogDescription>{texto}</DialogDescription>
        </DialogHeader>
        {recusa ? <Recusa>{recusa.motivo}</Recusa> : null}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onFechar}>
            Cancelar
          </Button>
          <Button
            type="button"
            variant={destrutivo ? "destructive" : "default"}
            disabled={gravando}
            onClick={async () => {
              const r = await gravar(fazer);
              if (r.ok) onFechar();
            }}
          >
            {botao}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function DiaDialog({ acoes, onFechar }: { acoes: AcoesDosSemestres; onFechar: () => void }) {
  const { gravando, recusa, gravar } = useGravacao();
  const [data, setData] = useState("");
  const [motivo, setMotivo] = useState("");
  return (
    <Dialog open onOpenChange={(v) => !v && onFechar()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Marcar dia sem aula</DialogTitle>
          <DialogDescription>Na data, a sala fica livre para reserva e a grade regular não acontece.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="grid gap-1.5">
            <Label htmlFor="dia-data">Data</Label>
            <Input id="dia-data" type="date" value={data} onChange={(e) => setData(e.target.value)} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="dia-motivo">Motivo</Label>
            <Input id="dia-motivo" placeholder="Ex.: Feriado municipal" value={motivo} onChange={(e) => setMotivo(e.target.value)} />
          </div>
        </div>
        {recusa ? <Recusa>{recusa.motivo}</Recusa> : null}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onFechar}>
            Cancelar
          </Button>
          <Button
            type="button"
            disabled={gravando || !data || !motivo.trim()}
            onClick={async () => {
              const r = await gravar(() => acoes.marcarDia({ data, motivo: motivo.trim() }));
              if (r.ok) onFechar();
            }}
          >
            Marcar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
