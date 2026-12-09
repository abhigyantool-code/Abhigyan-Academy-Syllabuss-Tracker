'use client';

import React from 'react';
import { Calendar, Clock } from 'lucide-react';

export interface TeacherDashScheduleItem {
  id: string;
  day_of_week: number;
  specific_date: string;
  date: string;
  course_code: string;
  batch: string;
  subject_name: string;
  topic_name: string;
  start_time: string;
  end_time: string;
  durationMinutes: number;
  isCompleted: boolean;
}

interface TeacherSchedulePanelProps {
  weekDates: Array<{ dayOfWeek: number; date: string; label: string }>;
  selectedDate: string;
  onSelectDate: (date: string) => void;
  dayItems: TeacherDashScheduleItem[];
  dayTeachingMinutes: number;
  totalTeachingHours: number;
}

export function TeacherSchedulePanel({
  weekDates,
  selectedDate,
  onSelectDate,
  dayItems,
  dayTeachingMinutes,
  totalTeachingHours,
}: TeacherSchedulePanelProps) {
  const dayHours = Number((dayTeachingMinutes / 60).toFixed(1));
  const completedCount = dayItems.filter((i) => i.isCompleted).length;

  return (
    <section className="rounded-[24px] p-5 bg-[var(--surface-card)] border border-[var(--border-subtle)] shadow-[var(--shadow-card)] space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-bold text-[var(--text-primary)] flex items-center gap-2">
            <Calendar className="w-4 h-4 text-[var(--icon-color)]" />
            <span>My Class Schedule</span>
          </h2>
          <p className="text-xs text-[var(--text-muted)]">
            {dayItems.length} scheduled &bull; {completedCount} completed &bull; {dayItems.length - completedCount} pending
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
          <span className="bg-[var(--surface-muted)] border border-[var(--border-subtle)] px-3 py-1.5 rounded-full flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 text-[var(--icon-color)]" />
            Day Time: <strong>{dayHours}h</strong>
          </span>
          <span className="bg-[var(--surface-muted)] border border-[var(--border-subtle)] px-3 py-1.5 rounded-full">
            Total: <strong>{totalTeachingHours}h</strong>
          </span>
        </div>
      </div>

      {/* Shared Day Selector: Monday to Saturday (Current Week IST) */}
      <div className="flex flex-wrap items-center gap-1.5">
        {weekDates.map((w) => (
          <button
            key={w.date}
            type="button"
            onClick={() => onSelectDate(w.date)}
            className={`px-3 py-1.5 rounded-full text-xs font-semibold transition-all ${
              selectedDate === w.date
                ? 'bg-[var(--text-primary)] text-[var(--surface-shell)]'
                : 'bg-[var(--surface-muted)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            {w.label.slice(0, 3)} ({w.date.slice(5)})
          </button>
        ))}
      </div>

      {dayItems.length === 0 ? (
        <p className="text-xs text-[var(--text-muted)] py-2">
          No classes assigned for this day.
        </p>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {dayItems.map((item) => (
            <div
              key={item.id}
              className="p-3.5 rounded-2xl bg-[var(--surface-muted)] border border-[var(--border-subtle)] flex items-start justify-between gap-2"
            >
              <div>
                <div className="text-xs font-bold text-[var(--text-primary)]">{item.subject_name}</div>
                <div className="text-[11px] font-mono text-[var(--text-secondary)] mt-0.5">
                  {item.course_code} {item.batch ? `(${item.batch})` : ''} &bull; {item.start_time || '--:--'} - {item.end_time || '--:--'}
                </div>
                {item.topic_name && (
                  <div className="text-[11px] text-[var(--text-muted)] mt-0.5">{item.topic_name}</div>
                )}
              </div>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border ${
                  item.isCompleted
                    ? 'bg-[var(--status-green-bg)] text-[var(--status-green)] border-[var(--status-green-border)]'
                    : 'bg-[var(--status-yellow-bg)] text-[var(--status-yellow)] border-[var(--status-yellow-border)]'
                }`}
              >
                {item.isCompleted ? 'Completed' : 'Pending'}
              </span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
