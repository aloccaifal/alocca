"use client";

import { useState } from "react";
import { Plus, Upload } from "lucide-react";

import { EntityDialog } from "@/components/salas/entity-dialog";
import { ImportDialog } from "@/components/salas/import/import-dialog";
import { InfoNote } from "@/components/salas/info-note";
import { Notice } from "@/components/salas/notice";
import { SectionCard } from "@/components/salas/section-card";
import { SectionTitle } from "@/components/salas/section-title";
import { StatusChip } from "@/components/salas/status-chip";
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

import { nomeDiaSemana, rotuloData } from "../calendar/calendar-logic";

import { HerancaChip, PreparationDialog } from "./preparation-dialog";
import {
  SEMESTRE_DE_TRABALHO,
  explicacoesSemestres,
  type Semestre,
} from "./semester-data";
import { configDiasSemAula, semestreAnterior } from "./semester-logic";
import {
  alterarSemestre,
  criarSemestre,
  desmarcarDiaSemAula,
  desfazerAnoLetivo,
  excluirSemestre,
  marcarDiaSemAula,
  motivoNaoExcluir,
  paresDisponiveis,
  useAvisoSemestre,
  useDiasSemAula,
  useSemestres,
  vincularAnoLetivo,
} from "./semester-store";

type Edicao = { modo: "criar" } | { modo: "editar"; semestre: Semestre } | null;
type Par = { semestre: Semestre } | null;
type Confirmacao = { semestre: Semestre } | null;
type Preparo = { semestre: Semestre } | null;

/** O dia da semana em uma palavra: "Segunda", não "segunda-feira". */
function diaCurto(iso: string) {
  const nome = nomeDiaSemana(iso).split("-")[0];
  return nome.charAt(0).toUpperCase() + nome.slice(1);
}

/**
 * Os semestres do campus. O de trabalho é o que as telas usam; o que está em
 * preparação é o próximo, e é dele que a preparação trata — trazendo o que já
 * estava certo e deixando de fora o que a sala não permite.
 */
export function SemestersPanel() {
  const aviso = useAvisoSemestre();
  const semestres = useSemestres();
  const dias = useDiasSemAula();

  const trabalho = semestres.find((s) => s.codigo === SEMESTRE_DE_TRABALHO);
  const [edicao, setEdicao] = useState<Edicao>(null);
  const [par, setPar] = useState<Par>(null);
  const [confirmacao, setConfirmacao] = useState<Confirmacao>(null);
  const [preparo, setPreparo] = useState<Preparo>(null);
  const [importando, setImportando] = useState(false);
  const [marcando, setMarcando] = useState(false);

  const diasDoTrabalho = trabalho
    ? dias.filter((d) => d.data >= trabalho.inicio && d.data <= trabalho.fim)
    : dias;

  return (
    <>
      {aviso ? (
        <div role="status" className="mb-4">
          <Notice tom="ok" titulo="O cadastro de semestres gravou.">
            {aviso}
          </Notice>
        </div>
      ) : null}

      <div className="flex flex-wrap items-start justify-between gap-5">
        <div className="flex flex-col">
          <h1 className="flex items-center gap-2 text-[24px] leading-[30px] font-semibold tracking-[-0.24px] text-foreground">
            Semestres e ano letivo
            <InfoNote
              assunto="ano letivo"
              texto={explicacoesSemestres.anoLetivo}
            />
          </h1>
          <p className="max-w-[640px] pt-1 text-sm text-muted-foreground">
            Consulte os semestres e o calendário do semestre de trabalho.
          </p>
        </div>

        <Button type="button" onClick={() => setEdicao({ modo: "criar" })}>
          <Plus />
          Criar semestre
        </Button>
      </div>

      <SectionCard>
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead className="w-[12%]">Semestre</TableHead>
              <TableHead className="w-[14%]">Início</TableHead>
              <TableHead className="w-[14%]">Fim</TableHead>
              <TableHead className="w-[20%]">Ano letivo do técnico</TableHead>
              <TableHead className="w-[16%]">Situação</TableHead>
              <TableHead className="w-[250px]">
                <span className="sr-only">Ações</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {semestres.map((s) => {
              const bloqueio = motivoNaoExcluir(s);
              return (
                <TableRow key={s.codigo}>
                  <TableCell className="font-semibold">{s.codigo}</TableCell>
                  <TableCell>{rotuloData(s.inicio)}</TableCell>
                  <TableCell>{rotuloData(s.fim)}</TableCell>
                  <TableCell>
                    {s.ano ? (
                      <span className="text-[13px]">{s.ano}</span>
                    ) : (
                      <StatusChip tom="atencao">
                        Sem ano letivo do técnico
                      </StatusChip>
                    )}{" "}
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() =>
                        s.ano
                          ? desfazerAnoLetivo(s.codigo)
                          : setPar({ semestre: s })
                      }
                    >
                      {s.ano ? "Desfazer" : "Definir"}
                    </Button>
                  </TableCell>
                  <TableCell>
                    <StatusChip
                      tom={
                        s.codigo === SEMESTRE_DE_TRABALHO
                          ? "ok"
                          : s.situacao === "Em preparação"
                            ? "info"
                            : "neutro"
                      }
                    >
                      {s.situacao}
                    </StatusChip>
                  </TableCell>
                  <TableCell>
                    <div className="flex gap-1">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() =>
                          setEdicao({ modo: "editar", semestre: s })
                        }
                      >
                        Editar
                      </Button>
                      <Button
                        type="button"
                        variant="destructive"
                        size="sm"
                        disabled={Boolean(bloqueio)}
                        title={bloqueio || undefined}
                        onClick={() => setConfirmacao({ semestre: s })}
                      >
                        Excluir
                      </Button>
                      {s.situacao === "Em preparação" ? (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => setPreparo({ semestre: s })}
                        >
                          {s.heranca ? "Rever preparação" : "Preparar"}
                        </Button>
                      ) : null}
                      {s.heranca ? <HerancaChip heranca={s.heranca} /> : null}
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </SectionCard>

      <SectionCard>
        <SectionTitle
          titulo={`Dias sem aula de ${trabalho?.codigo ?? SEMESTRE_DE_TRABALHO}`}
          info={{
            assunto: "dia sem aula",
            texto: explicacoesSemestres.diaSemAula,
          }}
          acao={
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setImportando(true)}
              >
                <Upload />
                Importar dias sem aula
              </Button>
              <Button type="button" size="sm" onClick={() => setMarcando(true)}>
                <Plus />
                Marcar dia sem aula
              </Button>
            </div>
          }
        />

        {diasDoTrabalho.length === 0 ? (
          <p className="px-6 pb-5 text-sm text-muted-foreground">
            Nenhum dia sem aula cadastrado neste semestre.
          </p>
        ) : (
          <Table>
            <TableBody>
              {diasDoTrabalho.map((d) => (
                <TableRow key={d.data}>
                  <TableCell className="w-[16%] font-mono text-[13px]">
                    {rotuloData(d.data)}
                  </TableCell>
                  <TableCell className="w-[18%]">{diaCurto(d.data)}</TableCell>
                  <TableCell>{d.motivo}</TableCell>
                  <TableCell className="w-[120px] text-right">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => desmarcarDiaSemAula(d.data)}
                    >
                      Desmarcar
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </SectionCard>

      {edicao ? (
        <SemesterDialog edicao={edicao} onFechar={() => setEdicao(null)} />
      ) : null}
      {par ? (
        <PairDialog semestre={par.semestre} onFechar={() => setPar(null)} />
      ) : null}
      {confirmacao ? (
        <DeleteDialog
          semestre={confirmacao.semestre}
          onFechar={() => setConfirmacao(null)}
        />
      ) : null}
      {preparo ? (
        <PreparationDialog
          destino={preparo.semestre}
          origem={semestreAnterior(preparo.semestre.codigo, semestres)}
          mesmoAnoLetivo={preparo.semestre.ano !== null}
          onFechar={() => setPreparo(null)}
        />
      ) : null}
      {importando ? (
        <ImportDialog
          cfg={configDiasSemAula()}
          onFechar={() => setImportando(false)}
          onGravado={() => setImportando(false)}
        />
      ) : null}
      {marcando ? (
        <DiaSemAulaDialog onFechar={() => setMarcando(false)} />
      ) : null}
    </>
  );
}

/**
 * Marcar um dia sem aula: a data e o motivo. A recusa da regra aparece na própria
 * janela — "a sala fica livre" só faz sentido depois que o dia existe.
 */
function DiaSemAulaDialog({ onFechar }: { onFechar: () => void }) {
  const [data, setData] = useState("");
  const [motivo, setMotivo] = useState("");
  const [recusa, setRecusa] = useState<string | null>(null);

  return (
    <Dialog open onOpenChange={(aberto) => !aberto && onFechar()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Marcar dia sem aula</DialogTitle>
          <DialogDescription>
            Na data, a sala fica livre para reserva e a grade regular não
            acontece.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="grid gap-1.5">
            <Label htmlFor="novo-dia-data">Data</Label>
            <Input
              id="novo-dia-data"
              type="date"
              value={data}
              onChange={(e) => setData(e.target.value)}
            />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="novo-dia-motivo">Motivo</Label>
            <Input
              id="novo-dia-motivo"
              value={motivo}
              onChange={(e) => setMotivo(e.target.value)}
              placeholder="Ex.: Feriado municipal"
            />
          </div>
        </div>

        {recusa ? (
          <Notice tom="atencao" titulo="O dia não foi marcado.">
            {recusa}
          </Notice>
        ) : null}

        <DialogFooter>
          <Button type="button" variant="outline" onClick={onFechar}>
            Cancelar
          </Button>
          <Button
            type="button"
            onClick={() => {
              const resultado = marcarDiaSemAula(data, motivo);
              if (!resultado.ok) {
                setRecusa(resultado.motivo);
                return;
              }
              onFechar();
            }}
          >
            Marcar dia sem aula
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function SemesterDialog({
  edicao,
  onFechar,
}: {
  edicao: NonNullable<Edicao>;
  onFechar: () => void;
}) {
  const semestres = useSemestres();
  const criando = edicao.modo === "criar";
  const atual = criando ? null : edicao.semestre;

  return (
    <EntityDialog
      titulo={criando ? "Criar semestre" : `Editar semestre ${atual!.codigo}`}
      descricao="O código não muda depois: ele é o que aparece em cada tela."
      botao={criando ? "Criar semestre" : "Salvar alterações"}
      campos={[
        {
          id: "codigo",
          rotulo: "Semestre",
          valor: atual?.codigo ?? "",
          bloqueado: !criando,
          dica: "2027.1",
          ajuda: creatingHint(criando),
        },
        {
          id: "inicio",
          rotulo: "Data de início",
          valor: atual?.inicio ?? "",
          dica: "aaaa-mm-dd",
        },
        {
          id: "fim",
          rotulo: "Data de término",
          valor: atual?.fim ?? "",
          dica: "aaaa-mm-dd",
        },
        ...(criando
          ? [
              {
                id: "par",
                rotulo: "Ano letivo do técnico com",
                tipo: "select" as const,
                opcional: true,
                opcoes: [
                  { valor: "", rotulo: "Definir depois" },
                  ...semestres
                    .filter((p) => !p.ano)
                    .map((p) => ({ valor: p.codigo, rotulo: p.codigo })),
                ],
              },
            ]
          : []),
      ]}
      onSalvar={(v) => {
        const resultado = criando
          ? criarSemestre({
              codigo: v.codigo,
              inicio: v.inicio,
              fim: v.fim,
              par: v.par || undefined,
            })
          : alterarSemestre(atual!.codigo, { inicio: v.inicio, fim: v.fim });
        return resultado.ok ? null : resultado.motivo;
      }}
      onFechar={onFechar}
    >
      {criando && semestres.length ? (
        <p className="text-[12.5px] text-muted-foreground">
          O semestre entra como “Em preparação”. Ele vira semestre de trabalho
          quando o atual terminar.
        </p>
      ) : null}
    </EntityDialog>
  );
}

function creatingHint(criando: boolean): string {
  return criando ? "Quatro dígitos, ponto e 1 ou 2." : "O código não muda.";
}

function PairDialog({
  semestre,
  onFechar,
}: {
  semestre: Semestre;
  onFechar: () => void;
}) {
  const semestres = useSemestres();
  const opcoes = paresDisponiveis(semestre.codigo, semestres).map((s) => ({
    valor: s.codigo,
    rotulo: s.codigo,
  }));

  if (!opcoes.length) {
    return (
      <Dialog open onOpenChange={(aberto) => !aberto && onFechar()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              Definir ano letivo do técnico · {semestre.codigo}
            </DialogTitle>
            <DialogDescription>
              Para definir o ano letivo do técnico, cadastre antes o semestre
              anterior ou o seguinte, ainda sem ano letivo.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" onClick={onFechar}>
              Fechar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    );
  }

  return (
    <EntityDialog
      titulo={`Definir ano letivo do técnico · ${semestre.codigo}`}
      descricao="Os dois semestres passam a dividir a sala de referência das turmas do técnico."
      botao="Definir ano letivo"
      campos={[
        {
          id: "outro",
          rotulo: "Outro semestre do ano letivo",
          tipo: "select",
          dica: "Escolha o semestre",
          opcoes,
        },
      ]}
      onSalvar={(v) => {
        const resultado = vincularAnoLetivo(semestre.codigo, v.outro);
        return resultado.ok ? null : resultado.motivo;
      }}
      onFechar={onFechar}
    />
  );
}

function DeleteDialog({
  semestre,
  onFechar,
}: {
  semestre: Semestre;
  onFechar: () => void;
}) {
  const [erro, setErro] = useState<string | null>(null);
  return (
    <Dialog open onOpenChange={(aberto) => !aberto && onFechar()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Excluir semestre {semestre.codigo}?</DialogTitle>
          <DialogDescription>
            {explicacoesSemestres.exclusao}
            {semestre.ano
              ? " O outro semestre fica sem ano letivo do técnico."
              : ""}
          </DialogDescription>
        </DialogHeader>
        {erro ? (
          <Notice tom="critico" titulo="O semestre não foi excluído.">
            {erro}
          </Notice>
        ) : null}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onFechar}>
            Cancelar
          </Button>
          <Button
            type="button"
            variant="destructive"
            onClick={() => {
              const resultado = excluirSemestre(semestre.codigo);
              if (!resultado.ok) {
                setErro(resultado.motivo);
                return;
              }
              onFechar();
            }}
          >
            Excluir semestre
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
