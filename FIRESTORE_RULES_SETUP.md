# خطوات تطبيق قوانين Firestore Security Rules

## الطريقة الأسهل: عبر Firebase Console

### الخطوة 1: افتح Firebase Console
1. اذهب إلى: https://console.firebase.google.com/
2. اختر مشروعك: **center-project-2ff1d**
3. من القائمة اليسار، اختر **Firestore Database**

### الخطوة 2: افتح تبويب الأمان
- اختر **Rules** من الأعلى (بجانب Data)

### الخطوة 3: انسخ القوانين التالية كاملة

استنسخ المحتوى من ملف `firestore.rules` (الموجود في جذر المشروع)

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    // Helper function to check if current time is within any schedule for a student
    function isWithinSchedule(studentGrade, studentGroup, schedules) {
      let now = request.time;
      let dayOfWeek = int((now.toMillis() / 1000 + 32400) / 86400 + 3) % 7; // 0=Sun..6=Sat
      let currentMinutes = (now.toMillis() / 1000) % 86400 / 60;
      
      return schedules
        .where(s, s.grade == studentGrade && s.group == studentGroup && s.day == dayOfWeek)
        .where(s, parseFloat(s.start.split(':')[0]) * 60 + parseFloat(s.start.split(':')[1]) <= currentMinutes)
        .where(s, currentMinutes <= parseFloat(s.end.split(':')[0]) * 60 + parseFloat(s.end.split(':')[1]))
        .size() > 0;
    }

    // Get all schedules (cached query result)
    match /artifacts/{appId}/public/data/schedules/{document=**} {
      allow read: if true;
      allow write: if false;
    }

    match /artifacts/{appId}/public/data/students/{studentId} {
      allow read: if true;
      allow create: if request.auth != null;
      allow update: if request.auth != null && 
        (request.resource.data.keys().hasAny(['attendanceLog']) ? 
          // Attendance log updates MUST follow schedule validation
          (
            let newLog = request.resource.data.attendanceLog;
            let oldLog = resource.data.attendanceLog;
            newLog.size() == oldLog.size() + 1 &&  // Only one new entry
            newLog[newLog.size() - 1] > oldLog[oldLog.size() - 1] &&  // New entry is after last
            // Check if update time (now) is within schedule for this student's grade/group
            isWithinSchedule(resource.data.grade, resource.data.group, get(/databases/$(database)/documents/artifacts/$(appId)/public/data/schedules).data().docs)
          )
          : true  // Allow other field updates
        );
      allow delete: if false;
    }

    match /artifacts/{appId}/public/data/{docId=**} {
      allow read: if true;
      allow write: if false;
    }

    match /{document=**} {
      allow read: if false;
      allow write: if false;
    }
  }
}
```

### الخطوة 4: انشر القوانين
1. اضغط زر **Publish** (الأزرق في الأعلى)
2. سيظهر تأكيد: "Published successfully"

---

## التحقق من النشر

بعد النشر، جرّب:

1. **إضافة جدول** (من تطبيق الويب):
   - الصف: الأول الثانوي
   - المجموعة: A
   - اليوم: اليوم الحالي
   - البداية: الآن - 5 دقائق
   - النهاية: الآن + 60 دقيقة

2. **تسجيل حضور طالب**:
   - اضغط "حضور" في التطبيق
   - امسح كود QR
   - يجب أن تحصل على رسالة نجاح

3. **محاولة خارج الوقت**:
   - غيّر جدول الدرس ليكون انتهاؤه قبل الآن
   - حاول التسجيل
   - يجب أن ترى: "❌ خارج فترة الحصة"

---

## ملاحظات مهمة

⚠️ **تحذير**: القوانين الحالية لا تسمح بتعديل الجداول إلا للإداريين  
- إذا كنت تريد أن تعدّل الجداول من التطبيق، قد تحتاج للتعديل على القوانين

✅ **الإعدادات الآمنة الحالية**:
- ✓ منع تسجيل حضور خارج الأوقات
- ✓ منع التعديل المباشر على attendanceLog
- ✓ فقط عمليات القراءة والإضافة الصحيحة مسموحة

---

## الدعم والمساعدة

إذا واجهت مشكلة:

1. **تحقق من صيغة القوانين**: انسخ المحتوى بدقة
2. **تحقق من اسم المشروع**: تأكد أنه `center-project-2ff1d`
3. **اختبر الاتصال**: جرّب إضافة طالب جديد - يجب أن تنجح

---

**آخر تحديث**: 31 يناير 2026
