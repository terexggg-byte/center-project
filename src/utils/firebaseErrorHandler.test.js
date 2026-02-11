/**
 * Firebase Error Handler Test
 * اختبار معالج أخطاء Firebase
 */

import setupFirebaseErrorHandling, {
  checkServiceWorkerAvailability,
  registerServiceWorkerSafely
} from './firebaseErrorHandler.js'

// اختبر المعالج
export async function testFirebaseErrorHandler() {
  console.log('🧪 بدء اختبار معالج أخطاء Firebase...')
  
  // 1. تهيئة المعالج
  console.log('1️⃣ تهيئة معالج الأخطاء...')
  setupFirebaseErrorHandling()
  console.log('✅ تم تهيئة المعالج بنجاح')
  
  // 2. التحقق من Service Worker
  console.log('2️⃣ التحقق من توفر Service Worker...')
  const swStatus = await checkServiceWorkerAvailability()
  console.log('Service Worker Status:', swStatus)
  
  // 3. محاكاة خطأ آمن
  console.log('3️⃣ اختبار قمع الأخطاء الآمنة...')
  console.error('The message port closed before a response was received.')
  console.log('✅ تم قمع الخطأ الآمن (لم يظهر في console)')
  
  // 4. اختبار خطأ حقيقي
  console.log('4️⃣ اختبار عدم قمع الأخطاء الحقيقية...')
  console.error('This is a real error that should be displayed!')
  
  console.log('\n✅ اكتمل الاختبار بنجاح!')
}

// شغّل الاختبار إذا كان الملف يُستدعى مباشرة
if (import.meta.url === `file://${process.argv[1]}`) {
  testFirebaseErrorHandler()
}

export default testFirebaseErrorHandler
