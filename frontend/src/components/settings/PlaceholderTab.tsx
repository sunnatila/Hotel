import type { LucideIcon } from "lucide-react";
import { Wrench } from "lucide-react";

import { Card, CardContent } from "@/components/ui/card";

interface PlaceholderTabProps {
  title: string;
  description: string;
  icon?: LucideIcon;
}

/** Stub for tabs whose backend is not yet wired up. */
export function PlaceholderTab({
  title,
  description,
  icon: Icon = Wrench,
}: PlaceholderTabProps) {
  return (
    <Card>
      <CardContent className="flex flex-col items-center justify-center py-16 text-center">
        <Icon className="h-10 w-10 text-muted-foreground" />
        <p className="mt-4 text-base font-semibold">{title}</p>
        <p className="mt-1 max-w-md text-sm text-muted-foreground">
          {description}
        </p>
      </CardContent>
    </Card>
  );
}
