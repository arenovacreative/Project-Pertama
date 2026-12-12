import { useCallback, useEffect, useState } from 'react';
import { DEFAULT_OUTLET_SLUG, isSupabaseConfigured, supabase, supabaseInitError } from '../lib/supabase';
import type {
  Category,
  LiveQueueTicket,
  Outlet,
  OutletSettings,
  Product,
  ProductOption,
  ProductOptionGroup,
} from '../types/database';

interface StorefrontState {
  loading: boolean;
  error: string | null;
  outlet: Outlet | null;
  settings: OutletSettings | null;
  categories: Category[];
  products: Product[];
  liveQueue: LiveQueueTicket[];
}

export function useStorefrontData() {
  const [state, setState] = useState<StorefrontState>({
    loading: true,
    error: null,
    outlet: null,
    settings: null,
    categories: [],
    products: [],
    liveQueue: [],
  });

  const fetchLiveQueue = useCallback(async (outletId: string) => {
    if (!supabase) return;
    const { data } = await supabase.rpc('get_live_queue_board', { p_outlet_id: outletId });
    if (Array.isArray(data)) {
      setState((prev) => ({ ...prev, liveQueue: data as LiveQueueTicket[] }));
    }
  }, []);

  const fetchAll = useCallback(async () => {
    if (!isSupabaseConfigured || !supabase) {
      setState((prev) => ({
        ...prev,
        loading: false,
        error:
          supabaseInitError ||
          'Variabel VITE_SUPABASE_URL dan VITE_SUPABASE_ANON_KEY belum diatur.',
      }));
      return;
    }

    try {
      const { data: outlet, error: outletErr } = await supabase
        .from('outlets')
        .select('*')
        .eq('slug', DEFAULT_OUTLET_SLUG)
        .eq('is_active', true)
        .single();

      if (outletErr || !outlet) {
        throw new Error(
          outletErr?.message ||
            `Outlet "${DEFAULT_OUTLET_SLUG}" tidak ditemukan. Pastikan migrasi SQL sudah dijalankan.`
        );
      }

      const [settingsRes, categoriesRes, productsRes, groupsRes, optionsRes, queueRes] =
        await Promise.all([
          supabase.from('outlet_settings').select('*').eq('outlet_id', outlet.id).single(),
          supabase
            .from('categories')
            .select('*')
            .eq('outlet_id', outlet.id)
            .eq('is_active', true)
            .order('sort_order', { ascending: true }),
          supabase
            .from('products')
            .select('*')
            .eq('outlet_id', outlet.id)
            .order('sort_order', { ascending: true }),
          supabase
            .from('product_option_groups')
            .select('*')
            .eq('outlet_id', outlet.id)
            .order('sort_order', { ascending: true }),
          supabase
            .from('product_options')
            .select('*')
            .eq('outlet_id', outlet.id)
            .order('sort_order', { ascending: true }),
          supabase.rpc('get_live_queue_board', { p_outlet_id: outlet.id }),
        ]);

      if (settingsRes.error) throw settingsRes.error;
      if (categoriesRes.error) throw categoriesRes.error;
      if (productsRes.error) throw productsRes.error;
      if (groupsRes.error) throw groupsRes.error;
      if (optionsRes.error) throw optionsRes.error;

      const optionsByGroup = new Map<string, ProductOption[]>();
      for (const opt of (optionsRes.data || []) as ProductOption[]) {
        const list = optionsByGroup.get(opt.group_id) || [];
        list.push(opt);
        optionsByGroup.set(opt.group_id, list);
      }

      const groupsByProduct = new Map<string, ProductOptionGroup[]>();
      for (const grp of (groupsRes.data || []) as ProductOptionGroup[]) {
        const enrichedGroup: ProductOptionGroup = {
          ...grp,
          options: optionsByGroup.get(grp.id) || [],
        };
        const list = groupsByProduct.get(grp.product_id) || [];
        list.push(enrichedGroup);
        groupsByProduct.set(grp.product_id, list);
      }

      const enrichedProducts = ((productsRes.data || []) as Product[]).map((p) => ({
        ...p,
        option_groups: groupsByProduct.get(p.id) || [],
      }));

      setState({
        loading: false,
        error: null,
        outlet: outlet as Outlet,
        settings: settingsRes.data as OutletSettings,
        categories: (categoriesRes.data || []) as Category[],
        products: enrichedProducts,
        liveQueue: Array.isArray(queueRes.data) ? (queueRes.data as LiveQueueTicket[]) : [],
      });
    } catch (err) {
      setState((prev) => ({
        ...prev,
        loading: false,
        error: err instanceof Error ? err.message : 'Gagal memuat data toko.',
      }));
    }
  }, []);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  useEffect(() => {
    if (!supabase || !state.outlet?.id) return;
    const outletId = state.outlet.id;

    const channel = supabase
      .channel(`storefront-${outletId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'outlets', filter: `id=eq.${outletId}` },
        (payload) => {
          if (payload.new) {
            setState((prev) => ({ ...prev, outlet: payload.new as Outlet }));
          }
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'outlet_settings', filter: `outlet_id=eq.${outletId}` },
        (payload) => {
          if (payload.new) {
            setState((prev) => ({ ...prev, settings: payload.new as OutletSettings }));
          }
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'products', filter: `outlet_id=eq.${outletId}` },
        () => {
          fetchAll();
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'product_options', filter: `outlet_id=eq.${outletId}` },
        () => {
          fetchAll();
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'orders', filter: `outlet_id=eq.${outletId}` },
        () => {
          fetchLiveQueue(outletId);
        }
      )
      .subscribe();

    return () => {
      supabase?.removeChannel(channel);
    };
  }, [state.outlet?.id, fetchAll, fetchLiveQueue]);

  return {
    ...state,
    refresh: fetchAll,
  };
}
