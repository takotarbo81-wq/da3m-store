import { useState, type ChangeEvent, type FormEvent } from 'react';
import {
  ArrowRight,
  Check,
  Copy,
  ExternalLink,
  ImagePlus,
  Minus,
  Plus,
  ShoppingBag,
  Trash2,
  X,
} from 'lucide-react';
import { DISCORD_INVITE_URL, formatUsd } from '../lib/constants';
import type { CartItem, OrderRecord, PaymentMethod } from '../types';

interface CartCheckoutDrawerProps {
  open: boolean;
  onClose: () => void;
  cart: CartItem[];
  paymentMethods: PaymentMethod[];
  onUpdateQty: (productId: string, qty: number) => void;
  onRemoveItem: (productId: string) => void;
  onOrderCreated: (order: OrderRecord) => void;
}

export function CartCheckoutDrawer({
  open,
  onClose,
  cart,
  paymentMethods,
  onUpdateQty,
  onRemoveItem,
  onOrderCreated,
}: CartCheckoutDrawerProps) {
  const [step, setStep] = useState<'cart' | 'checkout' | 'success'>('cart');
  const [customerName, setCustomerName] = useState('');
  const [discordUsername, setDiscordUsername] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [notes, setNotes] = useState('');
  const [selectedPaymentId, setSelectedPaymentId] = useState<string>('');
  const [proofPreview, setProofPreview] = useState<string>('');
  const [proofFileName, setProofFileName] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [createdOrder, setCreatedOrder] = useState<OrderRecord | null>(null);

  if (!open) return null;

  const totalUsd = cart.reduce((sum, item) => sum + item.product.priceUsd * item.quantity, 0);
  const activePaymentId = selectedPaymentId || paymentMethods[0]?.id || '';
  const activePayment = paymentMethods.find((m) => m.id === activePaymentId) || paymentMethods[0];

  const handleCopy = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // ignore clipboard restrictions
    }
  };

  const compressProofImage = (file: File): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('تعذر قراءة ملف الصورة.'));
      reader.onload = () => {
        const rawDataUrl = typeof reader.result === 'string' ? reader.result : '';
        if (!rawDataUrl) {
          reject(new Error('ملف الصورة فارغ.'));
          return;
        }
        // Small images already fit safely under Firestore's 1 MiB limit
        if (file.size <= 450 * 1024) {
          resolve(rawDataUrl);
          return;
        }

        const img = new Image();
        img.onerror = () => reject(new Error('تعذر معالجة الصورة المختارة.'));
        img.onload = () => {
          const maxDim = 1280;
          let { width, height } = img;
          if (width > maxDim || height > maxDim) {
            const scale = Math.min(maxDim / width, maxDim / height);
            width = Math.round(width * scale);
            height = Math.round(height * scale);
          }
          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(rawDataUrl);
            return;
          }
          ctx.drawImage(img, 0, 0, width, height);
          let compressed = canvas.toDataURL('image/jpeg', 0.82);
          if (compressed.length > 900_000) {
            compressed = canvas.toDataURL('image/jpeg', 0.65);
          }
          resolve(compressed);
        };
        img.src = rawDataUrl;
      };
      reader.readAsDataURL(file);
    });

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    setErrorMsg('');
    const file = e.target.files?.[0];
    if (!file) return;

    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setErrorMsg('يرجى رفع صورة بصيغة PNG أو JPG أو WEBP فقط.');
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      setErrorMsg('حجم الصورة الأصلي يجب ألا يتجاوز 8 ميجابايت.');
      return;
    }

    try {
      const processed = await compressProofImage(file);
      setProofPreview(processed);
      setProofFileName(file.name);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذر معالجة الصورة.');
    }
  };

  const handleSubmitOrder = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (!activePayment) {
      setErrorMsg('لا توجد وسيلة دفع مفعّلة حالياً.');
      return;
    }
    if (!proofPreview) {
      setErrorMsg('يجب رفع صورة إثبات التحويل قبل تأكيد الطلب.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerName,
          discordUsername,
          customerEmail,
          notes,
          paymentMethodId: activePayment.id,
          proofImageBase64: proofPreview,
          items: cart.map((c) => ({ productId: c.product.id, quantity: c.quantity })),
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'تعذر إنشاء الطلب، يرجى التحقق من البيانات.');
        return;
      }

      setCreatedOrder(data.order);
      onOrderCreated(data.order);
      setStep('success');
      setProofPreview('');
      setProofFileName('');
      setNotes('');
    } catch {
      setErrorMsg('تعذر الاتصال بالخادم. يرجى المحاولة مرة أخرى.');
    } finally {
      setSubmitting(false);
    }
  };

  const resetAndClose = () => {
    setErrorMsg('');
    if (step === 'success') {
      setStep('cart');
      setCreatedOrder(null);
    }
    onClose();
  };

  const ticketTemplate = createdOrder
    ? `تم تحويل المبلغ\nرقم الطلب: ${createdOrder.orderNumber}\nحساب Discord: ${createdOrder.discordUsername}\nالمبلغ المحوّل: ${formatUsd(createdOrder.totalUsd)}\nطريقة الدفع: ${createdOrder.paymentMethodName}`
    : '';

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/75 backdrop-blur-sm" role="dialog" aria-modal="true">
      <div className="flex h-full w-full max-w-xl flex-col border-r border-white/10 bg-[#080912] shadow-2xl">
        {/* Drawer Header */}
        <div className="flex items-center justify-between border-b border-white/[0.08] px-6 py-4">
          <div className="flex items-center gap-3">
            {step === 'checkout' && (
              <button
                type="button"
                onClick={() => {
                  setErrorMsg('');
                  setStep('cart');
                }}
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-slate-300 hover:text-white"
                aria-label="الرجوع للسلة"
              >
                <ArrowRight className="h-4 w-4" />
              </button>
            )}
            <h2 className="text-lg font-bold text-white">
              {step === 'cart' && 'سلة المشتريات'}
              {step === 'checkout' && 'إتمام الطلب والتحويل'}
              {step === 'success' && 'تم إنشاء الطلب بنجاح'}
            </h2>
          </div>

          <button
            type="button"
            onClick={resetAndClose}
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-slate-300 hover:bg-white/10 hover:text-white"
            aria-label="إغلاق السلة"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Drawer Body */}
        <div className="flex-1 overflow-y-auto p-6">
          {step === 'cart' && (
            <>
              {cart.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center py-16 text-center">
                  <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-white/10 bg-white/[0.04] text-violet-300">
                    <ShoppingBag className="h-7 w-7" />
                  </div>
                  <p className="mt-4 text-base font-semibold text-white">سلة المشتريات فارغة</p>
                  <p className="mt-1 text-sm text-slate-400">
                    اختر المنتجات الرقمية من المتجر لإضافتها إلى طلبك.
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  {cart.map((item) => (
                    <div
                      key={item.product.id}
                      className="flex items-center justify-between gap-4 rounded-xl border border-white/[0.08] bg-white/[0.03] p-4"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="font-display text-sm font-bold text-white">
                          {item.product.name} — {item.product.nameAr}
                        </div>
                        <div className="font-mono-num mt-1 text-xs text-blue-300">
                          {formatUsd(item.product.priceUsd)} × {item.quantity} ={' '}
                          {formatUsd(item.product.priceUsd * item.quantity)}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <div className="flex items-center rounded-lg border border-white/10 bg-[#05050A]">
                          <button
                            type="button"
                            onClick={() => onUpdateQty(item.product.id, item.quantity - 1)}
                            className="flex h-9 w-9 items-center justify-center text-slate-300 hover:text-white"
                            aria-label="تقليل"
                          >
                            <Minus className="h-3.5 w-3.5" />
                          </button>
                          <span className="font-mono-num w-7 text-center text-xs font-semibold text-white">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateQty(item.product.id, Math.min(item.product.stock, item.quantity + 1))
                            }
                            className="flex h-9 w-9 items-center justify-center text-slate-300 hover:text-white"
                            aria-label="زيادة"
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={() => onRemoveItem(item.product.id)}
                          className="flex h-9 w-9 items-center justify-center rounded-lg border border-rose-500/20 bg-rose-500/10 text-rose-300 hover:bg-rose-500/20"
                          aria-label="حذف"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}

          {step === 'checkout' && (
            <form id="checkout-form" onSubmit={handleSubmitOrder} className="space-y-5">
              {errorMsg && (
                <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
                  {errorMsg}
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-300">
                    الاسم الكامل *
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={80}
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="أدخل اسمك"
                    className="w-full rounded-xl border border-white/10 bg-white/[0.04] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-violet-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-300">
                    اسم حسابك في Discord *
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={60}
                    dir="ltr"
                    value={discordUsername}
                    onChange={(e) => setDiscordUsername(e.target.value)}
                    placeholder="username"
                    className="w-full rounded-xl border border-white/10 bg-white/[0.04] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-blue-500 focus:outline-none text-left"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-300">
                  البريد الإلكتروني (اختياري)
                </label>
                <input
                  type="email"
                  maxLength={120}
                  dir="ltr"
                  value={customerEmail}
                  onChange={(e) => setCustomerEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full rounded-xl border border-white/10 bg-white/[0.04] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-violet-500 focus:outline-none text-left"
                />
              </div>

              {/* Payment Method Selection */}
              <div>
                <label className="mb-2 block text-xs font-semibold text-slate-300">
                  اختر طريقة الدفع *
                </label>
                {paymentMethods.length === 0 ? (
                  <p className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
                    لا توجد طرق دفع مفعلة حالياً من الإدارة.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {paymentMethods.map((method) => {
                      const selected = activePayment?.id === method.id;
                      return (
                        <button
                          key={method.id}
                          type="button"
                          onClick={() => setSelectedPaymentId(method.id)}
                          className={`w-full rounded-xl border p-3.5 text-right transition-colors ${
                            selected
                              ? 'border-violet-500/70 bg-violet-500/10'
                              : 'border-white/10 bg-white/[0.03] hover:border-white/20'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-sm font-semibold text-white">{method.nameAr}</span>
                            <span className="font-mono-num text-xs text-blue-300">{method.network}</span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Crypto Transfer Instructions */}
              {activePayment && (
                <div className="rounded-xl border border-blue-500/25 bg-[#0B0D1A] p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-blue-300">
                      تعليمات التحويل — {activePayment.network}
                    </span>
                    <span className="font-mono-num text-sm font-bold text-white">
                      المبلغ: {formatUsd(totalUsd)}
                    </span>
                  </div>

                  <p className="mt-2 text-xs leading-relaxed text-slate-300">
                    {activePayment.instructionsAr}
                  </p>

                  <div className="mt-3">
                    <div className="text-[11px] text-slate-400">عنوان المحفظة / الحساب:</div>
                    <div className="mt-1 flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-[#05050A] px-3 py-2">
                      <code className="font-mono-num truncate text-xs text-violet-200" dir="ltr">
                        {activePayment.walletAddress}
                      </code>
                      <button
                        type="button"
                        onClick={() => handleCopy(activePayment.walletAddress, 'wallet')}
                        className="flex items-center gap-1 rounded-md bg-white/10 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-white/15 shrink-0"
                      >
                        {copiedKey === 'wallet' ? (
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
                </div>
              )}

              {/* Proof Image Upload */}
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-300">
                  رفع صورة إثبات التحويل *
                </label>
                <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-violet-500/40 bg-white/[0.03] px-4 py-5 text-center transition-colors hover:border-violet-400 hover:bg-white/[0.05]">
                  <ImagePlus className="h-6 w-6 text-violet-300" />
                  <span className="mt-2 text-xs font-semibold text-white">
                    {proofFileName ? proofFileName : 'اضغط لاختيار صورة إثبات التحويل (PNG, JPG, WEBP)'}
                  </span>
                  <span className="mt-1 text-[11px] text-slate-400">الحد الأقصى 8 ميجابايت (يُضغط تلقائياً للرفع السريع)</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={handleFileChange}
                    className="hidden"
                  />
                </label>

                {proofPreview && (
                  <div className="mt-3 overflow-hidden rounded-xl border border-white/10 bg-[#05050A]">
                    <img
                      src={proofPreview}
                      alt="معاينة إثبات التحويل"
                      className="max-h-48 w-full object-contain"
                    />
                  </div>
                )}
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-300">
                  ملاحظات إضافية (اختياري)
                </label>
                <textarea
                  rows={2}
                  maxLength={400}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="أي تفاصيل خاصة بالطلب أو الحساب"
                  className="w-full rounded-xl border border-white/10 bg-white/[0.04] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-violet-500 focus:outline-none"
                />
              </div>
            </form>
          )}

          {step === 'success' && createdOrder && (
            <div className="space-y-5">
              <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-5 text-center">
                <div className="text-xs font-semibold text-emerald-300">رقم الطلب الفريد الخاص بك</div>
                <div className="mt-2 flex items-center justify-center gap-3">
                  <span className="font-mono-num text-2xl font-bold tracking-wider text-white">
                    {createdOrder.orderNumber}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleCopy(createdOrder.orderNumber, 'orderNum')}
                    className="flex items-center gap-1 rounded-lg bg-white/10 px-2.5 py-1.5 text-xs text-white hover:bg-white/20"
                  >
                    {copiedKey === 'orderNum' ? <Check className="h-3.5 w-3.5 text-emerald-300" /> : <Copy className="h-3.5 w-3.5" />}
                    <span>{copiedKey === 'orderNum' ? 'نُسخ' : 'نسخ'}</span>
                  </button>
                </div>
                <div className="font-mono-num mt-2 text-sm text-slate-300">
                  الإجمالي: {formatUsd(createdOrder.totalUsd)} · الحالة: قيد المراجعة
                </div>
              </div>

              {/* Mandatory Discord Ticket Step */}
              <div className="rounded-2xl border border-violet-500/35 bg-violet-500/10 p-5">
                <h3 className="text-base font-bold text-white">
                  الخطوة التالية المطلوبة لتسليم طلبك
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-200">
                  بعد التحويل يجب عليك دخول سيرفر Discord وفتح تكت باسم{' '}
                  <strong className="text-blue-300">تم تحويل المبلغ</strong> وإرسال صورة إثبات الدفع
                  ورقم الطلب ({createdOrder.orderNumber}).
                </p>

                <div className="mt-4 flex flex-col gap-2.5 sm:flex-row">
                  <a
                    href={DISCORD_INVITE_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="neon-gradient-btn flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold text-white"
                  >
                    <ExternalLink className="h-4 w-4" />
                    <span>دخول سيرفر Discord وفتح تكت</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => handleCopy(ticketTemplate, 'template')}
                    className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/5 px-4 py-2.5 text-xs font-semibold text-white hover:bg-white/10"
                  >
                    {copiedKey === 'template' ? <Check className="h-4 w-4 text-emerald-400" /> : <Copy className="h-4 w-4" />}
                    <span>{copiedKey === 'template' ? 'تم نسخ رسالة التكت' : 'نسخ بيانات التكت'}</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Drawer Footer */}
        {step !== 'success' && cart.length > 0 && (
          <div className="border-t border-white/[0.08] bg-[#06070E] px-6 py-4">
            <div className="mb-3 flex items-center justify-between">
              <span className="text-sm text-slate-300">الإجمالي المطلوب</span>
              <span className="font-mono-num text-xl font-bold text-white">{formatUsd(totalUsd)}</span>
            </div>

            {step === 'cart' ? (
              <button
                type="button"
                onClick={() => setStep('checkout')}
                className="neon-gradient-btn flex min-h-[46px] w-full items-center justify-center rounded-xl px-5 py-2.5 text-sm font-semibold text-white"
              >
                متابعة إلى الدفع ورفع الإثبات
              </button>
            ) : (
              <button
                type="submit"
                form="checkout-form"
                disabled={submitting || paymentMethods.length === 0}
                className="neon-gradient-btn flex min-h-[46px] w-full items-center justify-center rounded-xl px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
              >
                {submitting ? 'جاري تسجيل الطلب...' : 'تأكيد الطلب وإرسال الإثبات'}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
