import crypto from 'node:crypto';
import type { PaymentMethod, Product } from '../types';

export function getInitialProducts(now: string): Product[] {
  return [
    {
      id: 'visa',
      name: 'Visa',
      nameAr: 'بطاقة Visa افتراضية',
      category: 'بطاقات مسبقة الدفع',
      descriptionAr:
        'بطاقة فيزا رقمية مفعّلة للاستخدام العالمي، تدعم التفعيلات والاشتراكات والمتاجر الإلكترونية بأعلى موثوقية.',
      priceUsd: 15.0,
      stock: 12,
      isAvailable: true,
      deliveryNoteAr: 'يتم تسليم بيانات البطاقة وتفعيلها مباشرة عبر تكت Discord بعد تأكيد الدفع.',
      imageUrl: '/src/assets/images/product_visa_card_1796809279779.jpg',
      sortOrder: 1,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'nitro',
      name: 'Nitro',
      nameAr: 'اشتراك Discord Nitro',
      category: 'اشتراكات Discord',
      descriptionAr:
        'اشتراك Discord Nitro كامل المزايا (بوستات السيرفر، إيموجي متحركة، بث بدقة عالية، وملف شخصي مخصص).',
      priceUsd: 9.99,
      stock: 25,
      isAvailable: true,
      deliveryNoteAr: 'تسليم فوري لرابط التفعيل أو الشحن المباشر داخل تكت Discord.',
      imageUrl: '/src/assets/images/product_discord_nitro_1796809280237.jpg',
      sortOrder: 2,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'netflix',
      name: 'Netflix',
      nameAr: 'اشتراك Netflix 4K',
      category: 'البث والترفيه',
      descriptionAr:
        'حساب وملف شخصي خاص بدقة 4K Ultra HD مع ضمان كامل طوال مدة الاشتراك واستقرار تام.',
      priceUsd: 6.5,
      stock: 18,
      isAvailable: true,
      deliveryNoteAr: 'يتم إرسال بيانات الدخول والضمان داخل التكت فور اعتماد التحويل.',
      imageUrl: '/src/assets/images/product_netflix_4k_1796809281028.jpg',
      sortOrder: 3,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'crunchyroll',
      name: 'Crunchyroll',
      nameAr: 'اشتراك Crunchyroll Mega Fan',
      category: 'البث والترفيه',
      descriptionAr:
        'اشتراك Crunchyroll الرسمي لمشاهدة جميع الأنميات بأعلى جودة وبدون إعلانات مع دعم المشاهدة أوفلاين.',
      priceUsd: 4.5,
      stock: 20,
      isAvailable: true,
      deliveryNoteAr: 'تسليم حساب/تفعيل خاص مضمون عبر تكت الدعم في سيرفر Discord.',
      imageUrl: '/src/assets/images/product_crunchyroll_pass_1796809281698.jpg',
      sortOrder: 4,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'steam',
      name: 'Steam',
      nameAr: 'رصيد وبطاقة Steam',
      category: 'الألعاب والبطاقات',
      descriptionAr:
        'بطاقة شحن رصيد Steam أصلية لشراء الألعاب والإضافات وعناصر السوق مباشرة لحسابك.',
      priceUsd: 20.0,
      stock: 15,
      isAvailable: true,
      deliveryNoteAr: 'يتم تسليم كود البطاقة الرقمي فوراً في تكت الطلب بعد مراجعة الإثبات.',
      imageUrl: '/src/assets/images/product_steam_wallet_1796809281007.jpg',
      sortOrder: 5,
      createdAt: now,
      updatedAt: now,
    },
  ];
}

export function getInitialPaymentMethods(now: string): PaymentMethod[] {
  return [
    {
      id: 'usdt-trc20',
      nameAr: 'تحويل USDT — شبكة TRON',
      type: 'crypto',
      network: 'TRC20 (TRON)',
      walletAddress: 'TDA3MStoreTRC20WalletAddressConfigureInAdmin',
      instructionsAr:
        'حوّل إجمالي قيمة الطلب بعملة USDT على شبكة TRC20 حصراً. تأكد من شمول رسوم الشبكة ثم ارفع صورة إثبات التحويل وافتح تكت باسم "تم تحويل المبلغ" في Discord.',
      isActive: true,
      sortOrder: 1,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'usdt-bep20',
      nameAr: 'تحويل USDT — شبكة BNB Smart Chain',
      type: 'crypto',
      network: 'BEP20 (BSC)',
      walletAddress: '0xDA3MStoreBEP20WalletAddressConfigureInAdmin',
      instructionsAr:
        'أرسل المبلغ المطلوب بعملة USDT عبر شبكة BEP20 (BSC). التقط صورة توضح نجاح التحويل ورقم العملية (TxID) وارفعها عند إتمام الطلب.',
      isActive: true,
      sortOrder: 2,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'ltc-main',
      nameAr: 'تحويل Litecoin (LTC)',
      type: 'crypto',
      network: 'Litecoin Network',
      walletAddress: 'ltc1qda3mstorewalletconfigureinadminpanel',
      instructionsAr:
        'أرسل القيمة المعادلة بعملة Litecoin (LTC) إلى عنوان المحفظة أعلاه، ثم أرفق صورة الإثبات وتوجّه لفتح التكت في سيرفر Discord.',
      isActive: true,
      sortOrder: 3,
      createdAt: now,
      updatedAt: now,
    },
  ];
}

export function generateOrderNumberCandidate(): string {
  const alphabet = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  const bytes = crypto.randomBytes(6);
  let suffix = '';
  for (let i = 0; i < 6; i++) {
    suffix += alphabet[bytes[i] % alphabet.length];
  }
  return `DA3M-${suffix}`;
}
