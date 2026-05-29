import type React from "react";
import Link from "next/link";
import { cn } from "@/lib/utils";
import type { ReactNode } from "react";

interface LinkButtonProps {
  href: string;
  label: string;
  icon?: ReactNode;
  className?: string;
}

export const LinkButton: React.FC<LinkButtonProps> = ({
  href,
  label,
  icon,
  className,
}) => {
  return (
    <Link
      href={href}
      className={cn(
        "w-full flex items-center justify-center gap-2 bg-primary text-primary-foreground py-2 px-4 rounded-md shadow-luxury hover:bg-primary/90 transition-colors",
        className,
      )}
    >
      {icon}
      <span>{label}</span>
    </Link>
  );
};
