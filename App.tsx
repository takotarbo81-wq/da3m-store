import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowDownLeft, Check, Copy, ExternalLink, Search } from 'lucide-react';
import { AdminDashboard } from './components/AdminDashboard';
import { CartCheckoutDrawer } from './components/CartCheckoutDrawer';
import { Navbar } from './components/Navbar';
import { OrderTracker } from './components/OrderTracker';
import { ProductCard } from './components/ProductCard';
import { ProductDetailModal } from './components/ProductDetailModal';
import { DISCORD_INVITE_URL } from './lib/constants';
import type { CartItem, OrderRecord, PaymentMethod, Product } from './types';

const HERO_IMAGE = '/src/assets/images/hero_da3m_store_1796809279817.jpg';

export default function App() {
  const [activeView, setActiveView] = useState<'store' | 'admin'>('store');
  const [adminToken, setAdminToken] = useState<string | null>(null);

  const [products, setProducts] = useState<Product[]>([]);
  const [paymentMethods, setPaymentMethods] = useState<PaymentMethod[]>([]);
  const [loadingStore, setLoadingStore] = useState(true);
  const [storeError, setStoreError] = useState('');

  const [selectedCategory, setSelectedCategory] = useState<string>('الكل');
  const [searchTerm, setSearchTerm] = useState('');
  const [detailProduct, setDetailProduct] = useState<Product | null>(null);

  const [cart, setCart] = useState<CartItem[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [lastOrderNumber, setLastOrderNumber] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [heroImgError, setHeroImgError] = useState(false);

  const loadStorefront = useCallback(async () => {
    try {
      const res = await fetch('/api/storefront');
      const data = await res.json();
      if (!res.ok) {
        setStoreError(data.error || 'تعذر تحميل بيانات المتجر.');
        return;
      }
      setProducts(data.products || []);
      setPaymentMethods(data.paymentMethods || []);
      setStoreError('');
    } catch {
      setStoreError('تعذر الاتصال بخادم المتجر.');
    } finally {
      setLoadingStore(false);
    }
  }, []);

  useEffect(() => {
    loadStorefront();
  }, [loadStorefront]);

  const handleNavigateView = (view: 'store' | 'admin', sectionId?: string) => {
    setActiveView(view);
    if (view === 'store' && sectionId) {
      setTimeout(() => {
        if (sectionId === 'top') {
          window.scrollTo({ top: 0, behavior: 'smooth' });
        } else {
          document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth' });
        }
      }, 40);
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleAddToCart = (product: Product, qtyToAdd = 1) => {
    if (!product.isAvailable || product.stock <= 0) return;
    setCart((prev) => {
      const existing = prev.find((item) => item.product.id === product.id);
      if (existing) {
        const nextQty = Math.min(product.stock, existing.quantity + qtyToAdd);
        return prev.map((item) =>
          item.product.id === product.id ? { ...item, product, quantity: nextQty } : item
        );
      }
      return [...prev, { product, quantity: Math.min(product.stock, qtyToAdd) }];
    });
    setCartOpen(true);
  };

  const handleUpdateQty = (productId: string, qty: number) => {
    if (qty <= 0) {
      setCart((prev) => prev.filter((item) => item.product.id !== productId));
      return;
    }
    setCart((prev) =>
      prev.map((item) =>
        item.product.id === productId
          ? { ...item, quantity: Math.min(item.product.stock, qty) }
          : item
      )
    );
  };

  const handleRemoveItem = (productId: string) => {
    setCart((prev) => prev.filter((item) => item.product.id !== productId));
  };

  const handleOrderCreated = (order: OrderRecord) => {
    setCart([]);
    setLastOrderNumber(order.orderNumber);
    loadStorefront();
  };

  const handleCopyAddress = async (address: string, id: string) => {
    try {
      await navigator.clipboard.writeText(address);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // ignore
    }
  };

  const categories = useMemo(() => {
    const unique = Array.from(new Set(products.map((p) => p.category)));
    return ['الكل', ...unique];
  }, [products]);

  const filteredProducts = useMemo(() => {
    return products.filter((p) => {
      const catOk = selectedCategory === 'الكل' || p.category === selectedCategory;
      const q = searchTerm.trim().toLowerCase();
      const searchOk =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.nameAr.toLowerCase().includes(q) ||
        p.descriptionAr.toLowerCase().includes(q);
      return catOk && searchOk;
    });
  }, [products, selectedCategory, searchTerm]);

  const cartCount = cart.reduce((sum, item) => sum + item.quantity, 0);

  return (
    <div className="relative min-h-screen bg-[#05050A] text-slate-100">
      {/* Subtle Ambient Neon Light Wash */}
      <div className="pointer-events-none fixed inset-x-0 top-0 -z-10 h-[520px] bg-[radial-gradient(ellipse_at_top,_rgba(124,58,237,0.16),_rgba(59,130,246,0.08)_45%,_transparent_75%)]" />

      <Navbar
        activeView={activeView}
        onNavigateView={handleNavigateView}
        cartCount={cartCount}
        onOpenCart={() => setCartOpen(true)}
      />

      {activeView === 'admin' ? (
        <main>
          <AdminDashboard
            adminToken={adminToken}
            onSetAdminToken={setAdminToken}
            onStorefrontDataChanged={loadStorefront}
          />
        </main>
      ) : (
        <main>
          {/* Section 1: Hero Showcase */}
          <section className="mx-auto max-w-7xl px-4 pb-12 pt-10 sm:px-6 lg:pt-14">
            <div className="glass-panel overflow-hidden rounded-3xl">
              <div className="grid grid-cols-1 items-stretch lg:grid-cols-12">
                <div className="flex flex-col justify-center p-7 sm:p-10 lg:col-span-6 lg:p-12">
                  <div className="text-xs font-medium text-blue-300">
                    متجر Discord الرسمي · تسليم عبر التكت · دفع Crypto آمن
                  </div>
                  <h1 className="mt-3 text-balance text-3xl font-bold leading-tight text-white sm:text-4xl lg:text-5xl">
                    بطاقات واشتراكات رقمية موثوقة من{' '}
                    <span className="font-display bg-gradient-to-l from-violet-400 to-blue-400 bg-clip-text text-transparent">
                      DA3M STORE
                    </span>
                  </h1>
                  <p className="mt-4 max-w-xl text-base leading-relaxed text-slate-300">
                    احصل على بطاقات Visa و Steam واشتراكات Discord Nitro و Netflix و Crunchyroll
                    بأسعار واضحة ومخزون محدّث لحظياً، مع مراجعة يدوية سريعة لإثبات التحويل عبر تكت
                    السيرفر.
                  </p>

                  <div className="mt-7 flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={() =>
                        document.getElementById('catalog')?.scrollIntoView({ behavior: 'smooth' })
                      }
                      className="neon-gradient-btn flex min-h-[46px] items-center gap-2 rounded-xl px-6 py-2.5 text-sm font-semibold text-white whitespace-nowrap shrink-0"
                    >
                      <span>تصفح المنتجات</span>
                      <ArrowDownLeft className="h-4 w-4" />
                    </button>

                    <a
                      href={DISCORD_INVITE_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex min-h-[46px] items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-5 py-2.5 text-sm font-semibold text-slate-200 transition-colors hover:bg-white/10 hover:text-white whitespace-nowrap shrink-0"
                    >
                      <ExternalLink className="h-4 w-4 text-blue-300" />
                      <span>سيرفر Discord للدعم</span>
                    </a>
                  </div>
                </div>

                <div className="relative min-h-[260px] bg-[#080912] lg:col-span-6">
                  {!heroImgError ? (
                    <img
                      src={HERO_IMAGE}
                      alt="DA3M STORE Digital Showcase"
                      referrerPolicy="no-referrer"
                      onError={() => setHeroImgError(true)}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-violet-950/60 to-blue-950/60 p-8">
                      <span className="font-display text-3xl font-bold text-white">DA3M STORE</span>
                    </div>
                  )}
                  <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#090A14]/70 via-transparent to-transparent lg:bg-gradient-to-l lg:from-transparent lg:to-[#090A14]/50" />
                </div>
              </div>
            </div>
          </section>

          {/* Section 2: Storefront Product Catalog */}
          <section id="catalog" className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
            <div className="flex flex-col gap-4 border-b border-white/[0.08] pb-6 md:flex-row md:items-end md:justify-between">
              <div>
                <h2 className="text-2xl font-bold text-white sm:text-3xl">المنتجات المتوفرة</h2>
                <p className="mt-1.5 text-sm text-slate-400">
                  الأسعار والمخزون محدثة مباشرة من قاعدة البيانات.
                </p>
              </div>

              <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.03] p-1">
                  {categories.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setSelectedCategory(cat)}
                      className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                        selectedCategory === cat
                          ? 'neon-gradient-btn text-white'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>

                <div className="relative w-full sm:w-56">
                  <Search className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="ابحث عن منتج..."
                    className="w-full rounded-xl border border-white/10 bg-white/[0.04] py-2 pr-9 pl-3 text-xs text-white placeholder:text-slate-500 focus:border-violet-500 focus:outline-none"
                  />
                </div>
              </div>
            </div>

            {storeError && (
              <div className="mt-6 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
                {storeError}
              </div>
            )}

            {loadingStore ? (
              <div className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
                {[1, 2, 3].map((n) => (
                  <div key={n} className="glass-panel h-96 animate-pulse rounded-2xl" />
                ))}
              </div>
            ) : filteredProducts.length === 0 ? (
              <div className="glass-panel mt-8 rounded-2xl p-12 text-center text-sm text-slate-400">
                لا توجد منتجات مطابقة لبحثك حالياً.
              </div>
            ) : (
              <div className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
                {filteredProducts.map((product) => (
                  <ProductCard
                    key={product.id}
                    product={product}
                    onAddToCart={(prod) => handleAddToCart(prod, 1)}
                    onOpenDetail={(prod) => setDetailProduct(prod)}
                  />
                ))}
              </div>
            )}
          </section>

          {/* Section 3: Crypto Payment Instructions & Discord Ticket Steps */}
          <section id="payment-info" className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
            <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
              <div className="glass-panel rounded-3xl p-6 sm:p-8 lg:col-span-5">
                <h2 className="text-2xl font-bold text-white">خطوات الشراء والتسليم</h2>
                <ol className="mt-5 space-y-5 text-sm text-slate-300">
                  <li>
                    <div className="font-semibold text-white">01. أضف المنتجات وأنشئ الطلب</div>
                    <p className="mt-1 text-xs leading-relaxed text-slate-400">
                      اختر المنتجات المطلوبة من المتجر وأدخل اسمك وحساب Discord الخاص بك.
                    </p>
                  </li>
                  <li>
                    <div className="font-semibold text-white">02. حوّل المبلغ وارفع صورة الإثبات</div>
                    <p className="mt-1 text-xs leading-relaxed text-slate-400">
                      اختر شبكة التحويل المناسبة، أرسل المبلغ المطلوب، ثم ارفع لقطة شاشة لإثبات التحويل لتحصل على رقم طلب فريد.
                    </p>
                  </li>
                  <li>
                    <div className="font-semibold text-white">03. افتح تكت في سيرفر Discord</div>
                    <p className="mt-1 text-xs leading-relaxed text-slate-400">
                      بعد التحويل يجب عليك دخول سيرفر Discord وفتح تكت باسم{' '}
                      <strong className="text-blue-300">تم تحويل المبلغ</strong> وإرسال صورة إثبات
                      الدفع ورقم الطلب ليتم القبول والتسليم.
                    </p>
                  </li>
                </ol>

                <a
                  href={DISCORD_INVITE_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="neon-gradient-btn mt-6 inline-flex min-h-[44px] items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold text-white"
                >
                  <ExternalLink className="h-4 w-4" />
                  <span>الانضمام إلى سيرفر Discord</span>
                </a>
              </div>

              <div className="glass-panel rounded-3xl p-6 sm:p-8 lg:col-span-7">
                <h2 className="text-2xl font-bold text-white">طرق الدفع المعتمدة</h2>
                <p className="mt-1.5 text-sm text-slate-400">
                  عناوين المحافظ المفعلة حالياً لتحويل المبالغ:
                </p>

                <div className="mt-5 space-y-4">
                  {paymentMethods.length === 0 ? (
                    <div className="rounded-xl border border-white/10 bg-white/[0.02] p-4 text-xs text-slate-400">
                      لا توجد طرق دفع مفعلة حالياً.
                    </div>
                  ) : (
                    paymentMethods.map((method) => (
                      <div
                        key={method.id}
                        className="rounded-2xl border border-white/[0.08] bg-white/[0.02] p-4"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-sm font-bold text-white">{method.nameAr}</span>
                          <span className="font-mono-num text-xs text-blue-300">{method.network}</span>
                        </div>
                        <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
                          {method.instructionsAr}
                        </p>
                        <div className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#05050A] px-3 py-2">
                          <code className="font-mono-num truncate text-xs text-violet-200" dir="ltr">
                            {method.walletAddress}
                          </code>
                          <button
                            type="button"
                            onClick={() => handleCopyAddress(method.walletAddress, method.id)}
                            className="flex items-center gap-1 rounded-lg bg-white/10 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-white/15 shrink-0"
                          >
                            {copiedId === method.id ? (
                              <>
                                <Check className="h-3.5 w-3.5 text-emerald-400" />
                                <span>تم النسخ</span>
                              </>
                            ) : (
                              <>
                                <Copy className="h-3.5 w-3.5" />
                                <span>نسخ</span>
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </section>

          {/* Section 4: Order Tracker */}
          <OrderTracker initialOrderNumber={lastOrderNumber} key={lastOrderNumber || 'tracker'} />
        </main>
      )}

      {/* Clean Footer */}
      <footer className="mt-12 border-t border-white/[0.08] bg-[#040408]">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-4 py-8 text-xs text-slate-400 sm:flex-row sm:px-6">
          <div className="font-display font-semibold text-slate-200">
            DA3M STORE · جميع الحقوق محفوظة {new Date().getFullYear()}
          </div>
          <div className="flex items-center gap-6">
            <a
              href={DISCORD_INVITE_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="text-blue-300 hover:text-blue-200"
            >
              الدعم الفني — Discord
            </a>
            <button
              type="button"
              onClick={() => handleNavigateView('admin')}
              className="hover:text-white"
            >
              لوحة الإدارة
            </button>
          </div>
        </div>
      </footer>

      <ProductDetailModal
        product={detailProduct}
        onClose={() => setDetailProduct(null)}
        onAddToCart={handleAddToCart}
      />

      <CartCheckoutDrawer
        open={cartOpen}
        onClose={() => setCartOpen(false)}
        cart={cart}
        paymentMethods={paymentMethods}
        onUpdateQty={handleUpdateQty}
        onRemoveItem={handleRemoveItem}
        onOrderCreated={handleOrderCreated}
      />
    </div>
  );
}
