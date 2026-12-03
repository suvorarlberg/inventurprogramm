import React from 'react';
import { ShieldCheck, User } from 'lucide-react';
import type { AccountRole } from '../../types';

const ROLES: Record<AccountRole, { label: string; icon: typeof User; className: string }> = {
  admin: { label: 'Admin', icon: ShieldCheck, className: 'border-accent-500 text-fg' },
  mitglied: { label: 'Mitglied', icon: User, className: 'border-control text-fg' },
};

/** Rolle mit Symbol und Text, wie in SiP. Nie nur an der Farbe erkennbar. */
export const RoleBadge: React.FC<{ role?: AccountRole }> = ({ role = 'mitglied' }) => {
  const { label, icon: Icon, className } = ROLES[role];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border-2 px-2 py-0.5 text-sm font-semibold whitespace-nowrap ${className}`}
    >
      <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
};
