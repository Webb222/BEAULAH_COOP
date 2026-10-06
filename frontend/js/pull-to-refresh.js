// ============================
// Pull-to-Refresh Functionality
// ============================

class PullToRefresh {
    constructor(options = {}) {
        this.element = options.element || document.body;
        this.onRefresh = options.onRefresh || (() => window.location.reload());
        this.threshold = options.threshold || 80;
        this.resistance = options.resistance || 2.5;
        
        this.startY = 0;
        this.currentY = 0;
        this.pulling = false;
        this.refreshing = false;
        
        this.init();
    }
    
    init() {
        // Create refresh indicator
        this.createIndicator();
        
        // Add touch event listeners
        this.element.addEventListener('touchstart', this.onTouchStart.bind(this), { passive: false });
        this.element.addEventListener('touchmove', this.onTouchMove.bind(this), { passive: false });
        this.element.addEventListener('touchend', this.onTouchEnd.bind(this), { passive: false });
    }
    
    createIndicator() {
        this.indicator = document.createElement('div');
        this.indicator.className = 'pull-refresh-indicator';
        this.indicator.innerHTML = `
            <div class="pull-refresh-spinner">
                <div class="spinner"></div>
            </div>
            <div class="pull-refresh-text">Pull to refresh</div>
        `;
        
        // Add CSS styles
        const style = document.createElement('style');
        style.textContent = `
            .pull-refresh-indicator {
                position: fixed;
                top: -80px;
                left: 0;
                right: 0;
                height: 80px;
                background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
                display: flex;
                flex-direction: column;
                align-items: center;
                justify-content: center;
                z-index: 9999;
                transition: transform 0.3s ease;
                color: white;
                font-size: 0.875rem;
                font-weight: 500;
            }
            
            .pull-refresh-indicator.pulling {
                transform: translateY(var(--pull-distance, 0px));
            }
            
            .pull-refresh-indicator.refreshing {
                transform: translateY(80px);
            }
            
            .pull-refresh-spinner {
                width: 24px;
                height: 24px;
                margin-bottom: 8px;
            }
            
            .pull-refresh-spinner .spinner {
                width: 100%;
                height: 100%;
                border: 2px solid rgba(255, 255, 255, 0.3);
                border-top: 2px solid white;
                border-radius: 50%;
                animation: spin 1s linear infinite;
                opacity: 0;
                transition: opacity 0.3s ease;
            }
            
            .pull-refresh-indicator.refreshing .spinner {
                opacity: 1;
            }
            
            @keyframes spin {
                0% { transform: rotate(0deg); }
                100% { transform: rotate(360deg); }
            }
            
            .pull-refresh-text {
                font-size: 0.875rem;
                transition: all 0.3s ease;
            }
            
            .pull-refresh-indicator.ready .pull-refresh-text {
                content: 'Release to refresh';
            }
        `;
        
        document.head.appendChild(style);
        document.body.appendChild(this.indicator);
    }
    
    onTouchStart(e) {
        // Only allow pull-to-refresh at the top of the page
        if (window.scrollY > 0 || this.refreshing) return;
        
        this.startY = e.touches[0].clientY;
        this.pulling = false;
    }
    
    onTouchMove(e) {
        if (this.refreshing || window.scrollY > 0) return;
        
        this.currentY = e.touches[0].clientY;
        const deltaY = this.currentY - this.startY;
        
        if (deltaY > 0) {
            e.preventDefault();
            this.pulling = true;
            
            // Apply resistance
            const pullDistance = Math.pow(deltaY, 0.8) / this.resistance;
            
            this.indicator.classList.add('pulling');
            this.indicator.style.setProperty('--pull-distance', `${Math.min(pullDistance, this.threshold)}px`);
            
            // Update text based on pull distance
            if (pullDistance >= this.threshold) {
                this.indicator.classList.add('ready');
                this.indicator.querySelector('.pull-refresh-text').textContent = 'Release to refresh';
            } else {
                this.indicator.classList.remove('ready');
                this.indicator.querySelector('.pull-refresh-text').textContent = 'Pull to refresh';
            }
        }
    }
    
    onTouchEnd(e) {
        if (!this.pulling || this.refreshing) return;
        
        const deltaY = this.currentY - this.startY;
        const pullDistance = Math.pow(deltaY, 0.8) / this.resistance;
        
        this.indicator.classList.remove('pulling');
        this.indicator.style.removeProperty('--pull-distance');
        
        if (pullDistance >= this.threshold) {
            this.refresh();
        } else {
            this.indicator.classList.remove('ready');
        }
        
        this.pulling = false;
    }
    
    async refresh() {
        if (this.refreshing) return;
        
        this.refreshing = true;
        this.indicator.classList.add('refreshing');
        this.indicator.querySelector('.pull-refresh-text').textContent = 'Refreshing...';
        
        try {
            await this.onRefresh();
        } catch (error) {
            console.error('Refresh failed:', error);
        }
        
        // Hide indicator after refresh
        setTimeout(() => {
            this.indicator.classList.remove('refreshing', 'ready');
            this.refreshing = false;
            this.indicator.querySelector('.pull-refresh-text').textContent = 'Pull to refresh';
        }, 500);
    }
    
    destroy() {
        if (this.indicator && this.indicator.parentNode) {
            this.indicator.parentNode.removeChild(this.indicator);
        }
        
        this.element.removeEventListener('touchstart', this.onTouchStart);
        this.element.removeEventListener('touchmove', this.onTouchMove);
        this.element.removeEventListener('touchend', this.onTouchEnd);
    }
}

// Auto-initialize pull-to-refresh when DOM is loaded
document.addEventListener('DOMContentLoaded', function() {
    // Check if we're on a page that should have pull-to-refresh
    const currentPage = window.location.pathname;
    const refreshablePages = ['/dashboard', '/index.html', '/', '/pages/loans.html', '/pages/savings.html', '/pages/deposits.html', '/pages/shares.html', '/pages/profile.html'];
    
    if (refreshablePages.some(page => currentPage.includes(page) || currentPage === page || currentPage.endsWith(page))) {
        // Define refresh function based on page
        let refreshFunction;
        
        if (currentPage.includes('dashboard') || currentPage === '/' || currentPage.includes('index.html')) {
            // Dashboard refresh
            refreshFunction = async () => {
                if (typeof init === 'function') {
                    await init();
                } else {
                    window.location.reload();
                }
            };
        } else if (currentPage.includes('loans.html')) {
            // Loans page refresh
            refreshFunction = async () => {
                if (typeof fetchLoans === 'function' && typeof fetchLoanSummary === 'function') {
                    const [summary, loans, transactions] = await Promise.all([
                        fetchLoanSummary().catch(() => null),
                        fetchLoans().catch(() => null),
                        fetchTransactions().catch(() => null)
                    ]);
                    
                    if (summary && typeof updateSummary === 'function') updateSummary(summary);
                    if (loans && typeof updateLoansDisplay === 'function') updateLoansDisplay(loans);
                    if (transactions && typeof updateTransactionHistory === 'function') updateTransactionHistory(transactions);
                } else {
                    window.location.reload();
                }
            };
        } else if (currentPage.includes('savings.html')) {
            // Savings page refresh
            refreshFunction = async () => {
                if (typeof fetchBalance === 'function' && typeof fetchTransactions === 'function') {
                    const [balance, transactions, withdrawals] = await Promise.all([
                        fetchBalance().catch(() => null),
                        fetchTransactions().catch(() => null),
                        fetchWithdrawalRequests().catch(() => null)
                    ]);
                    
                    if (balance && typeof updateBalanceDisplay === 'function') updateBalanceDisplay(balance);
                    if (transactions && typeof updateTransactionHistory === 'function') updateTransactionHistory(transactions);
                    if (withdrawals && typeof updatePendingWithdrawals === 'function') updatePendingWithdrawals(withdrawals);
                } else {
                    window.location.reload();
                }
            };
        } else if (currentPage.includes('deposits.html')) {
            // Deposits page refresh
            refreshFunction = async () => {
                if (typeof fetchBalance === 'function' && typeof fetchTransactions === 'function') {
                    const [balance, transactions, withdrawals] = await Promise.all([
                        fetchBalance().catch(() => null),
                        fetchTransactions().catch(() => null),
                        fetchWithdrawalRequests().catch(() => null)
                    ]);
                    
                    if (balance && typeof updateBalanceDisplay === 'function') updateBalanceDisplay(balance);
                    if (transactions && typeof updateTransactionHistory === 'function') updateTransactionHistory(transactions);
                    if (withdrawals && typeof updatePendingWithdrawals === 'function') updatePendingWithdrawals(withdrawals);
                } else {
                    window.location.reload();
                }
            };
        } else if (currentPage.includes('shares.html')) {
            // Chair Money page refresh
            refreshFunction = async () => {
                if (typeof fetchBalance === 'function' && typeof fetchTransactions === 'function') {
                    const [balance, transactions] = await Promise.all([
                        fetchBalance().catch(() => null),
                        fetchTransactions().catch(() => null)
                    ]);
                    
                    if (balance && typeof updateBalanceDisplay === 'function') updateBalanceDisplay(balance);
                    if (transactions && typeof updateTransactionHistory === 'function') updateTransactionHistory(transactions);
                } else {
                    window.location.reload();
                }
            };
        } else if (currentPage.includes('profile.html')) {
            // Profile page refresh
            refreshFunction = async () => {
                if (typeof loadUserProfile === 'function') {
                    await loadUserProfile();
                } else {
                    window.location.reload();
                }
            };
        } else {
            // Default refresh
            refreshFunction = () => window.location.reload();
        }
        
        // Initialize pull-to-refresh
        new PullToRefresh({
            onRefresh: refreshFunction,
            threshold: 60,
            resistance: 2.2
        });
        
        console.log('Pull-to-refresh initialized for', currentPage);
    }
});

// Export for manual initialization if needed
window.PullToRefresh = PullToRefresh;