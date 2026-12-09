export type OrderStatus = 'pending' | 'approved' | 'delivered' | 'rejected';

export interface Product {
  id: string;
  name: string;
  nameAr: string;
  category: string;
  descriptionAr: string;
  priceUsd: number;
  stock: number;
  isAvailable: boolean;
  deliveryNoteAr: string;
  imageUrl: string;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface PaymentMethod {
  id: string;
  nameAr: string;
  type: 'crypto' | 'wallet' | 'bank' | 'other';
  network: string;
  walletAddress: string;
  instructionsAr: string;
  isActive: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface OrderItem {
  id: string;
  orderId: string;
  productId: string;
  productName: string;
  productNameAr: string;
  unitPriceUsd: number;
  quantity: number;
}

export interface OrderRecord {
  id: string;
  orderNumber: string;
  customerName: string;
  discordUsername: string;
  customerEmail?: string;
  notes: string;
  paymentMethodId: string;
  paymentMethodName: string;
  paymentNetwork: string;
  paymentAddress: string;
  totalUsd: number;
  proofUrl: string;
  status: OrderStatus;
  adminNote: string;
  createdAt: string;
  updatedAt: string;
  items: OrderItem[];
}

export interface CartItem {
  product: Product;
  quantity: number;
}

export interface AdminStatus {
  configured: boolean;
  envOverride: boolean;
  authenticated: boolean;
  username: string | null;
}

export interface AdminOverview {
  orders: OrderRecord[];
  products: Product[];
  paymentMethods: PaymentMethod[];
  stats: {
    totalOrders: number;
    pendingOrders: number;
    approvedOrders: number;
    deliveredOrders: number;
    rejectedOrders: number;
    revenueUsd: number;
  };
}
