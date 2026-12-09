import { supabase, isSupabaseConfigured, getSupabaseClient, getSupabaseConfig, getDirectSupabaseConfig, enableSupabaseProxyFallback, isUsingSupabaseProxy, clearSupabaseAuthStorage } from '../lib/supabase';
/**
 * Supabase Data Access Service
 * Synchronizes local state with cloud database tables and enables real-time updates.
 */
// Helper to convert snake_case object keys to camelCase for DB rows
const mapSubjectFromDb = (row) => ({
    id: row.id,
    name: row.name,
    code: row.code,
    teacherName: row.teacher_name || '',
    professor: row.teacher_name || '',
    color: row.color || '#6366f1',
    description: row.description,
    credits: row.credits ?? 3,
    semester: row.semester ?? 1,
    importance: row.importance || 'medium',
    targetGrade: row.target_grade || 'A',
    groupId: row.group_id,
    createdAt: row.created_at || new Date().toISOString(),
    updatedAt: row.updated_at
});
const mapSubjectToDb = (s) => ({
    id: s.id,
    name: s.name,
    code: s.code,
    teacher_name: s.teacherName || s.professor || '',
    color: s.color,
    description: s.description,
    credits: s.credits,
    semester: s.semester,
    importance: s.importance,
    target_grade: s.targetGrade,
    group_id: s.groupId,
    updated_at: new Date().toISOString()
});
const mapTaskFromDb = (row) => ({
    id: row.id,
    title: row.title,
    description: row.description || '',
    type: row.type || 'assignment',
    subjectId: row.subject_id,
    groupId: row.group_id,
    groupName: row.group_name,
    createdById: row.created_by_id || 'usr_student',
    createdByName: row.created_by_name || 'Student',
    assignedToIds: Array.isArray(row.assigned_to_ids) ? row.assigned_to_ids : [],
    dueDate: row.due_date,
    dueTime: row.due_time || '23:59',
    priority: row.priority || 'medium',
    status: row.status || 'not_started',
    progress: row.progress ?? 0,
    difficulty: row.difficulty,
    estimatedDurationMinutes: row.estimated_duration_minutes,
    actualDurationMinutes: row.actual_duration_minutes,
    tags: Array.isArray(row.tags) ? row.tags : [],
    subtasks: Array.isArray(row.subtasks) ? row.subtasks : [],
    attachments: Array.isArray(row.attachments) ? row.attachments : [],
    comments: Array.isArray(row.comments) ? row.comments : [],
    dependencies: Array.isArray(row.dependencies) ? row.dependencies : [],
    reminders: Array.isArray(row.reminders) ? row.reminders : [],
    recurring: row.recurring || 'none',
    notifyTarget: row.notify_target || 'everyone',
    isVerifiedOfficial: Boolean(row.is_verified_official),
    isPinned: Boolean(row.is_pinned),
    officialNote: row.official_note,
    createdAt: row.created_at || new Date().toISOString(),
    updatedAt: row.updated_at || new Date().toISOString(),
    completedAt: row.completed_at
});
const mapTaskToDb = (t) => ({
    id: t.id,
    title: t.title,
    description: t.description ?? '',
    type: t.type ?? 'assignment',
    subject_id: t.subjectId ?? null,
    group_id: t.groupId ?? null,
    group_name: t.groupName ?? null,
    created_by_id: t.createdById ?? 'student',
    created_by_name: t.createdByName ?? 'Student',
    assigned_to_ids: t.assignedToIds || [],
    due_date: t.dueDate,
    due_time: t.dueTime ?? '23:59',
    priority: t.priority ?? 'medium',
    status: t.status ?? 'not_started',
    progress: t.progress ?? 0,
    difficulty: t.difficulty ?? null,
    estimated_duration_minutes: t.estimatedDurationMinutes ?? null,
    actual_duration_minutes: t.actualDurationMinutes ?? null,
    tags: t.tags || [],
    subtasks: t.subtasks || [],
    attachments: t.attachments || [],
    comments: t.comments || [],
    dependencies: t.dependencies || [],
    reminders: t.reminders || [],
    recurring: t.recurring ?? 'none',
    notify_target: t.notifyTarget ?? 'everyone',
    is_verified_official: Boolean(t.isVerifiedOfficial),
    is_pinned: Boolean(t.isPinned),
    official_note: t.officialNote ?? null,
    created_at: t.createdAt || new Date().toISOString(),
    updated_at: new Date().toISOString(),
    completed_at: t.completedAt ?? null
});
let isCloudReachable = false;
let lastConnectionError = null;
const getClient = () => getSupabaseClient() || supabase;
const isNetworkFailure = (err) => {
    const msg = String(err?.message || err || '').toLowerCase();
    return (msg.includes('failed to fetch') ||
        msg.includes('networkerror') ||
        msg.includes('load failed') ||
        msg.includes('fetch failed') ||
        msg.includes('network request failed') ||
        err?.name === 'AbortError' ||
        err?.name === 'TypeError');
};
const isJwtAuthError = (err) => {
    const msg = String(err?.message || '').toLowerCase();
    const code = String(err?.code || '').toUpperCase();
    return (code === 'PGRST301' ||
        msg.includes('jwt') ||
        msg.includes('invalid token') ||
        msg.includes('token is expired') ||
        msg.includes('session_id'));
};
const probeRestEndpoint = async (baseUrl, anonKey) => {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), 8000) : null;
    try {
        const res = await fetch(`${baseUrl}/rest/v1/subjects?select=id&limit=1`, {
            method: 'GET',
            headers: { apikey: anonKey },
            signal: controller?.signal
        });
        if (res.ok) {
            return { ok: true, status: res.status };
        }
        const text = await res.text().catch(() => '');
        return {
            ok: false,
            status: res.status,
            detail: `Supabase returned HTTP ${res.status}${text ? `: ${text.slice(0, 120)}` : ''}`
        };
    }
    catch (err) {
        return {
            ok: false,
            networkError: err?.message || 'Network request failed'
        };
    }
    finally {
        if (timer)
            clearTimeout(timer);
    }
};
export const supabaseService = {
    getLastConnectionError() {
        return lastConnectionError;
    },
    // Verify real connectivity to Supabase (bypasses stale user JWTs and falls back to same-origin /api/supabase proxy if browser blocks *.supabase.co)
    async verifyConnection() {
        if (!isSupabaseConfigured()) {
            isCloudReachable = false;
            lastConnectionError = 'Supabase URL or API key is missing in environment configuration.';
            return false;
        }
        const { supabaseUrl, supabaseAnonKey } = getSupabaseConfig();
        const directProbe = await probeRestEndpoint(supabaseUrl, supabaseAnonKey);
        if (directProbe.ok) {
            lastConnectionError = null;
            isCloudReachable = true;
            return true;
        }
        // If direct browser -> *.supabase.co failed at network/DNS/TLS level, try same-origin backend proxy
        if (directProbe.networkError &&
            !isUsingSupabaseProxy() &&
            typeof window !== 'undefined' &&
            window.location?.origin) {
            const proxyUrl = `${window.location.origin}/api/supabase`;
            const { supabaseAnonKey: directKey } = getDirectSupabaseConfig();
            const proxyProbe = await probeRestEndpoint(proxyUrl, directKey);
            if (proxyProbe.ok) {
                enableSupabaseProxyFallback();
                lastConnectionError = null;
                isCloudReachable = true;
                return true;
            }
            lastConnectionError = `Unable to reach Supabase directly (${directProbe.networkError}) or via server proxy (${proxyProbe.networkError || proxyProbe.detail || 'failed'}).`;
            isCloudReachable = false;
            return false;
        }
        lastConnectionError = directProbe.detail || directProbe.networkError || 'Unable to connect to Supabase database.';
        isCloudReachable = false;
        return false;
    },
    // Check availability
    isAvailable() {
        return isSupabaseConfigured() && getClient() !== null && isCloudReachable;
    },
    setReachable(status) {
        isCloudReachable = status;
    },
    // --- Subjects ---
    async fetchSubjects() {
        if (!this.isAvailable())
            return null;
        try {
            const { data, error } = await getClient().from('subjects').select('*').order('created_at', { ascending: true });
            if (error) {
                console.warn('Error fetching subjects from Supabase:', error.message);
                isCloudReachable = false;
                return null;
            }
            return (data || []).map(mapSubjectFromDb);
        }
        catch (e) {
            console.warn('Network error reaching Supabase:', e);
            isCloudReachable = false;
            return null;
        }
    },
    async upsertSubject(subject) {
        const client = getClient();
        if (!isSupabaseConfigured() || !client)
            return false;
        const dbRow = mapSubjectToDb(subject);
        const { error } = await client.from('subjects').upsert(dbRow);
        if (error) {
            console.error('Error upserting subject to Supabase:', error);
            return false;
        }
        return true;
    },
    async deleteSubject(id) {
        const client = getClient();
        if (!isSupabaseConfigured() || !client)
            return false;
        const { error } = await client.from('subjects').delete().eq('id', id);
        if (error) {
            console.error('Error deleting subject from Supabase:', error);
            return false;
        }
        return true;
    },
    // --- Tasks ---
    async fetchTasks() {
        if (!this.isAvailable())
            return null;
        try {
            const { data, error } = await getClient().from('tasks').select('*').order('created_at', { ascending: false });
            if (error) {
                console.warn('Error fetching tasks from Supabase:', error.message);
                isCloudReachable = false;
                return null;
            }
            return (data || []).map(mapTaskFromDb);
        }
        catch (e) {
            console.warn('Network error reaching Supabase:', e);
            isCloudReachable = false;
            return null;
        }
    },
    async upsertTask(task) {
        const client = getClient();
        if (!isSupabaseConfigured() || !client)
            return false;
        const dbRow = mapTaskToDb(task);
        const { error } = await client.from('tasks').upsert(dbRow);
        if (error) {
            console.error('Error upserting task to Supabase:', error);
            return false;
        }
        return true;
    },
    async deleteTask(id) {
        const client = getClient();
        if (!isSupabaseConfigured() || !client)
            return false;
        const { error } = await client.from('tasks').delete().eq('id', id);
        if (error) {
            console.error('Error deleting task from Supabase:', error);
            return false;
        }
        return true;
    },
    // --- Exams ---
    async fetchExams() {
        if (!this.isAvailable())
            return [];
        const { data, error } = await getClient().from('exams').select('*');
        if (error)
            return [];
        return (data || []).map(row => ({
            id: row.id,
            subjectId: row.subject_id,
            title: row.title,
            examDate: row.exam_date,
            examTime: row.exam_time,
            venue: row.venue,
            difficulty: row.difficulty,
            preparationPercent: row.preparation_percent ?? 0,
            targetScore: row.target_score,
            topics: row.topics || [],
            notes: row.notes,
            createdAt: row.created_at,
            updatedAt: row.updated_at
        }));
    },
    async upsertExam(exam) {
        const client = getClient();
        if (!isSupabaseConfigured() || !client)
            return false;
        const { error } = await client.from('exams').upsert({
            id: exam.id,
            subject_id: exam.subjectId,
            title: exam.title,
            exam_date: exam.examDate,
            exam_time: exam.examTime,
            venue: exam.venue,
            difficulty: exam.difficulty,
            preparation_percent: exam.preparationPercent,
            target_score: exam.targetScore,
            topics: exam.topics || [],
            notes: exam.notes,
            updated_at: new Date().toISOString()
        });
        return !error;
    },
    async deleteExam(id) {
        const client = getClient();
        if (!isSupabaseConfigured() || !client)
            return false;
        const { error } = await client.from('exams').delete().eq('id', id);
        return !error;
    },
    // --- Goals ---
    async fetchGoals() {
        if (!this.isAvailable())
            return [];
        const { data, error } = await getClient().from('goals').select('*');
        if (error)
            return [];
        return (data || []).map(row => ({
            id: row.id,
            title: row.title,
            description: row.description,
            subjectId: row.subject_id,
            targetValue: row.target_value,
            currentValue: row.current_value ?? 0,
            unit: row.unit,
            deadline: row.deadline,
            status: row.status || 'active',
            linkedTaskIds: row.linked_task_ids || [],
            createdAt: row.created_at,
            updatedAt: row.updated_at
        }));
    },
    async upsertGoal(goal) {
        const client = getClient();
        if (!isSupabaseConfigured() || !client)
            return false;
        const { error } = await client.from('goals').upsert({
            id: goal.id,
            title: goal.title,
            description: goal.description,
            subject_id: goal.subjectId,
            target_value: goal.targetValue,
            current_value: goal.currentValue,
            unit: goal.unit,
            deadline: goal.deadline,
            status: goal.status,
            linked_task_ids: goal.linkedTaskIds || [],
            updated_at: new Date().toISOString()
        });
        return !error;
    },
    async deleteGoal(id) {
        const client = getClient();
        if (!isSupabaseConfigured() || !client)
            return false;
        const { error } = await client.from('goals').delete().eq('id', id);
        return !error;
    },
    // --- Notes ---
    async fetchNotes() {
        if (!this.isAvailable())
            return [];
        const { data, error } = await getClient().from('notes').select('*');
        if (error)
            return [];
        return (data || []).map(row => ({
            id: row.id,
            title: row.title,
            content: row.content,
            subjectId: row.subject_id,
            examId: row.exam_id,
            taskId: row.task_id,
            tags: row.tags || [],
            isPinned: Boolean(row.is_pinned),
            createdAt: row.created_at,
            updatedAt: row.updated_at
        }));
    },
    async upsertNote(note) {
        const client = getClient();
        if (!isSupabaseConfigured() || !client)
            return false;
        const { error } = await client.from('notes').upsert({
            id: note.id,
            title: note.title,
            content: note.content,
            subject_id: note.subjectId,
            exam_id: note.examId,
            task_id: note.taskId,
            tags: note.tags || [],
            is_pinned: note.isPinned,
            updated_at: new Date().toISOString()
        });
        return !error;
    },
    async deleteNote(id) {
        const client = getClient();
        if (!isSupabaseConfigured() || !client)
            return false;
        const { error } = await client.from('notes').delete().eq('id', id);
        return !error;
    },
    // --- Resources ---
    async fetchResources() {
        if (!this.isAvailable())
            return [];
        const { data, error } = await getClient().from('resources').select('*');
        if (error)
            return [];
        return (data || []).map(row => ({
            id: row.id,
            title: row.title,
            url: row.url,
            type: row.type,
            subjectId: row.subject_id,
            topic: row.topic,
            tags: row.tags || [],
            notes: row.notes,
            createdAt: row.created_at,
            updatedAt: row.updated_at
        }));
    },
    async upsertResource(res) {
        const client = getClient();
        if (!isSupabaseConfigured() || !client)
            return false;
        const { error } = await client.from('resources').upsert({
            id: res.id,
            title: res.title,
            url: res.url,
            type: res.type,
            subject_id: res.subjectId,
            topic: res.topic,
            tags: res.tags || [],
            notes: res.notes,
            updated_at: new Date().toISOString()
        });
        return !error;
    },
    async deleteResource(id) {
        const client = getClient();
        if (!isSupabaseConfigured() || !client)
            return false;
        const { error } = await client.from('resources').delete().eq('id', id);
        return !error;
    },
    // --- Timetable Slots ---
    async fetchTimetableSlots() {
        if (!this.isAvailable())
            return null;
        try {
            const { data, error } = await getClient().from('timetable_slots').select('*').order('created_at', { ascending: true });
            if (error) {
                console.warn('Error fetching timetable slots from Supabase:', error.message);
                isCloudReachable = false;
                return null;
            }
            return (data || []).map(row => ({
                id: row.id,
                day: row.day,
                startTime: row.start_time,
                endTime: row.end_time,
                subjectId: row.subject_id,
                subjectCode: row.subject_code,
                subjectName: row.subject_name,
                room: row.room || '',
                professor: row.professor || '',
                type: row.type || 'lecture',
                color: row.color || '#3b82f6',
                notes: row.notes || ''
            }));
        }
        catch (e) {
            console.warn('Network error reaching Supabase:', e);
            isCloudReachable = false;
            return null;
        }
    },
    async upsertTimetableSlot(slot) {
        const client = getClient();
        if (!isSupabaseConfigured() || !client)
            return false;
        const { error } = await client.from('timetable_slots').upsert({
            id: slot.id,
            day: slot.day,
            start_time: slot.startTime,
            end_time: slot.endTime,
            subject_id: slot.subjectId,
            subject_code: slot.subjectCode,
            subject_name: slot.subjectName,
            room: slot.room,
            professor: slot.professor,
            type: slot.type,
            color: slot.color,
            notes: slot.notes,
            updated_at: new Date().toISOString()
        });
        if (error) {
            console.error('Error upserting timetable slot to Supabase:', error);
            return false;
        }
        return true;
    },
    async deleteTimetableSlot(id) {
        const client = getClient();
        if (!isSupabaseConfigured() || !client)
            return false;
        const { error } = await client.from('timetable_slots').delete().eq('id', id);
        if (error) {
            console.error('Error deleting timetable slot from Supabase:', error);
            return false;
        }
        return true;
    },
    // --- Revision Topics ---
    async fetchRevisionTopics() {
        if (!this.isAvailable())
            return [];
        const { data, error } = await getClient().from('revision_topics').select('*');
        if (error)
            return [];
        return (data || []).map(row => ({
            id: row.id,
            title: row.title,
            subjectId: row.subject_id,
            examId: row.exam_id,
            status: row.status || 'not_started',
            difficulty: row.difficulty,
            learnedAt: row.learned_at,
            revision1At: row.revision1_at,
            revision2At: row.revision2_at,
            revision3At: row.revision3_at,
            masteredAt: row.mastered_at,
            nextRevisionDue: row.next_revision_due,
            notes: row.notes,
            createdAt: row.created_at,
            updatedAt: row.updated_at
        }));
    },
    async upsertRevisionTopic(topic) {
        const client = getClient();
        if (!isSupabaseConfigured() || !client)
            return false;
        const { error } = await client.from('revision_topics').upsert({
            id: topic.id,
            title: topic.title,
            subject_id: topic.subjectId,
            exam_id: topic.examId,
            status: topic.status,
            difficulty: topic.difficulty,
            learned_at: topic.learnedAt,
            revision1_at: topic.revision1At,
            revision2_at: topic.revision2At,
            revision3_at: topic.revision3At,
            mastered_at: topic.masteredAt,
            next_revision_due: topic.nextRevisionDue,
            notes: topic.notes,
            updated_at: new Date().toISOString()
        });
        return !error;
    },
    async deleteRevisionTopic(id) {
        const client = getClient();
        if (!isSupabaseConfigured() || !client)
            return false;
        const { error } = await client.from('revision_topics').delete().eq('id', id);
        return !error;
    },
    // --- Announcements ---
    async fetchAnnouncements() {
        if (!this.isAvailable())
            return null;
        try {
            const { data, error } = await getClient().from('announcements').select('*').order('created_at', { ascending: false });
            if (error) {
                console.warn('Error fetching announcements from Supabase:', error.message);
                isCloudReachable = false;
                return null;
            }
            return (data || []).map(row => ({
                id: row.id,
                title: row.title,
                content: row.content,
                authorName: row.author_name || 'Class Representative',
                authorRole: row.author_role || 'CR',
                subjectId: row.subject_id,
                isPinned: Boolean(row.is_pinned),
                priority: row.priority || 'normal',
                createdAt: row.created_at,
                expiresAt: row.expires_at,
                isRead: Boolean(row.is_read)
            }));
        }
        catch (e) {
            console.warn('Network error reaching Supabase:', e);
            isCloudReachable = false;
            return null;
        }
    },
    async upsertAnnouncement(ann) {
        const client = getClient();
        if (!isSupabaseConfigured() || !client)
            return false;
        const { error } = await client.from('announcements').upsert({
            id: ann.id,
            title: ann.title,
            content: ann.content,
            author_name: ann.authorName,
            author_role: ann.authorRole,
            subject_id: ann.subjectId,
            is_pinned: ann.isPinned,
            priority: ann.priority,
            expires_at: ann.expiresAt,
            is_read: ann.isRead
        });
        return !error;
    },
    async deleteAnnouncement(id) {
        const client = getClient();
        if (!isSupabaseConfigured() || !client)
            return false;
        const { error } = await client.from('announcements').delete().eq('id', id);
        return !error;
    },
    // --- Daily Plans ---
    async fetchDailyPlans() {
        if (!this.isAvailable())
            return [];
        const { data, error } = await getClient().from('daily_plans').select('*');
        if (error)
            return [];
        return (data || []).map(row => ({
            date: row.date,
            sessions: row.sessions || [],
            totalStudyMinutes: row.total_study_minutes || 0,
            isReviewed: Boolean(row.is_reviewed),
            reviewedAt: row.reviewed_at
        }));
    },
    async upsertDailyPlan(plan) {
        const client = getClient();
        if (!isSupabaseConfigured() || !client)
            return false;
        const { error } = await client.from('daily_plans').upsert({
            date: plan.date,
            sessions: plan.sessions || [],
            total_study_minutes: plan.totalStudyMinutes,
            is_reviewed: plan.isReviewed,
            reviewed_at: plan.reviewedAt
        });
        return !error;
    },
    // --- Focus Sessions ---
    async fetchFocusSessions() {
        if (!this.isAvailable())
            return [];
        const { data, error } = await getClient().from('focus_sessions').select('*').order('started_at', { ascending: false });
        if (error)
            return [];
        return (data || []).map(row => ({
            id: row.id,
            userId: row.user_id,
            taskId: row.task_id,
            taskTitle: row.task_title,
            subjectId: row.subject_id,
            durationMinutes: row.duration_minutes,
            sessionType: row.session_type,
            completed: Boolean(row.completed),
            startedAt: row.started_at,
            completedAt: row.completed_at
        }));
    },
    async upsertFocusSession(session) {
        const client = getClient();
        if (!isSupabaseConfigured() || !client)
            return false;
        const { error } = await client.from('focus_sessions').upsert({
            id: session.id,
            user_id: session.userId || 'usr_student',
            task_id: session.taskId,
            task_title: session.taskTitle,
            subject_id: session.subjectId,
            duration_minutes: session.durationMinutes,
            session_type: session.sessionType || 'pomodoro',
            completed: session.completed,
            started_at: session.startedAt,
            completed_at: session.completedAt
        });
        return !error;
    },
    // --- Authorized Students Roster ---
    async fetchAuthorizedStudents() {
        const client = getClient();
        if (!isSupabaseConfigured() || !client)
            return [];
        const { data, error } = await client.from('authorized_students').select('*').order('student_id', { ascending: true });
        if (error)
            return [];
        return (data || []).map(row => ({
            studentId: row.student_id,
            fullName: row.full_name,
            registrationCode: row.registration_code || 'MSCIT2026',
            isRegistered: Boolean(row.is_registered),
            registeredAt: row.registered_at
        }));
    },
    async adminManageStudent(params) {
        const client = getClient();
        if (!isSupabaseConfigured() || !client) {
            return { success: false, error: 'Supabase is not configured.' };
        }
        const { data, error } = await client.rpc('admin_manage_student', {
            p_action: params.action,
            p_student_id: params.studentId.trim(),
            p_full_name: params.fullName !== undefined ? params.fullName.trim() : null,
            p_password: params.password ?? null,
            p_new_student_id: params.newStudentId !== undefined ? params.newStudentId.trim() : null
        });
        if (error) {
            return { success: false, error: error.message };
        }
        if (!data?.success) {
            return { success: false, error: data?.error || 'Student update failed.' };
        }
        return { success: true };
    },
    async upsertAuthorizedStudent(student) {
        const client = getClient();
        if (!isSupabaseConfigured() || !client)
            return false;
        const { error } = await client.from('authorized_students').upsert({
            student_id: student.studentId,
            full_name: student.fullName,
            registration_code: student.registrationCode || 'MSCIT2026',
            is_registered: Boolean(student.isRegistered),
            registered_at: student.registeredAt || null
        });
        return !error;
    },
    async deleteAuthorizedStudent(studentId) {
        const client = getClient();
        if (!isSupabaseConfigured() || !client)
            return false;
        const { error } = await client.from('authorized_students').delete().eq('student_id', studentId);
        return !error;
    },
    // --- Student Auth & Profile in Supabase ---
    async loginWithSupabase(identifier, password) {
        let client = getClient();
        if (!client)
            return { success: false, error: 'Supabase is not configured' };
        const cleanInput = identifier.trim();
        // Clear any leftover invalid session before signing in cleanly
        const clearStaleAndRetry = async () => {
            try {
                await client.auth.signOut({ scope: 'local' });
            }
            catch { }
            clearSupabaseAuthStorage();
            client = getClient();
            return null;
        };
        // Admin special case: authenticate with Supabase Auth admin@mscit.edu to receive a real JWT
        if (cleanInput.toLowerCase() === 'admin' || cleanInput.toLowerCase() === 'cr admin') {
            let { data: adminAuth, error: adminErr } = await client.auth.signInWithPassword({
                email: 'admin@mscit.edu',
                password
            });
            if (adminErr && isNetworkFailure(adminErr)) {
                const switched = await this.verifyConnection();
                client = getClient();
                if (switched && client) {
                    ({ data: adminAuth, error: adminErr } = await client.auth.signInWithPassword({
                        email: 'admin@mscit.edu',
                        password
                    }));
                }
            }
            if (!adminErr && adminAuth.user) {
                return {
                    success: true,
                    user: {
                        id: adminAuth.user.id,
                        studentId: 'admin',
                        fullName: adminAuth.user.user_metadata?.full_name || 'CR Admin',
                        email: adminAuth.user.email || 'admin@mscit.edu',
                        role: 'cr_admin',
                        registeredAt: adminAuth.user.created_at || new Date().toISOString()
                    }
                };
            }
            return { success: false, error: adminErr?.message || 'Invalid admin password' };
        }
        // Step 1: Resolve Student ID from authorized_students table (supports Student ID or Full Name)
        let studentId = cleanInput;
        let fullName = '';
        const lookupRoster = async (activeClient) => {
            const { data: byId, error: byIdErr } = await activeClient
                .from('authorized_students')
                .select('student_id, full_name, is_registered')
                .ilike('student_id', cleanInput)
                .limit(1);
            if (byIdErr) {
                return { error: byIdErr };
            }
            if (byId && byId.length > 0) {
                return { studentId: byId[0].student_id, fullName: byId[0].full_name };
            }
            const { data: byName, error: byNameErr } = await activeClient
                .from('authorized_students')
                .select('student_id, full_name, is_registered')
                .ilike('full_name', cleanInput);
            if (byNameErr) {
                return { error: byNameErr };
            }
            if (byName && byName.length > 1) {
                return {
                    duplicateError: `Multiple students have the name "${cleanInput}". Please use your unique Student ID (Roll Number) to log in.`
                };
            }
            if (byName && byName.length === 1) {
                return { studentId: byName[0].student_id, fullName: byName[0].full_name };
            }
            return {};
        };
        try {
            let lookup = await lookupRoster(client);
            if (lookup.error && isJwtAuthError(lookup.error)) {
                await clearStaleAndRetry();
                if (client)
                    lookup = await lookupRoster(client);
            }
            if (lookup.duplicateError) {
                return { success: false, error: lookup.duplicateError };
            }
            if (lookup.studentId) {
                studentId = lookup.studentId;
                fullName = lookup.fullName || '';
            }
        }
        catch (err) {
            console.warn('Error querying authorized_students table in Supabase:', err);
        }
        // Step 2: Sign in with Supabase Auth
        const email = cleanInput.includes('@') ? cleanInput.toLowerCase() : `${studentId.toLowerCase()}@mscit.edu`;
        let { data: authData, error: authError } = await client.auth.signInWithPassword({
            email,
            password
        });
        if (authError && isNetworkFailure(authError)) {
            const switched = await this.verifyConnection();
            client = getClient();
            if (switched && client) {
                ({ data: authData, error: authError } = await client.auth.signInWithPassword({
                    email,
                    password
                }));
            }
        }
        if (authError) {
            let friendlyError = authError.message;
            if (authError.message?.includes('Invalid path specified in request URL') || authError.code === 'PGRST125') {
                friendlyError = 'Supabase Cloud API endpoint is misconfigured or tables are not initialized.';
            }
            else if (authError.message?.toLowerCase().includes('email not confirmed')) {
                friendlyError = 'Account exists in Supabase, but email confirmation is enabled in Supabase Auth settings. Disable "Confirm email" under Authentication -> Providers -> Email.';
            }
            return { success: false, error: friendlyError };
        }
        const authUser = authData.user;
        const resolvedStudentId = authUser?.user_metadata?.student_id || studentId;
        const resolvedFullName = authUser?.user_metadata?.full_name || fullName || 'Student';
        return {
            success: true,
            user: {
                id: authUser?.id || `usr_${resolvedStudentId}`,
                studentId: resolvedStudentId,
                fullName: resolvedFullName,
                email: authUser?.email || email,
                role: (authUser?.app_metadata?.role === 'admin' ? 'cr_admin' : 'student'),
                registeredAt: authUser?.created_at || new Date().toISOString()
            }
        };
    },
    async registerWithSupabase(input) {
        let client = getClient();
        if (!client)
            return { success: false, error: 'Supabase is not configured' };
        const cleanId = input.studentId.trim();
        const cleanName = input.fullName.trim();
        const email = `${cleanId.toLowerCase()}@mscit.edu`;
        // Clear any stale local session before registering so a deleted user's JWT doesn't cause HTTP 401 PGRST301
        try {
            await client.auth.signOut({ scope: 'local' });
        }
        catch { }
        clearSupabaseAuthStorage();
        // 1. Register confirmed student account in Supabase via RPC
        let { data: rpcData, error: rpcErr } = await client.rpc('portal_register_student', {
            p_student_id: cleanId,
            p_full_name: cleanName,
            p_password: input.password,
            p_registration_code: input.registrationCode || 'MSCIT2026'
        });
        if (rpcErr && isNetworkFailure(rpcErr)) {
            const switched = await this.verifyConnection();
            client = getClient();
            if (switched && client) {
                ({ data: rpcData, error: rpcErr } = await client.rpc('portal_register_student', {
                    p_student_id: cleanId,
                    p_full_name: cleanName,
                    p_password: input.password,
                    p_registration_code: input.registrationCode || 'MSCIT2026'
                }));
            }
        }
        if (rpcErr) {
            return { success: false, error: rpcErr.message };
        }
        if (!rpcData?.success) {
            return { success: false, error: rpcData?.error || 'Registration failed.' };
        }
        // 2. Sign in immediately so the browser holds a genuine Supabase Auth JWT session
        const { data: authData, error: signInErr } = await client.auth.signInWithPassword({
            email,
            password: input.password
        });
        if (signInErr) {
            return { success: false, error: signInErr.message };
        }
        const authUser = authData.user;
        return {
            success: true,
            user: {
                id: authUser?.id || rpcData.id || `usr_${cleanId}`,
                studentId: cleanId,
                fullName: cleanName,
                email,
                role: 'student',
                registeredAt: authUser?.created_at || new Date().toISOString()
            }
        };
    },
    async resetPasswordWithSupabase(input) {
        let client = getClient();
        if (!client)
            return { success: false, error: 'Supabase is not configured' };
        try {
            await client.auth.signOut({ scope: 'local' });
        }
        catch { }
        clearSupabaseAuthStorage();
        let { data: rpcData, error: rpcErr } = await client.rpc('portal_reset_password', {
            p_identifier: input.identifier.trim(),
            p_registration_code: input.registrationCode.trim(),
            p_new_password: input.newPassword
        });
        if (rpcErr && isNetworkFailure(rpcErr)) {
            const switched = await this.verifyConnection();
            client = getClient();
            if (switched && client) {
                ({ data: rpcData, error: rpcErr } = await client.rpc('portal_reset_password', {
                    p_identifier: input.identifier.trim(),
                    p_registration_code: input.registrationCode.trim(),
                    p_new_password: input.newPassword
                }));
            }
        }
        if (rpcErr) {
            return { success: false, error: rpcErr.message };
        }
        if (!rpcData?.success) {
            return { success: false, error: rpcData?.error || 'Password reset failed.' };
        }
        return { success: true };
    },
    // --- Realtime Subscriptions ---
    subscribeToChanges(table, onChange) {
        const client = getClient();
        if (!this.isAvailable() || !client)
            return () => { };
        const channel = client
            .channel(`public:${table}`)
            .on('postgres_changes', { event: '*', schema: 'public', table }, () => {
            onChange();
        })
            .subscribe();
        return () => {
            const currentClient = getClient();
            if (currentClient) {
                currentClient.removeChannel(channel);
            }
        };
    }
};
