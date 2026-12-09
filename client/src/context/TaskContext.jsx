import React, { createContext, useContext, useEffect, useState, useMemo, useCallback, useRef } from 'react';
import { INITIAL_ACTIVITY, INITIAL_NOTIFICATIONS, INITIAL_NOTIFICATION_PREFERENCES, INITIAL_SUBJECTS, INITIAL_TASKS, INITIAL_ANNOUNCEMENTS, INITIAL_STUDY_PREFERENCES, INITIAL_TIMETABLE_SLOTS, getInitialExams, getInitialGoals } from '../lib/initialData';
import { playNotificationChime, triggerCompletionConfetti, formatDateDisplay, formatLocalDate, generateId, getTodayStr, getTomorrowStr, getWeekDates } from '../lib/utils';
import { triggerWebsiteNotification, subscribeToBroadcastEvents, broadcastPostEvent, getBrowserNotificationPermission, requestBrowserNotificationPermission } from '../lib/webNotifications';
import { storage, StorageKeys } from '../services/storageService';
import { supabaseService } from '../services/supabaseService';
import { isSupabaseConfigured, getSupabaseClient } from '../lib/supabase';
import { useAuth } from './AuthContext';
const defaultFilters = {
    searchQuery: '',
    status: 'all',
    priority: 'all',
    subjectId: 'all',
    tag: 'all',
    quickFilter: 'all',
    sortBy: 'urgency',
    sortOrder: 'asc'
};
const TaskContext = createContext(undefined);
// ============================================================
// Provider
// ============================================================
export const TaskProvider = ({ children }) => {
    const { isAdmin, user: authUser, isAuthenticated, unlockAdmin, lockAdmin } = useAuth();
    const cloudOnlyMode = isSupabaseConfigured();
    // Run migration on first mount only in local fallback mode
    useEffect(() => {
        if (cloudOnlyMode) {
            // Ensure stale localStorage caches are never used when Supabase DB is active
            storage.clearAll();
            try {
                localStorage.removeItem('cr_poster_name');
                localStorage.removeItem('mscit_deleted_task_ids');
            }
            catch { }
            return;
        }
        storage.migrateLegacy();
    }, [cloudOnlyMode]);
    // ---- State ----
    const [isSupabaseConnected, setIsSupabaseConnected] = useState(false);
    const [tasks, setTasks] = useState(() => (cloudOnlyMode ? [] : storage.get(StorageKeys.TASKS, INITIAL_TASKS)));
    const [subjects, setSubjects] = useState(() => (cloudOnlyMode ? [] : storage.get(StorageKeys.SUBJECTS, INITIAL_SUBJECTS)));
    const [notifications, setNotifications] = useState(() => (cloudOnlyMode ? [] : storage.get(StorageKeys.NOTIFICATIONS, INITIAL_NOTIFICATIONS)));
    const [activities, setActivities] = useState(() => (cloudOnlyMode ? [] : storage.get(StorageKeys.ACTIVITIES, INITIAL_ACTIVITY)));
    const [focusSessions, setFocusSessions] = useState(() => (cloudOnlyMode ? [] : storage.get(StorageKeys.FOCUS_SESSIONS, [])));
    const [announcements, setAnnouncements] = useState(() => (cloudOnlyMode ? [] : storage.get(StorageKeys.ANNOUNCEMENTS, INITIAL_ANNOUNCEMENTS)));
    const [exams, setExams] = useState(() => (cloudOnlyMode ? [] : storage.get(StorageKeys.EXAMS, getInitialExams())));
    const [goals, setGoals] = useState(() => (cloudOnlyMode ? [] : storage.get(StorageKeys.GOALS, getInitialGoals())));
    const [notes, setNotes] = useState(() => (cloudOnlyMode ? [] : storage.get(StorageKeys.NOTES, [])));
    const [resources, setResources] = useState(() => (cloudOnlyMode ? [] : storage.get(StorageKeys.RESOURCES, [])));
    const [revisionTopics, setRevisionTopics] = useState(() => (cloudOnlyMode ? [] : storage.get(StorageKeys.REVISION_TOPICS, [])));
    const [dailyPlans, setDailyPlans] = useState(() => (cloudOnlyMode ? [] : storage.get(StorageKeys.DAILY_PLANS, [])));
    const [timetableSlots, setTimetableSlots] = useState(() => (cloudOnlyMode ? [] : storage.get(StorageKeys.TIMETABLE, INITIAL_TIMETABLE_SLOTS)));
    const [preferences, setPreferences] = useState(() => storage.get(StorageKeys.PREFERENCES, INITIAL_NOTIFICATION_PREFERENCES));
    const [studyPreferences, setStudyPreferences] = useState(() => storage.get(StorageKeys.STUDY_PREFS, INITIAL_STUDY_PREFERENCES));
    const tasksRef = useRef(tasks);
    tasksRef.current = tasks;
    const subjectsRef = useRef(subjects);
    subjectsRef.current = subjects;
    const timetableSlotsRef = useRef(timetableSlots);
    timetableSlotsRef.current = timetableSlots;
    const examsRef = useRef(exams);
    examsRef.current = exams;
    const goalsRef = useRef(goals);
    goalsRef.current = goals;
    const notesRef = useRef(notes);
    notesRef.current = notes;
    const resourcesRef = useRef(resources);
    resourcesRef.current = resources;
    const revisionTopicsRef = useRef(revisionTopics);
    revisionTopicsRef.current = revisionTopics;
    const dailyPlansRef = useRef(dailyPlans);
    dailyPlansRef.current = dailyPlans;
    const focusSessionsRef = useRef(focusSessions);
    focusSessionsRef.current = focusSessions;
    // Modal & Admin state
    const [selectedTask, setSelectedTask] = useState(null);
    const [isCreateTaskModalOpen, setIsCreateTaskModalOpen] = useState(false);
    const [isCreateSubjectModalOpen, setIsCreateSubjectModalOpen] = useState(false);
    const [isSearchModalOpen, setIsSearchModalOpen] = useState(false);
    const [isNotificationDrawerOpen, setIsNotificationDrawerOpen] = useState(false);
    const [isUnlockAdminModalOpen, setIsUnlockAdminModalOpen] = useState(false);
    const adminRole = 'Class Representative (CR)';
    const loginAdmin = async (pin) => {
        return unlockAdmin(pin);
    };
    const logoutAdmin = () => {
        lockAdmin();
    };
    const pinTask = (taskId) => {
        const existing = tasksRef.current.find(t => t.id === taskId);
        if (!existing)
            return;
        const updated = { ...existing, isPinned: !existing.isPinned, updatedAt: new Date().toISOString() };
        tasksRef.current = tasksRef.current.map(t => (t.id === taskId ? updated : t));
        setTasks(prev => prev.map(t => (t.id === taskId ? updated : t)));
        if (supabaseService.isAvailable() || cloudOnlyMode) {
            supabaseService.upsertTask(updated);
        }
        else {
            fetch(`/api/tasks/${taskId}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ isPinned: updated.isPinned })
            }).catch(() => { });
        }
    };
    const verifyTask = (taskId, officialNote) => {
        const existing = tasksRef.current.find(t => t.id === taskId);
        if (!existing)
            return;
        const updated = {
            ...existing,
            isVerifiedOfficial: !existing.isVerifiedOfficial,
            officialNote: !existing.isVerifiedOfficial ? (officialNote || 'Official Deadline') : undefined,
            updatedAt: new Date().toISOString()
        };
        tasksRef.current = tasksRef.current.map(t => (t.id === taskId ? updated : t));
        setTasks(prev => prev.map(t => (t.id === taskId ? updated : t)));
        if (supabaseService.isAvailable() || cloudOnlyMode) {
            supabaseService.upsertTask(updated);
        }
        else {
            fetch(`/api/tasks/${taskId}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    isVerifiedOfficial: updated.isVerifiedOfficial,
                    officialNote: updated.officialNote
                })
            }).catch(() => { });
        }
    };
    const [filters, setFilters] = useState(defaultFilters);
    const [ticker, setTicker] = useState(0);
    const [browserNotificationPermission, setBrowserNotificationPermission] = useState(() => getBrowserNotificationPermission());
    // ---- Persistence & Supabase Sync ----
    // Persist entity caches to localStorage ONLY when Supabase cloud database is not configured
    useEffect(() => { if (!cloudOnlyMode)
        storage.set(StorageKeys.TASKS, tasks); }, [tasks, cloudOnlyMode]);
    useEffect(() => { if (!cloudOnlyMode)
        storage.set(StorageKeys.SUBJECTS, subjects); }, [subjects, cloudOnlyMode]);
    useEffect(() => { if (!cloudOnlyMode)
        storage.set(StorageKeys.NOTIFICATIONS, notifications); }, [notifications, cloudOnlyMode]);
    useEffect(() => { if (!cloudOnlyMode)
        storage.set(StorageKeys.ACTIVITIES, activities); }, [activities, cloudOnlyMode]);
    useEffect(() => { if (!cloudOnlyMode)
        storage.set(StorageKeys.FOCUS_SESSIONS, focusSessions); }, [focusSessions, cloudOnlyMode]);
    useEffect(() => { if (!cloudOnlyMode)
        storage.set(StorageKeys.ANNOUNCEMENTS, announcements); }, [announcements, cloudOnlyMode]);
    useEffect(() => { if (!cloudOnlyMode)
        storage.set(StorageKeys.EXAMS, exams); }, [exams, cloudOnlyMode]);
    useEffect(() => { if (!cloudOnlyMode)
        storage.set(StorageKeys.GOALS, goals); }, [goals, cloudOnlyMode]);
    useEffect(() => { if (!cloudOnlyMode)
        storage.set(StorageKeys.NOTES, notes); }, [notes, cloudOnlyMode]);
    useEffect(() => { if (!cloudOnlyMode)
        storage.set(StorageKeys.RESOURCES, resources); }, [resources, cloudOnlyMode]);
    useEffect(() => { if (!cloudOnlyMode)
        storage.set(StorageKeys.REVISION_TOPICS, revisionTopics); }, [revisionTopics, cloudOnlyMode]);
    useEffect(() => { if (!cloudOnlyMode)
        storage.set(StorageKeys.DAILY_PLANS, dailyPlans); }, [dailyPlans, cloudOnlyMode]);
    useEffect(() => { if (!cloudOnlyMode)
        storage.set(StorageKeys.TIMETABLE, timetableSlots); }, [timetableSlots, cloudOnlyMode]);
    useEffect(() => { storage.set(StorageKeys.PREFERENCES, preferences); }, [preferences]);
    useEffect(() => { storage.set(StorageKeys.STUDY_PREFS, studyPreferences); }, [studyPreferences]);
    // Hybrid Cloud (Supabase) + Local Central Server (Express/Disk) Sync
    // When Supabase is unavailable, automatically syncs with local central server (/api/*)
    useEffect(() => {
        let active = true;
        const unsubscribers = [];
        const fetchLocalData = async () => {
            if (!active)
                return;
            try {
                const resTasks = await fetch('/api/tasks');
                if (resTasks.ok) {
                    const apiTasks = await resTasks.json();
                    if (Array.isArray(apiTasks) && active) {
                        setTasks(prev => {
                            if (apiTasks.length === 0 && prev.length > 0)
                                return prev;
                            const serverIds = new Set(apiTasks.map((t) => t.id));
                            const now = Date.now();
                            const recentPending = prev.filter(t => !serverIds.has(t.id) && (now - new Date(t.createdAt).getTime() < 15000));
                            return [...apiTasks, ...recentPending];
                        });
                    }
                }
            }
            catch { }
            try {
                const resSubjects = await fetch('/api/subjects');
                if (resSubjects.ok) {
                    const apiSubjects = await resSubjects.json();
                    if (Array.isArray(apiSubjects) && apiSubjects.length > 0 && active)
                        setSubjects(apiSubjects);
                }
            }
            catch { }
            try {
                const resTimetable = await fetch('/api/timetable');
                if (resTimetable.ok) {
                    const apiTimetable = await resTimetable.json();
                    if (Array.isArray(apiTimetable) && active)
                        setTimetableSlots(apiTimetable);
                }
            }
            catch { }
            try {
                const resAnnouncements = await fetch('/api/announcements');
                if (resAnnouncements.ok) {
                    const apiAnn = await resAnnouncements.json();
                    if (Array.isArray(apiAnn) && active)
                        setAnnouncements(apiAnn);
                }
            }
            catch { }
            try {
                const resExams = await fetch('/api/exams');
                if (resExams.ok) {
                    const apiExams = await resExams.json();
                    if (Array.isArray(apiExams) && active)
                        setExams(apiExams);
                }
            }
            catch { }
            try {
                const resGoals = await fetch('/api/goals');
                if (resGoals.ok) {
                    const apiGoals = await resGoals.json();
                    if (Array.isArray(apiGoals) && active)
                        setGoals(apiGoals);
                }
            }
            catch { }
            try {
                const resNotes = await fetch('/api/notes');
                if (resNotes.ok) {
                    const apiNotes = await resNotes.json();
                    if (Array.isArray(apiNotes) && active)
                        setNotes(apiNotes);
                }
            }
            catch { }
            try {
                const resResources = await fetch('/api/resources');
                if (resResources.ok) {
                    const apiResources = await resResources.json();
                    if (Array.isArray(apiResources) && active)
                        setResources(apiResources);
                }
            }
            catch { }
            try {
                const resRevision = await fetch('/api/revision-topics');
                if (resRevision.ok) {
                    const apiRev = await resRevision.json();
                    if (Array.isArray(apiRev) && active)
                        setRevisionTopics(apiRev);
                }
            }
            catch { }
            try {
                const resDaily = await fetch('/api/daily-plans');
                if (resDaily.ok) {
                    const apiDaily = await resDaily.json();
                    if (Array.isArray(apiDaily) && active)
                        setDailyPlans(apiDaily);
                }
            }
            catch { }
            try {
                const resFocus = await fetch('/api/focus-sessions');
                if (resFocus.ok) {
                    const apiFocus = await resFocus.json();
                    if (Array.isArray(apiFocus) && active)
                        setFocusSessions(apiFocus);
                }
            }
            catch { }
        };
        const syncCloudData = async () => {
            let isCloudActive = false;
            if (isSupabaseConfigured()) {
                try {
                    isCloudActive = await supabaseService.verifyConnection();
                }
                catch {
                    isCloudActive = false;
                }
            }
            if (isCloudActive) {
                setIsSupabaseConnected(true);
                if (!isAuthenticated) {
                    if (active) {
                        setTasks([]);
                        setSubjects([]);
                        setTimetableSlots([]);
                        setAnnouncements([]);
                        setExams([]);
                        setGoals([]);
                        setNotes([]);
                        setResources([]);
                        setRevisionTopics([]);
                        setDailyPlans([]);
                        setFocusSessions([]);
                    }
                    return;
                }
                const client = getSupabaseClient();
                const sessionRes = client ? await client.auth.getSession() : null;
                if (!sessionRes?.data?.session) {
                    // Wait for authenticated Supabase session; do not load local fallback data when Supabase is live
                    return;
                }
                const cloudSubjects = await supabaseService.fetchSubjects();
                const cloudTasks = await supabaseService.fetchTasks();
                const cloudTimetable = await supabaseService.fetchTimetableSlots();
                const cloudExams = await supabaseService.fetchExams();
                const cloudGoals = await supabaseService.fetchGoals();
                const cloudNotes = await supabaseService.fetchNotes();
                const cloudResources = await supabaseService.fetchResources();
                const cloudRevision = await supabaseService.fetchRevisionTopics();
                const cloudAnnouncements = await supabaseService.fetchAnnouncements();
                const cloudDailyPlans = await supabaseService.fetchDailyPlans();
                const cloudFocus = await supabaseService.fetchFocusSessions();
                if (!active)
                    return;
                if (cloudSubjects !== null)
                    setSubjects(cloudSubjects);
                if (cloudTasks !== null)
                    setTasks(cloudTasks);
                if (cloudTimetable !== null)
                    setTimetableSlots(cloudTimetable);
                setExams(cloudExams);
                setGoals(cloudGoals);
                setNotes(cloudNotes);
                setResources(cloudResources);
                setRevisionTopics(cloudRevision);
                if (cloudAnnouncements !== null)
                    setAnnouncements(cloudAnnouncements);
                setDailyPlans(cloudDailyPlans);
                setFocusSessions(cloudFocus);
                const refresh = (promise, setter) => {
                    promise
                        .then(value => {
                        if (active && value !== null)
                            setter(value);
                    })
                        .catch(error => console.warn('Realtime refresh failed:', error));
                };
                unsubscribers.push(supabaseService.subscribeToChanges('tasks', () => refresh(supabaseService.fetchTasks(), setTasks)), supabaseService.subscribeToChanges('subjects', () => refresh(supabaseService.fetchSubjects(), setSubjects)), supabaseService.subscribeToChanges('timetable_slots', () => refresh(supabaseService.fetchTimetableSlots(), setTimetableSlots)), supabaseService.subscribeToChanges('exams', () => refresh(supabaseService.fetchExams(), setExams)), supabaseService.subscribeToChanges('goals', () => refresh(supabaseService.fetchGoals(), setGoals)), supabaseService.subscribeToChanges('notes', () => refresh(supabaseService.fetchNotes(), setNotes)), supabaseService.subscribeToChanges('resources', () => refresh(supabaseService.fetchResources(), setResources)), supabaseService.subscribeToChanges('revision_topics', () => refresh(supabaseService.fetchRevisionTopics(), setRevisionTopics)), supabaseService.subscribeToChanges('announcements', () => refresh(supabaseService.fetchAnnouncements(), setAnnouncements)), supabaseService.subscribeToChanges('daily_plans', () => refresh(supabaseService.fetchDailyPlans(), setDailyPlans)), supabaseService.subscribeToChanges('focus_sessions', () => refresh(supabaseService.fetchFocusSessions(), setFocusSessions)));
            }
            else {
                setIsSupabaseConnected(false);
                if (cloudOnlyMode) {
                    if (active) {
                        setTasks([]);
                        setSubjects([]);
                        setTimetableSlots([]);
                        setAnnouncements([]);
                    }
                    return;
                }
                await fetchLocalData();
                const pollInterval = setInterval(() => {
                    if (active)
                        fetchLocalData();
                }, 5000);
                unsubscribers.push(() => clearInterval(pollInterval));
            }
        };
        syncCloudData().catch(() => {
            if (active) {
                setIsSupabaseConnected(false);
                if (!cloudOnlyMode) {
                    fetchLocalData();
                }
            }
        });
        return () => {
            active = false;
            unsubscribers.forEach(unsubscribe => unsubscribe());
        };
    }, [isAuthenticated, authUser?.id, isAdmin]);
    // Live ticker every 10s - refreshes time-based computations
    // Overdue status is computed in filteredTasks from dueDate comparison; no state mutation here
    useEffect(() => {
        const interval = setInterval(() => setTicker(prev => prev + 1), 10000);
        return () => clearInterval(interval);
    }, []);
    // Broadcast events (multi-tab)
    useEffect(() => {
        const unsubscribe = subscribeToBroadcastEvents((event) => {
            if (!event?.payload)
                return;
            if (event.type === 'NEW_TASK') {
                if (supabaseService.isAvailable()) {
                    supabaseService.fetchTasks().then(ts => { if (Array.isArray(ts))
                        setTasks(ts); });
                }
                else if (!cloudOnlyMode) {
                    fetch('/api/tasks')
                        .then(r => r.ok ? r.json() : null)
                        .then(apiTasks => { if (Array.isArray(apiTasks))
                        setTasks(apiTasks); })
                        .catch(() => { });
                }
                triggerWebsiteNotification({
                    type: 'task',
                    title: event.payload.title,
                    message: event.payload.message || 'New assignment posted',
                    subjectName: event.payload.subjectName,
                    subjectCode: event.payload.subjectCode,
                    subjectColor: event.payload.subjectColor,
                    priority: event.payload.priority,
                    dueDate: event.payload.dueDate,
                    taskId: event.payload.taskId,
                    broadcast: false,
                    chimeType: event.payload.priority === 'urgent' ? 'alert' : 'success'
                });
            }
            else if (event.type === 'PORTAL_DATA_CHANGED' || event.type === 'TASK_STATUS_CHANGED') {
                if (event.payload?.tasks) {
                    setTasks(event.payload.tasks);
                }
                else if (supabaseService.isAvailable()) {
                    supabaseService.fetchTasks().then(ts => { if (Array.isArray(ts))
                        setTasks(ts); });
                }
                else {
                    fetch('/api/tasks')
                        .then(r => r.ok ? r.json() : null)
                        .then(apiTasks => { if (Array.isArray(apiTasks))
                        setTasks(apiTasks); })
                        .catch(() => { });
                }
            }
            else if (event.type === 'NEW_ANNOUNCEMENT') {
                triggerWebsiteNotification({
                    type: 'announcement',
                    title: event.payload.title,
                    message: event.payload.message,
                    authorName: event.payload.authorName,
                    subjectName: event.payload.subjectName,
                    subjectCode: event.payload.subjectCode,
                    priority: event.payload.priority,
                    announcementId: event.payload.announcementId,
                    broadcast: false,
                    chimeType: event.payload.priority === 'urgent' ? 'alert' : 'warning'
                });
            }
            else if (event.type === 'TIMETABLE_CHANGED') {
                if (event.payload?.slots) {
                    setTimetableSlots(event.payload.slots);
                }
                else if (supabaseService.isAvailable()) {
                    supabaseService.fetchTimetableSlots().then(slots => {
                        if (Array.isArray(slots))
                            setTimetableSlots(slots);
                    });
                }
                else {
                    fetch('/api/timetable')
                        .then(r => r.ok ? r.json() : null)
                        .then(apiSlots => {
                        if (Array.isArray(apiSlots))
                            setTimetableSlots(apiSlots);
                    })
                        .catch(() => { });
                }
                if (event.payload?.title) {
                    triggerWebsiteNotification({
                        type: 'system',
                        title: '📅 Timetable Updated',
                        message: event.payload.title || 'Class schedule was updated',
                        broadcast: false,
                        chimeType: 'success'
                    });
                }
            }
            else if (event.type === 'EXAMS_CHANGED') {
                if (event.payload?.exams)
                    setExams(event.payload.exams);
                else if (supabaseService.isAvailable())
                    supabaseService.fetchExams().then(e => e.length > 0 && setExams(e));
                else
                    fetch('/api/exams').then(r => r.ok ? r.json() : null).then(e => Array.isArray(e) && setExams(e)).catch(() => { });
            }
            else if (event.type === 'GOALS_CHANGED') {
                if (event.payload?.goals)
                    setGoals(event.payload.goals);
                else if (supabaseService.isAvailable())
                    supabaseService.fetchGoals().then(g => g.length > 0 && setGoals(g));
                else
                    fetch('/api/goals').then(r => r.ok ? r.json() : null).then(g => Array.isArray(g) && setGoals(g)).catch(() => { });
            }
            else if (event.type === 'NOTES_CHANGED') {
                if (event.payload?.notes)
                    setNotes(event.payload.notes);
                else if (supabaseService.isAvailable())
                    supabaseService.fetchNotes().then(n => n.length > 0 && setNotes(n));
                else
                    fetch('/api/notes').then(r => r.ok ? r.json() : null).then(n => Array.isArray(n) && setNotes(n)).catch(() => { });
            }
            else if (event.type === 'RESOURCES_CHANGED') {
                if (event.payload?.resources)
                    setResources(event.payload.resources);
                else if (supabaseService.isAvailable())
                    supabaseService.fetchResources().then(r => r.length > 0 && setResources(r));
                else
                    fetch('/api/resources').then(r => r.ok ? r.json() : null).then(r => Array.isArray(r) && setResources(r)).catch(() => { });
            }
            else if (event.type === 'REVISION_CHANGED') {
                if (event.payload?.revisionTopics)
                    setRevisionTopics(event.payload.revisionTopics);
                else if (supabaseService.isAvailable())
                    supabaseService.fetchRevisionTopics().then(rev => rev.length > 0 && setRevisionTopics(rev));
                else
                    fetch('/api/revision-topics').then(r => r.ok ? r.json() : null).then(rev => Array.isArray(rev) && setRevisionTopics(rev)).catch(() => { });
            }
            else if (event.type === 'DAILY_PLANS_CHANGED') {
                if (event.payload?.dailyPlans)
                    setDailyPlans(event.payload.dailyPlans);
                else if (supabaseService.isAvailable())
                    supabaseService.fetchDailyPlans().then(dp => dp.length > 0 && setDailyPlans(dp));
                else
                    fetch('/api/daily-plans').then(r => r.ok ? r.json() : null).then(dp => Array.isArray(dp) && setDailyPlans(dp)).catch(() => { });
            }
            else if (event.type === 'FOCUS_CHANGED') {
                if (event.payload?.focusSessions)
                    setFocusSessions(event.payload.focusSessions);
                else if (supabaseService.isAvailable())
                    supabaseService.fetchFocusSessions().then(fs => fs.length > 0 && setFocusSessions(fs));
            }
        });
        return () => unsubscribe();
    }, []);
    // ---- Browser Notifications ----
    const enableBrowserNotifications = async () => {
        const res = await requestBrowserNotificationPermission();
        setBrowserNotificationPermission(res);
        if (res === 'granted') {
            triggerWebsiteNotification({
                type: 'system',
                title: 'Notifications Enabled',
                message: 'You will now receive desktop alerts for deadlines and announcements!',
                chimeType: 'success',
                broadcast: false
            });
        }
        return res;
    };
    const sendTestWebsiteNotification = () => {
        triggerWebsiteNotification({
            type: 'announcement',
            title: 'Test Notification',
            message: 'Notification system is active and working correctly.',
            authorName: 'MSc IT Portal',
            priority: 'urgent',
            chimeType: 'alert',
            broadcast: false
        });
    };
    // ---- Activity Logger ----
    const logActivity = useCallback((action, targetTitle, targetType = 'task', targetId = generateId('ref')) => {
        const entry = {
            id: generateId('act'),
            userId: authUser?.studentId || 'student',
            userName: authUser?.fullName || 'Student',
            action,
            targetType,
            targetId,
            targetTitle,
            timestamp: new Date().toISOString()
        };
        setActivities(prev => [entry, ...prev.slice(0, 49)]);
    }, [authUser?.studentId, authUser?.fullName]);
    // ---- Filtered Tasks ----
    const filteredTasks = useMemo(() => {
        const todayStr = getTodayStr();
        const tomorrowStr = getTomorrowStr();
        const endOfWeek = new Date();
        const daysUntilSunday = endOfWeek.getDay() === 0 ? 0 : 7 - endOfWeek.getDay();
        endOfWeek.setDate(endOfWeek.getDate() + daysUntilSunday);
        const endOfWeekStr = formatLocalDate(endOfWeek);
        return tasks
            .filter(task => {
            if (filters.subjectId !== 'all' && task.subjectId !== filters.subjectId)
                return false;
            if (filters.status === 'overdue') {
                const isOverdue = task.status === 'overdue' || (task.status !== 'completed' && task.status !== 'cancelled' && task.dueDate < todayStr);
                if (!isOverdue)
                    return false;
            }
            else if (filters.status !== 'all' && task.status !== filters.status)
                return false;
            if (filters.priority !== 'all' && task.priority !== filters.priority)
                return false;
            if (filters.tag !== 'all' && (!task.tags || !task.tags.includes(filters.tag)))
                return false;
            if (filters.searchQuery.trim()) {
                const q = filters.searchQuery.toLowerCase();
                const matchTitle = task.title.toLowerCase().includes(q);
                const matchDesc = task.description?.toLowerCase().includes(q);
                const matchSubject = subjects.find(s => s.id === task.subjectId)?.name.toLowerCase().includes(q);
                const matchTags = task.tags?.some(tag => tag.toLowerCase().includes(q));
                if (!matchTitle && !matchDesc && !matchSubject && !matchTags)
                    return false;
            }
            if (filters.quickFilter === 'all' && filters.status !== 'completed' && task.status === 'completed')
                return false;
            if (filters.quickFilter === 'today' && (task.dueDate !== todayStr || task.status === 'completed'))
                return false;
            if (filters.quickFilter === 'tomorrow' && (task.dueDate !== tomorrowStr || task.status === 'completed'))
                return false;
            if (filters.quickFilter === 'this_week' && (task.dueDate < todayStr || task.dueDate > endOfWeekStr || task.status === 'completed'))
                return false;
            if (filters.quickFilter === 'overdue' && !((task.status !== 'completed' && task.status !== 'cancelled' && task.dueDate < todayStr) || task.status === 'overdue'))
                return false;
            if (filters.quickFilter === 'high_priority' && (task.priority !== 'high' && task.priority !== 'urgent' || task.status === 'completed'))
                return false;
            if (filters.quickFilter === 'completed' && task.status !== 'completed')
                return false;
            return true;
        })
            .sort((a, b) => {
            if (a.isPinned && !b.isPinned)
                return -1;
            if (!a.isPinned && b.isPinned)
                return 1;
            if (filters.sortBy === 'urgency') {
                const aDateTime = `${a.dueDate}T${a.dueTime || '23:59'}`;
                const bDateTime = `${b.dueDate}T${b.dueTime || '23:59'}`;
                return aDateTime.localeCompare(bDateTime);
            }
            if (filters.sortBy === 'deadline')
                return a.dueDate.localeCompare(b.dueDate);
            if (filters.sortBy === 'priority') {
                const w = { urgent: 4, high: 3, medium: 2, low: 1 };
                return (w[b.priority] || 0) - (w[a.priority] || 0);
            }
            if (filters.sortBy === 'progress')
                return (b.progress || 0) - (a.progress || 0);
            if (filters.sortBy === 'created')
                return (b.createdAt || '').localeCompare(a.createdAt || '');
            return 0;
        });
    }, [tasks, filters, subjects]);
    // ---- Analytics ----
    const analytics = useMemo(() => {
        const todayStr = getTodayStr();
        const totalTasks = tasks.length;
        const completedTasks = tasks.filter(t => t.status === 'completed').length;
        const pendingTasks = tasks.filter(t => t.status !== 'completed' && t.status !== 'cancelled').length;
        const overdueTasks = tasks.filter(t => t.status !== 'completed' && t.status !== 'cancelled' && t.dueDate < todayStr).length;
        const completionRate = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;
        const overdueRate = totalTasks > 0 ? Math.round((overdueTasks / totalTasks) * 100) : 0;
        const totalFocusMinutes = focusSessions.reduce((acc, s) => acc + (s.durationMinutes || 0), 0);
        // Today's focus minutes
        const focusMinutesToday = focusSessions
            .filter(s => s.startedAt?.startsWith(todayStr))
            .reduce((acc, s) => acc + (s.durationMinutes || 0), 0);
        // This week's completed tasks
        const weekDates = getWeekDates();
        const completedThisWeek = tasks.filter(t => t.status === 'completed' && t.completedAt && weekDates.some(d => t.completedAt.startsWith(d))).length;
        // Calculate real streak from completed tasks
        let currentStreak = 0;
        let bestStreak = 0;
        let streak = 0;
        const completedDates = new Set(tasks.filter(t => t.completedAt).map(t => t.completedAt.split('T')[0]));
        // Count consecutive days backwards from today
        for (let i = 0; i < 365; i++) {
            const d = new Date();
            d.setDate(d.getDate() - i);
            const ds = formatLocalDate(d);
            if (completedDates.has(ds)) {
                streak++;
                if (i === 0 || currentStreak === i)
                    currentStreak = streak;
                bestStreak = Math.max(bestStreak, streak);
            }
            else {
                if (i > 0)
                    streak = 0;
            }
        }
        // Weekly activity (last 7 days)
        const weeklyActivity = Array.from({ length: 7 }, (_, i) => {
            const d = new Date();
            d.setDate(d.getDate() - (6 - i));
            const dateStr = formatLocalDate(d);
            const dayName = d.toLocaleDateString('en-US', { weekday: 'short' });
            const completedCount = tasks.filter(t => t.completedAt?.startsWith(dateStr)).length;
            const dueCount = tasks.filter(t => t.dueDate === dateStr).length;
            const dayFocusMinutes = focusSessions
                .filter(s => s.startedAt?.startsWith(dateStr))
                .reduce((sum, s) => sum + (s.durationMinutes || 0), 0);
            return { day: dayName, date: dateStr, completedCount, dueCount, focusMinutes: dayFocusMinutes };
        });
        const tasksBySubject = subjects.map(s => {
            const subjectTasks = tasks.filter(t => t.subjectId === s.id);
            return {
                subjectName: s.code || s.name,
                color: s.color,
                count: subjectTasks.length,
                completed: subjectTasks.filter(t => t.status === 'completed').length
            };
        });
        const tasksByPriority = ['urgent', 'high', 'medium', 'low'].map(p => ({
            priority: p,
            count: tasks.filter(t => t.priority === p).length
        }));
        return {
            totalTasks,
            completedTasks,
            pendingTasks,
            overdueTasks,
            completionRate,
            onTimeCompletionRate: Math.max(0, 100 - overdueRate),
            overdueRate,
            completedThisWeek,
            currentStreak,
            bestStreak,
            totalFocusMinutes,
            focusMinutesToday,
            tasksBySubject,
            tasksByPriority,
            weeklyActivity
        };
    }, [tasks, subjects, focusSessions]);
    const resetFilters = useCallback(() => setFilters(defaultFilters), []);
    // ============================================================
    // Task Actions
    // ============================================================
    const createTask = async (taskData) => {
        const subjectId = 'subjectId' in taskData ? (taskData.subjectId || undefined) : subjectsRef.current[0]?.id;
        const newTask = {
            id: generateId('task'),
            title: taskData.title || 'Untitled Task',
            description: taskData.description || '',
            type: taskData.type || 'assignment',
            subjectId,
            createdById: taskData.createdById || authUser?.studentId || 'student',
            createdByName: taskData.createdByName || authUser?.fullName || 'Student',
            assignedToIds: ['all'],
            dueDate: taskData.dueDate || getTodayStr(),
            dueTime: taskData.dueTime || '23:59',
            priority: taskData.priority || 'medium',
            status: taskData.status || 'not_started',
            progress: taskData.progress || 0,
            difficulty: taskData.difficulty,
            estimatedDurationMinutes: taskData.estimatedDurationMinutes,
            tags: taskData.tags || ['Assignment'],
            subtasks: taskData.subtasks || [],
            attachments: taskData.attachments || [],
            comments: taskData.comments || [],
            dependencies: taskData.dependencies || [],
            reminders: taskData.reminders || [
                { id: 'rem_def', type: '1_day', minutesBefore: 1440, label: '1 day before', enabled: true }
            ],
            recurring: taskData.recurring || 'none',
            notifyTarget: 'everyone',
            isPinned: Boolean(taskData.isPinned),
            isVerifiedOfficial: Boolean(taskData.isVerifiedOfficial),
            officialNote: taskData.officialNote,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString()
        };
        tasksRef.current = [newTask, ...tasksRef.current];
        setTasks(prev => [newTask, ...prev]);
        logActivity('created task', newTask.title, 'task', newTask.id);
        if (supabaseService.isAvailable() || cloudOnlyMode) {
            await supabaseService.upsertTask(newTask);
        }
        else {
            // Try to post to local central server only when Supabase is not configured
            try {
                const res = await fetch('/api/tasks', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(newTask)
                });
                if (res.ok) {
                    const resJson = await res.json();
                    if (resJson.task) {
                        setTasks(prev => prev.map(t => (t.id === newTask.id ? { ...newTask, ...resJson.task } : t)));
                    }
                }
            }
            catch { }
        }
        const subjectObj = subjects.find(s => s.id === newTask.subjectId);
        const newNotif = {
            id: generateId('notif'),
            userId: authUser?.studentId || 'student',
            taskId: newTask.id,
            type: 'TASK_CREATED',
            title: `New Task: ${newTask.title}`,
            message: `${subjectObj?.name || 'Task'} • Due ${formatDateDisplay(newTask.dueDate, newTask.dueTime)} • Priority: ${newTask.priority.toUpperCase()}`,
            scheduledAt: new Date().toISOString(),
            sentAt: new Date().toISOString(),
            isRead: false,
            severity: newTask.priority === 'urgent' ? 'danger' : newTask.priority === 'high' ? 'warning' : 'info'
        };
        setNotifications(prev => [newNotif, ...prev]);
        triggerWebsiteNotification({
            type: 'task',
            title: newTask.title,
            message: `${subjectObj?.name || 'Task'} • Due ${formatDateDisplay(newTask.dueDate, newTask.dueTime)}`,
            subjectName: subjectObj?.name,
            subjectCode: subjectObj?.code,
            subjectColor: subjectObj?.color,
            priority: newTask.priority,
            dueDate: formatDateDisplay(newTask.dueDate, newTask.dueTime),
            taskId: newTask.id,
            chimeType: newTask.priority === 'urgent' ? 'alert' : newTask.priority === 'high' ? 'warning' : 'success',
            broadcast: true
        });
        return newTask;
    };
    const updateTask = async (taskId, data) => {
        const existingTask = tasksRef.current.find(t => t.id === taskId);
        const nowIso = new Date().toISOString();
        const updatedTask = existingTask
            ? { ...existingTask, ...data, updatedAt: nowIso }
            : null;
        if (updatedTask) {
            tasksRef.current = tasksRef.current.map(t => (t.id === taskId ? updatedTask : t));
        }
        setTasks(prev => prev.map(t => (t.id === taskId ? { ...t, ...data, updatedAt: nowIso } : t)));
        if (updatedTask && (supabaseService.isAvailable() || cloudOnlyMode)) {
            await supabaseService.upsertTask(updatedTask);
        }
        else if (!cloudOnlyMode) {
            try {
                await fetch(`/api/tasks/${taskId}`, {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(data)
                });
            }
            catch { }
        }
        if (selectedTask?.id === taskId) {
            setSelectedTask(prev => (prev ? { ...prev, ...data, updatedAt: nowIso } : null));
        }
        broadcastPostEvent({
            type: 'PORTAL_DATA_CHANGED',
            payload: { action: 'task_updated', taskId }
        });
        return updatedTask || data;
    };
    const deleteTask = async (taskId, passcode) => {
        const task = tasks.find(t => t.id === taskId);
        const currentUser = authUser;
        const isCreator = task && currentUser && (task.createdById === currentUser.studentId ||
            task.createdById === currentUser.id ||
            task.createdByName === currentUser.fullName);
        const isPasscodeValid = (passcode || '').trim().toLowerCase() === 'iamcr' || isAdmin;
        if (!isCreator && !isPasscodeValid) {
            return { success: false, error: 'Only the uploader of this task (or CR Admin with PIN iamcr) can delete it.' };
        }
        tasksRef.current = tasksRef.current.filter(t => t.id !== taskId);
        setTasks(prev => prev.filter(t => t.id !== taskId));
        if (selectedTask?.id === taskId)
            setSelectedTask(null);
        if (supabaseService.isAvailable() || cloudOnlyMode) {
            await supabaseService.deleteTask(taskId);
        }
        else {
            try {
                await fetch(`/api/tasks/${taskId}`, { method: 'DELETE' });
            }
            catch { }
        }
        broadcastPostEvent({
            type: 'PORTAL_DATA_CHANGED',
            payload: { action: 'task_deleted', taskId }
        });
        return { success: true };
    };
    const toggleTaskComplete = async (taskId) => {
        const task = tasks.find(t => t.id === taskId);
        if (!task)
            return;
        const isCurrentlyCompleted = task.status === 'completed';
        if (isCurrentlyCompleted) {
            // Reopen task and move back to active tasks
            const updatedSubtasks = (task.subtasks || []).map(st => ({
                ...st,
                completed: false,
                completedAt: undefined
            }));
            await updateTask(taskId, {
                status: 'not_started',
                progress: 0,
                completedAt: undefined,
                subtasks: updatedSubtasks
            });
            triggerWebsiteNotification({
                type: 'task',
                title: 'Task Reopened ↩',
                message: `"${task.title}" has been moved back to Active Tasks.`,
                chimeType: 'success',
                broadcast: true
            });
            logActivity('reopened task', task.title, 'task', task.id);
        }
        else {
            // Mark as completed and move to completed tasks
            const updatedSubtasks = (task.subtasks || []).map(st => ({
                ...st,
                completed: true,
                completedAt: new Date().toISOString()
            }));
            await updateTask(taskId, {
                status: 'completed',
                progress: 100,
                completedAt: new Date().toISOString(),
                subtasks: updatedSubtasks
            });
            triggerCompletionConfetti();
            playNotificationChime();
            triggerWebsiteNotification({
                type: 'task',
                title: 'Task Completed',
                message: `"${task.title}" has been completed and moved to Completed Tasks.`,
                chimeType: 'success',
                broadcast: true
            });
            logActivity('completed task', task.title, 'task', task.id);
        }
    };
    const toggleSubtask = async (taskId, subtaskId) => {
        const task = tasks.find(t => t.id === taskId);
        if (!task)
            return;
        const updatedSubtasks = task.subtasks.map(st => {
            if (st.id === subtaskId) {
                const nextCompleted = !st.completed;
                return { ...st, completed: nextCompleted, completedAt: nextCompleted ? new Date().toISOString() : undefined };
            }
            return st;
        });
        const total = updatedSubtasks.length;
        const completedSub = updatedSubtasks.filter(s => s.completed).length;
        const progress = task.status === 'completed' ? 100 : (total > 0 ? Math.round((completedSub / total) * 100) : task.progress);
        const status = task.status === 'completed' ? 'completed'
            : total > 0 && completedSub === total ? 'completed'
                : completedSub > 0 ? 'in_progress'
                    : task.status;
        await updateTask(taskId, { subtasks: updatedSubtasks, progress, status });
    };
    const addComment = async (taskId, content) => {
        const task = tasks.find(t => t.id === taskId);
        if (!task || !content.trim())
            return;
        const newComment = {
            id: generateId('com'),
            taskId,
            userId: authUser?.studentId || 'student',
            userName: authUser?.fullName || 'Student',
            content: content.trim(),
            createdAt: new Date().toISOString()
        };
        await updateTask(taskId, { comments: [...(task.comments || []), newComment] });
    };
    const addAttachment = async (taskId, file) => {
        const task = tasks.find(t => t.id === taskId);
        if (!task)
            return;
        const newAtt = {
            id: generateId('att'),
            name: file.name,
            size: file.size,
            type: file.type,
            url: file.url,
            uploaderId: authUser?.studentId || 'student',
            uploaderName: authUser?.fullName || 'Student',
            uploadedAt: new Date().toISOString()
        };
        await updateTask(taskId, { attachments: [...(task.attachments || []), newAtt] });
    };
    // ============================================================
    // Subject Actions
    // ============================================================
    const addSubject = (data) => {
        const newSubject = {
            id: generateId('sub'),
            name: data.name || 'New Subject',
            code: data.code || 'NEW',
            teacherName: data.teacherName || data.professor || 'Faculty',
            professor: data.professor || data.teacherName || 'Faculty',
            description: data.description || '',
            color: data.color || '#6366f1',
            icon: data.icon || 'BookOpen',
            credits: data.credits || 4,
            semester: data.semester || 1,
            importance: data.importance || 'medium',
            targetGrade: data.targetGrade,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString()
        };
        subjectsRef.current = [...subjectsRef.current, newSubject];
        setSubjects(prev => [...prev, newSubject]);
        logActivity('added subject', newSubject.name, 'subject', newSubject.id);
        if (supabaseService.isAvailable() || cloudOnlyMode) {
            supabaseService.upsertSubject(newSubject);
        }
        else {
            fetch('/api/subjects', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(newSubject)
            }).catch(() => { });
        }
        return newSubject;
    };
    const updateSubject = (id, data) => {
        const existingSubject = subjectsRef.current.find(s => s.id === id);
        if (existingSubject) {
            const updatedSubject = { ...existingSubject, ...data, updatedAt: new Date().toISOString() };
            subjectsRef.current = subjectsRef.current.map(s => (s.id === id ? updatedSubject : s));
            setSubjects(prev => prev.map(s => (s.id === id ? updatedSubject : s)));
            if (supabaseService.isAvailable() || cloudOnlyMode) {
                supabaseService.upsertSubject(updatedSubject);
            }
            else {
                fetch(`/api/subjects/${id}`, {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(updatedSubject)
                }).catch(() => { });
            }
        }
        // Cascade updated professor/code/name/color to all timetable slots of this subject
        const newProf = data.professor || data.teacherName;
        if (newProf || data.code || data.name || data.color) {
            const changedSlots = [];
            const nextSlots = timetableSlotsRef.current.map(slot => {
                if (slot.subjectId === id) {
                    const updatedSlot = {
                        ...slot,
                        professor: newProf || slot.professor,
                        subjectCode: data.code || slot.subjectCode,
                        subjectName: data.name || slot.subjectName,
                        color: data.color || slot.color
                    };
                    changedSlots.push(updatedSlot);
                    return updatedSlot;
                }
                return slot;
            });
            if (changedSlots.length > 0) {
                timetableSlotsRef.current = nextSlots;
                setTimetableSlots(nextSlots);
                if (supabaseService.isAvailable() || cloudOnlyMode) {
                    changedSlots.forEach(s => supabaseService.upsertTimetableSlot(s));
                }
            }
        }
    };
    const deleteSubject = (id) => {
        subjectsRef.current = subjectsRef.current.filter(s => s.id !== id);
        setSubjects(prev => prev.filter(s => s.id !== id));
        if (supabaseService.isAvailable() || cloudOnlyMode) {
            supabaseService.deleteSubject(id);
        }
        else {
            fetch(`/api/subjects/${id}`, { method: 'DELETE' }).catch(() => { });
        }
    };
    // ============================================================
    // Timetable Actions (Realtime Sync & Faculty Auto-Assignment)
    // ============================================================
    const addTimetableSlot = (data) => {
        // Auto-resolve professor from subjects if not explicitly given
        let prof = data.professor?.trim();
        if (!prof && data.subjectId) {
            const sub = subjectsRef.current.find(s => s.id === data.subjectId);
            if (sub)
                prof = sub.professor || sub.teacherName;
        }
        if (!prof && data.subjectName) {
            const sub = subjectsRef.current.find(s => s.name.toLowerCase() === data.subjectName?.toLowerCase());
            if (sub)
                prof = sub.professor || sub.teacherName;
        }
        const newSlot = {
            id: generateId('tt'),
            day: data.day || 'Monday',
            startTime: data.startTime || '09:00',
            endTime: data.endTime || '10:00',
            subjectId: data.subjectId,
            subjectCode: data.subjectCode,
            subjectName: data.subjectName || 'Lecture / Class',
            room: data.room || '',
            professor: prof || '',
            type: data.type || 'lecture',
            color: data.color || '#3b82f6',
            notes: data.notes || ''
        };
        const nextSlots = [...timetableSlotsRef.current, newSlot];
        timetableSlotsRef.current = nextSlots;
        setTimetableSlots(nextSlots);
        broadcastPostEvent({
            type: 'TIMETABLE_CHANGED',
            payload: { slots: nextSlots, title: `New class added: ${newSlot.subjectName}` }
        });
        logActivity('added timetable class slot', newSlot.subjectName, 'task', newSlot.id);
        // Sync to Supabase & Central Server
        if (supabaseService.isAvailable() || cloudOnlyMode) {
            supabaseService.upsertTimetableSlot(newSlot);
        }
        else {
            fetch('/api/timetable', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(newSlot)
            }).catch(() => { });
        }
        return newSlot;
    };
    const updateTimetableSlot = (id, data) => {
        const existingSlot = timetableSlotsRef.current.find(s => s.id === id);
        if (!existingSlot)
            return;
        let prof = data.professor !== undefined ? data.professor.trim() : existingSlot.professor;
        if (!prof && (data.subjectId || existingSlot.subjectId)) {
            const sub = subjectsRef.current.find(subItem => subItem.id === (data.subjectId || existingSlot.subjectId));
            if (sub)
                prof = sub.professor || sub.teacherName;
        }
        const updatedSlot = { ...existingSlot, ...data, professor: prof };
        const nextSlots = timetableSlotsRef.current.map(s => (s.id === id ? updatedSlot : s));
        timetableSlotsRef.current = nextSlots;
        setTimetableSlots(nextSlots);
        broadcastPostEvent({
            type: 'TIMETABLE_CHANGED',
            payload: { slots: nextSlots, title: 'Class timetable slot updated' }
        });
        if (supabaseService.isAvailable() || cloudOnlyMode) {
            supabaseService.upsertTimetableSlot(updatedSlot);
        }
        else {
            fetch(`/api/timetable/${id}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(updatedSlot)
            }).catch(() => { });
        }
    };
    const deleteTimetableSlot = (id) => {
        const nextSlots = timetableSlotsRef.current.filter(s => s.id !== id);
        timetableSlotsRef.current = nextSlots;
        setTimetableSlots(nextSlots);
        broadcastPostEvent({
            type: 'TIMETABLE_CHANGED',
            payload: { slots: nextSlots, title: 'Class slot removed' }
        });
        if (supabaseService.isAvailable() || cloudOnlyMode) {
            supabaseService.deleteTimetableSlot(id);
        }
        else {
            fetch(`/api/timetable/${id}`, { method: 'DELETE' }).catch(() => { });
        }
    };
    // ============================================================
    // Exam Actions
    // ============================================================
    // ============================================================
    // Exam Actions
    // ============================================================
    const createExam = (data) => {
        const newExam = {
            id: generateId('exam'),
            subjectId: data.subjectId,
            title: data.title || 'New Exam',
            examDate: data.examDate || getTodayStr(),
            examTime: data.examTime || '10:00',
            venue: data.venue,
            difficulty: data.difficulty || 'moderate',
            preparationPercent: data.preparationPercent || 0,
            targetScore: data.targetScore,
            topics: data.topics || [],
            notes: data.notes || '',
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString()
        };
        const nextExams = [newExam, ...examsRef.current];
        examsRef.current = nextExams;
        setExams(nextExams);
        broadcastPostEvent({ type: 'EXAMS_CHANGED', payload: { exams: nextExams } });
        logActivity('added exam', newExam.title, 'exam', newExam.id);
        if (supabaseService.isAvailable() || cloudOnlyMode)
            supabaseService.upsertExam(newExam);
        else
            fetch('/api/exams', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(newExam) }).catch(() => { });
        return newExam;
    };
    const updateExam = (id, data) => {
        const existing = examsRef.current.find(e => e.id === id);
        if (!existing)
            return;
        const updated = { ...existing, ...data, updatedAt: new Date().toISOString() };
        const nextExams = examsRef.current.map(e => (e.id === id ? updated : e));
        examsRef.current = nextExams;
        setExams(nextExams);
        broadcastPostEvent({ type: 'EXAMS_CHANGED', payload: { exams: nextExams } });
        if (supabaseService.isAvailable() || cloudOnlyMode)
            supabaseService.upsertExam(updated);
        else
            fetch(`/api/exams/${id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(updated) }).catch(() => { });
    };
    const deleteExam = (id) => {
        const nextExams = examsRef.current.filter(e => e.id !== id);
        examsRef.current = nextExams;
        setExams(nextExams);
        broadcastPostEvent({ type: 'EXAMS_CHANGED', payload: { exams: nextExams } });
        if (supabaseService.isAvailable() || cloudOnlyMode)
            supabaseService.deleteExam(id);
        else
            fetch(`/api/exams/${id}`, { method: 'DELETE' }).catch(() => { });
    };
    // ============================================================
    // Goal Actions
    // ============================================================
    const createGoal = (data) => {
        const newGoal = {
            id: generateId('goal'),
            title: data.title || 'New Goal',
            description: data.description,
            subjectId: data.subjectId,
            targetValue: data.targetValue,
            currentValue: data.currentValue || 0,
            unit: data.unit || '',
            deadline: data.deadline,
            status: data.status || 'active',
            linkedTaskIds: data.linkedTaskIds || [],
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString()
        };
        const nextGoals = [newGoal, ...goalsRef.current];
        goalsRef.current = nextGoals;
        setGoals(nextGoals);
        broadcastPostEvent({ type: 'GOALS_CHANGED', payload: { goals: nextGoals } });
        logActivity('created goal', newGoal.title, 'goal', newGoal.id);
        if (supabaseService.isAvailable() || cloudOnlyMode)
            supabaseService.upsertGoal(newGoal);
        else
            fetch('/api/goals', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(newGoal) }).catch(() => { });
        return newGoal;
    };
    const updateGoal = (id, data) => {
        const existing = goalsRef.current.find(g => g.id === id);
        if (!existing)
            return;
        const updated = { ...existing, ...data, updatedAt: new Date().toISOString() };
        const nextGoals = goalsRef.current.map(g => (g.id === id ? updated : g));
        goalsRef.current = nextGoals;
        setGoals(nextGoals);
        broadcastPostEvent({ type: 'GOALS_CHANGED', payload: { goals: nextGoals } });
        if (supabaseService.isAvailable() || cloudOnlyMode)
            supabaseService.upsertGoal(updated);
        else
            fetch(`/api/goals/${id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(updated) }).catch(() => { });
    };
    const deleteGoal = (id) => {
        const nextGoals = goalsRef.current.filter(g => g.id !== id);
        goalsRef.current = nextGoals;
        setGoals(nextGoals);
        broadcastPostEvent({ type: 'GOALS_CHANGED', payload: { goals: nextGoals } });
        if (supabaseService.isAvailable() || cloudOnlyMode)
            supabaseService.deleteGoal(id);
        else
            fetch(`/api/goals/${id}`, { method: 'DELETE' }).catch(() => { });
    };
    // ============================================================
    // Note Actions
    // ============================================================
    const createNote = (data) => {
        const newNote = {
            id: generateId('note'),
            title: data.title || 'Untitled Note',
            content: data.content || '',
            subjectId: data.subjectId,
            examId: data.examId,
            taskId: data.taskId,
            tags: data.tags || [],
            isPinned: data.isPinned || false,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString()
        };
        const nextNotes = [newNote, ...notesRef.current];
        notesRef.current = nextNotes;
        setNotes(nextNotes);
        broadcastPostEvent({ type: 'NOTES_CHANGED', payload: { notes: nextNotes } });
        logActivity('created note', newNote.title, 'note', newNote.id);
        if (supabaseService.isAvailable() || cloudOnlyMode)
            supabaseService.upsertNote(newNote);
        else
            fetch('/api/notes', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(newNote) }).catch(() => { });
        return newNote;
    };
    const updateNote = (id, data) => {
        const existing = notesRef.current.find(n => n.id === id);
        if (!existing)
            return;
        const updated = { ...existing, ...data, updatedAt: new Date().toISOString() };
        const nextNotes = notesRef.current.map(n => (n.id === id ? updated : n));
        notesRef.current = nextNotes;
        setNotes(nextNotes);
        broadcastPostEvent({ type: 'NOTES_CHANGED', payload: { notes: nextNotes } });
        if (supabaseService.isAvailable() || cloudOnlyMode)
            supabaseService.upsertNote(updated);
        else
            fetch(`/api/notes/${id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(updated) }).catch(() => { });
    };
    const deleteNote = (id) => {
        const nextNotes = notesRef.current.filter(n => n.id !== id);
        notesRef.current = nextNotes;
        setNotes(nextNotes);
        broadcastPostEvent({ type: 'NOTES_CHANGED', payload: { notes: nextNotes } });
        if (supabaseService.isAvailable() || cloudOnlyMode)
            supabaseService.deleteNote(id);
        else
            fetch(`/api/notes/${id}`, { method: 'DELETE' }).catch(() => { });
    };
    // ============================================================
    // Resource Actions
    // ============================================================
    const createResource = (data) => {
        const newResource = {
            id: generateId('res'),
            title: data.title || 'New Resource',
            url: data.url,
            type: data.type || 'website',
            subjectId: data.subjectId,
            topic: data.topic,
            tags: data.tags || [],
            notes: data.notes,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString()
        };
        const nextRes = [newResource, ...resourcesRef.current];
        resourcesRef.current = nextRes;
        setResources(nextRes);
        broadcastPostEvent({ type: 'RESOURCES_CHANGED', payload: { resources: nextRes } });
        if (supabaseService.isAvailable() || cloudOnlyMode)
            supabaseService.upsertResource(newResource);
        else
            fetch('/api/resources', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(newResource) }).catch(() => { });
        return newResource;
    };
    const updateResource = (id, data) => {
        const existing = resourcesRef.current.find(r => r.id === id);
        if (!existing)
            return;
        const updated = { ...existing, ...data, updatedAt: new Date().toISOString() };
        const nextRes = resourcesRef.current.map(r => (r.id === id ? updated : r));
        resourcesRef.current = nextRes;
        setResources(nextRes);
        broadcastPostEvent({ type: 'RESOURCES_CHANGED', payload: { resources: nextRes } });
        if (supabaseService.isAvailable() || cloudOnlyMode)
            supabaseService.upsertResource(updated);
        else
            fetch(`/api/resources/${id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(updated) }).catch(() => { });
    };
    const deleteResource = (id) => {
        const nextRes = resourcesRef.current.filter(r => r.id !== id);
        resourcesRef.current = nextRes;
        setResources(nextRes);
        broadcastPostEvent({ type: 'RESOURCES_CHANGED', payload: { resources: nextRes } });
        if (supabaseService.isAvailable() || cloudOnlyMode)
            supabaseService.deleteResource(id);
        else
            fetch(`/api/resources/${id}`, { method: 'DELETE' }).catch(() => { });
    };
    // ============================================================
    // Revision Topic Actions
    // ============================================================
    const createRevisionTopic = (data) => {
        const newTopic = {
            id: generateId('rev'),
            title: data.title || 'New Topic',
            subjectId: data.subjectId,
            examId: data.examId,
            status: data.status || 'not_started',
            difficulty: data.difficulty || 'moderate',
            notes: data.notes,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString()
        };
        const nextTopics = [newTopic, ...revisionTopicsRef.current];
        revisionTopicsRef.current = nextTopics;
        setRevisionTopics(nextTopics);
        broadcastPostEvent({ type: 'REVISION_CHANGED', payload: { revisionTopics: nextTopics } });
        if (supabaseService.isAvailable() || cloudOnlyMode)
            supabaseService.upsertRevisionTopic(newTopic);
        else
            fetch('/api/revision-topics', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(newTopic) }).catch(() => { });
        return newTopic;
    };
    const updateRevisionTopic = (id, data) => {
        const existing = revisionTopicsRef.current.find(r => r.id === id);
        if (!existing)
            return;
        const updated = { ...existing, ...data, updatedAt: new Date().toISOString() };
        const nextTopics = revisionTopicsRef.current.map(r => (r.id === id ? updated : r));
        revisionTopicsRef.current = nextTopics;
        setRevisionTopics(nextTopics);
        broadcastPostEvent({ type: 'REVISION_CHANGED', payload: { revisionTopics: nextTopics } });
        if (supabaseService.isAvailable() || cloudOnlyMode)
            supabaseService.upsertRevisionTopic(updated);
        else
            fetch(`/api/revision-topics/${id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(updated) }).catch(() => { });
    };
    const deleteRevisionTopic = (id) => {
        const nextTopics = revisionTopicsRef.current.filter(r => r.id !== id);
        revisionTopicsRef.current = nextTopics;
        setRevisionTopics(nextTopics);
        broadcastPostEvent({ type: 'REVISION_CHANGED', payload: { revisionTopics: nextTopics } });
        if (supabaseService.isAvailable() || cloudOnlyMode)
            supabaseService.deleteRevisionTopic(id);
        else
            fetch(`/api/revision-topics/${id}`, { method: 'DELETE' }).catch(() => { });
    };
    // ============================================================
    // Daily Plan Actions
    // ============================================================
    const saveDailyPlan = (plan) => {
        const existing = dailyPlansRef.current.findIndex(p => p.date === plan.date);
        const updated = existing >= 0
            ? dailyPlansRef.current.map((p, idx) => idx === existing ? plan : p)
            : [plan, ...dailyPlansRef.current];
        dailyPlansRef.current = updated;
        setDailyPlans(updated);
        broadcastPostEvent({ type: 'DAILY_PLANS_CHANGED', payload: { dailyPlans: updated } });
        if (supabaseService.isAvailable() || cloudOnlyMode)
            supabaseService.upsertDailyPlan(plan);
        else
            fetch('/api/daily-plans', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(plan) }).catch(() => { });
    };
    const getTodayPlan = () => {
        return dailyPlans.find(p => p.date === getTodayStr()) || null;
    };
    // ============================================================
    // Notification Actions
    // ============================================================
    const markNotificationRead = async (id) => {
        setNotifications(prev => prev.map(n => n.id === id ? { ...n, isRead: true, readAt: new Date().toISOString() } : n));
    };
    const markAllNotificationsRead = async () => {
        setNotifications(prev => prev.map(n => ({ ...n, isRead: true, readAt: new Date().toISOString() })));
    };
    const deleteNotification = async (id) => {
        setNotifications(prev => prev.filter(n => n.id !== id));
    };
    const clearAllNotifications = async () => {
        setNotifications([]);
    };
    // ============================================================
    // Focus Sessions
    // ============================================================
    const addFocusSession = async (session) => {
        const newSession = {
            id: generateId('foc'),
            userId: authUser?.studentId || 'student',
            taskId: session.taskId,
            taskTitle: session.taskTitle,
            subjectId: session.subjectId,
            durationMinutes: session.durationMinutes,
            sessionType: 'pomodoro',
            completed: true,
            startedAt: new Date(Date.now() - session.durationMinutes * 60000).toISOString(),
            completedAt: new Date().toISOString()
        };
        const nextFocus = [newSession, ...focusSessionsRef.current];
        focusSessionsRef.current = nextFocus;
        setFocusSessions(nextFocus);
        broadcastPostEvent({ type: 'FOCUS_CHANGED', payload: { focusSessions: nextFocus } });
        if (supabaseService.isAvailable() || cloudOnlyMode)
            supabaseService.upsertFocusSession(newSession);
        else
            fetch('/api/focus-sessions', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(newSession) }).catch(() => { });
        triggerCompletionConfetti();
        logActivity(`completed ${session.durationMinutes}m focus session`, session.taskTitle || 'Free study', 'task', session.taskId || 'free');
    };
    // ============================================================
    // Preferences
    // ============================================================
    const updateNotificationPreferences = async (prefs) => {
        setPreferences(prev => ({ ...prev, ...prefs }));
    };
    const updateStudyPreferences = (prefs) => {
        setStudyPreferences(prev => ({ ...prev, ...prefs }));
    };
    // ============================================================
    // Announcements (CR Board — preserved with passcode)
    // ============================================================
    const createAnnouncement = async (annData, passcode) => {
        if ((passcode || '').trim() !== 'iamcr') {
            return { success: false, error: 'Incorrect CR authorization passcode. Announcement posting denied.' };
        }
        const newAnn = {
            id: generateId('ann'),
            title: annData.title || 'Class Announcement',
            content: annData.content || '',
            authorName: annData.authorName || 'Class Representative (CR)',
            authorRole: 'Class Representative (CR)',
            subjectId: annData.subjectId,
            isPinned: annData.isPinned || false,
            priority: annData.priority || 'normal',
            createdAt: new Date().toISOString(),
            isRead: false
        };
        setAnnouncements(prev => [newAnn, ...prev]);
        if (supabaseService.isAvailable() || cloudOnlyMode)
            supabaseService.upsertAnnouncement(newAnn);
        else
            fetch('/api/announcements', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(newAnn) }).catch(() => { });
        const subjectObj = subjects.find(s => s.id === newAnn.subjectId);
        const newNotif = {
            id: generateId('notif'),
            userId: 'student',
            type: 'TASK_CREATED',
            title: `CR: ${newAnn.title}`,
            message: `By ${newAnn.authorName}${subjectObj ? ` (${subjectObj.code})` : ''}: ${newAnn.content}`,
            scheduledAt: new Date().toISOString(),
            sentAt: new Date().toISOString(),
            isRead: false,
            severity: newAnn.priority === 'urgent' ? 'danger' : 'info'
        };
        setNotifications(prev => [newNotif, ...prev]);
        triggerWebsiteNotification({
            type: 'announcement',
            title: newAnn.title,
            message: newAnn.content,
            authorName: newAnn.authorName,
            subjectName: subjectObj?.name,
            subjectCode: subjectObj?.code,
            subjectColor: subjectObj?.color,
            priority: newAnn.priority,
            announcementId: newAnn.id,
            chimeType: newAnn.priority === 'urgent' ? 'alert' : 'warning',
            broadcast: true
        });
        return { success: true, data: newAnn };
    };
    const updateAnnouncement = async (annId, data) => {
        const existing = announcements.find(a => a.id === annId);
        if (!existing)
            return;
        const updated = { ...existing, ...data };
        setAnnouncements(prev => prev.map(a => (a.id === annId ? updated : a)));
        if (supabaseService.isAvailable() || cloudOnlyMode) {
            await supabaseService.upsertAnnouncement(updated);
        }
        else {
            fetch(`/api/announcements/${annId}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(updated)
            }).catch(() => { });
        }
    };
    const deleteAnnouncement = async (annId, passcode) => {
        if (passcode !== undefined && (passcode || '').trim() !== 'iamcr') {
            return { success: false, error: 'Incorrect authorization passcode. Deletion denied.' };
        }
        setAnnouncements(prev => prev.filter(a => a.id !== annId));
        if (supabaseService.isAvailable() || cloudOnlyMode)
            supabaseService.deleteAnnouncement(annId);
        else
            fetch(`/api/announcements/${annId}`, { method: 'DELETE' }).catch(() => { });
        return { success: true };
    };
    const markAnnouncementRead = async (annId) => {
        setAnnouncements(prev => prev.map(a => a.id === annId ? { ...a, isRead: true } : a));
    };
    const markAllAnnouncementsRead = async () => {
        setAnnouncements(prev => prev.map(a => ({ ...a, isRead: true })));
    };
    const toggleAnnouncementRead = async (annId) => {
        setAnnouncements(prev => prev.map(a => a.id === annId ? { ...a, isRead: !a.isRead } : a));
    };
    const unreadAnnouncementsCount = useMemo(() => announcements.filter(a => !a.isRead).length, [announcements]);
    // ============================================================
    // Data Management
    // ============================================================
    const clearAllData = () => {
        setTasks([]);
        setAnnouncements([]);
        setNotifications([]);
        setActivities([]);
        setFocusSessions([]);
        setExams([]);
        setGoals([]);
        setNotes([]);
        setResources([]);
        setRevisionTopics([]);
        setDailyPlans([]);
        storage.clearAll();
    };
    const exportData = () => ({
        version: '2.0',
        exportedAt: new Date().toISOString(),
        tasks,
        subjects,
        exams,
        goals,
        notes,
        resources,
        revisionTopics,
        dailyPlans,
        focusSessions,
        preferences,
        studyPreferences
    });
    const importData = (data) => {
        try {
            if (!data || typeof data !== 'object') {
                return { success: false, error: 'Invalid data format' };
            }
            if (Array.isArray(data.tasks))
                setTasks(data.tasks);
            if (Array.isArray(data.subjects))
                setSubjects(data.subjects);
            if (Array.isArray(data.exams))
                setExams(data.exams);
            if (Array.isArray(data.goals))
                setGoals(data.goals);
            if (Array.isArray(data.notes))
                setNotes(data.notes);
            if (Array.isArray(data.resources))
                setResources(data.resources);
            if (Array.isArray(data.revisionTopics))
                setRevisionTopics(data.revisionTopics);
            if (Array.isArray(data.dailyPlans))
                setDailyPlans(data.dailyPlans);
            if (Array.isArray(data.focusSessions))
                setFocusSessions(data.focusSessions);
            if (data.preferences)
                setPreferences(p => ({ ...p, ...data.preferences }));
            if (data.studyPreferences)
                setStudyPreferences(p => ({ ...p, ...data.studyPreferences }));
            const summary = [
                data.tasks?.length ? `${data.tasks.length} tasks` : '',
                data.subjects?.length ? `${data.subjects.length} subjects` : '',
                data.exams?.length ? `${data.exams.length} exams` : '',
                data.goals?.length ? `${data.goals.length} goals` : '',
                data.notes?.length ? `${data.notes.length} notes` : '',
                data.resources?.length ? `${data.resources.length} resources` : ''
            ].filter(Boolean).join(', ');
            return { success: true, summary };
        }
        catch (err) {
            return { success: false, error: `Import failed: ${err instanceof Error ? err.message : 'Unknown error'}` };
        }
    };
    // ============================================================
    // Context Value
    // ============================================================
    return (<TaskContext.Provider value={{
            tasks,
            subjects,
            notifications,
            activities,
            focusSessions,
            announcements,
            exams,
            goals,
            notes,
            resources,
            revisionTopics,
            dailyPlans,
            timetableSlots,
            preferences,
            studyPreferences,
            filters,
            setFilters,
            resetFilters,
            filteredTasks,
            selectedTask,
            setSelectedTask,
            isCreateTaskModalOpen,
            setIsCreateTaskModalOpen,
            isCreateSubjectModalOpen,
            setIsCreateSubjectModalOpen,
            isSearchModalOpen,
            setIsSearchModalOpen,
            isNotificationDrawerOpen,
            setIsNotificationDrawerOpen,
            isUnlockAdminModalOpen,
            setIsUnlockAdminModalOpen,
            isAdmin,
            adminRole,
            loginAdmin,
            logoutAdmin,
            pinTask,
            verifyTask,
            createTask,
            updateTask,
            deleteTask,
            toggleTaskComplete,
            toggleSubtask,
            addComment,
            addAttachment,
            addSubject,
            updateSubject,
            deleteSubject,
            addTimetableSlot,
            updateTimetableSlot,
            deleteTimetableSlot,
            createExam,
            updateExam,
            deleteExam,
            createGoal,
            updateGoal,
            deleteGoal,
            createNote,
            updateNote,
            deleteNote,
            createResource,
            updateResource,
            deleteResource,
            createRevisionTopic,
            updateRevisionTopic,
            deleteRevisionTopic,
            saveDailyPlan,
            getTodayPlan,
            markNotificationRead,
            markNotificationAsRead: markNotificationRead,
            markAllNotificationsRead,
            markAllNotificationsAsRead: markAllNotificationsRead,
            deleteNotification,
            clearAllNotifications,
            addFocusSession,
            updateNotificationPreferences,
            updateStudyPreferences,
            createAnnouncement,
            updateAnnouncement,
            deleteAnnouncement,
            markAnnouncementRead,
            markAllAnnouncementsRead,
            toggleAnnouncementRead,
            unreadAnnouncementsCount,
            logActivity,
            browserNotificationPermission,
            enableBrowserNotifications,
            sendTestWebsiteNotification,
            clearAllData,
            exportData,
            importData,
            analytics,
            ticker,
            isSupabaseConnected
        }}>
      {children}
    </TaskContext.Provider>);
};
export const useTasks = () => {
    const context = useContext(TaskContext);
    if (!context) {
        throw new Error('useTasks must be used within a TaskProvider');
    }
    return context;
};
