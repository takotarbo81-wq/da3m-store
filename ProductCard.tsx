import { useState } from 'react';
import { PackageCheck, Plus, ShieldAlert } from 'lucide-react';
import { formatUsd } from '../lib/constants';
import type { Product } from '../types';

interface ProductCardProps {
  product: Product;
  onAddToCart: (product: Product) => void;
  onOpenDetail: (product: Product) => void;
}

export function ProductCard({ product, onAddToCart, onOpenDetail }: ProductCardProps) {
  const [imgError, setImgError] = useState(false);
  const inStock = product.isAvailable && product.stock > 0;

  return (
    <article className="glass-panel glass-panel-hover flex flex-col overflow-hidden rounded-2xl">
      {/* Product Image */}
      <button
        type="button"
        onClick={() => onOpenDetail(product)}
        className="relative aspect-[4/3] w-full overflow-hidden bg-[#090A12] text-right focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500"
      >
        {!imgError ? (
          <img
            src={product.imageUrl}
            alt={`${product.name} - ${product.nameAr}`}
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className="h-full w-full object-cover transition-transform duration-300 hover:scale-[1.03]"
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-violet-950/60 via-[#0B0C14] to-blue-950/60 p-6 text-center">
            <span className="font-display text-2xl font-bold text-white">{product.name}</span>
            <span className="mt-1 text-xs text-slate-400">{product.nameAr}</span>
          </div>
        )}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-[#090A14] via-[#090A14]/40 to-transparent" />
      </button>

      {/* Card Content */}
      <div className="flex flex-1 flex-col justify-between p-5">
        <div>
          {/* Clean Unboxed Metadata */}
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
                <span>غير متوفر</span>
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={() => onOpenDetail(product)}
            className="mt-2 block text-right focus-visible:outline-none"
          >
            <h3 className="font-display text-lg font-bold text-white transition-colors hover:text-violet-300">
              {product.name} — <span className="font-sans text-base font-semibold text-slate-200">{product.nameAr}</span>
            </h3>
          </button>

          <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-slate-400">
            {product.descriptionAr}
          </p>
        </div>

        <div className="mt-5 flex items-center justify-between gap-4 border-t border-white/[0.07] pt-4">
          <div>
            <div className="text-[11px] text-slate-400">السعر</div>
            <div className="font-mono-num text-xl font-semibold text-white">
              {formatUsd(product.priceUsd)}
            </div>
          </div>

          <button
            type="button"
            disabled={!inStock}
            onClick={() => onAddToCart(product)}
            className={`flex min-h-[42px] items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold whitespace-nowrap shrink-0 transition-all ${
              inStock
                ? 'neon-gradient-btn text-white'
                : 'cursor-not-allowed border border-white/10 bg-white/[0.03] text-slate-500'
            }`}
          >
            {inStock ? (
              <>
                <Plus className="h-4 w-4" />
                <span>أضف للسلة</span>
              </>
            ) : (
              <span>غير متوفر</span>
            )}
          </button>
        </div>
      </div>
    </article>
  );
}
