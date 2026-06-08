import { ChevronDown } from "lucide-react";
import { useState, type ReactNode } from "react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

interface CollapsibleCardProps {
  /** What goes inside the `<CardTitle>` row — icon + label + status badges. */
  title: ReactNode;
  /** Optional right-aligned controls (e.g. quick toggles). Rendered next
   *  to the chevron so they don't interfere with the click-to-toggle area. */
  actions?: ReactNode;
  /** Whether the card is open on first render. Defaults to closed so
   *  the Settings page stays compact and users scan headers first. */
  defaultOpen?: boolean;
  /** A persistence key — when set, open/closed state is stored under
   *  ``hotelos-card-${storageKey}`` in localStorage so refreshes don't
   *  collapse what the user just opened. */
  storageKey?: string;
  children: ReactNode;
}

/** Card that toggles its body open/closed when the header is clicked.
 *  The header keeps the same look as a normal Card — only a chevron is
 *  added so users immediately see it's expandable. */
export function CollapsibleCard({
  title,
  actions,
  defaultOpen = false,
  storageKey,
  children,
}: CollapsibleCardProps) {
  const persistKey = storageKey ? `hotelos-card-${storageKey}` : null;

  const [open, setOpen] = useState<boolean>(() => {
    if (persistKey && typeof window !== "undefined") {
      const stored = window.localStorage.getItem(persistKey);
      if (stored === "open") return true;
      if (stored === "closed") return false;
    }
    return defaultOpen;
  });

  const toggle = () =>
    setOpen((prev) => {
      const next = !prev;
      if (persistKey) {
        window.localStorage.setItem(persistKey, next ? "open" : "closed");
      }
      return next;
    });

  return (
    <Card>
      <CardHeader
        onClick={toggle}
        role="button"
        tabIndex={0}
        aria-expanded={open}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            toggle();
          }
        }}
        className="flex cursor-pointer select-none flex-row items-center justify-between gap-2 space-y-0 hover:bg-accent/30"
      >
        <CardTitle className="flex items-center gap-2 text-base">
          {title}
        </CardTitle>
        <div className="flex items-center gap-2">
          {actions && (
            // The actions slot lives in the header but mustn't trigger
            // the collapse — stop the click before it reaches the parent.
            <div onClick={(e) => e.stopPropagation()}>{actions}</div>
          )}
          <ChevronDown
            className={cn(
              "h-4 w-4 text-muted-foreground transition-transform",
              open && "rotate-180",
            )}
          />
        </div>
      </CardHeader>
      {open && <CardContent className="space-y-3">{children}</CardContent>}
    </Card>
  );
}
