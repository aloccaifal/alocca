import { TooltipProvider } from "@/components/ui/tooltip";

import { SemestersPanel } from "@/components/salas/semesters/semesters-panel";

export default function SemestresPage() {
  return (
    <TooltipProvider>
      <SemestersPanel />
    </TooltipProvider>
  );
}
