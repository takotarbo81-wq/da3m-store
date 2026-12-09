import crypto from 'node:crypto';
import { cert, getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';
import { isValidProofFilename } from './security';
import { generateOrderNumberCandidate, getInitialPaymentMethods, getInitialProducts } from './seedData';
import type {
  CreateOrderInput,
  CreatePaymentMethodInput,
  CreateProductInput,
  ProofBinaryResult,
  StoreAdapter,
  UpdatePaymentMethodInput,
  UpdateProductInput,
} from './storeTypes';
import type { AdminOverview, OrderItem, OrderRecord, OrderStatus, PaymentMethod, Product } from '../types';

interface StoredOrderDoc {
  id: string;
  orderNumber: string;
  customerName: string;
  discordUsername: string;
  customerEmail: string;
  notes: string;
  paymentMethodId: string;
  paymentMethodName: string;
  paymentNetwork: string;
  paymentAddress: string;
  totalUsd: number;
  proofFilename: string;
  proofToken: string;
  status: OrderStatus;
  adminNote: string;
  createdAt: string;
  updatedAt: string;
  items: OrderItem[];
}

export function hasFirebaseServerCredentials(): boolean {
  return Boolean(
    process.env.FIREBASE_PROJECT_ID?.trim() &&
      process.env.FIREBASE_CLIENT_EMAIL?.trim() &&
      process.env.FIREBASE_PRIVATE_KEY?.trim()
  );
}

export class FirestoreStore implements StoreAdapter {
  readonly backendName = 'firestore' as const;
  private db: Firestore | null = null;
  private seededPromise: Promise<void> | null = null;

  private getDb(): Firestore {
    if (this.db) return this.db;

    const projectId = process.env.FIREBASE_PROJECT_ID?.trim() || '';
    const clientEmail = process.env.FIREBASE_CLIENT_EMAIL?.trim() || '';
    const privateKeyRaw = process.env.FIREBASE_PRIVATE_KEY?.trim() || '';
    const privateKey = privateKeyRaw.replace(/\\n/g, '\n');

    if (!projectId || !clientEmail || !privateKey) {
      throw new Error('بيانات اتصال Firebase Admin غير مكتملة في متغيرات البيئة.');
    }

    const app = getApps().length
      ? getApp()
      : initializeApp({
          credential: cert({ projectId, clientEmail, privateKey }),
          projectId,
        });

    const databaseId = process.env.FIREBASE_DATABASE_ID?.trim();
    this.db = databaseId && databaseId !== '(default)' ? getFirestore(app, databaseId) : getFirestore(app);
    return this.db;
  }

  async init(): Promise<void> {
    if (!this.seededPromise) {
      this.seededPromise = this.seedOnce();
    }
    return this.seededPromise;
  }

  private async seedOnce(): Promise<void> {
    const db = this.getDb();
    const sentinelRef = db.collection('meta').doc('seeded');
    const sentinelSnap = await sentinelRef.get();
    if (sentinelSnap.exists) return;

    const now = new Date().toISOString();
    const batch = db.batch();

    for (const p of getInitialProducts(now)) {
      batch.set(db.collection('products').doc(p.id), p, { merge: true });
    }
    for (const pm of getInitialPaymentMethods(now)) {
      batch.set(db.collection('payment_methods').doc(pm.id), pm, { merge: true });
    }
    batch.set(sentinelRef, { seededAt: now });
    await batch.commit();
  }

  private toOrderResponse(docData: StoredOrderDoc, includeSensitive: boolean): OrderRecord {
    return {
      id: docData.id,
      orderNumber: docData.orderNumber,
      customerName: docData.customerName,
      discordUsername: docData.discordUsername,
      ...(includeSensitive ? { customerEmail: docData.customerEmail } : {}),
      notes: docData.notes,
      paymentMethodId: docData.paymentMethodId,
      paymentMethodName: docData.paymentMethodName,
      paymentNetwork: docData.paymentNetwork,
      paymentAddress: docData.paymentAddress,
      totalUsd: docData.totalUsd,
      proofUrl: `/api/proofs/${docData.proofFilename}?token=${encodeURIComponent(docData.proofToken)}`,
      status: docData.status,
      adminNote: docData.adminNote,
      createdAt: docData.createdAt,
      updatedAt: docData.updatedAt,
      items: docData.items || [],
    };
  }

  async getPublicStorefront(): Promise<{ products: Product[]; paymentMethods: PaymentMethod[] }> {
    const db = this.getDb();
    const [prodSnap, paySnap] = await Promise.all([
      db.collection('products').orderBy('sortOrder', 'asc').get(),
      db.collection('payment_methods').where('isActive', '==', true).get(),
    ]);

    const products = prodSnap.docs.map((d) => d.data() as Product);
    const paymentMethods = paySnap.docs
      .map((d) => d.data() as PaymentMethod)
      .sort((a, b) => a.sortOrder - b.sortOrder);

    return { products, paymentMethods };
  }

  async createOrderAtomic(input: CreateOrderInput): Promise<OrderRecord> {
    const db = this.getDb();

    if (!isValidProofFilename(input.proof.filename)) {
      throw new Error('VALIDATION:اسم ملف الإثبات غير صالح.');
    }

    const paySnap = await db.collection('payment_methods').doc(input.paymentMethodId).get();
    if (!paySnap.exists) {
      throw new Error('VALIDATION:طريقة الدفع المختارة غير متاحة.');
    }
    const paymentMethod = paySnap.data() as PaymentMethod;
    if (!paymentMethod.isActive) {
      throw new Error('VALIDATION:طريقة الدفع المختارة غير مفعلة حالياً.');
    }

    let orderNumber = generateOrderNumberCandidate();
    for (let i = 0; i < 8; i++) {
      const existingCheck = await db.collection('orders').where('orderNumber', '==', orderNumber).limit(1).get();
      if (existingCheck.empty) break;
      orderNumber = generateOrderNumberCandidate();
    }

    const orderId = crypto.randomUUID();
    const proofToken = crypto.randomBytes(16).toString('hex');
    const now = new Date().toISOString();

    const createdDoc = await db.runTransaction(async (tx) => {
      let computedTotal = 0;
      const lineItems: OrderItem[] = [];
      const productSnapshots: { ref: FirebaseFirestore.DocumentReference; product: Product; quantity: number }[] = [];

      // All reads before writes inside Firestore transaction
      for (const reqItem of input.items) {
        const ref = db.collection('products').doc(reqItem.productId);
        const snap = await tx.get(ref);
        if (!snap.exists) {
          throw new Error(`CONFLICT:المنتج المطلوب (${reqItem.productId}) غير موجود.`);
        }
        const product = snap.data() as Product;
        if (!product.isAvailable) {
          throw new Error(`CONFLICT:المنتج "${product.nameAr}" محدد كغير متوفر حالياً.`);
        }
        if (product.stock < reqItem.quantity) {
          throw new Error(`CONFLICT:المخزون المتاح من "${product.nameAr}" هو ${product.stock} فقط.`);
        }
        productSnapshots.push({ ref, product, quantity: reqItem.quantity });
      }

      for (const entry of productSnapshots) {
        tx.update(entry.ref, {
          stock: entry.product.stock - entry.quantity,
          updatedAt: now,
        });
        computedTotal = Number((computedTotal + entry.product.priceUsd * entry.quantity).toFixed(2));
        lineItems.push({
          id: crypto.randomUUID(),
          orderId,
          productId: entry.product.id,
          productName: entry.product.name,
          productNameAr: entry.product.nameAr,
          unitPriceUsd: entry.product.priceUsd,
          quantity: entry.quantity,
        });
      }

      const orderDoc: StoredOrderDoc = {
        id: orderId,
        orderNumber,
        customerName: input.customerName,
        discordUsername: input.discordUsername,
        customerEmail: input.customerEmail,
        notes: input.notes,
        paymentMethodId: paymentMethod.id,
        paymentMethodName: paymentMethod.nameAr,
        paymentNetwork: paymentMethod.network,
        paymentAddress: paymentMethod.walletAddress,
        totalUsd: computedTotal,
        proofFilename: input.proof.filename,
        proofToken,
        status: 'pending',
        adminNote: '',
        createdAt: now,
        updatedAt: now,
        items: lineItems,
      };

      tx.set(db.collection('orders').doc(orderId), orderDoc);
      tx.set(db.collection('order_proofs').doc(input.proof.filename), {
        filename: input.proof.filename,
        contentType: input.proof.contentType,
        base64Data: input.proof.buffer.toString('base64'),
        proofToken,
        createdAt: now,
      });

      return orderDoc;
    });

    return this.toOrderResponse(createdDoc, false);
  }

  async trackOrder(orderNumber: string): Promise<OrderRecord | null> {
    const snap = await this.getDb()
      .collection('orders')
      .where('orderNumber', '==', orderNumber)
      .limit(1)
      .get();
    if (snap.empty) return null;
    return this.toOrderResponse(snap.docs[0].data() as StoredOrderDoc, false);
  }

  async getProofByFilename(filename: string): Promise<ProofBinaryResult | null> {
    if (!isValidProofFilename(filename)) return null;
    const snap = await this.getDb().collection('order_proofs').doc(filename).get();
    if (!snap.exists) return null;
    const data = snap.data() as { base64Data: string; contentType: string; proofToken: string };
    return {
      buffer: Buffer.from(data.base64Data, 'base64'),
      contentType: data.contentType,
      proofToken: data.proofToken,
    };
  }

  async getAdminConfig(): Promise<{ username: string; passwordHash: string } | null> {
    const snap = await this.getDb().collection('admin_config').doc('primary').get();
    if (!snap.exists) return null;
    const data = snap.data() as { username: string; passwordHash: string };
    return { username: data.username, passwordHash: data.passwordHash };
  }

  async createAdminConfig(username: string, passwordHash: string): Promise<boolean> {
    const db = this.getDb();
    const ref = db.collection('admin_config').doc('primary');
    const now = new Date().toISOString();
    try {
      await db.runTransaction(async (tx) => {
        const snap = await tx.get(ref);
        if (snap.exists) {
          throw new Error('ALREADY_EXISTS');
        }
        tx.set(ref, { username, passwordHash, createdAt: now, updatedAt: now });
      });
      return true;
    } catch {
      return false;
    }
  }

  async getAdminOverview(): Promise<AdminOverview> {
    const db = this.getDb();
    const [ordersSnap, prodSnap, paySnap] = await Promise.all([
      db.collection('orders').orderBy('createdAt', 'desc').limit(250).get(),
      db.collection('products').orderBy('sortOrder', 'asc').get(),
      db.collection('payment_methods').orderBy('sortOrder', 'asc').get(),
    ]);

    const orders = ordersSnap.docs.map((d) => this.toOrderResponse(d.data() as StoredOrderDoc, true));
    const products = prodSnap.docs.map((d) => d.data() as Product);
    const paymentMethods = paySnap.docs.map((d) => d.data() as PaymentMethod);

    let pendingOrders = 0;
    let approvedOrders = 0;
    let deliveredOrders = 0;
    let rejectedOrders = 0;
    let revenueUsd = 0;

    for (const o of orders) {
      if (o.status === 'pending') pendingOrders += 1;
      else if (o.status === 'approved') {
        approvedOrders += 1;
        revenueUsd += o.totalUsd;
      } else if (o.status === 'delivered') {
        deliveredOrders += 1;
        revenueUsd += o.totalUsd;
      } else if (o.status === 'rejected') {
        rejectedOrders += 1;
      }
    }

    return {
      orders,
      products,
      paymentMethods,
      stats: {
        totalOrders: orders.length,
        pendingOrders,
        approvedOrders,
        deliveredOrders,
        rejectedOrders,
        revenueUsd: Number(revenueUsd.toFixed(2)),
      },
    };
  }

  async updateOrderStatusAtomic(orderId: string, status: OrderStatus, adminNote?: string): Promise<OrderRecord> {
    const db = this.getDb();
    const orderRef = db.collection('orders').doc(orderId);
    const now = new Date().toISOString();

    const updatedDoc = await db.runTransaction(async (tx) => {
      const orderSnap = await tx.get(orderRef);
      if (!orderSnap.exists) {
        throw new Error('NOT_FOUND');
      }
      const existing = orderSnap.data() as StoredOrderDoc;

      if (existing.status !== 'rejected' && status === 'rejected') {
        const prodSnaps = await Promise.all(
          existing.items.map(async (item) => ({
            ref: db.collection('products').doc(item.productId),
            snap: await tx.get(db.collection('products').doc(item.productId)),
            quantity: item.quantity,
          }))
        );
        for (const p of prodSnaps) {
          if (p.snap.exists) {
            const current = p.snap.data() as Product;
            tx.update(p.ref, { stock: current.stock + p.quantity, updatedAt: now });
          }
        }
      }

      if (existing.status === 'rejected' && status !== 'rejected') {
        const prodSnaps = await Promise.all(
          existing.items.map(async (item) => ({
            ref: db.collection('products').doc(item.productId),
            snap: await tx.get(db.collection('products').doc(item.productId)),
            quantity: item.quantity,
            productId: item.productId,
          }))
        );
        for (const p of prodSnaps) {
          if (!p.snap.exists) {
            throw new Error(`STOCK_UNAVAILABLE:${p.productId}`);
          }
          const current = p.snap.data() as Product;
          if (current.stock < p.quantity) {
            throw new Error(`STOCK_UNAVAILABLE:${current.nameAr}`);
          }
        }
        for (const p of prodSnaps) {
          const current = p.snap.data() as Product;
          tx.update(p.ref, { stock: current.stock - p.quantity, updatedAt: now });
        }
      }

      const nextNote = adminNote !== undefined ? adminNote : existing.adminNote;
      tx.update(orderRef, { status, adminNote: nextNote, updatedAt: now });

      return { ...existing, status, adminNote: nextNote, updatedAt: now };
    });

    return this.toOrderResponse(updatedDoc, true);
  }

  async createProduct(input: CreateProductInput): Promise<Product> {
    const db = this.getDb();
    const slugBase = input.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'product';
    const id = `${slugBase}-${crypto.randomBytes(3).toString('hex')}`;
    const now = new Date().toISOString();

    const snap = await db.collection('products').orderBy('sortOrder', 'desc').limit(1).get();
    const maxSort = snap.empty ? 0 : (snap.docs[0].data() as Product).sortOrder || 0;

    const product: Product = {
      id,
      name: input.name,
      nameAr: input.nameAr,
      category: input.category,
      descriptionAr: input.descriptionAr,
      deliveryNoteAr: input.deliveryNoteAr,
      priceUsd: Number(input.priceUsd.toFixed(2)),
      stock: input.stock,
      isAvailable: input.isAvailable,
      imageUrl: input.imageUrl,
      sortOrder: maxSort + 1,
      createdAt: now,
      updatedAt: now,
    };

    await db.collection('products').doc(id).set(product);
    return product;
  }

  async updateProduct(id: string, input: UpdateProductInput): Promise<Product | null> {
    const db = this.getDb();
    const ref = db.collection('products').doc(id);
    const snap = await ref.get();
    if (!snap.exists) return null;

    const existing = snap.data() as Product;
    const now = new Date().toISOString();
    const updated: Product = {
      ...existing,
      name: input.name ?? existing.name,
      nameAr: input.nameAr ?? existing.nameAr,
      category: input.category ?? existing.category,
      descriptionAr: input.descriptionAr ?? existing.descriptionAr,
      deliveryNoteAr: input.deliveryNoteAr ?? existing.deliveryNoteAr,
      priceUsd: input.priceUsd !== undefined ? Number(input.priceUsd.toFixed(2)) : existing.priceUsd,
      stock: input.stock ?? existing.stock,
      isAvailable: input.isAvailable ?? existing.isAvailable,
      imageUrl: input.imageUrl ?? existing.imageUrl,
      updatedAt: now,
    };

    await ref.set(updated);
    return updated;
  }

  async deleteProduct(id: string): Promise<'ok' | 'not_found' | 'in_use'> {
    const db = this.getDb();
    const ref = db.collection('products').doc(id);
    const snap = await ref.get();
    if (!snap.exists) return 'not_found';

    const ordersSnap = await db.collection('orders').limit(250).get();
    const used = ordersSnap.docs.some((d) =>
      ((d.data() as StoredOrderDoc).items || []).some((it) => it.productId === id)
    );
    if (used) return 'in_use';

    await ref.delete();
    return 'ok';
  }

  async createPaymentMethod(input: CreatePaymentMethodInput): Promise<PaymentMethod> {
    const db = this.getDb();
    const id = `pay-${crypto.randomBytes(4).toString('hex')}`;
    const now = new Date().toISOString();

    const snap = await db.collection('payment_methods').orderBy('sortOrder', 'desc').limit(1).get();
    const maxSort = snap.empty ? 0 : (snap.docs[0].data() as PaymentMethod).sortOrder || 0;

    const pm: PaymentMethod = {
      id,
      nameAr: input.nameAr,
      type: input.type,
      network: input.network,
      walletAddress: input.walletAddress,
      instructionsAr: input.instructionsAr,
      isActive: input.isActive,
      sortOrder: maxSort + 1,
      createdAt: now,
      updatedAt: now,
    };

    await db.collection('payment_methods').doc(id).set(pm);
    return pm;
  }

  async updatePaymentMethod(id: string, input: UpdatePaymentMethodInput): Promise<PaymentMethod | null> {
    const db = this.getDb();
    const ref = db.collection('payment_methods').doc(id);
    const snap = await ref.get();
    if (!snap.exists) return null;

    const existing = snap.data() as PaymentMethod;
    const now = new Date().toISOString();
    const updated: PaymentMethod = {
      ...existing,
      nameAr: input.nameAr ?? existing.nameAr,
      type: input.type ?? existing.type,
      network: input.network ?? existing.network,
      walletAddress: input.walletAddress ?? existing.walletAddress,
      instructionsAr: input.instructionsAr ?? existing.instructionsAr,
      isActive: input.isActive ?? existing.isActive,
      updatedAt: now,
    };

    await ref.set(updated);
    return updated;
  }

  async deletePaymentMethod(id: string): Promise<'ok' | 'not_found' | 'in_use'> {
    const db = this.getDb();
    const ref = db.collection('payment_methods').doc(id);
    const snap = await ref.get();
    if (!snap.exists) return 'not_found';

    const ordersSnap = await db.collection('orders').where('paymentMethodId', '==', id).limit(1).get();
    if (!ordersSnap.empty) return 'in_use';

    await ref.delete();
    return 'ok';
  }
}
