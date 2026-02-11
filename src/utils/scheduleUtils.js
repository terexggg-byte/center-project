/**
 * Advanced Schedule Management Utilities
 * توفر أدوات قوية وشاملة لإدارة الجداول
 */

// ===== Time & Date Utilities =====

export const timeToMinutes = (time) => {
  const [h, m] = (time || '00:00').split(':').map(Number);
  return h * 60 + m;
};

export const minutesToTime = (minutes) => {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
};

export const getDuration = (startTime, endTime) => {
  return timeToMinutes(endTime) - timeToMinutes(startTime);
};

export const formatTime12H = (time) => {
  const [h, m] = (time || '00:00').split(':').map(Number);
  const period = h >= 12 ? 'مساءً' : 'صباحاً';
  const h12 = h % 12 || 12;
  return `${String(h12).padStart(2, '0')}:${String(m).padStart(2, '0')} ${period}`;
};

export const formatTime24H = (time) => {
  return time || '00:00';
};

// ===== Conflict Detection =====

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

  return !(end1 <= start2 || start1 >= end2);
};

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

export const findConflictsForSchedule = (schedule, allSchedules, excludeId = null) => {
  return allSchedules.filter(s => {
    if (excludeId && s.id === excludeId) return false;
    return hasTimeConflict(schedule, s);
  });
};

// ===== Validation =====

export const validateSchedule = (schedule) => {
  const errors = [];

  if (!schedule.grade) errors.push('الصف مطلوب');
  if (!schedule.group) errors.push('المجموعة مطلوبة');
  if (!schedule.start) errors.push('وقت البداية مطلوب');
  if (!schedule.end) errors.push('وقت النهاية مطلوب');

  if (schedule.start && schedule.end) {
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

export const calculateScheduleStats = (schedules, students = []) => {
  const stats = {
    total: schedules.length,
    byDay: {},
    byGrade: {},
    byGradeGroup: {},
    conflicts: [],
    coverage: {},
    peak: { day: null, count: 0 },
    averageStudentsPerSchedule: 0,
    occupancyRate: 0
  };

  schedules.forEach(s => {
    // By day
    if (!stats.byDay[s.day]) stats.byDay[s.day] = 0;
    stats.byDay[s.day]++;

    // By grade
    if (!stats.byGrade[s.grade]) stats.byGrade[s.grade] = 0;
    stats.byGrade[s.grade]++;

    // By grade-group
    const key = `${s.grade}-${s.group}`;
    if (!stats.byGradeGroup[key]) stats.byGradeGroup[key] = [];
    stats.byGradeGroup[key].push(s);

    // Check conflicts
    const conflictingSchedules = findConflictsForSchedule(s, schedules.filter(x => x.id !== s.id));
    if (conflictingSchedules.length > 0) {
      stats.conflicts.push({ schedule: s, conflicts: conflictingSchedules });
    }

    // Coverage
    if (!stats.coverage[s.grade]) stats.coverage[s.grade] = new Set();
    stats.coverage[s.grade].add(s.group);
  });

  // Peak day
  Object.entries(stats.byDay).forEach(([day, count]) => {
    if (count > stats.peak.count) {
      stats.peak = { day: Number(day), count };
    }
  });

  // Student statistics
  const totalStudents = students.length;
  const totalCapacity = Object.values(stats.byGradeGroup)
    .reduce((sum, groupSchedules) => {
      return sum + groupSchedules.reduce((s, sch) => s + (sch.maxStudents || 0), 0);
    }, 0);

  stats.averageStudentsPerSchedule = schedules.length > 0 ? totalStudents / schedules.length : 0;
  stats.occupancyRate = totalCapacity > 0 ? (totalStudents / totalCapacity) * 100 : 0;

  return stats;
};

// ===== Schedule Analysis =====

export const getSchedulesByDay = (schedules, day) => {
  return schedules.filter(s => s.day === day).sort((a, b) => a.start.localeCompare(b.start));
};

export const getSchedulesByGrade = (schedules, grade) => {
  return schedules.filter(s => s.grade === grade);
};

export const getSchedulesByGradeAndGroup = (schedules, grade, group) => {
  return schedules.filter(s => s.grade === grade && s.group === group);
};

export const findPeakHours = (schedules) => {
  const hourCount = {};
  
  schedules.forEach(s => {
    const startHour = parseInt(s.start.split(':')[0]);
    for (let h = startHour; h < parseInt(s.end.split(':')[0]); h++) {
      hourCount[h] = (hourCount[h] || 0) + 1;
    }
  });

  return Object.entries(hourCount)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([hour, count]) => ({ hour: parseInt(hour), count }));
};

export const findGapsInSchedule = (schedules, grade, group, day) => {
  const daySchedules = getSchedulesByGradeAndGroup(schedules, grade, group)
    .filter(s => s.day === day)
    .sort((a, b) => a.start.localeCompare(b.start));

  const gaps = [];
  const workStart = 8 * 60; // 8:00 AM
  const workEnd = 20 * 60; // 8:00 PM

  let currentTime = workStart;

  daySchedules.forEach(s => {
    const schedStart = timeToMinutes(s.start);
    if (currentTime < schedStart) {
      gaps.push({
        start: minutesToTime(currentTime),
        end: minutesToTime(schedStart),
        duration: schedStart - currentTime
      });
    }
    currentTime = Math.max(currentTime, timeToMinutes(s.end));
  });

  if (currentTime < workEnd) {
    gaps.push({
      start: minutesToTime(currentTime),
      end: minutesToTime(workEnd),
      duration: workEnd - currentTime
    });
  }

  return gaps;
};

// ===== Export & Import Utilities =====

export const exportSchedulesToJSON = (schedules, weekdays) => {
  return JSON.stringify(
    schedules.map(s => ({
      ...s,
      dayName: weekdays.find(w => w.id === s.day)?.name,
      formattedStart: formatTime12H(s.start),
      formattedEnd: formatTime12H(s.end)
    })),
    null,
    2
  );
};

export const exportSchedulesToCSV = (schedules, weekdays, grades) => {
  const headers = ['الصف', 'المجموعة', 'اليوم', 'البداية', 'النهاية', 'المدرس', 'الغرفة', 'الملاحظات'];
  const rows = schedules.map(s => [
    grades?.find(g => g.id === s.grade)?.name || s.grade,
    s.group,
    weekdays.find(w => w.id === s.day)?.name || s.day,
    formatTime12H(s.start),
    formatTime12H(s.end),
    s.instructorName || '',
    s.room || '',
    (s.notes || '').replace(/"/g, '""')
  ]);

  const csv = [
    headers,
    ...rows.map(row => row.map(cell => `"${cell}"`).join(','))
  ].join('\n');

  return csv;
};

// ===== Scheduling Suggestions =====

export const suggestNextSlot = (schedules, grade, group, day, minDuration = 60) => {
  const daySchedules = getSchedulesByGradeAndGroup(schedules, grade, group)
    .filter(s => s.day === day)
    .sort((a, b) => a.start.localeCompare(b.start));

  const gaps = findGapsInSchedule(schedules, grade, group, day);
  
  for (const gap of gaps) {
    if (gap.duration >= minDuration) {
      return {
        start: gap.start,
        end: minutesToTime(timeToMinutes(gap.start) + minDuration),
        available: true
      };
    }
  }

  return { available: false, message: 'لا توجد فجوات متاحة' };
};

export const calculateScheduleLoad = (schedules, grade, group) => {
  const groupSchedules = getSchedulesByGradeAndGroup(schedules, grade, group);
  const totalMinutes = groupSchedules.reduce((sum, s) => {
    return sum + getDuration(s.start, s.end);
  }, 0);

  return {
    totalSchedules: groupSchedules.length,
    totalHours: totalMinutes / 60,
    averageSessionDuration: groupSchedules.length > 0 ? totalMinutes / groupSchedules.length / 60 : 0,
    schedulesByDay: {}
  };
};

// ===== Utility Functions =====

export const isScheduleOverloaded = (schedules, grade, group, maxHoursPerWeek = 40) => {
  const load = calculateScheduleLoad(schedules, grade, group);
  return load.totalHours > maxHoursPerWeek;
};

export const getScheduleHealth = (schedules) => {
  const conflicts = findAllConflicts(schedules);
  const totalSchedules = schedules.length;
  const conflictPercentage = totalSchedules > 0 ? (conflicts.length / totalSchedules) * 100 : 0;

  if (conflictPercentage === 0) return { status: 'excellent', message: 'جداول خالية من التضاربات' };
  if (conflictPercentage < 5) return { status: 'good', message: 'جداول بحالة جيدة' };
  if (conflictPercentage < 15) return { status: 'warning', message: 'توجد بعض التضاربات' };
  return { status: 'critical', message: 'توجد تضاربات كثيرة' };
};

export const sortSchedules = (schedules, sortBy = 'day') => {
  const sorted = [...schedules];
  switch (sortBy) {
    case 'day':
      return sorted.sort((a, b) => a.day - b.day || a.start.localeCompare(b.start));
    case 'time':
      return sorted.sort((a, b) => a.start.localeCompare(b.start) || a.day - b.day);
    case 'grade':
      return sorted.sort((a, b) => String(a.grade).localeCompare(String(b.grade)) || a.day - b.day);
    case 'group':
      return sorted.sort((a, b) => String(a.group).localeCompare(String(b.group)) || a.day - b.day);
    default:
      return sorted;
  }
};

export const filterSchedules = (schedules, filters) => {
  return schedules.filter(s => {
    if (filters.grade && s.grade !== filters.grade) return false;
    if (filters.group && s.group !== filters.group) return false;
    if (filters.day !== undefined && s.day !== filters.day) return false;
    if (filters.instructorName && !s.instructorName?.includes(filters.instructorName)) return false;
    if (filters.room && s.room !== filters.room) return false;
    return true;
  });
};
