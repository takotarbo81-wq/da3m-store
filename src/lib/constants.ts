import type { OrderStatus } from '../types';

export const DISCORD_INVITE_URL = 'https://discord.gg/kDN9Y5WFUw';

export const ORDER_STATUS_META: Record<
  OrderStatus,
  { label: string; description: string; colorClass: string; borderClass: string }
> = {
  pending: {
    label: 'قيد المراجعة',
    description: 'تم استلام طلبك وإثبات التحويل، وبانتظار مراجعة الإدارة في سيرفر Discord.',
    colorClass: 'text-amber-300',
    borderClass: 'border-amber-400/30 bg-amber-500/10',
  },
  approved: {
    label: 'تم قبول الطلب',
    description: 'تم تأكيد استلام التحويل بنجاح وجارٍ تجهيز وتسليم طلبك.',
    colorClass: 'text-sky-300',
    borderClass: 'border-sky-400/30 bg-sky-500/10',
  },
  delivered: {
    label: 'تم التسليم',
    description: 'تم تسليم طلبك بالكامل. شكراً لتعاملك مع DA3M STORE.',
    colorClass: 'text-emerald-300',
    borderClass: 'border-emerald-400/30 bg-emerald-500/10',
  },
  rejected: {
    label: 'مرفوض',
    description: 'تم رفض الطلب أو إلغاؤه. راجع ملاحظة الإدارة أو تواصل عبر تكت Discord.',
    colorClass: 'text-rose-300',
    borderClass: 'border-rose-400/30 bg-rose-500/10',
  },
};

export function formatUsd(amount: number): string {
  return `$${Number(amount).toFixed(2)}`;
}

export function formatDateAr(iso: string): string {
  try {
    return new Intl.DateTimeFormat('ar-SA', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}
