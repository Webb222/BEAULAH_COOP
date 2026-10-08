// Notifications JavaScript
// Handles notification display, filtering, and actions

// API Configuration
const API_BASE_URL =
    window.location.protocol === 'capacitor:'
        ? 'https://beaulahcoop-production.up.railway.app/api'
        : window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
        ? 'http://127.0.0.1:8000/api'
        : window.location.hostname.includes('railway.app')
        ? `https://${window.location.hostname}/api`
        : window.location.origin + '/api';

let currentFilter = 'all';
let notifications = [];

document.addEventListener('DOMContentLoaded', function() {
    console.log('🔔 Notifications system initialized');
    
    setupEventListeners();
    loadNotifications();
    
    // Auto-refresh notifications every 30 seconds
    setInterval(loadNotifications, 30000);
});

function setupEventListeners() {
    // Filter tabs
    document.querySelectorAll('.filter-tab').forEach(tab => {
        tab.addEventListener('click', () => {
            const filter = tab.dataset.filter;
            setActiveFilter(filter);
        });
    });
    
    // Mark all read button
    const markAllReadBtn = document.getElementById('markAllReadBtn');
    markAllReadBtn?.addEventListener('click', markAllNotificationsRead);
    
    // Logout button
    document.getElementById('logoutBtn')?.addEventListener('click', () => {
        if (confirm('Are you sure you want to logout?')) {
            localStorage.removeItem('token');
            window.location.href = '/pages/login.html';
        }
    });
}

function setActiveFilter(filter) {
    currentFilter = filter;
    
    // Update active tab
    document.querySelectorAll('.filter-tab').forEach(tab => {
        tab.classList.remove('active');
        if (tab.dataset.filter === filter) {
            tab.classList.add('active');
        }
    });
    
    // Filter and display notifications
    renderNotifications(filterNotifications(notifications));
}

function filterNotifications(notifications) {
    switch (currentFilter) {
        case 'unread':
            return notifications.filter(n => !n.is_read);
        case 'loan_reminder':
        case 'meeting':
        case 'approval':
        case 'general':
            return notifications.filter(n => n.type === currentFilter);
        case 'all':
        default:
            return notifications;
    }
}

async function loadNotifications() {
    try {
        const token = localStorage.getItem('access_token') || localStorage.getItem('token');
        if (!token) {
            window.location.href = '/pages/login.html';
            return;
        }
        
        const response = await fetch(`${API_BASE_URL}/notifications`, {
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json'
            }
        });
        
        if (!response.ok) {
            if (response.status === 401) {
                localStorage.removeItem('access_token');
                localStorage.removeItem('token');
                window.location.href = '/pages/login.html';
                return;
            }
            throw new Error('Failed to load notifications');
        }
        
        notifications = await response.json();
        console.log(`📬 Loaded ${notifications.length} notifications`);
        
        renderNotifications(filterNotifications(notifications));
        updateNotificationBadge();
        
    } catch (error) {
        console.error('❌ Error loading notifications:', error);
        showError('Failed to load notifications. Please try again.');
    }
}

function renderNotifications(filteredNotifications) {
    const container = document.getElementById('notificationsContainer');
    const emptyState = document.getElementById('emptyState');
    
    if (filteredNotifications.length === 0) {
        container.innerHTML = '';
        container.appendChild(emptyState);
        return;
    }
    
    emptyState.style.display = 'none';
    
    const notificationsHTML = filteredNotifications.map(notification => 
        createNotificationHTML(notification)
    ).join('');
    
    container.innerHTML = notificationsHTML;
    
    // Add event listeners to notification items
    document.querySelectorAll('.notification-item').forEach(item => {
        const notificationId = item.dataset.notificationId;
        const notification = notifications.find(n => n.id == notificationId);
        
        // Click to mark as read
        item.addEventListener('click', () => {
            if (!notification.is_read) {
                markNotificationRead(notificationId);
            }
        });
    });
    
    // Add event listeners to action buttons
    document.querySelectorAll('.btn-mark-read').forEach(btn => {
        btn.addEventListener('click', (e) => {
            e.stopPropagation();
            const notificationId = btn.dataset.notificationId;
            markNotificationRead(notificationId);
        });
    });
    
    document.querySelectorAll('.btn-delete').forEach(btn => {
        btn.addEventListener('click', (e) => {
            e.stopPropagation();
            const notificationId = btn.dataset.notificationId;
            deleteNotification(notificationId);
        });
    });
}

function createNotificationHTML(notification) {
    const isUnread = !notification.is_read;
    const timeAgo = getTimeAgo(notification.created_at);
    const icon = getNotificationIcon(notification.type);
    
    return `
        <div class="notification-item ${isUnread ? 'unread' : 'read'}" 
             data-notification-id="${notification.id}">
            <div class="notification-header">
                <div class="notification-icon ${notification.type}">
                    ${icon}
                </div>
                <div class="notification-content">
                    <h4 class="notification-title">${escapeHtml(notification.title)}</h4>
                    <p class="notification-message">${escapeHtml(notification.message)}</p>
                    <div class="notification-meta">
                        <span class="notification-time">${timeAgo}</span>
                        <span class="notification-priority priority-${notification.priority}">
                            ${notification.priority}
                        </span>
                    </div>
                </div>
            </div>
            ${isUnread || currentFilter === 'all' ? `
                <div class="notification-actions">
                    ${isUnread ? `
                        <button class="btn-small btn-mark-read" data-notification-id="${notification.id}">
                            Mark Read
                        </button>
                    ` : ''}
                    <button class="btn-small btn-delete" data-notification-id="${notification.id}">
                        Delete
                    </button>
                </div>
            ` : ''}
        </div>
    `;
}

function getNotificationIcon(type) {
    const icons = {
        'loan_reminder': '💰',
        'meeting': '📅',
        'approval': '✅',
        'general': '📢',
        'system': '⚙️'
    };
    return icons[type] || '🔔';
}

function getTimeAgo(dateString) {
    const date = new Date(dateString);
    const now = new Date();
    const diffInSeconds = Math.floor((now - date) / 1000);
    
    if (diffInSeconds < 60) return 'Just now';
    if (diffInSeconds < 3600) return `${Math.floor(diffInSeconds / 60)}m ago`;
    if (diffInSeconds < 86400) return `${Math.floor(diffInSeconds / 3600)}h ago`;
    if (diffInSeconds < 604800) return `${Math.floor(diffInSeconds / 86400)}d ago`;
    
    return date.toLocaleDateString();
}

async function markNotificationRead(notificationId) {
    try {
        const token = localStorage.getItem('access_token') || localStorage.getItem('token');
        const response = await fetch(`${API_BASE_URL}/notifications/${notificationId}/read`, {
            method: 'PUT',
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json'
            }
        });
        
        if (response.ok) {
            // Update local state
            const notification = notifications.find(n => n.id == notificationId);
            if (notification) {
                notification.is_read = true;
            }
            
            // Re-render
            renderNotifications(filterNotifications(notifications));
            updateNotificationBadge();
        }
    } catch (error) {
        console.error('❌ Error marking notification as read:', error);
    }
}

async function markAllNotificationsRead() {
    try {
        const token = localStorage.getItem('access_token') || localStorage.getItem('token');
        const response = await fetch(`${API_BASE_URL}/notifications/mark-all-read`, {
            method: 'PUT',
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json'
            }
        });
        
        if (response.ok) {
            // Update local state
            notifications.forEach(n => n.is_read = true);
            
            // Re-render
            renderNotifications(filterNotifications(notifications));
            updateNotificationBadge();
        }
    } catch (error) {
        console.error('❌ Error marking all notifications as read:', error);
    }
}

async function deleteNotification(notificationId) {
    if (!confirm('Delete this notification?')) return;
    
    try {
        const token = localStorage.getItem('access_token') || localStorage.getItem('token');
        const response = await fetch(`${API_BASE_URL}/notifications/${notificationId}`, {
            method: 'DELETE',
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json'
            }
        });
        
        if (response.ok) {
            // Remove from local state
            notifications = notifications.filter(n => n.id != notificationId);
            
            // Re-render
            renderNotifications(filterNotifications(notifications));
            updateNotificationBadge();
        }
    } catch (error) {
        console.error('❌ Error deleting notification:', error);
    }
}

async function updateNotificationBadge() {
    // Update notification badge in navbar (if exists)
    const unreadCount = notifications.filter(n => !n.is_read).length;
    const badge = document.querySelector('.notification-badge');
    
    if (badge) {
        if (unreadCount > 0) {
            badge.textContent = unreadCount > 99 ? '99+' : unreadCount.toString();
            badge.style.display = 'flex';
        } else {
            badge.style.display = 'none';
        }
    }
}

function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

function showError(message) {
    // Simple error display - can be enhanced with toast notifications
    console.error(message);
    alert(message);
}

// Global function to refresh notifications
window.refreshNotifications = loadNotifications;