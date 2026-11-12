import type { Metadata } from "next";
import { Open_Sans, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import { cn } from "@/lib/utils";


const openSans = Open_Sans({ subsets: ["latin"], variable: "--font-open-sans" });
const jetbrainsMono = JetBrains_Mono({ subsets: ["latin"], variable: "--font-jetbrains-mono" });

export const metadata: Metadata = {
  title: {
    default: "Sistema de Salas D.A.A",
    template: "%s · Sistema de Salas D.A.A",
  },
  description:
    "Mapeamento, alocação e reserva das salas do IFAL Campus Maceió.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="pt-BR"
      className={cn("h-full", "antialiased", openSans.variable, jetbrainsMono.variable, "font-sans")}
    >
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
