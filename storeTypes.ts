import type { AdminOverview, OrderRecord, OrderStatus, PaymentMethod, Product } from '../types';

export interface CreateOrderInput {
  customerName: string;
  discordUsername: string;
  customerEmail: string;
  notes: string;
  paymentMethodId: string;
  items: { productId: string; quantity: number }[];
  proof: {
    filename: string;
    contentType: string;
    buffer: Buffer;
  };
}

export interface CreateProductInput {
  name: string;
  nameAr: string;
  category: string;
  descriptionAr: string;
  deliveryNoteAr: string;
  priceUsd: number;
  stock: number;
  isAvailable: boolean;
  imageUrl: string;
}

export interface UpdateProductInput {
  name?: string;
  nameAr?: string;
  category?: string;
  descriptionAr?: string;
  deliveryNoteAr?: string;
  priceUsd?: number;
  stock?: number;
  isAvailable?: boolean;
  imageUrl?: string;
}

export interface CreatePaymentMethodInput {
  nameAr: string;
  type: PaymentMethod['type'];
  network: string;
  walletAddress: string;
  instructionsAr: string;
  isActive: boolean;
}

export interface UpdatePaymentMethodInput {
  nameAr?: string;
  type?: PaymentMethod['type'];
  network?: string;
  walletAddress?: string;
  instructionsAr?: string;
  isActive?: boolean;
}

export interface ProofBinaryResult {
  buffer: Buffer;
  contentType: string;
  proofToken: string;
}

export interface StoreAdapter {
  readonly backendName: 'sqlite' | 'firestore';
  init(): Promise<void>;
  getPublicStorefront(): Promise<{ products: Product[]; paymentMethods: PaymentMethod[] }>;
  createOrderAtomic(input: CreateOrderInput): Promise<OrderRecord>;
  trackOrder(orderNumber: string): Promise<OrderRecord | null>;
  getProofByFilename(filename: string): Promise<ProofBinaryResult | null>;
  getAdminConfig(): Promise<{ username: string; passwordHash: string } | null>;
  createAdminConfig(username: string, passwordHash: string): Promise<boolean>;
  getAdminOverview(): Promise<AdminOverview>;
  updateOrderStatusAtomic(orderId: string, status: OrderStatus, adminNote?: string): Promise<OrderRecord>;
  createProduct(input: CreateProductInput): Promise<Product>;
  updateProduct(id: string, input: UpdateProductInput): Promise<Product | null>;
  deleteProduct(id: string): Promise<'ok' | 'not_found' | 'in_use'>;
  createPaymentMethod(input: CreatePaymentMethodInput): Promise<PaymentMethod>;
  updatePaymentMethod(id: string, input: UpdatePaymentMethodInput): Promise<PaymentMethod | null>;
  deletePaymentMethod(id: string): Promise<'ok' | 'not_found' | 'in_use'>;
}
