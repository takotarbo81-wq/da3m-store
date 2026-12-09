import { useState } from 'react';
import { Menu, ShoppingBag, X } from 'lucide-react';
import { DISCORD_INVITE_URL } from '../lib/constants';

interface NavbarProps {
  activeView: 'store' | 'admin';
  onNavigateView: (view: 'store' | 'admin', sectionId?: string) => void;
  cartCount: number;
  onOpenCart: () => void;
}

export function Navbar({ activeView, onNavigateView, cartCount, onOpenCart }: NavbarProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleLinkClick = (view: 'store' | 'admin', sectionId?: string) => {
    setMobileMenuOpen(false);
    onNavigateView(view, sectionId);
  };

  return (
    <header className="sticky top-0 z-40 h-16 border-b border-white/[0.08] bg-[#05050A]/85 backdrop-blur-xl">
      <div className="mx-auto flex h-full max-w-7xl items-center justify-between gap-8 px-4 sm:px-6">
        {/* Zone 1: Single-line Brand Wordmark */}
        <button
          type="button"
          onClick={() => handleLinkClick('store', 'top')}
          className="font-display text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 rounded-md"
        >
          DA3M STORE
        </button>

        {/* Zone 2: Clean text navigation links */}
        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-300">
          <button
            type="button"
            onClick={() => handleLinkClick('store', 'catalog')}
            className={`whitespace-nowrap shrink-0 py-1 transition-colors hover:text-white hover:underline underline-offset-8 decoration-violet-400 ${
              activeView === 'store' ? 'text-white' : 'text-slate-300'
            }`}
          >
            المتجر
          </button>
          <button
            type="button"
            onClick={() => handleLinkClick('store', 'track-order')}
            className="whitespace-nowrap shrink-0 py-1 transition-colors hover:text-white hover:underline underline-offset-8 decoration-blue-400"
          >
            تتبع الطلب
          </button>
          <button
            type="button"
            onClick={() => handleLinkClick('store', 'payment-info')}
            className="whitespace-nowrap shrink-0 py-1 transition-colors hover:text-white hover:underline underline-offset-8 decoration-violet-400"
          >
            طرق الدفع
          </button>
          <a
            href={DISCORD_INVITE_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="whitespace-nowrap shrink-0 py-1 transition-colors hover:text-white hover:underline underline-offset-8 decoration-blue-400"
          >
            الدعم
          </a>
          <button
            type="button"
            onClick={() => handleLinkClick('admin')}
            className={`whitespace-nowrap shrink-0 py-1 transition-colors hover:text-white hover:underline underline-offset-8 decoration-violet-400 ${
              activeView === 'admin' ? 'text-violet-300 underline' : 'text-slate-300'
            }`}
          >
            لوحة الإدارة
          </button>
        </nav>

        {/* Zone 3: Single Primary Action + Mobile Menu Trigger */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenCart}
            className="neon-gradient-btn flex items-center gap-2 rounded-lg px-4 py-2 text-xs sm:text-sm font-semibold text-white whitespace-nowrap shrink-0 min-h-[40px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
            aria-label="فتح سلة المشتريات"
          >
            <ShoppingBag className="h-4 w-4 shrink-0" />
            <span>السلة</span>
            <span className="font-mono-num text-xs opacity-90">({cartCount})</span>
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            className="md:hidden flex h-10 w-10 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-slate-200 hover:bg-white/10"
            aria-label={mobileMenuOpen ? 'إغلاق القائمة' : 'فتح القائمة'}
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="md:hidden border-b border-white/10 bg-[#080912]/95 backdrop-blur-xl px-4 py-4">
          <div className="flex flex-col gap-2 text-sm font-medium text-slate-200">
            <button
              type="button"
              onClick={() => handleLinkClick('store', 'catalog')}
              className="flex min-h-[44px] items-center justify-between rounded-lg px-3 py-2 text-right hover:bg-white/5"
            >
              <span>المتجر</span>
            </button>
            <button
              type="button"
              onClick={() => handleLinkClick('store', 'track-order')}
              className="flex min-h-[44px] items-center justify-between rounded-lg px-3 py-2 text-right hover:bg-white/5"
            >
              <span>تتبع الطلب</span>
            </button>
            <button
              type="button"
              onClick={() => handleLinkClick('store', 'payment-info')}
              className="flex min-h-[44px] items-center justify-between rounded-lg px-3 py-2 text-right hover:bg-white/5"
            >
              <span>طرق الدفع</span>
            </button>
            <a
              href={DISCORD_INVITE_URL}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setMobileMenuOpen(false)}
              className="flex min-h-[44px] items-center justify-between rounded-lg px-3 py-2 text-right hover:bg-white/5"
            >
              <span>الدعم عبر Discord</span>
            </a>
            <button
              type="button"
              onClick={() => handleLinkClick('admin')}
              className="flex min-h-[44px] items-center justify-between rounded-lg px-3 py-2 text-right text-violet-300 hover:bg-white/5"
            >
              <span>لوحة تحكم الإدارة</span>
            </button>
          </div>
        </div>
      )}
    </header>
  );
}
