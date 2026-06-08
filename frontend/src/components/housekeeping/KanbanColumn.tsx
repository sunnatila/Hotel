import { useDroppable } from "@dnd-kit/core";
import { ChevronDown } from "lucide-react";
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

interface KanbanColumnProps {
  id: string;
  title: string;
  count: number;
  /** Top-border accent colour class. */
  accentBorder: string;
  /** Count-badge colour classes. */
  accentBadge: string;
  collapsed: boolean;
  onToggle: () => void;
  children: ReactNode;
}

/** A droppable Kanban column with a collapsible (on mobile) header. */
export function KanbanColumn({
  id,
  title,
  count,
  accentBorder,
  accentBadge,
  collapsed,
  onToggle,
  children,
}: KanbanColumnProps) {
  const { setNodeRef, isOver } = useDroppable({ id });

  return (
    <div className="flex flex-col rounded-lg border bg-muted/30">
      <button
        type="button"
        onClick={onToggle}
        className={cn(
          "flex items-center justify-between border-t-4 px-4 py-3",
          accentBorder,
        )}
      >
        <span className="flex items-center gap-2 font-semibold">
          {title}
          <span
            className={cn(
              "rounded-full px-2 py-0.5 text-xs font-semibold",
              accentBadge,
            )}
          >
            {count}
          </span>
        </span>
        <ChevronDown
          className={cn(
            "h-4 w-4 text-muted-foreground transition-transform lg:hidden",
            collapsed && "-rotate-90",
          )}
        />
      </button>
      <div
        ref={setNodeRef}
        className={cn(
          "min-h-[140px] flex-1 space-y-2 p-3 transition-colors",
          isOver && "bg-info-50",
          collapsed && "hidden lg:block",
        )}
      >
        {children}
      </div>
    </div>
  );
}
