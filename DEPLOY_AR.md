# دليل نشر متجر DA3M STORE مجاناً على Vercel أو Netlify (بدون بطاقة بنكية أو Cloud Billing)

هذا الدليل يشرح خطوات تشغيل ونشر **DA3M STORE** مجاناً بالكامل مع قاعدة بيانات دائمة عبر **Firebase Spark (المجانية)**، مع حماية تامة لبيانات الإدارة ومفاتيح الخادم.

---

## أولاً: إعداد قاعدة بيانات Firebase مجاناً (بدون بطاقة بنكية)

1. افتح [Firebase Console](https://console.firebase.google.com) وسجّل الدخول بحساب Google.
2. اضغط **Create a project** (أو **Add project**) واختر اسماً مثل `da3m-store` ثم أكمل الإنشاء على الخطة المجانية **Spark Plan** (لا تتطلب بطاقة بنكية ولا Cloud Billing).
3. من القائمة الجانبية اختر **Build -> Firestore Database** ثم اضغط **Create database**:
   - اختر الموقع الأقرب (مثل `eur3` أو `nam5`).
   - اختر **Start in production mode** (لحماية القاعدة من أي وصول مباشر من المتصفح)، أو الصق محتوى ملف `firestore.rules` الموجود في المشروع داخل تبويب **Rules** واضغط **Publish**.
4. لاستخراج مفاتيح الاتصال للخادم:
   - اضغط أيقونة الترس بجانب **Project Overview** -> **Project settings**.
   - انتقل إلى تبويب **Service accounts**.
   - اضغط **Generate new private key** ثم **Generate key** لتحميل ملف JSON.
   - ستحتاج من داخل ملف JSON القيم الثلاث التالية فقط:
     - `project_id` -> تضعه في `FIREBASE_PROJECT_ID`
     - `client_email` -> تضعه في `FIREBASE_CLIENT_EMAIL`
     - `private_key` -> تضعه في `FIREBASE_PRIVATE_KEY`

> **تنبيه أمني مهم:** لا ترفع ملف JSON إلى GitHub أبداً، ولا تضع أي متغير من هذه المتغيرات ببادئة `VITE_`. جميعها تُحفظ كمتغيرات بيئة سرية على الخادم فقط.

---

## ثانياً: المتغيرات المطلوبة في منصة الاستضافة (Environment Variables)

أضف المتغيرات التالية داخل لوحة إعدادات المشروع في **Vercel** أو **Netlify**:

| المتغير | القيمة المطلوبة | ملاحظات |
| :--- | :--- | :--- |
| `FIREBASE_PROJECT_ID` | قيمة `project_id` من ملف Service Account | إجباري للنشر |
| `FIREBASE_CLIENT_EMAIL` | قيمة `client_email` من ملف Service Account | إجباري للنشر |
| `FIREBASE_PRIVATE_KEY` | قيمة `private_key` كاملة شاملة `BEGIN PRIVATE KEY` و `END PRIVATE KEY` | إجباري للنشر |
| `ADMIN_PASSWORD` | كلمة مرور قوية لدخول لوحة الإدارة | موصى به بشدة (أو يمكنك إعدادها من واجهة الموقع عند أول فتح) |
| `SESSION_SECRET` | نص عشوائي طويل (32 حرفاً فأكثر) لتوقيع جلسات الإدارة | مهم لاستقرار جلسة الإدارة عبر خوادم Serverless |

---

## ثالثاً: خطوات النشر المجاني على Vercel

1. ارفع المشروع إلى مستودع خاص (Private Repository) على **GitHub**.
2. سجّل الدخول إلى [Vercel](https://vercel.com) عبر حساب GitHub مجاناً.
3. اضغط **Add New -> Project** واختر مستودع `da3m-store`.
4. سيتعرّف Vercel تلقائياً على الإعدادات من ملف `vercel.json` (`Build Command: npm run build` و `Output Directory: dist`).
5. قبل الضغط على Deploy، افتح قسم **Environment Variables** وأضف المتغيرات الخمسة المذكورة في الجدول أعلاه.
6. اضغط **Deploy**. خلال دقيقة واحدة سيعمل المتجر ولوحة الإدارة وقاعدة البيانات الدائمة بالكامل عبر رابط `https://your-project.vercel.app`.

---

## رابعاً: خطوات النشر المجاني على Netlify (بديل مجاني آخر)

1. ارفع المشروع إلى مستودع خاص على **GitHub**.
2. سجّل الدخول إلى [Netlify](https://www.netlify.com) مجاناً.
3. اختر **Add new site -> Import an existing project -> GitHub** ثم اختر المستودع.
4. يحدد ملف `.nvmrc` إصدار Node.js 22، ويستخدم Netlify ‏npm مع `package-lock.json`. يحدد `netlify.toml` أمر البناء `npm run build` ومجلد النشر `dist` ودالة واجهة المتجر في `netlify/functions`.
5. افتح **Site configuration -> Environment variables** وأضف المتغيرات الخمسة المذكورة أعلاه.
6. اضغط **Deploy site**.

---

## خامساً: التحقق بعد النشر مباشرة

1. افتح رابط المتجر وتأكد من ظهور المنتجات الخمسة (`Visa`, `Nitro`, `Netflix`, `Crunchyroll`, `Steam`) — سيقوم الخادم بإنشائها تلقائياً في Firestore عند أول زيارة.
2. ادخل إلى **لوحة الإدارة**:
   - إذا لم تضع `ADMIN_PASSWORD` في متغيرات البيئة، ستظهر لك شاشة تعيين كلمة مرور المدير لأول مرة (تُغلق تلقائياً بعد الحفظ).
   - إذا وضعت `ADMIN_PASSWORD` في متغيرات البيئة، سجّل الدخول مباشرة بها.
3. انتقل إلى تبويب **طرق الدفع** وحدث عناوين المحافظ الرقمية الخاصة بك.
