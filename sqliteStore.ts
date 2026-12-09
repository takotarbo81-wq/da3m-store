import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type DatabaseType from 'better-sqlite3';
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

interface RawProduct {
  id: string;
  name: string;
  nameAr: string;
  category: string;
  descriptionAr: string;
  priceUsd: number;
  stock: number;
  isAvailable: number;
  deliveryNoteAr: string;
  imageUrl: string;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

interface RawPaymentMethod {
  id: string;
  nameAr: string;
  type: PaymentMethod['type'];
  network: string;
  walletAddress: string;
  instructionsAr: string;
  isActive: number;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

interface RawOrder {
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
}

function mapProduct(row: RawProduct): Product {
  return { ...row, isAvailable: row.isAvailable === 1 };
}

function mapPaymentMethod(row: RawPaymentMethod): PaymentMethod {
  return { ...row, isActive: row.isActive === 1 };
}

export class SqliteStore implements StoreAdapter {
  readonly backendName = 'sqlite' as const;
  private db: DatabaseType.Database | null = null;
  private uploadDir = '';
  private initialized = false;

  async init(): Promise<void> {
    if (this.initialized && this.db) return;

    const dataDir = path.resolve(process.cwd(), 'data');
    this.uploadDir = path.resolve(dataDir, 'uploads');
    const dbPath = path.resolve(dataDir, 'da3m_store.db');

    fs.mkdirSync(dataDir, { recursive: true });
    fs.mkdirSync(this.uploadDir, { recursive: true });

    const { default: Database } = await import('better-sqlite3');
    const db = new Database(dbPath);
    db.pragma('journal_mode = WAL');
    db.pragma('foreign_keys = ON');

    db.exec(`
      CREATE TABLE IF NOT EXISTS products (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        nameAr TEXT NOT NULL,
        category TEXT NOT NULL,
        descriptionAr TEXT NOT NULL,
        priceUsd REAL NOT NULL CHECK(priceUsd >= 0),
        stock INTEGER NOT NULL DEFAULT 0 CHECK(stock >= 0),
        isAvailable INTEGER NOT NULL DEFAULT 1,
        deliveryNoteAr TEXT NOT NULL,
        imageUrl TEXT NOT NULL,
        sortOrder INTEGER NOT NULL DEFAULT 0,
        createdAt TEXT NOT NULL,
        updatedAt TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS payment_methods (
        id TEXT PRIMARY KEY,
        nameAr TEXT NOT NULL,
        type TEXT NOT NULL,
        network TEXT NOT NULL,
        walletAddress TEXT NOT NULL,
        instructionsAr TEXT NOT NULL,
        isActive INTEGER NOT NULL DEFAULT 1,
        sortOrder INTEGER NOT NULL DEFAULT 0,
        createdAt TEXT NOT NULL,
        updatedAt TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS orders (
        id TEXT PRIMARY KEY,
        orderNumber TEXT UNIQUE NOT NULL,
        customerName TEXT NOT NULL,
        discordUsername TEXT NOT NULL,
        customerEmail TEXT NOT NULL DEFAULT '',
        notes TEXT NOT NULL DEFAULT '',
        paymentMethodId TEXT NOT NULL REFERENCES payment_methods(id),
        paymentMethodName TEXT NOT NULL,
        paymentNetwork TEXT NOT NULL,
        paymentAddress TEXT NOT NULL,
        totalUsd REAL NOT NULL CHECK(totalUsd >= 0),
        proofFilename TEXT NOT NULL,
        proofToken TEXT NOT NULL,
        status TEXT NOT NULL CHECK(status IN ('pending', 'approved', 'delivered', 'rejected')),
        adminNote TEXT NOT NULL DEFAULT '',
        createdAt TEXT NOT NULL,
        updatedAt TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS order_items (
        id TEXT PRIMARY KEY,
        orderId TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
        productId TEXT NOT NULL REFERENCES products(id),
        productName TEXT NOT NULL,
        productNameAr TEXT NOT NULL,
        unitPriceUsd REAL NOT NULL,
        quantity INTEGER NOT NULL CHECK(quantity > 0)
      );

      CREATE TABLE IF NOT EXISTS admin_config (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        username TEXT NOT NULL DEFAULT 'admin',
        passwordHash TEXT NOT NULL,
        createdAt TEXT NOT NULL,
        updatedAt TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_orders_number ON orders(orderNumber);
      CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);
      CREATE INDEX IF NOT EXISTS idx_order_items_order ON order_items(orderId);
    `);

    const now = new Date().toISOString();
    const productCount = db.prepare('SELECT COUNT(*) AS count FROM products').get() as { count: number };
    if (productCount.count === 0) {
      const insertProduct = db.prepare(`
        INSERT INTO products (
          id, name, nameAr, category, descriptionAr, priceUsd, stock, isAvailable,
          deliveryNoteAr, imageUrl, sortOrder, createdAt, updatedAt
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      const tx = db.transaction(() => {
        for (const p of getInitialProducts(now)) {
          insertProduct.run(
            p.id,
            p.name,
            p.nameAr,
            p.category,
            p.descriptionAr,
            p.priceUsd,
            p.stock,
            p.isAvailable ? 1 : 0,
            p.deliveryNoteAr,
            p.imageUrl,
            p.sortOrder,
            p.createdAt,
            p.updatedAt
          );
        }
      });
      tx();
    }

    const paymentCount = db.prepare('SELECT COUNT(*) AS count FROM payment_methods').get() as { count: number };
    if (paymentCount.count === 0) {
      const insertPayment = db.prepare(`
        INSERT INTO payment_methods (
          id, nameAr, type, network, walletAddress, instructionsAr, isActive, sortOrder, createdAt, updatedAt
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      const tx = db.transaction(() => {
        for (const m of getInitialPaymentMethods(now)) {
          insertPayment.run(
            m.id,
            m.nameAr,
            m.type,
            m.network,
            m.walletAddress,
            m.instructionsAr,
            m.isActive ? 1 : 0,
            m.sortOrder,
            m.createdAt,
            m.updatedAt
          );
        }
      });
      tx();
    }

    this.db = db;
    this.initialized = true;
  }

  private getDb(): DatabaseType.Database {
    if (!this.db) {
      throw new Error('SQLite store is not initialized');
    }
    return this.db;
  }

  private buildOrderResponse(row: RawOrder, includeSensitive: boolean): OrderRecord {
    const items = this.getDb()
      .prepare('SELECT id, orderId, productId, productName, productNameAr, unitPriceUsd, quantity FROM order_items WHERE orderId = ?')
      .all(row.id) as OrderItem[];

    return {
      id: row.id,
      orderNumber: row.orderNumber,
      customerName: row.customerName,
      discordUsername: row.discordUsername,
      ...(includeSensitive ? { customerEmail: row.customerEmail } : {}),
      notes: row.notes,
      paymentMethodId: row.paymentMethodId,
      paymentMethodName: row.paymentMethodName,
      paymentNetwork: row.paymentNetwork,
      paymentAddress: row.paymentAddress,
      totalUsd: row.totalUsd,
      proofUrl: `/api/proofs/${row.proofFilename}?token=${encodeURIComponent(row.proofToken)}`,
      status: row.status,
      adminNote: row.adminNote,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
      items,
    };
  }

  async getPublicStorefront(): Promise<{ products: Product[]; paymentMethods: PaymentMethod[] }> {
    const db = this.getDb();
    const products = (db.prepare('SELECT * FROM products ORDER BY sortOrder ASC, createdAt ASC').all() as RawProduct[]).map(mapProduct);
    const paymentMethods = (
      db.prepare('SELECT * FROM payment_methods WHERE isActive = 1 ORDER BY sortOrder ASC, createdAt ASC').all() as RawPaymentMethod[]
    ).map(mapPaymentMethod);
    return { products, paymentMethods };
  }

  async createOrderAtomic(input: CreateOrderInput): Promise<OrderRecord> {
    const db = this.getDb();

    const paymentMethod = db
      .prepare('SELECT * FROM payment_methods WHERE id = ? AND isActive = 1')
      .get(input.paymentMethodId) as RawPaymentMethod | undefined;
    if (!paymentMethod) {
      throw new Error('VALIDATION:طريقة الدفع المختارة غير متاحة.');
    }

    if (!isValidProofFilename(input.proof.filename)) {
      throw new Error('VALIDATION:اسم ملف الإثبات غير صالح.');
    }
    const targetPath = path.resolve(this.uploadDir, input.proof.filename);
    if (!targetPath.startsWith(this.uploadDir + path.sep)) {
      throw new Error('VALIDATION:مسار الحفظ غير آمن.');
    }
    fs.writeFileSync(targetPath, input.proof.buffer);

    const checkOrderNumStmt = db.prepare('SELECT 1 FROM orders WHERE orderNumber = ?');
    let orderNumber = generateOrderNumberCandidate();
    for (let i = 0; i < 15 && checkOrderNumStmt.get(orderNumber); i++) {
      orderNumber = generateOrderNumberCandidate();
    }

    const orderId = crypto.randomUUID();
    const proofToken = crypto.randomBytes(16).toString('hex');
    const now = new Date().toISOString();

    const tx = db.transaction(() => {
      let computedTotal = 0;
      const lineItems: OrderItem[] = [];
      const selectProd = db.prepare('SELECT * FROM products WHERE id = ?');
      const decrementStock = db.prepare(
        'UPDATE products SET stock = stock - ?, updatedAt = ? WHERE id = ? AND isAvailable = 1 AND stock >= ?'
      );

      for (const reqItem of input.items) {
        const product = selectProd.get(reqItem.productId) as RawProduct | undefined;
        if (!product) {
          throw new Error(`CONFLICT:المنتج المطلوب (${reqItem.productId}) غير موجود.`);
        }
        if (product.isAvailable !== 1) {
          throw new Error(`CONFLICT:المنتج "${product.nameAr}" محدد كغير متوفر حالياً.`);
        }
        if (product.stock < reqItem.quantity) {
          throw new Error(`CONFLICT:المخزون المتاح من "${product.nameAr}" هو ${product.stock} فقط.`);
        }

        const updateRes = decrementStock.run(reqItem.quantity, now, product.id, reqItem.quantity);
        if (updateRes.changes !== 1) {
          throw new Error(`CONFLICT:تعذر حجز الكمية المطلوبة من "${product.nameAr}". يرجى المحاولة مجدداً.`);
        }

        computedTotal = Number((computedTotal + product.priceUsd * reqItem.quantity).toFixed(2));
        lineItems.push({
          id: crypto.randomUUID(),
          orderId,
          productId: product.id,
          productName: product.name,
          productNameAr: product.nameAr,
          unitPriceUsd: product.priceUsd,
          quantity: reqItem.quantity,
        });
      }

      db.prepare(`
        INSERT INTO orders (
          id, orderNumber, customerName, discordUsername, customerEmail, notes,
          paymentMethodId, paymentMethodName, paymentNetwork, paymentAddress,
          totalUsd, proofFilename, proofToken, status, adminNote, createdAt, updatedAt
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', '', ?, ?)
      `).run(
        orderId,
        orderNumber,
        input.customerName,
        input.discordUsername,
        input.customerEmail,
        input.notes,
        paymentMethod.id,
        paymentMethod.nameAr,
        paymentMethod.network,
        paymentMethod.walletAddress,
        computedTotal,
        input.proof.filename,
        proofToken,
        now,
        now
      );

      const insertLine = db.prepare(`
        INSERT INTO order_items (id, orderId, productId, productName, productNameAr, unitPriceUsd, quantity)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `);
      for (const li of lineItems) {
        insertLine.run(li.id, li.orderId, li.productId, li.productName, li.productNameAr, li.unitPriceUsd, li.quantity);
      }
    });

    try {
      tx();
    } catch (err) {
      fs.unlink(targetPath, () => undefined);
      throw err;
    }

    const created = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId) as RawOrder;
    return this.buildOrderResponse(created, false);
  }

  async trackOrder(orderNumber: string): Promise<OrderRecord | null> {
    const row = this.getDb()
      .prepare('SELECT * FROM orders WHERE orderNumber = ?')
      .get(orderNumber) as RawOrder | undefined;
    return row ? this.buildOrderResponse(row, false) : null;
  }

  async getProofByFilename(filename: string): Promise<ProofBinaryResult | null> {
    if (!isValidProofFilename(filename)) return null;
    const resolved = path.resolve(this.uploadDir, filename);
    if (!resolved.startsWith(this.uploadDir + path.sep) || !fs.existsSync(resolved)) {
      return null;
    }

    const order = this.getDb()
      .prepare('SELECT proofToken FROM orders WHERE proofFilename = ?')
      .get(filename) as { proofToken: string } | undefined;
    if (!order) return null;

    const ext = path.extname(filename).toLowerCase();
    const contentType = ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
    return {
      buffer: fs.readFileSync(resolved),
      contentType,
      proofToken: order.proofToken,
    };
  }

  async getAdminConfig(): Promise<{ username: string; passwordHash: string } | null> {
    const row = this.getDb()
      .prepare('SELECT username, passwordHash FROM admin_config WHERE id = 1')
      .get() as { username: string; passwordHash: string } | undefined;
    return row || null;
  }

  async createAdminConfig(username: string, passwordHash: string): Promise<boolean> {
    const now = new Date().toISOString();
    try {
      this.getDb()
        .prepare('INSERT INTO admin_config (id, username, passwordHash, createdAt, updatedAt) VALUES (1, ?, ?, ?, ?)')
        .run(username, passwordHash, now, now);
      return true;
    } catch {
      return false;
    }
  }

  async getAdminOverview(): Promise<AdminOverview> {
    const db = this.getDb();
    const rawOrders = db.prepare('SELECT * FROM orders ORDER BY createdAt DESC LIMIT 250').all() as RawOrder[];
    const orders = rawOrders.map((row) => this.buildOrderResponse(row, true));
    const products = (db.prepare('SELECT * FROM products ORDER BY sortOrder ASC, createdAt ASC').all() as RawProduct[]).map(mapProduct);
    const paymentMethods = (
      db.prepare('SELECT * FROM payment_methods ORDER BY sortOrder ASC, createdAt ASC').all() as RawPaymentMethod[]
    ).map(mapPaymentMethod);

    const statsRow = db
      .prepare(`
        SELECT
          COUNT(*) AS totalOrders,
          SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) AS pendingOrders,
          SUM(CASE WHEN status = 'approved' THEN 1 ELSE 0 END) AS approvedOrders,
          SUM(CASE WHEN status = 'delivered' THEN 1 ELSE 0 END) AS deliveredOrders,
          SUM(CASE WHEN status = 'rejected' THEN 1 ELSE 0 END) AS rejectedOrders,
          COALESCE(SUM(CASE WHEN status IN ('approved', 'delivered') THEN totalUsd ELSE 0 END), 0) AS revenueUsd
        FROM orders
      `)
      .get() as {
      totalOrders: number;
      pendingOrders: number | null;
      approvedOrders: number | null;
      deliveredOrders: number | null;
      rejectedOrders: number | null;
      revenueUsd: number;
    };

    return {
      orders,
      products,
      paymentMethods,
      stats: {
        totalOrders: statsRow.totalOrders || 0,
        pendingOrders: statsRow.pendingOrders || 0,
        approvedOrders: statsRow.approvedOrders || 0,
        deliveredOrders: statsRow.deliveredOrders || 0,
        rejectedOrders: statsRow.rejectedOrders || 0,
        revenueUsd: Number((statsRow.revenueUsd || 0).toFixed(2)),
      },
    };
  }

  async updateOrderStatusAtomic(orderId: string, status: OrderStatus, adminNote?: string): Promise<OrderRecord> {
    const db = this.getDb();
    const tx = db.transaction(() => {
      const existing = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId) as RawOrder | undefined;
      if (!existing) {
        throw new Error('NOT_FOUND');
      }

      const now = new Date().toISOString();
      const items = db
        .prepare('SELECT productId, quantity FROM order_items WHERE orderId = ?')
        .all(orderId) as { productId: string; quantity: number }[];

      if (existing.status !== 'rejected' && status === 'rejected') {
        const restoreStmt = db.prepare('UPDATE products SET stock = stock + ?, updatedAt = ? WHERE id = ?');
        for (const item of items) {
          restoreStmt.run(item.quantity, now, item.productId);
        }
      }

      if (existing.status === 'rejected' && status !== 'rejected') {
        const checkStmt = db.prepare('SELECT stock, nameAr FROM products WHERE id = ?');
        const deductStmt = db.prepare('UPDATE products SET stock = stock - ?, updatedAt = ? WHERE id = ? AND stock >= ?');
        for (const item of items) {
          const prod = checkStmt.get(item.productId) as { stock: number; nameAr: string } | undefined;
          if (!prod || prod.stock < item.quantity) {
            throw new Error(`STOCK_UNAVAILABLE:${prod?.nameAr || item.productId}`);
          }
          deductStmt.run(item.quantity, now, item.productId, item.quantity);
        }
      }

      db.prepare('UPDATE orders SET status = ?, adminNote = ?, updatedAt = ? WHERE id = ?').run(
        status,
        adminNote !== undefined ? adminNote : existing.adminNote,
        now,
        orderId
      );

      return db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId) as RawOrder;
    });

    const updated = tx();
    return this.buildOrderResponse(updated, true);
  }

  async createProduct(input: CreateProductInput): Promise<Product> {
    const db = this.getDb();
    const slugBase = input.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'product';
    const id = `${slugBase}-${crypto.randomBytes(3).toString('hex')}`;
    const now = new Date().toISOString();
    const maxOrderRow = db.prepare('SELECT COALESCE(MAX(sortOrder), 0) AS maxOrder FROM products').get() as { maxOrder: number };

    db.prepare(`
      INSERT INTO products (
        id, name, nameAr, category, descriptionAr, priceUsd, stock, isAvailable,
        deliveryNoteAr, imageUrl, sortOrder, createdAt, updatedAt
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      input.name,
      input.nameAr,
      input.category,
      input.descriptionAr,
      Number(input.priceUsd.toFixed(2)),
      input.stock,
      input.isAvailable ? 1 : 0,
      input.deliveryNoteAr,
      input.imageUrl,
      (maxOrderRow.maxOrder || 0) + 1,
      now,
      now
    );

    const created = db.prepare('SELECT * FROM products WHERE id = ?').get(id) as RawProduct;
    return mapProduct(created);
  }

  async updateProduct(id: string, input: UpdateProductInput): Promise<Product | null> {
    const db = this.getDb();
    const existing = db.prepare('SELECT * FROM products WHERE id = ?').get(id) as RawProduct | undefined;
    if (!existing) return null;

    const now = new Date().toISOString();
    db.prepare(`
      UPDATE products SET
        name = ?, nameAr = ?, category = ?, descriptionAr = ?, priceUsd = ?,
        stock = ?, isAvailable = ?, deliveryNoteAr = ?, imageUrl = ?, updatedAt = ?
      WHERE id = ?
    `).run(
      input.name ?? existing.name,
      input.nameAr ?? existing.nameAr,
      input.category ?? existing.category,
      input.descriptionAr ?? existing.descriptionAr,
      input.priceUsd !== undefined ? Number(input.priceUsd.toFixed(2)) : existing.priceUsd,
      input.stock ?? existing.stock,
      input.isAvailable !== undefined ? (input.isAvailable ? 1 : 0) : existing.isAvailable,
      input.deliveryNoteAr ?? existing.deliveryNoteAr,
      input.imageUrl ?? existing.imageUrl,
      now,
      id
    );

    const updated = db.prepare('SELECT * FROM products WHERE id = ?').get(id) as RawProduct;
    return mapProduct(updated);
  }

  async deleteProduct(id: string): Promise<'ok' | 'not_found' | 'in_use'> {
    const db = this.getDb();
    const usedCount = db.prepare('SELECT COUNT(*) AS cnt FROM order_items WHERE productId = ?').get(id) as { cnt: number };
    if (usedCount.cnt > 0) return 'in_use';
    const result = db.prepare('DELETE FROM products WHERE id = ?').run(id);
    return result.changes === 0 ? 'not_found' : 'ok';
  }

  async createPaymentMethod(input: CreatePaymentMethodInput): Promise<PaymentMethod> {
    const db = this.getDb();
    const id = `pay-${crypto.randomBytes(4).toString('hex')}`;
    const now = new Date().toISOString();
    const maxOrderRow = db.prepare('SELECT COALESCE(MAX(sortOrder), 0) AS maxOrder FROM payment_methods').get() as { maxOrder: number };

    db.prepare(`
      INSERT INTO payment_methods (
        id, nameAr, type, network, walletAddress, instructionsAr, isActive, sortOrder, createdAt, updatedAt
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      input.nameAr,
      input.type,
      input.network,
      input.walletAddress,
      input.instructionsAr,
      input.isActive ? 1 : 0,
      (maxOrderRow.maxOrder || 0) + 1,
      now,
      now
    );

    const created = db.prepare('SELECT * FROM payment_methods WHERE id = ?').get(id) as RawPaymentMethod;
    return mapPaymentMethod(created);
  }

  async updatePaymentMethod(id: string, input: UpdatePaymentMethodInput): Promise<PaymentMethod | null> {
    const db = this.getDb();
    const existing = db.prepare('SELECT * FROM payment_methods WHERE id = ?').get(id) as RawPaymentMethod | undefined;
    if (!existing) return null;

    const now = new Date().toISOString();
    db.prepare(`
      UPDATE payment_methods SET
        nameAr = ?, type = ?, network = ?, walletAddress = ?, instructionsAr = ?, isActive = ?, updatedAt = ?
      WHERE id = ?
    `).run(
      input.nameAr ?? existing.nameAr,
      input.type ?? existing.type,
      input.network ?? existing.network,
      input.walletAddress ?? existing.walletAddress,
      input.instructionsAr ?? existing.instructionsAr,
      input.isActive !== undefined ? (input.isActive ? 1 : 0) : existing.isActive,
      now,
      id
    );

    const updated = db.prepare('SELECT * FROM payment_methods WHERE id = ?').get(id) as RawPaymentMethod;
    return mapPaymentMethod(updated);
  }

  async deletePaymentMethod(id: string): Promise<'ok' | 'not_found' | 'in_use'> {
    const db = this.getDb();
    const usedCount = db.prepare('SELECT COUNT(*) AS cnt FROM orders WHERE paymentMethodId = ?').get(id) as { cnt: number };
    if (usedCount.cnt > 0) return 'in_use';
    const result = db.prepare('DELETE FROM payment_methods WHERE id = ?').run(id);
    return result.changes === 0 ? 'not_found' : 'ok';
  }
}
