// Simple Navigation History Fix
// Ensures Android back button goes to dashboard instead of minimizing app

document.addEventListener('DOMContentLoaded', function() {
    console.log('📱 Navigation history handler loaded');
    
    // Detect current page
    const path = window.location.pathname;
    let currentPage = 'unknown';
    
    if (path.includes('dashboard') || path === '/' || path === '/index.html') {
        currentPage = 'dashboard';
    } else if (path.includes('loans')) {
        currentPage = 'loans';
    } else if (path.includes('savings')) {
        currentPage = 'savings';
    } else if (path.includes('deposits')) {
        currentPage = 'deposits';
    } else if (path.includes('shares')) {
        currentPage = 'shares';
    } else if (path.includes('profile')) {
        currentPage = 'profile';
    }
    
    console.log(`Current page: ${currentPage}`);
    
    // If we're on a module page, add dashboard to history so back button works
    if (currentPage !== 'dashboard' && currentPage !== 'unknown') {
        // Check if we came from dashboard (has referrer)
        const referrer = document.referrer;
        const cameFromDashboard = referrer.includes('dashboard') || referrer === '';
        
        if (cameFromDashboard || window.history.length <= 1) {
            // Add dashboard to history so back button has somewhere to go
            console.log('📝 Adding dashboard to history for back navigation');
            
            // Replace current state with dashboard in history
            window.history.replaceState(
                { page: 'dashboard', from: 'navigation-fix' }, 
                'Dashboard', 
                '/dashboard.html'
            );
            
            // Then push current page state
            window.history.pushState(
                { page: currentPage, from: 'navigation-fix' }, 
                document.title, 
                window.location.href
            );
        }
    }
    
    // Handle back button events
    window.addEventListener('popstate', function(event) {
        console.log('🔙 Back button pressed, state:', event.state);
        
        if (event.state && event.state.page === 'dashboard') {
            // Going back to dashboard
            console.log('🏠 Navigating to dashboard');
            window.location.href = '/dashboard.html';
        }
    });
});