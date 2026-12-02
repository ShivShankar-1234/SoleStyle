// ========================================================
// SOLESTYLE - MYSQL DATABASE LAYER (mysql2/promise)
// Supports managed cloud MySQL (TiDB, Aiven, Railway, RDS)
// and local MySQL, with graceful fallback if unconfigured.
// ========================================================
const fs = require('fs');
const path = require('path');

let mysql = null;
try {
    mysql = require('mysql2/promise');
} catch (e) {
    // mysql2 optional if running pure local in-memory fallback
}

let pool = null;
let dbStatus = {
    configured: false,
    connected: false,
    error: null,
    dialect: 'in-memory'
};

/**
 * Load .env file variables in local development without overriding host env.
 */
function loadDotEnv(baseDir) {
    const envPaths = [
        path.join(baseDir, '.env'),
        path.join(baseDir, 'SoleStyle', '.env')
    ];
    for (const envPath of envPaths) {
        if (!fs.existsSync(envPath)) continue;
        const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
        for (const rawLine of lines) {
            const line = rawLine.trim();
            if (!line || line.startsWith('#')) continue;
            const eqIdx = line.indexOf('=');
            if (eqIdx <= 0) continue;
            const key = line.slice(0, eqIdx).trim();
            let val = line.slice(eqIdx + 1).trim();
            if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
                val = val.slice(1, -1);
            }
            if (process.env[key] === undefined) {
                process.env[key] = val;
            }
        }
        break;
    }
}

/**
 * Resolve MySQL connection options from environment variables.
 */
function getDbConfig() {
    const uri = process.env.DATABASE_URL || process.env.MYSQL_URL || process.env.JAWSDB_URL;
    if (uri && uri.startsWith('mysql')) {
        const parsed = new URL(uri);
        const host = parsed.hostname;
        const needsSsl =
            process.env.DB_SSL === 'true' ||
            parsed.searchParams.get('ssl-mode') === 'REQUIRED' ||
            parsed.searchParams.get('ssl') === 'true' ||
            host.includes('tidbcloud.com') ||
            host.includes('aivencloud.com') ||
            host.includes('psdb.cloud');

        return {
            host,
            port: Number(parsed.port) || 3306,
            user: decodeURIComponent(parsed.username),
            password: decodeURIComponent(parsed.password),
            database: parsed.pathname.replace(/^\//, '') || 'solestyle_db',
            ssl: needsSsl ? { minVersion: 'TLSv1.2', rejectUnauthorized: process.env.DB_SSL_REJECT_UNAUTHORIZED !== 'false' } : undefined,
            waitForConnections: true,
            connectionLimit: 10,
            queueLimit: 0,
            charset: 'utf8mb4'
        };
    }

    if (process.env.DB_HOST) {
        const host = process.env.DB_HOST.trim();
        const needsSsl =
            process.env.DB_SSL === 'true' ||
            host.includes('tidbcloud.com') ||
            host.includes('aivencloud.com');

        return {
            host,
            port: Number(process.env.DB_PORT) || 3306,
            user: process.env.DB_USER || 'root',
            password: process.env.DB_PASSWORD || '',
            database: process.env.DB_NAME || 'solestyle_db',
            ssl: needsSsl ? { minVersion: 'TLSv1.2', rejectUnauthorized: process.env.DB_SSL_REJECT_UNAUTHORIZED !== 'false' } : undefined,
            waitForConnections: true,
            connectionLimit: 10,
            queueLimit: 0,
            charset: 'utf8mb4'
        };
    }

    return null;
}

function parseJsonArray(val, fallback = []) {
    if (Array.isArray(val)) return val;
    if (!val || typeof val !== 'string') return fallback;
    try {
        const parsed = JSON.parse(val);
        if (Array.isArray(parsed)) return parsed;
    } catch (e) {}
    return val.split(',').map(s => s.trim()).filter(Boolean);
}

/**
 * Initialize connection pool, ensure schema exists, and load/seed store state.
 */
async function initDatabase(seedState, hashPasswordFn) {
    const config = getDbConfig();
    if (!config) {
        dbStatus = { configured: false, connected: false, error: null, dialect: 'in-memory' };
        return null;
    }
    if (!mysql) {
        dbStatus = { configured: true, connected: false, error: 'mysql2 package not installed', dialect: 'in-memory' };
        return null;
    }

    dbStatus.configured = true;

    try {
        // Ensure database exists if permissions allow (ignored on managed DBs where DB is pre-created)
        try {
            const { database, ...serverOnlyConfig } = config;
            const bootstrap = await mysql.createConnection(serverOnlyConfig);
            await bootstrap.query(`CREATE DATABASE IF NOT EXISTS \`${database.replace(/`/g, '')}\``);
            await bootstrap.end();
        } catch (bootstrapErr) {
            // Managed DB providers (e.g. TiDB/Railway) typically restrict CREATE DATABASE or pre-create it
        }

        pool = mysql.createPool(config);
        await pool.query('SELECT 1');

        await ensureSchema();
        await seedCatalogIfEmpty(seedState, hashPasswordFn);

        dbStatus = { configured: true, connected: true, error: null, dialect: 'mysql' };
        return pool;
    } catch (err) {
        console.error('[DB] Connection failed:', err.message);
        dbStatus = { configured: true, connected: false, error: err.message, dialect: 'in-memory' };
        if (pool) {
            try { await pool.end(); } catch (e) {}
            pool = null;
        }
        return null;
    }
}

async function ensureSchema() {
    const statements = [
        `CREATE TABLE IF NOT EXISTS admins (
            admin_id INT AUTO_INCREMENT PRIMARY KEY,
            username VARCHAR(100) UNIQUE NOT NULL,
            password_hash VARCHAR(255) NOT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )`,
        `CREATE TABLE IF NOT EXISTS brands (
            brand_id INT AUTO_INCREMENT PRIMARY KEY,
            brand_name VARCHAR(100) UNIQUE NOT NULL,
            description TEXT,
            status VARCHAR(20) DEFAULT 'active',
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )`,
        `CREATE TABLE IF NOT EXISTS categories (
            category_id INT AUTO_INCREMENT PRIMARY KEY,
            category_name VARCHAR(100) UNIQUE NOT NULL,
            description TEXT,
            status VARCHAR(20) DEFAULT 'active',
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )`,
        `CREATE TABLE IF NOT EXISTS products (
            product_id INT AUTO_INCREMENT PRIMARY KEY,
            category_id INT,
            brand_id INT,
            sub_category VARCHAR(100) DEFAULT NULL,
            product_name VARCHAR(150) NOT NULL,
            description TEXT,
            price DECIMAL(10,2) NOT NULL,
            original_price DECIMAL(10,2) DEFAULT NULL,
            discount_percent INT DEFAULT 0,
            sizes VARCHAR(255) DEFAULT 'UK 7, UK 8, UK 9, UK 10',
            colors VARCHAR(255) DEFAULT 'Black, White',
            rating DECIMAL(3,1) DEFAULT 4.7,
            review_count INT DEFAULT 10,
            badge VARCHAR(60) DEFAULT NULL,
            image VARCHAR(255),
            stock INT NOT NULL DEFAULT 0,
            status VARCHAR(20) DEFAULT 'active',
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (category_id) REFERENCES categories(category_id) ON DELETE SET NULL,
            FOREIGN KEY (brand_id) REFERENCES brands(brand_id) ON DELETE SET NULL
        )`,
        `CREATE TABLE IF NOT EXISTS customers (
            customer_id INT AUTO_INCREMENT PRIMARY KEY,
            customer_name VARCHAR(100) NOT NULL,
            phone VARCHAR(20) NOT NULL,
            email VARCHAR(150) UNIQUE NOT NULL,
            password_hash VARCHAR(255) NOT NULL,
            city VARCHAR(100) DEFAULT 'India',
            status VARCHAR(30) DEFAULT 'Active',
            registered_at VARCHAR(20) DEFAULT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )`,
        `CREATE TABLE IF NOT EXISTS orders (
            order_id INT AUTO_INCREMENT PRIMARY KEY,
            customer_id INT,
            customer_name VARCHAR(100) NOT NULL,
            phone VARCHAR(20) NOT NULL,
            email VARCHAR(150) NOT NULL,
            address TEXT NOT NULL,
            subtotal DECIMAL(10,2) DEFAULT 0.00,
            shipping_fee DECIMAL(10,2) DEFAULT 0.00,
            discount_amount DECIMAL(10,2) DEFAULT 0.00,
            total_amount DECIMAL(10,2) NOT NULL,
            payment_method VARCHAR(50) DEFAULT 'Cash on Delivery',
            payment_status VARCHAR(50) DEFAULT 'Pending',
            transaction_id VARCHAR(100),
            order_status VARCHAR(50) DEFAULT 'Confirmed',
            order_date TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )`,
        `CREATE TABLE IF NOT EXISTS order_items (
            item_id INT AUTO_INCREMENT PRIMARY KEY,
            order_id INT NOT NULL,
            product_id INT NOT NULL,
            product_name VARCHAR(150),
            brand_name VARCHAR(100),
            quantity INT NOT NULL,
            price DECIMAL(10,2) NOT NULL,
            size VARCHAR(50) DEFAULT 'Standard',
            color VARCHAR(50) DEFAULT 'Classic',
            FOREIGN KEY (order_id) REFERENCES orders(order_id) ON DELETE CASCADE,
            FOREIGN KEY (product_id) REFERENCES products(product_id) ON DELETE CASCADE
        )`,
        `CREATE TABLE IF NOT EXISTS sessions (
            session_id VARCHAR(128) PRIMARY KEY,
            session_type VARCHAR(20) NOT NULL,
            payload TEXT NOT NULL,
            expires_at BIGINT NOT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )`
    ];

    for (const sql of statements) {
        await pool.query(sql);
    }
}

async function seedCatalogIfEmpty(seedState, hashPasswordFn) {
    const [[{ cnt: brandCount }]] = await pool.query('SELECT COUNT(*) AS cnt FROM brands');
    if (brandCount === 0 && Array.isArray(seedState.brands)) {
        for (const b of seedState.brands) {
            await pool.execute(
                'INSERT IGNORE INTO brands (brand_id, brand_name, description, status) VALUES (?, ?, ?, ?)',
                [b.brandId, b.brandName, b.description || '', b.status || 'active']
            );
        }
    }

    const [[{ cnt: catCount }]] = await pool.query('SELECT COUNT(*) AS cnt FROM categories');
    if (catCount === 0 && Array.isArray(seedState.categories)) {
        for (const c of seedState.categories) {
            await pool.execute(
                'INSERT IGNORE INTO categories (category_id, category_name, description, status) VALUES (?, ?, ?, ?)',
                [c.categoryId, c.categoryName, c.description || '', c.status || 'active']
            );
        }
    }

    const [[{ cnt: prodCount }]] = await pool.query('SELECT COUNT(*) AS cnt FROM products');
    if (prodCount === 0 && Array.isArray(seedState.products)) {
        for (const p of seedState.products) {
            await pool.execute(
                `INSERT IGNORE INTO products
                 (product_id, category_id, brand_id, sub_category, product_name, description, price, original_price, discount_percent, sizes, colors, rating, review_count, badge, image, stock, status)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                [
                    p.productId,
                    p.categoryId,
                    p.brandId,
                    p.subCategory || 'Footwear',
                    p.productName,
                    p.description || '',
                    p.price,
                    p.originalPrice || p.price,
                    p.discountPercent || 0,
                    JSON.stringify(p.sizes || ['UK 7', 'UK 8', 'UK 9', 'UK 10']),
                    JSON.stringify(p.colors || ['Black', 'White']),
                    p.rating || 4.7,
                    p.reviewCount || 10,
                    p.badge || null,
                    p.image || 'running.jpg',
                    p.stock || 0,
                    p.status || 'active'
                ]
            );
        }
    }

    // Ensure admin from environment variables is registered in admins table if set
    const envAdminUser = (process.env.ADMIN_USERNAME || '').trim();
    const envAdminPass = process.env.ADMIN_PASSWORD || '';
    const envAdminHash = process.env.ADMIN_PASSWORD_HASH || '';
    if (envAdminUser && (envAdminPass || envAdminHash)) {
        const [[existing]] = await pool.execute('SELECT admin_id FROM admins WHERE username = ?', [envAdminUser]);
        if (!existing) {
            const passHash = envAdminHash || hashPasswordFn(envAdminPass);
            await pool.execute('INSERT INTO admins (username, password_hash) VALUES (?, ?)', [envAdminUser, passHash]);
        }
    }
}

async function ping() {
    if (!pool) return false;
    try {
        await pool.query('SELECT 1');
        dbStatus.connected = true;
        dbStatus.error = null;
        return true;
    } catch (e) {
        dbStatus.connected = false;
        dbStatus.error = e.message;
        return false;
    }
}

function getStatus() {
    return { ...dbStatus };
}

function isConnected() {
    return Boolean(pool && dbStatus.connected);
}

// ========================================================
// DATA LOAD & WRITE-THROUGH OPERATIONS
// ========================================================

async function loadAllData() {
    if (!pool) return null;

    const [brandRows] = await pool.query('SELECT brand_id, brand_name, description, status, created_at FROM brands ORDER BY brand_id ASC');
    const [catRows] = await pool.query('SELECT category_id, category_name, description, status FROM categories ORDER BY category_id ASC');
    const [prodRows] = await pool.query(`
        SELECT p.*, b.brand_name, c.category_name
        FROM products p
        LEFT JOIN brands b ON p.brand_id = b.brand_id
        LEFT JOIN categories c ON p.category_id = c.category_id
        ORDER BY p.product_id ASC
    `);
    const [custRows] = await pool.query('SELECT * FROM customers ORDER BY customer_id ASC');
    const [orderRows] = await pool.query('SELECT * FROM orders ORDER BY order_id DESC');
    const [itemRows] = await pool.query('SELECT * FROM order_items ORDER BY item_id ASC');

    const itemsByOrder = new Map();
    for (const it of itemRows) {
        if (!itemsByOrder.has(it.order_id)) itemsByOrder.set(it.order_id, []);
        itemsByOrder.get(it.order_id).push({
            itemId: it.item_id,
            orderId: it.order_id,
            productId: it.product_id,
            productName: it.product_name,
            brandName: it.brand_name || 'SoleStyle',
            quantity: it.quantity,
            price: Number(it.price),
            size: it.size || 'Standard',
            color: it.color || 'Classic'
        });
    }

    return {
        brands: brandRows.map(r => ({
            brandId: r.brand_id,
            brandName: r.brand_name,
            description: r.description || '',
            status: r.status || 'active',
            createdAt: r.created_at
        })),
        categories: catRows.map(r => ({
            categoryId: r.category_id,
            categoryName: r.category_name,
            description: r.description || '',
            status: r.status || 'active'
        })),
        products: prodRows.map(r => ({
            productId: r.product_id,
            productName: r.product_name,
            brandName: r.brand_name || 'SoleStyle',
            brandId: r.brand_id,
            categoryName: r.category_name || 'Shoes',
            categoryId: r.category_id,
            subCategory: r.sub_category || 'Footwear',
            description: r.description || '',
            price: Number(r.price),
            originalPrice: r.original_price ? Number(r.original_price) : Math.round(Number(r.price) * 1.25),
            discountPercent: Number(r.discount_percent) || 0,
            rating: Number(r.rating) || 4.7,
            reviewCount: Number(r.review_count) || 10,
            sizes: parseJsonArray(r.sizes, ['UK 7', 'UK 8', 'UK 9', 'UK 10']),
            colors: parseJsonArray(r.colors, ['Black', 'White']),
            badge: r.badge || undefined,
            image: r.image || 'running.jpg',
            stock: Number(r.stock) || 0,
            status: r.status || 'active'
        })),
        customers: custRows.map(r => ({
            customerId: r.customer_id,
            customerName: r.customer_name,
            phone: r.phone,
            email: r.email,
            passwordHash: r.password_hash,
            city: r.city || 'India',
            status: r.status || 'Active',
            registeredAt: r.registered_at || (r.created_at ? new Date(r.created_at).toISOString().substring(0, 10) : '2026-11-01')
        })),
        orders: orderRows.map(r => ({
            orderId: r.order_id,
            customerId: r.customer_id,
            customerName: r.customer_name,
            phone: r.phone,
            email: r.email,
            address: r.address,
            subtotal: Number(r.subtotal),
            shippingFee: Number(r.shipping_fee),
            discountAmount: Number(r.discount_amount),
            totalAmount: Number(r.total_amount),
            paymentMethod: r.payment_method,
            paymentStatus: r.payment_status,
            transactionId: r.transaction_id,
            orderStatus: r.order_status,
            orderDate: r.order_date ? new Date(r.order_date).toISOString().replace('T', ' ').substring(0, 19) : '',
            items: itemsByOrder.get(r.order_id) || []
        }))
    };
}

async function verifyAdminFromDb(username, password, verifyPasswordFn) {
    if (!pool) return null;
    const [rows] = await pool.execute('SELECT admin_id, username, password_hash FROM admins WHERE username = ?', [username]);
    if (!rows || rows.length === 0) return false;
    const admin = rows[0];
    if (verifyPasswordFn(password, admin.password_hash)) {
        return { adminId: admin.admin_id, username: admin.username };
    }
    return false;
}

async function updateAdminUsername(oldUsername, newUsername) {
    if (!pool) return;
    await pool.execute('UPDATE admins SET username = ? WHERE username = ?', [newUsername, oldUsername]);
}

async function updateAdminPassword(username, newPasswordHash) {
    if (!pool) return;
    const [res] = await pool.execute('UPDATE admins SET password_hash = ? WHERE username = ?', [newPasswordHash, username]);
    if (res.affectedRows === 0) {
        await pool.execute('INSERT INTO admins (username, password_hash) VALUES (?, ?)', [username, newPasswordHash]);
    }
}

async function saveSession(sessionId, sessionType, payload, ttlMs = 86400000) {
    if (!pool) return;
    const expiresAt = Date.now() + ttlMs;
    await pool.execute(
        `INSERT INTO sessions (session_id, session_type, payload, expires_at)
         VALUES (?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE payload = VALUES(payload), expires_at = VALUES(expires_at)`,
        [sessionId, sessionType, JSON.stringify(payload), expiresAt]
    );
}

async function getSession(sessionId, sessionType) {
    if (!pool || !sessionId) return null;
    const [rows] = await pool.execute(
        'SELECT payload, expires_at FROM sessions WHERE session_id = ? AND session_type = ?',
        [sessionId, sessionType]
    );
    if (!rows || rows.length === 0) return null;
    const row = rows[0];
    if (Number(row.expires_at) < Date.now()) {
        await pool.execute('DELETE FROM sessions WHERE session_id = ?', [sessionId]);
        return null;
    }
    try {
        return typeof row.payload === 'string' ? JSON.parse(row.payload) : row.payload;
    } catch (e) {
        return null;
    }
}

async function deleteSession(sessionId) {
    if (!pool || !sessionId) return;
    await pool.execute('DELETE FROM sessions WHERE session_id = ?', [sessionId]);
}

async function addBrand(name, description) {
    if (!pool) return null;
    const [res] = await pool.execute(
        'INSERT INTO brands (brand_name, description, status) VALUES (?, ?, ?)',
        [name, description || '', 'active']
    );
    return res.insertId;
}

async function deleteBrand(brandId) {
    if (!pool) return;
    await pool.execute('DELETE FROM brands WHERE brand_id = ?', [brandId]);
}

async function addCategory(name, description) {
    if (!pool) return null;
    const [res] = await pool.execute(
        'INSERT INTO categories (category_name, description, status) VALUES (?, ?, ?)',
        [name, description || '', 'active']
    );
    return res.insertId;
}

async function updateCategory(categoryId, name, description) {
    if (!pool) return;
    await pool.execute(
        'UPDATE categories SET category_name = ?, description = ? WHERE category_id = ?',
        [name, description || '', categoryId]
    );
}

async function deleteCategory(categoryId) {
    if (!pool) return;
    await pool.execute('DELETE FROM categories WHERE category_id = ?', [categoryId]);
}

async function addProduct(p) {
    if (!pool) return null;
    const [res] = await pool.execute(
        `INSERT INTO products
         (category_id, brand_id, sub_category, product_name, description, price, original_price, discount_percent, sizes, colors, rating, review_count, image, stock, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
            p.categoryId,
            p.brandId,
            p.subCategory || 'Footwear',
            p.productName,
            p.description || '',
            p.price,
            p.originalPrice || p.price,
            p.discountPercent || 0,
            JSON.stringify(p.sizes || []),
            JSON.stringify(p.colors || []),
            p.rating || 4.8,
            p.reviewCount || 1,
            p.image || 'running.jpg',
            p.stock || 0,
            p.status || 'active'
        ]
    );
    return res.insertId;
}

async function updateProduct(p) {
    if (!pool) return;
    await pool.execute(
        `UPDATE products
         SET product_name = ?, brand_id = ?, category_id = ?, description = ?, price = ?, image = ?, stock = ?, sizes = ?, colors = ?
         WHERE product_id = ?`,
        [
            p.productName,
            p.brandId,
            p.categoryId,
            p.description || '',
            p.price,
            p.image,
            p.stock,
            JSON.stringify(p.sizes || []),
            JSON.stringify(p.colors || []),
            p.productId
        ]
    );
}

async function updateProductStock(productId, newStock) {
    if (!pool) return;
    await pool.execute('UPDATE products SET stock = ? WHERE product_id = ?', [newStock, productId]);
}

async function deleteProduct(productId) {
    if (!pool) return;
    await pool.execute('DELETE FROM products WHERE product_id = ?', [productId]);
}

async function createCustomer(cust) {
    if (!pool) return null;
    const [res] = await pool.execute(
        `INSERT INTO customers (customer_name, phone, email, password_hash, city, status, registered_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
            cust.customerName,
            cust.phone,
            cust.email,
            cust.passwordHash,
            cust.city || 'India',
            cust.status || 'Active',
            cust.registeredAt
        ]
    );
    return res.insertId;
}

async function toggleCustomerStatus(customerId, newStatus) {
    if (!pool) return;
    await pool.execute('UPDATE customers SET status = ? WHERE customer_id = ?', [newStatus, customerId]);
}

async function createOrder(order) {
    if (!pool) return null;
    const conn = await pool.getConnection();
    try {
        await conn.beginTransaction();

        for (const it of order.items) {
            const [upd] = await conn.execute(
                'UPDATE products SET stock = stock - ? WHERE product_id = ? AND stock >= ?',
                [it.quantity, it.productId, it.quantity]
            );
            if (upd.affectedRows === 0) {
                throw new Error(`OUT_OF_STOCK:${it.productName}`);
            }
        }

        const [orderRes] = await conn.execute(
            `INSERT INTO orders
             (customer_id, customer_name, phone, email, address, subtotal, shipping_fee, discount_amount, total_amount, payment_method, payment_status, transaction_id, order_status)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
                order.customerId,
                order.customerName,
                order.phone,
                order.email,
                order.address,
                order.subtotal,
                order.shippingFee,
                order.discountAmount,
                order.totalAmount,
                order.paymentMethod,
                order.paymentStatus,
                order.transactionId,
                order.orderStatus
            ]
        );

        const orderId = orderRes.insertId;
        for (const it of order.items) {
            await conn.execute(
                `INSERT INTO order_items (order_id, product_id, product_name, brand_name, quantity, price, size, color)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
                [orderId, it.productId, it.productName, it.brandName || 'SoleStyle', it.quantity, it.price, it.size, it.color]
            );
        }

        await conn.commit();
        return orderId;
    } catch (err) {
        await conn.rollback();
        throw err;
    } finally {
        conn.release();
    }
}

async function updateOrderStatus(orderId, newStatus, newPaymentStatus, restoreItems = null) {
    if (!pool) return;
    const conn = await pool.getConnection();
    try {
        await conn.beginTransaction();
        await conn.execute(
            'UPDATE orders SET order_status = ?, payment_status = ? WHERE order_id = ?',
            [newStatus, newPaymentStatus, orderId]
        );
        if (Array.isArray(restoreItems)) {
            for (const it of restoreItems) {
                await conn.execute(
                    'UPDATE products SET stock = stock + ? WHERE product_id = ?',
                    [it.quantity || 1, it.productId]
                );
            }
        }
        await conn.commit();
    } catch (err) {
        await conn.rollback();
        throw err;
    } finally {
        conn.release();
    }
}

async function deleteOrder(orderId) {
    if (!pool) return;
    await pool.execute('DELETE FROM orders WHERE order_id = ?', [orderId]);
}

module.exports = {
    loadDotEnv,
    initDatabase,
    loadAllData,
    ping,
    getStatus,
    isConnected,
    verifyAdminFromDb,
    updateAdminUsername,
    updateAdminPassword,
    saveSession,
    getSession,
    deleteSession,
    addBrand,
    deleteBrand,
    addCategory,
    updateCategory,
    deleteCategory,
    addProduct,
    updateProduct,
    updateProductStock,
    deleteProduct,
    createCustomer,
    toggleCustomerStatus,
    createOrder,
    updateOrderStatus,
    deleteOrder
};
