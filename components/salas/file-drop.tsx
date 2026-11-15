"use client";

import { Upload } from "lucide-react";
import { useId } from "react";
import { cn } from "cn";

import { Button } from "@/components/ui/button";

export function FileDrop({
  rotulo,
  dica,
  aceito = ".csv,text/csv",
  onArquivo,
  className,
}: {

  rotulo: string;

  dica: string;
  aceito?: string;
  onArquivo: (arquivo: File | undefined) => void;
  className?: string;
}) {
  const id = useId();

  return (
    <div
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        onArquivo(e.dataTransfer.files[0]);
      }}
      className={cn(
        "grid place-items-center gap-2.5 rounded-[14px] border-2 border-dashed border-[#A9D3B2] bg-success-bg px-6 py-9 text-center",
        className,
      )}
    >
      <Upload className="size-10 text-ring" aria-hidden />
      <b className="text-[16px] font-semibold text-foreground">{rotulo}</b>
      <span className="text-sm text-muted-foreground">ou</span>
      <Button type="button" asChild>
        <label htmlFor={id} className="cursor-pointer">
          Escolher arquivo
          <input
            id={id}
            type="file"
            accept={aceito}
            className="sr-only"
            onChange={(e) => onArquivo(e.target.files?.[0])}
          />
        </label>
      </Button>
      <span className="text-[12.5px] text-muted-foreground">{dica}</span>
    </div>
  );
}
