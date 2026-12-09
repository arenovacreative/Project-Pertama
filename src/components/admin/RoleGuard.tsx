import type { ReactNode } from 'react';
import { ShieldAlert } from 'lucide-react';
import { hasPermission } from '../../lib/rbac';
import type { AdminPermission, AppUser } from '../../types/database';

interface RoleGuardProps {
  currentUser: AppUser | null;
  permission: AdminPermission;
  children: ReactNode;
}

export function RoleGuard({ currentUser, permission, children }: RoleGuardProps) {
  if (!hasPermission(currentUser, permission)) {
    return (
      <div className="bg-white rounded-2xl border border-red-200 p-8 text-center space-y-3 max-w-lg mx-auto my-8">
        <div className="w-12 h-12 rounded-2xl bg-red-100 text-red-600 flex items-center justify-center mx-auto">
          <ShieldAlert className="w-6 h-6" />
        </div>
        <h2 className="text-lg font-extrabold text-stone-900">Akses Ditolak (403)</h2>
        <p className="text-sm text-stone-600">
          Role Anda (<strong>{currentUser?.role || 'Tidak dikenal'}</strong>) tidak memiliki izin
          untuk mengakses halaman ini.
        </p>
      </div>
    );
  }

  return <>{children}</>;
}
