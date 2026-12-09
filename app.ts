import fs from 'node:fs';
import path from 'node:path';
import express, { type Express, type Request, type Response } from 'express';
import {
  checkLoginRateLimit,
  extractBearerToken,
  hashPassword,
  requireAdmin,
  resetLoginRateLimit,
  revokeAdminToken,
  signAdminToken,
  validateAndDecodeProofImage,
  verifyAdminToken,
  verifyPasswordHash,
  verifyPlaintextSecret,
} from './security';
import { getStore } from './store';

function isValidImageUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed || trimmed.length > 500) return false;
  if (trimmed.startsWith('/src/assets/images/')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function handleStoreError(res: Response, err: unknown, fallbackMessage: string) {
  const message = err instanceof Error ? err.message : '';
  if (message.startsWith('CONFIG_MISSING:')) {
    res.status(503).json({ error: message.replace('CONFIG_MISSING:', '') });
    return;
  }
  if (message.startsWith('VALIDATION:')) {
    res.status(400).json({ error: message.replace('VALIDATION:', '') });
    return;
  }
  if (message.startsWith('CONFLICT:')) {
    res.status(409).json({ error: message.replace('CONFLICT:', '') });
    return;
  }
  if (message === 'NOT_FOUND') {
    res.status(404).json({ error: 'العنصر المطلوب غير موجود.' });
    return;
  }
  if (message.startsWith('STOCK_UNAVAILABLE:')) {
    const prodName = message.split(':')[1] || '';
    res.status(409).json({ error: `لا يوجد مخزون كافٍ لإعادة تفعيل الطلب للمنتج: ${prodName}` });
    return;
  }
  console.error('DA3M STORE API error:', err);
  res.status(500).json({ error: fallbackMessage });
}

export function createApiApp(): Express {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '4mb' }));

  const router = express.Router();

  // Health & DB backend check (never leaks secrets)
  router.get('/health', async (_req: Request, res: Response) => {
    try {
      const store = await getStore();
      res.json({ ok: true, backend: store.backendName });
    } catch (err) {
      handleStoreError(res, err, 'تعذر تهيئة قاعدة البيانات.');
    }
  });

  // ---------- PUBLIC STOREFRONT ROUTES ----------

  router.get('/storefront', async (_req: Request, res: Response) => {
    try {
      const store = await getStore();
      const data = await store.getPublicStorefront();
      res.json(data);
    } catch (err) {
      handleStoreError(res, err, 'تعذر تحميل بيانات المتجر.');
    }
  });

  router.post('/orders', async (req: Request, res: Response) => {
    try {
      const body = req.body ?? {};
      const customerName = typeof body.customerName === 'string' ? body.customerName.trim() : '';
      const discordUsername = typeof body.discordUsername === 'string' ? body.discordUsername.trim() : '';
      const customerEmail = typeof body.customerEmail === 'string' ? body.customerEmail.trim() : '';
      const notes = typeof body.notes === 'string' ? body.notes.trim() : '';
      const paymentMethodId = typeof body.paymentMethodId === 'string' ? body.paymentMethodId.trim() : '';
      const proofImageBase64 = typeof body.proofImageBase64 === 'string' ? body.proofImageBase64 : '';
      const itemsInput = Array.isArray(body.items) ? body.items : [];

      if (customerName.length < 2 || customerName.length > 80) {
        res.status(400).json({ error: 'يرجى إدخال الاسم الكامل (من 2 إلى 80 حرفاً).' });
        return;
      }
      if (discordUsername.length < 2 || discordUsername.length > 60) {
        res.status(400).json({ error: 'يرجى إدخال اسم المستخدم في Discord بشكل صحيح.' });
        return;
      }
      if (customerEmail.length > 120) {
        res.status(400).json({ error: 'البريد الإلكتروني طويل جداً.' });
        return;
      }
      if (notes.length > 400) {
        res.status(400).json({ error: 'الملاحظات يجب ألا تتجاوز 400 حرف.' });
        return;
      }
      if (itemsInput.length === 0 || itemsInput.length > 25) {
        res.status(400).json({ error: 'السلة فارغة أو تحتوي على عدد غير صالح من المنتجات.' });
        return;
      }

      const normalizedItems: { productId: string; quantity: number }[] = [];
      const seenIds = new Set<string>();
      for (const rawItem of itemsInput) {
        const productId = typeof rawItem?.productId === 'string' ? rawItem.productId.trim() : '';
        const quantity = Number(rawItem?.quantity);
        if (!productId || !Number.isInteger(quantity) || quantity < 1 || quantity > 20) {
          res.status(400).json({ error: 'كمية المنتج غير صالحة (يجب أن تكون بين 1 و 20).' });
          return;
        }
        if (seenIds.has(productId)) {
          res.status(400).json({ error: 'يوجد تكرار في عناصر الطلب.' });
          return;
        }
        seenIds.add(productId);
        normalizedItems.push({ productId, quantity });
      }

      let proof: { filename: string; contentType: string; buffer: Buffer };
      try {
        proof = validateAndDecodeProofImage(proofImageBase64, 720 * 1024);
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'فشل التحقق من صورة إثبات التحويل.' });
        return;
      }

      const store = await getStore();
      const order = await store.createOrderAtomic({
        customerName,
        discordUsername,
        customerEmail,
        notes,
        paymentMethodId,
        items: normalizedItems,
        proof,
      });

      res.status(201).json({ order });
    } catch (err) {
      handleStoreError(res, err, 'حدث خطأ في الخادم أثناء إنشاء الطلب.');
    }
  });

  router.get('/orders/track/:orderNumber', async (req: Request, res: Response) => {
    try {
      const rawParam = Array.isArray(req.params.orderNumber) ? req.params.orderNumber[0] : req.params.orderNumber;
      const orderNumber = typeof rawParam === 'string' ? rawParam.trim().toUpperCase() : '';
      if (!/^DA3M-[A-Z0-9]{4,16}$/.test(orderNumber)) {
        res.status(400).json({ error: 'صيغة رقم الطلب غير صحيحة. مثال: DA3M-7X9K2M' });
        return;
      }

      const store = await getStore();
      const order = await store.trackOrder(orderNumber);
      if (!order) {
        res.status(404).json({ error: 'لم يتم العثور على طلب بهذا الرقم.' });
        return;
      }

      res.json({ order });
    } catch (err) {
      handleStoreError(res, err, 'تعذر تتبع الطلب.');
    }
  });

  router.get('/proofs/:filename', async (req: Request, res: Response) => {
    try {
      const filename = Array.isArray(req.params.filename) ? req.params.filename[0] : req.params.filename;
      const store = await getStore();
      const proof = await store.getProofByFilename(filename);
      if (!proof) {
        res.status(404).json({ error: 'الصورة غير موجودة.' });
        return;
      }

      const bearer = extractBearerToken(req);
      const adminSession = verifyAdminToken(bearer);
      const queryToken = typeof req.query.token === 'string' ? req.query.token : '';

      if (!adminSession && (!queryToken || !verifyPlaintextSecret(queryToken, proof.proofToken))) {
        res.status(403).json({ error: 'غير مصرح بالوصول إلى صورة الإثبات.' });
        return;
      }

      res.setHeader('Content-Type', proof.contentType);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'private, max-age=3600');
      res.send(proof.buffer);
    } catch (err) {
      handleStoreError(res, err, 'تعذر تحميل صورة الإثبات.');
    }
  });

  // ---------- ADMIN AUTHENTICATION ROUTES ----------

  router.get('/admin/status', async (req: Request, res: Response) => {
    try {
      const envPass = process.env.ADMIN_PASSWORD?.trim() ?? '';
      const store = await getStore();
      const dbAdmin = await store.getAdminConfig();
      const configured = Boolean(envPass) || Boolean(dbAdmin);
      const bearer = extractBearerToken(req);
      const session = verifyAdminToken(bearer);

      res.json({
        configured,
        envOverride: Boolean(envPass),
        authenticated: Boolean(session),
        username: session ? session.sub : null,
      });
    } catch (err) {
      handleStoreError(res, err, 'تعذر التحقق من حالة الإدارة.');
    }
  });

  router.post('/admin/bootstrap', async (req: Request, res: Response) => {
    try {
      const envPass = process.env.ADMIN_PASSWORD?.trim() ?? '';
      if (envPass) {
        res.status(403).json({ error: 'تم تعيين كلمة مرور الإدارة مسبقاً عبر إعدادات البيئة.' });
        return;
      }

      const store = await getStore();
      const existingAdmin = await store.getAdminConfig();
      if (existingAdmin) {
        res.status(409).json({ error: 'تم إعداد حساب المدير مسبقاً. يرجى تسجيل الدخول.' });
        return;
      }

      const username =
        typeof req.body?.username === 'string' && req.body.username.trim().length >= 2
          ? req.body.username.trim().slice(0, 40)
          : 'admin';
      const password = typeof req.body?.password === 'string' ? req.body.password : '';

      if (password.length < 8 || password.length > 128) {
        res.status(400).json({ error: 'يجب أن تتكون كلمة المرور من 8 أحرف على الأقل.' });
        return;
      }

      const passwordHash = hashPassword(password);
      const created = await store.createAdminConfig(username, passwordHash);
      if (!created) {
        res.status(409).json({ error: 'تم إعداد حساب المدير مسبقاً.' });
        return;
      }

      const token = signAdminToken(username);
      res.status(201).json({ token, username });
    } catch (err) {
      handleStoreError(res, err, 'تعذر إعداد حساب الإدارة.');
    }
  });

  router.post('/admin/login', async (req: Request, res: Response) => {
    try {
      const clientIp = req.ip || 'unknown';
      const rateCheck = checkLoginRateLimit(clientIp);
      if (!rateCheck.allowed) {
        res.status(429).json({
          error: `تم تجاوز الحد المسموح لمحاولات الدخول. يرجى الانتظار ${rateCheck.retryAfterSec} ثانية.`,
        });
        return;
      }

      const password = typeof req.body?.password === 'string' ? req.body.password : '';
      const usernameInput = typeof req.body?.username === 'string' ? req.body.username.trim() : 'admin';
      if (!password) {
        res.status(400).json({ error: 'يرجى إدخال كلمة المرور.' });
        return;
      }

      const envPass = process.env.ADMIN_PASSWORD?.trim() ?? '';
      if (envPass) {
        if (!verifyPlaintextSecret(password, envPass)) {
          res.status(401).json({ error: 'بيانات الدخول غير صحيحة.' });
          return;
        }
        resetLoginRateLimit(clientIp);
        const token = signAdminToken(usernameInput || 'admin');
        res.json({ token, username: usernameInput || 'admin' });
        return;
      }

      const store = await getStore();
      const dbAdmin = await store.getAdminConfig();
      if (!dbAdmin) {
        res.status(400).json({ error: 'لم يتم إعداد كلمة مرور المدير بعد.' });
        return;
      }

      if (usernameInput && usernameInput !== dbAdmin.username) {
        res.status(401).json({ error: 'اسم المستخدم أو كلمة المرور غير صحيحة.' });
        return;
      }

      if (!verifyPasswordHash(password, dbAdmin.passwordHash)) {
        res.status(401).json({ error: 'اسم المستخدم أو كلمة المرور غير صحيحة.' });
        return;
      }

      resetLoginRateLimit(clientIp);
      const token = signAdminToken(dbAdmin.username);
      res.json({ token, username: dbAdmin.username });
    } catch (err) {
      handleStoreError(res, err, 'حدث خطأ أثناء تسجيل الدخول.');
    }
  });

  router.post('/admin/logout', (req: Request, res: Response) => {
    const token = extractBearerToken(req);
    revokeAdminToken(token);
    res.json({ ok: true });
  });

  // ---------- PROTECTED ADMIN MANAGEMENT ROUTES ----------

  router.get('/admin/overview', requireAdmin, async (_req: Request, res: Response) => {
    try {
      const store = await getStore();
      const overview = await store.getAdminOverview();
      res.json(overview);
    } catch (err) {
      handleStoreError(res, err, 'تعذر تحميل بيانات لوحة التحكم.');
    }
  });

  router.patch('/admin/orders/:id/status', requireAdmin, async (req: Request, res: Response) => {
    try {
      const orderId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
      const status = req.body?.status;
      const adminNote =
        typeof req.body?.adminNote === 'string' ? req.body.adminNote.trim().slice(0, 400) : undefined;

      if (!['pending', 'approved', 'delivered', 'rejected'].includes(status)) {
        res.status(400).json({ error: 'حالة الطلب غير صالحة.' });
        return;
      }

      const store = await getStore();
      const order = await store.updateOrderStatusAtomic(orderId, status, adminNote);
      res.json({ order });
    } catch (err) {
      handleStoreError(res, err, 'تعذر تحديث حالة الطلب.');
    }
  });

  router.post('/admin/products', requireAdmin, async (req: Request, res: Response) => {
    try {
      const b = req.body ?? {};
      const name = typeof b.name === 'string' ? b.name.trim() : '';
      const nameAr = typeof b.nameAr === 'string' ? b.nameAr.trim() : '';
      const category = typeof b.category === 'string' ? b.category.trim() : '';
      const descriptionAr = typeof b.descriptionAr === 'string' ? b.descriptionAr.trim() : '';
      const deliveryNoteAr = typeof b.deliveryNoteAr === 'string' ? b.deliveryNoteAr.trim() : '';
      const priceUsd = Number(b.priceUsd);
      const stock = Number(b.stock);
      const isAvailable = b.isAvailable !== false;
      const imageUrl =
        typeof b.imageUrl === 'string' && isValidImageUrl(b.imageUrl)
          ? b.imageUrl.trim()
          : '/src/assets/images/hero_da3m_store_1796809279817.jpg';

      if (name.length < 2 || name.length > 60 || nameAr.length < 2 || nameAr.length > 80) {
        res.status(400).json({ error: 'يرجى إدخال اسم المنتج بالإنجليزية والعربية بشكل صحيح.' });
        return;
      }
      if (!category || category.length > 60 || descriptionAr.length < 4 || descriptionAr.length > 400) {
        res.status(400).json({ error: 'يرجى إدخال التصنيف والوصف بشكل صحيح.' });
        return;
      }
      if (!Number.isFinite(priceUsd) || priceUsd < 0 || priceUsd > 10000) {
        res.status(400).json({ error: 'السعر غير صالح.' });
        return;
      }
      if (!Number.isInteger(stock) || stock < 0 || stock > 100000) {
        res.status(400).json({ error: 'الكمية في المخزون غير صالحة.' });
        return;
      }

      const store = await getStore();
      const product = await store.createProduct({
        name,
        nameAr,
        category,
        descriptionAr,
        deliveryNoteAr: deliveryNoteAr || 'يتم التسليم عبر تكت سيرفر Discord الرسمي.',
        priceUsd,
        stock,
        isAvailable,
        imageUrl,
      });
      res.status(201).json({ product });
    } catch (err) {
      handleStoreError(res, err, 'تعذر إنشاء المنتج.');
    }
  });

  router.patch('/admin/products/:id', requireAdmin, async (req: Request, res: Response) => {
    try {
      const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
      const b = req.body ?? {};
      const patch: Record<string, unknown> = {};

      if (typeof b.name === 'string') {
        const v = b.name.trim();
        if (!v || v.length > 60) {
          res.status(400).json({ error: 'اسم المنتج غير صالح.' });
          return;
        }
        patch.name = v;
      }
      if (typeof b.nameAr === 'string') {
        const v = b.nameAr.trim();
        if (!v || v.length > 80) {
          res.status(400).json({ error: 'الاسم العربي غير صالح.' });
          return;
        }
        patch.nameAr = v;
      }
      if (typeof b.category === 'string') {
        const v = b.category.trim();
        if (!v || v.length > 60) {
          res.status(400).json({ error: 'التصنيف غير صالح.' });
          return;
        }
        patch.category = v;
      }
      if (typeof b.descriptionAr === 'string') {
        const v = b.descriptionAr.trim();
        if (!v || v.length > 400) {
          res.status(400).json({ error: 'الوصف غير صالح.' });
          return;
        }
        patch.descriptionAr = v;
      }
      if (typeof b.deliveryNoteAr === 'string') {
        patch.deliveryNoteAr = b.deliveryNoteAr.trim().slice(0, 300);
      }
      if (b.priceUsd !== undefined) {
        const priceUsd = Number(b.priceUsd);
        if (!Number.isFinite(priceUsd) || priceUsd < 0 || priceUsd > 10000) {
          res.status(400).json({ error: 'السعر غير صالح.' });
          return;
        }
        patch.priceUsd = priceUsd;
      }
      if (b.stock !== undefined) {
        const stock = Number(b.stock);
        if (!Number.isInteger(stock) || stock < 0 || stock > 100000) {
          res.status(400).json({ error: 'الكمية غير صالحة.' });
          return;
        }
        patch.stock = stock;
      }
      if (b.isAvailable !== undefined) {
        patch.isAvailable = Boolean(b.isAvailable);
      }
      if (typeof b.imageUrl === 'string') {
        if (!isValidImageUrl(b.imageUrl)) {
          res.status(400).json({ error: 'رابط الصورة غير صالح.' });
          return;
        }
        patch.imageUrl = b.imageUrl.trim();
      }

      const store = await getStore();
      const product = await store.updateProduct(id, patch);
      if (!product) {
        res.status(404).json({ error: 'المنتج غير موجود.' });
        return;
      }
      res.json({ product });
    } catch (err) {
      handleStoreError(res, err, 'تعذر تحديث بيانات المنتج.');
    }
  });

  router.delete('/admin/products/:id', requireAdmin, async (req: Request, res: Response) => {
    try {
      const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
      const store = await getStore();
      const outcome = await store.deleteProduct(id);
      if (outcome === 'in_use') {
        res.status(409).json({
          error: 'لا يمكن حذف منتج مرتبط بطلبات سابقة. يمكنك تحديده كغير متوفر بدلاً من الحذف.',
        });
        return;
      }
      if (outcome === 'not_found') {
        res.status(404).json({ error: 'المنتج غير موجود.' });
        return;
      }
      res.json({ ok: true });
    } catch (err) {
      handleStoreError(res, err, 'تعذر حذف المنتج.');
    }
  });

  router.post('/admin/payment-methods', requireAdmin, async (req: Request, res: Response) => {
    try {
      const b = req.body ?? {};
      const nameAr = typeof b.nameAr === 'string' ? b.nameAr.trim() : '';
      const type = ['crypto', 'wallet', 'bank', 'other'].includes(b.type) ? b.type : 'crypto';
      const network = typeof b.network === 'string' ? b.network.trim() : '';
      const walletAddress = typeof b.walletAddress === 'string' ? b.walletAddress.trim() : '';
      const instructionsAr = typeof b.instructionsAr === 'string' ? b.instructionsAr.trim() : '';
      const isActive = b.isActive !== false;

      if (nameAr.length < 2 || nameAr.length > 80 || network.length < 2 || network.length > 80) {
        res.status(400).json({ error: 'يرجى إدخال اسم طريقة الدفع والشبكة بشكل صحيح.' });
        return;
      }
      if (walletAddress.length < 4 || walletAddress.length > 200 || instructionsAr.length < 4 || instructionsAr.length > 500) {
        res.status(400).json({ error: 'يرجى إدخال عنوان المحفظة/الحساب وتعليمات التحويل.' });
        return;
      }

      const store = await getStore();
      const paymentMethod = await store.createPaymentMethod({
        nameAr,
        type,
        network,
        walletAddress,
        instructionsAr,
        isActive,
      });
      res.status(201).json({ paymentMethod });
    } catch (err) {
      handleStoreError(res, err, 'تعذر إضافة طريقة الدفع.');
    }
  });

  router.patch('/admin/payment-methods/:id', requireAdmin, async (req: Request, res: Response) => {
    try {
      const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
      const b = req.body ?? {};
      const patch: Record<string, unknown> = {};

      if (typeof b.nameAr === 'string') {
        const v = b.nameAr.trim();
        if (!v || v.length > 80) {
          res.status(400).json({ error: 'اسم طريقة الدفع غير صالح.' });
          return;
        }
        patch.nameAr = v;
      }
      if (['crypto', 'wallet', 'bank', 'other'].includes(b.type)) {
        patch.type = b.type;
      }
      if (typeof b.network === 'string') {
        const v = b.network.trim();
        if (!v || v.length > 80) {
          res.status(400).json({ error: 'اسم الشبكة غير صالح.' });
          return;
        }
        patch.network = v;
      }
      if (typeof b.walletAddress === 'string') {
        const v = b.walletAddress.trim();
        if (!v || v.length > 200) {
          res.status(400).json({ error: 'عنوان المحفظة غير صالح.' });
          return;
        }
        patch.walletAddress = v;
      }
      if (typeof b.instructionsAr === 'string') {
        const v = b.instructionsAr.trim();
        if (!v || v.length > 500) {
          res.status(400).json({ error: 'تعليمات التحويل غير صالحة.' });
          return;
        }
        patch.instructionsAr = v;
      }
      if (b.isActive !== undefined) {
        patch.isActive = Boolean(b.isActive);
      }

      const store = await getStore();
      const paymentMethod = await store.updatePaymentMethod(id, patch);
      if (!paymentMethod) {
        res.status(404).json({ error: 'طريقة الدفع غير موجودة.' });
        return;
      }
      res.json({ paymentMethod });
    } catch (err) {
      handleStoreError(res, err, 'تعذر تحديث طريقة الدفع.');
    }
  });

  router.delete('/admin/payment-methods/:id', requireAdmin, async (req: Request, res: Response) => {
    try {
      const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
      const store = await getStore();
      const outcome = await store.deletePaymentMethod(id);
      if (outcome === 'in_use') {
        res.status(409).json({
          error: 'لا يمكن حذف طريقة دفع مرتبطة بطلبات سابقة. يمكنك تعطيلها بدلاً من ذلك.',
        });
        return;
      }
      if (outcome === 'not_found') {
        res.status(404).json({ error: 'طريقة الدفع غير موجودة.' });
        return;
      }
      res.json({ ok: true });
    } catch (err) {
      handleStoreError(res, err, 'تعذر حذف طريقة الدفع.');
    }
  });

  router.get('/admin/export-zip', requireAdmin, (_req: Request, res: Response) => {
    const exportsDir = path.resolve(process.cwd(), 'exports');
    const zipPath = path.resolve(exportsDir, 'da3m-store-vercel.zip');
    if (!zipPath.startsWith(exportsDir + path.sep) || !fs.existsSync(zipPath)) {
      res.status(404).json({ error: 'ملف الحزمة المضغوط غير متوفر في هذه البيئة.' });
      return;
    }
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', 'attachment; filename="da3m-store-vercel.zip"');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.sendFile(zipPath);
  });

  // Mount identically for local Express, Vercel (/api/...), and Netlify (/.netlify/functions/api/...)
  app.use('/api', router);
  app.use('/.netlify/functions/api', router);

  return app;
}
