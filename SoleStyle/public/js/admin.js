// ========================================================
// SOLESTYLE - ENTERPRISE ADMIN CORE CONTROLLER (admin.js)
// Reusable Layout, Sidebar, Authentication, and Navigation
// ========================================================

(function () {
    // Current active page filename
    const currentPath = window.location.pathname.split("/").pop() || "admin-dashboard.html";

    // 1. Session Verification
    async function initAdminAuth() {
        if (currentPath === "admin-login.html") return;

        try {
            const res = await fetch("/api/admin/check");
            if (!res.ok) {
                window.location.href = "/admin-login.html";
                return;
            }
            const data = await res.json();
            if (!data.success) {
                window.location.href = "/admin-login.html";
                return;
            }

            // Set Admin Username in UI
            const adminNameEls = document.querySelectorAll(".admin-meta-name, #adminHeaderName");
            adminNameEls.forEach(el => el.textContent = data.admin || "Admin");

        } catch (e) {
            console.warn("Admin session verification failed:", e);
            window.location.href = "/admin-login.html";
        }
    }

    // 2. Render Unified Sidebar & Header Components
    function renderAdminLayout() {
        if (currentPath === "admin-login.html") return;

        // Create Backdrop
        const backdrop = document.createElement("div");
        backdrop.className = "sidebar-backdrop";
        backdrop.id = "adminSidebarBackdrop";
        document.body.prepend(backdrop);

        // Sidebar HTML
        const sidebar = document.createElement("aside");
        sidebar.className = "admin-sidebar";
        sidebar.id = "adminSidebar";

        const menuItems = [
            { href: "admin-dashboard.html", icon: "📊", label: "Dashboard" },
            { href: "admin-view-products.html", icon: "👟", label: "Products" },
            { href: "admin-products.html", icon: "➕", label: "Add Product" },
            { href: "admin-brands.html", icon: "🏷️", label: "Brands" },
            { href: "admin-categories.html", icon: "📁", label: "Categories" },
            { href: "admin-orders.html", icon: "📦", label: "Orders" },
            { href: "admin-customers.html", icon: "👥", label: "Customers" },
            { href: "admin-inventory.html", icon: "📋", label: "Inventory" },
            { href: "admin-account.html", icon: "⚙️", label: "Account Settings" }
        ];

        let navLinksHTML = "";
        menuItems.forEach(item => {
            const isActive = currentPath === item.href;
            navLinksHTML += `
                <a href="/${item.href}" class="sidebar-link ${isActive ? 'active' : ''}">
                    <span class="link-icon">${item.icon}</span>
                    <span class="link-text">${item.label}</span>
                </a>
            `;
        });

        sidebar.innerHTML = `
            <div class="sidebar-header">
                <a href="/admin-dashboard.html" class="sidebar-logo">
                    <div class="logo-icon-3d">👟</div>
                    <div class="logo-text">Sole<span>Style.</span></div>
                </a>
                <button class="sidebar-close-btn" id="sidebarCloseBtn" aria-label="Close Sidebar">&times;</button>
            </div>

            <nav class="sidebar-menu">
                <div class="menu-section-label">Management Portal</div>
                ${navLinksHTML}
            </nav>

            <div class="sidebar-footer">
                <div class="sidebar-admin-info">
                    <div class="admin-avatar-small">A</div>
                    <div class="admin-meta-text">
                        <span class="admin-meta-name">Admin</span>
                        <span class="admin-meta-role">Super Administrator</span>
                    </div>
                </div>
                <button class="btn-sidebar-logout" id="sidebarLogoutBtn" title="Logout">
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                        <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"></path>
                        <polyline points="16 17 21 12 16 7"></polyline>
                        <line x1="21" y1="12" x2="9" y2="12"></line>
                    </svg>
                </button>
            </div>
        `;

        document.body.prepend(sidebar);

        // Sidebar event listeners
        const closeBtn = document.getElementById("sidebarCloseBtn");
        if (closeBtn) {
            closeBtn.addEventListener("click", toggleMobileSidebar);
        }
        backdrop.addEventListener("click", toggleMobileSidebar);

        // Close mobile drawer when any navigation link is clicked
        sidebar.querySelectorAll(".sidebar-link").forEach(link => {
            link.addEventListener("click", () => {
                if (sidebar.classList.contains("mobile-open")) {
                    toggleMobileSidebar();
                }
            });
        });

        const logoutBtn = document.getElementById("sidebarLogoutBtn");
        if (logoutBtn) {
            logoutBtn.addEventListener("click", handleAdminLogout);
        }

        // Attach hamburger toggle if top header exists
        const hamburgerBtn = document.getElementById("btnMobileHamburger");
        if (hamburgerBtn) {
            hamburgerBtn.addEventListener("click", toggleMobileSidebar);
        }
    }

    // Toggle Mobile Sidebar Drawer
    function toggleMobileSidebar() {
        const sidebar = document.getElementById("adminSidebar");
        const backdrop = document.getElementById("adminSidebarBackdrop");
        if (sidebar && backdrop) {
            sidebar.classList.toggle("mobile-open");
            backdrop.classList.toggle("active");
        }
    }

    // Handle Admin Logout
    async function handleAdminLogout() {
        if (!confirm("Are you sure you want to log out of the admin panel?")) {
            return;
        }

        try {
            const res = await fetch("/api/admin/logout", { method: "POST" });
            const result = await res.json();
            if (result.success) {
                window.location.href = "/admin-login.html";
            } else {
                alert(result.message || "Logout failed");
            }
        } catch (e) {
            window.location.href = "/admin-login.html";
        }
    }

    // Execute Layout initialization on DOM ready
    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", () => {
            renderAdminLayout();
            initAdminAuth();
        });
    } else {
        renderAdminLayout();
        initAdminAuth();
    }

    // Expose helpers globally
    window.SoleStyleAdmin = {
        toggleSidebar: toggleMobileSidebar,
        logout: handleAdminLogout
    };
})();
