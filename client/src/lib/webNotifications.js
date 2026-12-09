import { playNotificationChime } from './utils';
const toastListeners = new Set();
export function subscribeToWebsiteToasts(listener) {
    toastListeners.add(listener);
    return () => {
        toastListeners.delete(listener);
    };
}
export function emitWebsiteToast(toast) {
    const fullToast = {
        ...toast,
        id: `toast_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        timestamp: new Date().toISOString()
    };
    toastListeners.forEach(listener => {
        try {
            listener(fullToast);
        }
        catch (e) {
            console.error('Error in toast listener', e);
        }
    });
    return fullToast;
}
// Cross-tab broadcast channel for instant multi-user simulation
let broadcastChannel = null;
try {
    if (typeof window !== 'undefined' && 'BroadcastChannel' in window) {
        broadcastChannel = new BroadcastChannel('studysync_website_feed');
    }
}
catch { }
export function broadcastPostEvent(event) {
    try {
        if (broadcastChannel) {
            broadcastChannel.postMessage(event);
        }
        // Also use localStorage storage event as fallback across tabs
        localStorage.setItem('studysync_last_broadcast_event', JSON.stringify({
            ...event,
            _time: Date.now()
        }));
    }
    catch { }
}
export function subscribeToBroadcastEvents(handler) {
    const handleBcMessage = (ev) => {
        if (ev.data)
            handler(ev.data);
    };
    const handleStorageEvent = (ev) => {
        if (ev.key === 'studysync_last_broadcast_event' && ev.newValue) {
            try {
                const parsed = JSON.parse(ev.newValue);
                handler(parsed);
            }
            catch { }
        }
    };
    if (broadcastChannel) {
        broadcastChannel.addEventListener('message', handleBcMessage);
    }
    window.addEventListener('storage', handleStorageEvent);
    return () => {
        if (broadcastChannel) {
            broadcastChannel.removeEventListener('message', handleBcMessage);
        }
        window.removeEventListener('storage', handleStorageEvent);
    };
}
/**
 * Check current browser desktop notification permission status
 */
export function getBrowserNotificationPermission() {
    if (typeof window === 'undefined' || !('Notification' in window)) {
        return 'unsupported';
    }
    return Notification.permission;
}
/**
 * Prompt user to grant browser notification permission
 */
export async function requestBrowserNotificationPermission() {
    if (typeof window === 'undefined' || !('Notification' in window)) {
        return 'unsupported';
    }
    try {
        const permission = await Notification.requestPermission();
        return permission;
    }
    catch (error) {
        console.warn('Failed to request notification permission', error);
        return Notification.permission;
    }
}
/**
 * Send an OS-level desktop notification via HTML5 Notification API
 */
export function sendBrowserNotification(title, options) {
    if (typeof window === 'undefined' || !('Notification' in window)) {
        return null;
    }
    if (Notification.permission !== 'granted') {
        return null;
    }
    try {
        const notif = new Notification(title, {
            body: options?.body,
            icon: options?.icon || 'https://api.iconify.design/lucide:bell.svg?color=%232563eb',
            badge: 'https://api.iconify.design/lucide:book-open.svg?color=%232563eb',
            tag: options?.tag || `notif_${Date.now()}`,
            requireInteraction: options?.requireInteraction || false,
            silent: false
        });
        if (options?.onClick) {
            notif.onclick = () => {
                window.focus();
                options.onClick?.();
                notif.close();
            };
        }
        else {
            notif.onclick = () => {
                window.focus();
                notif.close();
            };
        }
        // Auto close after 8 seconds
        setTimeout(() => {
            try {
                notif.close();
            }
            catch { }
        }, 8000);
        return notif;
    }
    catch (err) {
        console.warn('Failed to display browser notification:', err);
        return null;
    }
}
/**
 * Send a unified notification across all channels:
 * 1. OS Browser Desktop notification (if enabled)
 * 2. In-App Floating Toast Alert (always visible in app)
 * 3. Audio Chime (Web Audio API)
 * 4. Multi-tab broadcast channel
 */
export function triggerWebsiteNotification({ title, message, type = 'system', authorName, subjectName, subjectCode, subjectColor, priority = 'normal', dueDate, taskId, announcementId, chimeType = 'success', broadcast = true }) {
    // 1. Play Audio Sound
    playNotificationChime(chimeType);
    // 2. Trigger In-App Floating Toast
    const toast = emitWebsiteToast({
        type,
        title,
        message,
        authorName,
        subjectName,
        subjectCode,
        subjectColor,
        priority,
        dueDate,
        taskId,
        announcementId
    });
    // 3. Trigger Browser Desktop Notification
    const browserTitle = type === 'announcement'
        ? `CR Notice: ${title}`
        : type === 'task'
            ? `New Assignment: ${title}`
            : title;
    const browserBody = authorName
        ? `Posted by ${authorName}: ${message}`
        : message;
    sendBrowserNotification(browserTitle, {
        body: browserBody,
        tag: toast.id,
        requireInteraction: priority === 'urgent'
    });
    // 4. Broadcast to other tabs if requested
    if (broadcast) {
        broadcastPostEvent({
            type: type === 'announcement' ? 'NEW_ANNOUNCEMENT' : 'NEW_TASK',
            payload: {
                title,
                message,
                authorName,
                subjectName,
                subjectCode,
                priority,
                dueDate,
                taskId,
                announcementId
            }
        });
    }
    return toast;
}
