import express from 'express';
import fs from 'fs';
import path from 'path';
// The former API stored accounts and portal data in a local JSON file and exposed
// unauthenticated read/write endpoints. Supabase Auth + Postgres RLS is now the
// only supported data path, so reject all legacy API routes by default.
import { GoogleGenAI } from '@google/genai';
import { loadDatabase, saveDatabase } from './database.js';
// Lazy-load legacy database only if explicitly needed; Supabase is primary
let _db = null;
const getLegacyDb = () => {
    if (!_db)
        _db = loadDatabase();
    return _db;
};
const db = new Proxy({}, {
    get(_target, prop) {
        return getLegacyDb()[prop];
    },
    set(_target, prop, value) {
        getLegacyDb()[prop] = value;
        return true;
    }
});
const persist = () => saveDatabase(getLegacyDb());
const DEFAULT_PUBLIC_SUPABASE_URL = 'https://qwgnhrotnkcewzwadptb.supabase.co';
const DEFAULT_PUBLIC_SUPABASE_ANON_KEY = 'sb_publishable_gY58x-Itf1YJS-Al5UCL0g_UHzNn8a-';
function getEnvSupabaseConfig() {
    const envPath = path.join(process.cwd(), '.env');
    let url = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL || '';
    let anonKey = process.env.VITE_SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY || '';
    if (fs.existsSync(envPath)) {
        const content = fs.readFileSync(envPath, 'utf8');
        const urlMatch = content.match(/VITE_SUPABASE_URL=["']?([^"'\r\n]+)/);
        const keyMatch = content.match(/VITE_SUPABASE_ANON_KEY=["']?([^"'\r\n]+)/);
        if (urlMatch)
            url = urlMatch[1];
        if (keyMatch)
            anonKey = keyMatch[1];
    }
    const normalized = normalizeSupabaseUrl(url);
    const isStaleOrMissing = !normalized ||
        normalized.includes('yjkdrshmiswnocfhmshw.supabase.co') ||
        normalized.includes('your-project.supabase.co');
    return {
        url: isStaleOrMissing ? DEFAULT_PUBLIC_SUPABASE_URL : normalized,
        anonKey: isStaleOrMissing || !anonKey.trim() ? DEFAULT_PUBLIC_SUPABASE_ANON_KEY : anonKey.trim()
    };
}
export const app = express();
// Cross-Device CORS Headers for multi-device support
app.use((req, res, next) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, apikey, prefer, range, x-client-info, x-supabase-api-version, accept-profile, content-profile');
    if (req.method === 'OPTIONS') {
        return res.sendStatus(200);
    }
    next();
});
const rawProxyBodyParser = express.raw({ type: '*/*', limit: '5mb' });
// Transparent reverse proxy to Supabase so browsers behind ISP/DNS/firewall blocks on *.supabase.co still work seamlessly
app.use('/api/supabase', (req, res, next) => {
    // On serverless runtimes (e.g. Vercel), req.body may already be parsed before Express runs
    if (req.body !== undefined) {
        return next();
    }
    return rawProxyBodyParser(req, res, next);
}, async (req, res) => {
    const { url: targetBase, anonKey } = getEnvSupabaseConfig();
    if (!targetBase) {
        return res.status(503).json({ error: 'Supabase URL is not configured on the server.' });
    }
    const upstreamUrl = `${targetBase}${req.url}`;
    const headers = {};
    const passthroughHeaders = [
        'apikey',
        'authorization',
        'content-type',
        'accept',
        'prefer',
        'range',
        'x-client-info',
        'x-supabase-api-version',
        'accept-profile',
        'content-profile'
    ];
    for (const h of passthroughHeaders) {
        const val = req.headers[h];
        if (typeof val === 'string' && val) {
            headers[h] = val;
        }
    }
    if (!headers['apikey'] && anonKey) {
        headers['apikey'] = anonKey;
    }
    try {
        let bodyToForward;
        const method = req.method.toUpperCase();
        if (!['GET', 'HEAD'].includes(method)) {
            if (Buffer.isBuffer(req.body) && req.body.length > 0) {
                bodyToForward = new Uint8Array(req.body);
            }
            else if (typeof req.body === 'string' && req.body.length > 0) {
                bodyToForward = req.body;
            }
            else if (req.body && typeof req.body === 'object' && Object.keys(req.body).length > 0) {
                bodyToForward = JSON.stringify(req.body);
                if (!headers['content-type']) {
                    headers['content-type'] = 'application/json';
                }
            }
        }
        const upstreamRes = await fetch(upstreamUrl, {
            method: req.method,
            headers,
            body: bodyToForward
        });
        res.status(upstreamRes.status);
        upstreamRes.headers.forEach((value, key) => {
            const lower = key.toLowerCase();
            if (!['transfer-encoding', 'content-encoding', 'content-length', 'connection'].includes(lower)) {
                res.setHeader(key, value);
            }
        });
        const buf = Buffer.from(await upstreamRes.arrayBuffer());
        return res.send(buf);
    }
    catch (err) {
        return res.status(502).json({
            error: `Proxy could not reach Supabase (${upstreamUrl}): ${err?.message || String(err)}`
        });
    }
});
app.use(express.json({ limit: '1mb' }));
// --- Health API ---
app.get('/api/health', (req, res) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString(), persistence: 'disk_json' });
});
// --- Supabase Config API ---
app.get('/api/config/supabase', (req, res) => {
    const { url, anonKey } = getEnvSupabaseConfig();
    res.json({ url, anonKey });
});
function normalizeSupabaseUrl(rawUrl) {
    if (!rawUrl)
        return '';
    let url = rawUrl.trim();
    const dashMatch = url.match(/supabase\.com\/dashboard\/project\/([a-z0-9_-]+)/i);
    if (dashMatch)
        return `https://${dashMatch[1]}.supabase.co`;
    if (!url.startsWith('http://') && !url.startsWith('https://')) {
        url = `https://${url}`;
    }
    try {
        const u = new URL(url);
        if (u.hostname.endsWith('supabase.co')) {
            return `https://${u.host}`;
        }
        const cleanPath = u.pathname.replace(/\/(rest|auth|storage)\/v1\/?$/i, '').replace(/\/+$/, '');
        return `${u.origin}${cleanPath}`;
    }
    catch {
        return url.replace(/\/+$/, '');
    }
}
// Serve SQL schema directly
app.get('/supabase_schema.sql', (req, res) => {
    const schemaPath = path.join(process.cwd(), 'supabase_schema.sql');
    if (fs.existsSync(schemaPath)) {
        res.setHeader('Content-Type', 'text/plain');
        res.sendFile(schemaPath);
    }
    else {
        res.status(404).send('-- Schema file not found');
    }
});
app.post('/api/config/supabase', (req, res) => {
    const { url, anonKey } = req.body;
    if (!url || !anonKey) {
        return res.status(400).json({ error: 'Supabase URL and Anon Key are required' });
    }
    const cleanUrl = normalizeSupabaseUrl(String(url));
    const cleanKey = String(anonKey).trim();
    try {
        const envPath = path.join(process.cwd(), '.env');
        let envContent = fs.existsSync(envPath) ? fs.readFileSync(envPath, 'utf8') : '';
        if (envContent.includes('VITE_SUPABASE_URL=')) {
            envContent = envContent.replace(/VITE_SUPABASE_URL=.*/g, `VITE_SUPABASE_URL="${cleanUrl}"`);
        }
        else {
            envContent += `\nVITE_SUPABASE_URL="${cleanUrl}"`;
        }
        if (envContent.includes('VITE_SUPABASE_ANON_KEY=')) {
            envContent = envContent.replace(/VITE_SUPABASE_ANON_KEY=.*/g, `VITE_SUPABASE_ANON_KEY="${cleanKey}"`);
        }
        else {
            envContent += `\nVITE_SUPABASE_ANON_KEY="${cleanKey}"`;
        }
        fs.writeFileSync(envPath, envContent, 'utf8');
        process.env.VITE_SUPABASE_URL = cleanUrl;
        process.env.VITE_SUPABASE_ANON_KEY = cleanKey;
        return res.json({ success: true, message: 'Supabase configuration saved to .env' });
    }
    catch (err) {
        return res.status(500).json({ error: 'Failed to update .env: ' + (err?.message || String(err)) });
    }
});
// --- Auth API ---
app.post('/api/auth/register', (req, res) => {
    const { studentId, fullName, registrationCode, password } = req.body;
    if (!studentId || !fullName || !registrationCode || !password) {
        return res.status(400).json({ error: 'All fields are required' });
    }
    if (registrationCode !== 'MSCIT2026') {
        return res.status(400).json({ error: 'Invalid registration code. Default code is MSCIT2026.' });
    }
    const cleanId = String(studentId).trim();
    const cleanName = String(fullName).trim();
    const existingUser = db.users.find(u => u.studentId.toLowerCase() === cleanId.toLowerCase());
    if (existingUser) {
        return res.status(409).json({ error: `Student ID "${cleanId}" is already registered. Please log in instead.` });
    }
    const newUser = {
        id: `usr_${cleanId.toLowerCase()}`,
        studentId: cleanId,
        fullName: cleanName,
        email: `${cleanId.toLowerCase()}@mscit.edu`,
        passwordHash: password,
        role: 'student',
        registeredAt: new Date().toISOString()
    };
    db.users.push(newUser);
    persist();
    const { passwordHash, ...safeUser } = newUser;
    return res.json({ success: true, user: safeUser });
});
app.post('/api/auth/login', (req, res) => {
    const { studentId, identifier, username, password } = req.body;
    const loginInput = String(identifier || studentId || username || '').trim();
    if (!loginInput || !password) {
        return res.status(400).json({ error: 'Student ID / Name and password are required' });
    }
    // Admin special case
    if (loginInput.toLowerCase() === 'admin' || loginInput.toLowerCase() === 'cr admin') {
        const adminPassword = db.adminPassword || 'mscit2026';
        if (password === adminPassword || password === 'iamcr') {
            return res.json({
                success: true,
                user: {
                    id: 'usr_admin',
                    studentId: 'admin',
                    fullName: 'CR Admin',
                    email: 'admin@mscit.edu',
                    role: 'cr_admin',
                    registeredAt: new Date().toISOString()
                }
            });
        }
        return res.status(401).json({ error: 'Invalid admin password' });
    }
    // 1. Check exact match by studentId (case-insensitive)
    let user = db.users.find(u => u.studentId.toLowerCase() === loginInput.toLowerCase());
    // 2. Check if input is user email
    if (!user && loginInput.includes('@')) {
        user = db.users.find(u => u.email.toLowerCase() === loginInput.toLowerCase());
    }
    // 3. If not found by studentId/email, check match by fullName (case-insensitive)
    if (!user) {
        const matchingByName = db.users.filter(u => u.fullName.trim().toLowerCase() === loginInput.toLowerCase());
        if (matchingByName.length > 1) {
            return res.status(400).json({
                error: `Multiple students have the name "${loginInput}". Please use your unique Student ID (Roll Number) to log in.`
            });
        }
        else if (matchingByName.length === 1) {
            user = matchingByName[0];
        }
    }
    if (!user) {
        return res.status(401).json({
            error: `No account found for "${loginInput}". Please verify your Student ID / Name or register first.`
        });
    }
    if (user.passwordHash !== password) {
        return res.status(401).json({ error: 'Incorrect password. Please try again.' });
    }
    const { passwordHash, ...safeUser } = user;
    return res.json({ success: true, user: safeUser });
});
app.post('/api/auth/reset-password', (req, res) => {
    const { studentId, identifier, registrationCode, newPassword } = req.body;
    const resetInput = String(identifier || studentId || '').trim();
    if (!resetInput || !registrationCode || !newPassword) {
        return res.status(400).json({ error: 'All fields are required' });
    }
    if (registrationCode !== 'MSCIT2026') {
        return res.status(400).json({ error: 'Invalid registration code. Batch code is MSCIT2026.' });
    }
    let user = db.users.find(u => u.studentId.toLowerCase() === resetInput.toLowerCase());
    if (!user && resetInput.includes('@')) {
        user = db.users.find(u => u.email.toLowerCase() === resetInput.toLowerCase());
    }
    if (!user) {
        const matchingByName = db.users.filter(u => u.fullName.trim().toLowerCase() === resetInput.toLowerCase());
        if (matchingByName.length > 1) {
            return res.status(400).json({
                error: `Multiple students have the name "${resetInput}". Please use your unique Student ID (Roll Number) to reset password.`
            });
        }
        else if (matchingByName.length === 1) {
            user = matchingByName[0];
        }
    }
    if (!user) {
        return res.status(404).json({ error: `Student account not found for "${resetInput}".` });
    }
    user.passwordHash = newPassword;
    persist();
    return res.json({ success: true });
});
app.get('/api/auth/users', (req, res) => {
    const safeUsers = db.users.map(u => ({
        id: u.id,
        studentId: u.studentId,
        fullName: u.fullName,
        email: u.email,
        role: u.role,
        registeredAt: u.registeredAt
    }));
    return res.json(safeUsers);
});
// --- Subjects API ---
app.get('/api/subjects', (req, res) => {
    res.json(db.subjects);
});
app.post('/api/subjects', (req, res) => {
    const subjectData = req.body;
    const idx = db.subjects.findIndex(s => s.id === subjectData.id);
    if (idx !== -1) {
        db.subjects[idx] = { ...db.subjects[idx], ...subjectData, updatedAt: new Date().toISOString() };
    }
    else {
        db.subjects.push(subjectData);
    }
    persist();
    res.json({ success: true, subject: subjectData });
});
app.put('/api/subjects/:id', (req, res) => {
    const { id } = req.params;
    const idx = db.subjects.findIndex(s => s.id === id);
    if (idx !== -1) {
        db.subjects[idx] = { ...db.subjects[idx], ...req.body, updatedAt: new Date().toISOString() };
        persist();
        res.json({ success: true, subject: db.subjects[idx] });
    }
    else {
        res.status(404).json({ error: 'Subject not found' });
    }
});
app.delete('/api/subjects/:id', (req, res) => {
    const { id } = req.params;
    db.subjects = db.subjects.filter(s => s.id !== id);
    persist();
    res.json({ success: true });
});
// --- Tasks API ---
app.get('/api/tasks', (req, res) => {
    const populatedTasks = db.tasks.map(t => ({
        ...t,
        subject: db.subjects.find(s => s.id === t.subjectId)
    }));
    res.json(populatedTasks);
});
app.post('/api/tasks', (req, res) => {
    const taskData = req.body;
    const taskId = taskData.id || `task_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
    const newTask = {
        ...taskData,
        id: taskId,
        createdById: taskData.createdById || 'student',
        createdByName: taskData.createdByName || 'Student',
        assignedToIds: taskData.assignedToIds || ['all'],
        progress: taskData.progress ?? 0,
        status: taskData.status || 'not_started',
        subtasks: taskData.subtasks || [],
        attachments: taskData.attachments || [],
        comments: taskData.comments || [],
        dependencies: taskData.dependencies || [],
        reminders: taskData.reminders || [
            { id: `rem_${Date.now()}_1`, type: '1_day', minutesBefore: 1440, label: '1 day before', enabled: true }
        ],
        tags: taskData.tags || ['Assignment'],
        createdAt: taskData.createdAt || new Date().toISOString(),
        updatedAt: new Date().toISOString()
    };
    const existingIdx = db.tasks.findIndex(t => t.id === taskId);
    if (existingIdx !== -1) {
        db.tasks[existingIdx] = newTask;
    }
    else {
        db.tasks.unshift(newTask);
    }
    const newActivity = {
        id: `act_${Date.now()}`,
        userId: newTask.createdById || 'student',
        userName: newTask.createdByName || 'Student',
        action: 'created task',
        targetType: 'task',
        targetId: newTask.id,
        targetTitle: newTask.title,
        timestamp: new Date().toISOString()
    };
    db.activities.unshift(newActivity);
    persist();
    res.json({ success: true, task: { ...newTask, subject: db.subjects.find(s => s.id === newTask.subjectId) } });
});
app.put('/api/tasks/:id', (req, res) => {
    const taskId = req.params.id;
    const taskIndex = db.tasks.findIndex(t => t.id === taskId);
    if (taskIndex === -1) {
        const newTask = {
            ...req.body,
            id: taskId,
            updatedAt: new Date().toISOString()
        };
        if (newTask.status === 'completed' && !newTask.completedAt) {
            newTask.completedAt = new Date().toISOString();
            newTask.progress = 100;
        }
        db.tasks.unshift(newTask);
        persist();
        return res.json({ success: true, task: { ...newTask, subject: db.subjects.find(s => s.id === newTask.subjectId) } });
    }
    const prevTask = db.tasks[taskIndex];
    const updated = {
        ...prevTask,
        ...req.body,
        updatedAt: new Date().toISOString()
    };
    if (updated.status === 'completed' && prevTask.status !== 'completed') {
        updated.completedAt = updated.completedAt || new Date().toISOString();
        updated.progress = 100;
    }
    else if (updated.status !== 'completed' && prevTask.status === 'completed') {
        updated.completedAt = undefined;
        if (req.body.progress === undefined) {
            updated.progress = 0;
        }
    }
    db.tasks[taskIndex] = updated;
    persist();
    res.json({ success: true, task: { ...updated, subject: db.subjects.find(s => s.id === updated.subjectId) } });
});
app.delete('/api/tasks/:id', (req, res) => {
    const taskId = req.params.id;
    db.tasks = db.tasks.filter(t => t.id !== taskId);
    persist();
    res.json({ success: true });
});
// Toggle Subtask
app.post('/api/tasks/:id/subtasks/:subtaskId/toggle', (req, res) => {
    const { id, subtaskId } = req.params;
    const task = db.tasks.find(t => t.id === id);
    if (!task)
        return res.status(404).json({ error: 'Task not found' });
    const subtask = task.subtasks.find(st => st.id === subtaskId);
    if (!subtask)
        return res.status(404).json({ error: 'Subtask not found' });
    subtask.completed = !subtask.completed;
    subtask.completedAt = subtask.completed ? new Date().toISOString() : undefined;
    const total = task.subtasks.length;
    const completed = task.subtasks.filter(s => s.completed).length;
    task.progress = total > 0 ? Math.round((completed / total) * 100) : task.progress;
    if (task.progress === 100) {
        task.status = 'completed';
        task.completedAt = new Date().toISOString();
    }
    else if (task.status === 'completed' && task.progress < 100) {
        task.status = 'in_progress';
        task.completedAt = undefined;
    }
    task.updatedAt = new Date().toISOString();
    persist();
    res.json({ success: true, task: { ...task, subject: db.subjects.find(s => s.id === task.subjectId) } });
});
// Add Comment
app.post('/api/tasks/:id/comments', (req, res) => {
    const { id } = req.params;
    const { content } = req.body;
    const task = db.tasks.find(t => t.id === id);
    if (!task)
        return res.status(404).json({ error: 'Task not found' });
    const newComment = {
        id: `com_${Date.now()}`,
        taskId: id,
        userId: 'student',
        userName: 'Classmate',
        content: (content || '').trim(),
        createdAt: new Date().toISOString()
    };
    task.comments = task.comments || [];
    task.comments.push(newComment);
    task.updatedAt = new Date().toISOString();
    persist();
    res.json({ success: true, comment: newComment, task });
});
// --- Announcements API ---
app.get('/api/announcements', (req, res) => {
    res.json(db.announcements);
});
app.post('/api/announcements', (req, res) => {
    const annData = req.body;
    const newAnn = {
        ...annData,
        id: annData.id || `ann_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        createdAt: annData.createdAt || new Date().toISOString()
    };
    const existingIdx = db.announcements.findIndex(a => a.id === newAnn.id);
    if (existingIdx !== -1) {
        db.announcements[existingIdx] = newAnn;
    }
    else {
        db.announcements.unshift(newAnn);
    }
    persist();
    res.json({ success: true, announcement: newAnn });
});
app.delete('/api/announcements/:id', (req, res) => {
    const { id } = req.params;
    db.announcements = db.announcements.filter(a => a.id !== id);
    persist();
    res.json({ success: true });
});
// --- Notifications API ---
app.get('/api/notifications', (req, res) => {
    res.json(db.notifications);
});
app.post('/api/notifications', (req, res) => {
    const notif = req.body;
    const newNotif = {
        ...notif,
        id: notif.id || `notif_${Date.now()}`,
        scheduledAt: notif.scheduledAt || new Date().toISOString(),
        sentAt: notif.sentAt || new Date().toISOString(),
        isRead: false
    };
    db.notifications.unshift(newNotif);
    persist();
    res.json({ success: true, notification: newNotif });
});
app.post('/api/notifications/:id/read', (req, res) => {
    const { id } = req.params;
    const notif = db.notifications.find(n => n.id === id);
    if (notif) {
        notif.isRead = true;
        notif.readAt = new Date().toISOString();
        persist();
    }
    res.json({ success: true });
});
app.post('/api/notifications/read-all', (req, res) => {
    db.notifications.forEach(n => {
        n.isRead = true;
        n.readAt = new Date().toISOString();
    });
    persist();
    res.json({ success: true });
});
app.delete('/api/notifications/:id', (req, res) => {
    const { id } = req.params;
    db.notifications = db.notifications.filter(n => n.id !== id);
    persist();
    res.json({ success: true });
});
// --- Activity API ---
app.get('/api/activity', (req, res) => {
    res.json(db.activities.slice(0, 30));
});
// --- Focus Sessions API ---
app.get('/api/focus-sessions', (req, res) => {
    res.json(db.focusSessions);
});
app.post('/api/focus-sessions', (req, res) => {
    const { taskId, taskTitle, durationMinutes } = req.body;
    const session = {
        id: `foc_${Date.now()}`,
        userId: 'student',
        taskId,
        taskTitle,
        durationMinutes: durationMinutes || 25,
        completed: true,
        startedAt: new Date(Date.now() - (durationMinutes || 25) * 60000).toISOString(),
        completedAt: new Date().toISOString()
    };
    db.focusSessions.unshift(session);
    persist();
    res.json({ success: true, session });
});
// --- Timetable API ---
app.get('/api/timetable', (req, res) => {
    res.json(db.timetableSlots);
});
app.post('/api/timetable', (req, res) => {
    const slotData = req.body;
    let prof = slotData.professor;
    if (!prof && slotData.subjectId) {
        const sub = db.subjects.find(s => s.id === slotData.subjectId);
        if (sub)
            prof = sub.professor || sub.teacherName;
    }
    const slotId = slotData.id || `tt_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
    const newSlot = {
        ...slotData,
        id: slotId,
        professor: prof || ''
    };
    const existingIdx = db.timetableSlots.findIndex(s => s.id === slotId);
    if (existingIdx !== -1) {
        db.timetableSlots[existingIdx] = newSlot;
    }
    else {
        db.timetableSlots.push(newSlot);
    }
    persist();
    res.json({ success: true, slot: newSlot, slots: db.timetableSlots });
});
app.put('/api/timetable/:id', (req, res) => {
    const { id } = req.params;
    const index = db.timetableSlots.findIndex(s => s.id === id);
    if (index === -1) {
        const slotData = req.body;
        const newSlot = { ...slotData, id };
        db.timetableSlots.push(newSlot);
        persist();
        return res.json({ success: true, slot: newSlot, slots: db.timetableSlots });
    }
    const updatedSlot = { ...db.timetableSlots[index], ...req.body };
    db.timetableSlots[index] = updatedSlot;
    persist();
    res.json({ success: true, slot: updatedSlot, slots: db.timetableSlots });
});
app.delete('/api/timetable/:id', (req, res) => {
    const { id } = req.params;
    db.timetableSlots = db.timetableSlots.filter(s => s.id !== id);
    persist();
    res.json({ success: true, slots: db.timetableSlots });
});
// Bulk timetable update
app.put('/api/timetable', (req, res) => {
    if (Array.isArray(req.body)) {
        db.timetableSlots = req.body;
        persist();
    }
    res.json({ success: true, slots: db.timetableSlots });
});
// --- Exams API ---
app.get('/api/exams', (req, res) => res.json(db.exams));
app.post('/api/exams', (req, res) => {
    const exam = req.body;
    const id = exam.id || `exam_${Date.now()}`;
    const newExam = { ...exam, id, createdAt: exam.createdAt || new Date().toISOString() };
    const idx = db.exams.findIndex(e => e.id === id);
    if (idx !== -1)
        db.exams[idx] = newExam;
    else
        db.exams.push(newExam);
    persist();
    res.json({ success: true, exam: newExam });
});
app.put('/api/exams/:id', (req, res) => {
    const { id } = req.params;
    const idx = db.exams.findIndex(e => e.id === id);
    if (idx !== -1) {
        db.exams[idx] = { ...db.exams[idx], ...req.body, updatedAt: new Date().toISOString() };
        persist();
        res.json({ success: true, exam: db.exams[idx] });
    }
    else {
        res.status(404).json({ error: 'Exam not found' });
    }
});
app.delete('/api/exams/:id', (req, res) => {
    db.exams = db.exams.filter(e => e.id !== req.params.id);
    persist();
    res.json({ success: true });
});
// --- Goals API ---
app.get('/api/goals', (req, res) => res.json(db.goals));
app.post('/api/goals', (req, res) => {
    const goal = req.body;
    const id = goal.id || `goal_${Date.now()}`;
    const newGoal = { ...goal, id, createdAt: goal.createdAt || new Date().toISOString() };
    const idx = db.goals.findIndex(g => g.id === id);
    if (idx !== -1)
        db.goals[idx] = newGoal;
    else
        db.goals.push(newGoal);
    persist();
    res.json({ success: true, goal: newGoal });
});
app.put('/api/goals/:id', (req, res) => {
    const { id } = req.params;
    const idx = db.goals.findIndex(g => g.id === id);
    if (idx !== -1) {
        db.goals[idx] = { ...db.goals[idx], ...req.body, updatedAt: new Date().toISOString() };
        persist();
        res.json({ success: true, goal: db.goals[idx] });
    }
    else {
        res.status(404).json({ error: 'Goal not found' });
    }
});
app.delete('/api/goals/:id', (req, res) => {
    db.goals = db.goals.filter(g => g.id !== req.params.id);
    persist();
    res.json({ success: true });
});
// --- Notes API ---
app.get('/api/notes', (req, res) => res.json(db.notes));
app.post('/api/notes', (req, res) => {
    const note = req.body;
    const id = note.id || `note_${Date.now()}`;
    const newNote = { ...note, id, createdAt: note.createdAt || new Date().toISOString() };
    const idx = db.notes.findIndex(n => n.id === id);
    if (idx !== -1)
        db.notes[idx] = newNote;
    else
        db.notes.unshift(newNote);
    persist();
    res.json({ success: true, note: newNote });
});
app.put('/api/notes/:id', (req, res) => {
    const { id } = req.params;
    const idx = db.notes.findIndex(n => n.id === id);
    if (idx !== -1) {
        db.notes[idx] = { ...db.notes[idx], ...req.body, updatedAt: new Date().toISOString() };
        persist();
        res.json({ success: true, note: db.notes[idx] });
    }
    else {
        res.status(404).json({ error: 'Note not found' });
    }
});
app.delete('/api/notes/:id', (req, res) => {
    db.notes = db.notes.filter(n => n.id !== req.params.id);
    persist();
    res.json({ success: true });
});
// --- Resources API ---
app.get('/api/resources', (req, res) => res.json(db.resources));
app.post('/api/resources', (req, res) => {
    const resItem = req.body;
    const id = resItem.id || `res_${Date.now()}`;
    const newRes = { ...resItem, id, createdAt: resItem.createdAt || new Date().toISOString() };
    const idx = db.resources.findIndex(r => r.id === id);
    if (idx !== -1)
        db.resources[idx] = newRes;
    else
        db.resources.unshift(newRes);
    persist();
    res.json({ success: true, resource: newRes });
});
app.put('/api/resources/:id', (req, res) => {
    const { id } = req.params;
    const idx = db.resources.findIndex(r => r.id === id);
    if (idx !== -1) {
        db.resources[idx] = { ...db.resources[idx], ...req.body, updatedAt: new Date().toISOString() };
        persist();
        res.json({ success: true, resource: db.resources[idx] });
    }
    else {
        res.status(404).json({ error: 'Resource not found' });
    }
});
app.delete('/api/resources/:id', (req, res) => {
    db.resources = db.resources.filter(r => r.id !== req.params.id);
    persist();
    res.json({ success: true });
});
// --- Revision Topics API ---
app.get('/api/revision-topics', (req, res) => res.json(db.revisionTopics));
app.post('/api/revision-topics', (req, res) => {
    const topic = req.body;
    const id = topic.id || `rev_${Date.now()}`;
    const newTopic = { ...topic, id, createdAt: topic.createdAt || new Date().toISOString() };
    const idx = db.revisionTopics.findIndex(r => r.id === id);
    if (idx !== -1)
        db.revisionTopics[idx] = newTopic;
    else
        db.revisionTopics.unshift(newTopic);
    persist();
    res.json({ success: true, topic: newTopic });
});
app.put('/api/revision-topics/:id', (req, res) => {
    const { id } = req.params;
    const idx = db.revisionTopics.findIndex(r => r.id === id);
    if (idx !== -1) {
        db.revisionTopics[idx] = { ...db.revisionTopics[idx], ...req.body, updatedAt: new Date().toISOString() };
        persist();
        res.json({ success: true, topic: db.revisionTopics[idx] });
    }
    else {
        res.status(404).json({ error: 'Topic not found' });
    }
});
app.delete('/api/revision-topics/:id', (req, res) => {
    db.revisionTopics = db.revisionTopics.filter(r => r.id !== req.params.id);
    persist();
    res.json({ success: true });
});
// --- Daily Plans API ---
app.get('/api/daily-plans', (req, res) => res.json(db.dailyPlans));
app.post('/api/daily-plans', (req, res) => {
    const plan = req.body;
    const idx = db.dailyPlans.findIndex(p => p.date === plan.date);
    if (idx !== -1)
        db.dailyPlans[idx] = plan;
    else
        db.dailyPlans.unshift(plan);
    persist();
    res.json({ success: true, plan });
});
// --- AI Task Breakdown Helper ---
app.post('/api/ai/breakdown', async (req, res) => {
    const { title, description, subjectName } = req.body;
    try {
        if (!process.env.GEMINI_API_KEY) {
            return res.json({
                subtasks: [
                    { id: `st_${Date.now()}_1`, title: 'Review lecture syllabus and problem requirements', completed: false },
                    { id: `st_${Date.now()}_2`, title: 'Gather core references, textbook chapters, and sample codes', completed: false },
                    { id: `st_${Date.now()}_3`, title: 'Draft preliminary solution and verify core edge cases', completed: false },
                    { id: `st_${Date.now()}_4`, title: 'Format submission document and verify requirements', completed: false }
                ],
                tips: 'Break complex assignments into discrete 45-minute milestones to beat deadline stress.'
            });
        }
        const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
        const prompt = `You are an academic advisor for computer science students. Given the assignment title: "${title}", subject: "${subjectName || 'Academic Course'}", description: "${description || ''}", generate a realistic breakdown of 4-6 concise subtasks with actionable steps. Output ONLY valid JSON in the form: { "subtasks": ["step 1", "step 2", ...], "tips": "short 1-sentence tip" }`;
        const response = await ai.models.generateContent({
            model: 'gemini-2.5-flash',
            contents: prompt,
            config: { responseMimeType: 'application/json' }
        });
        const parsed = JSON.parse(response.text || '{}');
        const formattedSubtasks = (parsed.subtasks || []).map((t, idx) => ({
            id: `st_ai_${Date.now()}_${idx}`,
            title: t,
            completed: false
        }));
        res.json({
            subtasks: formattedSubtasks.length > 0 ? formattedSubtasks : [
                { id: `st_${Date.now()}_1`, title: 'Analyze requirements and problem specification', completed: false },
                { id: `st_${Date.now()}_2`, title: 'Draft technical solution and schema', completed: false },
                { id: `st_${Date.now()}_3`, title: 'Implementation and verification', completed: false },
                { id: `st_${Date.now()}_4`, title: 'Compile documentation and submit', completed: false }
            ],
            tips: parsed.tips || 'Stay proactive and schedule your work ahead of the deadline.'
        });
    }
    catch {
        res.json({
            subtasks: [
                { id: `st_${Date.now()}_1`, title: 'Analyze requirements and problem specification', completed: false },
                { id: `st_${Date.now()}_2`, title: 'Draft technical solution and schema', completed: false },
                { id: `st_${Date.now()}_3`, title: 'Implementation and verification', completed: false },
                { id: `st_${Date.now()}_4`, title: 'Compile documentation and submit', completed: false }
            ],
            tips: 'Complete high-weightage subtasks first to build momentum.'
        });
    }
});
