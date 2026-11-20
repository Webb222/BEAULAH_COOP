// Notifications JavaScript
// Handles notification display, filtering, and actions

// API Configuration
const API_BASE_URL =
    window.location.hostname === 'localhost' && window.location.protocol === 'https:'
        ? 'https://web-production-e6c917c1.up.railway.app/api'  // Android app
        : window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
        ? 'http://127.0.0.1:8000/api'  // Web development
        : window.location.hostname.includes('railway.app')
        ? `https://${window.location.hostname}/api`  // Railway production
        : window.location.origin + '/api';  // Other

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
        case 'rejection':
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
        // Show empty state
        if (emptyState) {
            emptyState.style.display = 'block';
        }
        // Remove all notification items
        const items = container.querySelectorAll('.notification-item');
        items.forEach(item => item.remove());
        return;
    }
    
    // Hide empty state if it exists
    if (emptyState) {
        emptyState.style.display = 'none';
    }
    
    const notificationsHTML = filteredNotifications.map((notification, index) => 
        createNotificationHTML(notification, index)
    ).join('');
    
    // Create a temporary container to hold notifications
    const tempDiv = document.createElement('div');
    tempDiv.innerHTML = notificationsHTML;
    
    // Clear container but keep empty state
    const items = container.querySelectorAll('.notification-item');
    items.forEach(item => item.remove());
    
    // Append new notifications
    while (tempDiv.firstChild) {
        container.appendChild(tempDiv.firstChild);
    }
    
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

function createNotificationHTML(notification, index) {
    const isUnread = !notification.is_read;
    const timeAgo = getTimeAgo(notification.created_at);
    const icon = getNotificationIcon(notification.type);
    const notificationNumber = index + 1;
    
    return `
        <div class="notification-item ${isUnread ? 'unread' : 'read'}" 
             data-notification-id="${notification.id}">
            <div class="notification-header">
                <div class="notification-icon ${notification.type}">
                    ${icon}
                </div>
                <div class="notification-content">
                    <div style="display: flex; align-items: center; gap: 0.5rem; margin-bottom: 0.25rem;">
                        <span style="
                            font-size: 0.6875rem;
                            font-weight: 700;
                            color: var(--text-tertiary);
                            background: var(--bg-tertiary);
                            padding: 0.125rem 0.5rem;
                            border-radius: var(--radius-sm);
                        ">#${notificationNumber}</span>
                        <h4 class="notification-title" style="margin: 0;">${escapeHtml(notification.title)}</h4>
                    </div>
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
        'rejection': '❌',
        'general': '📢',
        'system': '⚙️'
    };
    return icons[type] || '🔔';
}

function getTimeAgo(dateString) {
    // Parse the date string - backend sends UTC timestamps
    const date = new Date(dateString);
    const now = new Date();
    
    // Calculate difference in seconds
    const diffInSeconds = Math.floor((now - date) / 1000);
    
    // Handle negative differences (future dates due to timezone issues)
    if (diffInSeconds < 0) {
        return 'Just now';
    }
    
    if (diffInSeconds < 60) return 'Just now';
    if (diffInSeconds < 3600) {
        const minutes = Math.floor(diffInSeconds / 60);
        return `${minutes}m ago`;
    }
    if (diffInSeconds < 86400) {
        const hours = Math.floor(diffInSeconds / 3600);
        return `${hours}h ago`;
    }
    if (diffInSeconds < 604800) {
        const days = Math.floor(diffInSeconds / 86400);
        return `${days}d ago`;
    }
    
    // For older notifications, show the actual date
    return date.toLocaleDateString('en-US', { 
        month: 'short', 
        day: 'numeric',
        year: date.getFullYear() !== now.getFullYear() ? 'numeric' : undefined
    });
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