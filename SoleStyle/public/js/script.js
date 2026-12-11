// ========================================================
// SOLESTYLE - COMPLETE CLIENT-SIDE SCRIPT & CART SYSTEM
// ========================================================

const productGrid = document.getElementById("productGrid");
const searchInput = document.getElementById("search");
const cartCount = document.getElementById("cartCount");
const productHeading = document.getElementById("productHeading");
const sortSelect = document.getElementById("sortSelect");

let allProducts = [];
let cart = [];
let wishlist = [];
let selectedCategory = "all";
let currentSort = "featured";

// Initialize Toast Container
let toastContainer = document.querySelector(".toast-container");
if (!toastContainer) {
    toastContainer = document.createElement("div");
    toastContainer.className = "toast-container";
    document.body.appendChild(toastContainer);
}

// Load Cart from LocalStorage
try {
    if (window.SoleStyleCart) {
        cart = window.SoleStyleCart.getCart();
    } else {
        const savedCart = localStorage.getItem("soleStyleCart");
        if (savedCart) {
            cart = JSON.parse(savedCart);
            if (!Array.isArray(cart)) cart = [];
        }
    }
} catch (error) {
    cart = [];
    console.error("Unable to load cart from storage:", error);
}

// Load Wishlist from LocalStorage
try {
    const savedWishlist = localStorage.getItem("soleStyleWishlist");
    if (savedWishlist) {
        wishlist = JSON.parse(savedWishlist);
        if (!Array.isArray(wishlist)) wishlist = [];
    }
} catch (error) {
    wishlist = [];
}

// Update Cart Count in Navbar
function updateCartCountBadge() {
    if (window.SoleStyleCart) {
        return window.SoleStyleCart.updateAllBadges();
    }
    const totalItems = cart.reduce(
        (sum, item) => sum + (parseInt(item.quantity, 10) || 1),
        0
    );
    const badges = document.querySelectorAll("#cartCount, .badge-count, .cart-count, #cartHeaderCount");
    badges.forEach(el => {
        el.textContent = totalItems;
        el.classList.remove("badge-bump");
        void el.offsetWidth;
        el.classList.add("badge-bump");
    });
    return totalItems;
}

updateCartCountBadge();

// Save Cart to LocalStorage
function saveCart() {
    if (window.SoleStyleCart) {
        window.SoleStyleCart.saveCart(cart);
    } else {
        try {
            localStorage.setItem("soleStyleCart", JSON.stringify(cart));
            updateCartCountBadge();
        } catch (e) {
            console.error("Failed to save cart to localStorage:", e);
        }
    }
}

// Save Wishlist to LocalStorage
function saveWishlist() {
    try {
        localStorage.setItem("soleStyleWishlist", JSON.stringify(wishlist));
        const wishCountEl = document.getElementById("wishlistCount");
        if (wishCountEl) wishCountEl.textContent = wishlist.length;
    } catch (e) {
        console.error("Failed to save wishlist:", e);
    }
}

function getProductImageUrl(img) {
    if (window.SoleStyleCart && window.SoleStyleCart.resolveImageUrl) {
        return window.SoleStyleCart.resolveImageUrl(img);
    }
    if (!img) return "/images/running.jpg";
    if (img.startsWith("http://") || img.startsWith("https://") || img.startsWith("/") || img.startsWith("data:")) return img;
    return "/images/" + img;
}

// Toast Notification System
function showToast(title, message, imageSrc, type = "success") {
    const toast = document.createElement("div");
    toast.className = `toast toast-${type}`;

    const img = document.createElement("img");
    img.className = "toast-img";
    img.src = getProductImageUrl(imageSrc);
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

    toastContainer.appendChild(toast);

    setTimeout(() => {
        toast.classList.add("toast-exit");
        setTimeout(() => toast.remove(), 300);
    }, 3500);
}

// Load Products from API
async function loadProducts() {
    if (!productGrid) return;

    try {
        productGrid.innerHTML = `
            <div style="grid-column: 1/-1; text-align: center; padding: 50px 0; color: #64748b;">
                <div style="font-size: 32px; margin-bottom: 12px; animation: spin 1s linear infinite;">⏳</div>
                <p style="font-weight: 600;">Loading footwear collection...</p>
            </div>
        `;

        const response = await fetch("/api/products");
        if (!response.ok) throw new Error("Unable to fetch products");

        allProducts = await response.json();
        filterProducts();

    } catch (error) {
        console.error("Product loading error:", error);
        productGrid.innerHTML = `
            <div style="grid-column: 1/-1; text-align: center; padding: 40px; background: #fff1f2; border: 1px solid #fecdd3; border-radius: 12px;">
                <h3 style="color: #e11d48; margin-bottom: 8px;">Unable to load footwear products</h3>
                <p style="color: #64748b; margin-bottom: 16px;">Please check your server connection and try again.</p>
                <button onclick="loadProducts()" class="shop-btn" style="padding: 8px 18px; font-size: 13px;">Retry</button>
            </div>
        `;
    }
}

// Filter and Sort Products
function filterProducts() {
    if (!productGrid) return;
    const searchText = (searchInput ? searchInput.value : "").trim().toLowerCase();

    let filtered = allProducts.filter(product => {
        const category = (product.categoryName || "").toLowerCase();
        const brand = (product.brandName || "").toLowerCase();
        const name = (product.productName || "").toLowerCase();

        const categoryMatch =
            selectedCategory === "all" ||
            category === selectedCategory.toLowerCase() ||
            (selectedCategory === "sports" && category.includes("sport"));

        const searchMatch =
            brand.includes(searchText) ||
            name.includes(searchText) ||
            category.includes(searchText);

        return categoryMatch && searchMatch;
    });

    // Apply Sorting
    if (currentSort === "price-low") {
        filtered.sort((a, b) => (Number(a.price) || 0) - (Number(b.price) || 0));
    } else if (currentSort === "price-high") {
        filtered.sort((a, b) => (Number(b.price) || 0) - (Number(a.price) || 0));
    } else if (currentSort === "rating") {
        filtered.sort((a, b) => (Number(b.rating) || 4.5) - (Number(a.rating) || 4.5));
    }

    displayProducts(filtered);
}

// Display Products in Grid
function displayProducts(products) {
    if (!productGrid) return;
    productGrid.innerHTML = "";

    if (products.length === 0) {
        productGrid.innerHTML = `
            <div style="grid-column: 1/-1; text-align: center; padding: 60px 20px; background: #ffffff; border: 1px dashed #cbd5e1; border-radius: 14px;">
                <div style="font-size: 45px; margin-bottom: 12px;">👟</div>
                <h3 style="font-size: 20px; font-weight: 750; color: #0f172a; margin-bottom: 6px;">No shoes match your criteria</h3>
                <p style="color: #64748b; margin-bottom: 18px;">Try clearing filters or search for another brand like Nike, Adidas, Puma, or Sparks.</p>
                <button onclick="resetFilters()" class="shop-btn" style="padding: 9px 20px; font-size: 13px;">View All Shoes</button>
            </div>
        `;
        return;
    }

    products.forEach(product => {
        const card = createProductCard(product);
        productGrid.appendChild(card);
    });
}

// Create Modern Product Card Element
function createProductCard(product) {
    const card = document.createElement("div");
    card.className = "product-card";
    card.dataset.productId = product.productId;

    const availableStock = Number(product.stock) || 0;
    const isOutOfStock = availableStock <= 0;
    const isLowStock = availableStock > 0 && availableStock <= 5;
    const isWishlisted = wishlist.includes(product.productId);

    // Fallback data for enriched fields if not provided
    const originalPrice = product.originalPrice || Math.round(product.price * 1.25);
    const discountPercent = product.discountPercent || Math.round(((originalPrice - product.price) / originalPrice) * 100);
    const rating = product.rating || (4.5 + ((product.productId % 5) * 0.1)).toFixed(1);
    const reviewCount = product.reviewCount || (30 + (product.productId * 14));
    const sizes = Array.isArray(product.sizes) && product.sizes.length > 0 
        ? product.sizes 
        : ["UK 6", "UK 7", "UK 8", "UK 9", "UK 10"];
    let selectedSize = sizes[1] || sizes[0] || "UK 8";

    // 1. Badges Container
    const badgeContainer = document.createElement("div");
    badgeContainer.className = "card-badge-container";

    if (product.badge) {
        const primaryBadge = document.createElement("span");
        primaryBadge.className = "badge-tag tag-primary";
        primaryBadge.textContent = product.badge;
        badgeContainer.appendChild(primaryBadge);
    }

    if (discountPercent > 0) {
        const discountBadge = document.createElement("span");
        discountBadge.className = "badge-tag tag-discount";
        discountBadge.textContent = `${discountPercent}% OFF`;
        badgeContainer.appendChild(discountBadge);
    }

    const catBadge = document.createElement("span");
    catBadge.className = "badge-tag tag-category";
    catBadge.textContent = product.categoryName || "Shoes";
    badgeContainer.appendChild(catBadge);

    // 2. Wishlist Button
    const wishBtn = document.createElement("button");
    wishBtn.className = `wishlist-btn ${isWishlisted ? 'active' : ''}`;
    wishBtn.title = isWishlisted ? "Remove from wishlist" : "Add to wishlist";
    wishBtn.innerHTML = isWishlisted ? "♥" : "♡";
    wishBtn.setAttribute("aria-label", "Wishlist");

    wishBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        toggleWishlist(product.productId, wishBtn, product.productName);
    });

    // 3. Image Canvas
    const imageCanvas = document.createElement("div");
    imageCanvas.className = "product-image-canvas";

    const shoeImg = document.createElement("img");
    shoeImg.src = getProductImageUrl(product.image);
    shoeImg.alt = product.productName || "Shoe";
    shoeImg.loading = "lazy";
    shoeImg.onerror = function() {
        this.src = "/images/running.jpg";
    };

    imageCanvas.appendChild(shoeImg);

    // Clicking image canvas opens Quick View modal
    imageCanvas.addEventListener("click", () => {
        openQuickViewModal(product);
    });

    // 4. Product Info
    const info = document.createElement("div");
    info.className = "product-info";

    const brandEl = document.createElement("div");
    brandEl.className = "brand-label";
    brandEl.textContent = product.brandName || "SoleStyle";

    const titleEl = document.createElement("h3");
    titleEl.className = "product-title";
    titleEl.textContent = product.productName;
    titleEl.title = product.productName;
    titleEl.addEventListener("click", () => openQuickViewModal(product));

    // Star Rating
    const ratingEl = document.createElement("div");
    ratingEl.className = "product-rating";
    ratingEl.innerHTML = `
        <span class="stars">★★★★${Number(rating) >= 4.8 ? '★' : '☆'}</span>
        <span class="rating-val">${rating}</span>
        <span class="review-count">(${reviewCount})</span>
    `;

    // Size Selector Pills
    const sizeRow = document.createElement("div");
    sizeRow.className = "size-selector-row";

    const sizeHeader = document.createElement("div");
    sizeHeader.className = "size-label";
    sizeHeader.innerHTML = `<span>Select Size:</span> <strong class="current-size-text">${selectedSize}</strong>`;

    const sizePillsContainer = document.createElement("div");
    sizePillsContainer.className = "size-pills";

    sizes.forEach(size => {
        const pill = document.createElement("button");
        pill.type = "button";
        pill.className = `size-pill ${size === selectedSize ? 'selected' : ''}`;
        pill.textContent = size.replace("UK ", "");
        pill.title = size;

        pill.addEventListener("click", (e) => {
            e.stopPropagation();
            sizePillsContainer.querySelectorAll(".size-pill").forEach(p => p.classList.remove("selected"));
            pill.classList.add("selected");
            selectedSize = size;
            sizeHeader.querySelector(".current-size-text").textContent = size;
            updateCardAction();
        });

        sizePillsContainer.appendChild(pill);
    });

    sizeRow.appendChild(sizeHeader);
    sizeRow.appendChild(sizePillsContainer);

    // Price Row
    const priceRow = document.createElement("div");
    priceRow.className = "price-row";
    priceRow.innerHTML = `
        <span class="current-price">₹${Number(product.price).toLocaleString()}</span>
        <span class="original-price">₹${Number(originalPrice).toLocaleString()}</span>
        <span class="discount-badge">${discountPercent}% Save</span>
    `;

    // Stock Status Indicator
    const stockEl = document.createElement("div");
    stockEl.className = "stock-status";
    if (isOutOfStock) {
        stockEl.className += " stock-out";
        stockEl.innerHTML = `<span class="stock-dot"></span> Out of Stock`;
    } else if (isLowStock) {
        stockEl.className += " stock-low";
        stockEl.innerHTML = `<span class="stock-dot"></span> Only ${availableStock} left in stock!`;
    } else {
        stockEl.className += " stock-in";
        stockEl.innerHTML = `<span class="stock-dot"></span> In Stock (${availableStock} available)`;
    }

    // 5. Interactive Card Action Container (Add to Cart <-> Quantity Stepper [-] QTY [+])
    const actionContainer = document.createElement("div");
    actionContainer.className = "card-action-container";

    function updateCardAction() {
        actionContainer.innerHTML = "";
        const currentQty = window.SoleStyleCart 
            ? window.SoleStyleCart.getCartItemQuantity(product.productId, selectedSize)
            : 0;

        if (isOutOfStock) {
            const outBtn = document.createElement("button");
            outBtn.type = "button";
            outBtn.className = "btn-add-cart";
            outBtn.disabled = true;
            outBtn.innerHTML = `<span>Sold Out</span>`;
            actionContainer.appendChild(outBtn);
            return;
        }

        if (currentQty <= 0) {
            // STATE 1: [ 🛒 Add to Cart ]
            const addBtn = document.createElement("button");
            addBtn.type = "button";
            addBtn.className = "btn-add-cart";
            addBtn.innerHTML = `
                <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                    <circle cx="9" cy="21" r="1"></circle>
                    <circle cx="20" cy="21" r="1"></circle>
                    <path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"></path>
                </svg>
                <span>Add to Cart</span>
            `;
            addBtn.addEventListener("click", (e) => {
                e.stopPropagation();
                if (window.SoleStyleCart) {
                    window.SoleStyleCart.addToCart(product, selectedSize, "", 1);
                } else {
                    addToCart(product, selectedSize, 1, addBtn);
                }
                updateCardAction();
            });
            actionContainer.appendChild(addBtn);
        } else {
            // STATE 2: Interactive Stepper [ - ] QTY [ + ]
            const stepper = document.createElement("div");
            stepper.className = "card-qty-stepper";

            const minusBtn = document.createElement("button");
            minusBtn.type = "button";
            minusBtn.className = "stepper-btn stepper-minus";
            minusBtn.textContent = "−";
            minusBtn.title = "Decrease quantity";
            minusBtn.setAttribute("aria-label", "Decrease quantity");
            minusBtn.addEventListener("click", (e) => {
                e.stopPropagation();
                if (window.SoleStyleCart) {
                    window.SoleStyleCart.decreaseQuantity(product.productId, selectedSize);
                }
                updateCardAction();
            });

            const valWrap = document.createElement("div");
            valWrap.className = "stepper-value-wrap";
            valWrap.innerHTML = `
                <span class="stepper-qty">${currentQty}</span>
                <span class="stepper-label">In Cart</span>
            `;

            const plusBtn = document.createElement("button");
            plusBtn.type = "button";
            plusBtn.className = "stepper-btn stepper-plus";
            plusBtn.textContent = "+";
            plusBtn.title = currentQty >= availableStock ? "Maximum available stock reached" : "Increase quantity";
            plusBtn.setAttribute("aria-label", "Increase quantity");
            plusBtn.disabled = currentQty >= availableStock;
            plusBtn.addEventListener("click", (e) => {
                e.stopPropagation();
                if (window.SoleStyleCart) {
                    window.SoleStyleCart.increaseQuantity(product.productId, selectedSize);
                }
                updateCardAction();
            });

            stepper.appendChild(minusBtn);
            stepper.appendChild(valWrap);
            stepper.appendChild(plusBtn);

            actionContainer.appendChild(stepper);
        }
    }

    // Attach updater to card DOM node for global live sync
    card.updateActionUI = updateCardAction;
    updateCardAction();

    // Assemble Card
    card.appendChild(badgeContainer);
    card.appendChild(wishBtn);
    card.appendChild(imageCanvas);

    info.appendChild(brandEl);
    info.appendChild(titleEl);
    info.appendChild(ratingEl);
    info.appendChild(sizeRow);
    info.appendChild(priceRow);
    info.appendChild(stockEl);
    info.appendChild(actionContainer);

    card.appendChild(info);

    return card;
}

// Add to Cart Core Functionality
function addToCart(product, size = "UK 8", quantityToAdd = 1, buttonElement = null) {
    if (!product || !product.productId) {
        console.error("Invalid product passed to addToCart");
        return;
    }

    if (window.SoleStyleCart) {
        window.SoleStyleCart.addToCart(product, size, quantityToAdd, buttonElement);
        cart = window.SoleStyleCart.getCart();
        return;
    }

    const availableStock = Number(product.stock) || 0;
    const normSize = String(size || "UK 8").trim();

    // Check existing quantity of this product (matching ID and Size)
    const existingItemIndex = cart.findIndex(
        item => String(item.productId) === String(product.productId) && String(item.size).trim() === normSize
    );

    const currentQuantity = existingItemIndex !== -1
        ? (parseInt(cart[existingItemIndex].quantity, 10) || 1)
        : 0;

    if (currentQuantity + quantityToAdd > availableStock) {
        showToast(
            "Stock Limit Reached",
            `Sorry! Only ${availableStock} pairs available for ${product.productName} (${normSize}).`,
            product.image,
            "warning"
        );
        return;
    }

    // Add or increment
    if (existingItemIndex !== -1) {
        cart[existingItemIndex].quantity = currentQuantity + quantityToAdd;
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
            quantity: quantityToAdd
        });
    }

    // Save and Update Navbar Count
    saveCart();

    // Visual button feedback
    if (buttonElement) {
        buttonElement.classList.add("added-feedback");
        const originalContent = buttonElement.innerHTML;
        buttonElement.innerHTML = `<span>✓ Added!</span>`;
        buttonElement.disabled = true;

        setTimeout(() => {
            buttonElement.classList.remove("added-feedback");
            buttonElement.innerHTML = originalContent;
            buttonElement.disabled = false;
        }, 1200);
    }

    // Success Toast
    showToast(
        "Added to Cart!",
        `${product.productName} (${normSize}) is ready in your cart.`,
        product.image,
        "success"
    );
}

// Toggle Wishlist
function toggleWishlist(productId, buttonElement, productName) {
    const idx = wishlist.indexOf(productId);
    if (idx !== -1) {
        wishlist.splice(idx, 1);
        if (buttonElement) {
            buttonElement.classList.remove("active");
            buttonElement.innerHTML = "♡";
        }
        showToast("Removed from Wishlist", `${productName} was removed from your wishlist.`, null, "warning");
    } else {
        wishlist.push(productId);
        if (buttonElement) {
            buttonElement.classList.add("active");
            buttonElement.innerHTML = "♥";
        }
        showToast("Saved to Wishlist", `${productName} was added to your wishlist.`, null, "success");
    }
    saveWishlist();
}

// Quick View Modal
function openQuickViewModal(product) {
    let modalOverlay = document.getElementById("quickViewModal");
    if (!modalOverlay) {
        modalOverlay = document.createElement("div");
        modalOverlay.id = "quickViewModal";
        modalOverlay.className = "modal-overlay";
        modalOverlay.innerHTML = `
            <div class="modal-card">
                <button class="modal-close-btn" id="modalCloseBtn">&times;</button>
                <div class="modal-gallery">
                    <img id="modalImg" src="" alt="Shoe Preview">
                </div>
                <div class="modal-details">
                    <div class="brand-label" id="modalBrand"></div>
                    <h2 id="modalTitle"></h2>
                    <div class="product-rating" id="modalRating"></div>
                    <div class="price-row" id="modalPriceRow"></div>
                    <p class="modal-desc" id="modalDesc"></p>
                    <div class="size-selector-row">
                        <div class="size-label">Select Size: <strong id="modalSelectedSizeText">UK 8</strong></div>
                        <div class="size-pills" id="modalSizesContainer"></div>
                    </div>
                    <div class="stock-status" id="modalStockStatus"></div>
                    <button class="btn-add-cart" id="modalAddToCartBtn" style="margin-top: 15px;">
                        <span>Add to Cart</span>
                    </button>
                </div>
            </div>
        `;
        document.body.appendChild(modalOverlay);

        modalOverlay.addEventListener("click", (e) => {
            if (e.target === modalOverlay) closeQuickViewModal();
        });

        document.getElementById("modalCloseBtn").addEventListener("click", closeQuickViewModal);
    }

    const originalPrice = product.originalPrice || Math.round(product.price * 1.25);
    const discountPercent = product.discountPercent || Math.round(((originalPrice - product.price) / originalPrice) * 100);
    const rating = product.rating || 4.8;
    const reviewCount = product.reviewCount || 85;
    const sizes = Array.isArray(product.sizes) && product.sizes.length > 0 ? product.sizes : ["UK 6", "UK 7", "UK 8", "UK 9", "UK 10"];
    let modalSelectedSize = sizes[1] || sizes[0] || "UK 8";

    document.getElementById("modalImg").src = getProductImageUrl(product.image);
    document.getElementById("modalBrand").textContent = product.brandName || "SoleStyle";
    document.getElementById("modalTitle").textContent = product.productName;
    document.getElementById("modalRating").innerHTML = `
        <span class="stars">★★★★★</span>
        <span class="rating-val">${rating}</span>
        <span class="review-count">(${reviewCount} verified reviews)</span>
    `;
    document.getElementById("modalPriceRow").innerHTML = `
        <span class="current-price">₹${Number(product.price).toLocaleString()}</span>
        <span class="original-price">₹${Number(originalPrice).toLocaleString()}</span>
        <span class="discount-badge">${discountPercent}% OFF</span>
    `;
    document.getElementById("modalDesc").textContent = product.description || "Premium quality footwear with durable construction and all-day comfort.";
    document.getElementById("modalSelectedSizeText").textContent = modalSelectedSize;

    const sizesContainer = document.getElementById("modalSizesContainer");
    sizesContainer.innerHTML = "";
    sizes.forEach(size => {
        const pill = document.createElement("button");
        pill.className = `size-pill ${size === modalSelectedSize ? 'selected' : ''}`;
        pill.textContent = size;
        pill.addEventListener("click", () => {
            sizesContainer.querySelectorAll(".size-pill").forEach(p => p.classList.remove("selected"));
            pill.classList.add("selected");
            modalSelectedSize = size;
            document.getElementById("modalSelectedSizeText").textContent = size;
            if (typeof updateModalAction === "function") updateModalAction();
        });
        sizesContainer.appendChild(pill);
    });

    const stockEl = document.getElementById("modalStockStatus");
    const isOut = (Number(product.stock) || 0) <= 0;
    if (isOut) {
        stockEl.className = "stock-status stock-out";
        stockEl.innerHTML = `<span class="stock-dot"></span> Out of Stock`;
    } else {
        stockEl.className = "stock-status stock-in";
        stockEl.innerHTML = `<span class="stock-dot"></span> In Stock (${product.stock} available)`;
    }

    // Modal Action Container & Stepper
    let modalAction = document.getElementById("modalActionContainer");
    if (!modalAction) {
        modalAction = document.createElement("div");
        modalAction.id = "modalActionContainer";
        modalAction.className = "card-action-container";
        modalAction.style.marginTop = "18px";
        const oldAddBtn = document.getElementById("modalAddToCartBtn");
        if (oldAddBtn) oldAddBtn.replaceWith(modalAction);
        else document.querySelector(".modal-details").appendChild(modalAction);
    }

    function updateModalAction() {
        modalAction.innerHTML = "";
        const currentQty = window.SoleStyleCart ? window.SoleStyleCart.getCartItemQuantity(product.productId, modalSelectedSize) : 0;
        const availableStock = Number(product.stock) || 0;
        const isOut = availableStock <= 0;

        if (isOut) {
            modalAction.innerHTML = `<button type="button" class="btn-add-cart" disabled><span>Sold Out</span></button>`;
            return;
        }

        if (currentQty <= 0) {
            const addBtn = document.createElement("button");
            addBtn.type = "button";
            addBtn.className = "btn-add-cart";
            addBtn.innerHTML = `<span>Add to Cart</span>`;
            addBtn.onclick = () => {
                if (window.SoleStyleCart) {
                    window.SoleStyleCart.addToCart(product, modalSelectedSize, "", 1);
                }
                updateModalAction();
                syncAllProductCards();
            };
            modalAction.appendChild(addBtn);
        } else {
            const stepper = document.createElement("div");
            stepper.className = "card-qty-stepper";

            const minusBtn = document.createElement("button");
            minusBtn.type = "button";
            minusBtn.className = "stepper-btn stepper-minus";
            minusBtn.textContent = "−";
            minusBtn.title = "Decrease quantity";
            minusBtn.onclick = () => {
                if (window.SoleStyleCart) {
                    window.SoleStyleCart.decreaseQuantity(product.productId, modalSelectedSize);
                }
                updateModalAction();
                syncAllProductCards();
            };

            const valWrap = document.createElement("div");
            valWrap.className = "stepper-value-wrap";
            valWrap.innerHTML = `
                <span class="stepper-qty">${currentQty}</span>
                <span class="stepper-label">In Cart</span>
            `;

            const plusBtn = document.createElement("button");
            plusBtn.type = "button";
            plusBtn.className = "stepper-btn stepper-plus";
            plusBtn.textContent = "+";
            plusBtn.title = currentQty >= availableStock ? "Max stock reached" : "Increase quantity";
            plusBtn.disabled = currentQty >= availableStock;
            plusBtn.onclick = () => {
                if (window.SoleStyleCart) {
                    window.SoleStyleCart.increaseQuantity(product.productId, modalSelectedSize);
                }
                updateModalAction();
                syncAllProductCards();
            };

            stepper.appendChild(minusBtn);
            stepper.appendChild(valWrap);
            stepper.appendChild(plusBtn);
            modalAction.appendChild(stepper);
        }
    }

    updateModalAction();

    modalOverlay.classList.add("open");
}

function closeQuickViewModal() {
    const modal = document.getElementById("quickViewModal");
    if (modal) modal.classList.remove("open");
}

// Reset Filters
function resetFilters() {
    selectedCategory = "all";
    if (searchInput) searchInput.value = "";
    document.querySelectorAll(".category-filter, .filter-tab").forEach(tab => {
        tab.classList.toggle("active", tab.dataset.category === "all");
        tab.classList.toggle("active-cat", tab.dataset.category === "all");
    });
    if (productHeading) productHeading.textContent = "Popular Shoes";
    filterProducts();
}

// Category Filtering Events
document.querySelectorAll(".category-filter, .filter-tab").forEach(link => {
    link.addEventListener("click", function (e) {
        e.preventDefault();
        selectedCategory = this.dataset.category || "all";

        document.querySelectorAll(".category-filter, .filter-tab").forEach(item => {
            item.classList.remove("active");
            item.classList.remove("active-cat");
        });

        document.querySelectorAll(`[data-category="${selectedCategory}"]`).forEach(item => {
            item.classList.add("active");
            item.classList.add("active-cat");
        });

        if (productHeading) {
            productHeading.textContent = selectedCategory === "all"
                ? "Popular Shoes"
                : `${selectedCategory.toUpperCase().replace("-", " ")} Shoes`;
        }

        filterProducts();

        // Smooth scroll to products if clicked from category cards
        if (this.classList.contains("category")) {
            const productSec = document.getElementById("products");
            if (productSec) productSec.scrollIntoView({ behavior: "smooth" });
        }
    });
});

// Search Filter Event
if (searchInput) {
    searchInput.addEventListener("input", filterProducts);
}

// Sort Filter Event
if (sortSelect) {
    sortSelect.addEventListener("change", function () {
        currentSort = this.value;
        filterProducts();
    });
}

// Check URL for Category Query Parameter or Hash
try {
    const urlParams = new URLSearchParams(window.location.search);
    const catQuery = urlParams.get("category");
    if (catQuery) {
        selectedCategory = catQuery;
        document.querySelectorAll(".category-filter, .filter-tab").forEach(tab => {
            const matches = (tab.dataset.category || "").toLowerCase() === catQuery.toLowerCase();
            tab.classList.toggle("active", matches);
            tab.classList.toggle("active-cat", matches);
        });
        if (productHeading) {
            productHeading.textContent = `${catQuery.toUpperCase().replace("-", " ")} Shoes`;
        }
    }
} catch (e) {}

function syncAllProductCards() {
    document.querySelectorAll(".product-card").forEach(c => {
        if (typeof c.updateActionUI === "function") {
            c.updateActionUI();
        }
    });
}

// Event listeners for cross-tab and history navigation sync
window.addEventListener("soleStyleCartUpdated", (e) => {
    cart = (e.detail && e.detail.cart) ? e.detail.cart : (window.SoleStyleCart ? window.SoleStyleCart.getCart() : cart);
    updateCartCountBadge();
    syncAllProductCards();
});
window.addEventListener("storage", () => {
    cart = window.SoleStyleCart ? window.SoleStyleCart.getCart() : [];
    updateCartCountBadge();
    syncAllProductCards();
});
window.addEventListener("pageshow", () => {
    cart = window.SoleStyleCart ? window.SoleStyleCart.getCart() : [];
    updateCartCountBadge();
    syncAllProductCards();
});

// Initialize Product Catalog
loadProducts();

// Customer Login Status Session Check
document.addEventListener("DOMContentLoaded", async function() {
    const customerNav = document.getElementById("customerNav");
    if (!customerNav) return;

    try {
        const response = await fetch("/api/customer/check");
        const result = await response.json();

        if (result.success && result.customer) {
            customerNav.innerHTML = "";

            const welcome = document.createElement("span");
            welcome.textContent = "Hi, " + result.customer.customerName.split(" ")[0];
            welcome.style.fontWeight = "700";
            welcome.style.color = "#0f172a";
            welcome.style.marginRight = "14px";

            const account = document.createElement("a");
            account.href = "/customer-account.html";
            account.textContent = "My Account";
            account.style.marginRight = "12px";

            const logout = document.createElement("a");
            logout.href = "#";
            logout.textContent = "Logout";
            logout.style.color = "#ef4444";

            logout.addEventListener("click", async function(e) {
                e.preventDefault();
                try {
                    const logoutResponse = await fetch("/api/customer/logout", { method: "POST" });
                    const logoutResult = await logoutResponse.json();
                    if (logoutResult.success) window.location.href = "/";
                } catch (error) {
                    alert("Logout failed. Please try again.");
                }
            });

            customerNav.appendChild(welcome);
            customerNav.appendChild(account);
            customerNav.appendChild(logout);
        }
    } catch (error) {
        console.log("Customer session check failed or user not logged in.");
    }
});
