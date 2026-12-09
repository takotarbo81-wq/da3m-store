import { useState, type FormEvent } from 'react';
import { CheckCircle2, Clock, ExternalLink, Search, ShieldCheck, XCircle } from 'lucide-react';
import { DISCORD_INVITE_URL, ORDER_STATUS_META, formatDateAr, formatUsd } from '../lib/constants';
import type { OrderRecord } from '../types';

interface OrderTrackerProps {
  initialOrderNumber?: string;
}

export function OrderTracker({ initialOrderNumber = '' }: OrderTrackerProps) {
  const [queryNumber, setQueryNumber] = useState(initialOrderNumber);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [order, setOrder] = useState<OrderRecord | null>(null);

  const fetchOrder = async (num: string) => {
    const clean = num.trim().toUpperCase();
    if (!clean) return;
    setLoading(true);
    setErrorMsg('');
    setOrder(null);
    try {
      const res = await fetch(`/api/orders/track/${encodeURIComponent(clean)}`);
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'تعذر العثور على الطلب.');
        return;
      }
      setOrder(data.order);
    } catch {
      setErrorMsg('تعذر الاتصال بالخادم أثناء تتبع الطلب.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    fetchOrder(queryNumber);
  };

  const statusMeta = order ? ORDER_STATUS_META[order.status] : null;

  return (
    <section id="track-order" className="mx-auto max-w-7xl px-4 py-16 sm:px-6">
      <div className="glass-panel rounded-3xl p-6 sm:p-10">
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-start">
          {/* Instructions & Search Input */}
          <div className="lg:col-span-5">
            <h2 className="text-2xl font-bold text-white sm:text-3xl">تتبع حالة الطلب</h2>
            <p className="mt-3 text-sm leading-relaxed text-slate-300">
              أدخل رقم الطلب الفريد الذي حصلت عليه بعد إتمام التحويل لمعرفة حالة المراجعة والتسليم
              مباشرة من قاعدة البيانات.
            </p>

            <form onSubmit={handleSubmit} className="mt-6 flex flex-col gap-3 sm:flex-row">
              <input
                type="text"
                dir="ltr"
                value={queryNumber}
                onChange={(e) => setQueryNumber(e.target.value.toUpperCase())}
                placeholder="DA3M-XXXXXX"
                className="font-mono-num min-h-[46px] flex-1 rounded-xl border border-white/15 bg-[#05050A] px-4 text-sm text-white placeholder:text-slate-500 focus:border-violet-500 focus:outline-none text-left"
              />
              <button
                type="submit"
                disabled={loading}
                className="neon-gradient-btn flex min-h-[46px] items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold text-white whitespace-nowrap shrink-0"
              >
                <Search className="h-4 w-4" />
                <span>{loading ? 'جاري البحث...' : 'تتبع الآن'}</span>
              </button>
            </form>

            {errorMsg && (
              <div className="mt-4 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
                {errorMsg}
              </div>
            )}

            <div className="mt-6 rounded-2xl border border-white/[0.08] bg-white/[0.03] p-4">
              <div className="text-xs font-semibold text-violet-300">تذكير التفعيل عبر Discord</div>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
                بعد التحويل، يرجى دخول سيرفر Discord وفتح تكت باسم{' '}
                <strong className="text-white">تم تحويل المبلغ</strong> مع إرسال صورة الإثبات ورقم
                الطلب لتسريع المراجعة والتسليم.
              </p>
              <a
                href={DISCORD_INVITE_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-blue-300 hover:text-blue-200"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                <span>فتح سيرفر Discord الرسمي</span>
              </a>
            </div>
          </div>

          {/* Order Result View */}
          <div className="lg:col-span-7">
            {order && statusMeta ? (
              <div className="rounded-2xl border border-white/10 bg-[#05050A]/80 p-6">
                <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/[0.08] pb-4">
                  <div>
                    <div className="text-xs text-slate-400">رقم الطلب</div>
                    <div className="font-mono-num text-xl font-bold text-white">{order.orderNumber}</div>
                  </div>
                  <div className={`flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold ${statusMeta.borderClass} ${statusMeta.colorClass}`}>
                    {order.status === 'pending' && <Clock className="h-4 w-4" />}
                    {order.status === 'approved' && <ShieldCheck className="h-4 w-4" />}
                    {order.status === 'delivered' && <CheckCircle2 className="h-4 w-4" />}
                    {order.status === 'rejected' && <XCircle className="h-4 w-4" />}
                    <span>{statusMeta.label}</span>
                  </div>
                </div>

                <p className="mt-3 text-sm text-slate-300">{statusMeta.description}</p>

                {order.adminNote && (
                  <div className="mt-4 rounded-xl border border-violet-500/25 bg-violet-500/10 p-3.5 text-xs text-slate-200">
                    <span className="font-semibold text-violet-300">ملاحظة الإدارة: </span>
                    {order.adminNote}
                  </div>
                )}

                <div className="mt-5 grid grid-cols-1 gap-3 text-xs sm:grid-cols-3">
                  <div className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-3">
                    <div className="text-slate-400">حساب Discord</div>
                    <div className="mt-1 font-semibold text-white" dir="ltr">
                      {order.discordUsername}
                    </div>
                  </div>
                  <div className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-3">
                    <div className="text-slate-400">طريقة الدفع</div>
                    <div className="mt-1 font-semibold text-white">{order.paymentMethodName}</div>
                  </div>
                  <div className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-3">
                    <div className="text-slate-400">الإجمالي</div>
                    <div className="font-mono-num mt-1 font-bold text-blue-300">{formatUsd(order.totalUsd)}</div>
                  </div>
                </div>

                <div className="mt-5">
                  <div className="text-xs font-semibold text-slate-400">المنتجات المطلوبة</div>
                  <div className="mt-2 divide-y divide-white/[0.06] rounded-xl border border-white/[0.07] bg-white/[0.02]">
                    {order.items.map((item) => (
                      <div key={item.id} className="flex items-center justify-between px-4 py-2.5 text-xs">
                        <span className="text-slate-200">
                          {item.productName} ({item.productNameAr}) × {item.quantity}
                        </span>
                        <span className="font-mono-num font-semibold text-white">
                          {formatUsd(item.unitPriceUsd * item.quantity)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
                  <span>تاريخ الإنشاء: {formatDateAr(order.createdAt)}</span>
                  <span>آخر تحديث: {formatDateAr(order.updatedAt)}</span>
                </div>
              </div>
            ) : (
              <div className="flex h-full min-h-[250px] flex-col items-center justify-center rounded-2xl border border-white/[0.07] bg-[#05050A]/50 p-6 text-center">
                <Search className="h-8 w-8 text-violet-400/70" />
                <p className="mt-3 text-sm font-semibold text-white">جاهز للاستعلام عن طلبك</p>
                <p className="mt-1 max-w-sm text-xs text-slate-400">
                  أدخل رقم الطلب مثل <span className="font-mono-num text-slate-200">DA3M-XXXXXX</span> لعرض التفاصيل الكاملة وحالة الدفع والتسليم.
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
