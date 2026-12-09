import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  CreditCard,
  Download,
  Eye,
  Lock,
  LogOut,
  Package,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  ShoppingCart,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import { ORDER_STATUS_META, formatDateAr, formatUsd } from '../lib/constants';
import type { AdminOverview, AdminStatus, OrderRecord, OrderStatus, PaymentMethod, Product } from '../types';

interface AdminDashboardProps {
  adminToken: string | null;
  onSetAdminToken: (token: string | null) => void;
  onStorefrontDataChanged: () => void;
}

export function AdminDashboard({
  adminToken,
  onSetAdminToken,
  onStorefrontDataChanged,
}: AdminDashboardProps) {
  const [statusInfo, setStatusInfo] = useState<AdminStatus | null>(null);
  const [statusLoading, setStatusLoading] = useState(true);

  // Auth form states
  const [username, setUsername] = useState('admin');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [authError, setAuthError] = useState('');
  const [authSubmitting, setAuthSubmitting] = useState(false);

  // Dashboard data
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [loadingOverview, setLoadingOverview] = useState(false);
  const [actionError, setActionError] = useState('');
  const [actionSuccess, setActionSuccess] = useState('');
  const [activeTab, setActiveTab] = useState<'orders' | 'products' | 'payments'>('orders');

  // Orders filters & inspector
  const [orderFilter, setOrderFilter] = useState<'all' | OrderStatus>('all');
  const [orderSearch, setOrderSearch] = useState('');
  const [selectedOrder, setSelectedOrder] = useState<OrderRecord | null>(null);
  const [adminNoteDraft, setAdminNoteDraft] = useState('');
  const [proofLightboxUrl, setProofLightboxUrl] = useState<string | null>(null);

  // Product editor modal
  const [editingProduct, setEditingProduct] = useState<Partial<Product> & { isNew?: boolean } | null>(null);

  // Payment method editor modal
  const [editingPayment, setEditingPayment] = useState<Partial<PaymentMethod> & { isNew?: boolean } | null>(null);

  const checkStatus = useCallback(async (token: string | null) => {
    setStatusLoading(true);
    try {
      const res = await fetch('/api/admin/status', {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      const data = (await res.json()) as AdminStatus;
      setStatusInfo(data);
      if (token && !data.authenticated) {
        onSetAdminToken(null);
      }
    } catch {
      setAuthError('تعذر التحقق من حالة الإدارة.');
    } finally {
      setStatusLoading(false);
    }
  }, [onSetAdminToken]);

  const loadOverview = useCallback(async (token: string) => {
    setLoadingOverview(true);
    setActionError('');
    try {
      const res = await fetch('/api/admin/overview', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.status === 401) {
        onSetAdminToken(null);
        setOverview(null);
        return;
      }
      const data = await res.json();
      if (!res.ok) {
        setActionError(data.error || 'تعذر تحميل بيانات لوحة التحكم.');
        return;
      }
      setOverview(data);
    } catch {
      setActionError('حدث خطأ أثناء الاتصال بالخادم.');
    } finally {
      setLoadingOverview(false);
    }
  }, [onSetAdminToken]);

  useEffect(() => {
    checkStatus(adminToken);
  }, [adminToken, checkStatus]);

  useEffect(() => {
    if (adminToken && statusInfo?.authenticated) {
      loadOverview(adminToken);
    }
  }, [adminToken, statusInfo?.authenticated, loadOverview]);

  const flashSuccess = (msg: string) => {
    setActionSuccess(msg);
    setTimeout(() => setActionSuccess(''), 3000);
  };

  const handleBootstrap = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError('');
    if (password.length < 8) {
      setAuthError('يجب أن تتكون كلمة المرور من 8 أحرف على الأقل.');
      return;
    }
    if (password !== confirmPassword) {
      setAuthError('كلمتا المرور غير متطابقتين.');
      return;
    }

    setAuthSubmitting(true);
    try {
      const res = await fetch('/api/admin/bootstrap', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAuthError(data.error || 'تعذر إنشاء حساب الإدارة.');
        return;
      }
      setPassword('');
      setConfirmPassword('');
      onSetAdminToken(data.token);
    } catch {
      setAuthError('تعذر الاتصال بالخادم.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthSubmitting(true);
    try {
      const res = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAuthError(data.error || 'فشل تسجيل الدخول.');
        return;
      }
      setPassword('');
      onSetAdminToken(data.token);
    } catch {
      setAuthError('تعذر الاتصال بالخادم.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleLogout = async () => {
    if (adminToken) {
      await fetch('/api/admin/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken}` },
      }).catch(() => undefined);
    }
    onSetAdminToken(null);
    setOverview(null);
  };

  const handleOrderStatusUpdate = async (orderId: string, status: OrderStatus, note?: string) => {
    if (!adminToken) return;
    setActionError('');
    try {
      const res = await fetch(`/api/admin/orders/${encodeURIComponent(orderId)}/status`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ status, adminNote: note }),
      });
      const data = await res.json();
      if (!res.ok) {
        setActionError(data.error || 'تعذر تحديث حالة الطلب.');
        return;
      }
      if (selectedOrder?.id === orderId) {
        setSelectedOrder(data.order);
      }
      await loadOverview(adminToken);
      onStorefrontDataChanged();
      flashSuccess(`تم تحديث حالة الطلب إلى "${ORDER_STATUS_META[status].label}".`);
    } catch {
      setActionError('تعذر الاتصال بالخادم.');
    }
  };

  const handleToggleProductAvailability = async (product: Product) => {
    if (!adminToken) return;
    setActionError('');
    try {
      const res = await fetch(`/api/admin/products/${encodeURIComponent(product.id)}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ isAvailable: !product.isAvailable }),
      });
      const data = await res.json();
      if (!res.ok) {
        setActionError(data.error || 'تعذر تحديث حالة المنتج.');
        return;
      }
      await loadOverview(adminToken);
      onStorefrontDataChanged();
      flashSuccess(`تم تحديث توفر "${product.nameAr}".`);
    } catch {
      setActionError('تعذر الاتصال بالخادم.');
    }
  };

  const handleSaveProduct = async (e: FormEvent) => {
    e.preventDefault();
    if (!adminToken || !editingProduct) return;
    setActionError('');

    const isNew = Boolean(editingProduct.isNew);
    const url = isNew
      ? '/api/admin/products'
      : `/api/admin/products/${encodeURIComponent(editingProduct.id || '')}`;
    const method = isNew ? 'POST' : 'PATCH';

    try {
      const res = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          name: editingProduct.name,
          nameAr: editingProduct.nameAr,
          category: editingProduct.category,
          descriptionAr: editingProduct.descriptionAr,
          deliveryNoteAr: editingProduct.deliveryNoteAr,
          priceUsd: Number(editingProduct.priceUsd),
          stock: Number(editingProduct.stock),
          isAvailable: editingProduct.isAvailable ?? true,
          imageUrl: editingProduct.imageUrl,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setActionError(data.error || 'تعذر حفظ المنتج.');
        return;
      }
      setEditingProduct(null);
      await loadOverview(adminToken);
      onStorefrontDataChanged();
      flashSuccess(isNew ? 'تمت إضافة المنتج بنجاح.' : 'تم تحديث بيانات المنتج بنجاح.');
    } catch {
      setActionError('تعذر الاتصال بالخادم.');
    }
  };

  const handleDeleteProduct = async (productId: string) => {
    if (!adminToken) return;
    setActionError('');
    try {
      const res = await fetch(`/api/admin/products/${encodeURIComponent(productId)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      const data = await res.json();
      if (!res.ok) {
        setActionError(data.error || 'تعذر حذف المنتج.');
        return;
      }
      await loadOverview(adminToken);
      onStorefrontDataChanged();
      flashSuccess('تم حذف المنتج.');
    } catch {
      setActionError('تعذر الاتصال بالخادم.');
    }
  };

  const handleSavePayment = async (e: FormEvent) => {
    e.preventDefault();
    if (!adminToken || !editingPayment) return;
    setActionError('');

    const isNew = Boolean(editingPayment.isNew);
    const url = isNew
      ? '/api/admin/payment-methods'
      : `/api/admin/payment-methods/${encodeURIComponent(editingPayment.id || '')}`;
    const method = isNew ? 'POST' : 'PATCH';

    try {
      const res = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          nameAr: editingPayment.nameAr,
          type: editingPayment.type || 'crypto',
          network: editingPayment.network,
          walletAddress: editingPayment.walletAddress,
          instructionsAr: editingPayment.instructionsAr,
          isActive: editingPayment.isActive ?? true,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setActionError(data.error || 'تعذر حفظ طريقة الدفع.');
        return;
      }
      setEditingPayment(null);
      await loadOverview(adminToken);
      onStorefrontDataChanged();
      flashSuccess(isNew ? 'تمت إضافة طريقة الدفع.' : 'تم تحديث طريقة الدفع.');
    } catch {
      setActionError('تعذر الاتصال بالخادم.');
    }
  };

  const handleTogglePayment = async (pm: PaymentMethod) => {
    if (!adminToken) return;
    setActionError('');
    try {
      const res = await fetch(`/api/admin/payment-methods/${encodeURIComponent(pm.id)}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ isActive: !pm.isActive }),
      });
      if (!res.ok) {
        const data = await res.json();
        setActionError(data.error || 'تعذر تغيير حالة طريقة الدفع.');
        return;
      }
      await loadOverview(adminToken);
      onStorefrontDataChanged();
      flashSuccess(`تم تحديث حالة "${pm.nameAr}".`);
    } catch {
      setActionError('تعذر الاتصال بالخادم.');
    }
  };

  const handleDeletePayment = async (id: string) => {
    if (!adminToken) return;
    setActionError('');
    try {
      const res = await fetch(`/api/admin/payment-methods/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      const data = await res.json();
      if (!res.ok) {
        setActionError(data.error || 'تعذر حذف طريقة الدفع.');
        return;
      }
      await loadOverview(adminToken);
      onStorefrontDataChanged();
      flashSuccess('تم حذف طريقة الدفع.');
    } catch {
      setActionError('تعذر الاتصال بالخادم.');
    }
  };

  if (statusLoading) {
    return (
      <div className="mx-auto max-w-md px-4 py-24 text-center">
        <div className="glass-panel rounded-2xl p-8 text-sm text-slate-300">جاري التحقق من جلسة الإدارة...</div>
      </div>
    );
  }

  // Auth Gate (Bootstrap or Login)
  if (!adminToken || !statusInfo?.authenticated) {
    const needsBootstrap = statusInfo && !statusInfo.configured;

    return (
      <div className="mx-auto max-w-md px-4 py-16 sm:py-24">
        <div className="glass-panel rounded-3xl p-6 sm:p-8">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-violet-500/30 bg-violet-500/15 text-violet-300">
            <Lock className="h-5 w-5" />
          </div>

          <h1 className="mt-4 text-2xl font-bold text-white">
            {needsBootstrap ? 'إعداد حساب مدير المتجر' : 'تسجيل دخول لوحة الإدارة'}
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-400">
            {needsBootstrap
              ? 'قم بتعيين كلمة مرور قوية لأول مرة لحماية لوحة تحكم DA3M STORE وإدارة الطلبات والمخزون.'
              : 'أدخل بيانات الإدارة للوصول إلى الطلبات، مراجعة إثباتات التحويل، وإدارة المنتجات.'}
          </p>

          {authError && (
            <div className="mt-4 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
              {authError}
            </div>
          )}

          <form onSubmit={needsBootstrap ? handleBootstrap : handleLogin} className="mt-6 space-y-4">
            {!statusInfo?.envOverride && (
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-300">اسم المستخدم</label>
                <input
                  type="text"
                  dir="ltr"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="w-full rounded-xl border border-white/10 bg-[#05050A] px-3.5 py-2.5 text-sm text-white focus:border-violet-500 focus:outline-none text-left"
                />
              </div>
            )}

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-300">كلمة المرور</label>
              <input
                type="password"
                dir="ltr"
                required
                minLength={needsBootstrap ? 8 : 1}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-xl border border-white/10 bg-[#05050A] px-3.5 py-2.5 text-sm text-white focus:border-violet-500 focus:outline-none text-left"
              />
            </div>

            {needsBootstrap && (
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-300">تأكيد كلمة المرور</label>
                <input
                  type="password"
                  dir="ltr"
                  required
                  minLength={8}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-xl border border-white/10 bg-[#05050A] px-3.5 py-2.5 text-sm text-white focus:border-violet-500 focus:outline-none text-left"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={authSubmitting}
              className="neon-gradient-btn flex min-h-[46px] w-full items-center justify-center rounded-xl px-5 py-2.5 text-sm font-semibold text-white"
            >
              {authSubmitting
                ? 'جاري التحقق...'
                : needsBootstrap
                ? 'حفظ كلمة المرور والدخول'
                : 'تسجيل الدخول'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  const filteredOrders = (overview?.orders || []).filter((order) => {
    const matchesStatus = orderFilter === 'all' || order.status === orderFilter;
    const q = orderSearch.trim().toLowerCase();
    const matchesSearch =
      !q ||
      order.orderNumber.toLowerCase().includes(q) ||
      order.discordUsername.toLowerCase().includes(q) ||
      order.customerName.toLowerCase().includes(q);
    return matchesStatus && matchesSearch;
  });

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      {/* Admin Top Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/[0.08] pb-6">
        <div>
          <h1 className="text-2xl font-bold text-white sm:text-3xl">لوحة تحكم الإدارة</h1>
          <p className="mt-1 text-sm text-slate-400">
            مرحباً {statusInfo.username || 'admin'} · إدارة الطلبات، المخزون، الأسعار، وطرق الدفع
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={async () => {
              if (!adminToken) return;
              setActionError('');
              try {
                const res = await fetch('/api/admin/export-zip', {
                  headers: { Authorization: `Bearer ${adminToken}` },
                });
                if (!res.ok) {
                  const data = await res.json().catch(() => ({}));
                  setActionError(data.error || 'تعذر تنزيل ملف المشروع.');
                  return;
                }
                const blob = await res.blob();
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = 'da3m-store-vercel.zip';
                document.body.appendChild(a);
                a.click();
                a.remove();
                URL.revokeObjectURL(url);
                flashSuccess('تم بدء تنزيل حزمة المشروع الجاهزة للنشر (ZIP).');
              } catch {
                setActionError('حدث خطأ أثناء تنزيل حزمة المشروع.');
              }
            }}
            className="flex min-h-[40px] items-center gap-2 rounded-xl border border-violet-500/35 bg-violet-500/15 px-3.5 py-2 text-xs font-semibold text-violet-200 hover:bg-violet-500/25"
          >
            <Download className="h-4 w-4" />
            <span>تحميل نسخة النشر (ZIP)</span>
          </button>

          <button
            type="button"
            onClick={() => adminToken && loadOverview(adminToken)}
            disabled={loadingOverview}
            className="flex min-h-[40px] items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3.5 py-2 text-xs font-semibold text-slate-200 hover:bg-white/10"
          >
            <RefreshCw className={`h-4 w-4 ${loadingOverview ? 'animate-spin' : ''}`} />
            <span>تحديث</span>
          </button>

          <button
            type="button"
            onClick={handleLogout}
            className="flex min-h-[40px] items-center gap-2 rounded-xl border border-rose-500/25 bg-rose-500/10 px-3.5 py-2 text-xs font-semibold text-rose-200 hover:bg-rose-500/20"
          >
            <LogOut className="h-4 w-4" />
            <span>تسجيل خروج</span>
          </button>
        </div>
      </div>

      {actionError && (
        <div className="mt-6 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
          {actionError}
        </div>
      )}
      {actionSuccess && (
        <div className="mt-6 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200">
          {actionSuccess}
        </div>
      )}

      {/* KPI Strip */}
      {overview && (
        <div className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-5">
          <div className="glass-panel rounded-2xl p-4">
            <div className="text-xs text-slate-400">إجمالي الطلبات</div>
            <div className="font-mono-num mt-1.5 text-2xl font-bold text-white">{overview.stats.totalOrders}</div>
          </div>
          <div className="glass-panel rounded-2xl p-4">
            <div className="text-xs text-amber-300">قيد المراجعة</div>
            <div className="font-mono-num mt-1.5 text-2xl font-bold text-white">{overview.stats.pendingOrders}</div>
          </div>
          <div className="glass-panel rounded-2xl p-4">
            <div className="text-xs text-sky-300">مقبولة (جاري التسليم)</div>
            <div className="font-mono-num mt-1.5 text-2xl font-bold text-white">{overview.stats.approvedOrders}</div>
          </div>
          <div className="glass-panel rounded-2xl p-4">
            <div className="text-xs text-emerald-300">تم تسليمها</div>
            <div className="font-mono-num mt-1.5 text-2xl font-bold text-white">{overview.stats.deliveredOrders}</div>
          </div>
          <div className="glass-panel col-span-2 rounded-2xl p-4 lg:col-span-1">
            <div className="text-xs text-violet-300">المبيعات المؤكدة</div>
            <div className="font-mono-num mt-1.5 text-2xl font-bold text-white">{formatUsd(overview.stats.revenueUsd)}</div>
          </div>
        </div>
      )}

      {/* Segmented Workspace Tabs */}
      <div className="mt-8 flex flex-wrap items-center gap-2 rounded-2xl border border-white/[0.08] bg-white/[0.03] p-1.5">
        <button
          type="button"
          onClick={() => setActiveTab('orders')}
          className={`flex min-h-[40px] items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-colors ${
            activeTab === 'orders' ? 'neon-gradient-btn text-white' : 'text-slate-300 hover:text-white'
          }`}
        >
          <ShoppingCart className="h-4 w-4" />
          <span>الطلبات</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('products')}
          className={`flex min-h-[40px] items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-colors ${
            activeTab === 'products' ? 'neon-gradient-btn text-white' : 'text-slate-300 hover:text-white'
          }`}
        >
          <Package className="h-4 w-4" />
          <span>المنتجات والمخزون</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('payments')}
          className={`flex min-h-[40px] items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-colors ${
            activeTab === 'payments' ? 'neon-gradient-btn text-white' : 'text-slate-300 hover:text-white'
          }`}
        >
          <CreditCard className="h-4 w-4" />
          <span>طرق الدفع</span>
        </button>
      </div>

      {/* TAB 1: ORDERS */}
      {activeTab === 'orders' && overview && (
        <div className="mt-6 space-y-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-1.5">
              {(['all', 'pending', 'approved', 'delivered', 'rejected'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setOrderFilter(st)}
                  className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors ${
                    orderFilter === st
                      ? 'border border-violet-500/50 bg-violet-500/20 text-white'
                      : 'border border-white/10 bg-white/[0.03] text-slate-400 hover:text-white'
                  }`}
                >
                  {st === 'all' ? 'الكل' : ORDER_STATUS_META[st].label}
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-72">
              <Search className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={orderSearch}
                onChange={(e) => setOrderSearch(e.target.value)}
                placeholder="بحث برقم الطلب أو Discord..."
                className="w-full rounded-xl border border-white/10 bg-[#05050A] py-2 pr-9 pl-3 text-xs text-white placeholder:text-slate-500 focus:border-violet-500 focus:outline-none"
              />
            </div>
          </div>

          {filteredOrders.length === 0 ? (
            <div className="glass-panel rounded-2xl p-10 text-center text-sm text-slate-400">
              لا توجد طلبات مطابقة حالياً. ستظهر الطلبات الحقيقية فور إرسالها من العملاء.
            </div>
          ) : (
            <div className="glass-panel overflow-hidden rounded-2xl">
              <div className="overflow-x-auto">
                <table className="w-full text-right text-sm">
                  <thead className="border-b border-white/[0.08] bg-white/[0.02] text-xs text-slate-400">
                    <tr>
                      <th className="px-4 py-3.5 font-semibold">رقم الطلب</th>
                      <th className="px-4 py-3.5 font-semibold">العميل / Discord</th>
                      <th className="px-4 py-3.5 font-semibold">المنتجات</th>
                      <th className="px-4 py-3.5 font-semibold">الإجمالي</th>
                      <th className="px-4 py-3.5 font-semibold">الحالة</th>
                      <th className="px-4 py-3.5 font-semibold">التاريخ</th>
                      <th className="px-4 py-3.5 font-semibold">إجراءات</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.06]">
                    {filteredOrders.map((order) => {
                      const meta = ORDER_STATUS_META[order.status];
                      return (
                        <tr key={order.id} className="hover:bg-white/[0.02]">
                          <td className="font-mono-num whitespace-nowrap px-4 py-3.5 font-bold text-white">
                            {order.orderNumber}
                          </td>
                          <td className="px-4 py-3.5">
                            <div className="font-medium text-white">{order.customerName}</div>
                            <div className="text-xs text-blue-300" dir="ltr">
                              {order.discordUsername}
                            </div>
                          </td>
                          <td className="px-4 py-3.5 text-xs text-slate-300">
                            {order.items.map((it) => `${it.productName}×${it.quantity}`).join('، ')}
                          </td>
                          <td className="font-mono-num whitespace-nowrap px-4 py-3.5 font-semibold text-white">
                            {formatUsd(order.totalUsd)}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3.5">
                            <span className={`inline-flex items-center rounded-lg border px-2.5 py-1 text-xs font-semibold ${meta.borderClass} ${meta.colorClass}`}>
                              {meta.label}
                            </span>
                          </td>
                          <td className="whitespace-nowrap px-4 py-3.5 text-xs text-slate-400">
                            {formatDateAr(order.createdAt)}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3.5">
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedOrder(order);
                                setAdminNoteDraft(order.adminNote || '');
                              }}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-violet-500/35 bg-violet-500/15 px-3 py-1.5 text-xs font-semibold text-violet-200 hover:bg-violet-500/25"
                            >
                              <Eye className="h-3.5 w-3.5" />
                              <span>مراجعة وإدارة</span>
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: PRODUCTS */}
      {activeTab === 'products' && overview && (
        <div className="mt-6 space-y-5">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-white">كتالوج المنتجات والأسعار والمخزون</h2>
            <button
              type="button"
              onClick={() =>
                setEditingProduct({
                  isNew: true,
                  name: '',
                  nameAr: '',
                  category: 'بطاقات رقمية',
                  descriptionAr: '',
                  deliveryNoteAr: 'يتم التسليم عبر تكت سيرفر Discord الرسمي.',
                  priceUsd: 10,
                  stock: 10,
                  isAvailable: true,
                  imageUrl: '/src/assets/images/hero_da3m_store_1796809279817.jpg',
                })
              }
              className="neon-gradient-btn flex min-h-[40px] items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold text-white"
            >
              <Plus className="h-4 w-4" />
              <span>إضافة منتج جديد</span>
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {overview.products.map((product) => (
              <div key={product.id} className="glass-panel flex flex-col justify-between rounded-2xl p-5">
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="text-xs text-slate-400">{product.category}</div>
                      <h3 className="mt-1 font-display text-lg font-bold text-white">
                        {product.name} — {product.nameAr}
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleToggleProductAvailability(product)}
                      className={`rounded-lg border px-2.5 py-1 text-xs font-semibold shrink-0 ${
                        product.isAvailable
                          ? 'border-emerald-500/30 bg-emerald-500/15 text-emerald-300'
                          : 'border-rose-500/30 bg-rose-500/15 text-rose-300'
                      }`}
                    >
                      {product.isAvailable ? 'متوفر' : 'غير متوفر'}
                    </button>
                  </div>

                  <p className="mt-2 line-clamp-2 text-xs text-slate-400">{product.descriptionAr}</p>

                  <div className="mt-4 grid grid-cols-2 gap-3 rounded-xl border border-white/[0.07] bg-white/[0.02] p-3 text-xs">
                    <div>
                      <span className="text-slate-400">السعر</span>
                      <div className="font-mono-num mt-0.5 text-base font-bold text-white">
                        {formatUsd(product.priceUsd)}
                      </div>
                    </div>
                    <div>
                      <span className="text-slate-400">المخزون</span>
                      <div className="font-mono-num mt-0.5 text-base font-bold text-blue-300">
                        {product.stock}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="mt-4 flex items-center gap-2 border-t border-white/[0.07] pt-3">
                  <button
                    type="button"
                    onClick={() => setEditingProduct({ ...product, isNew: false })}
                    className="flex-1 rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-xs font-semibold text-white hover:bg-white/10"
                  >
                    تعديل السعر والمخزون
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteProduct(product.id)}
                    className="flex h-9 w-9 items-center justify-center rounded-xl border border-rose-500/20 bg-rose-500/10 text-rose-300 hover:bg-rose-500/20"
                    aria-label="حذف المنتج"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: PAYMENT METHODS */}
      {activeTab === 'payments' && overview && (
        <div className="mt-6 space-y-5">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-white">إدارة طرق الدفع والمحافظ</h2>
            <button
              type="button"
              onClick={() =>
                setEditingPayment({
                  isNew: true,
                  nameAr: '',
                  type: 'crypto',
                  network: '',
                  walletAddress: '',
                  instructionsAr: '',
                  isActive: true,
                })
              }
              className="neon-gradient-btn flex min-h-[40px] items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold text-white"
            >
              <Plus className="h-4 w-4" />
              <span>إضافة طريقة دفع</span>
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {overview.paymentMethods.map((pm) => (
              <div key={pm.id} className="glass-panel rounded-2xl p-5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="font-mono-num text-xs text-blue-300">{pm.network}</div>
                    <h3 className="mt-1 text-base font-bold text-white">{pm.nameAr}</h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleTogglePayment(pm)}
                    className={`rounded-lg border px-2.5 py-1 text-xs font-semibold ${
                      pm.isActive
                        ? 'border-emerald-500/30 bg-emerald-500/15 text-emerald-300'
                        : 'border-slate-500/30 bg-slate-500/15 text-slate-300'
                    }`}
                  >
                    {pm.isActive ? 'مفعّلة' : 'معطّلة'}
                  </button>
                </div>

                <div className="mt-3 rounded-xl border border-white/10 bg-[#05050A] px-3 py-2 font-mono-num text-xs text-violet-200 break-all" dir="ltr">
                  {pm.walletAddress}
                </div>

                <p className="mt-3 text-xs leading-relaxed text-slate-400">{pm.instructionsAr}</p>

                <div className="mt-4 flex items-center gap-2 border-t border-white/[0.07] pt-3">
                  <button
                    type="button"
                    onClick={() => setEditingPayment({ ...pm, isNew: false })}
                    className="flex-1 rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-xs font-semibold text-white hover:bg-white/10"
                  >
                    تعديل البيانات
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeletePayment(pm.id)}
                    className="flex h-9 w-9 items-center justify-center rounded-xl border border-rose-500/20 bg-rose-500/10 text-rose-300 hover:bg-rose-500/20"
                    aria-label="حذف طريقة الدفع"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ORDER INSPECTOR MODAL */}
      {selectedOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-md">
          <div className="glass-panel max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-3xl p-6">
            <div className="flex items-center justify-between border-b border-white/[0.08] pb-4">
              <div>
                <div className="text-xs text-slate-400">مراجعة الطلب</div>
                <h3 className="font-mono-num text-xl font-bold text-white">{selectedOrder.orderNumber}</h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedOrder(null)}
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-slate-300 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-5 grid grid-cols-1 gap-6 md:grid-cols-2">
              <div className="space-y-4 text-xs">
                <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-4 space-y-2">
                  <div className="flex justify-between">
                    <span className="text-slate-400">العميل:</span>
                    <span className="font-semibold text-white">{selectedOrder.customerName}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Discord:</span>
                    <span className="font-semibold text-blue-300" dir="ltr">{selectedOrder.discordUsername}</span>
                  </div>
                  {selectedOrder.customerEmail && (
                    <div className="flex justify-between">
                      <span className="text-slate-400">البريد:</span>
                      <span className="text-slate-200" dir="ltr">{selectedOrder.customerEmail}</span>
                    </div>
                  )}
                  <div className="flex justify-between">
                    <span className="text-slate-400">طريقة الدفع:</span>
                    <span className="text-white">{selectedOrder.paymentMethodName}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">الإجمالي:</span>
                    <span className="font-mono-num font-bold text-white">{formatUsd(selectedOrder.totalUsd)}</span>
                  </div>
                </div>

                {selectedOrder.notes && (
                  <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-3.5">
                    <div className="text-slate-400">ملاحظات العميل:</div>
                    <p className="mt-1 text-slate-200">{selectedOrder.notes}</p>
                  </div>
                )}

                <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-3.5">
                  <div className="mb-2 font-semibold text-slate-300">المنتجات</div>
                  {selectedOrder.items.map((item) => (
                    <div key={item.id} className="flex justify-between py-1 text-slate-200">
                      <span>
                        {item.productName} ({item.productNameAr}) × {item.quantity}
                      </span>
                      <span className="font-mono-num">{formatUsd(item.unitPriceUsd * item.quantity)}</span>
                    </div>
                  ))}
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-300">
                    ملاحظة الإدارة للعميل (اختياري)
                  </label>
                  <textarea
                    rows={2}
                    value={adminNoteDraft}
                    onChange={(e) => setAdminNoteDraft(e.target.value)}
                    placeholder="اكتب ملاحظة تظهر للعميل عند تتبع الطلب..."
                    className="w-full rounded-xl border border-white/10 bg-[#05050A] px-3 py-2 text-xs text-white focus:border-violet-500 focus:outline-none"
                  />
                </div>
              </div>

              {/* Proof Image */}
              <div>
                <div className="mb-2 text-xs font-semibold text-slate-300">صورة إثبات التحويل المرفوعة</div>
                <button
                  type="button"
                  onClick={() => setProofLightboxUrl(selectedOrder.proofUrl)}
                  className="block w-full overflow-hidden rounded-2xl border border-white/10 bg-[#05050A]"
                >
                  <img
                    src={selectedOrder.proofUrl}
                    alt={`إثبات تحويل ${selectedOrder.orderNumber}`}
                    className="max-h-72 w-full object-contain"
                  />
                </button>
                <p className="mt-2 text-center text-[11px] text-slate-400">اضغط على الصورة للتكبير</p>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-white/[0.08] pt-5">
              <button
                type="button"
                onClick={() => handleOrderStatusUpdate(selectedOrder.id, 'approved', adminNoteDraft)}
                className="flex min-h-[42px] items-center gap-2 rounded-xl border border-sky-500/40 bg-sky-500/15 px-4 py-2 text-xs font-semibold text-sky-200 hover:bg-sky-500/25"
              >
                <ShieldCheck className="h-4 w-4" />
                <span>قبول الطلب</span>
              </button>

              <button
                type="button"
                onClick={() => handleOrderStatusUpdate(selectedOrder.id, 'delivered', adminNoteDraft)}
                className="flex min-h-[42px] items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-4 py-2 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/25"
              >
                <CheckCircle2 className="h-4 w-4" />
                <span>تأكيد التسليم</span>
              </button>

              <button
                type="button"
                onClick={() => handleOrderStatusUpdate(selectedOrder.id, 'rejected', adminNoteDraft)}
                className="flex min-h-[42px] items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-500/15 px-4 py-2 text-xs font-semibold text-rose-200 hover:bg-rose-500/25"
              >
                <XCircle className="h-4 w-4" />
                <span>رفض الطلب (وإعادة المخزون)</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* PRODUCT EDIT/CREATE MODAL */}
      {editingProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-md">
          <form onSubmit={handleSaveProduct} className="glass-panel max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-3xl p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-white/[0.08] pb-3">
              <h3 className="text-lg font-bold text-white">
                {editingProduct.isNew ? 'إضافة منتج جديد' : `تعديل: ${editingProduct.name}`}
              </h3>
              <button type="button" onClick={() => setEditingProduct(null)} className="text-slate-400 hover:text-white">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs text-slate-300">الاسم بالإنجليزية</label>
                <input
                  type="text"
                  required
                  dir="ltr"
                  value={editingProduct.name || ''}
                  onChange={(e) => setEditingProduct({ ...editingProduct, name: e.target.value })}
                  className="w-full rounded-xl border border-white/10 bg-[#05050A] px-3 py-2 text-sm text-white text-left"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-300">الاسم بالعربية</label>
                <input
                  type="text"
                  required
                  value={editingProduct.nameAr || ''}
                  onChange={(e) => setEditingProduct({ ...editingProduct, nameAr: e.target.value })}
                  className="w-full rounded-xl border border-white/10 bg-[#05050A] px-3 py-2 text-sm text-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs text-slate-300">التصنيف</label>
                <input
                  type="text"
                  required
                  value={editingProduct.category || ''}
                  onChange={(e) => setEditingProduct({ ...editingProduct, category: e.target.value })}
                  className="w-full rounded-xl border border-white/10 bg-[#05050A] px-3 py-2 text-sm text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-300">السعر (USD)</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  dir="ltr"
                  value={editingProduct.priceUsd ?? 0}
                  onChange={(e) => setEditingProduct({ ...editingProduct, priceUsd: Number(e.target.value) })}
                  className="font-mono-num w-full rounded-xl border border-white/10 bg-[#05050A] px-3 py-2 text-sm text-white text-left"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-300">المخزون</label>
                <input
                  type="number"
                  min="0"
                  required
                  dir="ltr"
                  value={editingProduct.stock ?? 0}
                  onChange={(e) => setEditingProduct({ ...editingProduct, stock: Number(e.target.value) })}
                  className="font-mono-num w-full rounded-xl border border-white/10 bg-[#05050A] px-3 py-2 text-sm text-white text-left"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs text-slate-300">الوصف</label>
              <textarea
                rows={2}
                required
                value={editingProduct.descriptionAr || ''}
                onChange={(e) => setEditingProduct({ ...editingProduct, descriptionAr: e.target.value })}
                className="w-full rounded-xl border border-white/10 bg-[#05050A] px-3 py-2 text-sm text-white"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs text-slate-300">ملاحظة التسليم</label>
              <input
                type="text"
                value={editingProduct.deliveryNoteAr || ''}
                onChange={(e) => setEditingProduct({ ...editingProduct, deliveryNoteAr: e.target.value })}
                className="w-full rounded-xl border border-white/10 bg-[#05050A] px-3 py-2 text-sm text-white"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs text-slate-300">رابط الصورة</label>
              <input
                type="text"
                dir="ltr"
                value={editingProduct.imageUrl || ''}
                onChange={(e) => setEditingProduct({ ...editingProduct, imageUrl: e.target.value })}
                className="font-mono-num w-full rounded-xl border border-white/10 bg-[#05050A] px-3 py-2 text-xs text-white text-left"
              />
            </div>

            <label className="flex items-center gap-2 text-xs text-slate-200">
              <input
                type="checkbox"
                checked={editingProduct.isAvailable ?? true}
                onChange={(e) => setEditingProduct({ ...editingProduct, isAvailable: e.target.checked })}
                className="h-4 w-4 rounded border-white/20 bg-[#05050A]"
              />
              <span>المنتج متوفر للبيع</span>
            </label>

            <div className="flex gap-3 pt-2">
              <button type="submit" className="neon-gradient-btn flex-1 rounded-xl py-2.5 text-sm font-semibold text-white">
                حفظ التغييرات
              </button>
              <button
                type="button"
                onClick={() => setEditingProduct(null)}
                className="rounded-xl border border-white/15 bg-white/5 px-4 py-2.5 text-sm text-slate-300"
              >
                إلغاء
              </button>
            </div>
          </form>
        </div>
      )}

      {/* PAYMENT METHOD EDIT/CREATE MODAL */}
      {editingPayment && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-md">
          <form onSubmit={handleSavePayment} className="glass-panel max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-3xl p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-white/[0.08] pb-3">
              <h3 className="text-lg font-bold text-white">
                {editingPayment.isNew ? 'إضافة طريقة دفع جديدة' : 'تعديل طريقة الدفع'}
              </h3>
              <button type="button" onClick={() => setEditingPayment(null)} className="text-slate-400 hover:text-white">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs text-slate-300">اسم الطريقة</label>
                <input
                  type="text"
                  required
                  value={editingPayment.nameAr || ''}
                  onChange={(e) => setEditingPayment({ ...editingPayment, nameAr: e.target.value })}
                  className="w-full rounded-xl border border-white/10 bg-[#05050A] px-3 py-2 text-sm text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-300">الشبكة (Network)</label>
                <input
                  type="text"
                  required
                  dir="ltr"
                  value={editingPayment.network || ''}
                  onChange={(e) => setEditingPayment({ ...editingPayment, network: e.target.value })}
                  className="w-full rounded-xl border border-white/10 bg-[#05050A] px-3 py-2 text-sm text-white text-left"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs text-slate-300">النوع</label>
              <select
                value={editingPayment.type || 'crypto'}
                onChange={(e) =>
                  setEditingPayment({ ...editingPayment, type: e.target.value as PaymentMethod['type'] })
                }
                className="w-full rounded-xl border border-white/10 bg-[#05050A] px-3 py-2 text-sm text-white"
              >
                <option value="crypto">عملات رقمية (Crypto)</option>
                <option value="wallet">محفظة إلكترونية</option>
                <option value="bank">تحويل بنكي</option>
                <option value="other">أخرى</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs text-slate-300">عنوان المحفظة / الحساب</label>
              <input
                type="text"
                required
                dir="ltr"
                value={editingPayment.walletAddress || ''}
                onChange={(e) => setEditingPayment({ ...editingPayment, walletAddress: e.target.value })}
                className="font-mono-num w-full rounded-xl border border-white/10 bg-[#05050A] px-3 py-2 text-xs text-white text-left"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs text-slate-300">تعليمات التحويل للعميل</label>
              <textarea
                rows={3}
                required
                value={editingPayment.instructionsAr || ''}
                onChange={(e) => setEditingPayment({ ...editingPayment, instructionsAr: e.target.value })}
                className="w-full rounded-xl border border-white/10 bg-[#05050A] px-3 py-2 text-sm text-white"
              />
            </div>

            <label className="flex items-center gap-2 text-xs text-slate-200">
              <input
                type="checkbox"
                checked={editingPayment.isActive ?? true}
                onChange={(e) => setEditingPayment({ ...editingPayment, isActive: e.target.checked })}
                className="h-4 w-4 rounded border-white/20 bg-[#05050A]"
              />
              <span>طريقة الدفع مفعّلة للعملاء</span>
            </label>

            <div className="flex gap-3 pt-2">
              <button type="submit" className="neon-gradient-btn flex-1 rounded-xl py-2.5 text-sm font-semibold text-white">
                حفظ طريقة الدفع
              </button>
              <button
                type="button"
                onClick={() => setEditingPayment(null)}
                className="rounded-xl border border-white/15 bg-white/5 px-4 py-2.5 text-sm text-slate-300"
              >
                إلغاء
              </button>
            </div>
          </form>
        </div>
      )}

      {/* PROOF IMAGE LIGHTBOX */}
      {proofLightboxUrl && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/90 p-4"
          onClick={() => setProofLightboxUrl(null)}
        >
          <button
            type="button"
            onClick={() => setProofLightboxUrl(null)}
            className="absolute left-5 top-5 flex h-10 w-10 items-center justify-center rounded-xl bg-white/10 text-white"
          >
            <X className="h-5 w-5" />
          </button>
          <img
            src={proofLightboxUrl}
            alt="إثبات التحويل بالحجم الكامل"
            className="max-h-[90vh] max-w-[95vw] rounded-xl object-contain"
          />
        </div>
      )}
    </div>
  );
}
