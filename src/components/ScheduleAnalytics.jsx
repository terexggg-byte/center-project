import React, { useMemo, useState } from 'react';
import { BarChart3, TrendingUp, AlertTriangle, Users, Clock, Zap } from 'lucide-react';
import * as scheduleUtils from '../utils/scheduleUtils';

/**
 * مكون ScheduleAnalytics
 * تحليل متقدم وإحصائيات الجداول
 */
export default function ScheduleAnalytics({ schedules, students = [], settings = {} }) {
  const [analyticsTab, setAnalyticsTab] = useState('overview');

  // Calculate statistics
  const stats = useMemo(() => {
    return scheduleUtils.calculateScheduleStats(schedules, students);
  }, [schedules, students]);

  // Generate alerts
  const alerts = useMemo(() => {
    return scheduleUtils.generateScheduleAlerts(schedules, students);
  }, [schedules, students]);

  // Find free slots for each day
  const freeSlots = useMemo(() => {
    const weekDays = [0, 1, 2, 3, 4, 5, 6];
    const slots = {};
    weekDays.forEach(day => {
      slots[day] = scheduleUtils.findFreeSlots(schedules, day, 90);
    });
    return slots;
  }, [schedules]);

  const weekDays = [
    { id: 0, name: 'الأحد' },
    { id: 1, name: 'الاثنين' },
    { id: 2, name: 'الثلاثاء' },
    { id: 3, name: 'الأربعاء' },
    { id: 4, name: 'الخميس' },
    { id: 5, name: 'الجمعة' },
    { id: 6, name: 'السبت' }
  ];

  const getGradeName = (gradeId) => {
    return settings.grades?.find(g => g.id === gradeId)?.name || gradeId;
  };

  const getDayName = (dayId) => {
    return weekDays.find(w => w.id === dayId)?.name || dayId;
  };

  // Calculate coverage percentage
  const getCoveragePercentage = () => {
    const allSchedules = schedules.length;
    const week = 7;
    const potential = allSchedules * week;
    return Math.round((allSchedules / potential) * 100) || 0;
  };

  // Find most used time slot
  const getMostUsedTimeSlot = () => {
    const timeSlots = {};
    schedules.forEach(s => {
      const hour = s.start.split(':')[0];
      timeSlots[hour] = (timeSlots[hour] || 0) + 1;
    });

    let maxHour = null;
    let maxCount = 0;
    Object.entries(timeSlots).forEach(([hour, count]) => {
      if (count > maxCount) {
        maxCount = count;
        maxHour = hour;
      }
    });

    return { hour: maxHour, count: maxCount };
  };

  const mostUsedSlot = useMemo(() => getMostUsedTimeSlot(), [schedules]);

  return (
    <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-gray-200 dark:border-slate-700 space-y-4">
      {/* Header */}
      <div className="flex items-center gap-2">
        <BarChart3 className="text-purple-600" size={24} />
        <h3 className="font-bold text-lg">تحليل الجداول</h3>
      </div>

      {/* Alerts */}
      {alerts.length > 0 && (
        <div className="space-y-2">
          {alerts.map((alert, idx) => (
            <div
              key={idx}
              className={`p-3 rounded-lg border flex items-start gap-2 ${
                alert.severity === 'high'
                  ? 'bg-red-50 dark:bg-red-900/20 border-red-200 dark:border-red-800'
                  : 'bg-yellow-50 dark:bg-yellow-900/20 border-yellow-200 dark:border-yellow-800'
              }`}
            >
              <AlertTriangle
                size={18}
                className={alert.severity === 'high' ? 'text-red-600' : 'text-yellow-600'}
              />
              <div className="text-sm">
                <strong className={alert.severity === 'high' ? 'text-red-700 dark:text-red-300' : 'text-yellow-700 dark:text-yellow-300'}>
                  {alert.message}
                </strong>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Tabs */}
      <div className="flex gap-2 border-b border-gray-200 dark:border-slate-700 overflow-x-auto">
        {[
          { id: 'overview', label: 'نظرة عامة' },
          { id: 'byDay', label: 'حسب اليوم' },
          { id: 'freeSlots', label: 'الفترات الحرة' },
          { id: 'students', label: 'الطلاب' }
        ].map(tab => (
          <button
            key={tab.id}
            onClick={() => setAnalyticsTab(tab.id)}
            className={`px-3 py-2 font-semibold text-sm whitespace-nowrap border-b-2 transition-colors ${
              analyticsTab === tab.id
                ? 'border-blue-600 text-blue-600 dark:text-blue-400'
                : 'border-transparent text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Overview Tab */}
      {analyticsTab === 'overview' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="bg-gradient-to-br from-blue-50 to-blue-100 dark:from-blue-900/20 dark:to-blue-900/30 p-4 rounded-lg">
              <div className="flex items-center gap-2 mb-2">
                <Clock size={18} className="text-blue-600" />
                <span className="text-sm font-semibold text-blue-900 dark:text-blue-300">المدة الإجمالية</span>
              </div>
              <div className="text-2xl font-bold text-blue-900 dark:text-blue-100">
                {Math.floor(stats.totalDuration / 60)}h {stats.totalDuration % 60}m
              </div>
              <div className="text-xs text-blue-700 dark:text-blue-400 mt-1">
                متوسط: {Math.floor(stats.averageDuration)} دقيقة لكل جدول
              </div>
            </div>

            <div className="bg-gradient-to-br from-green-50 to-green-100 dark:from-green-900/20 dark:to-green-900/30 p-4 rounded-lg">
              <div className="flex items-center gap-2 mb-2">
                <TrendingUp size={18} className="text-green-600" />
                <span className="text-sm font-semibold text-green-900 dark:text-green-300">التغطية</span>
              </div>
              <div className="text-2xl font-bold text-green-900 dark:text-green-100">
                {getCoveragePercentage()}%
              </div>
              <div className="text-xs text-green-700 dark:text-green-400 mt-1">
                {Object.keys(stats.byGradeGroup || {}).length} فصل/مجموعة
              </div>
            </div>

            <div className="bg-gradient-to-br from-purple-50 to-purple-100 dark:from-purple-900/20 dark:to-purple-900/30 p-4 rounded-lg">
              <div className="flex items-center gap-2 mb-2">
                <Zap size={18} className="text-purple-600" />
                <span className="text-sm font-semibold text-purple-900 dark:text-purple-300">الذروة</span>
              </div>
              <div className="text-2xl font-bold text-purple-900 dark:text-purple-100">
                {getDayName(stats.peakDay)} ({stats.peakCount})
              </div>
              <div className="text-xs text-purple-700 dark:text-purple-400 mt-1">
                أكثر يوم مكتظ
              </div>
            </div>

            <div className="bg-gradient-to-br from-orange-50 to-orange-100 dark:from-orange-900/20 dark:to-orange-900/30 p-4 rounded-lg">
              <div className="flex items-center gap-2 mb-2">
                <Clock size={18} className="text-orange-600" />
                <span className="text-sm font-semibold text-orange-900 dark:text-orange-300">الفترة الأكثر استخداماً</span>
              </div>
              <div className="text-2xl font-bold text-orange-900 dark:text-orange-100">
                {mostUsedSlot.hour ? scheduleUtils.formatTime12H(`${mostUsedSlot.hour}:00`) : '--'} ({mostUsedSlot.count})
              </div>
              <div className="text-xs text-orange-700 dark:text-orange-400 mt-1">
                عدد الجداول في هذه الساعة
              </div>
            </div>
          </div>
        </div>
      )}

      {/* By Day Tab */}
      {analyticsTab === 'byDay' && (
        <div className="space-y-3">
          {weekDays.map(day => (
            <div key={day.id} className="bg-gray-50 dark:bg-slate-800 p-3 rounded-lg">
              <div className="flex items-center justify-between mb-2">
                <span className="font-semibold text-gray-900 dark:text-white">{day.name}</span>
                <span className="text-sm font-bold bg-blue-100 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300 px-2 py-1 rounded">
                  {stats.byDay[day.id] || 0} جداول
                </span>
              </div>
              <div className="w-full bg-gray-200 dark:bg-slate-700 rounded-full h-2 overflow-hidden">
                <div
                  className="bg-gradient-to-r from-blue-400 to-blue-600 h-full transition-all"
                  style={{
                    width: `${Math.max(((stats.byDay[day.id] || 0) / (stats.peakCount || 1)) * 100, 5)}%`
                  }}
                />
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Free Slots Tab */}
      {analyticsTab === 'freeSlots' && (
        <div className="space-y-3">
          {weekDays.map(day => (
            <div key={day.id} className="bg-gray-50 dark:bg-slate-800 p-3 rounded-lg">
              <h5 className="font-semibold text-gray-900 dark:text-white mb-2">{day.name}</h5>
              {(freeSlots[day.id] || []).length === 0 ? (
                <p className="text-sm text-gray-500 dark:text-gray-400">لا توجد فترات حرة مدتها 90 دقيقة</p>
              ) : (
                <div className="space-y-1">
                  {(freeSlots[day.id] || []).map((slot, idx) => (
                    <div key={idx} className="text-sm text-blue-600 dark:text-blue-400">
                      ✓ {scheduleUtils.formatTime12H(slot.start)} - {scheduleUtils.formatTime12H(slot.end)}
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Students Tab */}
      {analyticsTab === 'students' && (
        <div className="space-y-3">
          {Object.entries(stats.byGradeGroup || {}).map(([key, scheduleList]) => {
            const [gradeId, group] = key.split('-');
            const studentCount = students.filter(
              s => String(s.grade) === String(gradeId) && String(s.group) === String(group)
            ).length;
            const maxCapacity = scheduleList.reduce((max, s) => max + (s.maxStudents || 0), 0);

            return (
              <div key={key} className="bg-gray-50 dark:bg-slate-800 p-3 rounded-lg">
                <div className="flex items-center justify-between mb-2">
                  <span className="font-semibold text-gray-900 dark:text-white">
                    {getGradeName(gradeId)} - {group}
                  </span>
                  <span className="text-sm font-bold bg-green-100 dark:bg-green-900/40 text-green-700 dark:text-green-300 px-2 py-1 rounded flex items-center gap-1">
                    <Users size={14} />
                    {studentCount}
                  </span>
                </div>
                <div className="text-xs text-gray-600 dark:text-gray-400">
                  <span>{scheduleList.length} جدول</span>
                  {maxCapacity > 0 && (
                    <span className="ml-2">
                      السعة: {maxCapacity} طالب
                      {studentCount > maxCapacity && (
                        <span className="text-red-600 dark:text-red-400 ml-1">⚠️ تجاوز السعة</span>
                      )}
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
