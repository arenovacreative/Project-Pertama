import { describe, expect, it } from 'vitest';
import { canManageUsers, canModifyOrDeleteTargetUser, hasPermission } from './rbac';

describe('RBAC permissions & hierarchy', () => {
  const superAdmin = { id: '1', role: 'SUPER_ADMIN' as const, is_active: true };
  const owner = { id: '2', role: 'OWNER' as const, is_active: true };
  const kasir = { id: '3', role: 'KASIR' as const, is_active: true };
  const suspendedAdmin = { id: '4', role: 'SUPER_ADMIN' as const, is_active: false };

  it('grants SUPER_ADMIN full access including USERS and AUDIT_LOGS', () => {
    expect(hasPermission(superAdmin, 'USERS')).toBe(true);
    expect(hasPermission(superAdmin, 'AUDIT_LOGS')).toBe(true);
    expect(hasPermission(superAdmin, 'REPORTS')).toBe(true);
    expect(hasPermission(superAdmin, 'SETTINGS')).toBe(true);
    expect(canManageUsers(superAdmin)).toBe(true);
  });

  it('allows OWNER to access reports, catalog, settings, POS, but blocks USERS & AUDIT_LOGS', () => {
    expect(hasPermission(owner, 'REPORTS')).toBe(true);
    expect(hasPermission(owner, 'CATALOG')).toBe(true);
    expect(hasPermission(owner, 'SETTINGS')).toBe(true);
    expect(hasPermission(owner, 'USERS')).toBe(false);
    expect(hasPermission(owner, 'AUDIT_LOGS')).toBe(false);
    expect(canManageUsers(owner)).toBe(false);
  });

  it('restricts KASIR to QUEUE, POS, and SHIFT only', () => {
    expect(hasPermission(kasir, 'QUEUE')).toBe(true);
    expect(hasPermission(kasir, 'POS')).toBe(true);
    expect(hasPermission(kasir, 'SHIFT')).toBe(true);
    expect(hasPermission(kasir, 'CATALOG')).toBe(false);
    expect(hasPermission(kasir, 'REPORTS')).toBe(false);
    expect(hasPermission(kasir, 'SETTINGS')).toBe(false);
    expect(hasPermission(kasir, 'USERS')).toBe(false);
  });

  it('blocks suspended users from all permissions', () => {
    expect(hasPermission(suspendedAdmin, 'QUEUE')).toBe(false);
    expect(hasPermission(suspendedAdmin, 'USERS')).toBe(false);
    expect(canManageUsers(suspendedAdmin)).toBe(false);
  });

  it('protects SUPER_ADMIN from being modified/deleted and blocks OWNER/KASIR from user mutations', () => {
    expect(canModifyOrDeleteTargetUser(owner, kasir).allowed).toBe(false);
    expect(canModifyOrDeleteTargetUser(kasir, owner).allowed).toBe(false);
    expect(canModifyOrDeleteTargetUser(superAdmin, superAdmin).allowed).toBe(false);
    expect(canModifyOrDeleteTargetUser(superAdmin, owner).allowed).toBe(true);
    expect(canModifyOrDeleteTargetUser(superAdmin, kasir).allowed).toBe(true);
  });
});
