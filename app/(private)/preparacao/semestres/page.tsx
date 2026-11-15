import { TooltipProvider } from "@/components/ui/tooltip";

import { SemestersPanel } from "@/components/salas/semesters/semesters-panel";

export default function SemestresPage() {
  return (
    <div className="flex flex-1 flex-col gap-5 px-7 py-6">
      <TooltipProvider>
        <SemestersPanel />
      </TooltipProvider>
    </div>
  );
}
