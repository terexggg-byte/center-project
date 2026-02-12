# 🔧 إنشاء Firestore Indexes - دليل سريع

## 🔴 المشكلة

الخطأ:
```
The query requires an index. You can create it here:
```

السبب: الاستعلامات في التطبيق تستخدم `where` على حقلين مختلفين في نفس الوقت، وهذا يتطلب **Composite Index** في Firestore.

## ✅ الحل السريع (3 خطوات)

### الطريقة 1️⃣: الرابط المباشر من الخطأ (الأسهل!)

1. انسخ الرابط من رسالة الخطأ في Console
2. الصقه في متصفح جديد
3. ستُفتح صفحة Firebase Console
4. انقر على زر "Create Index" (إنشاء الفهرس)
5. انتظر دقيقة أو دقيقتين لإنشاء الفهرس ✅

---

### الطريقة 2️⃣: يدوياً من Firebase Console

#### الخطوة 1: افتح Firebase Console
- الرابط: https://console.firebase.google.com/project/center-project-2ff1d/firestore/indexes

#### الخطوة 2: انقر على "Composite Indexes"
![هنا تجد Composite Indexes tab]

#### الخطوة 3: انقر على "Create Index"

#### الخطوة 4: أضف الفهرس التالي:

**Index 1: للاشتراكات المنتهية**
```
Collection: artifacts/{appId}/public/data/subscriptions
Field 1: status (Ascending)
Field 2: expiryDate (Ascending)
```

#### الخطوة 5: انقر "Create"

انتظر 1-2 دقيقة لإنشاء الفهرس ✅

---

## 🔍 الفهارس المطلوبة

### Index الأساسي (الذي يسبب الخطأ الآن):
```yaml
Collection Path: artifacts/{appId}/public/data/subscriptions
Fields:
  - status (Ascending)
  - expiryDate (Ascending)
```

**لماذا؟** لأن الكود يستخدم:
```javascript
where('status', '==', SUBSCRIPTION_STATUSES.ACTIVE)
where('expiryDate', '<', now)
```

---

## 📝 الخطوات التفصيلية بالصور

### 1. افتح Firebase Console
```
https://console.firebase.google.com/
↓
اختر project "center-project-2ff1d"
↓
انقر على Firestore Database
```

### 2. اختر Firestore من القائمة الجانبية
```
Firestore Database
  ↓
Indexes (على اليسار)
```

### 3. انقر على "Composite Indexes"
```
Single Field Indexes | Composite Indexes ← هنا
```

### 4. انقر على "Create Index"
```
زر أزرق بكتابة "Create Index"
```

### 5: ملأ البيانات:
```
Collection ID: artifacts/{appId}/public/data/subscriptions
↓
Add Field:
  Field name: status
  Direction: Ascending
↓
Add Field:
  Field name: expiryDate
  Direction: Ascending
↓
Create Index
```

### 6. انتظر الإنشاء
```
قد يستغرق 1-2 دقيقة
ستظهر رسالة "Index enabled" عند الانتهاء ✅
```

---

## 🚀 بعد إنشاء الفهرس

1. **أعد تحميل الصفحة**:
   - Cmd + R (Mac) أو Ctrl + R (Windows)

2. **افتح Console (F12)**

3. **تحقق**: يجب أن يختفي الخطأ ✅

---

## ⚠️ ملاحظات مهمة

### 1. الفهرس له تكلفة
- الفهارس الأولى مجانية (ضمن الخطة المجانية)
- بعد ذلك قد تكون هناك تكاليف طفيفة جداً

### 2. الإنشاء قد يستغرق وقت
- عادة 30 ثانية - 2 دقيقة
- لا تُغلق الصفحة أثناء الإنشاء

### 3. تجنب حذف الفهارس
- الفهارس ضرورية لأداء التطبيق
- لا تحذفها إلا إذا كنت متأكداً

---

## 🔗 الرابط المباشر

افتح هذا الرابط مباشرة للدخول إلى إدارة الفهارس:
```
https://console.firebase.google.com/project/center-project-2ff1d/firestore/indexes
```

---

## ✅ بعد إنشاء الفهرس

سيختفي الخطأ:
```
❌ The query requires an index...
↓
✅ لا خطأ!
```

والتطبيق سيعمل بشكل طبيعي تماماً ✅

---

## 💡 معلومة إضافية

إذا حصلت على أخطاء فهارس أخرى، اتبع نفس الخطوات:
- انسخ الرابط من الخطأ
- افتحه في متصفح جديد
- انقر Create Index
- انتظر ✅

---

**التاريخ**: 2026-02-12  
**الحالة**: إرشادات سريعة وسهلة ✅
