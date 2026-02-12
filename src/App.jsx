import React, { useState, useEffect, useMemo, useRef } from 'react';
import { initializeApp } from 'firebase/app';
import { 
    getAuth, 
    signInAnonymously, 
    onAuthStateChanged,
    signInWithCustomToken,
    getIdTokenResult,
} from 'firebase/auth';
import { 
  getFirestore, 
  collection, 
    getDocs,
    limit,
    startAfter,
  addDoc, 
  updateDoc, 
  deleteDoc,
  doc, 
  onSnapshot, 
  serverTimestamp,
  arrayUnion,
  arrayRemove,
  setDoc,
    writeBatch,
  orderBy,
  query 
} from 'firebase/firestore';
import {
    Users,
    QrCode,
    DollarSign,
    LogOut,
    Plus,
    Search,
    X,
    Save,
    Edit,
    Trash2,
    Copy,
    CheckCircle,
    AlertCircle,
    Camera,
    IdCard,
    History,
    Loader2,
    Calendar,
    Check,
    Sparkles,
    BrainCircuit,
    TrendingUp,
    Clock,
    TrendingDown,
    Download,
    Award,
    Settings,
    Lock,
    MessageCircle,
    PieChart,
    Receipt,
    FileText,
    Smartphone,
    AlertTriangle,
    ClipboardList,
    ListPlus,
    Printer,
    Moon,
    Sun,
    CreditCard,
} from 'lucide-react';
import { formatTime12H as formatTime12HUtil } from './utils/scheduleUtils';
import { initializeOptimizations } from './optimizations';
import ScheduleManager from './components/ScheduleManager';
import ScheduleValidator from './components/ScheduleValidator';
import { useSubscription } from './hooks/useSubscription';
import Subscription from './components/Subscription';
import {
  SubscriptionAlert,
  ProtectedButton,
  ProtectedInput,
} from './components/SubscriptionGuard';
import SuperAdminDashboard from './components/SuperAdminDashboard';

// --- تهيئة Firebase ---
const firebaseConfig = {
  apiKey: "AIzaSyCr6ULgyGaIgfmuqi8dXGusa1aY_aTHXDE",
  authDomain: "center-project-2ff1d.firebaseapp.com",
  projectId: "center-project-2ff1d",
  storageBucket: "center-project-2ff1d.firebasestorage.app",
  messagingSenderId: "1009945773441",
  appId: "1:1009945773441:web:6b838fdefd56c8de7b9480",
  measurementId: "G-KP4PYETNPE"
};
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
let appId = (typeof window !== 'undefined' && window.__selectedCenter) || (typeof window !== 'undefined' && localStorage.getItem('selectedCenter')) || 'center-ahmed-badr'; // default center

// معالجة آمنة لأخطاء Firebase MessagePort
if (typeof window !== 'undefined') {
  // Override the message port error handler in Firebase's internal storage
  // تجاهل أخطاء "message port closed" من Firebase Storage
  if (navigator.serviceWorker) {
    navigator.serviceWorker.ready
      .then(() => {
        // Service Worker موجود - لا توجد مشكلة
      })
      .catch(() => {
        // Service Worker غير متاح - لا توجد مشكلة
      });
  }
}

// --- إعدادات Gemini API ---
const apiKey = "AIzaSyBErHoK_4ZnAZxk_BZsAtHUEOP-QsF0c5E"; 

// --- بسيط جداً: Unified Camera Helper ---
const startQRCamera = async (videoRefElement, onQRDetected) => {
  if (!videoRefElement) return;
  
  try {
    // أطلب الكاميرا: الخلفية هي الأولوية، بدون constraints صارمة
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: 'environment' } }
    });
    
    // ربط الـ stream بـ video element
    videoRefElement.srcObject = stream;
    videoRefElement.play().catch(e => console.error('Video play failed:', e));
    
    // اكتشف QR codes باستخدام Html5Qrcode
    if (window.Html5Qrcode && onQRDetected) {
      const scanner = new window.Html5Qrcode(videoRefElement.id);
      await scanner.start(
        { facingMode: { ideal: 'environment' } },
        { fps: 10, qrbox: { width: 250, height: 250 } },
        (decodedText) => onQRDetected(decodedText),
        () => {} // Silently ignore errors
      );
      return scanner;
    }
    
    return null;
  } catch (error) {
    console.error('Camera error:', error);
    return null;
  }
};

const stopQRCamera = async (scanner, videoRefElement) => {
  // أوقف scanner إن وجد
  if (scanner) {
    try {
      await scanner.stop();
      await scanner.clear();
    } catch (e) {}
  }
  
  // أوقف جميع video tracks
  if (videoRefElement?.srcObject) {
    videoRefElement.srcObject.getTracks().forEach(track => track.stop());
    videoRefElement.srcObject = null;
  }
};

// --- Camera device selection helper ---
const pickPreferredDeviceId = async (isMountedRef, preferFront = false) => {
    try {
        if (!navigator?.mediaDevices?.enumerateDevices) return null;
        let devices = await navigator.mediaDevices.enumerateDevices();
        let videoInputs = devices.filter(d => d.kind === 'videoinput');

        // If labels are empty (no permission), request permission briefly
        const labelsAvailable = videoInputs.every(d => d.label && d.label.length > 0);
        if (!labelsAvailable) {
            try {
                const s = await navigator.mediaDevices.getUserMedia({ video: true });
                s.getTracks().forEach(t => t.stop());
                if (!isMountedRef.current) return null;
                devices = await navigator.mediaDevices.enumerateDevices();
                videoInputs = devices.filter(d => d.kind === 'videoinput');
            } catch (e) {
                // ignore permission failure
            }
        }

        if (!isMountedRef.current) return null;
        if (!videoInputs.length) return null;

        const entries = videoInputs.map(d => ({ id: d.deviceId, label: (d.label || '').toLowerCase() }));

        const excludeTokens = ['wide', 'ultra', 'ultrawide', '0.5x'];

        if (!preferFront) {
            // Prefer back non-wide cameras: exclude labels with front/selfie and excludeTokens
            const nonFront = entries.filter(e => !/front|face|selfie/.test(e.label));
            const backNonWide = nonFront.filter(e => !excludeTokens.some(tok => e.label.includes(tok)));
            if (backNonWide.length) return backNonWide[0].id;

            // Next: any labeled back/rear/main and not wide
            const backLabeled = entries.filter(e => /back|rear|main/.test(e.label) && !excludeTokens.some(tok => e.label.includes(tok)));
            if (backLabeled.length) return backLabeled[0].id;

            // Next: any labeled back/rear/main (even if wide)
            const anyBack = entries.filter(e => /back|rear|main/.test(e.label));
            if (anyBack.length) return anyBack[0].id;
        }

        // Prefer front if requested or fallback
        const front = entries.find(e => /front|face|selfie/.test(e.label));
        if (front) return front.id;

        // Final fallback: first device
        return entries[0].id;
    } catch (e) {
        return null;
    }
};

// --- أدوات مساعدة ---

const toEnglishDigits = (str) => {
    if (!str) return '';
    return str.toString().replace(/[٠-٩]/g, d => "٠١٢٣٤٥٦٧٨٩".indexOf(d));
};

// Helper function to get theme storage key based on user role
const getThemeStorageKey = (role) => {
    return role ? `theme_${role}` : 'theme_default';
};

// Filter students by registration date: only those created on or before end of selected month
const filterStudentsByMonth = (students, selectedMonth) => {
    if (!selectedMonth || !students) return students;
    try {
        const [y, m] = (selectedMonth || '').split('-').map(Number);
        const endOfMonth = new Date(y, (m || 1), 0, 23, 59, 59, 999); // last ms of selected month

        return students.filter(s => {
            if (!s.createdAt) return true; // if no createdAt, include by default
            let regDate = null;
            // Handle Firestore Timestamp
            if (typeof s.createdAt === 'object' && s.createdAt.seconds) {
                regDate = new Date(s.createdAt.seconds * 1000);
            } else {
                regDate = new Date(s.createdAt);
            }
            return regDate <= endOfMonth;
        });
    } catch (e) {
        return students;
    }
};

// Helper to determine if month is past, current, or future
const getMonthStatus = (selectedMonth, currentMonth) => {
    if (!selectedMonth || !currentMonth) return 'current';
    if (selectedMonth < currentMonth) return 'past';
    if (selectedMonth > currentMonth) return 'future';
    return 'current';
};

const openWhatsApp = (phone, message) => {
    if (!phone) return;
    let formattedPhone = toEnglishDigits(phone);
    formattedPhone = formattedPhone.startsWith('0') ? '+2' + formattedPhone : formattedPhone;
    const url = `https://wa.me/${formattedPhone}?text=${encodeURIComponent(message)}`;
    window.open(url, '_blank');
};

const printReceipt = (paymentData, student, centerName = "سنتر أحمد بدر") => {
    // Ensure we have a timestamp to show the real payment time
    const dt = paymentData && paymentData.timestamp ? new Date(paymentData.timestamp) : new Date();
    const printWindow = window.open('', '', 'width=600,height=600');
    if (printWindow) {
        printWindow.document.write(`
            <html dir="rtl">
                <head>
                    <title>إيصال سداد - ${student.name}</title>
                    <style>
                        body { font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; padding: 24px; color: #111; }
                        .receipt-box { border: 1px solid #e6e6e6; padding: 22px; max-width: 460px; margin: 0 auto; border-radius: 12px; }
                        .header { text-align: center; margin-bottom: 14px; }
                        .header h2 { margin: 0; color: #0ea5e9; font-size: 20px; }
                        .header p { margin: 6px 0 0; color: #666; font-size: 12px; }
                        .row { display: flex; justify-content: space-between; margin-bottom: 10px; font-size: 14px; }
                        .label { font-weight: 700; color: #333; }
                        .amount-box { background: linear-gradient(90deg,#ecfeff,#f0f9ff); padding: 12px; text-align: center; border-radius: 8px; margin: 14px 0; border: 1px solid #d1f5ff; }
                        .amount-value { font-size: 26px; font-weight: 800; color: #0369a1; }
                        .footer { text-align: center; margin-top: 18px; font-size: 12px; color: #666; }
                        .small { font-size: 12px; color: #666; }
                        @media print { body { -webkit-print-color-adjust: exact; } .receipt-box { border: 1px solid #000; } }
                    </style>
                </head>
                <body>
                    <div class="receipt-box">
                        <div class="header">
                            <h2>⚛️ ${centerName}</h2>
                            <p class="small">إيصال سداد إلكتروني</p>
                        </div>
                        <div class="row"><span class="label">التاريخ</span> <span>${dt.toLocaleDateString('ar-EG')} ${dt.toLocaleTimeString('ar-EG')}</span></div>
                        <div class="row"><span class="label">الطالب</span> <span>${student.name}</span></div>
                        <div class="row"><span class="label">الكود</span> <span style="font-family: monospace">${student.qrCode || ''}</span></div>
                        <div class="row"><span class="label">عن شهر</span> <span>${paymentData.month}</span></div>
                        <div class="amount-box">
                            <div class="amount-value">${paymentData.amount} ج.م</div>
                            <div class="small">مدفوع</div>
                        </div>
                        <div class="footer">
                            <div>تم استلام المبلغ بنجاح</div>
                            <div style="margin-top:6px;">${centerName}</div>
                        </div>
                    </div>
                    <script>
                        window.onload = function() { setTimeout(()=>{ window.print(); window.close(); }, 200); }
                    </script>
                </body>
            </html>
        `);
        printWindow.document.close();
    }
};

const exportStudentsToCSV = async (students, settings, monthForFilename) => {
    // Export attendance report with proper title, sorting, and formatting
    try {
        const XLSX = await import('xlsx');

        // Sorting: grade asc, group asc, then Arabic name alphabetically (no duplicates)
        const collator = new Intl.Collator('ar', { sensitivity: 'base' });
        const uniqueStudents = Array.from(
          new Map(students.map(s => [s.id, s])).values()
        ).sort((a, b) => {
            const ga = Number(a.grade || 0), gb = Number(b.grade || 0);
            if (ga !== gb) return ga - gb;
            if ((a.group||'') !== (b.group||'')) return (a.group||'').localeCompare(b.group||'');
            return collator.compare(a.name || '', b.name || '');
        });

        // Create data rows with clear headers and attendance status
        const rows = uniqueStudents.map(s => {
            // Determine attendance status for the selected month
            let status = 'غائب';
            if (Array.isArray(s.attendanceLog) && s.attendanceLog.some(d => d.startsWith(monthForFilename))) {
                status = 'حاضر';
            }
            return {
                'اسم الطالب': s.name,
                'الصف': settings.grades?.find(g => g.id === s.grade)?.name || s.grade,
                'المجموعة': s.group,
                'كود الطالب': s.qrCode,
                'رقم الطالب': s.phone || '-',
                'رقم ولي الأمر': s.parentPhone || '-',
                'حالة الطالب': status
            };
        });

        // Create workbook with title
        const ws = XLSX.utils.json_to_sheet(rows);
        
        // Set column widths for better readability
        ws['!cols'] = [
            { wch: 16 },  // اسم الطالب
            { wch: 14 },  // الصف
            { wch: 10 },  // المجموعة
            { wch: 12 },  // كود الطالب
            { wch: 14 },  // رقم الطالب
            { wch: 14 },  // رقم ولي الأمر
            { wch: 10 }   // حالة الطالب
        ];

        // Add title row at the top
        const titleRow = [['تقرير الحضور']];
        XLSX.utils.sheet_add_aoa(ws, titleRow, { origin: 'A1' });

        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, 'تقرير الحضور');

        const now = new Date();
        const monthString = monthForFilename || now.toISOString().slice(0, 7);
        const centerName = 'سنتر أحمد بدر';
        const filename = `${centerName.replace(/\s+/g, '_')}_حضور_${monthString}.xlsx`;

        const wbout = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
        const blob = new Blob([wbout], { type: 'application/octet-stream' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = filename;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);

        try { localStorage.setItem('lastExportMonth', monthString); window.dispatchEvent(new Event('export-done')); } catch(e){}
    } catch (e) {
        console.error(e);
    }
};

const exportStudentBasicData = async (students, settings) => {
    // تصدير البيانات الأساسية للطلاب فقط (بدون حالة الحضور)
    try {
        const XLSX = await import('xlsx');

        // الترتيب: الصف تصاعدي، المجموعة تصاعدية، ثم الاسم العربي ترتيب أبجدي (بدون تكرار)
        const collator = new Intl.Collator('ar', { sensitivity: 'base' });
        const uniqueStudents = Array.from(
          new Map(students.map(s => [s.id, s])).values()
        ).sort((a, b) => {
            const ga = Number(a.grade || 0), gb = Number(b.grade || 0);
            if (ga !== gb) return ga - gb;
            if ((a.group||'') !== (b.group||'')) return (a.group||'').localeCompare(b.group||'');
            return collator.compare(a.name || '', b.name || '');
        });

        // إنشاء صفوف البيانات الأساسية فقط
        const rows = uniqueStudents.map(s => ({
            'اسم الطالب': s.name,
            'الصف': settings.grades?.find(g => g.id === s.grade)?.name || s.grade,
            'المجموعة': s.group,
            'كود الطالب': s.qrCode,
            'رقم الطالب': s.phone || '-',
            'رقم ولي الأمر': s.parentPhone || '-'
        }));

        // إنشاء ورقة العمل
        const ws = XLSX.utils.json_to_sheet(rows);
        
        // تعيين عرض الأعمدة
        ws['!cols'] = [
            { wch: 16 },  // اسم الطالب
            { wch: 14 },  // الصف
            { wch: 10 },  // المجموعة
            { wch: 12 },  // كود الطالب
            { wch: 14 },  // رقم الطالب
            { wch: 14 }   // رقم ولي الأمر
        ];

        // إضافة صف العنوان في الأعلى
        const titleRow = [['بيانات الطلاب']];
        XLSX.utils.sheet_add_aoa(ws, titleRow, { origin: 'A1' });

        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, 'البيانات');

        // إضافة UTF-8 BOM للدعم الكامل للعربية
        const BOM = '\uFEFF';
        const csv = XLSX.utils.sheet_to_csv(ws);
        const blob = new Blob([BOM + csv], { type: 'text/csv;charset=utf-8;' });
        const link = document.createElement('a');
        link.href = URL.createObjectURL(blob);
        link.download = `بيانات-الطلاب-${new Date().toLocaleDateString('ar-EG')}.csv`;
        link.click();

    } catch (e) {
        console.error(e);
    }
};

const ConfirmDialog = ({ isOpen, message, onConfirm, onCancel }) => {
    if (!isOpen) return null;
    return (
        <div className="fixed inset-0 bg-black/60 z-[150] flex items-center justify-center p-3 sm:p-4 backdrop-blur-sm animate-in fade-in overflow-y-auto">
            <div className="bg-white dark:bg-slate-900 rounded-2xl sm:rounded-3xl p-5 sm:p-7 max-w-sm w-full mx-2 shadow-2xl scale-100 animate-in zoom-in-95 border-t-4 border-amber-500 my-4 max-h-[90vh] overflow-y-auto">
                <div className="flex justify-center mb-5 text-amber-500 bg-amber-50 dark:bg-amber-900/20 w-16 h-16 rounded-full items-center mx-auto shrink-0">
                    <AlertTriangle size={32} />
                </div>
                <h3 className="text-lg sm:text-xl font-bold text-center text-gray-800 dark:text-gray-100 mb-3">هل أنت متأكد؟</h3>
                <p className="text-gray-500 dark:text-gray-400 text-center mb-7 text-sm leading-relaxed">{message}</p>
                <div className="flex flex-col xs:flex-row gap-3">
                    <button onClick={onConfirm} className="flex-1 bg-red-600 dark:bg-red-700 text-white py-3 rounded-xl font-bold hover:bg-red-700 dark:hover:bg-red-800 transition-colors shadow-lg shadow-red-200 dark:shadow-red-900/40 min-h-[44px] no-tap-highlight active-scale text-sm sm:text-base">نعم، نفذ الإجراء</button>
                    <button onClick={onCancel} className="flex-1 bg-gray-100 dark:bg-slate-800 text-gray-700 dark:text-gray-300 py-3 rounded-xl font-bold hover:bg-gray-200 dark:hover:bg-slate-700 transition-colors min-h-[44px] no-tap-highlight active-scale text-sm sm:text-base">إلغاء</button>
                </div>
            </div>
        </div>
    );
};

// --- نظام الصوتيات ---
const SoundSystem = {
    ctx: null,
    init: function() {
        if (!this.ctx) {
            this.ctx = new (window.AudioContext || window.webkitAudioContext)();
        }
    },
    playTone: function(freq, type, duration, delay = 0) {
        if (!this.ctx) this.init();
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, this.ctx.currentTime + delay);
        gain.gain.setValueAtTime(0.1, this.ctx.currentTime + delay);
        gain.gain.exponentialRampToValueAtTime(0.00001, this.ctx.currentTime + delay + duration);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(this.ctx.currentTime + delay);
        osc.stop(this.ctx.currentTime + delay + duration);
    },
    playSuccess: function() {
        this.playTone(800, 'sine', 0.1);
        this.playTone(1200, 'sine', 0.2, 0.1);
    },
    playError: function() {
        this.playTone(150, 'sawtooth', 0.3);
        this.playTone(120, 'sawtooth', 0.3, 0.2);
    },
    playWarning: function() {
        this.playTone(400, 'square', 0.1);
        this.playTone(600, 'square', 0.1, 0.1);
        this.playTone(400, 'square', 0.1, 0.2);
    },
    playPayment: function() {
        this.playTone(1200, 'sine', 0.1);
        this.playTone(1600, 'triangle', 0.1, 0.05);
        this.playTone(2000, 'sine', 0.3, 0.1);
    }
};

// دالة تحليل الأداء باستخدام الذكاء الاصطناعي
async function analyzeStudentPerformance(student) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-09-2025:generateContent?key=${apiKey}`;
  
  const quizzes = student.quizzes || [];
  const exams = student.exams || [];
  
  const gradesText = [
    ...quizzes.map(q => `كويز ${q.title}: ${q.score}/${q.total}`),
    ...exams.map(e => `امتحان ${e.title}: ${e.score}/${e.total}`)
  ].join(", ");

  const attendanceCount = student.attendanceLog?.length || 0;

  const prompt = `
    أنت المستشار التربوي الذكي للأستاذ أحمد بدر، مدرس فيزياء متميز.
    لديك طالب بالبيانات التالية:
    الاسم: ${student.name}
    الصف: ${student.grade} ثانوي
    المجموعة: ${student.group}
    سجل الدرجات: ${gradesText || "لا توجد درجات"}
    عدد مرات الحضور المسجلة: ${attendanceCount}

    المطلوب:
    1. تحليل سريع لمستوى الطالب (ممتاز، جيد، يحتاج تحسين) بناءً على الدرجات وتطورها.
    2. نصيحة محددة جداً للطالب لتحسين مستواه في الفيزياء.
    3. اجعل الرد قصيراً (لا يتجاوز 3 جمل) وبلهجة مصرية مشجعة وودودة وموجهة الى ولي امر الطالب.
  `;

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }]
      })
    });
    const data = await response.json();
    return data.candidates?.[0]?.content?.parts?.[0]?.text || "لم أتمكن من تحليل البيانات حالياً.";
  } catch (error) {
    return "عذراً، حدث خطأ أثناء الاتصال بالذكاء الاصطناعي.";
  }
}

// --- مكون ErrorBoundary صغير لعرض أخطاء وقت التشغيل بدلاً من الشاشة الفارغة ---
class ErrorBoundary extends React.Component {
    constructor(props) {
        super(props);
        this.state = { hasError: false, error: null, info: null };
    }

    static getDerivedStateFromError(error) {
        return { hasError: true, error };
    }

    componentDidCatch(error, info) {
        // سجل الخطأ للمطور
        console.error('ErrorBoundary caught:', error, info);
        this.setState({ info });
    }

    reset = () => this.setState({ hasError: false, error: null, info: null });

    render() {
        if (!this.state.hasError) return this.props.children;

        return (
            <div className="p-6 max-w-3xl mx-auto bg-red-50 dark:bg-red-900/20 rounded-lg border border-red-200 dark:border-red-800">
                <h3 className="text-lg font-bold text-red-800 dark:text-red-200">حدث خطأ أثناء تحميل الصفحة</h3>
                <p className="text-sm text-red-700 dark:text-red-300 mt-2">{this.state.error?.message || 'خطأ غير متوقع'}</p>
                <div className="mt-4 flex gap-2">
                    <button onClick={this.reset} className="px-3 py-2 bg-white dark:bg-gray-800 border rounded-md">أعد المحاولة</button>
                    <button onClick={() => window.location.reload()} className="px-3 py-2 bg-red-600 text-white rounded-md">إعادة تحميل</button>
                </div>
                <details className="mt-4 text-xs text-gray-600 dark:text-gray-300">
                    <summary>تفاصيل الخطأ (للمطور)</summary>
                    <pre className="whitespace-pre-wrap">{this.state.info?.componentStack}</pre>
                </details>
            </div>
        );
    }
}

// --- المكون الرئيسي للتطبيق ---
export default function PhysicsCenterManager() {
  const [user, setUser] = useState(null);
  const [view, setView] = useState('dashboard'); 
  const [role, setRole] = useState(null); // 'admin' or 'secretary'
  const [students, setStudents] = useState([]);
  const [expenses, setExpenses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [notification, setNotification] = useState(null);
  const [pin, setPin] = useState('');
  const [loginError, setLoginError] = useState('');
    const [darkMode, setDarkMode] = useState(false);
    const [showExportReminder, setShowExportReminder] = useState(false);
    const [exportDaysLeft, setExportDaysLeft] = useState(null);

    // Payment receipt preview state
    const [paymentPreviewData, setPaymentPreviewData] = useState(null);

  // Hamburger menu state
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [userPhone, setUserPhone] = useState('');
    // selected center (reactive)
    const initialCenter = (typeof window !== 'undefined' && window.__selectedCenter) || (typeof window !== 'undefined' && localStorage.getItem('selectedCenter')) || 'center-ahmed-badr';
    const [selectedCenter, setSelectedCenter] = useState(initialCenter);
    const appId = selectedCenter;
  
  // ============ إضافة Subscription Hook ============
  const {
    subscription,
    subscriptionStatus,
    isActive: isSubscriptionActive,
    refreshSubscription,
  } = useSubscription(db, appId, user?.uid);
  
  const defaultSettings = {
      gradeFees: { '1': 150, '2': 200, '3': 250 },
      adminPin: '1234',
      secretaryPin: '5678',
      grades: [
          {id: '1', name: 'الأول الثانوي'},
          {id: '2', name: 'الثاني الثانوي'},
          {id: '3', name: 'الثالث الثانوي'}
      ],
      groups: ['A', 'B', 'C'],
      evaluationTypes: [
          {id: 'quiz', name: 'كويز (حصة)'},
          {id: 'exam', name: 'امتحان شهر'}
      ]
  };

  const [systemSettings, setSystemSettings] = useState(defaultSettings);

  // Initialize optimizations on mount
  useEffect(() => {
    initializeOptimizations();
  }, []);

  useEffect(() => {
    const initAuth = async () => {
      if (typeof __initial_auth_token !== 'undefined' && __initial_auth_token) {
        await signInWithCustomToken(auth, __initial_auth_token);
      } else {
        await signInAnonymously(auth);
      }
    };
    initAuth();
    const unsubscribe = onAuthStateChanged(auth, (u) => {
      setUser(u);
      if (!u) setLoading(false);
            if (u) {
                // try to get custom claims and set center selection from claim
                try {
                    getIdTokenResult(u).then((idRes) => {
                        const claims = idRes?.claims || {};
                        if (claims.centerId) {
                            const c = String(claims.centerId);
                            setSelectedCenter(c);
                            if (typeof window !== 'undefined') {
                                window.__selectedCenter = c;
                                localStorage.setItem('selectedCenter', c);
                            }
                        }
                        if (claims.role) {
                            setRole(String(claims.role));
                        }
                    }).catch(() => {});
                } catch (e) {}
            }
    });
    return () => unsubscribe();
  }, []);

    // Initialize theme from localStorage (fallback to system preference)
    useEffect(() => {
        try {
            const themeKey = getThemeStorageKey(role);
            const saved = localStorage.getItem(themeKey);
            
            let isDark;
            if (saved !== null) {
                isDark = saved === 'true';
            } else {
                // Only check system preference on first load for this role
                const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
                isDark = prefersDark;
            }
            
            setDarkMode(isDark);
            document.documentElement.classList.toggle('dark', isDark);
        } catch (e) {
            // ignore
        }
    }, [role]); // Dependency on role - when role changes, update theme

    // Save theme preference when darkMode changes
    useEffect(() => {
        try {
            const themeKey = getThemeStorageKey(role);
            localStorage.setItem(themeKey, darkMode ? 'true' : 'false');
            document.documentElement.classList.toggle('dark', darkMode);
        } catch (e) {
            // ignore
        }
    }, [darkMode, role]); // Save when either darkMode or role changes

    // Export reminder: show in last 5 days of month or on first view of new month
    useEffect(() => {
        try {
            const now = new Date();
            const currentMonth = now.toISOString().slice(0,7);
            const lastExport = localStorage.getItem('lastExportMonth');
            const dismissed = localStorage.getItem('reminderDismissedForMonth');
            const lastDay = new Date(now.getFullYear(), now.getMonth()+1, 0).getDate();
            const daysLeft = lastDay - now.getDate();
            const lastSeen = localStorage.getItem('lastSeenReminderMonth');

            // Show when in the last 5 days (daysLeft <= 4) or on first view of new month
            const shouldShow = (daysLeft <= 4 || lastSeen !== currentMonth) && lastExport !== currentMonth && dismissed !== currentMonth;
            if (shouldShow) {
                setExportDaysLeft(daysLeft);
                setShowExportReminder(true);
            }
            localStorage.setItem('lastSeenReminderMonth', currentMonth);
        } catch (e) {}
    }, []);

  useEffect(() => {
    if (!user) return;
    
    // جلب الطلاب
    const qStudents = collection(db, 'artifacts', appId, 'public', 'data', 'students');
    const unsubscribeStudents = onSnapshot(qStudents, (snapshot) => {
      const studentsData = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      }));
      setStudents(studentsData);
      setLoading(false);
    });

    // جلب المصروفات (جديد)
    const qExpenses = collection(db, 'artifacts', appId, 'public', 'data', 'expenses');
    const unsubscribeExpenses = onSnapshot(qExpenses, (snapshot) => {
        const expensesData = snapshot.docs.map(doc => ({
            id: doc.id,
            ...doc.data()
        }));
        setExpenses(expensesData);
    });

    // جلب الإعدادات
    const settingsDocRef = doc(db, 'artifacts', appId, 'public', 'data', 'settings', 'config');
    const unsubscribeSettings = onSnapshot(settingsDocRef, (docSnap) => {
        if (docSnap.exists()) {
            const data = docSnap.data();
            setSystemSettings({
                ...defaultSettings,
                ...data,
                grades: data.grades || defaultSettings.grades,
                groups: data.groups || defaultSettings.groups,
                evaluationTypes: data.evaluationTypes || defaultSettings.evaluationTypes
            });
        } else {
            setDoc(settingsDocRef, defaultSettings);
            setSystemSettings(defaultSettings);
        }
    });

    // جلب الجداول وتخزينها في الذاكرة
    const qSchedules = collection(db, 'artifacts', appId, 'public', 'data', 'schedules');
    const unsubscribeSchedules = onSnapshot(qSchedules, (snapshot) => {
        const schedulesData = snapshot.docs.map(doc => ({
            id: doc.id,
            ...doc.data()
        }));
        window._schedulesCache = schedulesData;
    });

    return () => {
        unsubscribeStudents();
        unsubscribeSettings();
        unsubscribeExpenses();
        unsubscribeSchedules();
    };
  }, [user]);

  const showNotification = (msg, type = 'success') => {
    setNotification({ msg, type });
    setTimeout(() => setNotification(null), 3000);
  };

  const handleLogin = () => {
    const cleanPin = toEnglishDigits(pin);
    if (cleanPin === systemSettings.adminPin) { setRole('admin'); setView('dashboard'); setLoginError(''); }
    else if (cleanPin === systemSettings.secretaryPin) { setRole('secretary'); setView('dashboard'); setLoginError(''); }
    else { setLoginError('الكود غير صحيح'); }
  };

  const stats = useMemo(() => {
    const today = new Date().toISOString().split('T')[0];
    const presentToday = students.filter(s => s.attendanceLog?.includes(today)).length;
    
    const currentMonth = new Date().toISOString().slice(0, 7); 
    const paidStudents = students.filter(s => s.lastPaymentMonth === currentMonth);
    const paidCount = paidStudents.length;
    const unpaidCount = students.length - paidCount;
    
    let totalRevenue = 0;
    paidStudents.forEach(s => {
        const paymentRecord = s.paymentHistory?.find(p => p.month === currentMonth);
        totalRevenue += paymentRecord?.amount ? Number(paymentRecord.amount) : (systemSettings.gradeFees[s.grade] || 150);
    });

    // حساب المصروفات لهذا الشهر
    const currentMonthExpenses = expenses
        .filter(e => e.date.startsWith(currentMonth))
        .reduce((sum, item) => sum + Number(item.amount), 0);

    const netProfit = totalRevenue - currentMonthExpenses;

    const topStudents = [...students].map(s => {
        const allScores = [...(s.quizzes || []), ...(s.exams || [])];
        if (allScores.length === 0) return { ...s, avg: 0 };
        const total = allScores.reduce((acc, curr) => acc + (parseFloat(curr.score) / parseFloat(curr.total)) * 100, 0);
        return { ...s, avg: total / allScores.length };
    }).sort((a, b) => b.avg - a.avg).slice(0, 3);

    return { 
        total: students.length, 
        presentToday, 
        unpaid: unpaidCount,
        paid: paidCount,
        revenue: totalRevenue,
        expenses: currentMonthExpenses,
        netProfit: netProfit,
        topStudents
    };
  }, [students, systemSettings, expenses]);

  // Loading Screen
  if (loading) {
    return (
        <div className="w-screen h-screen bg-gradient-to-br from-gray-50 to-gray-100 dark:from-slate-900 dark:to-gray-900 flex flex-col items-center justify-center px-4 py-6" dir="rtl">
            <Loader2 size={48} className="text-blue-500 dark:text-blue-400 animate-spin mb-4 opacity-80" />
            <h1 className="text-gray-900 dark:text-white text-lg sm:text-xl md:text-2xl font-bold mb-2 text-center">سنتر أحمد بدر</h1>
            <p className="text-gray-500 dark:text-gray-400 text-xs sm:text-sm font-medium">جاري تحميل البيانات...</p>
        </div>
    );
  }

  if (!user || (!role && view !== 'login')) {
    return (
      <div className="w-screen h-screen bg-gradient-to-br from-gray-50 to-gray-100 dark:from-slate-900 dark:to-gray-900 flex items-center justify-center p-4 font-sans overflow-hidden" dir="rtl">
        <div className="bg-white dark:bg-slate-900 rounded-2xl sm:rounded-3xl shadow-2xl p-6 sm:p-8 md:p-10 w-full max-w-sm text-center relative overflow-hidden border border-gray-100 dark:border-slate-800">
          <div className="absolute top-0 left-0 w-full h-1.5 bg-gradient-to-r from-blue-500 via-indigo-500 to-blue-600 dark:from-indigo-600 dark:via-blue-600 dark:to-indigo-600"></div>
          <div className="mb-6 sm:mb-8 flex justify-center">
            <div className="bg-blue-50 dark:bg-blue-900/30 p-4 sm:p-6 rounded-2xl shadow-inner animate-pulse">
                <span className="text-4xl sm:text-5xl md:text-6xl block">⚛️</span>
            </div>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold text-gray-800 dark:text-gray-100 mb-1 sm:mb-2">سنتر أحمد بدر</h1>
          <p className="text-gray-500 dark:text-gray-400 mb-6 sm:mb-8 text-xs sm:text-sm font-medium">نظام الإدارة الشامل v8.0</p>
          
          <div className="space-y-3 sm:space-y-4">
            <div className="relative">
                <input 
                    type="password" 
                    inputMode="numeric" 
                    value={pin} 
                    onChange={(e) => setPin(toEnglishDigits(e.target.value))} 
                    placeholder="أدخل كود المرور" 
                    className="w-full text-center text-lg sm:text-2xl tracking-widest p-3 sm:p-4 border-2 border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-800 dark:text-gray-100 text-gray-900 rounded-xl sm:rounded-2xl focus:border-blue-500 focus:ring-2 focus:ring-blue-100 dark:focus:ring-blue-900/30 focus:bg-white dark:focus:bg-slate-800 outline-none transition-all font-bold min-h-[48px]" 
                />
            </div>
            {loginError && <p className="text-red-600 dark:text-red-400 text-xs sm:text-sm bg-red-50 dark:bg-red-900/20 p-3 sm:p-4 rounded-lg border border-red-100 dark:border-red-900/40 font-medium text-center">{loginError}</p>}
            <button onClick={handleLogin} className="w-full bg-blue-600 dark:bg-blue-700 text-white font-bold py-3.5 sm:py-4 rounded-xl sm:rounded-2xl shadow-lg hover:shadow-xl hover:scale-[1.02] active:scale-95 transition-all btn btn-primary min-h-[48px] text-base sm:text-lg">
                تسجيل الدخول
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="h-screen bg-gray-50 dark:bg-slate-900 font-sans overflow-hidden grid grid-cols-1 lg:grid-cols-[1fr_256px] grid-rows-[56px_1fr_64px] md:grid-rows-[64px_1fr_64px] lg:grid-rows-[64px_1fr]" dir="rtl" style={{ direction: 'rtl', paddingTop: 'var(--safe-area-inset-top)' }}>
      {/* Header */}
      <header className="col-span-1 lg:col-span-2 app-header bg-gradient-to-r from-white to-gray-50 dark:from-slate-900 dark:to-slate-800 backdrop-blur-xl border-b border-gray-200 dark:border-slate-700/50 z-50 px-2 xs:px-3 sm:px-4 md:px-5 py-2 sm:py-3 flex justify-between items-center shadow-md dark:shadow-xl w-full min-h-[56px] md:min-h-[64px] transition-all duration-300">
        <div className="flex items-center gap-1 sm:gap-2 flex-shrink-0">
            {/* Mobile Hamburger Menu */}
            <div className="lg:hidden relative">
              <button
                onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
                className="relative flex flex-col items-center justify-center w-10 h-10 sm:w-11 sm:h-11 rounded-xl hover:bg-gradient-to-br hover:from-blue-50 hover:to-indigo-50 dark:hover:from-blue-900/20 dark:hover:to-indigo-900/20 transition-all duration-200 group no-tap-highlight"
                title="القائمة"
              >
                <svg className={`w-6 h-6 sm:w-6 sm:h-6 text-gray-600 dark:text-gray-400 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-all duration-300 ${mobileMenuOpen ? 'scale-90' : 'scale-100'}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
                </svg>
                {mobileMenuOpen && <div className="absolute inset-0 bg-blue-500/10 rounded-xl animate-pulse" />}
              </button>

              {/* Dropdown Menu */}
              {mobileMenuOpen && (
                <div className="absolute top-full right-0 mt-3 w-56 bg-white/97 dark:bg-slate-900/97 backdrop-blur-xl border border-gray-200 dark:border-slate-700/50 rounded-2xl shadow-2xl dark:shadow-2xl overflow-hidden z-50 animate-in fade-in slide-in-from-top-2 duration-200">
                  {/* Header */}
                  <div className="px-4 py-4 border-b border-gray-200 dark:border-slate-700 bg-gradient-to-r from-blue-50 to-indigo-50 dark:from-blue-900/20 dark:to-indigo-900/20">
                    <p className="text-sm font-bold text-blue-600 dark:text-blue-400 flex items-center gap-2">
                      <span className="text-base">☰</span>
                      القائمة الرئيسية
                    </p>
                  </div>

                  {/* Main Sections */}
                  <div className="py-2 space-y-0.5 max-h-[70vh] overflow-y-auto">
                    <button
                      onClick={() => { setView('dashboard'); setMobileMenuOpen(false); }}
                      className={`w-full flex items-center gap-3 px-4 py-3.5 text-sm font-semibold transition-all duration-200 ${view === 'dashboard' ? 'bg-gradient-to-r from-blue-600 to-indigo-600 dark:from-blue-700 dark:to-indigo-700 text-white shadow-md' : 'text-gray-700 dark:text-gray-300 hover:bg-gradient-to-r hover:from-blue-50 hover:to-indigo-50 dark:hover:from-blue-900/30 dark:hover:to-indigo-900/30'}`}
                    >
                      <History size={18} className="shrink-0" />
                      <span>لوحة التحكم</span>
                      {view === 'dashboard' && <span className="mr-auto w-1.5 h-1.5 bg-white rounded-full" />}
                    </button>

                    <button
                      onClick={() => { setView('students'); setMobileMenuOpen(false); }}
                      className={`w-full flex items-center gap-3 px-4 py-3.5 text-sm font-semibold transition-all duration-200 ${view === 'students' ? 'bg-gradient-to-r from-blue-600 to-indigo-600 dark:from-blue-700 dark:to-indigo-700 text-white shadow-md' : 'text-gray-700 dark:text-gray-300 hover:bg-gradient-to-r hover:from-blue-50 hover:to-indigo-50 dark:hover:from-blue-900/30 dark:hover:to-indigo-900/30'}`}
                    >
                      <Users size={18} className="shrink-0" />
                      <span>إدارة الطلاب</span>
                      {view === 'students' && <span className="mr-auto w-1.5 h-1.5 bg-white rounded-full" />}
                    </button>

                    <button
                      onClick={() => { setView('attendance'); setMobileMenuOpen(false); }}
                      className={`w-full flex items-center gap-3 px-4 py-3.5 text-sm font-semibold transition-all duration-200 ${view === 'attendance' ? 'bg-gradient-to-r from-blue-600 to-indigo-600 dark:from-blue-700 dark:to-indigo-700 text-white shadow-md' : 'text-gray-700 dark:text-gray-300 hover:bg-gradient-to-r hover:from-blue-50 hover:to-indigo-50 dark:hover:from-blue-900/30 dark:hover:to-indigo-900/30'}`}
                    >
                      <QrCode size={18} className="shrink-0" />
                      <span>الحضور (QR)</span>
                      {view === 'attendance' && <span className="mr-auto w-1.5 h-1.5 bg-white rounded-full" />}
                    </button>

                    <button
                      onClick={() => { setView('payments'); setMobileMenuOpen(false); }}
                      className={`w-full flex items-center gap-3 px-4 py-3.5 text-sm font-semibold transition-all duration-200 ${view === 'payments' ? 'bg-gradient-to-r from-blue-600 to-indigo-600 dark:from-blue-700 dark:to-indigo-700 text-white shadow-md' : 'text-gray-700 dark:text-gray-300 hover:bg-gradient-to-r hover:from-blue-50 hover:to-indigo-50 dark:hover:from-blue-900/30 dark:hover:to-indigo-900/30'}`}
                    >
                      <DollarSign size={18} className="shrink-0" />
                      <span>الاشتراكات</span>
                      {stats?.unpaid > 0 && <span className="ml-auto inline-flex items-center justify-center px-2.5 py-1 rounded-full bg-rose-600 dark:bg-rose-700 text-white text-[10px] font-bold shadow-md">{stats.unpaid > 99 ? '99+' : stats.unpaid}</span>}
                      {view === 'payments' && <span className="mr-auto w-1.5 h-1.5 bg-white rounded-full" />}
                    </button>

                    <button
                      onClick={() => { setView('exams'); setMobileMenuOpen(false); }}
                      className={`w-full flex items-center gap-3 px-4 py-3.5 text-sm font-semibold transition-all duration-200 ${view === 'exams' ? 'bg-gradient-to-r from-blue-600 to-indigo-600 dark:from-blue-700 dark:to-indigo-700 text-white shadow-md' : 'text-gray-700 dark:text-gray-300 hover:bg-gradient-to-r hover:from-blue-50 hover:to-indigo-50 dark:hover:from-blue-900/30 dark:hover:to-indigo-900/30'}`}
                    >
                      <ClipboardList size={18} className="shrink-0" />
                      <span>رصد الدرجات</span>
                      {view === 'exams' && <span className="mr-auto w-1.5 h-1.5 bg-white rounded-full" />}
                    </button>

                    <button
                      onClick={() => { setView('report'); setMobileMenuOpen(false); }}
                      className={`w-full flex items-center gap-3 px-4 py-3.5 text-sm font-semibold transition-all duration-200 ${view === 'report' ? 'bg-gradient-to-r from-blue-600 to-indigo-600 dark:from-blue-700 dark:to-indigo-700 text-white shadow-md' : 'text-gray-700 dark:text-gray-300 hover:bg-gradient-to-r hover:from-blue-50 hover:to-indigo-50 dark:hover:from-blue-900/30 dark:hover:to-indigo-900/30'}`}
                    >
                      <Calendar size={18} className="shrink-0" />
                      <span>تقارير الحضور</span>
                      {view === 'report' && <span className="mr-auto w-1.5 h-1.5 bg-white rounded-full" />}
                    </button>

                    <button
                      onClick={() => { setView('schedules'); setMobileMenuOpen(false); }}
                      className={`w-full flex items-center gap-3 px-4 py-3.5 text-sm font-semibold transition-all duration-200 ${view === 'schedules' ? 'bg-gradient-to-r from-blue-600 to-indigo-600 dark:from-blue-700 dark:to-indigo-700 text-white shadow-md' : 'text-gray-700 dark:text-gray-300 hover:bg-gradient-to-r hover:from-blue-50 hover:to-indigo-50 dark:hover:from-blue-900/30 dark:hover:to-indigo-900/30'}`}
                    >
                      <Clock size={18} className="shrink-0" />
                      <span>إدارة المواعيد</span>
                      {view === 'schedules' && <span className="mr-auto w-1.5 h-1.5 bg-white rounded-full" />}
                    </button>

                    <button
                      onClick={() => { setView('subscription'); setMobileMenuOpen(false); }}
                      className={`w-full flex items-center gap-3 px-4 py-3.5 text-sm font-semibold transition-all duration-200 ${view === 'subscription' ? 'bg-gradient-to-r from-blue-600 to-indigo-600 dark:from-blue-700 dark:to-indigo-700 text-white shadow-md' : 'text-gray-700 dark:text-gray-300 hover:bg-gradient-to-r hover:from-blue-50 hover:to-indigo-50 dark:hover:from-blue-900/30 dark:hover:to-indigo-900/30'}`}
                    >
                      <CreditCard size={18} className="shrink-0" />
                      <span>💳 الاشتراك في النظام</span>
                      {view === 'subscription' && <span className="mr-auto w-1.5 h-1.5 bg-white rounded-full" />}
                    </button>
                  </div>

                  {/* Admin Section */}
                  {role === 'admin' && (
                    <>
                      <div className="border-t border-gray-200 dark:border-slate-700 py-2">
                        <button
                          onClick={() => { setView('expenses'); setMobileMenuOpen(false); }}
                          className={`w-full flex items-center gap-3 px-4 py-3.5 text-sm font-semibold transition-all duration-200 ${view === 'expenses' ? 'bg-gradient-to-r from-blue-600 to-indigo-600 dark:from-blue-700 dark:to-indigo-700 text-white shadow-md' : 'text-gray-700 dark:text-gray-300 hover:bg-gradient-to-r hover:from-blue-50 hover:to-indigo-50 dark:hover:from-blue-900/30 dark:hover:to-indigo-900/30'}`}
                        >
                          <TrendingDown size={18} className="shrink-0" />
                          <span>المصروفات</span>
                          {view === 'expenses' && <span className="mr-auto w-1.5 h-1.5 bg-white rounded-full" />}
                        </button>
                      </div>
                    </>
                  )}

                  {/* Settings & Logout */}
                  <div className="border-t border-gray-200 dark:border-slate-700 py-2">
                    <button
                      onClick={() => { setView('settings'); setMobileMenuOpen(false); }}
                      className={`w-full flex items-center gap-3 px-4 py-3.5 text-sm font-semibold transition-all duration-200 ${view === 'settings' ? 'bg-gradient-to-r from-blue-600 to-indigo-600 dark:from-blue-700 dark:to-indigo-700 text-white shadow-md' : 'text-gray-700 dark:text-gray-300 hover:bg-gradient-to-r hover:from-blue-50 hover:to-indigo-50 dark:hover:from-blue-900/30 dark:hover:to-indigo-900/30'}`}
                    >
                      <Settings size={18} className="shrink-0" />
                      <span>الإعدادات</span>
                      {view === 'settings' && <span className="mr-auto w-1.5 h-1.5 bg-white rounded-full" />}
                    </button>

                    <button
                      onClick={() => { setRole(null); setView('login'); setPin(''); setMobileMenuOpen(false); }}
                      className="w-full flex items-center gap-3 px-4 py-3.5 text-sm font-semibold transition-all duration-200 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20"
                    >
                      <LogOut size={18} className="shrink-0" />
                      <span>تسجيل الخروج</span>
                    </button>
                  </div>
                </div>
              )}
            </div>

            <button
                onClick={() => setDarkMode(d => !d)}
                title={darkMode ? 'ايقاف الوضع الليلي' : 'وضع ليلي'}
                className="relative p-2.5 sm:p-3 text-gray-500 dark:text-gray-400 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-gradient-to-br hover:from-blue-50 hover:to-indigo-50 dark:hover:from-blue-900/20 dark:hover:to-indigo-900/20 rounded-xl transition-all duration-200 min-h-[44px] min-w-[44px] flex items-center justify-center no-tap-highlight active-scale group"
            >
                {darkMode ? <Sun size={20} className="sm:w-5 sm:h-5 group-hover:rotate-12 transition-transform" /> : <Moon size={20} className="sm:w-5 sm:h-5 group-hover:-rotate-12 transition-transform" />}
            </button>
            <button 
              onClick={() => {setRole(null); setView('login'); setPin('');}}
              className="relative p-2.5 sm:p-3 text-gray-500 dark:text-gray-400 hover:text-red-500 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20 rounded-xl transition-all duration-200 min-h-[44px] min-w-[44px] flex items-center justify-center no-tap-highlight active-scale group"
              title="تسجيل الخروج"
            >
                <LogOut size={20} className="sm:w-5 sm:h-5 group-hover:scale-110 transition-transform"/>
            </button>
        </div>

        <div className="brand flex items-center gap-2 sm:gap-3 min-w-0 flex-shrink-0 hover:scale-105 transition-transform duration-300">
            <div className="logo bg-gradient-to-br from-blue-500 to-indigo-600 dark:from-indigo-600 dark:to-blue-600 text-white p-1.5 sm:p-2 rounded-xl font-bold shadow-lg dark:shadow-xl shrink-0 text-lg sm:text-xl hover:shadow-2xl transition-all duration-300 hover:scale-110">⚛️</div>
            <div className="min-w-0 hidden xs:block">
                <h2 className="text-xs sm:text-sm font-bold text-gray-800 dark:text-gray-100 truncate">أ/ أحمد بدر</h2>
                <p className="text-[10px] sm:text-[11px] text-gray-500 dark:text-gray-400 font-medium truncate">لوحة الإدارة {role === 'admin' ? '👨‍💼 (مدير)' : '👩‍💻 (سكرتارية)'}</p>
            </div>
        </div>
      </header>

      {/* Notifications */}
      {notification && (
        <div className={`fixed top-16 sm:top-20 left-1/2 transform -translate-x-1/2 z-[100] px-4 sm:px-5 py-2.5 sm:py-3.5 rounded-xl sm:rounded-2xl shadow-2xl text-white text-xs sm:text-sm font-bold animate-bounce flex items-center gap-2 sm:gap-3 max-w-[min(90vw,28rem)] mx-2 ${notification.type === 'error' ? 'bg-red-500 shadow-red-200' : notification.type === 'warning' ? 'bg-amber-500 shadow-amber-200' : 'bg-emerald-500 shadow-emerald-200'}`}>
          {notification.type === 'error' ? <AlertCircle size={16} className="sm:w-5 sm:h-5 shrink-0"/> : notification.type === 'warning' ? <AlertTriangle size={16} className="sm:w-5 sm:h-5 shrink-0"/> : <CheckCircle size={16} className="sm:w-5 sm:h-5 shrink-0"/>}
          <span className="line-clamp-2">{notification.msg}</span>
        </div>
      )}

      {/* Mobile Menu Overlay */}
      {mobileMenuOpen && (
        <div
          className="lg:hidden fixed inset-0 z-40 bg-black/20 dark:bg-black/40 backdrop-blur-sm"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* معاينة إيصال قبل الطباعة */}
      {paymentPreviewData && (
          <div className="fixed inset-0 bg-black/40 z-[140] flex items-center justify-center p-3 sm:p-4 backdrop-blur-sm animate-in fade-in duration-300 overflow-y-auto">
              <div className="bg-white dark:bg-slate-900 rounded-2xl sm:rounded-3xl p-4 sm:p-6 md:p-8 w-full max-w-md text-center shadow-2xl scale-100 animate-in zoom-in-95 border-t-8 border-amber-500 my-4">
                  <h3 className="text-lg sm:text-xl font-bold text-gray-800 dark:text-gray-100 mb-4 sm:mb-5">معاينة الإيصال</h3>
                  <div className="p-4 sm:p-5 bg-gray-50 dark:bg-slate-800 rounded-2xl text-right space-y-2 sm:space-y-3 text-xs sm:text-sm">
                      <div className="font-bold text-gray-800 dark:text-gray-100">⚛️ سنتر أحمد بدر</div>
                      <div className="text-gray-600 dark:text-gray-400">
                        الطالب: <span className="font-bold text-gray-800 dark:text-gray-100">{paymentPreviewData.student.name}</span>
                      </div>
                      <div className="text-gray-600 dark:text-gray-400">
                        الصف/المجموعة: <span className="font-bold text-gray-800 dark:text-gray-100">{systemSettings.grades?.find(g => g.id === paymentPreviewData.student.grade)?.name || paymentPreviewData.student.grade} / {paymentPreviewData.student.group}</span>
                      </div>
                      <div className="text-gray-600 dark:text-gray-400">
                        المبلغ: <span className="font-bold text-emerald-600 dark:text-emerald-400">{paymentPreviewData.payment.amount} ج.م</span>
                      </div>
                      <div className="text-gray-600 dark:text-gray-400">
                        عن شهر: <span className="font-bold text-gray-800 dark:text-gray-100">{paymentPreviewData.payment.month}</span>
                      </div>
                      <div className="text-gray-600 dark:text-gray-400">
                        التاريخ: <span className="font-bold text-gray-800 dark:text-gray-100 text-[11px] sm:text-xs">{new Date(paymentPreviewData.payment.timestamp).toLocaleString('ar-EG')}</span>
                      </div>
                  </div>
                  <div className="flex gap-2 sm:gap-3 mt-4 sm:mt-5">
                      <button onClick={() => { printReceipt(paymentPreviewData.payment, paymentPreviewData.student); setPaymentPreviewData(null); }} className="flex-1 bg-amber-600 dark:bg-amber-700 text-white py-2.5 sm:py-3 rounded-lg sm:rounded-xl font-bold text-xs sm:text-sm hover:bg-amber-700 dark:hover:bg-amber-800 transition-colors btn btn-primary min-h-[40px] sm:min-h-[44px]">
                          تأكيد الطباعة
                      </button>
                      <button onClick={() => setPaymentPreviewData(null)} className="flex-1 bg-gray-100 dark:bg-slate-800 text-gray-700 dark:text-gray-300 py-2.5 sm:py-3 rounded-lg sm:rounded-xl font-bold text-xs sm:text-sm hover:bg-gray-200 dark:hover:bg-slate-700 transition-colors btn btn-ghost min-h-[40px] sm:min-h-[44px]">
                          إلغاء
                      </button>
                  </div>
              </div>
          </div>
      )}

      {/* Main Content */}
    <main className="col-span-1 lg:col-span-1 row-span-1 w-full px-2 xs:px-3 sm:px-4 md:px-5 py-3 sm:py-4 md:py-5 overflow-y-auto animate-in fade-in duration-300 pb-28 sm:pb-32 lg:pb-0">
                {/* Subscription Status Alert */}
                {subscriptionStatus && <SubscriptionAlert status={subscriptionStatus.status} daysRemaining={subscriptionStatus.daysRemaining} onRenew={() => setView('subscription')} />}
                
                {showExportReminder && (
                    <div className="bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-900/40 text-amber-700 dark:text-amber-300 p-3 sm:p-4 rounded-xl sm:rounded-2xl mb-3 sm:mb-4 flex flex-col xs:flex-row items-start xs:items-center justify-between gap-2 sm:gap-3 text-xs sm:text-sm">
                                <div className="font-medium flex-1">
                                    لم تقم بتصدير بيانات هذا الشهر بعد. 
                                    {exportDaysLeft === 0 ? (
                                        <span className="font-semibold">اليوم آخر يوم في الشهر.</span>
                                    ) : (
                                        <span className="font-semibold">تبقى {Math.max(0, exportDaysLeft)} يوم على نهاية الشهر.</span>
                                    )}
                                    هل تريد التصدير الآن؟
                                </div>
                        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 w-full xs:w-auto">
                            <button onClick={() => { setView('students'); }} className="flex-1 xs:flex-none bg-amber-600 dark:bg-amber-700 text-white px-3 sm:px-4 py-2.5 rounded-lg font-bold text-xs sm:text-sm hover:bg-amber-700 dark:hover:bg-amber-800 transition-colors btn btn-primary min-h-[44px] sm:min-h-[44px] no-tap-highlight active-scale">
                                تصدير الآن
                            </button>
                            <button onClick={() => { localStorage.setItem('reminderDismissedForMonth', new Date().toISOString().slice(0,7)); setShowExportReminder(false); }} className="flex-1 xs:flex-none bg-transparent text-amber-700 dark:text-amber-300 px-3 sm:px-4 py-2.5 rounded-lg border border-amber-200 dark:border-amber-900/40 font-bold text-xs sm:text-sm hover:bg-amber-100 dark:hover:bg-amber-900/20 transition-colors min-h-[44px] sm:min-h-[44px] no-tap-highlight active-scale">
                              تذكرني لاحقاً
                            </button>
                        </div>
                    </div>
                )}

                                {role === 'superAdmin' && (
                                    <div className="mb-3">
                                        <button onClick={() => setView('superadmin')} className="bg-indigo-600 text-white px-3 py-2 rounded">لوحة السوبر أدمن</button>
                                    </div>
                                )}

                {view === 'dashboard' && <Dashboard stats={stats} setView={setView} students={students} settings={systemSettings} expenses={expenses} />}
        {view === 'students' && <StudentsManager db={db} appId={appId} showNotification={showNotification} students={students} role={role} settings={systemSettings} />}
        {view === 'attendance' && <AttendanceScanner db={db} appId={appId} students={students} showNotification={showNotification} />}
        {view === "schedules" && <ScheduleManager db={db} appId={appId} settings={systemSettings} students={students} />}
        {view === 'payments' && <PaymentsManager db={db} appId={appId} students={students} showNotification={showNotification} settings={systemSettings} />}
        {view === 'expenses' && <ExpensesManager db={db} appId={appId} expenses={expenses} showNotification={showNotification} />}
        {view === 'exams' && <ExamsManager db={db} appId={appId} students={students} showNotification={showNotification} settings={systemSettings} />}
        {view === 'superadmin' && role === 'superAdmin' && <SuperAdminDashboard db={db} />}
        {view === 'report' && <GeneralAttendanceReport students={students} settings={systemSettings} />}
        {view === 'settings' && <SettingsPanel db={db} appId={appId} settings={systemSettings} showNotification={showNotification} role={role} />}
                {view === 'subscription' && (
                    <ErrorBoundary>
                        <Subscription
                            subscription={subscription}
                            appId={appId}
                            userId={user?.uid}
                            userEmail={user?.email || 'demo@center.com'}
                            userPhone={userPhone}
                            onSubscriptionUpdate={() => refreshSubscription()}
                            onClose={() => setView('dashboard')}
                        />
                    </ErrorBoundary>
                )}
      </main>

            {/* Mobile Nav (floating modern bar) */}
        <nav className="mobile-nav lg:hidden fixed bottom-4 inset-x-0 flex justify-center z-50" style={{paddingBottom: 'env(safe-area-inset-bottom)'}}>
            <div className="mx-auto w-[94%] max-w-2xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm border border-gray-200 dark:border-slate-700/60 rounded-full px-3 py-2 shadow-lg dark:shadow-2xl flex items-center justify-between gap-1">
                <NavButton icon={History} label="الرئيسية" active={view === 'dashboard'} onClick={() => { setView('dashboard'); setMobileMenuOpen(false); }} />
                <NavButton icon={Users} label="الطلاب" active={view === 'students'} onClick={() => { setView('students'); setMobileMenuOpen(false); }} />
                <NavButton icon={QrCode} label="حضور" active={view === 'attendance'} onClick={() => { setView('attendance'); setMobileMenuOpen(false); }} />
                <NavButton icon={DollarSign} label="مالية" active={view === 'payments'} onClick={() => { setView('payments'); setMobileMenuOpen(false); }} badge={stats?.unpaid} />
                <NavButton icon={ClipboardList} label="درجات" active={view === 'exams'} onClick={() => { setView('exams'); setMobileMenuOpen(false); }} />
            </div>
        </nav>

      {/* Desktop Sidebar - Right Side */}
    <nav className="sidebar hidden lg:flex col-span-1 row-span-1 lg:row-span-2 w-full bg-white dark:bg-slate-900 border-r lg:border-r lg:border-l-0 border-gray-200 dark:border-slate-700 p-3 sm:p-4 flex-col space-y-1.5 overflow-y-auto" style={{ borderRight: '1px solid currentColor', borderLeft: 'none' }}>
        <SidebarButton icon={History} label="لوحة التحكم" active={view === 'dashboard'} onClick={() => setView('dashboard')} />
        <SidebarButton icon={Users} label="إدارة الطلاب" active={view === 'students'} onClick={() => setView('students')} />
        <SidebarButton icon={ClipboardList} label="رصد الدرجات" active={view === 'exams'} onClick={() => setView('exams')} />
        <SidebarButton icon={Calendar} label="تقارير الحضور" active={view === 'report'} onClick={() => setView('report')} />
        <SidebarButton icon={QrCode} label="الماسح الضوئي (QR)" active={view === 'attendance'} onClick={() => setView('attendance')} />
        {role === 'admin' && <SidebarButton icon={Clock} label="إدارة المواعيد" active={view === 'schedules'} onClick={() => setView('schedules')} />}
        <SidebarButton icon={DollarSign} label="الاشتراكات المالية" active={view === 'payments'} onClick={() => setView('payments')} />
        <SidebarButton icon={CreditCard} label="💳 الاشتراك في النظام" active={view === 'subscription'} onClick={() => setView('subscription')} />
        {role === 'admin' && <SidebarButton icon={TrendingDown} label="المصروفات" active={view === 'expenses'} onClick={() => setView('expenses')} />}
        <div className="flex-1"></div>
        {role === 'admin' && <SidebarButton icon={Settings} label="إعدادات النظام" active={view === 'settings'} onClick={() => setView('settings')} />}
      </nav>
    </div>
  );
}

// --- المكونات الفرعية ---

const NavButton = ({ icon: Icon, label, active, onClick, badge }) => {
    const handleClick = () => {
        try { if (navigator && navigator.vibrate) navigator.vibrate(10); } catch(e){}
        onClick && onClick();
    };

    return (
        <button
            onClick={handleClick}
            aria-current={active ? 'page' : undefined}
            className="relative flex flex-col items-center justify-center flex-shrink-0 transition-all duration-200 py-2 px-3 min-w-[54px] sm:min-w-[64px] no-tap-highlight"
        >
            <div className={`relative flex items-center justify-center w-11 h-11 sm:w-12 sm:h-12 rounded-xl transition-transform ${active ? 'bg-blue-600 dark:bg-blue-500 text-white shadow-md -translate-y-1.5 scale-105' : 'bg-transparent text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-slate-800'}`}>
                <Icon size={20} strokeWidth={active ? 2.5 : 2} />
                {/* small active indicator */}
                {active && <span className="absolute -top-2 right-0 w-2.5 h-2.5 bg-amber-400 rounded-full shadow-sm" />}
                {/* badge */}
                {typeof badge !== 'undefined' && badge !== null && Number(badge) > 0 && (
                    <span className="absolute -top-2 -right-2 inline-flex items-center justify-center px-1.5 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-bold shadow-sm">
                        {Number(badge) > 99 ? '99+' : badge}
                    </span>
                )}
            </div>
            <span className={`mt-1 text-[10px] font-semibold transition-colors text-center ${active ? 'text-blue-700 dark:text-blue-300' : 'text-gray-600 dark:text-gray-400'} `} aria-hidden={active ? 'false' : 'false'}>{label}</span>
        </button>
    );
};

const SidebarButton = ({ icon: Icon, label, active, onClick }) => (
  <button onClick={onClick} className={`flex items-center gap-3 px-3 sm:px-4 py-3 rounded-lg w-full text-right transition-all duration-200 min-h-[48px] no-tap-highlight active-scale ${
    active 
      ? 'bg-blue-600 dark:bg-blue-700 text-white shadow-lg shadow-blue-200 dark:shadow-blue-900/40' 
      : 'text-gray-600 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-slate-800 hover:text-blue-600 dark:hover:text-blue-400'
  }`}>
    <Icon size={20} strokeWidth={active ? 2.5 : 2} className="sm:w-6 sm:h-6 shrink-0" />
    <span className="text-xs sm:text-sm font-semibold truncate">{label}</span>
  </button>
);

const Dashboard = ({ stats, setView, students = [], settings = {}, expenses = [] }) => {
    const currentMonth = new Date().toISOString().slice(0,7);
    const [selectedMonth, setSelectedMonth] = useState(currentMonth);
    const [financialMonth, setFinancialMonth] = useState(currentMonth);
    const [gradeFilter, setGradeFilter] = useState('All');
    const [groupFilter, setGroupFilter] = useState('All');
    const [showAllHonor, setShowAllHonor] = useState(false);

    // حساب البيانات المالية للشهر المختار
    const financialStats = useMemo(() => {
        const paidStudents = students.filter(s => s.lastPaymentMonth === financialMonth);
        let totalRevenue = 0;
        paidStudents.forEach(s => {
            const paymentRecord = s.paymentHistory?.find(p => p.month === financialMonth);
            totalRevenue += paymentRecord?.amount ? Number(paymentRecord.amount) : 0;
        });

        const monthExpenses = expenses
            .filter(e => e.date && e.date.startsWith(financialMonth))
            .reduce((sum, item) => sum + Number(item.amount), 0);

        const netProfit = totalRevenue - monthExpenses;

        return {
            revenue: totalRevenue,
            expenses: monthExpenses,
            netProfit: netProfit
        };
    }, [students, financialMonth, expenses]);

    const honorCandidates = filterStudentsByMonth(students || [], selectedMonth).filter(s => {
        const matchesGrade = gradeFilter === 'All' ? true : s.grade === gradeFilter;
        const matchesGroup = groupFilter === 'All' ? true : s.group === groupFilter;
        return matchesGrade && matchesGroup;
    });

    // Compute full sorted list based on current filters/month (without slicing)
    const fullTopStudents = [...honorCandidates].map(s => {
        const allScores = [...(s.quizzes || []), ...(s.exams || [])].filter(x => x.date && x.date.startsWith(selectedMonth));
        if (allScores.length === 0) return { ...s, avg: 0 };
        const total = allScores.reduce((acc, curr) => acc + (parseFloat(curr.score) / parseFloat(curr.total)) * 100, 0);
        return { ...s, avg: total / allScores.length };
    }).sort((a,b) => b.avg - a.avg);

    const defaultTop = fullTopStudents.length > 0 ? fullTopStudents.slice(0,3) : stats.topStudents;
    const displayTop = showAllHonor ? fullTopStudents : defaultTop;

    return (
        <div className="space-y-6">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <StatCard title="إجمالي الطلاب" value={stats.total} icon={Users} color="bg-blue-500" onClick={() => setView('students')} />
                <StatCard title="حضور اليوم" value={stats.presentToday} icon={CheckCircle} color="bg-emerald-500" onClick={() => setView('report')} />
                <StatCard title="غير مسددين" value={stats.unpaid} icon={AlertCircle} color="bg-rose-500" onClick={() => setView('payments')} />
                <StatCard title="صافي الربح الشهري" value={`${stats.netProfit} ج.م`} icon={DollarSign} color="bg-indigo-500" onClick={() => setView('payments')} />
            </div>

            <div className="grid md:grid-cols-1 gap-4 sm:gap-6">
                {/* Financial Dashboard — Enhanced Professional Layout */}
                <div className="bg-gradient-to-br from-indigo-50 via-white to-purple-50 dark:from-slate-900 dark:via-slate-800 dark:to-slate-900 p-6 sm:p-8 rounded-3xl shadow-lg dark:shadow-2xl border border-indigo-200 dark:border-slate-700/60 transition-all hover:shadow-xl dark:hover:shadow-2xl">
                    {/* Header Section */}
                    <div className="flex items-start justify-between mb-8">
                        <div className="flex items-center gap-4">
                            <div className="p-3.5 bg-gradient-to-br from-indigo-100 to-purple-100 dark:from-indigo-900/50 dark:to-purple-900/50 rounded-2xl shadow-sm">
                                <DollarSign className="text-indigo-600 dark:text-indigo-300" size={28} />
                            </div>
                            <div>
                                <h3 className="text-2xl font-bold text-gray-900 dark:text-white">لوحة التحكم المالي</h3>
                                <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">إدارة شاملة للإيرادات والمصروفات — {new Date(financialMonth + '-01').toLocaleDateString('ar-EG', { month: 'long', year: 'numeric' })}</p>
                            </div>
                        </div>
                        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3 w-full sm:w-auto sm:gap-4">
                            <input 
                                type="month" 
                                value={financialMonth} 
                                onChange={e => setFinancialMonth(e.target.value)} 
                                className="p-2.5 px-3 bg-white dark:bg-slate-800 border-2 border-indigo-200 dark:border-indigo-700/50 rounded-xl outline-none text-sm cursor-pointer hover:border-indigo-400 dark:hover:border-indigo-600 focus:border-indigo-500 dark:focus:border-indigo-500 transition-colors shadow-sm"
                            />
                            <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 bg-indigo-100 dark:bg-indigo-900/30 rounded-full">
                                <div className="w-2 h-2 bg-emerald-500 rounded-full animate-pulse"></div>
                                <span className="text-xs font-semibold text-indigo-700 dark:text-indigo-300">محدّث الآن</span>
                            </div>
                        </div>
                    </div>

                    {/* Top Summary Cards - Enhanced */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-8">
                        {/* Revenue Card */}
                        <div className="group p-6 rounded-2xl bg-gradient-to-br from-emerald-50 to-green-50 dark:from-emerald-900/20 dark:to-green-900/20 border-2 border-emerald-200 dark:border-emerald-700/50 hover:border-emerald-400 dark:hover:border-emerald-600 hover:shadow-xl dark:hover:shadow-xl dark:hover:shadow-emerald-900/30 transition-all duration-300 cursor-pointer">
                            <div className="flex items-start justify-between mb-3">
                                <div className="p-3 rounded-xl bg-emerald-100 dark:bg-emerald-900/40 group-hover:scale-110 transition-transform">
                                    <TrendingUp className="text-emerald-600 dark:text-emerald-300" size={24} />
                                </div>
                                <span className="text-xs font-bold px-2.5 py-1 bg-emerald-100 dark:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300 rounded-lg">↑ صاعد</span>
                            </div>
                            <div className="text-xs text-gray-600 dark:text-gray-400 font-medium mb-1">إجمالي الدخل</div>
                            <div className="text-3xl font-extrabold text-emerald-700 dark:text-emerald-200 mb-2">{financialStats.revenue}</div>
                            <div className="text-xs text-gray-600 dark:text-gray-400">جنيه مصري</div>
                        </div>

                        {/* Expenses Card */}
                        <div className="group p-6 rounded-2xl bg-gradient-to-br from-rose-50 to-red-50 dark:from-rose-900/20 dark:to-red-900/20 border-2 border-rose-200 dark:border-rose-700/50 hover:border-rose-400 dark:hover:border-rose-600 hover:shadow-xl dark:hover:shadow-xl dark:hover:shadow-rose-900/30 transition-all duration-300 cursor-pointer">
                            <div className="flex items-start justify-between mb-3">
                                <div className="p-3 rounded-xl bg-rose-100 dark:bg-rose-900/40 group-hover:scale-110 transition-transform">
                                    <TrendingDown className="text-rose-600 dark:text-rose-300" size={24} />
                                </div>
                                <span className="text-xs font-bold px-2.5 py-1 bg-rose-100 dark:bg-rose-900/50 text-rose-700 dark:text-rose-300 rounded-lg">↓ نازل</span>
                            </div>
                            <div className="text-xs text-gray-600 dark:text-gray-400 font-medium mb-1">إجمالي المصروفات</div>
                            <div className="text-3xl font-extrabold text-rose-700 dark:text-rose-200 mb-2">{financialStats.expenses}</div>
                            <div className="text-xs text-gray-600 dark:text-gray-400">جنيه مصري</div>
                        </div>

                        {/* Net Profit Card */}
                        <div className={`group p-6 rounded-2xl border-2 transition-all duration-300 cursor-pointer hover:shadow-xl dark:hover:shadow-xl ${
                            financialStats.netProfit >= 0 
                                ? 'bg-gradient-to-br from-blue-50 to-indigo-50 dark:from-blue-900/20 dark:to-indigo-900/20 border-blue-200 dark:border-blue-700/50 hover:border-blue-400 dark:hover:border-blue-600 dark:hover:shadow-blue-900/30'
                                : 'bg-gradient-to-br from-amber-50 to-orange-50 dark:from-amber-900/20 dark:to-orange-900/20 border-amber-200 dark:border-amber-700/50 hover:border-amber-400 dark:hover:border-amber-600 dark:hover:shadow-amber-900/30'
                        }`}>
                            <div className="flex items-start justify-between mb-3">
                                <div className={`p-3 rounded-xl group-hover:scale-110 transition-transform ${
                                    financialStats.netProfit >= 0
                                        ? 'bg-indigo-100 dark:bg-indigo-900/40'
                                        : 'bg-amber-100 dark:bg-amber-900/40'
                                }`}>
                                    <PieChart className={financialStats.netProfit >= 0 ? 'text-indigo-600 dark:text-indigo-300' : 'text-amber-600 dark:text-amber-300'} size={24} />
                                </div>
                                <span className={`text-xs font-bold px-2.5 py-1 rounded-lg ${
                                    financialStats.netProfit >= 0
                                        ? 'bg-indigo-100 dark:bg-indigo-900/50 text-indigo-700 dark:text-indigo-300'
                                        : 'bg-amber-100 dark:bg-amber-900/50 text-amber-700 dark:text-amber-300'
                                }`}>{financialStats.netProfit >= 0 ? '↗ موجب' : '↙ سالب'}</span>
                            </div>
                            <div className="text-xs text-gray-600 dark:text-gray-400 font-medium mb-1">صافي الرصيد</div>
                            <div className={`text-3xl font-extrabold mb-2 ${financialStats.netProfit >= 0 ? 'text-indigo-700 dark:text-indigo-200' : 'text-amber-700 dark:text-amber-200'}`}>{financialStats.netProfit}</div>
                            <div className="text-xs text-gray-600 dark:text-gray-400">بعد المصروفات</div>
                        </div>
                    </div>

                    {/* Performance Analysis */}
                    <div className="p-6 rounded-2xl bg-white/60 dark:bg-slate-800/40 border border-gray-200 dark:border-slate-700/50 backdrop-blur-sm">
                        <div className="flex items-center gap-3 mb-6">
                            <div className="p-2 bg-indigo-100 dark:bg-indigo-900/30 rounded-lg">
                                <PieChart className="text-indigo-600 dark:text-indigo-300" size={20} />
                            </div>
                            <div>
                                <h4 className="font-bold text-gray-900 dark:text-white">تحليل الأداء المالي</h4>
                                <p className="text-xs text-gray-600 dark:text-gray-400">مقارنة الإيرادات والمصروفات والرصيد</p>
                            </div>
                        </div>

                        <div className="space-y-5">
                            {/* Revenue Progress */}
                            <div>
                                <div className="flex justify-between items-center mb-2">
                                    <span className="text-sm font-semibold text-gray-700 dark:text-gray-300">الإيرادات</span>
                                    <span className="text-sm font-bold text-emerald-600 dark:text-emerald-300">{financialStats.revenue} ج.م</span>
                                </div>
                                <div className="w-full h-5 bg-gray-200 dark:bg-slate-700/50 rounded-full overflow-hidden shadow-inner">
                                    <div className="h-full bg-gradient-to-r from-emerald-400 to-emerald-600 dark:from-emerald-500 dark:to-emerald-400 transition-all duration-500 rounded-full w-full shadow-lg shadow-emerald-400/30"></div>
                                </div>
                            </div>

                            {/* Expenses Progress */}
                            <div>
                                <div className="flex justify-between items-center mb-2">
                                    <span className="text-sm font-semibold text-gray-700 dark:text-gray-300">المصروفات</span>
                                    <span className="text-sm font-bold text-rose-600 dark:text-rose-300">{financialStats.expenses} ج.م</span>
                                </div>
                                <div className="w-full h-5 bg-gray-200 dark:bg-slate-700/50 rounded-full overflow-hidden shadow-inner">
                                    <div className="h-full bg-gradient-to-r from-rose-400 to-rose-600 dark:from-rose-500 dark:to-rose-400 transition-all duration-500 rounded-full shadow-lg shadow-rose-400/30" style={{ width: `${Math.min((financialStats.expenses / (financialStats.revenue || 1)) * 100, 100)}%` }}></div>
                                </div>
                            </div>

                            {/* Net Profit Progress */}
                            <div>
                                <div className="flex justify-between items-center mb-2">
                                    <span className="text-sm font-semibold text-gray-700 dark:text-gray-300">صافي الربح</span>
                                    <span className={`text-sm font-bold ${financialStats.netProfit >= 0 ? 'text-indigo-600 dark:text-indigo-300' : 'text-amber-600 dark:text-amber-300'}`}>{financialStats.netProfit} ج.م</span>
                                </div>
                                <div className="w-full h-5 bg-gray-200 dark:bg-slate-700/50 rounded-full overflow-hidden shadow-inner">
                                    <div className={`h-full transition-all duration-500 rounded-full shadow-lg ${
                                        financialStats.netProfit >= 0
                                            ? 'bg-gradient-to-r from-indigo-400 to-indigo-600 dark:from-indigo-500 dark:to-indigo-400 shadow-indigo-400/30'
                                            : 'bg-gradient-to-r from-amber-400 to-amber-600 dark:from-amber-500 dark:to-amber-400 shadow-amber-400/30'
                                    }`} style={{ width: `${Math.min((Math.abs(financialStats.netProfit) / (financialStats.revenue || 1)) * 100, 100)}%` }}></div>
                                </div>
                            </div>
                        </div>

                        {/* Financial Insights */}
                        <div className="mt-6 pt-6 border-t border-gray-200 dark:border-slate-700/50">
                            <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                                <div className="text-center p-3 rounded-xl bg-emerald-50 dark:bg-emerald-900/20 border border-emerald-200 dark:border-emerald-700/50">
                                    <div className="text-xs text-gray-600 dark:text-gray-400 mb-1">نسبة المصروفات</div>
                                    <div className="text-xl font-bold text-emerald-700 dark:text-emerald-300">{financialStats.revenue > 0 ? Math.round((financialStats.expenses / financialStats.revenue) * 100) : 0}%</div>
                                </div>
                                <div className="text-center p-3 rounded-xl bg-indigo-50 dark:bg-indigo-900/20 border border-indigo-200 dark:border-indigo-700/50">
                                    <div className="text-xs text-gray-600 dark:text-gray-400 mb-1">هامش الربح</div>
                                    <div className="text-xl font-bold text-indigo-700 dark:text-indigo-300">{financialStats.revenue > 0 ? Math.round(((financialStats.revenue - financialStats.expenses) / financialStats.revenue) * 100) : 0}%</div>
                                </div>
                                <div className="text-center p-3 rounded-xl bg-purple-50 dark:bg-purple-900/20 border border-purple-200 dark:border-purple-700/50">
                                    <div className="text-xs text-gray-600 dark:text-gray-400 mb-1">غير مسددين</div>
                                    <div className="text-xl font-bold text-purple-700 dark:text-purple-300">{stats.unpaid}</div>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>

                <div className="bg-white dark:bg-slate-900 p-4 sm:p-6 rounded-3xl shadow-md dark:shadow-2xl dark:shadow-black/30 border border-gray-200 dark:border-slate-700/50 hover:shadow-xl dark:hover:shadow-3xl dark:hover:shadow-amber-900/30 transition-all duration-300 ease-out">
                    <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-6 gap-3 sm:gap-4">
                        <div className="flex items-center gap-3">
                            <div className="p-2.5 bg-amber-100 dark:bg-amber-900/30 rounded-xl">
                                <Award className="text-amber-600 dark:text-amber-400" size={22} />
                            </div>
                            <h3 className="font-bold text-lg text-gray-900 dark:text-white">لوحة الشرف</h3>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                            <input type="month" value={selectedMonth} onChange={e => setSelectedMonth(e.target.value)} className="p-2 bg-white dark:bg-slate-800 border border-gray-300 dark:border-slate-700 rounded-xl outline-none text-sm cursor-pointer hover:border-amber-400 dark:hover:border-amber-600 focus:border-amber-500 dark:focus:border-amber-500 transition-colors" />
                            <select value={gradeFilter} onChange={e => setGradeFilter(e.target.value)} className="p-2 bg-white dark:bg-slate-800 border border-gray-300 dark:border-slate-700 rounded-xl outline-none text-sm hover:border-amber-400 dark:hover:border-amber-600 focus:border-amber-500 dark:focus:border-amber-500 transition-colors cursor-pointer">
                                <option value="All">كل الصفوف</option>
                                {settings.grades?.map(g => <option key={g.id} value={g.id}>{g.name}</option>)}
                            </select>
                            <select value={groupFilter} onChange={e => setGroupFilter(e.target.value)} className="p-2 bg-white dark:bg-slate-800 border border-gray-300 dark:border-slate-700 rounded-xl outline-none text-sm hover:border-amber-400 dark:hover:border-amber-600 focus:border-amber-500 dark:focus:border-amber-500 transition-colors cursor-pointer">
                                <option value="All">كل المجموعات</option>
                                {settings.groups?.map(g => <option key={g} value={g}>{g}</option>)}
                            </select>
                            <button onClick={() => setView('students')} className="text-xs sm:text-sm text-amber-700 dark:text-amber-400 font-bold px-3 sm:px-4 py-2 hover:bg-amber-100 dark:hover:bg-amber-900/30 rounded-lg transition-colors min-h-[44px] min-w-[60px] flex items-center justify-center no-tap-highlight active-scale">عرض الكل</button>
                        </div>
                    </div>
                    
                    {displayTop.length > 0 ? (
                        <div className="space-y-3 sm:space-y-4">
                            {displayTop.map((student, index) => {
                                const isTopThree = index < 3;
                                const medalEmoji = index === 0 ? '🥇' : index === 1 ? '🥈' : '🥉';
                                const bgGradient = index === 0 
                                    ? 'bg-amber-50 dark:bg-amber-900/40 border-l-4 border-l-amber-400' 
                                    : index === 1 
                                    ? 'bg-slate-100 dark:bg-slate-800/40 border-l-4 border-l-slate-400'
                                    : 'bg-orange-50 dark:bg-orange-900/40 border-l-4 border-l-orange-400';

                                return (
                                    <div 
                                        key={student.id} 
                                        className={`group ${bgGradient} p-3 sm:p-4 rounded-2xl border border-gray-300 dark:border-slate-700/50 cursor-pointer transition-all duration-300 ease-out hover:shadow-xl dark:hover:shadow-2xl dark:hover:shadow-black/40 hover:-translate-y-1 hover:scale-[1.02] hover:border-amber-400 dark:hover:border-amber-600/50`}
                                        onClick={() => setView('students')}
                                    >
                                        <div className="flex items-center justify-between gap-3 sm:gap-4">
                                            <div className="flex items-center gap-3 sm:gap-4 min-w-0 flex-1">
                                                {/* Medal Badge */}
                                                {isTopThree && (
                                                    <div className="relative flex-shrink-0">
                                                        <div className={`w-12 h-12 sm:w-14 sm:h-14 rounded-full flex items-center justify-center font-bold text-xl sm:text-2xl shadow-lg group-hover:scale-110 transition-transform duration-300 ${
                                                            index === 0 
                                                            ? 'bg-amber-500 shadow-amber-400/50'
                                                            : index === 1
                                                            ? 'bg-gray-500 shadow-gray-400/50'
                                                            : 'bg-orange-500 shadow-orange-400/50'
                                                        }`}>
                                                            {medalEmoji}
                                                        </div>
                                                        {isTopThree && <div className="absolute -top-1 -right-1 w-5 h-5 bg-blue-600 dark:bg-blue-500 text-white text-xs flex items-center justify-center rounded-full font-bold">
                                                            {index + 1}
                                                        </div>}
                                                    </div>
                                                )}

                                                {/* Student Info */}
                                                <div className="min-w-0 flex-1">
                                                    <p className="font-bold text-gray-900 dark:text-white text-sm sm:text-base truncate group-hover:text-amber-800 dark:group-hover:text-amber-300 transition-colors">{student.name}</p>
                                                    <p className="text-xs sm:text-sm text-gray-700 dark:text-gray-300 mt-1">الصف {student.grade} • مجـ {student.group}</p>
                                                </div>
                                            </div>

                                            {/* Score Badge */}
                                            <div className="flex flex-col items-end gap-1 flex-shrink-0">
                                                <div className="flex items-center gap-2">
                                                    <div className={`px-3 py-1.5 sm:px-4 sm:py-2 rounded-xl font-bold text-sm sm:text-base shadow-sm ${
                                                        student.avg >= 90 ? 'bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300'
                                                        : student.avg >= 80 ? 'bg-blue-100 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300'
                                                        : 'bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300'
                                                    }`}>
                                                        {(student.avg || 0).toFixed(1)}%
                                                    </div>
                                                </div>
                                                <span className="text-[10px] sm:text-xs text-gray-500 dark:text-gray-400">متوسط</span>
                                            </div>
                                        </div>
                                    </div>
                                );
                            })}

                            {/* Show more / show less button */}
                            {fullTopStudents.length > 3 && (
                                <div className="flex justify-center mt-6 sm:mt-8 pt-4 sm:pt-6 border-t border-gray-200 dark:border-slate-700">
                                    <button 
                                        onClick={() => setShowAllHonor(s => !s)} 
                                        className="px-6 sm:px-8 py-2.5 sm:py-3 rounded-xl font-bold text-sm sm:text-base transition-all duration-300 border-2 border-amber-400 dark:border-amber-600 bg-amber-100 dark:bg-amber-900/20 text-amber-700 dark:text-amber-400 hover:bg-amber-200 dark:hover:bg-amber-900/40 hover:shadow-lg hover:shadow-amber-200 dark:hover:shadow-amber-900/40 hover:scale-105 active:scale-95 min-h-[44px] flex items-center justify-center no-tap-highlight"
                                    >
                                        {showAllHonor ? '← عرض أقل' : 'عرض المزيد →'}
                                    </button>
                                </div>
                            )}
                        </div>
                    ) : (
                        <div className="text-center py-12 text-gray-400 dark:text-gray-500 text-sm flex flex-col items-center gap-2">
                            <Award size={32} className="opacity-30" />
                            <p>لا توجد درجات مسجلة لهذا الشهر</p>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
};

const StatCard = ({ title, value, icon: Icon, color, onClick }) => (
  <div onClick={onClick} className="group bg-white dark:bg-slate-800 p-3 xs:p-4 sm:p-5 md:p-6 rounded-xl sm:rounded-2xl md:rounded-3xl border border-gray-100 dark:border-slate-700 cursor-pointer shadow-sm dark:shadow-lg dark:shadow-black/20 relative overflow-hidden hover:shadow-lg dark:hover:shadow-xl dark:hover:shadow-black/30 hover:-translate-y-1 transition-all duration-300 ease-out min-h-[120px] sm:min-h-[140px] flex flex-col justify-between active-scale no-tap-highlight">
    <div>
      <div className={`w-10 h-10 sm:w-12 sm:h-12 md:w-14 md:h-14 rounded-lg sm:rounded-xl md:rounded-2xl flex items-center justify-center text-white mb-3 sm:mb-4 md:mb-5 ${color} shadow-md group-hover:shadow-lg group-hover:scale-110 transition-all duration-300 relative z-10 min-h-[40px] min-w-[40px]`}>
        <Icon size={20} className="sm:w-6 sm:h-6 md:w-7 md:h-7" />
      </div>
      <p className="text-gray-600 dark:text-gray-400 text-[10px] xs:text-xs sm:text-sm font-semibold mb-1.5 sm:mb-2 md:mb-3 truncate group-hover:text-gray-700 dark:group-hover:text-gray-300 transition-colors">{title}</p>
    </div>
    <p className="text-lg xs:text-xl sm:text-2xl md:text-3xl font-bold text-gray-800 dark:text-gray-100 break-words group-hover:text-gray-900 dark:group-hover:text-gray-50 transition-colors">{value}</p>
    <Icon className={`absolute -bottom-3 -left-3 text-gray-100 dark:text-slate-700 opacity-5 group-hover:opacity-10 transition-opacity rotate-12`} size={70} />
  </div>
);

// --- إدارة المصروفات (جديد) ---
const ExpensesManager = ({ db, appId, expenses, showNotification }) => {
    const currentMonth = new Date().toISOString().slice(0,7);
    const [selectedMonth, setSelectedMonth] = useState(currentMonth);
    const [form, setForm] = useState({ title: '', amount: '', category: 'عام' });
    const [loading, setLoading] = useState(false);
    const [confirmDelete, setConfirmDelete] = useState(null);

    const handleAddExpense = async (e) => {
        e.preventDefault();
        if (selectedMonth !== currentMonth) { showNotification('التعديل غير متاح للأشهر السابقة', 'warning'); return; }
        if (!form.title || !form.amount) return;
        setLoading(true);
        try {
            await addDoc(collection(db, 'artifacts', appId, 'public', 'data', 'expenses'), {
                ...form,
                amount: Number(form.amount),
                date: new Date().toISOString(),
                createdAt: serverTimestamp(),
                centerId: appId
            });
            showNotification('تم تسجيل المصروف بنجاح');
            setForm({ title: '', amount: '', category: 'عام' });
        } catch(e) {
            showNotification('حدث خطأ', 'error');
        } finally {
            setLoading(false);
        }
    };

    const confirmDeleteExpense = (id) => {
        setConfirmDelete({
            message: "هل أنت متأكد من حذف هذا المصروف؟ سيؤثر هذا على حساب الأرباح.",
            action: async () => {
                await deleteDoc(doc(db, 'artifacts', appId, 'public', 'data', 'expenses', id));
                showNotification("تم حذف المصروف");
                setConfirmDelete(null);
            }
        });
    };

    const filteredExpenses = (expenses || []).filter(exp => exp.date && exp.date.startsWith(selectedMonth)).sort((a,b) => new Date(b.date) - new Date(a.date));
    const totalExpenses = filteredExpenses.reduce((sum, exp) => sum + (exp.amount || 0), 0);

    return (
        <div className="space-y-6">
             <div className="bg-rose-50 dark:bg-rose-900/30 p-6 rounded-3xl border border-rose-200 dark:border-rose-900/50 shadow-sm dark:shadow-lg dark:shadow-rose-900/20">
                <h2 className="text-xl font-bold text-gray-900 dark:text-white mb-4 flex items-center gap-2">
                    <TrendingDown className="text-rose-600 dark:text-rose-400" /> تسجيل مصروف جديد
                </h2>
                <form onSubmit={handleAddExpense} className="flex flex-col md:flex-row gap-4">
                    <input 
                        placeholder="البند (مثال: إيجار القاعة)" 
                        value={form.title} 
                        onChange={e => setForm({...form, title: e.target.value})}
                        className="flex-[2] p-3 bg-white dark:bg-slate-800 border border-rose-300 dark:border-rose-800/50 rounded-xl outline-none focus:border-rose-500 dark:focus:border-rose-400 focus:ring-2 focus:ring-rose-100 dark:focus:ring-rose-900/30 transition-all text-gray-900 dark:text-white dark:placeholder-gray-500"
                        required
                    />
                    <select 
                        value={form.category} 
                        onChange={e => setForm({...form, category: e.target.value})}
                        className="flex-1 p-3 bg-white dark:bg-slate-800 border border-rose-300 dark:border-rose-800/50 rounded-xl outline-none focus:border-rose-500 dark:focus:border-rose-400 focus:ring-2 focus:ring-rose-100 dark:focus:ring-rose-900/30 transition-all cursor-pointer text-gray-900 dark:text-white"
                    >
                        <option>عام</option>
                        <option>إيجار</option>
                        <option>مطبوعات</option>
                        <option>رواتب</option>
                        <option>ضيافة</option>
                    </select>
                    <div className="relative flex-1">
                        <input 
                            type="number" 
                            placeholder="المبلغ" 
                            value={form.amount} 
                            onChange={e => setForm({...form, amount: toEnglishDigits(e.target.value)})}
                            className="w-full p-3 bg-white dark:bg-slate-800 border border-rose-300 dark:border-rose-800/50 rounded-xl outline-none focus:border-rose-500 dark:focus:border-rose-400 focus:ring-2 focus:ring-rose-100 dark:focus:ring-rose-900/30 transition-all font-bold text-gray-900 dark:text-white dark:placeholder-gray-500"
                            dir="ltr"
                            required
                        />
                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500 dark:text-gray-400 text-xs">ج.م</span>
                    </div>
                    <button disabled={loading || selectedMonth !== currentMonth} className={`bg-rose-600 dark:bg-rose-700 text-white px-6 py-3 rounded-xl font-bold shadow-lg hover:bg-rose-700 dark:hover:bg-rose-800 transition-all flex items-center justify-center gap-2 ${selectedMonth !== currentMonth ? 'opacity-50 cursor-not-allowed' : 'active:scale-95'}`}>
                        <Plus size={18} />
                        {loading ? 'جاري...' : 'تسجيل'}
                    </button>
                </form>
             </div>

             <div className="bg-white dark:bg-slate-900 rounded-3xl border border-gray-200 dark:border-slate-700/50 shadow-md dark:shadow-2xl dark:shadow-black/30 overflow-hidden">
                <div className="p-4 sm:p-6 border-b bg-gray-50 dark:bg-slate-800 border-gray-200 dark:border-slate-700/50">
                    <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
                        <div>
                            <h3 className="font-bold text-gray-900 dark:text-white text-lg flex items-center gap-2 mb-1">
                                <Calendar size={20} className="text-rose-600 dark:text-rose-400" />
                                سجل المصروفات
                            </h3>
                            <p className="text-xs text-gray-700 dark:text-gray-300">إجمالي المصروفات: <span className="font-bold text-rose-700 dark:text-rose-300">{totalExpenses} ج.م</span></p>
                        </div>
                        <div className="flex items-center gap-3">
                            {selectedMonth !== currentMonth && (
                                <span className="text-[10px] bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-300 px-3 py-1.5 rounded-full font-bold border border-amber-200 dark:border-amber-800/50">شهر سابق</span>
                            )}
                            <label className="text-xs text-gray-700 dark:text-gray-300 font-bold">شهر</label>
                            <input type="month" value={selectedMonth} onChange={e => setSelectedMonth(e.target.value)} className="p-2 bg-white dark:bg-slate-800 border border-gray-300 dark:border-slate-700 rounded-xl outline-none focus:border-rose-500 dark:focus:border-rose-400 cursor-pointer text-gray-900 dark:text-white transition-colors" />
                        </div>
                    </div>
                </div>
                <div className="max-h-[50vh] sm:max-h-[500px] overflow-y-auto">
                    {filteredExpenses.length === 0 ? (
                        <div className="p-8 text-center text-gray-500 dark:text-gray-400 flex flex-col items-center gap-2">
                            <AlertCircle size={32} className="opacity-50" />
                            <p>لا توجد مصروفات مسجلة لهذا الشهر</p>
                        </div>
                    ) : (
                        filteredExpenses.map(exp => (
                            <div key={exp.id} className="flex flex-wrap justify-between items-center gap-2 p-4 sm:p-5 border-b last:border-0 hover:bg-rose-50 dark:hover:bg-slate-800/50 transition-all duration-200 group border-gray-200 dark:border-slate-700/50">
                                <div className="min-w-0 flex-1">
                                    <p className="font-bold text-gray-900 dark:text-white text-sm sm:text-base truncate group-hover:text-rose-700 dark:group-hover:text-rose-400 transition-colors">{exp.title}</p>
                                    <p className="text-xs text-gray-600 dark:text-gray-400 mt-1.5 flex items-center gap-2">
                                        <Clock size={12} />
                                        {new Date(exp.date).toLocaleDateString('ar-EG')} - 
                                        <span className="bg-gray-200 dark:bg-slate-700 px-2.5 py-1 rounded-lg text-[10px] font-semibold text-gray-700 dark:text-gray-300">{exp.category}</span>
                                    </p>
                                </div>
                                <div className="flex items-center gap-4">
                                    <span className="font-bold text-rose-700 dark:text-rose-400 whitespace-nowrap text-sm sm:text-base">-{exp.amount} ج.م</span>
                                    <button onClick={() => confirmDeleteExpense(exp.id)} className={`text-gray-400 dark:text-gray-500 hover:text-red-600 dark:hover:text-red-400 opacity-0 group-hover:opacity-100 transition-all duration-150 ${selectedMonth !== currentMonth ? 'opacity-30 pointer-events-none' : ''}`} title={selectedMonth !== currentMonth ? 'غير قابل للحذف لشهر سابق' : 'حذف'}>
                                        <Trash2 size={16}/>
                                    </button>
                                </div>
                            </div>
                        ))
                    )}
                </div>
             </div>
             
             <ConfirmDialog 
                isOpen={!!confirmDelete} 
                message={confirmDelete?.message} 
                onConfirm={confirmDelete?.action} 
                onCancel={() => setConfirmDelete(null)} 
            />
        </div>
    );
};

// --- إدارة الطلاب ---
const StudentsManager = ({ db, appId, showNotification, students, role, settings }) => {
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingStudent, setEditingStudent] = useState(null);
  const [viewProfileStudent, setViewProfileStudent] = useState(null);
    const [searchTerm, setSearchTerm] = useState('');
  const currentMonth = new Date().toISOString().slice(0, 7);

  const filtered = students.filter(s => s.name.includes(searchTerm) || s.qrCode.includes(searchTerm));

  const isPaidStudent = (student) => {
    return (student.paymentHistory && student.paymentHistory.some(p => p.month === currentMonth)) || student.lastPaymentMonth === currentMonth;
  };

  const getLastPaymentForMonth = (student) => {
    return student.paymentHistory?.find(p => p.month === currentMonth);
  };

  return (
    <div className="space-y-6">
    <div className="flex flex-col sm:flex-row justify-between items-stretch sm:items-center bg-white dark:bg-slate-900 p-3 sm:p-4 rounded-2xl border border-gray-200 dark:border-slate-700 shadow-sm flex-wrap gap-3">
        <div>
            <h2 className="text-lg sm:text-xl font-bold text-gray-800">قائمة الطلاب</h2>
            <p className="text-xs text-gray-400 mt-1">إجمالي: {students.length} طالب</p>
        </div>
        <div className="flex flex-wrap gap-2">
            <button onClick={() => exportStudentBasicData(students, settings)} className="bg-emerald-50 text-emerald-600 px-4 py-2.5 sm:py-3 rounded-xl font-bold text-xs sm:text-sm hover:bg-emerald-100 transition-colors flex items-center gap-2 border border-emerald-100 min-h-[44px] no-tap-highlight active-scale">
                <Download size={18} /> Excel تصدير
            </button>
            <button onClick={() => {setEditingStudent(null); setIsFormOpen(true);}} className="bg-blue-600 text-white px-4 py-2.5 sm:py-3 rounded-xl shadow-md hover:bg-blue-700 flex items-center gap-2 font-bold text-xs sm:text-sm transition-transform min-h-[44px] no-tap-highlight active-scale">
                <Plus size={20} /> إضافة طالب
            </button>
        </div>
      </div>

      <div className="relative group">
        <Search size={20} className="absolute top-1/2 right-4 transform -translate-y-1/2 text-gray-400 dark:text-gray-500 group-focus-within:text-blue-500 dark:group-focus-within:text-blue-400 transition-colors" />
        <input 
            type="text" 
            placeholder="ابحث بالاسم أو الكود..." 
            value={searchTerm} 
            onChange={(e) => setSearchTerm(e.target.value)} 
            className="w-full pr-12 p-3 xs:p-3.5 sm:p-4 md:p-4.5 bg-white dark:bg-slate-800 rounded-2xl border-2 border-gray-200 dark:border-slate-700 outline-none shadow-sm focus:border-blue-400 dark:focus:border-blue-500 focus:ring-4 focus:ring-blue-50 dark:focus:ring-blue-900/20 transition-all text-sm sm:text-base font-medium min-h-[44px]" 
        />
      </div>

      <div className="grid gap-3">
        {filtered.map(student => (
          <div key={student.id} onClick={() => setViewProfileStudent(student)} className="bg-white p-4 rounded-2xl border border-gray-100 flex justify-between items-center cursor-pointer hover:border-blue-400 hover:shadow-md transition-all group">
            <div className="flex items-center gap-4">
                <div className="w-12 h-12 bg-gray-100 rounded-full flex items-center justify-center font-bold text-gray-500 group-hover:bg-blue-50 group-hover:text-blue-600 transition-colors">
                    {student.name.charAt(0)}
                </div>
                <div>
                    <h3 className="font-bold text-gray-800 group-hover:text-blue-700 transition-colors">{student.name}</h3>
                    <div className="flex gap-2 mt-1">
                        <span className="text-[10px] bg-gray-50 px-2 py-0.5 rounded text-gray-500 border">
                            {settings.grades?.find(g => g.id === student.grade)?.name || student.grade}
                        </span>
                        <span className="text-[10px] bg-gray-50 px-2 py-0.5 rounded text-gray-500 border">مجـ {student.group}</span>
                        {isPaidStudent(student) && (
                            <span className="text-[10px] bg-emerald-50 px-2 py-0.5 rounded text-emerald-600 border border-emerald-100 font-bold">✓ تم السداد</span>
                        )}
                    </div>
                </div>
            </div>
            <div className="flex gap-2">
                 <button onClick={(e) => {e.stopPropagation(); openWhatsApp(student.parentPhone, `أهلاً بحضرتك ولي أمر الطالب ${student.name}، نود التواصل معكم بخصوص مستوى الطالب.`);}} className="p-2.5 sm:p-3 text-gray-400 hover:text-emerald-500 hover:bg-emerald-50 rounded-xl transition-all min-h-[44px] min-w-[44px] flex items-center justify-center no-tap-highlight active-scale">
                    <MessageCircle size={20}/>
                </button>
                {/* Print button removed from Students list — receipts available in المدفوعين (الاشتراكات) */}
                <button onClick={(e) => {e.stopPropagation(); setEditingStudent(student); setIsFormOpen(true);}} className="p-2.5 sm:p-3 text-gray-400 hover:text-blue-600 hover:bg-blue-50 rounded-xl transition-all min-h-[44px] min-w-[44px] flex items-center justify-center no-tap-highlight active-scale">
                    <Edit size={20}/>
                </button>
            </div>
          </div>
        ))}
      </div>

      {/* Removed print receipt UI from Students list — printing belongs to PaymentsManager */}

      {isFormOpen && <StudentForm db={db} appId={appId} onClose={() => setIsFormOpen(false)} showNotification={showNotification} editingStudent={editingStudent} settings={settings} isSubscriptionActive={isSubscriptionActive} />}
      {viewProfileStudent && <StudentProfileModal db={db} appId={appId} student={viewProfileStudent} onClose={() => setViewProfileStudent(null)} showNotification={showNotification} onEdit={() => { setEditingStudent(viewProfileStudent); setViewProfileStudent(null); setIsFormOpen(true); }} role={role} settings={settings} />}
    </div>
  );
};

// --- تسجيل الحضور ---
const AttendanceScanner = ({ db, appId, students, showNotification }) => {
  const [manualCode, setManualCode] = useState('');
  const [isScanning, setIsScanning] = useState(true);
  const [lastScanned, setLastScanned] = useState(null);
  
  const isMounted = useRef(true);
  const scannerRef = useRef(null);
  const lastProcessedCode = useRef(null);
  const lastProcessedTime = useRef(0);
  const startTimeoutRef = useRef(null);

  // عند الدخول: فتح الكاميرا
  useEffect(() => {
    isMounted.current = true;

    if (!isScanning) return;

    const startCamera = async () => {
      // Wait safe delay to prevent race conditions
      await new Promise(resolve => setTimeout(resolve, 100));
      
      if (!isMounted.current) return;

      // load the library if needed
      if (!window.Html5Qrcode) {
        const script = document.createElement('script');
        script.src = 'https://unpkg.com/html5-qrcode';
        script.async = true;
        script.onload = () => {
          if (isMounted.current) setupScanner();
        };
        document.body.appendChild(script);
      } else {
        setupScanner();
      }
    };

    const setupScanner = async () => {
      if (!isMounted.current) return;
      try {
        if (!document.getElementById('reader')) return;
        
                scannerRef.current = new window.Html5Qrcode('reader');

                const config = { fps: 10, qrbox: { width: 250, height: 250 } };
                let started = false;

                // First, try to pick a non-wide back camera deviceId
                const preferredId = await pickPreferredDeviceId(isMounted, false);
                if (!isMounted.current) return;

                if (preferredId) {
                    try {
                        await scannerRef.current.start(
                            { deviceId: { exact: preferredId } },
                            config,
                            (decodedText) => {
                                if (!isMounted.current) return;
                                const now = Date.now();
                                if (decodedText === lastProcessedCode.current && now - lastProcessedTime.current < 2500) return;
                                lastProcessedCode.current = decodedText;
                                lastProcessedTime.current = now;
                                handleScan(decodedText);
                            },
                            () => {}
                        );
                        started = true;
                    } catch (e) {
                        // failed to start with preferredId, will fallback
                    }
                }

                // Fallback: try front camera explicitly
                if (!started) {
                    const frontId = await pickPreferredDeviceId(isMounted, true);
                    if (!isMounted.current) return;
                    if (frontId) {
                        try {
                            await scannerRef.current.start(
                                { deviceId: { exact: frontId } },
                                config,
                                (decodedText) => {
                                    if (!isMounted.current) return;
                                    const now = Date.now();
                                    if (decodedText === lastProcessedCode.current && now - lastProcessedTime.current < 2500) return;
                                    lastProcessedCode.current = decodedText;
                                    lastProcessedTime.current = now;
                                    handleScan(decodedText);
                                },
                                () => {}
                            );
                            started = true;
                        } catch (e) {
                            // continue to final fallback
                        }
                    }
                }

                // Final fallback: try without deviceId (browser default)
                if (!started) {
                    try {
                        await scannerRef.current.start({}, config, (decodedText) => {
                            if (!isMounted.current) return;
                            const now = Date.now();
                            if (decodedText === lastProcessedCode.current && now - lastProcessedTime.current < 2500) return;
                            lastProcessedCode.current = decodedText;
                            lastProcessedTime.current = now;
                            handleScan(decodedText);
                        }, () => {});
                        started = true;
                    } catch (e) {
                        if (isMounted.current) console.error('Camera failed to start', e);
                    }
                }
      } catch (error) {
        if (isMounted.current) console.error('Camera setup error:', error);
      }
    };

    startCamera();
    
    // عند الخروج: إيقاف الكاميرا بأمان
    return () => {
      isMounted.current = false;
      if (startTimeoutRef.current) clearTimeout(startTimeoutRef.current);
      
      if (scannerRef.current) {
        try {
          scannerRef.current.stop().then(() => {
            scannerRef.current.clear();
            scannerRef.current = null;
          }).catch(() => {
            scannerRef.current = null;
          });
        } catch (e) {
          scannerRef.current = null;
        }
      }
    };
  }, [isScanning]);

  const handleScan = async (code) => {
    if(!code || !isMounted.current) return;
    const student = students.find(s => s.qrCode === code);
    
    if (student) {
      const today = new Date().toISOString().split('T')[0];
      if (student.attendanceLog?.includes(today)) {
        SoundSystem.playWarning();
        showNotification(`${student.name} حاضر بالفعل`, 'warning');
        if (isMounted.current) setManualCode('');
        return;
      }

      // التحقق من الجدول (نفس منطق أداة التشخيص)
      if (!student.grade || !student.group) {
        SoundSystem.playError();
        showNotification('❌ بيانات الطالب ناقصة (الصف أو المجموعة)', 'error');
        if (isMounted.current) setManualCode('');
        return;
      }

      const now = new Date();
      const dayOfWeek = now.getDay(); // 0=Sun, 1=Mon, ..., 6=Sat
      const hours = now.getHours();
      const minutes = now.getMinutes();
      const timeInMinutes = hours * 60 + minutes;

      // دالة مساعدة لتحويل الأوقات إلى صيغة 12 ساعة
      const formatTime12H = (h, m) => {
        const period = h >= 12 ? 'مساءً' : 'صباحاً';
        const h12 = h % 12 || 12;
        return `${String(h12).padStart(2, '0')}:${String(m).padStart(2, '0')} ${period}`;
      };

      const allSchedules = window._schedulesCache || [];
      
      // البحث عن جداول تطابق صف الطالب ومجموعته واليوم الحالي
      const matchingSchedules = allSchedules.filter(s => 
        String(s.grade) === String(student.grade) && 
        String(s.group) === String(student.group) &&
        Number(s.day) === Number(dayOfWeek)
      );

      console.log('🔍 معلومات التسجيل:', {
        studentName: student.name,
        studentGrade: student.grade,
        studentGroup: student.group,
        currentTime24H: `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`,
        currentTime12H: formatTime12H(hours, minutes),
        currentDay: dayOfWeek,
        matchingSchedules,
      });

      // إذا لم توجد جداول لهذا اليوم والصف والمجموعة
      if (matchingSchedules.length === 0) {
        SoundSystem.playError();
        showNotification('❌ لا توجد حصة مجدولة لك اليوم', 'error');
        if (isMounted.current) setManualCode('');
        return;
      }

      // البحث عن جدول حالي (الوقت الحالي ضمن فترة الحصة)
      let isWithinSchedule = false;
      let validSchedules = [];
      
      for (const schedule of matchingSchedules) {
        // تحويل آمن للأوقات
        const startStr = String(schedule.start || '00:00').trim();
        const endStr = String(schedule.end || '23:59').trim();
        
        const [startHour, startMin] = startStr.split(':').map(x => parseInt(x) || 0);
        const [endHour, endMin] = endStr.split(':').map(x => parseInt(x) || 0);
        
        const startTimeInMinutes = startHour * 60 + startMin;
        const endTimeInMinutes = endHour * 60 + endMin;

        validSchedules.push({
          start24: startStr,
          end24: endStr,
          start12: formatTime12H(startHour, startMin),
          end12: formatTime12H(endHour, endMin),
          startMinutes: startTimeInMinutes,
          endMinutes: endTimeInMinutes,
          currentMinutes: timeInMinutes,
          isValid: timeInMinutes >= startTimeInMinutes && timeInMinutes <= endTimeInMinutes
        });
        
        console.log(`📊 الجدول: ${formatTime12H(startHour, startMin)}-${formatTime12H(endHour, endMin)} (${startTimeInMinutes}-${endTimeInMinutes}) vs الآن: ${timeInMinutes}`);

        if (timeInMinutes >= startTimeInMinutes && timeInMinutes <= endTimeInMinutes) {
          isWithinSchedule = true;
          break;
        }
      }

      console.log('📋 تحليل الجداول:', validSchedules);

      if (!isWithinSchedule) {
        SoundSystem.playError();
        const nextSchedule = matchingSchedules[0];
        const [sh, sm] = String(nextSchedule.start || '00:00').split(':').map(x => parseInt(x) || 0);
        const scheduleTime12H = formatTime12H(sh, sm);
        showNotification(`❌ ليس الآن | الحصة من ${scheduleTime12H}`, 'error');
        if (isMounted.current) setManualCode('');
        return;
      }

      try {
        // Direct update
                await updateDoc(doc(db, 'artifacts', appId, 'public', 'data', 'students', student.id), {
                    attendanceLog: arrayUnion(today),
                    centerId: appId
                });
        if (!isMounted.current) return;
        SoundSystem.playSuccess();
        setLastScanned(student);
        showNotification(`✅ تم التسجيل: ${student.name}`);
        setManualCode('');
        setTimeout(() => { if (isMounted.current) setLastScanned(null); }, 5000);
      } catch (err) { 
        if (isMounted.current) {
          SoundSystem.playError();
          console.error('Error marking attendance:', err);
          const msg = err?.message || 'خطأ في السيرفر';
          showNotification(msg, 'error');
        }
      }
    } else { 
        SoundSystem.playError();
        showNotification('كود غير صحيح - طالب غير مسجل', 'error'); 
    }
  };

  return (
    <div className="max-w-2xl mx-auto px-2 sm:px-0 space-y-4 sm:space-y-6">
        {/* صندوق معلومات التشخيص */}
        <div className="bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 p-3 rounded-lg text-xs sm:text-sm">
          <div className="font-bold text-blue-700 dark:text-blue-300 mb-2">📋 معلومات الجداول:</div>
          <div className="text-blue-600 dark:text-blue-400 space-y-1">
            <div>عدد الجداول المحملة: {(window._schedulesCache || []).length}</div>
            <details className="cursor-pointer">
              <summary className="font-semibold hover:text-blue-700">عرض الجداول</summary>
              <div className="mt-2 text-[11px] bg-white dark:bg-slate-800 p-2 rounded max-h-40 overflow-y-auto">
                {(window._schedulesCache || []).length === 0 ? (
                  <div>لا توجد جداول</div>
                ) : (
                  (window._schedulesCache || []).map((s, i) => (
                                            <div key={i} className="mb-1 pb-1 border-b dark:border-slate-700">
                                              صف {s.grade} - مجـ {s.group} - يوم {['أحد', 'اثنين', 'ثلاثاء', 'أربعاء', 'خميس', 'جمعة', 'سبت'][s.day]} - {formatTime12HUtil(s.start)} ← {formatTime12HUtil(s.end)}
                                        </div>
                  ))
                )}
              </div>
            </details>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 p-4 sm:p-6 md:p-8 rounded-2xl sm:rounded-3xl border border-gray-200 dark:border-slate-700/50 text-center space-y-4 sm:space-y-6 shadow-md dark:shadow-2xl dark:shadow-black/30 relative overflow-hidden">
            <h2 className="text-xl sm:text-2xl font-bold text-gray-900 dark:text-white">تسجيل الحضور</h2>
            <p className="text-gray-600 dark:text-gray-400 text-sm -mt-2 sm:-mt-4">امسح كود QR الخاص بالطالب أو أدخله يدوياً</p>
            <div className="relative min-h-[200px] h-64 sm:h-72 md:h-80 bg-gray-200 dark:bg-slate-900 rounded-2xl sm:rounded-3xl flex flex-col items-center justify-center overflow-hidden border-4 sm:border-8 border-gray-300 dark:border-slate-700 shadow-inner group hover:border-gray-400 dark:hover:border-slate-600 transition-colors">
                {isScanning ? (
                    <div className="w-full h-full relative min-h-[200px]">
                        <div id="reader" className="w-full h-full min-h-[200px] bg-black"></div>
                        <button onClick={() => setIsScanning(false)} className="absolute top-2 right-2 sm:top-4 sm:right-4 p-2.5 sm:p-3 bg-black/60 hover:bg-black/80 rounded-full text-white transition-colors z-[100] min-h-[44px] min-w-[44px] flex items-center justify-center no-tap-highlight">
                            <X size={20} className="sm:w-6 sm:h-6"/>
                        </button>
                    </div>
                ) : (
                    <div className="text-gray-400 dark:text-gray-500 flex flex-col items-center gap-3 sm:gap-4 transition-transform duration-500 hover:scale-105 group">
                        <div className="w-16 h-16 sm:w-20 sm:h-20 bg-gray-300 dark:bg-slate-800 rounded-xl sm:rounded-2xl flex items-center justify-center mb-1 sm:mb-2 group-hover:bg-gray-400 dark:group-hover:bg-slate-700 transition-colors">
                            <Camera size={32} className="sm:w-10 sm:h-10 text-slate-600 dark:text-slate-700" />
                        </div>
                        <button 
                            onClick={() => setIsScanning(true)} 
                            className="bg-blue-600 dark:bg-blue-700 text-white px-6 sm:px-8 py-2.5 sm:py-3 rounded-xl font-bold text-xs sm:text-sm shadow-lg hover:bg-blue-700 dark:hover:bg-blue-800 transition-all min-h-[44px] no-tap-highlight active-scale"
                        >
                            تشغيل الكاميرا
                        </button>
                    </div>
                )}
            </div>

            <div className="flex flex-wrap gap-3 w-full max-w-md mx-auto">
                <input 
                    type="text" 
                    placeholder="أدخل الكود يدوياً" 
                    value={manualCode} 
                    onChange={e => setManualCode(toEnglishDigits(e.target.value))} 
                    onKeyDown={e => e.key === 'Enter' && handleScan(manualCode)} 
                    className="flex-1 min-w-0 p-3 sm:p-3.5 md:p-4 bg-gray-100 dark:bg-slate-800 border-2 border-gray-300 dark:border-slate-700 focus:border-blue-500 dark:focus:border-blue-500 focus:bg-white dark:focus:bg-slate-700 rounded-xl sm:rounded-2xl outline-none text-center font-bold tracking-widest text-base sm:text-lg md:text-xl transition-all dark:text-white dark:placeholder-gray-500 min-h-[44px]" 
                    dir="ltr"
                />
                <button onClick={() => handleScan(manualCode)} className="bg-blue-600 dark:bg-blue-700 text-white px-4 sm:px-6 py-3 rounded-xl sm:rounded-2xl font-bold shadow-lg hover:bg-blue-700 dark:hover:bg-blue-800 transition-all min-h-[44px] min-w-[44px] flex items-center justify-center no-tap-highlight active-scale shrink-0">
                    <Check size={24} className="sm:w-6 sm:h-6" />
                </button>
            </div>
        </div>
        
        {lastScanned && (
            <div className="bg-emerald-50 border border-emerald-100 p-4 rounded-2xl flex items-center gap-4 animate-in slide-in-from-bottom duration-500">
                <div className="w-12 h-12 bg-emerald-100 rounded-full flex items-center justify-center text-emerald-600">
                    <Check size={24} strokeWidth={3} />
                </div>
                <div>
                    <p className="text-emerald-800 font-bold text-lg">تم تسجيل الحضور!</p>
                    <p className="text-emerald-600 text-sm">الطالب: {lastScanned.name}</p>
                </div>
            </div>
        )}
    </div>
  );
};

// --- إدارة الاشتراكات ---
const PaymentsManager = ({ db, appId, students, showNotification, settings }) => {
  const currentMonth = new Date().toISOString().slice(0, 7);
    const [selectedMonth, setSelectedMonth] = useState(currentMonth);
  const [filter, setFilter] = useState('unpaid');
  const [gradeFilter, setGradeFilter] = useState('All'); 
  const [groupFilter, setGroupFilter] = useState('All'); 
  const [searchTerm, setSearchTerm] = useState(''); 
  const [confirmingStudent, setConfirmingStudent] = useState(null);
    const [confirmingMonth, setConfirmingMonth] = useState(currentMonth);
  const [paymentAmount, setPaymentAmount] = useState('');
  const [processing, setProcessing] = useState(false);
  
  // Payment Success Modal state
  const [paymentSuccessData, setPaymentSuccessData] = useState(null);
  
  const [isScanning, setIsScanning] = useState(false);
  const isMounted = useRef(true);
  const scannerRef = useRef(null);
  const lastScannedCode = useRef(null);
  const lastScannedTime = useRef(0);
  const startTimeoutRef = useRef(null);

    const filtered = filterStudentsByMonth(students, selectedMonth).filter(s => {
        const isPaid = (s.paymentHistory && s.paymentHistory.some(p => p.month === selectedMonth)) || s.lastPaymentMonth === selectedMonth;
        const matchesSearch = (s.name || '').includes(searchTerm) || (s.qrCode && s.qrCode.includes(searchTerm)); 
        const matchesGrade = gradeFilter === 'All' ? true : s.grade === gradeFilter;
        const matchesGroup = groupFilter === 'All' ? true : s.group === groupFilter;
        return (filter === 'paid' ? isPaid : !isPaid) && matchesSearch && matchesGrade && matchesGroup;
    });

  // عند الدخول: فتح الكاميرا
  useEffect(() => {
    isMounted.current = true;

    if (!isScanning) return;

    const startCamera = async () => {
      // Wait safe delay to prevent race conditions
      await new Promise(resolve => setTimeout(resolve, 100));
      
      if (!isMounted.current) return;

      // load the library if needed
      if (!window.Html5Qrcode) {
        const script = document.createElement('script');
        script.src = 'https://unpkg.com/html5-qrcode';
        script.async = true;
        script.onload = () => {
          if (isMounted.current) setupScanner();
        };
        document.body.appendChild(script);
      } else {
        setupScanner();
      }
    };

    const setupScanner = async () => {
      if (!isMounted.current) return;
      try {
        if (!document.getElementById('payment-reader')) return;
        
                scannerRef.current = new window.Html5Qrcode('payment-reader');

                const config = { fps: 10, qrbox: { width: 250, height: 250 } };
                let started = false;

                // Pick preferred back camera device id first
                const preferredId = await pickPreferredDeviceId(isMounted, false);
                if (!isMounted.current) return;

                if (preferredId) {
                    try {
                        await scannerRef.current.start(
                            { deviceId: { exact: preferredId } },
                            config,
                            (decodedText) => {
                                if (!isMounted.current) return;
                                handleScan(decodedText);
                            },
                            () => {}
                        );
                        started = true;
                    } catch (e) {
                        // fallback below
                    }
                }

                if (!started) {
                    const frontId = await pickPreferredDeviceId(isMounted, true);
                    if (!isMounted.current) return;
                    if (frontId) {
                        try {
                            await scannerRef.current.start({ deviceId: { exact: frontId } }, config, (decodedText) => {
                                if (!isMounted.current) return;
                                handleScan(decodedText);
                            }, () => {});
                            started = true;
                        } catch (e) {}
                    }
                }

                if (!started) {
                    try {
                        await scannerRef.current.start({}, config, (decodedText) => {
                            if (!isMounted.current) return;
                            handleScan(decodedText);
                        }, () => {});
                        started = true;
                    } catch (e) {
                        if (isMounted.current) console.error('Payment camera failed to start', e);
                    }
                }
        
        if (!started && isMounted.current) {
          console.error('Camera failed to start with all constraints');
        }
      } catch (error) {
        if (isMounted.current) console.error('Payment camera setup error:', error);
      }
    };

    startCamera();
    
    // عند الخروج: إيقاف الكاميرا بأمان
    return () => {
      isMounted.current = false;
      if (startTimeoutRef.current) clearTimeout(startTimeoutRef.current);
      
      if (scannerRef.current) {
        try {
          scannerRef.current.stop().then(() => {
            scannerRef.current.clear();
            scannerRef.current = null;
          }).catch(() => {
            scannerRef.current = null;
          });
        } catch (e) {
          scannerRef.current = null;
        }
      }
    };
  }, [isScanning]);

  const handleScan = (code) => {
      if (!isMounted.current || !code) return;
      
      const now = Date.now();
      if (code === lastScannedCode.current && (now - lastScannedTime.current < 2000)) {
          return;
      }
      
      lastScannedCode.current = code;
      lastScannedTime.current = now;
      
      const student = students.find(s => s.qrCode === code);
      
      if (!student) {
          SoundSystem.playError();
          showNotification('هذا الطالب غير مسجل', 'error');
          return;
      }

      if (student.lastPaymentMonth === selectedMonth) {
          SoundSystem.playWarning(); 
          showNotification('هذا الطالب دفع بالفعل لهذا الشهر', 'warning');
          return;
      }
      
      SoundSystem.playSuccess();
            if (isMounted.current) {
                setIsScanning(false); 
                initiatePayment(student, selectedMonth);
            }
  };

    const initiatePayment = (student, month) => {
            if (isMounted.current) {
                setConfirmingStudent(student);
                setConfirmingMonth(month || selectedMonth);
                setPaymentAmount(settings.gradeFees[student.grade] || 150);
            }
    };

  const handlePay = async () => {
    if (!isSubscriptionActive) {
      showNotification('اشتراكك انتهى - يرجى تجديد الاشتراك لتسجيل الدفعات', 'error');
      setConfirmingStudent(null);
      setView('subscription');
      return;
    }
    if (!confirmingStudent || !isMounted.current) return;
    setProcessing(true);
                const paymentData = {
                                month: confirmingMonth || selectedMonth,
                                amount: Number(paymentAmount)
                };
    try {
      const studentRef = doc(db, 'artifacts', appId, 'public', 'data', 'students', confirmingStudent.id);
      const now = new Date();
            await updateDoc(studentRef, {
                                lastPaymentMonth: paymentData.month,
                                lastPaymentDate: now.toISOString(),
                paymentHistory: arrayUnion({
                                        month: paymentData.month,
                                                                                timestamp: now.toISOString(),
                    amount: Number(paymentAmount)
                }),
                centerId: appId
                })
      SoundSystem.playPayment();
      
            // attach timestamp locally so printing/preview has correct date
            paymentData.timestamp = now.toISOString();
            setPaymentSuccessData({ student: confirmingStudent, payment: paymentData });
      setConfirmingStudent(null);
    } catch (e) { showNotification('حدث خطأ', 'error'); }
    finally { setProcessing(false); }
  };

  return (
    <div className="space-y-6">
      {/* الفلاتر الرئيسية */}
    <div className="bg-blue-50 dark:bg-indigo-900/20 p-5 sm:p-6 rounded-3xl border border-blue-100 dark:border-blue-900/40 shadow-sm">
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4">
              <div>
                  <label className="text-xs text-gray-600 dark:text-gray-400 font-bold mb-2 block">السنة والشهر</label>
                  <div className="flex items-center gap-2">
                      <input 
                          type="month" 
                          value={selectedMonth} 
                          onChange={e => setSelectedMonth(e.target.value)} 
                          className="flex-1 p-3 sm:p-3.5 bg-white dark:bg-slate-800 border-2 border-blue-200 dark:border-slate-700 rounded-xl outline-none font-bold text-sm focus:border-blue-500 dark:focus:border-blue-500 focus:ring-2 focus:ring-blue-100 dark:focus:ring-blue-900/30 cursor-pointer transition-all" 
                      />
                      {getMonthStatus(selectedMonth, currentMonth) === 'past' && (
                          <span className="text-[10px] bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300 px-2.5 py-1 rounded-lg font-bold whitespace-nowrap">سابق</span>
                      )}
                      {getMonthStatus(selectedMonth, currentMonth) === 'future' && (
                          <span className="text-[10px] bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300 px-2.5 py-1 rounded-lg font-bold whitespace-nowrap">قادم</span>
                      )}
                  </div>
              </div>
              <div>
                  <label className="text-xs text-gray-600 dark:text-gray-400 font-bold mb-2 block">الصف</label>
                  <select 
                      value={gradeFilter} 
                      onChange={e => setGradeFilter(e.target.value)} 
                      className="w-full p-3 sm:p-3.5 bg-white dark:bg-slate-800 border-2 border-blue-200 dark:border-slate-700 rounded-xl outline-none font-bold text-sm focus:border-blue-500 dark:focus:border-blue-500 focus:ring-2 focus:ring-blue-100 dark:focus:ring-blue-900/30 cursor-pointer transition-all"
                  >
                      <option value="All">كل الصفوف</option>
                      {settings.grades?.map(g => (
                          <option key={g.id} value={g.id}>{g.name}</option>
                      ))}
                  </select>
              </div>
              <div>
                  <label className="text-xs text-gray-600 dark:text-gray-400 font-bold mb-2 block">المجموعة</label>
                  <select 
                      value={groupFilter} 
                      onChange={e => setGroupFilter(e.target.value)} 
                      className="w-full p-3 sm:p-3.5 bg-white dark:bg-slate-800 border-2 border-blue-200 dark:border-slate-700 rounded-xl outline-none font-bold text-sm focus:border-blue-500 dark:focus:border-blue-500 focus:ring-2 focus:ring-blue-100 dark:focus:ring-blue-900/30 cursor-pointer transition-all"
                  >
                      <option value="All">كل المجموعات</option>
                      {settings.groups?.map(g => (
                          <option key={g} value={g}>{g}</option>
                      ))}
                  </select>
              </div>
              <div>
                  <label className="text-xs text-gray-600 dark:text-gray-400 font-bold mb-2 block">البحث</label>
                  <div className="relative">
                      <Search size={16} className="absolute top-1/2 right-3 transform -translate-y-1/2 text-gray-400 dark:text-gray-500 pointer-events-none" />
                      <input 
                          type="text" 
                          placeholder="بحث..." 
                          value={searchTerm} 
                          onChange={(e) => setSearchTerm(e.target.value)} 
                          className="w-full pr-10 p-3 sm:p-3.5 bg-white dark:bg-slate-800 border-2 border-blue-200 dark:border-slate-700 rounded-xl outline-none focus:border-blue-500 dark:focus:border-blue-500 focus:ring-2 focus:ring-blue-100 dark:focus:ring-blue-900/30 transition-all font-bold text-sm" 
                      />
                  </div>
              </div>
          </div>
      </div>

      {/* تحذير الشهور السابقة والقادمة */}
      {getMonthStatus(selectedMonth, currentMonth) === 'past' && (
          <div className="bg-amber-50 border border-amber-200 p-4 rounded-2xl flex items-start gap-3">
              <AlertTriangle size={20} className="text-amber-600 shrink-0 mt-0.5" />
              <div>
                  <p className="font-bold text-amber-900">ملاحظة</p>
                  <p className="text-sm text-amber-700 mt-1">أنت تعرض بيانات شهر سابق. الآن يمكنك تسجيل دفعات لذلك الشهر وسيتم حفظ الدفع للشهر المختار.</p>
              </div>
          </div>
      )}
      {getMonthStatus(selectedMonth, currentMonth) === 'future' && (
          <div className="bg-blue-50 border border-blue-200 p-4 rounded-2xl flex items-start gap-3">
              <AlertTriangle size={20} className="text-blue-600 shrink-0 mt-0.5" />
              <div>
                  <p className="font-bold text-blue-900">ملاحظة</p>
                  <p className="text-sm text-blue-700 mt-1">أنت تعرض بيانات شهر قادم. يمكنك تسجيل دفعات استباقية للشهر المقبل.</p>
              </div>
          </div>
      )}

      {/* فلاتر الحالة */}
      <div className="flex flex-col md:flex-row gap-3">
          <div className="flex bg-white dark:bg-slate-800 rounded-2xl border border-gray-200 dark:border-slate-700 shadow-sm p-1 flex-1">
            <button 
                onClick={() => setFilter('unpaid')} 
                className={`flex-1 py-3 text-xs sm:text-sm font-bold rounded-xl transition-all flex items-center justify-center gap-2 ${
                    filter === 'unpaid' 
                    ? 'bg-rose-500 text-white shadow-md' 
                    : 'text-gray-600 hover:bg-gray-50'
                }`}
            >
                <AlertCircle size={16} />
                غير مسددين ({filtered.filter(s => { const paid = (s.paymentHistory && s.paymentHistory.some(p => p.month === selectedMonth)) || s.lastPaymentMonth === selectedMonth; return !paid; }).length})
            </button>
            <button 
                onClick={() => setFilter('paid')} 
                className={`flex-1 py-3 text-xs sm:text-sm font-bold rounded-xl transition-all flex items-center justify-center gap-2 ${
                    filter === 'paid' 
                    ? 'bg-emerald-500 text-white shadow-md' 
                    : 'text-gray-600 hover:bg-gray-50'
                }`}
            >
                <CheckCircle size={16} />
                تم السداد ({filtered.filter(s => { const paid = (s.paymentHistory && s.paymentHistory.some(p => p.month === selectedMonth)) || s.lastPaymentMonth === selectedMonth; return paid; }).length})
            </button>
          </div>

          <button 
              onClick={() => { setIsScanning(true); }} 
              className={`bg-gray-600 dark:bg-slate-800 text-white px-4 sm:px-6 py-3 rounded-2xl shadow-lg hover:bg-gray-700 dark:hover:bg-slate-700 transition-all font-bold text-sm flex items-center justify-center gap-2`}
              title={'مسح QR للدفع'}
          >
              <QrCode size={18} />
              <span className="hidden sm:inline">مسح QR</span>
          </button>
      </div>

      <div className="grid md:grid-cols-2 gap-4">
        {filtered.map(student => (
          <div key={student.id} className="bg-white dark:bg-slate-800 p-5 rounded-3xl border border-gray-100 dark:border-slate-700 flex justify-between items-center shadow-sm hover:border-blue-300 dark:hover:border-blue-600 transition-colors">
            <div className="flex items-center gap-3">
                <div className={`w-12 h-12 rounded-full flex items-center justify-center font-bold text-lg ${filter === 'unpaid' ? 'bg-rose-100 text-rose-600' : 'bg-emerald-100 text-emerald-600'}`}>
                    {student.name.charAt(0)}
                </div>
                <div>
                    <h3 className="font-bold text-gray-800">{student.name}</h3>
                    <div className="flex gap-2 text-xs text-gray-500 items-center mt-1">
                        <span className="bg-gray-100 px-2 py-0.5 rounded-md border">
                            {settings.grades?.find(g => g.id === student.grade)?.name || student.grade}
                        </span>
                        <span className="bg-gray-100 px-2 py-0.5 rounded-md border">مجـ {student.group}</span>
                    </div>
                </div>
            </div>
            {filter === 'unpaid' ? (
                <div className="flex gap-2">
                     <button onClick={() => openWhatsApp(student.parentPhone, `مساء الخير، مع حضرتك إدارة سنتر أ/ أحمد بدر. نود تذكيركم بود بأن موعد تجديد اشتراك الشهر للطالب ${student.name} قد حان. نسعد دائماً بتواجدكم معنا. شكراً لاهتمامكم.`)} className="bg-emerald-50 text-emerald-600 p-2.5 rounded-xl hover:bg-emerald-100 border border-emerald-100">
                        <MessageCircle size={18} />
                    </button>
                    <button onClick={() => initiatePayment(student, selectedMonth)} className={`bg-blue-600 text-white px-6 py-2.5 rounded-xl text-sm font-bold shadow-md hover:bg-blue-700 active:scale-95 transition-all`} title={'دفع'}>
                        دفع
                    </button>
                </div>
            ) : (
              <div className="text-right">
                  <span className="text-emerald-600 font-bold text-xs bg-emerald-50 px-2 py-1 rounded-lg border border-emerald-100 block mb-1">تم الدفع ✅</span>
                  {(() => {
                      const record = student.paymentHistory?.find(p => p.month === selectedMonth);
                      return record ? (
                        <div className="flex flex-col items-end">
                            <div className="flex items-center gap-2">
                                <span className="text-[10px] text-emerald-600 font-bold block">{record.amount} ج.م</span>
                                <button onClick={(e) => { e.stopPropagation(); printReceipt(record, student); }} title="طباعة إيصال" className="p-1.5 rounded-md bg-amber-50 hover:bg-amber-100 text-amber-700 border border-amber-100">
                                    <Printer size={14} />
                                </button>
                            </div>
                            <span className="text-[9px] text-gray-400 mt-0.5 flex items-center gap-1" dir="ltr">
                                {new Date(record.timestamp).toLocaleDateString('en-GB')}
                                <Clock size={8}/>
                            </span>
                        </div>
                      ) : null;
                  })()}
              </div>
            )}
          </div>
        ))}
        {filtered.length === 0 && (
            <div className="col-span-2 text-center py-10 text-gray-400">
                {searchTerm ? 'لا توجد نتائج مطابقة للبحث' : 'لا يوجد طلاب يطابقون الفلتر'}
            </div>
        )}
      </div>

      {/* نافذة المسح الضوئي */}
      {isScanning && (
          <div className="fixed inset-0 bg-black/80 z-[120] flex items-center justify-center p-3 sm:p-4 backdrop-blur-sm animate-in fade-in">
              <div className="bg-white dark:bg-slate-900 rounded-2xl sm:rounded-3xl w-full max-w-sm max-h-[90vh] flex flex-col overflow-hidden shadow-2xl relative">
                  <div className="p-3 sm:p-4 bg-gray-800 dark:bg-slate-900 text-white flex justify-between items-center shrink-0">
                      <h3 className="font-bold text-sm sm:text-base flex items-center gap-2 truncate min-w-0"><Camera size={18} className="sm:w-5 sm:h-5 shrink-0"/> مسح كود الطالب</h3>
                      <button onClick={() => setIsScanning(false)} className="p-1 hover:bg-white/20 rounded-full transition-colors shrink-0"><X size={20}/></button>
                  </div>
                  <div className="min-h-[200px] flex-1 bg-black relative">
                      <div id="payment-reader" className="w-full h-full min-h-[200px]"></div>
                  </div>
                  <div className="p-3 sm:p-4 text-center text-xs sm:text-sm text-gray-500 shrink-0">
                      وجه الكاميرا نحو كود QR الخاص بالطالب لإتمام الدفع
                  </div>
              </div>
          </div>
      )}

      {/* نافذة تأكيد الدفع */}
      {confirmingStudent && (
        <div className="fixed inset-0 bg-black/60 z-[110] flex items-center justify-center p-3 sm:p-4 backdrop-blur-sm animate-in fade-in duration-200 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 rounded-2xl sm:rounded-3xl p-4 sm:p-6 md:p-8 w-full max-w-sm max-h-[95vh] overflow-y-auto my-4 text-center shadow-2xl scale-100 animate-in zoom-in-95 duration-200">
            <div className="w-16 h-16 bg-blue-100 text-blue-600 rounded-full flex items-center justify-center mx-auto mb-4">
                <DollarSign size={32} />
            </div>
            <h3 className="text-xl font-bold mb-2 text-gray-800">تأكيد الدفع</h3>
            <p className="text-gray-600 mb-6 text-sm">
                سداد اشتراك شهر <span className="font-bold text-blue-600 bg-blue-50 px-2 rounded mx-1" dir="ltr">{confirmingMonth || currentMonth}</span> 
                للطالب <br/> 
                <span className="font-bold text-lg text-gray-900 mt-2 block">{confirmingStudent.name}</span>
            </p>
            {confirmingMonth && confirmingMonth !== currentMonth && (
                <div className={`border text-sm p-3 rounded-lg mb-4 ${
                    getMonthStatus(confirmingMonth, currentMonth) === 'past' 
                        ? 'bg-amber-50 border-amber-200 text-amber-800'
                        : 'bg-blue-50 border-blue-200 text-blue-800'
                }`}>
                    <strong>
                        {getMonthStatus(confirmingMonth, currentMonth) === 'past' 
                            ? 'تنبيه: شهر سابق'
                            : 'تنبيه: شهر قادم'}
                    </strong>
                    {getMonthStatus(confirmingMonth, currentMonth) === 'past' 
                        ? ` أنت تسجّل دفعة لشهر سابق. سَتُحفظ كدفعة لشهر ${confirmingMonth}.`
                        : ` أنت تسجّل دفعة استباقية للشهر القادم. سَتُحفظ كدفعة لشهر ${confirmingMonth}.`
                    }
                </div>
            )}
            
            <div className="mb-6 text-right">
                <label className="text-xs font-bold text-gray-500 mb-1 block mr-1">المبلغ المطلوب</label>
                <div className="relative">
                    <input 
                        type="number" 
                        value={paymentAmount} 
                        onChange={(e) => setPaymentAmount(toEnglishDigits(e.target.value))}
                        className="w-full p-4 bg-gray-50 border border-gray-200 rounded-2xl outline-none focus:border-blue-500 focus:bg-white transition-all font-bold text-lg text-center"
                        dir="ltr"
                    />
                    <span className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400 text-sm font-bold">ج.م</span>
                </div>
            </div>

            <div className="flex gap-3">
                            <button disabled={processing} onClick={handlePay} className="flex-1 bg-blue-600 text-white py-3.5 rounded-xl font-bold flex justify-center hover:bg-blue-700 transition-colors shadow-lg shadow-blue-200">
                                {processing ? <Loader2 className="animate-spin" /> : `تأكيد ودفع (${confirmingMonth || currentMonth})`}
                            </button>
              <button onClick={() => setConfirmingStudent(null)} className="flex-1 bg-gray-100 text-gray-600 py-3.5 rounded-xl font-bold hover:bg-gray-200 transition-colors">إلغاء</button>
            </div>
          </div>
        </div>
      )}

      {/* نافذة نجاح الدفع والطباعة */}
      {paymentSuccessData && (
          <div className="fixed inset-0 bg-emerald-900/40 z-[130] flex items-center justify-center p-3 sm:p-4 backdrop-blur-sm animate-in fade-in duration-300 overflow-y-auto">
              <div className="bg-white rounded-2xl sm:rounded-3xl p-4 sm:p-6 md:p-8 w-full max-w-sm text-center shadow-2xl scale-100 animate-in zoom-in-95 border-t-8 border-emerald-500 my-4">
                  <div className="w-20 h-20 bg-emerald-100 rounded-full flex items-center justify-center mx-auto mb-4 text-emerald-600 animate-bounce">
                      <Check size={40} strokeWidth={4} />
                  </div>
                  <h3 className="text-2xl font-bold text-gray-800 mb-2">تم الدفع بنجاح!</h3>
                  <p className="text-gray-500 mb-6">تم تسجيل المبلغ للطالب {paymentSuccessData.student.name}</p>
                  
                  <div className="flex gap-3">
                      <button onClick={() => { printReceipt(paymentSuccessData.payment, paymentSuccessData.student); setPaymentSuccessData(null); }} className="flex-1 bg-gray-700 dark:bg-slate-800 text-white py-3 rounded-xl font-bold hover:bg-gray-800 dark:hover:bg-slate-700 flex items-center justify-center gap-2">
                          <Printer size={18} /> طباعة إيصال
                      </button>
                      <button onClick={() => setPaymentSuccessData(null)} className="flex-1 bg-gray-100 text-gray-700 py-3 rounded-xl font-bold hover:bg-gray-200">إغلاق</button>
                  </div>
              </div>
          </div>
      )}
    </div>
  );
};

// --- إدارة الدرجات الجماعية ---
const ExamsManager = ({ db, appId, students, showNotification, settings }) => {
    const [config, setConfig] = useState({
        grade: settings.grades?.[0]?.id || '1',
        group: settings.groups?.[0] || 'A',
        type: settings.evaluationTypes?.[0]?.id || 'quiz',
        title: '',
        maxScore: ''
    });
    const [scores, setScores] = useState({});
    const [saving, setSaving] = useState(false);
    const [searchTerm, setSearchTerm] = useState('');

    useEffect(() => {
        if (settings.grades?.length && !settings.grades.find(g => g.id === config.grade)) {
            setConfig(c => ({ ...c, grade: settings.grades[0].id }));
        }
        if (settings.groups?.length && !settings.groups.includes(config.group)) {
             setConfig(c => ({ ...c, group: settings.groups[0] }));
        }
    }, [settings.grades, settings.groups]);

    const filteredStudents = useMemo(() => {
        let filtered = students.filter(s => s.grade === config.grade && s.group === config.group);
        if (searchTerm) {
            filtered = filtered.filter(s => 
                s.name.includes(searchTerm) || (s.qrCode && s.qrCode.includes(searchTerm))
            );
        }
        return filtered;
    }, [students, config.grade, config.group, searchTerm]);

    const handleScoreChange = (studentId, value) => {
        setScores(prev => ({ ...prev, [studentId]: value }));
    };

    const handleSaveAll = async () => {
        if (!config.title || !config.maxScore) {
            showNotification('يرجى إدخال عنوان الامتحان والدرجة العظمى', 'warning');
            return;
        }

        const entries = Object.entries(scores).filter(([_, score]) => score !== '');
        if (entries.length === 0) {
            showNotification('لم يتم إدخال أي درجات', 'warning');
            return;
        }

        // --- التحقق من الدرجة العظمى ---
        const invalidScores = entries.some(([_, score]) => Number(score) > Number(config.maxScore));
        if (invalidScores) {
            SoundSystem.playWarning();
            showNotification(`لا يمكن الحفظ: توجد درجات أكبر من النهاية العظمى (${config.maxScore})`, 'error');
            return;
        }

        setSaving(true);
        try {
            const field = config.type.startsWith('quiz') ? 'quizzes' : 'exams';
            const timestamp = new Date().toISOString();
            const examId = Math.random().toString(36).substr(2, 9);

            await Promise.all(entries.map(([studentId, score]) => {
                const studentRef = doc(db, 'artifacts', appId, 'public', 'data', 'students', studentId);
                return updateDoc(studentRef, {
                    [field]: arrayUnion({
                        id: examId,
                        title: config.title,
                        score: score,
                        total: config.maxScore,
                        date: timestamp,
                        type: config.type
                    })
                    ,
                    centerId: appId
                });
            }));

            showNotification(`تم رصد الدرجات لـ ${entries.length} طالب بنجاح`);
            setScores({});
        } catch (error) {
            console.error(error);
            showNotification('حدث خطأ أثناء الحفظ', 'error');
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className="space-y-6">
            <div className="bg-white p-6 rounded-3xl border shadow-sm">
                <h2 className="text-xl font-bold text-gray-800 mb-6 flex items-center gap-2">
                    <ClipboardList className="text-blue-500" /> رصد الدرجات الجماعي
                </h2>

                <div className="grid md:grid-cols-2 lg:grid-cols-5 gap-4 mb-6">
                    <div>
                        <label className="text-xs text-gray-400 font-bold mb-1 block">الصف الدراسي</label>
                        <select 
                            value={config.grade} 
                            onChange={e => setConfig({...config, grade: e.target.value})} 
                            className="w-full p-3 bg-gray-50 border border-gray-200 rounded-xl font-bold outline-none focus:border-blue-500"
                        >
                            {settings.grades?.map(g => (
                                <option key={g.id} value={g.id}>{g.name}</option>
                            ))}
                        </select>
                    </div>
                    <div>
                        <label className="text-xs text-gray-400 font-bold mb-1 block">المجموعة</label>
                        <select 
                            value={config.group} 
                            onChange={e => setConfig({...config, group: e.target.value})} 
                            className="w-full p-3 bg-gray-50 border border-gray-200 rounded-xl font-bold outline-none focus:border-blue-500"
                        >
                            {settings.groups?.map(g => (
                                <option key={g} value={g}>{g}</option>
                            ))}
                        </select>
                    </div>
                    <div>
                        <label className="text-xs text-gray-400 font-bold mb-1 block">نوع التقييم</label>
                        <select 
                            value={config.type} 
                            onChange={e => setConfig({...config, type: e.target.value})} 
                            className="w-full p-3 bg-gray-50 border border-gray-200 rounded-xl font-bold outline-none focus:border-blue-500"
                        >
                            {settings.evaluationTypes?.map(t => (
                                <option key={t.id} value={t.id}>{t.name}</option>
                            ))}
                        </select>
                    </div>
                    <div className="lg:col-span-2 flex gap-2">
                         <div className="flex-1">
                            <label className="text-xs text-gray-400 font-bold mb-1 block">عنوان الامتحان</label>
                            <input 
                                type="text" 
                                placeholder="مثال: الفصل الأول" 
                                value={config.title} 
                                onChange={e => setConfig({...config, title: e.target.value})}
                                className="w-full p-3 bg-gray-50 border border-gray-200 rounded-xl font-bold outline-none focus:border-blue-500"
                            />
                        </div>
                        <div className="w-24">
                            <label className="text-xs text-gray-400 font-bold mb-1 block">من</label>
                            <input 
                                type="number" 
                                placeholder="20" 
                                value={config.maxScore} 
                                onChange={e => setConfig({...config, maxScore: e.target.value})}
                                className="w-full p-3 bg-gray-50 border border-gray-200 rounded-xl font-bold outline-none focus:border-blue-500 text-center"
                            />
                        </div>
                    </div>
                </div>

                <div className="mb-4 relative">
                    <Search size={18} className="absolute top-1/2 right-3 -translate-y-1/2 text-gray-400" />
                    <input 
                        type="text" 
                        placeholder="ابحث عن اسم طالب أو كود داخل القائمة..." 
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        className="w-full p-3 pr-10 bg-blue-50/50 border border-blue-100 rounded-xl outline-none focus:border-blue-500 focus:bg-white transition-all text-sm font-bold"
                    />
                </div>

                <div className="border rounded-2xl overflow-hidden">
                    <div className="overflow-x-auto max-h-[50vh] sm:max-h-[500px] overflow-y-auto">
                        <table className="w-full text-right text-sm min-w-[280px]">
                            <thead className="bg-gray-100 text-gray-600 sticky top-0 z-10 font-bold">
                                <tr>
                                    <th className="p-2 sm:p-4">اسم الطالب</th>
                                    <th className="p-2 sm:p-4 w-32 sm:w-48 text-center">الدرجة</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-100">
                                {filteredStudents.map(student => {
                                    const score = scores[student.id];
                                    const isError = score && config.maxScore && Number(score) > Number(config.maxScore);
                                    
                                    return (
                                        <tr key={student.id} className="hover:bg-blue-50/50 transition-colors">
                                            <td className="p-2 sm:p-4 font-bold text-gray-800">
                                                {student.name}
                                                <span className="block text-[10px] text-gray-400 font-normal">{student.qrCode}</span>
                                            </td>
                                            <td className="p-2 text-center">
                                                <input 
                                                    type="number" 
                                                    value={score || ''} 
                                                    onChange={e => handleScoreChange(student.id, e.target.value)}
                                                    className={`w-20 sm:w-24 p-2 border rounded-lg text-center font-bold text-base sm:text-lg outline-none focus:bg-white transition-all ${isError ? 'border-red-500 bg-red-50 text-red-600 focus:border-red-600' : 'border-gray-300 bg-gray-50 focus:border-blue-500 focus:ring-2 focus:ring-blue-200'}`}
                                                    placeholder="-"
                                                    onKeyDown={(e) => {
                                                        if(e.key === 'Enter') {
                                                            const inputs = document.querySelectorAll('input[type="number"]');
                                                            const index = Array.from(inputs).indexOf(e.target);
                                                            if (inputs[index + 1]) inputs[index + 1].focus();
                                                        }
                                                    }}
                                                />
                                            </td>
                                        </tr>
                                    );
                                })}
                                {filteredStudents.length === 0 && (
                                    <tr>
                                        <td colSpan="2" className="p-4 sm:p-8 text-center text-gray-400 text-sm">
                                            {searchTerm ? 'لا يوجد طالب بهذا الاسم في هذه المجموعة' : 'لا يوجد طلاب في هذه المجموعة'}
                                        </td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>

                <div className="mt-4 sm:mt-6 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-gray-50 p-3 sm:p-4 rounded-2xl border border-gray-100">
                    <div className="text-sm text-gray-500">
                        تم رصد <span className="font-bold text-blue-600">{Object.keys(scores).filter(k => scores[k] !== '').length}</span> درجات
                    </div>
                    <button 
                        onClick={handleSaveAll} 
                        disabled={saving || filteredStudents.length === 0}
                        className="bg-blue-600 text-white px-8 py-3 rounded-xl font-bold shadow-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-all flex items-center gap-2"
                    >
                        {saving ? <Loader2 className="animate-spin" /> : <Save size={18} />}
                        حفظ جميع الدرجات
                    </button>
                </div>
            </div>
        </div>
    );
};

// --- إدارة التقارير ---
// دالة للتعرف على الحصة السابقة (آخر حصة انتهت)
const getPreviousSession = () => {
    const now = new Date();
    const currentDayOfWeek = now.getDay();
    const currentHours = now.getHours();
    const currentMinutes = now.getMinutes();
    const currentTimeInMinutes = currentHours * 60 + currentMinutes;
    
    const allSchedules = window._schedulesCache || [];
    
    // البحث عن آخر حصة انتهت (قبل الوقت الحالي)
    const sessionsBefore = allSchedules
        .filter(schedule => {
            const [endH, endM] = schedule.end.split(':').map(Number);
            const endTimeInMinutes = endH * 60 + endM;
            return schedule.day === currentDayOfWeek && endTimeInMinutes <= currentTimeInMinutes;
        })
        .sort((a, b) => {
            const [aEndH, aEndM] = a.end.split(':').map(Number);
            const [bEndH, bEndM] = b.end.split(':').map(Number);
            const aEndTime = aEndH * 60 + aEndM;
            const bEndTime = bEndH * 60 + bEndM;
            return bEndTime - aEndTime; // ترتيب تنازلي
        });
    
    return sessionsBefore.length > 0 ? sessionsBefore[0] : null;
};

// دالة للحصول على غيابات الحصة السابقة
const getPreviousSessionAbsentees = (students, settings) => {
    const session = getPreviousSession();
    if (!session) return null;
    
    const today = new Date().toISOString().split('T')[0];
    const studentsInSession = students.filter(s => 
        s.grade === session.grade && s.group === session.group
    );
    
    const absentees = studentsInSession.filter(s => 
        !(s.attendanceLog || []).includes(today)
    );
    
    return {
        session,
        absentees,
        presentCount: studentsInSession.length - absentees.length,
        totalCount: studentsInSession.length,
        today
    };
};

const GeneralAttendanceReport = ({ students, settings }) => {
    const [gradeFilter, setGradeFilter] = useState('All');
    const [groupFilter, setGroupFilter] = useState('All');
    const [showPreviousSessionModal, setShowPreviousSessionModal] = useState(false);
    const currentMonth = new Date().toISOString().slice(0,7);
    const [selectedMonth, setSelectedMonth] = useState(currentMonth);
    const today = new Date().toISOString().split('T')[0];
    const todayDay = String(new Date().getDate());
    const [selectedDay, setSelectedDay] = useState(todayDay);
    
    const getLastDayOfMonth = (yearMonth) => {
        const [year, month] = yearMonth.split('-');
        return new Date(year, month, 0).getDate();
    };
    
    // دالة للحصول على رقم اليوم من التاريخ (0 = الأحد، 6 = السبت)
    const getDayOfWeek = (dateString) => {
        const date = new Date(dateString + 'T00:00:00');
        return date.getDay();
    };
    
    const maxDayInMonth = selectedMonth ? getLastDayOfMonth(selectedMonth) : 31;
    const effectiveDate = selectedDay && selectedMonth ? `${selectedMonth}-${String(selectedDay).padStart(2, '0')}` : (selectedMonth ? `${selectedMonth}-01` : today);
    const effectiveDayOfWeek = getDayOfWeek(effectiveDate); // رقم اليوم من الأسبوع
    
    // الحصول على جميع الجداول المتاحة
    const allSchedules = window._schedulesCache || [];
    
    // دالة للتحقق من أن الطالب لديه جدول في اليوم المحدد
    const hasScheduleOnDay = (student) => {
        return allSchedules.some(schedule => 
            schedule.day === effectiveDayOfWeek &&
            schedule.grade === student.grade &&
            schedule.group === student.group
        );
    };
    
    const filteredStudents = filterStudentsByMonth(students, selectedMonth).filter(s => {
        const matchesGrade = gradeFilter === 'All' ? true : s.grade === gradeFilter;
        const matchesGroup = groupFilter === 'All' ? true : s.group === groupFilter;
        return matchesGrade && matchesGroup;
    });
    
    // الطلاب الذين لديهم جدول في اليوم المحدد فقط
    const studentsWithScheduleOnDay = filteredStudents.filter(hasScheduleOnDay);
    
    const present = studentsWithScheduleOnDay.filter(s => (s.attendanceLog || []).some(d => d === effectiveDate));
    const absent = studentsWithScheduleOnDay.filter(s => !(s.attendanceLog || []).some(d => d === effectiveDate));
    const attendancePercentage = studentsWithScheduleOnDay.length > 0 ? Math.round((present.length / studentsWithScheduleOnDay.length) * 100) : 0;

    return (
        <div className="space-y-6">
            <div className="bg-blue-50 dark:bg-indigo-900/20 p-5 rounded-3xl border border-blue-100 dark:border-blue-900/40 shadow-sm">
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
                    <div>
                        <label className="text-xs text-gray-600 font-bold mb-2 block">الشهر واليوم</label>
                        <div className="flex items-center gap-2">
                            <input 
                                type="month" 
                                value={selectedMonth} 
                                onChange={e => { 
                                    const val = e.target.value;
                                    setSelectedMonth(val); 
                                    // auto-select current day when switching to current month
                                    if (val === currentMonth) setSelectedDay(todayDay); else setSelectedDay('');
                                }} 
                                className="flex-1 p-3 bg-white dark:bg-slate-800 border border-blue-200 dark:border-slate-700 rounded-2xl outline-none font-bold text-sm focus:border-blue-500 dark:focus:border-blue-500 focus:ring-2 focus:ring-blue-100 dark:focus:ring-blue-900/20 cursor-pointer transition-all text-gray-900 dark:text-white" 
                            />
                            {selectedMonth && (
                                <select 
                                    value={selectedDay} 
                                    onChange={e => setSelectedDay(e.target.value)}
                                    className="p-3 bg-white dark:bg-slate-800 border border-blue-200 dark:border-slate-700 rounded-2xl outline-none font-bold text-sm focus:border-blue-500 dark:focus:border-blue-500 focus:ring-2 focus:ring-blue-100 dark:focus:ring-blue-900/20 cursor-pointer transition-all w-16 text-gray-900 dark:text-white"
                                >
                                    <option value="">اختر يوم</option>
                                    {Array.from({length: maxDayInMonth}, (_, i) => i + 1).map(day => (
                                        <option key={day} value={day}>{day}</option>
                                    ))}
                                </select>
                            )}
                            {getMonthStatus(selectedMonth, currentMonth) === 'past' && (
                                <span className="text-[10px] bg-amber-100 text-amber-700 px-2 py-1 rounded-full font-bold">سابق</span>
                            )}
                            {getMonthStatus(selectedMonth, currentMonth) === 'future' && (
                                <span className="text-[10px] bg-blue-100 text-blue-700 px-2 py-1 rounded-full font-bold">قادم</span>
                            )}
                        </div>
                    </div>
                    <div>
                        <label className="text-xs text-gray-600 font-bold mb-2 block">الصف</label>
                        <select 
                            value={gradeFilter} 
                            onChange={e => setGradeFilter(e.target.value)} 
                            className="w-full p-3 bg-white dark:bg-slate-800 border border-blue-200 dark:border-slate-700 rounded-2xl outline-none font-bold text-sm focus:border-blue-500 dark:focus:border-blue-500 focus:ring-2 focus:ring-blue-100 dark:focus:ring-blue-900/20 cursor-pointer transition-all text-gray-900 dark:text-white"
                        >
                            <option value="All">كل الصفوف</option>
                            {settings.grades?.map(g => (
                                <option key={g.id} value={g.id}>{g.name}</option>
                            ))}
                        </select>
                    </div>
                    <div>
                        <label className="text-xs text-gray-600 font-bold mb-2 block">المجموعة</label>
                        <select 
                            value={groupFilter} 
                            onChange={e => setGroupFilter(e.target.value)} 
                            className="w-full p-3 bg-white dark:bg-slate-800 border border-blue-200 dark:border-slate-700 rounded-2xl outline-none font-bold text-sm focus:border-blue-500 dark:focus:border-blue-500 focus:ring-2 focus:ring-blue-100 dark:focus:ring-blue-900/20 cursor-pointer transition-all text-gray-900 dark:text-white"
                        >
                            <option value="All">كل المجموعات</option>
                            {settings.groups?.map(g => (
                                <option key={g} value={g}>مجموعة {g}</option>
                            ))}
                        </select>
                    </div>
                    <div>
                        <label className="text-xs text-gray-600 font-bold mb-2 block">تقرير الحضور</label>
                        <div className="flex flex-col sm:flex-row gap-2">
                            <button 
                                onClick={() => exportStudentsToCSV(filteredStudents, settings, selectedMonth)} 
                                className="flex-1 bg-blue-600 text-white p-3 rounded-2xl font-bold text-sm hover:bg-blue-700 transition-colors flex items-center justify-center gap-2"
                            >
                                <Download size={16} />
                                <span className="hidden sm:inline">تصدير الحضور</span>
                                <span className="sm:hidden">الحضور</span>
                            </button>
                            <button 
                                onClick={() => setShowPreviousSessionModal(true)} 
                                className="flex-1 bg-rose-600 text-white p-3 rounded-2xl font-bold text-sm hover:bg-rose-700 transition-colors flex items-center justify-center gap-2"
                                title="عرض غياب الحصة السابقة"
                            >
                                <AlertCircle size={16} />
                                <span className="hidden sm:inline">غياب السابق</span>
                                <span className="sm:hidden">غياب</span>
                            </button>
                        </div>
                    </div>
                </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                <div className="bg-emerald-50 p-6 rounded-3xl border border-emerald-100 shadow-sm hover:shadow-md transition-shadow">
                    <div className="flex items-center justify-between mb-2">
                        <p className="text-emerald-600 text-sm font-bold">حاضرون</p>
                        <Check className="text-emerald-600" size={20} />
                    </div>
                    <p className="text-4xl font-bold text-emerald-700">{present.length}</p>
                    <p className="text-xs text-emerald-600 mt-2">من {studentsWithScheduleOnDay.length} طالب لديهم حصة</p>
                </div>
                <div className="bg-rose-50 p-6 rounded-3xl border border-rose-100 shadow-sm hover:shadow-md transition-shadow">
                    <div className="flex items-center justify-between mb-2">
                        <p className="text-rose-600 text-sm font-bold">غائبون</p>
                        <X className="text-rose-600" size={20} />
                    </div>
                    <p className="text-4xl font-bold text-rose-700">{absent.length}</p>
                    <p className="text-xs text-rose-600 mt-2">من {studentsWithScheduleOnDay.length} طالب لديهم حصة</p>
                </div>
                <div className="bg-blue-50 p-6 rounded-3xl border border-blue-100 shadow-sm hover:shadow-md transition-shadow">
                    <div className="flex items-center justify-between mb-2">
                        <p className="text-blue-600 text-sm font-bold">نسبة الحضور</p>
                        <TrendingUp className="text-blue-600" size={20} />
                    </div>
                    <p className="text-4xl font-bold text-blue-700">{attendancePercentage}%</p>
                    <p className="text-xs text-blue-600 mt-2">من الطلاب المقررين اليوم</p>
                </div>
            </div>

            <div className="bg-white rounded-3xl border overflow-hidden shadow-sm">
                <div className="p-4 sm:p-6 border-b bg-gray-50 dark:bg-slate-800">
                    <h3 className="font-bold text-gray-800 text-lg flex items-center gap-2">
                        <ClipboardList size={20} className="text-blue-500" />
                        سجل الحضور والغياب
                    </h3>
                </div>
                <div className="overflow-x-auto -mx-1">
                    <table className="w-full text-right text-sm min-w-[320px]">
                        <thead className="bg-gray-50 border-b text-gray-600">
                            <tr>
                                <th className="p-2 sm:p-4 font-bold">اسم الطالب</th>
                                <th className="p-2 sm:p-4 font-bold">الصف</th>
                                <th className="p-2 sm:p-4 font-bold">المجموعة</th>
                                <th className="p-2 sm:p-4 font-bold">الحالة</th>
                                <th className="p-2 sm:p-4 font-bold text-center">إجراءات</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100">
                            {studentsWithScheduleOnDay.sort((a,b) => a.name.localeCompare(b.name)).map(s => {
                                const isPresent = s.attendanceLog?.includes(effectiveDate);
                                // البحث عن اسم الصف للعرض
                                const gradeName = settings.grades?.find(g => g.id === s.grade)?.name || s.grade;
                                return (
                                    <tr key={s.id} className="hover:bg-blue-50/30 transition-colors group">
                                        <td className="p-2 sm:p-4 font-bold text-gray-800">{s.name}</td>
                                        <td className="p-2 sm:p-4 text-gray-600 text-xs sm:text-sm">{gradeName}</td>
                                        <td className="p-2 sm:p-4 text-gray-600">مجموعة {s.group}</td>
                                        <td className="p-2 sm:p-4">
                                            {isPresent ? (
                                                <span className="inline-flex items-center gap-1.5 text-emerald-700 font-bold bg-emerald-100 px-2.5 sm:px-3 py-1 rounded-full text-[10px] sm:text-xs">
                                                    <Check size={14} strokeWidth={3} /> حاضر
                                                </span>
                                            ) : (
                                                <span className="inline-flex items-center gap-1.5 text-rose-700 font-bold bg-rose-100 px-2.5 sm:px-3 py-1 rounded-full text-[10px] sm:text-xs">
                                                    <AlertCircle size={14} /> غائب
                                                </span>
                                            )}
                                        </td>
                                        <td className="p-2 sm:p-4 text-center">
                                            {!isPresent && (
                                                <button
                                                    onClick={() => openWhatsApp(s.parentPhone, `نحيطكم علماً بأن الطالب ${s.name} غائب اليوم.`)}
                                                    className="p-2 rounded-full transition-colors flex items-center justify-center focus:outline-none focus:ring-2 focus:ring-emerald-200 dark:focus:ring-emerald-700"
                                                    title="إرسال تنبيه لولي الأمر"
                                                >
                                                    <MessageCircle size={18} className="text-emerald-600 dark:text-emerald-300" />
                                                </button>
                                            )}
                                        </td>
                                    </tr>
                                )
                            })}
                        </tbody>
                    </table>
                </div>
                {studentsWithScheduleOnDay.length === 0 && (
                    <div className="p-4 sm:p-8 text-center text-gray-400 text-sm">
                        {filteredStudents.length === 0 ? 'لا يوجد طلاب يطابقون الفلتر المختار' : 'لا يوجد طلاب لديهم جدول في هذا اليوم'}
                    </div>
                )}
            </div>

            {/* Modal: Previous Session Absentees */}
            {showPreviousSessionModal && (
                <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
                    <div className="bg-white dark:bg-slate-900 rounded-3xl shadow-2xl max-w-2xl w-full max-h-[90vh] overflow-auto">
                        {(() => {
                            const sessionData = getPreviousSessionAbsentees(students, settings);
                            
                            if (!sessionData) {
                                return (
                                    <div className="p-6 text-center">
                                        <AlertCircle size={48} className="mx-auto text-amber-500 mb-4" />
                                        <h3 className="text-xl font-bold text-gray-800 dark:text-white mb-2">لا توجد حصة سابقة</h3>
                                        <p className="text-gray-600 dark:text-gray-400 mb-6">لم تنتهِ أي حصة في هذا اليوم من اليوم</p>
                                        <button
                                            onClick={() => setShowPreviousSessionModal(false)}
                                            className="px-6 py-3 bg-blue-600 text-white rounded-xl font-bold hover:bg-blue-700 transition-colors"
                                        >
                                            إغلاق
                                        </button>
                                    </div>
                                );
                            }

                            const { session, absentees, presentCount, totalCount } = sessionData;
                            const gradeName = settings.grades?.find(g => g.id === session.grade)?.name || session.grade;
                            const dayName = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'][session.day];

                            return (
                                <div>
                                    {/* Header */}
                                    <div className="p-6 bg-gradient-to-r from-rose-50 to-orange-50 dark:from-rose-900/20 dark:to-orange-900/20 border-b border-rose-200 dark:border-rose-900/30 flex items-start justify-between">
                                        <div>
                                            <h2 className="text-2xl font-bold text-gray-900 dark:text-white mb-2">
                                                غياب الحصة السابقة
                                            </h2>
                                            <p className="text-sm text-gray-600 dark:text-gray-400">
                                                {dayName} • {session.start} - {session.end}
                                            </p>
                                            <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">
                                                صف {gradeName} • مجموعة {session.group}
                                            </p>
                                        </div>
                                        <button
                                            onClick={() => setShowPreviousSessionModal(false)}
                                            className="text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200"
                                        >
                                            <X size={24} />
                                        </button>
                                    </div>

                                    {/* Stats */}
                                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 p-6 border-b border-gray-200 dark:border-slate-700">
                                        <div className="bg-emerald-50 dark:bg-emerald-900/20 p-4 rounded-2xl">
                                            <p className="text-xs text-emerald-600 dark:text-emerald-400 font-bold">الحاضرون</p>
                                            <p className="text-2xl font-bold text-emerald-700 dark:text-emerald-300">{presentCount}</p>
                                        </div>
                                        <div className="bg-rose-50 dark:bg-rose-900/20 p-4 rounded-2xl">
                                            <p className="text-xs text-rose-600 dark:text-rose-400 font-bold">الغائبون</p>
                                            <p className="text-2xl font-bold text-rose-700 dark:text-rose-300">{absentees.length}</p>
                                        </div>
                                        <div className="bg-blue-50 dark:bg-blue-900/20 p-4 rounded-2xl">
                                            <p className="text-xs text-blue-600 dark:text-blue-400 font-bold">الإجمالي</p>
                                            <p className="text-2xl font-bold text-blue-700 dark:text-blue-300">{totalCount}</p>
                                        </div>
                                    </div>

                                    {/* Absentees List */}
                                    <div className="p-6">
                                        {absentees.length === 0 ? (
                                            <div className="text-center py-8">
                                                <CheckCircle size={48} className="mx-auto text-emerald-500 mb-3" />
                                                <p className="text-lg font-bold text-gray-800 dark:text-white">جميع الطلاب حاضرون! 🎉</p>
                                                <p className="text-sm text-gray-600 dark:text-gray-400 mt-2">لا يوجد غيابات في الحصة السابقة</p>
                                            </div>
                                        ) : (
                                            <div className="space-y-3">
                                                <h3 className="font-bold text-gray-800 dark:text-white mb-4">قائمة الغيابات ({absentees.length}):</h3>
                                                {absentees.map((student, idx) => (
                                                    <div
                                                        key={student.id}
                                                        className="flex items-center justify-between p-4 bg-rose-50 dark:bg-rose-900/20 border border-rose-200 dark:border-rose-900/30 rounded-2xl hover:shadow-md transition-shadow"
                                                    >
                                                        <div className="flex items-center gap-3 flex-1">
                                                            <div className="w-8 h-8 rounded-full bg-rose-500 text-white flex items-center justify-center font-bold text-sm">
                                                                {idx + 1}
                                                            </div>
                                                            <div>
                                                                <p className="font-bold text-gray-900 dark:text-white">{student.name}</p>
                                                                <p className="text-xs text-gray-600 dark:text-gray-400">رقم الهاتف: {student.parentPhone || 'غير محدد'}</p>
                                                            </div>
                                                        </div>
                                                        <button
                                                            onClick={() => openWhatsApp(student.parentPhone, `نحيطكم علماً بأن الطالب ${student.name} كان غائباً في الحصة السابقة.`)}
                                                            className="p-2.5 rounded-full bg-emerald-500 hover:bg-emerald-600 text-white transition-colors"
                                                            title="إرسال تنبيه لولي الأمر"
                                                        >
                                                            <MessageCircle size={18} />
                                                        </button>
                                                    </div>
                                                ))}
                                            </div>
                                        )}
                                    </div>

                                    {/* Footer Actions */}
                                    <div className="p-6 bg-gray-50 dark:bg-slate-800 border-t border-gray-200 dark:border-slate-700 flex gap-3 justify-end">
                                        <button
                                            onClick={() => setShowPreviousSessionModal(false)}
                                            className="px-6 py-3 bg-gray-200 dark:bg-slate-700 text-gray-800 dark:text-white rounded-xl font-bold hover:bg-gray-300 dark:hover:bg-slate-600 transition-colors"
                                        >
                                            إغلاق
                                        </button>
                                    </div>
                                </div>
                            );
                        })()}
                    </div>
                </div>
            )}
        </div>
    )
}

// --- لوحة الإعدادات ---
const SettingsPanel = ({ db, appId, settings, showNotification, role }) => {
    const [formData, setFormData] = useState({ ...settings });
    const [saving, setSaving] = useState(false);
    
    // حالات لإضافة عناصر جديدة
    const [newGradeName, setNewGradeName] = useState('');
    const [newGroup, setNewGroup] = useState('');
    const [newEvalType, setNewEvalType] = useState('');

    // حالة التأكيد
    const [confirmAction, setConfirmAction] = useState(null);

    // حالات إعادة ضبط السنة الدراسية
    const [resetConfirmInput, setResetConfirmInput] = useState('');
    const [processingReset, setProcessingReset] = useState(false);
    const [resetLog, setResetLog] = useState([]);
    const [resetProgress, setResetProgress] = useState({ done: 0, total: 0 });
    const RESET_CONFIRM_WORD = 'أوافق';

    const appendResetLog = (msg) => setResetLog(l => [...l, `${new Date().toLocaleString('ar-EG')} - ${msg}`]);

    const performAcademicYearReset = async () => {
        console.log('performAcademicYearReset called');
        if (processingReset) {
            console.log('Already processing, returning');
            return;
        }
        setProcessingReset(true);
        setResetLog([]);
        setTimeout(() => {
            appendResetLog('بدء أرشفة البيانات التاريخية (حضور، درجات، مالية)...');
            localBatchReset();
        }, 100);
    };

    const promoteStudentsToNextGrade = async () => {
        try {
            appendResetLog('جاري جلب بيانات الطلاب...');
            const studentsCol = collection(db, 'artifacts', appId, 'public', 'data', 'students');
            
            // Fetch all students
            const allSnapshot = await getDocs(studentsCol);
            const allStudents = allSnapshot.docs.map(d => ({ id: d.id, ...d.data() }));
            
            appendResetLog(`✓ تم جلب ${allStudents.length} طالب`);
            console.log('All students fetched:', allStudents.length);
            
            if (allStudents.length === 0) {
                appendResetLog('⚠ لا يوجد طلاب للترحيل');
                return;
            }
            
            // Build dynamic grade progression from settings
            const gradeProgression = {};
            const gradeIdToNameMap = {};
            
            if (settings.grades && settings.grades.length > 0) {
                console.log('Building grade progression from settings...');
                
                // Create mapping of grade ID to name
                settings.grades.forEach(g => {
                    gradeIdToNameMap[g.id] = g.name;
                });
                
                // Create progression: each grade leads to the next
                for (let i = 0; i < settings.grades.length - 1; i++) {
                    const currentGradeId = settings.grades[i].id;
                    const nextGradeId = settings.grades[i + 1].id;
                    gradeProgression[currentGradeId] = nextGradeId;
                    console.log(`${settings.grades[i].name} → ${settings.grades[i + 1].name}`);
                }
                
                // Last grade will be deleted
                const lastGradeId = settings.grades[settings.grades.length - 1].id;
                gradeProgression[lastGradeId] = null;
                console.log(`${settings.grades[settings.grades.length - 1].name} → سيتم الحذف`);
            }
            
            appendResetLog('✓ تم إعداد نظام الترحيل:');
            for (let i = 0; i < settings.grades?.length - 1; i++) {
                appendResetLog(`  ${settings.grades[i].name} → ${settings.grades[i + 1].name}`);
            }
            if (settings.grades?.length > 0) {
                appendResetLog(`  ${settings.grades[settings.grades.length - 1].name} → سيتم الحذف`);
            }
            
            // Log actual grades in database
            const uniqueGrades = [...new Set(allStudents.map(s => s.grade))];
            console.log('Unique grades in database:', uniqueGrades);
            appendResetLog(`الصفوف الموجودة في قاعدة البيانات: ${uniqueGrades.map(g => gradeIdToNameMap[g] || g).join(', ')}`);
            
            let totalPromoted = 0;
            let totalDeleted = 0;
            let totalUnchanged = 0;
            const batchSize = 50;
            
            appendResetLog('جاري معالجة الطلاب على دفعات...');

            for (let i = 0; i < allStudents.length; i += batchSize) {
                const batch = writeBatch(db);
                const chunk = allStudents.slice(i, i + batchSize);
                
                let batchPromoted = 0;
                let batchDeleted = 0;
                
                for (const student of chunk) {
                    const currentGrade = student.grade || '';
                    const nextGrade = gradeProgression[currentGrade];
                    const studentRef = doc(db, 'artifacts', appId, 'public', 'data', 'students', student.id);
                    
                    const currentGradeName = gradeIdToNameMap[currentGrade] || currentGrade;
                    const nextGradeName = nextGrade ? (gradeIdToNameMap[nextGrade] || nextGrade) : 'حذف';
                    
                    console.log(`Processing: ${student.name} - Current: ${currentGradeName} → Next: ${nextGradeName}`);
                    
                    if (gradeProgression.hasOwnProperty(currentGrade)) {
                        if (nextGrade) {
                            // Promote to next grade
                            batch.update(studentRef, { grade: nextGrade, centerId: appId });
                            batchPromoted++;
                            totalPromoted++;
                            console.log(`✓ Promoting ${student.name} to ${nextGradeName}`);
                            appendResetLog(`✓ ترقية: ${student.name} من ${currentGradeName} → ${nextGradeName}`);
                        } else if (nextGrade === null) {
                            // Delete student from system (completed studies - last grade)
                            batch.delete(studentRef);
                            batchDeleted++;
                            totalDeleted++;
                            console.log(`✓ Deleting ${student.name} (completed)`);
                            appendResetLog(`✓ حذف: ${student.name} من ${currentGradeName} (اكتمل التعليم)`);
                        }
                    } else {
                        totalUnchanged++;
                        console.log(`⚠ Grade not in progression: "${currentGrade}"`);
                        appendResetLog(`⚠ صف غير معروف: ${currentGradeName} للطالب ${student.name}`);
                    }
                }
                
                console.log(`Committing batch ${Math.floor(i / batchSize) + 1}: promoted=${batchPromoted}, deleted=${batchDeleted}`);
                await batch.commit();
                console.log(`Batch committed successfully`);
                
                const batchNum = Math.floor(i / batchSize) + 1;
                if (batchPromoted > 0 || batchDeleted > 0) {
                    appendResetLog(`✓ دفعة #${batchNum}: ترحيل ${batchPromoted} + حذف ${batchDeleted} طالب`);
                }
                
                // Small delay between batches
                await new Promise(r => setTimeout(r, 500));
            }
            
            appendResetLog('');
            appendResetLog('✓✓✓ انتهى التوزيع الكامل:');
            appendResetLog(`  • تمت ترقية: ${totalPromoted} طالب`);
            appendResetLog(`  • تم حذف: ${totalDeleted} طالب`);
            appendResetLog(`  • لم يتغير (صفوف غير معروفة): ${totalUnchanged} طالب`);
            console.log('Promotion complete:', { totalPromoted, totalDeleted, totalUnchanged });
        } catch (err) {
            console.error('Promotion error:', err);
            console.error('Error stack:', err.stack);
            appendResetLog('✗ خطأ في ترحيل الطلاب: ' + err.message);
            throw err;
        }
    };

    // Local in-browser batch archiving
    const localBatchReset = async () => {
        console.log('localBatchReset started');
        try {
            const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
            console.log('Using db:', !!db, 'appId:', appId);
            const studentsCol = collection(db, 'artifacts', appId, 'public', 'data', 'students');
            const archivesBase = (ts) => collection(db, 'artifacts', appId, 'archives', ts, 'students');

            const batchSize = 100;
            let lastDoc = null;
            let totalProcessed = 0;
            let totalCount = 0;
            const exported = [];

            // Count total
            appendResetLog('جاري عد الطلاب...');
            try {
                const allSnapshot = await getDocs(query(studentsCol));
                totalCount = allSnapshot.size;
                console.log('Total students:', totalCount);
                setResetProgress({ done: 0, total: totalCount });
                appendResetLog(`عدد الطلاب: ${totalCount}`);
            } catch (e) {
                appendResetLog('تعذر عد الطلاب، سيتم الاستمرار.');
            }

            // Process in batches
            appendResetLog('جاري معالجة الطلاب على دفعات...');
            let batchIndex = 0;
            while (true) {
                let q = query(studentsCol, limit(batchSize));
                if (lastDoc) q = query(studentsCol, startAfter(lastDoc), limit(batchSize));
                const snap = await getDocs(q);
                if (snap.empty) {
                    appendResetLog('انتهت جميع الدفعات.');
                    break;
                }

                batchIndex++;
                const batch = writeBatch(db);
                const batchCount = snap.docs.length;

                for (const docSnap of snap.docs) {
                    const s = { id: docSnap.id, ...docSnap.data() };

                    // Prepare archive data
                    const archiveData = {
                        studentId: s.id,
                        name: s.name || '',
                        grade: s.grade || '',
                        group: s.group || '',
                        phone: s.phone || '',
                        qrCode: s.qrCode || '',
                        createdAt: s.createdAt || '',
                        attendanceLog: s.attendanceLog || [],
                        quizzes: s.quizzes || [],
                        exams: s.exams || [],
                        paymentHistory: s.paymentHistory || [],
                        lastPaymentMonth: s.lastPaymentMonth || '',
                        archivedAt: new Date().toISOString()
                    };

                    // Archive to archives collection
                    const archiveStudentsCol = archivesBase(timestamp);
                    const archiveDocRef = doc(archiveStudentsCol, s.id);
                    batch.set(archiveDocRef, archiveData);

                    // Clear historical fields from main student
                    const studentRef = doc(db, 'artifacts', appId, 'public', 'data', 'students', s.id);
                    batch.update(studentRef, {
                        attendanceLog: [],
                        quizzes: [],
                        exams: [],
                        paymentHistory: [],
                        lastPaymentMonth: ''
                    });

                    exported.push(archiveData);
                    totalProcessed++;
                }

                // Commit batch
                await batch.commit();
                setResetProgress({ done: totalProcessed, total: resetProgress.total || 0 });
                appendResetLog(`✓ دفعة #${batchIndex}: تمت معالجة ${batchCount} طالب، الإجمالي: ${totalProcessed}`);

                lastDoc = snap.docs[snap.docs.length - 1];
                // Small pause to be gentle on Firestore
                await new Promise(r => setTimeout(r, 300));
            }

            // Generate and download JSON backup
            appendResetLog('جاري إنشاء ملف النسخة الاحتياطية...');
            try {
                const backupData = {
                    exportedAt: new Date().toISOString(),
                    archiveTimestamp: timestamp,
                    totalStudents: exported.length,
                    students: exported
                };
                const blob = new Blob([JSON.stringify(backupData, null, 2)], { type: 'application/json' });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = `backup_${timestamp}.json`;
                document.body.appendChild(a);
                a.click();
                a.remove();
                URL.revokeObjectURL(url);
                appendResetLog('✓ تم تحميل ملف النسخة الاحتياطية');
            } catch (e) {
                appendResetLog('⚠ تعذر إنشاء ملف النسخة الاحتياطية: ' + e.message);
            }

            appendResetLog('✓ انتهت عملية أرشفة البيانات بنجاح!');
            appendResetLog('البيانات التاريخية (حضور، درجات، مالية) تم حفظها في الأرشيف.');
            appendResetLog('');
            
            // Now promote students to next grade
            appendResetLog('جاري ترحيل الطلاب للصفوف القادمة...');
            await promoteStudentsToNextGrade();
            
            appendResetLog('');
            appendResetLog('════════════════════════════════════════════════════');
            appendResetLog('✓✓✓ انتهت جميع العمليات بنجاح! ✓✓✓');
            appendResetLog('════════════════════════════════════════════════════');
            appendResetLog('1️⃣  تم أرشفة البيانات التاريخية');
            appendResetLog('2️⃣  تم ترحيل الطلاب للصفوف القادمة');
            appendResetLog('');
            appendResetLog('الموقع جاهز للسنة الدراسية الجديدة!');
            showNotification('✅ تمت العملية بنجاح! — تم أرشفة البيانات وترحيل الطلاب', 'success');
        } catch (err) {
            console.error('Reset error:', err);
            appendResetLog('✗ خطأ: ' + (err.message || String(err)));
            showNotification('حدث خطأ: ' + (err.message || 'خطأ غير معروف'), 'error');
        } finally {
            setProcessingReset(false);
        }
    };

    if (role !== 'admin') return <div className="text-center p-10 text-gray-500">غير مصرح بالدخول</div>;

    const handleSave = async () => {
        setSaving(true);
        try {
            await setDoc(doc(db, 'artifacts', appId, 'public', 'data', 'settings', 'config'), { ...formData, centerId: appId });
            showNotification('تم حفظ الإعدادات بنجاح');
        } catch (e) {
            showNotification('حدث خطأ أثناء الحفظ', 'error');
        } finally {
            setSaving(false);
        }
    };

    const addGrade = () => {
        if (!newGradeName) return;
        const newId = (formData.grades.length + 1).toString();
        const finalId = formData.grades.some(g => g.id === newId) ? Math.random().toString(36).substr(2, 5) : newId;
        
        const newGrades = [...formData.grades, { id: finalId, name: newGradeName }];
        const newFees = { ...formData.gradeFees, [finalId]: 150 };
        
        setFormData({ ...formData, grades: newGrades, gradeFees: newFees });
        setNewGradeName('');
    };
    
    const editGradeName = (id, newName) => {
        if (!newName.trim()) return;
        setFormData({ ...formData, grades: formData.grades.map(g => g.id === id ? { ...g, name: newName } : g) });
    };
    
    const handleGradeDragStart = (e, index) => {
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', index.toString());
    };
    
    const handleGradeDragOver = (e) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
    };
    
    const handleGradeDrop = (e, targetIndex) => {
        e.preventDefault();
        const sourceIndex = parseInt(e.dataTransfer.getData('text/plain'));
        if (sourceIndex === targetIndex) return;
        
        const newGrades = [...formData.grades];
        const [moved] = newGrades.splice(sourceIndex, 1);
        newGrades.splice(targetIndex, 0, moved);
        
        setFormData({ ...formData, grades: newGrades });
    };

    const confirmRemoveGrade = (id) => {
        if (formData.grades.length <= 1) { showNotification('يجب أن يبقى صف دراسي واحد على الأقل', 'warning'); return; }
        setConfirmAction({
            message: 'هل أنت متأكد من حذف هذا الصف الدراسي؟ قد يؤثر ذلك على بيانات الطلاب.',
            action: () => {
                setFormData({ ...formData, grades: formData.grades.filter(g => g.id !== id) });
                setConfirmAction(null);
            }
        });
    };

    const handleGroupDragStart = (e, index) => {
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', index.toString());
    };

    const handleGroupDragOver = (e) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
    };

    const handleGroupDrop = (e, targetIndex) => {
        e.preventDefault();
        const sourceIndex = parseInt(e.dataTransfer.getData('text/plain'));
        if (sourceIndex === targetIndex) return;
        
        const newGroups = [...formData.groups];
        const [moved] = newGroups.splice(sourceIndex, 1);
        newGroups.splice(targetIndex, 0, moved);
        
        setFormData({ ...formData, groups: newGroups });
    };

    const addGroup = () => {
        if (!newGroup) return;
        if (formData.groups.includes(newGroup)) { showNotification('المجموعة موجودة بالفعل', 'warning'); return; }
        setFormData({ ...formData, groups: [...formData.groups, newGroup] });
        setNewGroup('');
    };

    const confirmRemoveGroup = (group) => {
        if (formData.groups.length <= 1) { showNotification('يجب أن تبقى مجموعة واحدة على الأقل', 'warning'); return; }
        setConfirmAction({
            message: `هل أنت متأكد من حذف المجموعة "${group}"؟`,
            action: () => {
                setFormData({ ...formData, groups: formData.groups.filter(g => g !== group) });
                setConfirmAction(null);
            }
        });
    };

    const handleEvalTypeDragStart = (e, index) => {
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', index.toString());
    };

    const handleEvalTypeDragOver = (e) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
    };

    const handleEvalTypeDrop = (e, targetIndex) => {
        e.preventDefault();
        const sourceIndex = parseInt(e.dataTransfer.getData('text/plain'));
        if (sourceIndex === targetIndex) return;
        
        const newEvalTypes = [...formData.evaluationTypes];
        const [moved] = newEvalTypes.splice(sourceIndex, 1);
        newEvalTypes.splice(targetIndex, 0, moved);
        
        setFormData({ ...formData, evaluationTypes: newEvalTypes });
    };

    const addEvalType = () => {
        if (!newEvalType) return;
        const id = Math.random().toString(36).substr(2, 6);
        setFormData({ ...formData, evaluationTypes: [...formData.evaluationTypes, { id, name: newEvalType }] });
        setNewEvalType('');
    };

    const confirmRemoveEvalType = (id) => {
        if (formData.evaluationTypes.length <= 1) { showNotification('يجب أن يبقى نوع تقييم واحد على الأقل', 'warning'); return; }
        setConfirmAction({
            message: 'هل أنت متأكد من حذف نوع التقييم هذا؟',
            action: () => {
                setFormData({ ...formData, evaluationTypes: formData.evaluationTypes.filter(t => t.id !== id) });
                setConfirmAction(null);
            }
        });
    };

    return (
        <div className="max-w-2xl mx-auto w-full px-2 sm:px-0 space-y-4 sm:space-y-6">
            {/* أداة التشخيص */}
            <ScheduleValidator db={db} appId={appId} students={[]} />

            <div className="bg-white dark:bg-slate-800 p-4 sm:p-6 rounded-3xl border border-gray-100 dark:border-slate-700 shadow-sm">
                <h2 className="text-lg sm:text-xl font-bold text-gray-800 mb-4 sm:mb-6 flex items-center gap-2">
                    <Settings className="text-blue-500" /> إعدادات النظام
                </h2>

                <div className="space-y-8">
                    {/* قسم إدارة الصفوف */}
                    <div className="bg-gray-50 p-5 rounded-2xl border border-gray-200">
                        <h3 className="text-sm font-bold text-gray-700 mb-4 flex items-center gap-2">
                            <ListPlus size={16}/> إدارة الصفوف الدراسية والرسوم
                        </h3>
                        <div className="space-y-3">
                            {formData.grades?.map((g, idx) => (
                                <div key={g.id} draggable onDragStart={(e) => handleGradeDragStart(e, idx)} onDragOver={handleGradeDragOver} onDrop={(e) => handleGradeDrop(e, idx)} className="flex flex-wrap items-center gap-2 p-2 bg-white dark:bg-slate-800 rounded-xl border border-gray-200 dark:border-slate-700 cursor-move hover:border-blue-300 transition-colors">
                                    <div className="text-gray-400 text-xs">≡</div>
                                    <input 
                                        type="text" 
                                        value={g.name} 
                                        onChange={(e) => editGradeName(g.id, e.target.value)}
                                        className="flex-1 min-w-[100px] bg-transparent p-1 rounded text-sm font-bold text-gray-700 outline-none focus:bg-gray-50 focus:px-2"
                                    />
                                    <div className="w-20 sm:w-24 relative">
                                            <input 
                                            type="number" 
                                            value={formData.gradeFees?.[g.id] || ''} 
                                            onChange={(e) => setFormData({
                                                ...formData, 
                                                gradeFees: { ...formData.gradeFees, [g.id]: Number(e.target.value) }
                                            })}
                                            className="w-full p-2 bg-white dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-xl font-bold text-center outline-none focus:border-blue-500 text-sm dark:text-white"
                                        />
                                        <span className="absolute left-2 top-1/2 -translate-y-1/2 text-[10px] text-gray-400">ج.م</span>
                                    </div>
                                    <button onClick={() => confirmRemoveGrade(g.id)} className="p-2 text-red-400 hover:bg-red-50 rounded-lg transition-colors"><Trash2 size={16}/></button>
                                </div>
                            ))}
                                <div className="flex gap-2 mt-2 pt-2 border-t border-gray-200/50">
                                <input 
                                    placeholder="اسم الصف الجديد (مثال: الرابع الثانوي)" 
                                    value={newGradeName} 
                                    onChange={e => setNewGradeName(e.target.value)}
                                    className="flex-1 p-2 bg-white dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-xl text-sm outline-none focus:border-blue-500 dark:focus:border-blue-500 dark:text-white"
                                />
                                <button onClick={addGrade} className="bg-blue-600 text-white px-4 rounded-xl text-sm font-bold hover:bg-blue-700">إضافة</button>
                            </div>
                        </div>
                    </div>

                    {/* قسم إدارة المجموعات */}
                    <div className="bg-gray-50 p-5 rounded-2xl border border-gray-200">
                        <h3 className="text-sm font-bold text-gray-700 mb-4 flex items-center gap-2">
                            <Users size={16}/> إدارة المجموعات
                        </h3>
                        <div className="space-y-2 mb-3">
                            {formData.groups?.map((g, idx) => (
                                <div key={g} draggable onDragStart={(e) => handleGroupDragStart(e, idx)} onDragOver={handleGroupDragOver} onDrop={(e) => handleGroupDrop(e, idx)} className="flex flex-wrap items-center gap-2 p-2 bg-white dark:bg-slate-800 rounded-xl border border-gray-200 dark:border-slate-700 cursor-move hover:border-blue-300 transition-colors group">
                                    <div className="text-gray-400 text-xs">≡</div>
                                    <input 
                                        type="text" 
                                        value={g} 
                                        onChange={(e) => {
                                            const oldGroups = formData.groups;
                                            const newGroups = oldGroups.map(x => x === g ? e.target.value : x);
                                            setFormData({ ...formData, groups: newGroups });
                                        }}
                                        className="flex-1 bg-transparent outline-none focus:bg-gray-50 dark:focus:bg-slate-700 px-1 rounded text-sm font-bold text-gray-700 dark:text-white min-w-[50px]"
                                    />
                                    <button onClick={() => confirmRemoveGroup(g)} className="p-1 text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20 rounded-lg opacity-0 group-hover:opacity-100 transition-opacity"><X size={14}/></button>
                                </div>
                            ))}
                        </div>
                        <div className="flex gap-2">
                            <input 
                                placeholder="اسم المجموعة (مثال: D)" 
                                value={newGroup} 
                                onChange={e => setNewGroup(e.target.value)}
                                className="flex-1 p-2 bg-white dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-xl text-sm outline-none focus:border-blue-500 dark:focus:border-blue-500 dark:text-white"
                            />
                            <button onClick={addGroup} className="bg-blue-600 text-white px-4 rounded-xl text-sm font-bold hover:bg-blue-700">إضافة</button>
                        </div>
                    </div>

                    {/* قسم أنواع التقييم */}
                    <div className="bg-gray-50 p-5 rounded-2xl border border-gray-200">
                        <h3 className="text-sm font-bold text-gray-700 mb-4 flex items-center gap-2">
                            <ClipboardList size={16}/> أنواع التقييم
                        </h3>
                        <div className="space-y-2 mb-3">
                            {formData.evaluationTypes?.map((t, idx) => (
                                <div key={t.id} draggable onDragStart={(e) => handleEvalTypeDragStart(e, idx)} onDragOver={handleEvalTypeDragOver} onDrop={(e) => handleEvalTypeDrop(e, idx)} className="flex items-center gap-2 bg-white dark:bg-slate-800 p-2 rounded-xl border border-gray-200 dark:border-slate-700 cursor-move hover:border-blue-300 transition-colors group">
                                    <div className="text-gray-400 text-xs">≡</div>
                                    <input 
                                        type="text" 
                                        value={t.name} 
                                        onChange={(e) => {
                                            const newEvalTypes = formData.evaluationTypes.map(x => x.id === t.id ? { ...x, name: e.target.value } : x);
                                            setFormData({ ...formData, evaluationTypes: newEvalTypes });
                                        }}
                                        className="flex-1 bg-transparent outline-none focus:bg-gray-50 dark:focus:bg-slate-700 px-1 rounded text-sm font-bold text-gray-700 dark:text-white"
                                    />
                                    <button onClick={() => confirmRemoveEvalType(t.id)} className="p-1 text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20 rounded-lg opacity-0 group-hover:opacity-100 transition-opacity"><Trash2 size={16}/></button>
                                </div>
                            ))}
                        </div>
                        <div className="flex gap-2">
                            <input 
                                placeholder="نوع جديد (مثال: تسميع شفهي)" 
                                value={newEvalType} 
                                onChange={e => setNewEvalType(e.target.value)}
                                className="flex-1 p-2 bg-white dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-xl text-sm outline-none focus:border-blue-500 dark:focus:border-blue-500 text-gray-900 dark:text-white"
                            />
                            <button onClick={addEvalType} className="bg-blue-600 text-white px-4 rounded-xl text-sm font-bold hover:bg-blue-700">إضافة</button>
                        </div>
                    </div>

                    {/* الأمان */}
                    <div className="border-t pt-6">
                        <h3 className="text-sm font-bold text-gray-500 mb-4">الأمان وكلمات المرور</h3>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div>
                                <label className="text-xs text-gray-400 mb-1 block">PIN المدير</label>
                                <div className="relative">
                                    <input 
                                        type="text" 
                                        value={formData.adminPin || ''} 
                                        onChange={(e) => setFormData({...formData, adminPin: e.target.value})}
                                        className="w-full p-3 bg-gray-50 border border-gray-200 rounded-xl font-bold text-center outline-none focus:border-blue-500"
                                    />
                                    <Lock size={14} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400" />
                                </div>
                            </div>
                            <div>
                                <label className="text-xs text-gray-400 mb-1 block">PIN السكرتارية</label>
                                <div className="relative">
                                    <input 
                                        type="text" 
                                        value={formData.secretaryPin || ''} 
                                        onChange={(e) => setFormData({...formData, secretaryPin: e.target.value})}
                                        className="w-full p-3 bg-gray-50 border border-gray-200 rounded-xl font-bold text-center outline-none focus:border-blue-500"
                                    />
                                    <Lock size={14} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400" />
                                </div>
                            </div>
                        </div>
                    </div>

                    <button 
                        onClick={handleSave} 
                        disabled={saving}
                        className="w-full bg-blue-600 text-white py-4 rounded-xl font-bold shadow-lg hover:bg-blue-700 transition-all disabled:opacity-50"
                    >
                        {saving ? 'جاري الحفظ...' : 'حفظ التغييرات'}
                    </button>
                </div>
            </div>

            <ConfirmDialog 
                isOpen={!!confirmAction} 
                message={confirmAction?.message} 
                onConfirm={confirmAction?.action} 
                onCancel={() => setConfirmAction(null)} 
            />

            {/* إعادة ضبط السنة الدراسية - Export + Archive + Clear */}
            <div className="bg-red-50 dark:bg-rose-900/20 p-4 sm:p-6 rounded-3xl border border-red-200 dark:border-rose-900/40 shadow-sm">
                <h3 className="text-lg font-bold text-rose-700 mb-2">إعادة ضبط السنة الدراسية</h3>
                <p className="text-sm text-rose-600 mb-3">هذا الإجراء سيصدر بيانات الحضور والدرجات والمالية ثم يؤرشفها ويفرغها من سجلات التشغيل. لا يمكن التراجع عنه بسهولة.</p>

                <div className="space-y-3">
                    {!processingReset && (
                        <div className="flex gap-2 items-center">
                            <input placeholder={`اكتب: ${RESET_CONFIRM_WORD}`} value={resetConfirmInput} onChange={e => setResetConfirmInput(e.target.value)} className="flex-1 p-3 bg-white dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-xl outline-none focus:border-rose-400 dark:text-white" />
                            <button disabled={resetConfirmInput !== RESET_CONFIRM_WORD} onClick={() => {
                                console.log('Button clicked');
                                if (resetConfirmInput === RESET_CONFIRM_WORD) {
                                    const confirmed = window.confirm('⚠️ هل متأكد تماماً؟\n\nسيتم حفظ جميع البيانات التاريخية (حضور، درجات، مالية) في الأرشيف وتفريغها من السجلات الحالية.\n\nالطلاب سيبقون مع بيانتهم الأساسية فقط.\n\nهذا الإجراء لا يمكن التراجع عنه بسهولة!');
                                    if (confirmed) {
                                        console.log('User confirmed reset');
                                        setResetConfirmInput('');
                                        performAcademicYearReset();
                                    }
                                }
                            }} className={`px-6 py-3 rounded-xl font-bold whitespace-nowrap transition-all ${resetConfirmInput === RESET_CONFIRM_WORD ? 'bg-rose-600 text-white hover:bg-rose-700 active:scale-95' : 'bg-gray-200 text-gray-600 cursor-not-allowed'}`}>
                                ابدأ الآن
                            </button>
                        </div>
                    )}
                    {processingReset && (
                        <div className="p-3 bg-rose-100 dark:bg-rose-900/30 border border-rose-200 dark:border-rose-800 rounded-xl text-rose-700 dark:text-rose-300 text-sm font-semibold animate-pulse">
                            ⏳ جاري معالجة البيانات... لا تغلق هذه الصفحة
                        </div>
                    )}

                    <div className="text-xs text-gray-600 dark:text-gray-300">
                        <div className="font-bold mb-2">التقدّم: {resetProgress.done} / {resetProgress.total || '؟'}</div>
                        {resetProgress.total > 0 && (
                            <div className="w-full bg-gray-200 dark:bg-slate-700 rounded-full h-2 mb-3 overflow-hidden">
                                <div className="bg-rose-600 h-full transition-all duration-300" style={{ width: `${(resetProgress.done / (resetProgress.total || 1)) * 100}%` }}></div>
                            </div>
                        )}
                        <div className="font-semibold mb-2">سجل العملية:</div>
                        <div className="p-2 bg-white dark:bg-slate-800 border border-gray-100 dark:border-slate-700 rounded-lg max-h-56 overflow-y-auto text-[11px] space-y-1">
                            {resetLog.length === 0 ? <div className="text-gray-400">انتظر بدء العملية...</div> : resetLog.map((ln, idx) => <div key={idx} className="leading-tight text-gray-700 dark:text-gray-300 font-mono">{ln}</div>)}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

// --- نافذة بيانات الطالب ---
const StudentProfileModal = ({ db, appId, student, onClose, showNotification, onEdit, role, settings }) => {
    const [tab, setTab] = useState('summary');
    const [copied, setCopied] = useState(false);
    const [aiAnalysis, setAiAnalysis] = useState('');
    const [analyzing, setAnalyzing] = useState(false);
    const [confirmAction, setConfirmAction] = useState(null);
    const [editingGrade, setEditingGrade] = useState(null);
    const canvasRef = useRef(null);

    const averageScore = useMemo(() => {
        const all = [...(student.quizzes || []), ...(student.exams || [])];
        if (all.length === 0) return 0;
        const sum = all.reduce((acc, curr) => acc + (parseFloat(curr.score) / parseFloat(curr.total)) * 100, 0);
        return Math.round(sum / all.length);
    }, [student]);

    const handleAnalyze = async () => {
      setAnalyzing(true);
      const result = await analyzeStudentPerformance(student);
      setAiAnalysis(result);
      setAnalyzing(false);
    };

    const copyCode = () => {
        const tempInput = document.createElement("input");
        tempInput.value = student.qrCode;
        document.body.appendChild(tempInput);
        tempInput.select();
        document.execCommand("copy");
        document.body.removeChild(tempInput);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
    };

    const confirmDeleteStudent = () => {
        setConfirmAction({
            message: 'هل أنت متأكد من حذف بيانات الطالب نهائياً؟ لا يمكن التراجع عن هذا الإجراء.',
            action: async () => {
                try {
                    await deleteDoc(doc(db, 'artifacts', appId, 'public', 'data', 'students', student.id));
                    showNotification('تم حذف الطالب بنجاح');
                    onClose();
                } catch (e) { showNotification('خطأ في الحذف', 'error'); }
                setConfirmAction(null);
            }
        });
    };

    const confirmDeleteAttendance = (date) => {
        setConfirmAction({
            message: `هل أنت متأكد من حذف سجل الحضور ليوم ${new Date(date).toLocaleDateString('ar-EG')}؟`,
                    action: async () => {
                        try {
                            await updateDoc(doc(db, 'artifacts', appId, 'public', 'data', 'students', student.id), {
                        attendanceLog: arrayRemove(date),
                        centerId: appId
                    });
                    showNotification('تم حذف سجل الحضور');
                } catch (e) { showNotification('خطأ في الحذف', 'error'); }
                setConfirmAction(null);
            }
        });
    };

    const updateStudentGrades = async (newQuizzes, newExams) => {
        try {
            await updateDoc(doc(db, 'artifacts', appId, 'public', 'data', 'students', student.id), {
                quizzes: newQuizzes,
                exams: newExams,
                centerId: appId
            });
            return true;
        } catch (e) {
            console.error(e);
            return false;
        }
    };

    const saveGradeEdit = async () => {
        if (!editingGrade) return;
        if (Number(editingGrade.score) > Number(editingGrade.total)) {
            showNotification('الدرجة أكبر من الدرجة العظمى', 'warning');
            return;
        }

        const isQuiz = editingGrade.type.startsWith('quiz');
        let currentQuizzes = [...(student.quizzes || [])];
        let currentExams = [...(student.exams || [])];
        
        if (isQuiz) {
            currentQuizzes = currentQuizzes.map(q => q.id === editingGrade.id ? editingGrade : q);
        } else {
            currentExams = currentExams.map(e => e.id === editingGrade.id ? editingGrade : e);
        }

        const success = await updateStudentGrades(currentQuizzes, currentExams);
        if (success) {
            showNotification('تم تعديل الدرجة بنجاح');
            setEditingGrade(null);
        } else {
            showNotification('حدث خطأ أثناء التعديل', 'error');
        }
    };

    const confirmDeleteGrade = (gradeObj) => {
        setConfirmAction({
            message: `هل أنت متأكد من حذف درجة "${gradeObj.title}"؟`,
            action: async () => {
                const isQuiz = gradeObj.type.startsWith('quiz');
                let currentQuizzes = [...(student.quizzes || [])];
                let currentExams = [...(student.exams || [])];

                if (isQuiz) {
                    currentQuizzes = currentQuizzes.filter(q => q.id !== gradeObj.id);
                } else {
                    currentExams = currentExams.filter(e => e.id !== gradeObj.id);
                }

                const success = await updateStudentGrades(currentQuizzes, currentExams);
                if (success) showNotification('تم حذف الدرجة');
                else showNotification('خطأ في الحذف', 'error');
                
                setConfirmAction(null);
            }
        });
    };

    const generateIDCard = () => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        const width = 1000;
        const height = 600;
        canvas.width = width;
        canvas.height = height;

        const grd = ctx.createLinearGradient(0, 0, width, height);
        grd.addColorStop(0, "#0f172a"); 
        grd.addColorStop(1, "#1e3a8a"); 
        ctx.fillStyle = grd;
        ctx.fillRect(0, 0, width, height);

        ctx.strokeStyle = "rgba(255, 255, 255, 0.05)";
        ctx.lineWidth = 2;
        for (let i = 0; i < 5; i++) {
            ctx.beginPath();
            ctx.ellipse(width * 0.8, height * 0.5, 100 + i * 40, 50 + i * 20, Math.PI / 4, 0, 2 * Math.PI);
            ctx.stroke();
            ctx.beginPath();
            ctx.ellipse(width * 0.8, height * 0.5, 100 + i * 40, 50 + i * 20, -Math.PI / 4, 0, 2 * Math.PI);
            ctx.stroke();
        }

        ctx.fillStyle = "rgba(255, 255, 255, 0.1)";
        ctx.fillRect(0, 0, width, 140);
        
        ctx.font = "80px Arial";
        ctx.fillStyle = "#ffffff";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("⚛️", 80, 70);

        ctx.textAlign = "right";
        ctx.fillStyle = "#ffffff";
        ctx.font = "bold 45px 'Segoe UI', Arial";
        ctx.fillText("أ/ أحمد بـدر", width - 50, 60);
        
        ctx.fillStyle = "#60a5fa"; // Blue 400
        ctx.font = "30px 'Segoe UI', Arial";
        ctx.fillText("للفيـزيـاء للمرحلة الثانوية", width - 50, 110);

        ctx.textAlign = "right";
        const startX = width - 50;
        let currentY = 220;
        
        ctx.fillStyle = "#94a3b8";
        ctx.font = "bold 24px Arial";
        ctx.fillText("اسم الطالب", startX, currentY);
        
        currentY += 50;
        ctx.fillStyle = "#ffffff";
        ctx.font = "bold 55px Arial";
        ctx.fillText(student.name, startX, currentY);
        
        ctx.beginPath();
        ctx.moveTo(startX, currentY + 20);
        ctx.lineTo(startX - 400, currentY + 20);
        ctx.strokeStyle = "#3b82f6";
        ctx.lineWidth = 4;
        ctx.stroke();

        currentY += 80;

        const col1X = startX;
        const col2X = startX - 300;
        
        ctx.fillStyle = "#94a3b8";
        ctx.font = "bold 24px Arial";
        ctx.fillText("الصف الدراسي", col1X, currentY);
        
        const gradeName = settings.grades?.find(g => g.id === student.grade)?.name || student.grade;
        ctx.fillStyle = "#e2e8f0";
        ctx.font = "bold 32px Arial";
        ctx.fillText(gradeName, col1X, currentY + 40);

        ctx.fillStyle = "#94a3b8";
        ctx.font = "bold 24px Arial";
        ctx.fillText("المجموعة", col2X, currentY);
        
        ctx.fillStyle = "#e2e8f0";
        ctx.font = "bold 32px Arial";
        ctx.fillText(`مجموعة ${student.group}`, col2X, currentY + 40);

        currentY += 120;

        ctx.fillStyle = "#94a3b8";
        ctx.font = "bold 24px Arial";
        ctx.fillText("كود الطالب (ID)", col1X, currentY);

        ctx.fillStyle = "#fbbf24"; 
        ctx.font = "bold 45px monospace";
        ctx.fillText(student.qrCode, col1X, currentY + 50);

        const qrBoxSize = 240;
        const qrBoxX = 50;
        const qrBoxY = height - qrBoxSize - 50;
        
        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        ctx.roundRect(qrBoxX, qrBoxY, qrBoxSize, qrBoxSize, 20);
        ctx.fill();

        const qrImg = new Image();
        qrImg.crossOrigin = "Anonymous";
        qrImg.src = `https://api.qrserver.com/v1/create-qr-code/?size=500x500&color=000000&bgcolor=ffffff&margin=10&data=${student.qrCode}`;
        
        qrImg.onload = () => {
            ctx.drawImage(qrImg, qrBoxX + 10, qrBoxY + 10, qrBoxSize - 20, qrBoxSize - 20);
            
            ctx.fillStyle = "rgba(255, 255, 255, 0.5)";
            ctx.font = "bold 20px Arial";
            ctx.textAlign = "center";
            const currentYear = new Date().getFullYear();
            ctx.fillText(`${currentYear} - ${currentYear + 1}`, qrBoxX + (qrBoxSize/2), qrBoxY + qrBoxSize + 30);

            try {
                const link = document.createElement('a');
                link.download = `ID_${student.name}.png`;
                link.href = canvas.toDataURL();
                link.click();
            } catch(e) {
                alert("تعذر تحميل الصورة.");
            }
        };
    };

    const PerformanceChart = ({ quizzes }) => {
        if (!quizzes || quizzes.length < 2) return null;
        
        const data = quizzes.map(q => (q.score / q.total) * 100);
        const width = 300;
        const height = 100;
        const max = 100;
        const points = data.map((val, i) => {
            const x = (i / (data.length - 1)) * width;
            const y = height - (val / max) * height;
            return `${x},${y}`;
        }).join(' ');

        return (
            <div className="bg-white dark:bg-slate-800 p-4 rounded-2xl border border-gray-100 dark:border-slate-700 mt-4">
                <h4 className="text-xs font-bold text-gray-500 mb-2">تطور المستوى (كويزات)</h4>
                <div className="relative h-[100px] w-full overflow-hidden">
                    <svg className="w-full h-full" viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none">
                        <polyline
                            fill="none"
                            stroke="#3b82f6"
                            strokeWidth="3"
                            points={points}
                            strokeLinecap="round"
                            strokeLinejoin="round"
                        />
                         {data.map((val, i) => {
                             const x = (i / (data.length - 1)) * width;
                             const y = height - (val / max) * height;
                             return <circle key={i} cx={x} cy={y} r="4" className="fill-blue-600 stroke-white stroke-2" />
                         })}
                    </svg>
                </div>
            </div>
        );
    };

    return (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-3 sm:p-4 backdrop-blur-sm" onClick={onClose}>
            <div className="bg-white dark:bg-slate-900 rounded-2xl sm:rounded-[2rem] w-full max-w-[95vw] sm:max-w-2xl max-h-[90vh] sm:max-h-[85vh] overflow-hidden flex flex-col shadow-2xl animate-in zoom-in-95 duration-200" onClick={e => e.stopPropagation()}>
                {/* رأس النافذة */}
                <div className="p-4 sm:p-6 bg-gray-800 dark:bg-slate-900 text-white flex flex-wrap justify-between items-start gap-3 relative overflow-hidden shrink-0">
                    <div className="absolute top-0 right-0 w-64 h-64 bg-blue-600/20 rounded-full blur-3xl -translate-y-1/2 translate-x-1/2 pointer-events-none"></div>
                    <div className="relative z-10 flex gap-3 sm:gap-4 items-center min-w-0">
                        <div className="w-12 h-12 sm:w-16 sm:h-16 bg-white/10 rounded-xl sm:rounded-2xl flex items-center justify-center text-lg sm:text-2xl font-bold border border-white/10 backdrop-blur-md shrink-0">
                            {averageScore}%
                        </div>
                        <div className="min-w-0">
                            <h2 className="font-bold text-lg sm:text-2xl mb-0.5 truncate">{student.name}</h2>
                            <p className="text-white/60 text-xs sm:text-sm flex items-center gap-2 truncate">
                                <QrCode size={12} className="sm:w-3.5 sm:h-3.5 shrink-0"/> كود: {student.qrCode}
                            </p>
                        </div>
                    </div>
                    <div className="flex flex-wrap gap-1.5 sm:gap-2 relative z-10 shrink-0">
                        <button onClick={() => openWhatsApp(student.parentPhone, `تقرير مستوى الطالب ${student.name}: متوسط الدرجات ${averageScore}%`)} className="p-2.5 bg-emerald-500/20 text-emerald-300 rounded-xl hover:bg-emerald-500 hover:text-white transition-all backdrop-blur-md">
                             <MessageCircle size={18}/>
                        </button>
                        <button onClick={onEdit} className="p-2.5 bg-white/10 rounded-xl hover:bg-white/20 transition-all backdrop-blur-md"><Edit size={18}/></button>
                        {role === 'admin' && (
                            <button onClick={confirmDeleteStudent} className="p-2.5 bg-red-500/20 text-red-300 rounded-xl hover:bg-red-500 hover:text-white transition-all backdrop-blur-md"><Trash2 size={18}/></button>
                        )}
                        <button onClick={onClose} className="p-2.5 bg-white/10 rounded-xl hover:bg-white/20 transition-all backdrop-blur-md"><X size={18}/></button>
                    </div>
                </div>

                {/* التبويبات */}
                <div className="flex border-b p-1.5 sm:p-2 gap-1 sm:gap-2 bg-gray-50 shrink-0 overflow-x-auto">
                    {['summary', 'grades', 'history', 'financial'].map(t => (
                        <button 
                            key={t}
                            onClick={() => setTab(t)} 
                            className={`flex-1 min-w-0 py-2.5 sm:py-3 rounded-lg sm:rounded-xl font-bold text-[10px] sm:text-xs md:text-sm transition-all whitespace-nowrap ${tab === t ? 'bg-white text-blue-600 shadow-sm' : 'text-gray-400 hover:bg-gray-200/50'}`}
                        >
                            {t === 'summary' ? 'نظرة عامة' : t === 'grades' ? 'الدرجات' : t === 'history' ? 'الحضور' : 'المالية'}
                        </button>
                    ))}
                </div>

                <div className="flex-1 overflow-y-auto overflow-x-hidden p-4 sm:p-6 bg-white dark:bg-slate-900 relative min-h-0">
                    {tab === 'summary' && (
                        <div className="space-y-6">
                            <div className="flex flex-col md:flex-row gap-6">
                                <div className="flex-1 space-y-4">
                                    <div className="bg-gray-50 p-4 rounded-2xl border">
                                        <h4 className="font-bold text-gray-800 mb-4 flex items-center gap-2"><IdCard size={18} className="text-blue-500"/> البيانات الأساسية</h4>
                                        <div className="space-y-3 text-sm">
                                            <div className="flex justify-between border-b pb-2 border-dashed">
                                                <span className="text-gray-500">الصف الدراسي</span>
                                                <span className="font-bold text-gray-800">
                                                    {settings.grades?.find(g => g.id === student.grade)?.name || student.grade}
                                                </span>
                                            </div>
                                            <div className="flex justify-between border-b pb-2 border-dashed">
                                                <span className="text-gray-500">المجموعة</span>
                                                <span className="font-bold text-gray-800">مجموعة {student.group || 'A'}</span>
                                            </div>
                                            <div className="flex justify-between border-b pb-2 border-dashed">
                                                <span className="text-gray-500">موبايل الطالب</span>
                                                <div className="flex items-center gap-2">
                                                    <span className="font-bold text-gray-800" dir="ltr">{student.phone || '---'}</span>
                                                    {student.phone && <button onClick={() => openWhatsApp(student.phone, 'أهلاً بك.')} className="text-emerald-500 hover:bg-emerald-50 rounded p-1"><MessageCircle size={14}/></button>}
                                                </div>
                                            </div>
                                            <div className="flex justify-between">
                                                <span className="text-gray-500">ولي الأمر</span>
                                                <div className="flex items-center gap-2">
                                                    <span className="font-bold text-gray-800" dir="ltr">{student.parentPhone || '---'}</span>
                                                    {student.parentPhone && <button onClick={() => openWhatsApp(student.parentPhone, 'أهلاً بك.')} className="text-emerald-500 hover:bg-emerald-50 rounded p-1"><MessageCircle size={14}/></button>}
                                                </div>
                                            </div>
                                        </div>
                                    </div>

                                    <button onClick={generateIDCard} className="w-full bg-blue-50 text-blue-700 py-3 rounded-2xl font-bold flex items-center justify-center gap-2 border border-blue-200 hover:bg-blue-100 transition-colors">
                                        <IdCard size={18} /> تحميل كارنيه الطالب
                                    </button>
                                    
                                    <button 
                                        onClick={handleAnalyze} 
                                        disabled={analyzing}
                                        className="w-full bg-violet-600 dark:bg-indigo-600 text-white py-4 rounded-2xl font-bold flex items-center justify-center gap-3 shadow-lg shadow-indigo-200 hover:scale-[1.02] active:scale-95 transition-all disabled:opacity-50"
                                    >
                                        {analyzing ? <Loader2 className="animate-spin" size={20} /> : <Sparkles size={20} className="text-yellow-300" />}
                                        {analyzing ? 'جاري استشارة الذكاء الاصطناعي...' : 'تحليل مستوى الطالب (AI)'}
                                    </button>
                                </div>

                                <div className="flex flex-col items-center justify-center gap-4 p-4 sm:p-6 bg-gray-50 rounded-2xl border shrink-0">
                                    <div className="w-32 h-32 sm:w-40 sm:h-40 bg-white dark:bg-slate-800 p-2 rounded-xl shadow-sm border border-gray-100 dark:border-slate-700">
                                        <img src={`https://api.qrserver.com/v1/create-qr-code/?size=150x150&data=${student.qrCode}`} className="w-full h-full object-contain" alt="QR"/>
                                    </div>
                                    <button onClick={copyCode} className="flex items-center gap-2 text-sm font-bold text-blue-600 bg-blue-50 px-4 py-2 rounded-lg hover:bg-blue-100 transition-colors">
                                        {copied ? <Check size={16}/> : <Copy size={16}/>}
                                        {copied ? 'تم نسخ الكود' : 'نسخ كود QR'}
                                    </button>
                                </div>
                            </div>

                            {/* Canvas خفي لتوليد الكارنيه */}
                            <canvas ref={canvasRef} style={{ display: 'none' }}></canvas>

                            {aiAnalysis && (
                                <div className="relative">
                                    <div className="p-6 bg-violet-50 border border-violet-100 rounded-2xl text-right text-sm text-violet-900 leading-loose animate-in fade-in slide-in-from-bottom-4 shadow-inner">
                                        <div className="flex items-center gap-2 mb-3 text-violet-700 font-bold border-b border-violet-200 pb-2">
                                            <BrainCircuit size={18}/> تقرير الأداء المقترح:
                                        </div>
                                        {aiAnalysis}
                                    </div>
                                    <button 
                                        onClick={() => openWhatsApp(student.parentPhone, aiAnalysis)}
                                        className="absolute bottom-4 left-4 bg-emerald-500 text-white p-2 rounded-xl shadow-lg hover:bg-emerald-600 transition-colors text-xs font-bold flex items-center gap-2"
                                    >
                                        <MessageCircle size={14}/> إرسال للوالد
                                    </button>
                                </div>
                            )}
                        </div>
                    )}

                    {tab === 'grades' && (
                        <div className="space-y-6">
                            <PerformanceChart quizzes={student.quizzes} />

                            <div className="space-y-3">
                                <h4 className="font-bold text-gray-800 text-sm mb-2">سجل الدرجات</h4>
                                {[
                                    ...(student.quizzes || []).map(q => ({...q, type: 'quiz'})), 
                                    ...(student.exams || []).map(e => ({...e, type: 'exam'}))
                                ].sort((a,b) => new Date(b.date).getTime() - new Date(a.date).getTime()).map((g, i) => {
                                    const percentage = Math.round((g.score / g.total) * 100);
                                    let colorClass = percentage >= 85 ? 'text-emerald-600 bg-emerald-50' : percentage >= 50 ? 'text-amber-600 bg-amber-50' : 'text-red-600 bg-red-50';
                                    const typeName = settings.evaluationTypes?.find(t => t.id === g.type)?.name || (g.type === 'quiz' ? 'كويز' : 'امتحان');
                                    
                                    return (
                                        <div key={g.id || i} className="bg-white p-4 rounded-2xl border border-gray-100 flex justify-between items-center group hover:border-blue-300 transition-all">
                                            <div className="flex items-center gap-4">
                                                <div className={`w-10 h-10 rounded-full flex items-center justify-center ${g.type.startsWith('quiz') ? 'bg-blue-100 text-blue-600' : 'bg-purple-100 text-purple-600'}`}>
                                                    {g.type.startsWith('quiz') ? 'Q' : 'E'}
                                                </div>
                                                <div>
                                                    <p className="font-bold text-gray-800">{g.title} <span className="text-[10px] text-gray-400">({typeName})</span></p>
                                                    <p className="text-gray-400 text-xs">{new Date(g.date).toLocaleDateString('ar-EG')}</p>
                                                </div>
                                            </div>
                                            <div className="flex items-center gap-2">
                                                <div className={`font-bold px-4 py-1 rounded-lg text-sm ${colorClass}`}>
                                                    {g.score} <span className="text-[10px] opacity-70">/ {g.total}</span>
                                                </div>
                                                <button 
                                                    onClick={() => setEditingGrade({...g})} 
                                                    className="text-gray-300 hover:text-blue-500 transition-colors p-2 hover:bg-blue-50 rounded-lg"
                                                    title="تعديل الدرجة"
                                                >
                                                    <Edit size={16}/>
                                                </button>
                                                <button 
                                                    onClick={(e) => {
                                                        e.stopPropagation();
                                                        confirmDeleteGrade(g);
                                                    }} 
                                                    className="text-gray-300 hover:text-red-500 transition-colors p-2 hover:bg-red-50 rounded-lg"
                                                    title="حذف الدرجة"
                                                >
                                                    <Trash2 size={16}/>
                                                </button>
                                            </div>
                                        </div>
                                    );
                                })}
                                {(!student.quizzes?.length && !student.exams?.length) && (
                                    <div className="text-center py-10 text-gray-400">لا توجد درجات مسجلة</div>
                                )}
                            </div>
                        </div>
                    )}

                    {tab === 'history' && (
                        <div className="space-y-3">
                            {student.attendanceLog?.slice().reverse().map((date, i) => (
                                <div key={i} className="bg-white p-4 rounded-2xl border border-gray-100 text-sm flex justify-between items-center hover:bg-gray-50 transition-colors">
                                    <div className="flex items-center gap-3">
                                        <div className="w-2 h-10 bg-emerald-500 rounded-full"></div>
                                        <span className="text-gray-700 font-bold text-base">{new Date(date).toLocaleDateString('ar-EG', {weekday: 'long', day: 'numeric', month: 'long'})}</span>
                                    </div>
                                    <div className="flex items-center gap-3">
                                        <span className="text-emerald-600 font-bold bg-emerald-50 px-3 py-1 rounded-lg text-xs">حاضر</span>
                                        <button onClick={() => confirmDeleteAttendance(date)} className="text-gray-300 hover:text-red-500 transition-colors p-2"><X size={16}/></button>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}

                    {tab === 'financial' && (
                        <div className="space-y-4">
                            <div className="bg-blue-50 p-4 rounded-2xl text-blue-800 text-sm">
                                <p className="font-bold mb-1">رسوم الصف الحالي:</p>
                                <p>{settings.gradeFees[student.grade] || 150} ج.م / شهرياً</p>
                            </div>
                            <h4 className="font-bold text-gray-800 text-sm mt-4 mb-2">سجل المدفوعات السابق</h4>
                             {student.paymentHistory?.slice().reverse().map((pay, i) => (
                                <div key={i} className="bg-white p-4 rounded-2xl border border-gray-100 flex justify-between items-center">
                                    <div className="flex items-center gap-3">
                                        <div className="w-10 h-10 bg-emerald-100 rounded-full flex items-center justify-center text-emerald-600">
                                            <DollarSign size={20} />
                                        </div>
                                        <div>
                                            <p className="font-bold text-gray-800">سداد شهر {pay.month}</p>
                                            <p className="text-xs text-gray-400">{new Date(pay.timestamp).toLocaleDateString('ar-EG')}</p>
                                        </div>
                                    </div>
                                    <span className="font-bold text-emerald-600">{pay.amount || (settings.gradeFees[student.grade] || 150)} ج.م</span>
                                </div>
                            ))}
                            {!student.paymentHistory?.length && <p className="text-center text-gray-400 py-4">لا يوجد سجل مدفوعات</p>}
                        </div>
                    )}
                </div>

                {/* نافذة تعديل الدرجة */}
                {editingGrade && (
                    <div className="absolute inset-0 bg-white/95 z-20 flex flex-col items-center justify-center p-4 sm:p-6 animate-in fade-in overflow-y-auto">
                         <h3 className="font-bold text-lg sm:text-xl mb-4 text-gray-800">تعديل الدرجة</h3>
                         <div className="w-full max-w-xs space-y-4 px-2">
                            <div>
                                <label className="text-xs font-bold text-gray-500 block mb-1">عنوان الاختبار</label>
                                <input 
                                    value={editingGrade.title} 
                                    onChange={e => setEditingGrade({...editingGrade, title: e.target.value})}
                                    className="w-full p-3 bg-gray-50 border rounded-xl"
                                />
                            </div>
                            <div className="flex gap-2">
                                <div>
                                    <label className="text-xs font-bold text-gray-500 block mb-1">الدرجة</label>
                                    <input 
                                        type="number"
                                        value={editingGrade.score} 
                                        onChange={e => setEditingGrade({...editingGrade, score: e.target.value})}
                                        className="w-full p-3 bg-gray-50 border rounded-xl text-center font-bold"
                                    />
                                </div>
                                <div>
                                    <label className="text-xs font-bold text-gray-500 block mb-1">من</label>
                                    <input 
                                        type="number"
                                        value={editingGrade.total} 
                                        onChange={e => setEditingGrade({...editingGrade, total: e.target.value})}
                                        className="w-full p-3 bg-gray-50 border rounded-xl text-center font-bold"
                                    />
                                </div>
                            </div>
                            <div className="flex gap-2 pt-2">
                                <button onClick={saveGradeEdit} className="flex-1 bg-blue-600 text-white py-3 rounded-xl font-bold hover:bg-blue-700">حفظ</button>
                                <button onClick={() => setEditingGrade(null)} className="flex-1 bg-gray-100 text-gray-600 py-3 rounded-xl font-bold hover:bg-gray-200">إلغاء</button>
                            </div>
                         </div>
                    </div>
                )}
            </div>
            
            <ConfirmDialog 
                isOpen={!!confirmAction} 
                message={confirmAction?.message} 
                onConfirm={confirmAction?.action} 
                onCancel={() => setConfirmAction(null)} 
            />
        </div>
    )
}

const StudentForm = ({ db, appId, onClose, showNotification, editingStudent, settings, isSubscriptionActive }) => {
  const [formData, setFormData] = useState({ 
      name: '', 
      grade: settings.grades?.[0]?.id || '1', 
      group: settings.groups?.[0] || 'A',
      phone: '', 
      parentPhone: '' 
  });

  useEffect(() => {
    if (editingStudent) {
        setFormData({
            name: editingStudent.name || '',
            grade: editingStudent.grade || settings.grades?.[0]?.id || '1',
            group: editingStudent.group || settings.groups?.[0] || 'A',
            phone: editingStudent.phone || '',
            parentPhone: editingStudent.parentPhone || ''
        });
    }
  }, [editingStudent, settings.grades, settings.groups]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!isSubscriptionActive && !editingStudent) {
      showNotification('اشتراكك انتهى - يرجى تجديد الاشتراك لإضافة طلاب جدد', 'error');
      return;
    }
    try {
      if (editingStudent) {
                    await updateDoc(doc(db, 'artifacts', appId, 'public', 'data', 'students', editingStudent.id), {
                            ...formData,
                            centerId: appId
                    });
          showNotification('تم تحديث بيانات الطالب');
      } else {
          const qrCode = (Math.floor(100000 + Math.random() * 900000)).toString();
          await addDoc(collection(db, 'artifacts', appId, 'public', 'data', 'students'), {
                        ...formData, 
            qrCode, 
            attendanceLog: [], 
            quizzes: [], 
            exams: [], 
            lastPaymentMonth: '', 
                        createdAt: serverTimestamp(),
                        centerId: appId
          });
          showNotification('تم إضافة الطالب بنجاح');
      }
      onClose();
    } catch (err) { showNotification('خطأ في العملية', 'error'); }
  };

  return (
    <div className="fixed inset-0 bg-black/60 z-[120] flex items-center justify-center p-3 sm:p-4 backdrop-blur-sm animate-in fade-in overflow-y-auto">
      <div className="bg-white rounded-2xl sm:rounded-[2rem] w-full max-w-md max-h-[95vh] overflow-y-auto my-4 p-4 sm:p-6 md:p-8 shadow-2xl animate-in zoom-in-95 duration-200">
        <h3 className="font-bold text-xl sm:text-2xl mb-4 sm:mb-6 text-gray-800 border-r-4 border-blue-600 pr-4">{editingStudent ? 'تعديل بيانات' : 'إضافة طالب جديد'}</h3>
        <form onSubmit={handleSubmit} className="space-y-4 sm:space-y-5">
          <div>
              <label className="text-xs text-gray-500 font-bold mb-2 block mr-1">اسم الطالب رباعي</label>
              <input required placeholder="الاسم بالكامل" value={formData.name} onChange={e => setFormData({...formData, name: e.target.value})} className="w-full p-3 sm:p-4 bg-gray-50 border border-gray-200 rounded-xl sm:rounded-2xl outline-none focus:border-blue-500 focus:bg-white transition-all" />
          </div>
          
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                  <label className="text-xs text-gray-500 font-bold mb-2 block mr-1">الصف الدراسي</label>
                  <select value={formData.grade} onChange={e => setFormData({...formData, grade: e.target.value})} className="w-full p-3 sm:p-4 bg-gray-50 border border-gray-200 rounded-xl sm:rounded-2xl outline-none font-bold focus:border-blue-500 cursor-pointer">
                    {settings.grades?.map(g => (
                        <option key={g.id} value={g.id}>{g.name}</option>
                    ))}
                  </select>
              </div>
              <div>
                  <label className="text-xs text-gray-500 font-bold mb-2 block mr-1">المجموعة</label>
                  <select value={formData.group} onChange={e => setFormData({...formData, group: e.target.value})} className="w-full p-3 sm:p-4 bg-blue-50 border-blue-100 text-blue-700 border rounded-xl sm:rounded-2xl outline-none font-bold focus:border-blue-500 cursor-pointer">
                    {settings.groups?.map(g => (
                        <option key={g} value={g}>{g}</option>
                    ))}
                  </select>
              </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                  <label className="text-xs text-gray-500 font-bold mb-2 block mr-1">موبايل الطالب</label>
                  <input placeholder="01xxxxxxxxx" value={formData.phone} onChange={e => setFormData({...formData, phone: e.target.value})} className="w-full p-3 sm:p-4 bg-gray-50 border border-gray-200 rounded-xl sm:rounded-2xl outline-none focus:border-blue-500 focus:bg-white transition-all" dir="ltr" />
              </div>
              <div>
                  <label className="text-xs text-gray-500 font-bold mb-2 block mr-1">ولي الأمر</label>
                  <input placeholder="01xxxxxxxxx" value={formData.parentPhone} onChange={e => setFormData({...formData, parentPhone: e.target.value})} className="w-full p-3 sm:p-4 bg-gray-50 border border-gray-200 rounded-xl sm:rounded-2xl outline-none focus:border-blue-500 focus:bg-white transition-all" dir="ltr" />
              </div>
          </div>

          <div className="flex flex-col-reverse sm:flex-row gap-3 pt-4 sm:pt-6">
              <button type="submit" className="flex-[2] bg-blue-600 text-white py-4 rounded-2xl font-bold shadow-lg shadow-blue-200 hover:bg-blue-700 active:scale-95 transition-all">
                {editingStudent ? 'حفظ التعديلات' : 'إضافة إلى القائمة'}
              </button>
              <button type="button" onClick={onClose} className="flex-1 bg-gray-100 text-gray-600 rounded-2xl font-bold hover:bg-gray-200 transition-colors">إلغاء</button>
          </div>
        </form>
      </div>
    </div>
  );
};