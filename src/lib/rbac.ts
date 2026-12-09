import type { AdminPermission, AppUser, UserRole } from '../types/database';

export const ROLE_PERMISSIONS: Record<UserRole, readonly AdminPermission[]> = {
  SUPER_ADMIN: ['QUEUE', 'POS', 'SHIFT', 'CATALOG', 'REPORTS', 'SETTINGS', 'AUDIT_LOGS', 'USERS'],
  OWNER: ['QUEUE', 'POS', 'SHIFT', 'CATALOG', 'REPORTS', 'SETTINGS'],
  KASIR: ['QUEUE', 'POS', 'SHIFT'],
};

export function hasPermission(user: Pick<AppUser, 'role' | 'is_active'> | null, permission: AdminPermission): boolean {
  if (!user || !user.is_active) return false;
  return ROLE_PERMISSIONS[user.role].includes(permission);
}

export function getRoleLabel(role: UserRole): string {
  switch (role) {
    case 'SUPER_ADMIN':
      return 'Super Admin';
    case 'OWNER':
      return 'Owner';
    case 'KASIR':
      return 'Kasir';
  }
}

export function canManageUsers(user: Pick<AppUser, 'role' | 'is_active'> | null): boolean {
  return Boolean(user && user.is_active && user.role === 'SUPER_ADMIN');
}

export function canModifyOrDeleteTargetUser(
  actor: Pick<AppUser, 'id' | 'role' | 'is_active'> | null,
  target: Pick<AppUser, 'id' | 'role'>
): { allowed: boolean; reason?: string } {
  if (!actor || !actor.is_active || actor.role !== 'SUPER_ADMIN') {
    return { allowed: false, reason: 'Hanya Super Admin yang dapat mengelola akun.' };
  }
  if (target.role === 'SUPER_ADMIN') {
    return { allowed: false, reason: 'Akun Super Admin dilindungi dan tidak dapat dihapus atau diturunkan.' };
  }
  return { allowed: true };
}
