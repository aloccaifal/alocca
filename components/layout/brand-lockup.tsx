import Image from "next/image"

import { cn } from "cn"

export function BrandLockup({ className }: { className?: string }) {
  return (
    <Image
      src="/marca/logo.svg"
      alt="Aloca · D.A.A · IFAL Campus Maceió"
      width={712}
      height={205}
      priority
      unoptimized
      className={cn("h-auto w-full max-w-[168px]", className)}
    />
  )
}
