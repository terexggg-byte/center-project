/**
 * Advanced Schedule Management Utilities
 * توفر أدوات قوية وشاملة لإدارة الجداول
 */

// ===== Time & Date Utilities =====

/**
 * تحويل الوقت إلى دقائق (للمقارنات)
 */
export const timeToMinutes = (time) => {
  const [h, m] = (time || '00:00').split(':').map(Number);
  return h * 60 + m;
};

/**
 * تحويل الدقائق إلى صيغة HH:MM
 */
export const minutesToTime = (minutes) => {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
};

/**
 * حساب المدة بين وقتين (بالدقائق)
 */
export const getDuration = (startTime, endTime) => {
  return timeToMinutes(endTime) - timeToMinutes(startTime);
};

/**
 * تنسيق الوقت إلى صيغة 12 ساعة
 */
export const formatTime12H = (time) => {
  const [h, m] = (time || '00:00').split(':').map(Number);
  const period = h >= 12 ? 'مساءً' : 'صباحاً';
  const h12 = h % 12 || 12;
  return `${String(h12).padStart(2, '0')}:${String(m).padStart(2, '0')} ${period}`;
};

/**
 * تنسيق الوقت إلى صيغة 24 ساعة
 */
export const formatTime24H = (time) => {
  return time || '00:00';
};

// ===== Conflict Detection =====

/**
 * التحقق من التضارب بين جدولين
 */
export const hasTimeConflict = (schedule1, schedule2) => {
  if (schedule1.day !== schedule2.day || 
      schedule1.grade !== schedule2.grade || 
      schedule1.group !== schedule2.group) {
    return false;
  }

  const start1 = timeToMinutes(schedule1.start);
  const end1 = timeToMinutes(schedule1.end);
  const start2 = timeToMinutes(schedule2.start);
  const end2 = timeToMinutes(schedule2.end);

  // لا تضارب إذا كان أحدهما ينتهي قبل أن يبدأ الآخر
  return !(end1 <= start2 || start1 >= end2);
};

/**
 * العثور على جميع التضاربات في قائمة جداول
 */
export const findAllConflicts = (schedules) => {
  const conflicts = [];
  
  for (let i = 0; i < schedules.length; i++) {
    for (let j = i + 1; j < schedules.length; j++) {
      if (hasTimeConflict(schedules[i], schedules[j])) {
        conflicts.push({
          schedule1: schedules[i],
          schedule2: schedules[j],
          severity: 'high'
        });
      }
    }
  }

  return conflicts;
};

/**
 * التحقق من تضارب جدول واحد مع باقي الجداول
 */
export const findConflictsForSchedule = (schedule, allSchedules, excludeId = null) => {
  return allSchedules.filter(s => {
    if (excludeId && s.id === excludeId) return false;
    return hasTimeConflict(schedule, s);
  });
};

// ===== Validation =====

/**
 * التحقق من صحة جدول
 */
export const validateSchedule = (schedule) => {
  const errors = [];

  if (!schedule.grade) errors.push('الصف مطلوب');
  if (!schedule.group) errors.push('المجموعة مطلوبة');
  if (!schedule.start) errors.push('وقت البداية مطلوب');
  if (!schedule.end) errors.push('وقت النهاية مطلوب');

  const start = timeToMinutes(schedule.start);
  const end = timeToMinutes(schedule.end);

  if (start >= end) {
    errors.push('وقت البداية يجب أن يكون قبل وقت النهاية');
  }

  const duration = end - start;
  if (duration < 15) {
    errors.push('المدة يجب أن تكون على الأقل 15 دقيقة');
  }

  if (duration > 480) {
    errors.push('المدة يجب ألا تتجاوز 8 ساعات');
  }

  if (schedule.maxStudents && schedule.maxStudents < 1) {
    errors.push('الحد الأقصى للطلاب يجب أن يكون رقم موجب');
  }

  return {
    isValid: errors.length === 0,
    errors
  };
};

// ===== Statistics & Analytics =====

/**
 * حساب إحصائيات شاملة عن الجداول
 */
export const calculateScheduleStats = (schedules, students = []) => {
  const stats = {
    total: schedules.length,
    byDay: {},
    byGrade: {},
    byGradeGroup: {},
    byTime: {},
    conflicts: [],
    coverage: {},
    peakDay: null,
    peakCount: 0,
    totalDuration: 0,
    averageDuration: 0,
    studentsPerSchedule: {}
  };

  if (schedules.length === 0) return stats;

  // حسب اليوم
  const weekDays = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
  weekDays.forEach((day, idx) => {
    stats.byDay[idx] = schedules.filter(s => s.day === idx).length;
  });

  // حسب الصف والمجموعة
  schedules.forEach(s => {
    const key = `${s.grade}-${s.group}`;
    if (!stats.byGradeGroup[key]) {
      stats.byGradeGroup[key] = [];
    }
    stats.byGradeGroup[key].push(s);

    // عدد الطلاب
    const studentCount = students.filter(st => 
      String(st.grade) === String(s.grade) && 
      String(st.group) === String(s.group)
    ).length;
    stats.studentsPerSchedule[s.id] = studentCount;

    // المدة
    const duration = getDuration(s.start, s.end);
    stats.totalDuration += duration;

    // Coverage
    if (!stats.coverage[s.grade]) {
      stats.coverage[s.grade] = new Set();
    }
    stats.coverage[s.grade].add(s.group);
  });

  // الحد الأقصى
  Object.entries(stats.byDay).forEach(([day, count]) => {
    if (count > stats.peakCount) {
      stats.peakCount = count;
      stats.peakDay = parseInt(day);
    }
  });

  // المتوسط
  stats.averageDuration = stats.totalDuration / schedules.length;

  // البحث عن التضاربات
  stats.conflicts = findAllConflicts(schedules);

  return stats;
};

// ===== Scheduling Algorithms =====

/**
 * اقتراح الجداول الحرة ليوم معين
 */
export const findFreeSlots = (schedules, day, duration = 90, startTime = 480) => {
  const daySchedules = schedules
    .filter(s => s.day === day)
    .map(s => ({
      start: timeToMinutes(s.start),
      end: timeToMinutes(s.end)
    }))
    .sort((a, b) => a.start - b.start);

  const slots = [];
  let currentTime = startTime;

  daySchedules.forEach(schedule => {
    const gapDuration = schedule.start - currentTime;
    if (gapDuration >= duration) {
      slots.push({
        start: minutesToTime(currentTime),
        end: minutesToTime(currentTime + duration)
      });
    }
    currentTime = schedule.end;
  });

  // الفترة المتبقية
  const endOfDay = 24 * 60; // منتصف الليل
  if (endOfDay - currentTime >= duration) {
    slots.push({
      start: minutesToTime(currentTime),
      end: minutesToTime(currentTime + duration)
    });
  }

  return slots;
};

/**
 * تجميع الجداول حسب معيار معين
 */
export const groupSchedules = (schedules, groupBy = 'day') => {
  const grouped = {};

  schedules.forEach(s => {
    let key;
    switch (groupBy) {
      case 'day':
        key = s.day;
        break;
      case 'grade':
        key = s.grade;
        break;
      case 'gradeGroup':
        key = `${s.grade}-${s.group}`;
        break;
      case 'time':
        key = s.start;
        break;
      default:
        key = s.id;
    }

    if (!grouped[key]) grouped[key] = [];
    grouped[key].push(s);
  });

  return grouped;
};

/**
 * فرز الجداول حسب معيار
 */
export const sortSchedules = (schedules, sortBy = 'day') => {
  const copy = [...schedules];

  switch (sortBy) {
    case 'day':
      return copy.sort((a, b) => {
        const dayDiff = a.day - b.day;
        if (dayDiff !== 0) return dayDiff;
        return a.start.localeCompare(b.start);
      });

    case 'time':
      return copy.sort((a, b) => a.start.localeCompare(b.start));

    case 'grade':
      return copy.sort((a, b) => {
        const gradeDiff = String(a.grade).localeCompare(String(b.grade));
        if (gradeDiff !== 0) return gradeDiff;
        return a.group.localeCompare(b.group);
      });

    case 'duration':
      return copy.sort((a, b) => {
        const durationA = getDuration(a.start, a.end);
        const durationB = getDuration(b.start, b.end);
        return durationB - durationA;
      });

    default:
      return copy;
  }
};

// ===== Export/Import =====

/**
 * تصدير الجداول إلى CSV
 */
export const exportToCSV = (schedules, settings = {}) => {
  const grades = settings.grades || [];
  const getGradeName = (gradeId) => grades.find(g => g.id === gradeId)?.name || gradeId;

  const weekDays = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
  const getDayName = (dayId) => weekDays[dayId] || dayId;

  const headers = ['الصف', 'المجموعة', 'اليوم', 'البداية', 'النهاية', 'المدة', 'الملاحظات', 'الحد الأقصى'];
  
  const rows = schedules.map(s => [
    getGradeName(s.grade),
    s.group,
    getDayName(s.day),
    formatTime12H(s.start),
    formatTime12H(s.end),
    `${getDuration(s.start, s.end)} دقيقة`,
    `"${s.notes || ''}"`,
    s.maxStudents || '-'
  ]);

  const csv = [
    headers.join(','),
    ...rows.map(row => row.join(','))
  ].join('\n');

  return csv;
};

/**
 * حفظ CSV
 */
export const downloadCSV = (csv, filename = 'جداول.csv') => {
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = filename;
  link.click();
};

/**
 * تصدير إلى JSON
 */
export const exportToJSON = (schedules) => {
  return JSON.stringify(schedules, null, 2);
};

/**
 * حفظ JSON
 */
export const downloadJSON = (data, filename = 'جداول.json') => {
  const json = typeof data === 'string' ? data : JSON.stringify(data, null, 2);
  const blob = new Blob([json], { type: 'application/json' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = filename;
  link.click();
};

// ===== Notifications =====

/**
 * توليد تنبيهات بناءً على الجداول
 */
export const generateScheduleAlerts = (schedules, students = []) => {
  const alerts = [];

  // التحقق من التضاربات
  const conflicts = findAllConflicts(schedules);
  if (conflicts.length > 0) {
    alerts.push({
      type: 'conflict',
      severity: 'high',
      message: `وجدنا ${conflicts.length} جداول متضاربة`,
      details: conflicts
    });
  }

  // التحقق من الفصول بدون جداول
  const scheduledGradeGroups = new Set();
  schedules.forEach(s => {
    scheduledGradeGroups.add(`${s.grade}-${s.group}`);
  });

  const allGradeGroups = new Set();
  students.forEach(s => {
    allGradeGroups.add(`${s.grade}-${s.group}`);
  });

  const unscheduledGroups = Array.from(allGradeGroups).filter(
    g => !scheduledGradeGroups.has(g)
  );

  if (unscheduledGroups.length > 0) {
    alerts.push({
      type: 'unscheduled',
      severity: 'warning',
      message: `${unscheduledGroups.length} فصل/مجموعة بدون جداول`,
      details: unscheduledGroups
    });
  }

  return alerts;
};

// ===== Batch Operations =====

/**
 * تطبيق نمط متكرر على جداول متعددة
 */
export const applyPatternToSchedules = (baseSchedule, pattern) => {
  const results = [];

  if (pattern.type === 'repeatDays') {
    pattern.days.forEach(day => {
      results.push({
        ...baseSchedule,
        day,
        id: `new-${Date.now()}-${day}`
      });
    });
  } else if (pattern.type === 'repeatGrades') {
    pattern.grades.forEach(grade => {
      results.push({
        ...baseSchedule,
        grade,
        id: `new-${Date.now()}-${grade}`
      });
    });
  } else if (pattern.type === 'repeatGroups') {
    pattern.groups.forEach(group => {
      results.push({
        ...baseSchedule,
        group,
        id: `new-${Date.now()}-${group}`
      });
    });
  }

  return results;
};

// ===== Performance Optimization =====

/**
 * البحث السريع عن جدول
 */
export const quickSearchSchedules = (schedules, query) => {
  const q = query.toLowerCase();
  return schedules.filter(s => 
    String(s.grade).toLowerCase().includes(q) ||
    String(s.group).toLowerCase().includes(q) ||
    s.start.includes(query) ||
    s.end.includes(query)
  );
};

/**
 * تصفية الجداول حسب معايير متعددة
 */
export const filterSchedules = (schedules, criteria = {}) => {
  return schedules.filter(s => {
    if (criteria.grade && s.grade !== criteria.grade) return false;
    if (criteria.group && s.group !== criteria.group) return false;
    if (criteria.day !== undefined && s.day !== criteria.day) return false;
    if (criteria.startTime && timeToMinutes(s.start) < timeToMinutes(criteria.startTime)) return false;
    if (criteria.endTime && timeToMinutes(s.end) > timeToMinutes(criteria.endTime)) return false;
    return true;
  });
};

export default {
  timeToMinutes,
  minutesToTime,
  getDuration,
  formatTime12H,
  formatTime24H,
  hasTimeConflict,
  findAllConflicts,
  findConflictsForSchedule,
  validateSchedule,
  calculateScheduleStats,
  findFreeSlots,
  groupSchedules,
  sortSchedules,
  exportToCSV,
  downloadCSV,
  exportToJSON,
  downloadJSON,
  generateScheduleAlerts,
  applyPatternToSchedules,
  quickSearchSchedules,
  filterSchedules
};
