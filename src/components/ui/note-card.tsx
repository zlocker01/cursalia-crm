import type React from "react";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import type { ReactNode } from "react";

interface NoteCardProps {
  title: string;
  content: React.ReactNode;
  className?: string;
  highlight?: boolean;
  icon?: ReactNode;
}

export function NoteCard({
  title,
  content,
  className,
  highlight = false,
  icon,
}: NoteCardProps) {
  return (
    <Card
      className={cn(
        "p-4 rounded-lg transition-all duration-300 ease-in-out",
        highlight
          ? "bg-primary/10 border-l-4 border-primary"
          : "bg-muted/40",
        className,
      )}
    >
      <h3
        className={cn(
          "text-lg font-semibold mb-2 flex items-center gap-2",
          highlight
            ? "text-primary"
            : "text-foreground",
        )}
      >
        {icon}
        {title}
      </h3>
      <div className="ml-2 text-muted-foreground">{content}</div>
    </Card>
  );
}
