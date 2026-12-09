import fs from 'fs';
import path from 'path';
const INITIAL_SUBJECTS = [];
const INITIAL_TASKS = [];
const INITIAL_ANNOUNCEMENTS = [];
const INITIAL_NOTIFICATIONS = [];
const INITIAL_ACTIVITY = [];
const INITIAL_TIMETABLE_SLOTS = [];
const getInitialExams = () => [];
const getInitialGoals = () => [];
const INITIAL_NOTIFICATION_PREFERENCES = {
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
const DB_DIR = path.join(process.cwd(), 'data');
const DB_FILE = path.join(DB_DIR, 'database.json');
export function loadDatabase() {
    try {
        if (!fs.existsSync(DB_DIR)) {
            fs.mkdirSync(DB_DIR, { recursive: true });
        }
        if (fs.existsSync(DB_FILE)) {
            const content = fs.readFileSync(DB_FILE, 'utf-8');
            const parsed = JSON.parse(content);
            return {
                subjects: parsed.subjects || JSON.parse(JSON.stringify(INITIAL_SUBJECTS)),
                tasks: parsed.tasks || JSON.parse(JSON.stringify(INITIAL_TASKS)),
                notifications: parsed.notifications || JSON.parse(JSON.stringify(INITIAL_NOTIFICATIONS)),
                activities: parsed.activities || JSON.parse(JSON.stringify(INITIAL_ACTIVITY)),
                announcements: parsed.announcements || JSON.parse(JSON.stringify(INITIAL_ANNOUNCEMENTS)),
                timetableSlots: parsed.timetableSlots || JSON.parse(JSON.stringify(INITIAL_TIMETABLE_SLOTS)),
                exams: parsed.exams || JSON.parse(JSON.stringify(getInitialExams())),
                goals: parsed.goals || JSON.parse(JSON.stringify(getInitialGoals())),
                notes: parsed.notes || [],
                resources: parsed.resources || [],
                revisionTopics: parsed.revisionTopics || [],
                dailyPlans: parsed.dailyPlans || [],
                focusSessions: parsed.focusSessions || [],
                notificationPreferences: parsed.notificationPreferences || { ...INITIAL_NOTIFICATION_PREFERENCES },
                users: parsed.users || [],
                adminPassword: parsed.adminPassword || 'mscit2026'
            };
        }
    }
    catch (err) {
        console.error('Error loading database from disk, creating default schema:', err);
    }
    const initialData = {
        subjects: JSON.parse(JSON.stringify(INITIAL_SUBJECTS)),
        tasks: JSON.parse(JSON.stringify(INITIAL_TASKS)),
        notifications: JSON.parse(JSON.stringify(INITIAL_NOTIFICATIONS)),
        activities: JSON.parse(JSON.stringify(INITIAL_ACTIVITY)),
        announcements: JSON.parse(JSON.stringify(INITIAL_ANNOUNCEMENTS)),
        timetableSlots: JSON.parse(JSON.stringify(INITIAL_TIMETABLE_SLOTS)),
        exams: JSON.parse(JSON.stringify(getInitialExams())),
        goals: JSON.parse(JSON.stringify(getInitialGoals())),
        notes: [],
        resources: [],
        revisionTopics: [],
        dailyPlans: [],
        focusSessions: [],
        notificationPreferences: { ...INITIAL_NOTIFICATION_PREFERENCES },
        users: [],
        adminPassword: 'mscit2026'
    };
    saveDatabase(initialData);
    return initialData;
}
export function saveDatabase(data) {
    try {
        if (!fs.existsSync(DB_DIR)) {
            fs.mkdirSync(DB_DIR, { recursive: true });
        }
        fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2), 'utf-8');
    }
    catch (err) {
        console.error('Failed to write database file to disk:', err);
    }
}
