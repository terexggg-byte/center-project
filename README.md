# نظام إدارة مركز الفيزياء - نسخة الاشتراكات المدفوعة

نظام احترافي لإدارة مركز تعليمي مع دعم كامل للاشتراكات المدفوعة عبر Paymob.

## 🎯 الميزات

✅ **إدارة الطلاب**: تسجيل، تصنيف حسب المستوى والمجموعة
✅ **إدارة الجداول الزمنية**: حصص بمواعيد محددة
✅ **تسجيل الحضور**: تسجيل آلي عبر QR Code أو يدوي
✅ **الاختبارات والواجبات**: تتبع تقدم الطلاب
✅ **نظام الدفع المدفوع**: اشتراكات شهرية وسنوية عبر Paymob
✅ **تحقق آمن من Webhooks**: HMAC-SHA256
✅ **تقارير وإحصائيات**: عرض الحضور والدرجات

## 🚀 البدء السريع

### المتطلبات
- Node.js 18+
- Firebase account
- Paymob account

### التثبيت

```bash
# استنساخ المشروع
git clone <repo> physics-center
cd physics-center

# تثبيت المتعلقات
npm install

# البدء بالتطوير
npm run dev

# البناء للإنتاج
npm run build
```

### الإعدادات

انسخ `.env.example` إلى `.env` وعبّ عن المتغيرات:

```bash
cp .env.example .env
```

ثم عدّل `physics-center/.env`:

```env
VITE_PAYMOB_API_KEY=<your_api_key>
VITE_PAYMOB_INTEGRATION_ID=<your_integration_id>
VITE_PAYMOB_IFRAME_ID=<your_iframe_id>
```

## 💳 نظام الدفع

### البنية الحالية

```
العميل (React)
    ↓ (createPaymentOrder)
Paymob API
    ↓ (إعادة توجيه للدفع)
المستخدم يدخل بيانات البطاقة
    ↓ (webhook من Paymob)
Cloud Function (paymobWebhook)
    ↓ (تحديث الاشتراك)
Firebase Firestore
```

### نشر الدوال السحابية

اطلع على [دليل النشر الكامل](./PAYMOB_DEPLOYMENT_GUIDE_AR.md)

**ملخص سريع**:
```bash
firebase login
firebase use center-project
firebase deploy --only functions
```

### اختبار محلي

```bash
firebase emulators:start
node functions/test/sendPaymobWebhook.js http://localhost:5001/center-project/us-central1/paymobWebhook SECRET_KEY
```

## 📁 هيكل المشروع

```
physics-center/
├── src/
│   ├── components/          # مكونات React
│   ├── pages/               # الصفحات الرئيسية
│   ├── utils/
│   │   ├── subscriptions/
│   │   │   └── paymobService.js    # خدمة Paymob للعميل
│   │   ├── db/              # دوال Firebase
│   │   └── ...
│   └── ...
├── functions/
│   ├── index.js             # Cloud Functions الرئيسية
│   ├── test/
│   │   └── sendPaymobWebhook.js    # اختبار الـ webhook
│   └── package.json
├── .env                     # متغيرات الواجهة الأمامية
├── firebase.json            # إعدادات Firebase
└── README.md               # هذا الملف
```

## 🔧 التطوير

### إضافة ميزة جديدة

1. أنشئ مكون React جديد في `src/components/`
2. استخدم `src/utils/db/` للتعامل مع Firebase
3. للدفع: استخدم `src/utils/subscriptions/paymobService.js`

### اختبار

```bash
npm run dev          # تشغيل محلي
npm run build        # بناء للإنتاج
npm run lint         # فحص الأخطاء
```

## 📚 التوثيق الإضافية

- [دليل نشر Paymob الكامل](./PAYMOB_DEPLOYMENT_GUIDE_AR.md)
- [إعدادات Firebase](./FIRESTORE_RULES_SETUP.md)

## 🐛 استكشاف الأخطاء

### مشكلة: الدفع لا يعمل

1. تحقق من متغيرات `.env`:
   ```bash
   cat .env | grep PAYMOB
   ```

2. تأكد من أن Paymob keys صحيحة

3. شغّل المحاكي واختبر:
   ```bash
   firebase emulators:start
   node functions/test/sendPaymobWebhook.js ...
   ```

### مشكلة: Firestore permissions

تأكد من إعدادات الوصول في [FIRESTORE_RULES_SETUP.md](./FIRESTORE_RULES_SETUP.md)

## 📞 الدعم

للمساعدة:
1. تحقق من السجلات: `firebase functions:log`
2. اقرأ [دليل Paymob](./PAYMOB_DEPLOYMENT_GUIDE_AR.md)
3. زر موقع [Paymob الرسمي](https://paymob.com/ar)

---

**النسخة**: 2.0 (مع نظام الاشتراكات المدفوعة)
**آخر تحديث**: فبراير 2026
