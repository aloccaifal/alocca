import Image from "next/image"

import { cn } from "cn"

export function BrandLockup({ className }: { className?: string }) {
  return (
    <Image
      src="/brand/logo.svg"
      alt="Alocca · D.A.A · IFAL Campus Maceió"
      width={805}
      height={205}
      priority
      unoptimized
      className={cn("h-auto w-full max-w-[190px]", className)}
    />
  )
}
