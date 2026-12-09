import { useState } from 'react';
import { PackageCheck, Plus, ShieldAlert, X } from 'lucide-react';
import { formatUsd } from '../lib/constants';
import type { Product } from '../types';

interface ProductDetailModalProps {
  product: Product | null;
  onClose: () => void;
  onAddToCart: (product: Product, quantity: number) => void;
}

export function ProductDetailModal({ product, onClose, onAddToCart }: ProductDetailModalProps) {
  const [quantity, setQuantity] = useState(1);
  const [imgError, setImgError] = useState(false);

  if (!product) return null;

  const inStock = product.isAvailable && product.stock > 0;
  const maxQty = Math.max(1, Math.min(20, product.stock));

  const handleAdd = () => {
    if (!inStock) return;
    onAddToCart(product, Math.min(quantity, maxQty));
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label={product.nameAr}
    >
      <div className="glass-panel relative w-full max-w-2xl overflow-hidden rounded-2xl">
        <button
          type="button"
          onClick={onClose}
          className="absolute left-4 top-4 z-10 flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-black/60 text-slate-300 hover:bg-white/10 hover:text-white"
          aria-label="إغلاق"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="grid grid-cols-1 md:grid-cols-2">
          <div className="relative aspect-[4/3] md:aspect-auto md:h-full bg-[#090A12]">
            {!imgError ? (
              <img
                src={product.imageUrl}
                alt={product.nameAr}
                referrerPolicy="no-referrer"
                onError={() => setImgError(true)}
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full min-h-[220px] flex-col items-center justify-center bg-gradient-to-br from-violet-950/60 to-blue-950/60 p-6">
                <span className="font-display text-2xl font-bold text-white">{product.name}</span>
              </div>
            )}
          </div>

          <div className="flex flex-col justify-between p-6">
            <div>
              <div className="flex items-center gap-2 text-xs text-slate-400">
                <span>{product.category}</span>
                <span aria-hidden="true">·</span>
                {inStock ? (
                  <span className="inline-flex items-center gap-1 text-blue-300">
                    <PackageCheck className="h-3.5 w-3.5" />
                    <span className="tabular-nums">متوفر ({product.stock})</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-rose-400">
                    <ShieldAlert className="h-3.5 w-3.5" />
                    <span>غير متوفر حالياً</span>
                  </span>
                )}
              </div>

              <h2 className="mt-2 font-display text-2xl font-bold text-white">
                {product.name}
              </h2>
              <p className="text-sm font-medium text-violet-300">{product.nameAr}</p>

              <p className="mt-4 text-sm leading-relaxed text-slate-300">
                {product.descriptionAr}
              </p>

              <div className="mt-4 rounded-xl border border-white/[0.08] bg-white/[0.03] p-3.5">
                <div className="text-xs font-semibold text-blue-300">آلية التسليم</div>
                <p className="mt-1 text-xs leading-relaxed text-slate-300">
                  {product.deliveryNoteAr}
                </p>
              </div>
            </div>

            <div className="mt-6 border-t border-white/[0.08] pt-4">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-xs text-slate-400">السعر</div>
                  <div className="font-mono-num text-2xl font-bold text-white">
                    {formatUsd(product.priceUsd)}
                  </div>
                </div>

                {inStock && (
                  <div className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] p-1">
                    <button
                      type="button"
                      onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                      className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-200 hover:bg-white/10"
                      aria-label="إنقاص الكمية"
                    >
                      -
                    </button>
                    <span className="font-mono-num w-8 text-center text-sm font-semibold text-white">
                      {quantity}
                    </span>
                    <button
                      type="button"
                      onClick={() => setQuantity((q) => Math.min(maxQty, q + 1))}
                      className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-200 hover:bg-white/10"
                      aria-label="زيادة الكمية"
                    >
                      +
                    </button>
                  </div>
                )}
              </div>

              <button
                type="button"
                disabled={!inStock}
                onClick={handleAdd}
                className={`mt-4 flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold ${
                  inStock
                    ? 'neon-gradient-btn text-white'
                    : 'cursor-not-allowed border border-white/10 bg-white/[0.03] text-slate-500'
                }`}
              >
                {inStock ? (
                  <>
                    <Plus className="h-4 w-4" />
                    <span>إضافة إلى السلة</span>
                  </>
                ) : (
                  <span>المنتج غير متوفر حالياً</span>
                )}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
