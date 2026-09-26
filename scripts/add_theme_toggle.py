"""
Script to add theme toggle to all HTML pages
"""
import os
import re

# Pages that use module.css
MODULE_PAGES = [
    'deposits.html',
    'loans.html',
    'savings.html',
    'profile.html',
    'transaction-card.html',
]

# Admin pages
ADMIN_PAGES = [
    'admin.html',
    'admin-dashboard.html',
    'admin-members.html',
    'admin-requests.html',
    'admin-transactions.html',
    'admin-shares-deduction.html',
    'admin-bulk-import.html',
]

def add_theme_toggle(filepath):
    """Add theme toggle to a page"""
    with open(filepath, 'r', encoding='utf-8') as f:
        content = f.read()
    
    # Check if already has theme.css
    if '/css/theme.css' in content:
        print(f"✓ {os.path.basename(filepath)} already has theme support")
        return
    
    # Add theme.css before module.css or dashboard.css
    if 'module.css' in content:
        content = content.replace(
            '<link rel="stylesheet" href="/css/module.css',
            '<link rel="stylesheet" href="/css/theme.css?v=20260924153647">\n    <link rel="stylesheet" href="/css/module.css'
        )
    elif 'dashboard.css' in content:
        content = content.replace(
            '<link rel="stylesheet" href="/css/dashboard.css',
            '<link rel="stylesheet" href="/css/theme.css?v=20260924153647">\n    <link rel="stylesheet" href="/css/dashboard.css'
        )
    
    # Add theme toggle button before date-display
    if 'class="top-bar-right"' in content and 'theme-toggle' not in content:
        # Find the top-bar-right section
        pattern = r'(<div class="top-bar-right"[^>]*>)\s*(<span class="date-display")'
        replacement = r'\1\n                    <button class="theme-toggle" onclick="toggleTheme()" title="Toggle theme">\n                        <span id="themeIcon">🌙</span>\n                    </button>\n                    \2'
        content = re.sub(pattern, replacement, content)
    
    # Add theme.js before the page's main script
    if '</body>' in content and 'theme.js' not in content:
        # Find the last script tag before </body>
        pattern = r'(\s*<script src="[^"]+"></script>\s*</body>)'
        replacement = r'    <script src="/js/theme.js?v=20260924153647"></script>\n\1'
        content = re.sub(pattern, replacement, content)
    
    # Write back
    with open(filepath, 'w', encoding='utf-8') as f:
        f.write(content)
    
    print(f"✓ Updated {os.path.basename(filepath)}")

def main():
    frontend_dir = os.path.join(os.path.dirname(__file__), '..', 'frontend')
    pages_dir = os.path.join(frontend_dir, 'pages')
    
    print("Adding theme toggle to pages...\n")
    
    # Update module pages
    for page in MODULE_PAGES + ADMIN_PAGES:
        filepath = os.path.join(pages_dir, page)
        if os.path.exists(filepath):
            try:
                add_theme_toggle(filepath)
            except Exception as e:
                print(f"✗ Error updating {page}: {e}")
    
    print("\n✅ Theme toggle added to all pages!")

if __name__ == "__main__":
    main()
