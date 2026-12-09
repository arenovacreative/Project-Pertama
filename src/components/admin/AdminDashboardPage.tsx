import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import type { Session } from '@supabase/supabase-js';
import {
  BarChart3,
  ClipboardList,
  Clock,
  ExternalLink,
  Loader2,
  LogOut,
  Package,
  Settings,
  ShieldAlert,
  ShoppingCart,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { getRoleLabel, hasPermission } from '../../lib/rbac';
import { playNewOrderChime } from '../../lib/sound';
import { DEFAULT_OUTLET_SLUG, isSupabaseConfigured, supabase } from '../../lib/supabase';
import type {
  ActivityLog,
  AdminPermission,
  AppUser,
  Category,
  Coupon,
  Order,
  Outlet,
  OutletSettings,
  OutletStatus,
  Product,
  ProductOption,
  ProductOptionGroup,
  SupportReport,
} from '../../types/database';
import { SupabaseSetupGuard } from '../SupabaseSetupGuard';
import { AdminCatalogManager } from './AdminCatalogManager';
import { AdminLogin } from './AdminLogin';
import { AdminQueueBoard } from './AdminQueueBoard';
import { AdminReportsTab } from './AdminReportsTab';
import { AdminSettingsAndLogsTab } from './AdminSettingsAndLogsTab';
import { AdminShiftTab } from './AdminShiftTab';
import { AdminUsersManager } from './AdminUsersManager';
import { AdminWalkinPos } from './AdminWalkinPos';
import { RoleGuard } from './RoleGuard';

type AdminTab = 'QUEUE' | 'POS' | 'SHIFT' | 'CATALOG' | 'REPORTS' | 'SETTINGS' | 'USERS';

export function AdminDashboardPage() {
  const [session, setSession] = useState<Session | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [currentUser, setCurrentUser] = useState<AppUser | null>(null);
  const [authBlockReason, setAuthBlockReason] = useState<string | null>(null);

  const [outlet, setOutlet] = useState<Outlet | null>(null);
  const [settings, setSettings] = useState<OutletSettings | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [logs, setLogs] = useState<ActivityLog[]>([]);
  const [reports, setReports] = useState<SupportReport[]>([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<AdminTab>('QUEUE');
  const [soundEnabled, setSoundEnabled] = useState(true);

  useEffect(() => {
    if (!supabase) {
      setAuthReady(true);
      return;
    }
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setAuthReady(true);
    });
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      if (!nextSession) {
        setCurrentUser(null);
      }
    });
    return () => subscription.unsubscribe();
  }, []);

  const fetchAdminData = useCallback(async () => {
    if (!supabase || !session) return;
    try {
      // 1. Fetch RBAC user profile & check active status
      const { data: profileData, error: profileErr } = await supabase.rpc('rbac_get_my_profile');
      if (profileErr) {
        throw new Error(
          `Tabel/RPC RBAC belum siap (${profileErr.message}). Jalankan migrasi 002_rbac_users.sql di Supabase.`
        );
      }

      const profile = profileData as AppUser | null;
      if (!profile) {
        setAuthBlockReason('Akun Anda belum terdaftar di tabel RBAC users. Hubungi Super Admin.');
        setLoading(false);
        return;
      }

      if (!profile.is_active) {
        await supabase.auth.signOut();
        setAuthBlockReason('Akun Anda telah dinonaktifkan (Suspended) oleh Super Admin.');
        setLoading(false);
        return;
      }

      setAuthBlockReason(null);
      setCurrentUser(profile);

      const { data: outletRow, error: outletErr } = await supabase
        .from('outlets')
        .select('*')
        .eq('slug', DEFAULT_OUTLET_SLUG)
        .single();

      if (outletErr || !outletRow) {
        throw new Error(outletErr?.message || 'Outlet tidak ditemukan.');
      }

      const [
        settingsRes,
        catsRes,
        prodsRes,
        groupsRes,
        optsRes,
        couponsRes,
        ordersRes,
        logsRes,
        reportsRes,
      ] = await Promise.all([
        supabase.from('outlet_settings').select('*').eq('outlet_id', outletRow.id).single(),
        supabase.from('categories').select('*').eq('outlet_id', outletRow.id).order('sort_order'),
        supabase.from('products').select('*').eq('outlet_id', outletRow.id).order('sort_order'),
        supabase.from('product_option_groups').select('*').eq('outlet_id', outletRow.id).order('sort_order'),
        supabase.from('product_options').select('*').eq('outlet_id', outletRow.id).order('sort_order'),
        supabase.from('coupons').select('*').eq('outlet_id', outletRow.id).order('created_at', { ascending: false }),
        supabase
          .from('orders')
          .select('*, order_items(*)')
          .eq('outlet_id', outletRow.id)
          .order('created_at', { ascending: false })
          .limit(300),
        hasPermission(profile, 'AUDIT_LOGS')
          ? supabase
              .from('activity_logs')
              .select('*')
              .eq('outlet_id', outletRow.id)
              .order('created_at', { ascending: false })
              .limit(100)
          : Promise.resolve({ data: [] }),
        supabase
          .from('support_reports')
          .select('*')
          .eq('outlet_id', outletRow.id)
          .order('created_at', { ascending: false }),
      ]);

      const optsMap = new Map<string, ProductOption[]>();
      for (const o of (optsRes.data || []) as ProductOption[]) {
        const list = optsMap.get(o.group_id) || [];
        list.push(o);
        optsMap.set(o.group_id, list);
      }

      const groupsMap = new Map<string, ProductOptionGroup[]>();
      for (const g of (groupsRes.data || []) as ProductOptionGroup[]) {
        const list = groupsMap.get(g.product_id) || [];
        list.push({ ...g, options: optsMap.get(g.id) || [] });
        groupsMap.set(g.product_id, list);
      }

      const enrichedProds = ((prodsRes.data || []) as Product[]).map((p) => ({
        ...p,
        option_groups: groupsMap.get(p.id) || [],
      }));

      setOutlet(outletRow as Outlet);
      setSettings(settingsRes.data as OutletSettings);
      setCategories((catsRes.data || []) as Category[]);
      setProducts(enrichedProds);
      setCoupons((couponsRes.data || []) as Coupon[]);
      setOrders((ordersRes.data || []) as Order[]);
      setLogs((logsRes.data || []) as ActivityLog[]);
      setReports((reportsRes.data || []) as SupportReport[]);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat dashboard.');
    } finally {
      setLoading(false);
    }
  }, [session]);

  useEffect(() => {
    if (session) {
      fetchAdminData();
    }
  }, [session, fetchAdminData]);

  // Realtime subscription for incoming orders & status updates
  useEffect(() => {
    if (!supabase || !outlet?.id || !session) return;
    const channel = supabase
      .channel(`admin-pos-${outlet.id}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'orders', filter: `outlet_id=eq.${outlet.id}` },
        () => {
          if (soundEnabled) playNewOrderChime();
          fetchAdminData();
        }
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'orders', filter: `outlet_id=eq.${outlet.id}` },
        () => {
          fetchAdminData();
        }
      )
      .subscribe();

    return () => {
      supabase?.removeChannel(channel);
    };
  }, [outlet?.id, session, soundEnabled, fetchAdminData]);

  const handleOutletStatusChange = async (nextStatus: OutletStatus) => {
    if (!supabase || !outlet || !settings || !hasPermission(currentUser, 'SETTINGS')) return;
    await supabase
      .from('outlet_settings')
      .update({ status: nextStatus })
      .eq('outlet_id', outlet.id);

    await supabase.from('activity_logs').insert({
      outlet_id: outlet.id,
      actor_email: currentUser?.email || session?.user.email || 'admin',
      action: 'CHANGE_OUTLET_STATUS',
      entity_type: 'outlet_settings',
      entity_id: settings.id,
      details: { from: settings.status, to: nextStatus },
    });

    setSettings({ ...settings, status: nextStatus });
  };

  const allowedTabs = useMemo(() => {
    const allTabs: Array<{
      id: AdminTab;
      label: string;
      permission: AdminPermission;
      icon: typeof ClipboardList;
    }> = [
      { id: 'QUEUE', label: 'Antrian Live', permission: 'QUEUE', icon: ClipboardList },
      { id: 'POS', label: 'POS Walk-In', permission: 'POS', icon: ShoppingCart },
      { id: 'SHIFT', label: 'Shift & Riwayat', permission: 'SHIFT', icon: Clock },
      { id: 'CATALOG', label: 'Katalog & Kupon', permission: 'CATALOG', icon: Package },
      { id: 'REPORTS', label: 'Laporan Penjualan', permission: 'REPORTS', icon: BarChart3 },
      { id: 'SETTINGS', label: 'Pengaturan & Log', permission: 'SETTINGS', icon: Settings },
      { id: 'USERS', label: 'Manajemen Akun', permission: 'USERS', icon: Users },
    ];
    return allTabs.filter((t) => hasPermission(currentUser, t.permission));
  }, [currentUser]);

  if (!isSupabaseConfigured) {
    return <SupabaseSetupGuard />;
  }

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-amber-600" />
      </div>
    );
  }

  if (authBlockReason) {
    return (
      <div className="min-h-screen bg-stone-950 flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white rounded-2xl p-6 text-center space-y-4 shadow-2xl">
          <ShieldAlert className="w-12 h-12 text-red-600 mx-auto" />
          <h1 className="text-lg font-extrabold text-stone-900">Akses Akun Ditolak</h1>
          <p className="text-sm text-stone-600">{authBlockReason}</p>
          <button
            type="button"
            onClick={() => {
              setAuthBlockReason(null);
              supabase?.auth.signOut();
            }}
            className="w-full min-h-[44px] rounded-xl bg-stone-900 text-white font-bold text-sm cursor-pointer"
          >
            Kembali ke Login
          </button>
        </div>
      </div>
    );
  }

  if (!session) {
    return <AdminLogin />;
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-stone-50">
        <Loader2 className="w-8 h-8 animate-spin text-amber-600" />
      </div>
    );
  }

  if (error || !outlet || !settings || !currentUser) {
    return <SupabaseSetupGuard errorMessage={error} />;
  }

  const actorEmail = currentUser.email;

  return (
    <div className="min-h-screen bg-stone-100 flex flex-col">
      {/* Top Bar */}
      <header className="bg-stone-900 text-white no-print">
        <div className="max-w-7xl mx-auto px-4 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-base sm:text-lg font-extrabold">{outlet.name} — Admin POS</h1>
              <span className="px-2.5 py-0.5 rounded-full bg-amber-500 text-stone-950 text-[11px] font-extrabold">
                {getRoleLabel(currentUser.role)}
              </span>
            </div>
            <p className="text-xs text-stone-400">
              {outlet.area} • {currentUser.name} ({actorEmail})
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* 1-Click Outlet Status Switcher (Owner & Super Admin Only) */}
            {hasPermission(currentUser, 'SETTINGS') && (
              <div className="flex rounded-xl bg-stone-800 p-1 gap-1">
                {(
                  [
                    { id: 'OPEN', label: 'BUKA', activeCls: 'bg-emerald-600 text-white' },
                    { id: 'PRE_ORDER', label: 'PRE-ORDER', activeCls: 'bg-amber-500 text-stone-950' },
                    { id: 'CLOSED', label: 'TUTUP', activeCls: 'bg-red-600 text-white' },
                  ] as const
                ).map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => handleOutletStatusChange(s.id)}
                    className={`min-h-[36px] px-3 rounded-lg text-xs font-extrabold transition cursor-pointer ${
                      settings.status === s.id
                        ? s.activeCls
                        : 'text-stone-400 hover:text-white'
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            )}

            <button
              type="button"
              onClick={() => setSoundEnabled((v) => !v)}
              title="Notifikasi Suara"
              className="min-w-[44px] min-h-[44px] rounded-xl bg-stone-800 hover:bg-stone-700 flex items-center justify-center cursor-pointer"
            >
              {soundEnabled ? (
                <Volume2 className="w-4 h-4 text-amber-400" />
              ) : (
                <VolumeX className="w-4 h-4 text-stone-500" />
              )}
            </button>

            <Link
              to="/"
              target="_blank"
              className="min-h-[44px] px-3 rounded-xl bg-stone-800 hover:bg-stone-700 text-xs font-bold inline-flex items-center gap-1.5"
            >
              <ExternalLink className="w-4 h-4" />
              Storefront
            </Link>

            <button
              type="button"
              onClick={() => supabase?.auth.signOut()}
              className="min-h-[44px] px-3 rounded-xl bg-red-600/20 hover:bg-red-600/30 text-red-300 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              Keluar
            </button>
          </div>
        </div>

        {/* Navigation Tabs (Filtered by RBAC) */}
        <div className="max-w-7xl mx-auto px-4 flex items-center gap-1 overflow-x-auto pb-2">
          {allowedTabs.map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`min-h-[44px] px-4 rounded-xl text-xs font-bold whitespace-nowrap inline-flex items-center gap-2 transition cursor-pointer ${
                  activeTab === tab.id
                    ? 'bg-amber-500 text-stone-950'
                    : 'text-stone-300 hover:bg-stone-800'
                }`}
              >
                <Icon className="w-4 h-4" />
                {tab.label}
              </button>
            );
          })}
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 py-5">
        {activeTab === 'QUEUE' && (
          <RoleGuard currentUser={currentUser} permission="QUEUE">
            <AdminQueueBoard
              outlet={outlet}
              orders={orders}
              actorEmail={actorEmail}
              onRefresh={fetchAdminData}
            />
          </RoleGuard>
        )}

        {activeTab === 'POS' && (
          <RoleGuard currentUser={currentUser} permission="POS">
            <AdminWalkinPos
              outlet={outlet}
              settings={settings}
              products={products}
              actorEmail={actorEmail}
              onOrderCreated={fetchAdminData}
            />
          </RoleGuard>
        )}

        {activeTab === 'SHIFT' && (
          <RoleGuard currentUser={currentUser} permission="SHIFT">
            <AdminShiftTab outlet={outlet} currentUser={currentUser} orders={orders} />
          </RoleGuard>
        )}

        {activeTab === 'CATALOG' && (
          <RoleGuard currentUser={currentUser} permission="CATALOG">
            <AdminCatalogManager
              outlet={outlet}
              categories={categories}
              products={products}
              coupons={coupons}
              actorEmail={actorEmail}
              onRefresh={fetchAdminData}
            />
          </RoleGuard>
        )}

        {activeTab === 'REPORTS' && (
          <RoleGuard currentUser={currentUser} permission="REPORTS">
            <AdminReportsTab orders={orders} />
          </RoleGuard>
        )}

        {activeTab === 'SETTINGS' && (
          <RoleGuard currentUser={currentUser} permission="SETTINGS">
            <AdminSettingsAndLogsTab
              outlet={outlet}
              settings={settings}
              logs={logs}
              reports={reports}
              actorEmail={actorEmail}
              canViewAuditLogs={hasPermission(currentUser, 'AUDIT_LOGS')}
              onRefresh={fetchAdminData}
            />
          </RoleGuard>
        )}

        {activeTab === 'USERS' && (
          <RoleGuard currentUser={currentUser} permission="USERS">
            <AdminUsersManager
              outlet={outlet}
              currentUser={currentUser}
              onAuditChanged={fetchAdminData}
            />
          </RoleGuard>
        )}
      </main>
    </div>
  );
}
