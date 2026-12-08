import {
  ActivityLog,
  AppNotification,
  ClassAnnouncement,
  Exam,
  Goal,
  NotificationPreferences,
  Subject,
  StudyPreferences,
  Task,
  TimetableSlot
} from '../types';

// ============================================================
// Empty Defaults (start from scratch)
// ============================================================

export const INITIAL_SUBJECTS: Subject[] = [];

export const INITIAL_TASKS: Task[] = [];

export const INITIAL_ANNOUNCEMENTS: ClassAnnouncement[] = [];

export const INITIAL_NOTIFICATIONS: AppNotification[] = [];

export const INITIAL_ACTIVITY: ActivityLog[] = [];

export function getInitialExams(): Exam[] {
  return [];
}

export function getInitialGoals(): Goal[] {
  return [];
}

export const INITIAL_TIMETABLE_SLOTS: TimetableSlot[] = [];

// ============================================================
// Notification Preferences
// ============================================================

export const INITIAL_NOTIFICATION_PREFERENCES: NotificationPreferences = {
  deadline7Days: true,
  deadline3Days: true,
  deadline1Day: true,
  deadline12Hours: true,
  deadline6Hours: true,
  deadline1Hour: true,
  deadline30Minutes: true,
  groupNewTask: true,
  groupTaskCompleted: true,
  groupTaskReassigned: false,
  groupComment: true,
  groupDeadlineChanged: true,
  examReminders: true,
  revisionReminders: true,
  deliveryInApp: true,
  deliveryBrowser: true,
  deliveryEmail: false,
  quietHoursEnabled: false,
  quietHoursStart: '23:00',
  quietHoursEnd: '07:00'
};

// ============================================================
// Study Preferences
// ============================================================

export const INITIAL_STUDY_PREFERENCES: StudyPreferences = {
  dailyStudyTargetHours: 4,
  preferredStudyStartHour: 9,
  preferredStudyEndHour: 21,
  defaultSessionDurationMinutes: 25,
  defaultBreakDurationMinutes: 5,
  longBreakDurationMinutes: 15,
  sessionsBeforeLongBreak: 4
};
