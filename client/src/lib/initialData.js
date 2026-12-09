// ============================================================
// Empty Defaults (start from scratch)
// ============================================================
export const INITIAL_SUBJECTS = [];
export const INITIAL_TASKS = [];
export const INITIAL_ANNOUNCEMENTS = [];
export const INITIAL_NOTIFICATIONS = [];
export const INITIAL_ACTIVITY = [];
export function getInitialExams() {
    return [];
}
export function getInitialGoals() {
    return [];
}
export const INITIAL_TIMETABLE_SLOTS = [];
// ============================================================
// Notification Preferences
// ============================================================
export const INITIAL_NOTIFICATION_PREFERENCES = {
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
export const INITIAL_STUDY_PREFERENCES = {
    dailyStudyTargetHours: 4,
    preferredStudyStartHour: 9,
    preferredStudyEndHour: 21,
    defaultSessionDurationMinutes: 25,
    defaultBreakDurationMinutes: 5,
    longBreakDurationMinutes: 15,
    sessionsBeforeLongBreak: 4
};
