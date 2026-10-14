import { Link } from 'react-router-dom';
import { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

interface NavigationLinkProps {
  href: string;
  icon: LucideIcon;
  label: string;
  isActive?: boolean;
  onClick?: () => void;
  /** When true, only label is shown (used for desktop navbar). */
  textOnly?: boolean;
}

export function NavigationLink({ href, icon: Icon, label, isActive = false, onClick, textOnly = false }: NavigationLinkProps) {
  if (textOnly) {
    return (
      <Link
        to={href}
        onClick={onClick}
        className={cn(
          "px-3 py-2 rounded-lg transition-colors text-sm font-medium",
          isActive
            ? "text-primary bg-primary/10"
            : "text-muted-foreground hover:text-foreground hover:bg-accent/50"
        )}
      >
        {label}
      </Link>
    );
  }
  return (
    <Link
      to={href}
      onClick={onClick}
      className={cn(
        "flex flex-col items-center justify-center min-w-0 space-y-1 px-1 py-2 rounded-lg transition-colors text-[10px] sm:text-xs font-medium",
        isActive
          ? "text-primary bg-primary/10"
          : "text-muted-foreground hover:text-foreground hover:bg-accent/50"
      )}
    >
      <Icon className="h-5 w-5" />
      <span className="max-w-full truncate">{label}</span>
    </Link>
  );
}