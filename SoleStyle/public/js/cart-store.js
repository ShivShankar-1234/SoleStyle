// ========================================================
// SOLESTYLE - CENTRALIZED CART STORE & VARIANT MANAGER
// ========================================================
(function (root, factory) {
    if (typeof module === "object" && module.exports) {
        module.exports = factory();
    } else {
        root.SoleStyleCart = factory();
    }
}(typeof self !== "undefined" ? self : this, function () {
    "use strict";

    const STORAGE_KEY = "soleStyleCart";

    // Normalize variant helper
    function normStr(str, fallback = "") {
        return String(str || fallback).trim();
    }

    // Match variant: productId + size + optional color
    function matchVariant(item, productId, size, color) {
        const idMatch = String(item.productId) === String(productId);
        const sizeMatch = normStr(item.size, "UK 8").toLowerCase() === normStr(size, "UK 8").toLowerCase();
        const colorMatch = (!color || !item.color) ? true : normStr(item.color).toLowerCase() === normStr(color).toLowerCase();
        return idMatch && sizeMatch && colorMatch;
    }

    // 1. Get Cart from LocalStorage with sanitization
    function getCart() {
        try {
            const raw = localStorage.getItem(STORAGE_KEY);
            if (!raw) return [];
            const parsed = JSON.parse(raw);
            if (!Array.isArray(parsed)) return [];
            return parsed.map(item => ({
                productId: Number(item.productId) || item.productId,
                productName: String(item.productName || "Footwear"),
                brandName: String(item.brandName || "SoleStyle"),
                categoryName: String(item.categoryName || "Shoes"),
                price: Number(item.price) || 0,
                originalPrice: Number(item.originalPrice) || Math.round((Number(item.price) || 0) * 1.25),
                image: String(item.image || "running.jpg"),
                stock: Number(item.stock) || 15,
                size: normStr(item.size, "UK 8"),
                color: normStr(item.color, ""),
                quantity: Math.max(1, parseInt(item.quantity, 10) || 1)
            }));
        } catch (e) {
            console.warn("SoleStyleCart: Error reading cart from localStorage:", e);
            return [];
        }
    }

    // 2. Get Total Quantity (sum of all item quantities, e.g. 2 Nike + 1 Adidas = 3)
    function getTotalCount() {
        const cart = getCart();
        return cart.reduce((sum, item) => sum + (parseInt(item.quantity, 10) || 1), 0);
    }

    // 3. Save Cart to LocalStorage and trigger synchronization
    function saveCart(cart) {
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(cart));
        } catch (e) {
            console.error("SoleStyleCart: Failed to save cart to localStorage:", e);
        }
        updateAllBadges();
        try {
            window.dispatchEvent(new CustomEvent("soleStyleCartUpdated", {
                detail: { cart, totalCount: getTotalCount() }
            }));
        } catch (e) {}
    }

    // 4. Update all badge elements across current document with animation
    function updateAllBadges() {
        const total = getTotalCount();
        const targets = document.querySelectorAll(
            "#cartCount, .badge-count, .cart-count, .cart-badge-count, #cartHeaderCount"
        );
        targets.forEach(el => {
            el.textContent = total;
            el.setAttribute("data-count", total);
            el.classList.remove("badge-bump");
            void el.offsetWidth; // Force reflow
            el.classList.add("badge-bump");
        });
        return total;
    }

    // 5. Query Specific Variant in Cart
    function getCartItem(productId, size = "UK 8", color = "") {
        const cart = getCart();
        return cart.find(item => matchVariant(item, productId, size, color)) || null;
    }

    function getCartItemQuantity(productId, size = "UK 8", color = "") {
        const item = getCartItem(productId, size, color);
        return item ? (parseInt(item.quantity, 10) || 0) : 0;
    }

    function resolveImageUrl(img) {
        if (!img) return "/images/running.jpg";
        if (img.startsWith("http://") || img.startsWith("https://") || img.startsWith("/") || img.startsWith("data:")) return img;
        return "/images/" + img;
    }

    // 6. Professional Toast Notification
    function showToast(title, message, imageSrc, type = "success") {
        let container = document.querySelector(".toast-container");
        if (!container) {
            container = document.createElement("div");
            container.className = "toast-container";
            document.body.appendChild(container);
        }

        const toast = document.createElement("div");
        toast.className = `toast toast-${type}`;

        const img = document.createElement("img");
        img.className = "toast-img";
        img.src = resolveImageUrl(imageSrc);
        img.alt = title;
        img.onerror = function() { this.src = "/images/running.jpg"; };

        const content = document.createElement("div");
        content.className = "toast-content";

        const titleEl = document.createElement("div");
        titleEl.className = "toast-title";
        titleEl.textContent = title;

        const descEl = document.createElement("div");
        descEl.className = "toast-desc";
        descEl.textContent = message;

        content.appendChild(titleEl);
        content.appendChild(descEl);

        const viewCartBtn = document.createElement("a");
        viewCartBtn.className = "toast-btn";
        viewCartBtn.href = "cart.html";
        viewCartBtn.textContent = "View Cart";

        toast.appendChild(img);
        toast.appendChild(content);
        toast.appendChild(viewCartBtn);

        container.appendChild(toast);

        setTimeout(() => {
            toast.classList.add("toast-exit");
            setTimeout(() => toast.remove(), 300);
        }, 3200);
    }

    // 7. Add to Cart (Creates or increments variant)
    function addToCart(product, size = "UK 8", color = "", quantityToAdd = 1, showFeedbackToast = true) {
        if (!product || !product.productId) {
            console.error("SoleStyleCart: Invalid product passed to addToCart");
            return false;
        }

        const normSize = normStr(size, "UK 8");
        const normColor = normStr(color, "");
        const availableStock = Number(product.stock) || 15;

        if (availableStock <= 0) {
            showToast("Sold Out", `${product.productName} is currently out of stock.`, product.image, "warning");
            return false;
        }

        const cart = getCart();
        const existingIndex = cart.findIndex(item => matchVariant(item, product.productId, normSize, normColor));
        const currentQty = existingIndex !== -1 ? cart[existingIndex].quantity : 0;
        const requestedQty = Math.max(1, parseInt(quantityToAdd, 10) || 1);

        if (currentQty + requestedQty > availableStock) {
            showToast(
                "Stock Limit Reached",
                `Only ${availableStock} pairs available for ${product.productName} (${normSize}).`,
                product.image,
                "warning"
            );
            return false;
        }

        if (existingIndex !== -1) {
            cart[existingIndex].quantity = currentQty + requestedQty;
        } else {
            cart.push({
                productId: Number(product.productId) || product.productId,
                productName: product.productName,
                brandName: product.brandName || "SoleStyle",
                categoryName: product.categoryName || "Shoes",
                price: Number(product.price) || 0,
                originalPrice: product.originalPrice || Math.round((Number(product.price) || 0) * 1.25),
                image: product.image || "running.jpg",
                stock: availableStock,
                size: normSize,
                color: normColor,
                quantity: requestedQty
            });
        }

        saveCart(cart);

        if (showFeedbackToast) {
            showToast(
                "✓ Added to Cart!",
                `${product.productName} (${normSize})`,
                product.image,
                "success"
            );
        }

        return true;
    }

    // 8. Increase Quantity for a Specific Variant
    function increaseQuantity(productId, size = "UK 8", color = "") {
        const normSize = normStr(size, "UK 8");
        const normColor = normStr(color, "");
        const cart = getCart();
        const existingIndex = cart.findIndex(item => matchVariant(item, productId, normSize, normColor));

        if (existingIndex === -1) {
            return 0;
        }

        const currentItem = cart[existingIndex];
        const maxStock = Number(currentItem.stock) || 15;

        if (currentItem.quantity >= maxStock) {
            showToast(
                "Stock Limit Reached",
                `Only ${maxStock} pairs available for ${currentItem.productName} (${normSize}).`,
                currentItem.image,
                "warning"
            );
            return currentItem.quantity;
        }

        currentItem.quantity += 1;
        saveCart(cart);
        return currentItem.quantity;
    }

    // 9. Decrease Quantity for a Specific Variant (removes at 0)
    function decreaseQuantity(productId, size = "UK 8", color = "") {
        const normSize = normStr(size, "UK 8");
        const normColor = normStr(color, "");
        const cart = getCart();
        const existingIndex = cart.findIndex(item => matchVariant(item, productId, normSize, normColor));

        if (existingIndex === -1) {
            return 0;
        }

        const currentItem = cart[existingIndex];

        if (currentItem.quantity > 1) {
            currentItem.quantity -= 1;
            saveCart(cart);
            return currentItem.quantity;
        } else {
            // Reached zero: Remove from cart completely
            cart.splice(existingIndex, 1);
            saveCart(cart);
            return 0;
        }
    }

    // 10. Remove Specific Variant Completely
    function removeFromCart(productId, size = "UK 8", color = "") {
        const normSize = normStr(size, "UK 8");
        const normColor = normStr(color, "");
        const cart = getCart();
        const filtered = cart.filter(item => !matchVariant(item, productId, normSize, normColor));
        saveCart(filtered);
        return true;
    }

    // 11. Update Quantity by Index (used in Cart Page)
    function updateQuantity(index, newQty) {
        const cart = getCart();
        if (index < 0 || index >= cart.length) return false;

        const qty = parseInt(newQty, 10);
        if (isNaN(qty) || qty <= 0) {
            return removeItem(index);
        }

        const maxStock = Number(cart[index].stock) || 15;
        if (qty > maxStock) {
            showToast("Stock Limit", `Maximum available stock is ${maxStock}.`, null, "warning");
            cart[index].quantity = maxStock;
        } else {
            cart[index].quantity = qty;
        }

        saveCart(cart);
        return true;
    }

    // 12. Remove Item by Index (used in Cart Page)
    function removeItem(index) {
        const cart = getCart();
        if (index >= 0 && index < cart.length) {
            const removed = cart.splice(index, 1)[0];
            saveCart(cart);
            return removed;
        }
        return null;
    }

    // 13. Clear Entire Cart
    function clearCart() {
        saveCart([]);
        return true;
    }

    // 14. Synchronize Cart UI across DOM
    function syncCartUI() {
        updateAllBadges();
        try {
            window.dispatchEvent(new CustomEvent("soleStyleCartUpdated", {
                detail: { cart: getCart(), totalCount: getTotalCount() }
            }));
        } catch (e) {}
    }

    // Auto-Sync Event Listeners
    if (typeof window !== "undefined") {
        window.addEventListener("storage", function (e) {
            if (e.key === STORAGE_KEY || !e.key) {
                syncCartUI();
            }
        });

        window.addEventListener("pageshow", function () {
            syncCartUI();
        });

        if (document.readyState === "loading") {
            document.addEventListener("DOMContentLoaded", syncCartUI);
        } else {
            syncCartUI();
        }

        // Shared Mobile Navigation Drawer Toggle (Index & Cart headers)
        function initMobileNav() {
            const menuBtn = document.getElementById("mobileMenuBtn");
            const closeBtn = document.getElementById("mobileNavCloseBtn");
            const backdrop = document.getElementById("mobileNavBackdrop");
            const nav = document.getElementById("primaryNav") || document.querySelector("header nav");
            if (!menuBtn || !nav) return;

            function closeDrawer() {
                nav.classList.remove("mobile-open");
                if (backdrop) backdrop.classList.remove("active");
                document.body.classList.remove("mobile-nav-lock");
                menuBtn.setAttribute("aria-expanded", "false");
            }

            function openDrawer() {
                nav.classList.add("mobile-open");
                if (backdrop) backdrop.classList.add("active");
                document.body.classList.add("mobile-nav-lock");
                menuBtn.setAttribute("aria-expanded", "true");
            }

            menuBtn.addEventListener("click", function () {
                if (nav.classList.contains("mobile-open")) closeDrawer();
                else openDrawer();
            });
            if (closeBtn) closeBtn.addEventListener("click", closeDrawer);
            if (backdrop) backdrop.addEventListener("click", closeDrawer);
            nav.addEventListener("click", function (e) {
                if (e.target && e.target.closest("a")) closeDrawer();
            });
            document.addEventListener("keydown", function (e) {
                if (e.key === "Escape" && nav.classList.contains("mobile-open")) closeDrawer();
            });
        }

        if (document.readyState === "loading") {
            document.addEventListener("DOMContentLoaded", initMobileNav);
        } else {
            initMobileNav();
        }

        window.addEventListener("soleStyleCartUpdated", function () {
            updateAllBadges();
        });
    }

    return {
        STORAGE_KEY,
        getCart,
        getTotalCount,
        getCartItem,
        getCartItemQuantity,
        saveCart,
        updateAllBadges,
        addToCart,
        increaseQuantity,
        decreaseQuantity,
        removeFromCart,
        updateQuantity,
        removeItem,
        clearCart,
        syncCartUI,
        resolveImageUrl,
        showToast
    };
}));
