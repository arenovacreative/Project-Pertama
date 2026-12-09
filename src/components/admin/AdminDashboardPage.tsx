import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import type { Session } from '@supabase/supabase-js';
import {
  BarChart3,
  ClipboardList,
  ExternalLink,
  Loader2,
  LogOut,
  Package,
  Settings,
  ShoppingCart,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { playNewOrderChime } from '../../lib/sound';
import { DEFAULT_OUTLET_SLUG, isSupabaseConfigured, supabase } from '../../lib/supabase';
import type {
  ActivityLog,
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
import { AdminWalkinPos } from './AdminWalkinPos';

type AdminTab = 'QUEUE' | 'POS' | 'CATALOG' | 'REPORTS' | 'SETTINGS';

export function AdminDashboardPage() {
  const [session, setSession] = useState<Session | null>(null);
  const [authReady, setAuthReady] = useState(false);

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
    });
    return () => subscription.unsubscribe();
  }, []);

  const fetchAdminData = useCallback(async () => {
    if (!supabase || !session) return;
    try {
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
        supabase
          .from('activity_logs')
          .select('*')
          .eq('outlet_id', outletRow.id)
          .order('created_at', { ascending: false })
          .limit(100),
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
    if (!supabase || !outlet || !settings) return;
    await supabase
      .from('outlet_settings')
      .update({ status: nextStatus })
      .eq('outlet_id', outlet.id);

    await supabase.from('activity_logs').insert({
      outlet_id: outlet.id,
      actor_email: session?.user.email || 'admin',
      action: 'CHANGE_OUTLET_STATUS',
      entity_type: 'outlet_settings',
      entity_id: settings.id,
      details: { from: settings.status, to: nextStatus },
    });

    setSettings({ ...settings, status: nextStatus });
  };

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

  if (error || !outlet || !settings) {
    return <SupabaseSetupGuard errorMessage={error} />;
  }

  const actorEmail = session.user.email || 'admin';

  return (
    <div className="min-h-screen bg-stone-100 flex flex-col">
      {/* Top Bar */}
      <header className="bg-stone-900 text-white no-print">
        <div className="max-w-7xl mx-auto px-4 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-base sm:text-lg font-extrabold">{outlet.name} — Admin POS</h1>
            <p className="text-xs text-stone-400">
              {outlet.area} • Login: {actorEmail}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* 1-Click Outlet Status Switcher */}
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

        {/* Navigation Tabs */}
        <div className="max-w-7xl mx-auto px-4 flex items-center gap-1 overflow-x-auto pb-2">
          {(
            [
              { id: 'QUEUE', label: 'Antrian Live', icon: ClipboardList },
              { id: 'POS', label: 'POS Walk-In', icon: ShoppingCart },
              { id: 'CATALOG', label: 'Katalog & Kupon', icon: Package },
              { id: 'REPORTS', label: 'Laporan Penjualan', icon: BarChart3 },
              { id: 'SETTINGS', label: 'Pengaturan & Log', icon: Settings },
            ] as const
          ).map((tab) => {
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
          <AdminQueueBoard
            outlet={outlet}
            orders={orders}
            actorEmail={actorEmail}
            onRefresh={fetchAdminData}
          />
        )}

        {activeTab === 'POS' && (
          <AdminWalkinPos
            outlet={outlet}
            settings={settings}
            products={products}
            actorEmail={actorEmail}
            onOrderCreated={fetchAdminData}
          />
        )}

        {activeTab === 'CATALOG' && (
          <AdminCatalogManager
            outlet={outlet}
            categories={categories}
            products={products}
            coupons={coupons}
            actorEmail={actorEmail}
            onRefresh={fetchAdminData}
          />
        )}

        {activeTab === 'REPORTS' && <AdminReportsTab orders={orders} />}

        {activeTab === 'SETTINGS' && (
          <AdminSettingsAndLogsTab
            outlet={outlet}
            settings={settings}
            logs={logs}
            reports={reports}
            actorEmail={actorEmail}
            onRefresh={fetchAdminData}
          />
        )}
      </main>
    </div>
  );
}
