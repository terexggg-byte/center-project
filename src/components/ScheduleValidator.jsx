import React, { useEffect, useState, useMemo } from 'react';
import { collection, onSnapshot } from 'firebase/firestore';
import { AlertCircle, CheckCircle, Info, TrendingDown, TrendingUp, Zap } from 'lucide-react';
import {
  findAllConflicts,
  getScheduleHealth,
  calculateScheduleLoad,
  findPeakHours,
  isScheduleOverloaded,
  getSchedulesByDay,
  getSchedulesByGrade,
  formatTime12H
} from '../utils/scheduleUtils';

const WEEKDAYS = [
  { id: 0, name: 'الأحد' },
  { id: 1, name: 'الاثنين' },
  { id: 2, name: 'الثلاثاء' },
  { id: 3, name: 'الأربعاء' },
  { id: 4, name: 'الخميس' },
  { id: 5, name: 'الجمعة' },
  { id: 6, name: 'السبت' }
];

export default function ScheduleValidator({ db, appId, students = [], settings = {} }) {
  const [schedules, setSchedules] = useState([]);
  const [validation, setValidation] = useState(null);
  const [selectedDay, setSelectedDay] = useState(null);
  const [expandedConflict, setExpandedConflict] = useState(null);
  const [isLoading, setIsLoading] = useState(true);

  // Load schedules
  useEffect(() => {
    if (!appId || !db) return;

    const schedulesCollection = collection(db, 'artifacts', appId, 'public', 'data', 'schedules');
    const unsubscribe = onSnapshot(
      schedulesCollection,
      (snapshot) => {
        try {
          const schedulesData = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
          setSchedules(schedulesData);
          setIsLoading(false);
        } catch (error) {
          console.error('Error loading schedules:', error);
          setIsLoading(false);
        }
      },
      (error) => {
        console.error('Error:', error);
        setIsLoading(false);
      }
    );

    return () => unsubscribe();
  }, [db, appId]);

  // Perform validation
  const validation_results = useMemo(() => {
    if (schedules.length === 0) return null;

    const conflicts = findAllConflicts(schedules);
    const health = getScheduleHealth(schedules);
    const peakHours = findPeakHours(schedules);

    const grades = settings.grades || [];
    const groupLoadData = {};

    // Calculate load for each grade-group combination
    Object.values(settings.groups || []).forEach(group => {
      grades.forEach(grade => {
        const key = `${grade.id}-${group}`;
        const load = calculateScheduleLoad(schedules, grade.id, group);
        const isOverloaded = isScheduleOverloaded(schedules, grade.id, group);
        groupLoadData[key] = { load, isOverloaded, grade: grade.name, group };
      });
    });

    // Analyze coverage
    const gradeCoverage = {};
    grades.forEach(grade => {
      const gradeSchedules = getSchedulesByGrade(schedules, grade.id);
      gradeCoverage[grade.id] = {
        name: grade.name,
        totalSchedules: gradeSchedules.length,
        groups: new Set(gradeSchedules.map(s => s.group)).size
      };
    });

    // Day-wise analysis
    const dayAnalysis = {};
    WEEKDAYS.forEach(day => {
      const daySchedules = getSchedulesByDay(schedules, day.id);
      dayAnalysis[day.id] = {
        name: day.name,
        count: daySchedules.length,
        schedules: daySchedules
      };
    });

    // Find critical issues
    const criticalIssues = [];

    // Check for overloaded groups
    Object.entries(groupLoadData).forEach(([key, data]) => {
      if (data.isOverloaded) {
        criticalIssues.push({
          type: 'overload',
          severity: 'high',
          message: `${data.grade} - ${data.group}: يزيد العبء الدراسي عن 40 ساعة/أسبوع (${data.load.totalHours.toFixed(1)} ساعة)`,
          data
        });
      }
    });

    // Check for conflicts
    if (conflicts.length > 0) {
      criticalIssues.push({
        type: 'conflicts',
        severity: 'critical',
        message: `وجود ${conflicts.length} تضارب في الجداول`,
        conflicts
      });
    }

    return {
      conflicts,
      health,
      peakHours,
      groupLoadData,
      gradeCoverage,
      dayAnalysis,
      criticalIssues,
      totalSchedules: schedules.length,
      averagePerDay: schedules.length / 7
    };
  }, [schedules, settings]);

  useEffect(() => {
    setValidation(validation_results);
  }, [validation_results]);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center p-8">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto mb-4"></div>
          <p className="text-slate-600 dark:text-slate-400">جاري تحميل بيانات التحقق...</p>
        </div>
      </div>
    );
  }

  if (!validation) {
    return (
      <div className="p-6 text-center text-slate-500 dark:text-slate-400">
        <Info size={48} className="mx-auto mb-4 opacity-50" />
        <p className="text-lg">لا توجد جداول لتحليلها حتى الآن</p>
      </div>
    );
  }

  const getHealthColor = () => {
    switch (validation.health.status) {
      case 'excellent': return 'from-green-50 to-green-100 dark:from-green-900/20 dark:to-green-900/30 border-green-200 dark:border-green-800';
      case 'good': return 'from-blue-50 to-blue-100 dark:from-blue-900/20 dark:to-blue-900/30 border-blue-200 dark:border-blue-800';
      case 'warning': return 'from-yellow-50 to-yellow-100 dark:from-yellow-900/20 dark:to-yellow-900/30 border-yellow-200 dark:border-yellow-800';
      case 'critical': return 'from-red-50 to-red-100 dark:from-red-900/20 dark:to-red-900/30 border-red-200 dark:border-red-800';
      default: return 'from-slate-50 to-slate-100 dark:from-slate-900/20 dark:to-slate-900/30 border-slate-200 dark:border-slate-800';
    }
  };

  const getHealthIcon = () => {
    switch (validation.health.status) {
      case 'excellent':
      case 'good':
        return <CheckCircle className="text-green-600 dark:text-green-400" size={24} />;
      case 'warning':
        return <AlertCircle className="text-yellow-600 dark:text-yellow-400" size={24} />;
      case 'critical':
        return <AlertCircle className="text-red-600 dark:text-red-400" size={24} />;
      default:
        return <Info className="text-blue-600 dark:text-blue-400" size={24} />;
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-slate-100 dark:from-slate-900 dark:to-slate-800 p-4 md:p-6">
      <div className="max-w-7xl mx-auto space-y-6">
        
        {/* Header */}
        <div className="flex items-center justify-between">
          <h1 className="text-3xl font-bold text-slate-900 dark:text-white">
            🔍 فحص صحة الجداول
          </h1>
        </div>

        {/* Health Status Card */}
        <div className={`bg-gradient-to-br ${getHealthColor()} border-2 p-6 rounded-lg`}>
          <div className="flex items-start gap-4">
            <div className="flex-shrink-0">
              {getHealthIcon()}
            </div>
            <div className="flex-1">
              <h2 className="text-xl font-bold text-slate-900 dark:text-white mb-2">
                حالة الجداول
              </h2>
              <p className="text-lg font-semibold text-slate-700 dark:text-slate-300">
                {validation.health.message}
              </p>
              <div className="mt-4 grid grid-cols-2 md:grid-cols-4 gap-4">
                <div>
                  <p className="text-xs opacity-75">إجمالي الجداول</p>
                  <p className="text-2xl font-bold">{validation.totalSchedules}</p>
                </div>
                <div>
                  <p className="text-xs opacity-75">متوسط يومي</p>
                  <p className="text-2xl font-bold">{validation.averagePerDay.toFixed(1)}</p>
                </div>
                <div>
                  <p className="text-xs opacity-75">تضاربات</p>
                  <p className="text-2xl font-bold text-red-600 dark:text-red-400">
                    {validation.conflicts.length}
                  </p>
                </div>
                <div>
                  <p className="text-xs opacity-75">ساعات ذروة</p>
                  <p className="text-2xl font-bold">{validation.peakHours[0]?.hour || 0}:00</p>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Critical Issues */}
        {validation.criticalIssues.length > 0 && (
          <div className="bg-red-50 dark:bg-red-900/20 border-l-4 border-red-500 p-4 rounded-lg">
            <h3 className="font-bold text-red-700 dark:text-red-300 mb-3 flex items-center gap-2">
              <AlertCircle size={20} />
              🚨 قضايا حرجة ({validation.criticalIssues.length})
            </h3>
            <div className="space-y-2">
              {validation.criticalIssues.map((issue, idx) => (
                <div key={idx} className="bg-white dark:bg-slate-800 p-3 rounded border-l-4 border-red-500">
                  <p className="font-semibold text-red-700 dark:text-red-300">{issue.message}</p>
                  {issue.type === 'conflicts' && issue.conflicts.length > 0 && (
                    <div className="mt-2 text-sm text-red-600 dark:text-red-400">
                      <p>الجداول المتضاربة ({Math.min(3, issue.conflicts.length)}):</p>
                      {issue.conflicts.slice(0, 3).map((conf, i) => (
                        <p key={i} className="ml-4">
                          • {WEEKDAYS.find(d => d.id === conf.schedule1.day)?.name} من {formatTime12H(conf.schedule1.start)} إلى {formatTime12H(conf.schedule1.end)}
                        </p>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Peak Hours Analysis */}
        <div className="bg-white dark:bg-slate-800 rounded-lg shadow-md p-6">
          <h2 className="text-lg font-bold mb-4 text-slate-900 dark:text-white flex items-center gap-2">
            <Zap size={20} className="text-yellow-600" />
            ساعات الذروة
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
            {validation.peakHours.map((hour, idx) => (
              <div key={idx} className="bg-gradient-to-br from-yellow-50 to-orange-50 dark:from-yellow-900/20 dark:to-orange-900/20 p-4 rounded-lg border-2 border-yellow-200 dark:border-yellow-800">
                <p className="text-sm text-yellow-700 dark:text-yellow-400">الساعة {hour.hour}</p>
                <p className="text-2xl font-bold text-yellow-900 dark:text-yellow-100">{hour.count}</p>
                <p className="text-xs text-yellow-600 dark:text-yellow-400 mt-2">جدول نشط</p>
              </div>
            ))}
          </div>
        </div>

        {/* Daily Distribution */}
        <div className="bg-white dark:bg-slate-800 rounded-lg shadow-md p-6">
          <h2 className="text-lg font-bold mb-4 text-slate-900 dark:text-white">توزيع الجداول اليومي</h2>
          <div className="grid grid-cols-1 md:grid-cols-7 gap-3">
            {WEEKDAYS.map(day => (
              <button
                key={day.id}
                onClick={() => setSelectedDay(selectedDay === day.id ? null : day.id)}
                className={`p-4 rounded-lg border-2 transition cursor-pointer ${
                  selectedDay === day.id
                    ? 'bg-blue-100 dark:bg-blue-900/30 border-blue-500'
                    : 'bg-slate-50 dark:bg-slate-700 border-slate-200 dark:border-slate-600 hover:border-blue-400'
                }`}
              >
                <p className="font-bold text-slate-900 dark:text-white mb-2">{day.name}</p>
                <p className="text-2xl font-bold text-blue-600">{validation.dayAnalysis[day.id].count}</p>
              </button>
            ))}
          </div>

          {selectedDay !== null && (
            <div className="mt-4 p-4 bg-blue-50 dark:bg-blue-900/20 rounded-lg border-l-4 border-blue-500">
              <h3 className="font-bold text-blue-900 dark:text-blue-100 mb-3">
                جداول {WEEKDAYS.find(d => d.id === selectedDay)?.name}
              </h3>
              <div className="space-y-2 max-h-96 overflow-y-auto">
                {validation.dayAnalysis[selectedDay].schedules.map((s, idx) => (
                  <div key={idx} className="bg-white dark:bg-slate-800 p-3 rounded">
                    <div className="flex justify-between items-start">
                      <div>
                        <p className="font-semibold text-slate-900 dark:text-white">
                          {settings.grades?.find(g => g.id === s.grade)?.name} - {s.group}
                        </p>
                        <p className="text-sm text-slate-600 dark:text-slate-400">
                          {formatTime12H(s.start)} - {formatTime12H(s.end)}
                        </p>
                        {s.instructorName && (
                          <p className="text-sm text-slate-600 dark:text-slate-400">👤 {s.instructorName}</p>
                        )}
                      </div>
                      {s.subject && (
                        <span className="text-xs bg-blue-100 dark:bg-blue-900 text-blue-700 dark:text-blue-300 px-2 py-1 rounded">
                          {s.subject}
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Grade Coverage */}
        <div className="bg-white dark:bg-slate-800 rounded-lg shadow-md p-6">
          <h2 className="text-lg font-bold mb-4 text-slate-900 dark:text-white">تغطية الصفوف</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {Object.entries(validation.gradeCoverage).map(([gradeId, coverage]) => (
              <div key={gradeId} className="bg-gradient-to-br from-green-50 to-teal-50 dark:from-green-900/20 dark:to-teal-900/20 p-4 rounded-lg border-2 border-green-200 dark:border-green-800">
                <h3 className="font-bold text-green-900 dark:text-green-100 mb-2">{coverage.name}</h3>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <p className="text-sm text-green-700 dark:text-green-400">الجداول</p>
                    <p className="text-2xl font-bold text-green-600 dark:text-green-300">{coverage.totalSchedules}</p>
                  </div>
                  <div>
                    <p className="text-sm text-green-700 dark:text-green-400">المجموعات</p>
                    <p className="text-2xl font-bold text-green-600 dark:text-green-300">{coverage.groups}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Load Analysis */}
        <div className="bg-white dark:bg-slate-800 rounded-lg shadow-md p-6">
          <h2 className="text-lg font-bold mb-4 text-slate-900 dark:text-white flex items-center gap-2">
            <TrendingUp size={20} className="text-purple-600" />
            تحليل العبء الدراسي
          </h2>
          <div className="space-y-3 max-h-96 overflow-y-auto">
            {Object.entries(validation.groupLoadData).map(([key, data]) => (
              <div
                key={key}
                className={`p-4 rounded-lg border-2 ${
                  data.isOverloaded
                    ? 'bg-orange-50 dark:bg-orange-900/20 border-orange-200 dark:border-orange-800'
                    : 'bg-green-50 dark:bg-green-900/20 border-green-200 dark:border-green-800'
                }`}
              >
                <div className="flex items-center justify-between">
                  <div className="flex-1">
                    <p className="font-bold text-slate-900 dark:text-white">
                      {data.grade} - {data.group}
                    </p>
                    <p className="text-sm text-slate-600 dark:text-slate-400">
                      {data.load.totalSchedules} جدول • {data.load.totalHours.toFixed(1)} ساعة/أسبوع
                    </p>
                  </div>
                  <div className="text-right">
                    {data.isOverloaded ? (
                      <TrendingDown size={24} className="text-orange-600 dark:text-orange-400" />
                    ) : (
                      <CheckCircle size={24} className="text-green-600 dark:text-green-400" />
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Conflicts Detail */}
        {validation.conflicts.length > 0 && (
          <div className="bg-white dark:bg-slate-800 rounded-lg shadow-md p-6">
            <h2 className="text-lg font-bold mb-4 text-slate-900 dark:text-white text-red-600">
              تفاصيل التضاربات ({validation.conflicts.length})
            </h2>
            <div className="space-y-3">
              {validation.conflicts.map((conflict, idx) => (
                <div
                  key={idx}
                  className="bg-red-50 dark:bg-red-900/20 p-4 rounded-lg border-2 border-red-200 dark:border-red-800 cursor-pointer hover:bg-red-100 dark:hover:bg-red-900/30 transition"
                  onClick={() => setExpandedConflict(expandedConflict === idx ? null : idx)}
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="font-bold text-red-900 dark:text-red-100">
                        تضارب #{idx + 1}
                      </p>
                      <p className="text-sm text-red-700 dark:text-red-300">
                        {WEEKDAYS.find(d => d.id === conflict.schedule1.day)?.name} • {formatTime12H(conflict.schedule1.start)} - {formatTime12H(conflict.schedule1.end)}
                      </p>
                    </div>
                    <span className="text-red-500">{expandedConflict === idx ? '▼' : '▶'}</span>
                  </div>

                  {expandedConflict === idx && (
                    <div className="mt-4 pt-4 border-t-2 border-red-200 dark:border-red-800 space-y-3">
                      <div className="bg-white dark:bg-slate-800 p-3 rounded">
                        <p className="font-semibold text-slate-900 dark:text-white mb-2">الجدول الأول</p>
                        <p>الصف: {settings.grades?.find(g => g.id === conflict.schedule1.grade)?.name}</p>
                        <p>المجموعة: {conflict.schedule1.group}</p>
                        <p>الوقت: {formatTime12H(conflict.schedule1.start)} - {formatTime12H(conflict.schedule1.end)}</p>
                      </div>
                      <div className="bg-white dark:bg-slate-800 p-3 rounded">
                        <p className="font-semibold text-slate-900 dark:text-white mb-2">الجدول الثاني</p>
                        <p>الصف: {settings.grades?.find(g => g.id === conflict.schedule2.grade)?.name}</p>
                        <p>المجموعة: {conflict.schedule2.group}</p>
                        <p>الوقت: {formatTime12H(conflict.schedule2.start)} - {formatTime12H(conflict.schedule2.end)}</p>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
