'use client';

import React, { useMemo, useState } from 'react';
import { StudyPlanPills } from './study-plan-pills';
import { RecommendedActivities } from './recommended-activities';
import { TeacherSchedulePanel, type TeacherDashScheduleItem } from './teacher-schedule-panel';

interface TeacherStudyAndScheduleProps {
  today: string;
  weekDates: Array<{ dayOfWeek: number; date: string; label: string }>;
  weeklySchedule: TeacherDashScheduleItem[];
  totalTeachingHours: number;
  teachingMinutesByDate: Record<string, number>;
  overdueCount: number;
  totalTopics: number;
  coveredTopics: number;
}

export function TeacherStudyAndSchedule({
  today,
  weekDates = [],
  weeklySchedule = [],
  totalTeachingHours = 0,
  teachingMinutesByDate = {},
  overdueCount,
  totalTopics,
  coveredTopics,
}: TeacherStudyAndScheduleProps) {
  const safeWeekDates = Array.isArray(weekDates) ? weekDates : [];
  const safeWeeklySchedule = Array.isArray(weeklySchedule) ? weeklySchedule : [];
  const defaultDate = safeWeekDates.some((w) => w.date === today)
    ? today
    : safeWeekDates[0]?.date || today;
  const [selectedDate, setSelectedDate] = useState(defaultDate);

  const selectedWeekDay = safeWeekDates.find((w) => w.date === selectedDate);
  const selectedDayLabel = selectedWeekDay?.label || 'Selected Day';

  const dayItems = useMemo(() => {
    const dow = selectedWeekDay?.dayOfWeek;
    return safeWeeklySchedule.filter(
      (item) => item.specific_date === selectedDate || (!item.specific_date && item.day_of_week === dow)
    );
  }, [safeWeeklySchedule, selectedDate, selectedWeekDay]);

  const dayTeachingMinutes = teachingMinutesByDate[selectedDate] || 0;

  return (
    <>
      <StudyPlanPills
        teacherDaySchedule={dayItems}
        selectedDayLabel={selectedDayLabel}
        selectedDate={selectedDate}
        today={today}
      />

      <RecommendedActivities
        overdueCount={overdueCount}
        totalTopics={totalTopics}
        coveredTopics={coveredTopics}
      />

      <TeacherSchedulePanel
        weekDates={weekDates}
        selectedDate={selectedDate}
        onSelectDate={setSelectedDate}
        dayItems={dayItems}
        dayTeachingMinutes={dayTeachingMinutes}
        totalTeachingHours={totalTeachingHours}
      />
    </>
  );
}
