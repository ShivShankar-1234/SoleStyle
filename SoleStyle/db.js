// ========================================================
// SOLESTYLE - MYSQL DATABASE LAYER (mysql2/promise)
// Supports TiDB Cloud Serverless, Railway, Aiven, RDS,
// and local MySQL across stateless serverless instances.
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
            port: Number(parsed.port) || (host.includes('tidbcloud.com') ? 4000 : 3306),
            user: decodeURIComponent(parsed.username),
            password: decodeURIComponent(parsed.password),
            database: parsed.pathname.replace(/^\//, '') || 'solestyle_db',
            ssl: needsSsl ? { minVersion: 'TLSv1.2', rejectUnauthorized: process.env.DB_SSL_REJECT_UNAUTHORIZED !== 'false' } : undefined,
            waitForConnections: true,
            connectionLimit: process.env.VERCEL ? 4 : 10,
            queueLimit: 0,
            enableKeepAlive: true,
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
            port: Number(process.env.DB_PORT) || (host.includes('tidbcloud.com') ? 4000 : 3306),
            user: process.env.DB_USER || 'root',
            password: process.env.DB_PASSWORD || '',
            database: process.env.DB_NAME || 'solestyle_db',
            ssl: needsSsl ? { minVersion: 'TLSv1.2', rejectUnauthorized: process.env.DB_SSL_REJECT_UNAUTHORIZED !== 'false' } : undefined,
            waitForConnections: true,
            connectionLimit: process.env.VERCEL ? 4 : 10,
            queueLimit: 0,
            enableKeepAlive: true,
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

function mapProductRow(r) {
    return {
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
    };
}

function mapOrderRows(orderRows, itemRows) {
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

    return orderRows.map(r => ({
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
    }));
}

/**
 * Initialize connection pool, ensure schema exists, and seed initial catalog if empty.
 */
async function initDatabase(seedState, hashPasswordFn) {
    if (pool && dbStatus.connected) return pool;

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
        try {
            const { database, ...serverOnlyConfig } = config;
            const bootstrap = await mysql.createConnection(serverOnlyConfig);
            await bootstrap.query(`CREATE DATABASE IF NOT EXISTS \`${database.replace(/`/g, '')}\``);
            await bootstrap.end();
        } catch (bootstrapErr) {
            // Managed DB providers (e.g. TiDB Cloud) often pre-create database or scope user to DB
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
            image VARCHAR(512),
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
        )`,
        `CREATE TABLE IF NOT EXISTS product_images (
            image_id INT AUTO_INCREMENT PRIMARY KEY,
            filename VARCHAR(255) UNIQUE NOT NULL,
            mime_type VARCHAR(100) NOT NULL,
            image_data MEDIUMBLOB NOT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )`,
        `CREATE TABLE IF NOT EXISTS login_attempts (
            ip VARCHAR(128) PRIMARY KEY,
            attempt_count INT NOT NULL DEFAULT 0,
            last_attempt_at BIGINT NOT NULL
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
// DIRECT DATABASE READS (SERVERLESS SAFE)
// ========================================================

async function getProducts(filters = {}) {
    let sql = `
        SELECT p.*, b.brand_name, c.category_name
        FROM products p
        LEFT JOIN brands b ON p.brand_id = b.brand_id
        LEFT JOIN categories c ON p.category_id = c.category_id
        WHERE 1=1
    `;
    const params = [];

    if (filters.category) {
        sql += ' AND LOWER(c.category_name) = LOWER(?)';
        params.push(filters.category);
    }
    if (filters.brand) {
        sql += ' AND LOWER(b.brand_name) = LOWER(?)';
        params.push(filters.brand);
    }
    if (filters.search) {
        sql += ' AND (LOWER(p.product_name) LIKE ? OR LOWER(p.description) LIKE ?)';
        const like = `%${filters.search.toLowerCase()}%`;
        params.push(like, like);
    }

    sql += ' ORDER BY p.product_id ASC';
    const [rows] = await pool.execute(sql, params);
    return rows.map(mapProductRow);
}

async function getProductById(productId) {
    const [rows] = await pool.execute(`
        SELECT p.*, b.brand_name, c.category_name
        FROM products p
        LEFT JOIN brands b ON p.brand_id = b.brand_id
        LEFT JOIN categories c ON p.category_id = c.category_id
        WHERE p.product_id = ?
    `, [productId]);
    return rows.length > 0 ? mapProductRow(rows[0]) : null;
}

async function getBrandsWithCounts() {
    const [rows] = await pool.query(`
        SELECT b.brand_id, b.brand_name, b.description, b.status, b.created_at,
               COUNT(p.product_id) AS product_count
        FROM brands b
        LEFT JOIN products p ON p.brand_id = b.brand_id
        GROUP BY b.brand_id, b.brand_name, b.description, b.status, b.created_at
        ORDER BY b.brand_id ASC
    `);
    return rows.map(r => ({
        brandId: r.brand_id,
        brandName: r.brand_name,
        description: r.description || '',
        productCount: Number(r.product_count) || 0,
        status: r.status || 'active',
        createdAt: r.created_at
    }));
}

async function getCategoriesWithCounts() {
    const [rows] = await pool.query(`
        SELECT c.category_id, c.category_name, c.description, c.status,
               COUNT(p.product_id) AS product_count
        FROM categories c
        LEFT JOIN products p ON p.category_id = c.category_id
        GROUP BY c.category_id, c.category_name, c.description, c.status
        ORDER BY c.category_id ASC
    `);
    return rows.map(r => ({
        categoryId: r.category_id,
        categoryName: r.category_name,
        description: r.description || '',
        productCount: Number(r.product_count) || 0,
        status: r.status || 'active'
    }));
}

async function getCustomerByEmail(email) {
    const [rows] = await pool.execute('SELECT * FROM customers WHERE LOWER(email) = LOWER(?) LIMIT 1', [email]);
    if (rows.length === 0) return null;
    const r = rows[0];
    return {
        customerId: r.customer_id,
        customerName: r.customer_name,
        phone: r.phone,
        email: r.email,
        passwordHash: r.password_hash,
        city: r.city || 'India',
        status: r.status || 'Active',
        registeredAt: r.registered_at || (r.created_at ? new Date(r.created_at).toISOString().substring(0, 10) : '2026-11-01')
    };
}

async function getOrdersByCustomer(customerId, email) {
    const [orderRows] = await pool.execute(
        'SELECT * FROM orders WHERE customer_id = ? OR LOWER(email) = LOWER(?) ORDER BY order_id DESC',
        [customerId, email]
    );
    if (orderRows.length === 0) return [];
    const orderIds = orderRows.map(o => o.order_id);
    const placeholders = orderIds.map(() => '?').join(',');
    const [itemRows] = await pool.execute(
        `SELECT * FROM order_items WHERE order_id IN (${placeholders}) ORDER BY item_id ASC`,
        orderIds
    );
    return mapOrderRows(orderRows, itemRows);
}

async function getOrderForTracking(orderId, phone, email) {
    const [orderRows] = await pool.execute(
        'SELECT * FROM orders WHERE order_id = ? AND (phone = ? OR (? <> "" AND LOWER(email) = LOWER(?))) LIMIT 1',
        [orderId, phone || '', email || '', email || '']
    );
    if (orderRows.length === 0) return null;
    const [itemRows] = await pool.execute('SELECT * FROM order_items WHERE order_id = ? ORDER BY item_id ASC', [orderRows[0].order_id]);
    return mapOrderRows(orderRows, itemRows)[0];
}

async function getOrderById(orderId) {
    const [orderRows] = await pool.execute('SELECT * FROM orders WHERE order_id = ? LIMIT 1', [orderId]);
    if (orderRows.length === 0) return null;
    const [itemRows] = await pool.execute('SELECT * FROM order_items WHERE order_id = ? ORDER BY item_id ASC', [orderId]);
    return mapOrderRows(orderRows, itemRows)[0];
}

async function getAllOrders() {
    const [orderRows] = await pool.query('SELECT * FROM orders ORDER BY order_id DESC');
    if (orderRows.length === 0) return [];
    const [itemRows] = await pool.query('SELECT * FROM order_items ORDER BY item_id ASC');
    return mapOrderRows(orderRows, itemRows);
}

async function getAdminDashboard() {
    const [[counts]] = await pool.query(`
        SELECT
            (SELECT COUNT(*) FROM products) AS productCount,
            (SELECT COUNT(*) FROM brands) AS brandCount,
            (SELECT COUNT(*) FROM categories) AS categoryCount,
            (SELECT COUNT(*) FROM customers) AS customerCount,
            (SELECT COUNT(*) FROM orders WHERE order_status <> 'Cancelled') AS activeOrders,
            (SELECT COALESCE(SUM(total_amount), 0) FROM orders WHERE order_status <> 'Cancelled') AS totalRevenue
    `);
    const [recentOrderRows] = await pool.query('SELECT * FROM orders ORDER BY order_id DESC LIMIT 5');
    let recentOrders = [];
    if (recentOrderRows.length > 0) {
        const ids = recentOrderRows.map(r => r.order_id);
        const [itemRows] = await pool.execute(
            `SELECT * FROM order_items WHERE order_id IN (${ids.map(() => '?').join(',')}) ORDER BY item_id ASC`,
            ids
        );
        recentOrders = mapOrderRows(recentOrderRows, itemRows);
    }
    const [topProdRows] = await pool.query(`
        SELECT p.*, b.brand_name, c.category_name
        FROM products p
        LEFT JOIN brands b ON p.brand_id = b.brand_id
        LEFT JOIN categories c ON p.category_id = c.category_id
        ORDER BY p.product_id ASC LIMIT 6
    `);

    return {
        success: true,
        products: Number(counts.productCount) || 0,
        brands: Number(counts.brandCount) || 0,
        categories: Number(counts.categoryCount) || 0,
        orders: Number(counts.activeOrders) || 0,
        totalProducts: Number(counts.productCount) || 0,
        totalBrands: Number(counts.brandCount) || 0,
        totalCategories: Number(counts.categoryCount) || 0,
        totalOrders: Number(counts.activeOrders) || 0,
        customers: Number(counts.customerCount) || 0,
        totalCustomers: Number(counts.customerCount) || 0,
        revenue: Number(counts.totalRevenue) || 0,
        totalRevenue: Number(counts.totalRevenue) || 0,
        recentOrders,
        topProducts: topProdRows.map(mapProductRow)
    };
}

async function getAdminCustomers() {
    const [custRows] = await pool.query('SELECT * FROM customers ORDER BY customer_id ASC');
    const [orderStats] = await pool.query(`
        SELECT customer_id, LOWER(email) AS email_lc, phone, COUNT(*) AS order_cnt, COALESCE(SUM(total_amount), 0) AS total_spent
        FROM orders
        GROUP BY customer_id, LOWER(email), phone
    `);

    return custRows.map(c => {
        const matches = orderStats.filter(
            st => st.customer_id === c.customer_id || st.email_lc === c.email.toLowerCase() || st.phone === c.phone
        );
        const orderCount = matches.reduce((s, m) => s + Number(m.order_cnt), 0);
        const totalSpent = matches.reduce((s, m) => s + Number(m.total_spent), 0);
        return {
            customerId: c.customer_id,
            customerName: c.customer_name,
            email: c.email,
            phone: c.phone,
            city: c.city || 'India',
            registeredAt: c.registered_at || (c.created_at ? new Date(c.created_at).toISOString().substring(0, 10) : '2026-11-01'),
            orderCount,
            totalSpent,
            status: c.status || 'Active'
        };
    });
}

async function getAdminInventory() {
    const prods = await getProducts();
    return prods.map(p => {
        const stock = Number(p.stock) || 0;
        let stockStatus = 'In Stock';
        if (stock <= 0) stockStatus = 'Out of Stock';
        else if (stock <= 5) stockStatus = 'Low Stock';
        const sku = `SS-${(p.brandName || 'SOL').substring(0, 3).toUpperCase()}-${String(p.productId).padStart(3, '0')}`;
        return {
            productId: p.productId,
            productName: p.productName,
            brandName: p.brandName,
            categoryName: p.categoryName,
            subCategory: p.subCategory || 'Footwear',
            sku,
            price: p.price,
            originalPrice: p.originalPrice || p.price,
            stock,
            stockStatus,
            image: p.image,
            description: p.description || '',
            sizes: p.sizes || [],
            colors: p.colors || []
        };
    });
}

// ========================================================
// TRANSACTIONS, MUTATIONS, RATE LIMITING, & IMAGE STORAGE
// ========================================================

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

async function checkRateLimit(ip, windowMs = 60000, maxAttempts = 5) {
    if (!pool) return { limited: false, waitSec: 0 };
    const [rows] = await pool.execute('SELECT attempt_count, last_attempt_at FROM login_attempts WHERE ip = ?', [ip]);
    if (rows.length === 0) return { limited: false, waitSec: 0 };
    const count = Number(rows[0].attempt_count) || 0;
    const last = Number(rows[0].last_attempt_at) || 0;
    const elapsed = Date.now() - last;
    if (count >= maxAttempts && elapsed < windowMs) {
        return { limited: true, waitSec: Math.ceil((windowMs - elapsed) / 1000) };
    }
    return { limited: false, waitSec: 0 };
}

async function recordFailedLogin(ip, windowMs = 60000) {
    if (!pool) return;
    const now = Date.now();
    const [rows] = await pool.execute('SELECT attempt_count, last_attempt_at FROM login_attempts WHERE ip = ?', [ip]);
    const prevCount = (rows.length > 0 && (now - Number(rows[0].last_attempt_at)) < windowMs)
        ? Number(rows[0].attempt_count)
        : 0;
    await pool.execute(
        `INSERT INTO login_attempts (ip, attempt_count, last_attempt_at)
         VALUES (?, ?, ?)
         ON DUPLICATE KEY UPDATE attempt_count = VALUES(attempt_count), last_attempt_at = VALUES(last_attempt_at)`,
        [ip, prevCount + 1, now]
    );
}

async function clearLoginAttempts(ip) {
    if (!pool) return;
    await pool.execute('DELETE FROM login_attempts WHERE ip = ?', [ip]);
}

async function addBrand(name, description) {
    const [res] = await pool.execute(
        'INSERT INTO brands (brand_name, description, status) VALUES (?, ?, ?)',
        [name, description || '', 'active']
    );
    return { brandId: res.insertId, brandName: name, description: description || '', status: 'active', createdAt: new Date().toISOString() };
}

async function deleteBrandSafe(brandId) {
    const [[brand]] = await pool.execute('SELECT * FROM brands WHERE brand_id = ?', [brandId]);
    if (!brand) return { status: 404, success: false, message: 'Brand not found' };
    const [[{ cnt }]] = await pool.execute(
        'SELECT COUNT(*) AS cnt FROM products WHERE brand_id = ?',
        [brandId]
    );
    if (cnt > 0) {
        return {
            status: 400,
            success: false,
            message: `Cannot delete brand "${brand.brand_name}": It is associated with ${cnt} product(s) in your catalog. Please reassign or remove those products first.`
        };
    }
    await pool.execute('DELETE FROM brands WHERE brand_id = ?', [brandId]);
    return { status: 200, success: true, message: `Brand "${brand.brand_name}" deleted successfully` };
}

async function addCategory(name, description) {
    const [res] = await pool.execute(
        'INSERT INTO categories (category_name, description, status) VALUES (?, ?, ?)',
        [name, description || '', 'active']
    );
    return { categoryId: res.insertId, categoryName: name, description: description || '', status: 'active' };
}

async function updateCategory(categoryId, name, description) {
    const [[existing]] = await pool.execute('SELECT * FROM categories WHERE category_id = ?', [categoryId]);
    if (!existing) return { status: 404, success: false, message: 'Category not found' };
    const [dupRows] = await pool.execute(
        'SELECT category_id FROM categories WHERE category_id <> ? AND LOWER(category_name) = LOWER(?)',
        [categoryId, name]
    );
    if (dupRows.length > 0) {
        return { status: 400, success: false, message: `Category "${name}" already exists` };
    }
    await pool.execute(
        'UPDATE categories SET category_name = ?, description = ? WHERE category_id = ?',
        [name, description || '', categoryId]
    );
    return { status: 200, success: true, message: `Category updated to "${name}" successfully` };
}

async function deleteCategorySafe(categoryId) {
    const [[cat]] = await pool.execute('SELECT * FROM categories WHERE category_id = ?', [categoryId]);
    if (!cat) return { status: 404, success: false, message: 'Category not found' };
    const [[{ cnt }]] = await pool.execute('SELECT COUNT(*) AS cnt FROM products WHERE category_id = ?', [categoryId]);
    if (cnt > 0) {
        return {
            status: 400,
            success: false,
            message: `Cannot delete category "${cat.category_name}": It is associated with ${cnt} product(s) in your store catalog. Please reassign or remove those products first.`
        };
    }
    await pool.execute('DELETE FROM categories WHERE category_id = ?', [categoryId]);
    return { status: 200, success: true, message: `Category "${cat.category_name}" deleted successfully` };
}

async function addProduct(p) {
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
    const existing = await getProductById(p.productId);
    if (!existing) return false;
    const merged = {
        productName: p.productName || existing.productName,
        brandId: p.brandId || existing.brandId,
        categoryId: p.categoryId || existing.categoryId,
        description: p.description || existing.description,
        price: p.price || existing.price,
        image: p.image || existing.image,
        stock: (p.stock !== undefined && !isNaN(p.stock)) ? p.stock : existing.stock,
        sizes: p.sizes || existing.sizes,
        colors: p.colors || existing.colors
    };
    await pool.execute(
        `UPDATE products
         SET product_name = ?, brand_id = ?, category_id = ?, description = ?, price = ?, image = ?, stock = ?, sizes = ?, colors = ?
         WHERE product_id = ?`,
        [
            merged.productName,
            merged.brandId,
            merged.categoryId,
            merged.description,
            merged.price,
            merged.image,
            merged.stock,
            JSON.stringify(merged.sizes || []),
            JSON.stringify(merged.colors || []),
            p.productId
        ]
    );
    return true;
}

async function updateProductStock(productId, newStock) {
    const [res] = await pool.execute('UPDATE products SET stock = ? WHERE product_id = ?', [newStock, productId]);
    return res.affectedRows > 0;
}

async function deleteProduct(productId) {
    await pool.execute('DELETE FROM products WHERE product_id = ?', [productId]);
}

async function createCustomer(cust) {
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

async function toggleCustomerStatus(customerId) {
    const [[cust]] = await pool.execute('SELECT customer_id, status FROM customers WHERE customer_id = ?', [customerId]);
    if (!cust) return null;
    const nextStatus = cust.status === 'Suspended' ? 'Active' : 'Suspended';
    await pool.execute('UPDATE customers SET status = ? WHERE customer_id = ?', [nextStatus, customerId]);
    return nextStatus;
}

/**
 * Atomic transactional checkout directly against MySQL product rows & inventory.
 */
async function createOrderFromCart(customer, rawItems, deliveryAddress, phone, promoCode, paymentMethod, providedTxnId) {
    const conn = await pool.getConnection();
    try {
        await conn.beginTransaction();

        let subtotal = 0;
        const verifiedItems = [];

        for (let i = 0; i < rawItems.length; i++) {
            const item = rawItems[i];
            const productId = parseInt(item.productId, 10);
            const requestedQty = parseInt(item.quantity, 10) || 1;

            if (requestedQty <= 0) {
                throw Object.assign(new Error('Invalid item quantity.'), { status: 400 });
            }

            const [rows] = await conn.execute(
                `SELECT p.*, b.brand_name FROM products p LEFT JOIN brands b ON p.brand_id = b.brand_id WHERE p.product_id = ? FOR UPDATE`,
                [productId]
            );
            if (rows.length === 0) {
                throw Object.assign(new Error(`Product SKU #${item.productId} was not found in our catalog.`), { status: 400 });
            }

            const p = rows[0];
            if (Number(p.stock) < requestedQty) {
                throw Object.assign(
                    new Error(`Insufficient stock for "${p.product_name}". Available in warehouse: ${p.stock} units.`),
                    { status: 400, code: 'OUT_OF_STOCK' }
                );
            }

            const [upd] = await conn.execute(
                'UPDATE products SET stock = stock - ? WHERE product_id = ? AND stock >= ?',
                [requestedQty, productId, requestedQty]
            );
            if (upd.affectedRows === 0) {
                throw Object.assign(
                    new Error(`Insufficient stock for "${p.product_name}".`),
                    { status: 400, code: 'OUT_OF_STOCK' }
                );
            }

            const itemPrice = Number(p.price) || 0;
            subtotal += itemPrice * requestedQty;
            const pSizes = parseJsonArray(p.sizes, ['Standard']);
            const pColors = parseJsonArray(p.colors, ['Classic']);

            verifiedItems.push({
                productId,
                productName: p.product_name,
                brandName: p.brand_name || 'SoleStyle',
                quantity: requestedQty,
                price: itemPrice,
                size: item.size || pSizes[0] || 'Standard',
                color: item.color || pColors[0] || 'Classic'
            });
        }

        const shippingFee = subtotal >= 999 ? 0 : 99;
        let discountAmount = 0;
        const promoUpper = (promoCode || '').trim().toUpperCase();
        if (promoUpper === 'SOLE10') discountAmount = Math.round(subtotal * 0.10);
        else if (promoUpper === 'WELCOME20') discountAmount = Math.round(subtotal * 0.20);

        const totalAmount = Math.max(0, subtotal + shippingFee - discountAmount);
        const method = paymentMethod || 'Cash on Delivery';
        const isCOD = method.toLowerCase().includes('cash') || method.toLowerCase().includes('cod');
        const paymentStatus = isCOD ? 'Pending on Delivery' : 'Paid';
        const orderStatus = 'Confirmed';
        const transactionId = providedTxnId || (isCOD
            ? `SS_COD_${Date.now()}_${Math.floor(1000 + Math.random() * 9000)}`
            : `SS_TXN_${Date.now()}_${Math.floor(1000 + Math.random() * 9000)}`);

        const [orderRes] = await conn.execute(
            `INSERT INTO orders
             (customer_id, customer_name, phone, email, address, subtotal, shipping_fee, discount_amount, total_amount, payment_method, payment_status, transaction_id, order_status)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
                customer.customerId,
                customer.customerName,
                phone || customer.phone,
                customer.email,
                deliveryAddress,
                subtotal,
                shippingFee,
                discountAmount,
                totalAmount,
                method,
                paymentStatus,
                transactionId,
                orderStatus
            ]
        );

        const orderId = orderRes.insertId;
        for (const it of verifiedItems) {
            await conn.execute(
                `INSERT INTO order_items (order_id, product_id, product_name, brand_name, quantity, price, size, color)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
                [orderId, it.productId, it.productName, it.brandName, it.quantity, it.price, it.size, it.color]
            );
        }

        await conn.commit();
        return {
            orderId,
            totalAmount,
            paymentMethod: method,
            paymentStatus,
            transactionId,
            isCOD
        };
    } catch (err) {
        await conn.rollback();
        throw err;
    } finally {
        conn.release();
    }
}

async function updateOrderStatus(orderId, newStatus) {
    const conn = await pool.getConnection();
    try {
        await conn.beginTransaction();
        const [[order]] = await conn.execute('SELECT * FROM orders WHERE order_id = ? FOR UPDATE', [orderId]);
        if (!order) {
            await conn.rollback();
            return null;
        }
        const prevStatus = order.order_status;
        let nextPaymentStatus = order.payment_status;
        if (newStatus === 'Delivered' && order.payment_method === 'Cash on Delivery') {
            nextPaymentStatus = 'Paid (Collected)';
        }
        await conn.execute(
            'UPDATE orders SET order_status = ?, payment_status = ? WHERE order_id = ?',
            [newStatus, nextPaymentStatus, orderId]
        );
        if (newStatus === 'Cancelled' && prevStatus !== 'Cancelled') {
            const [items] = await conn.execute('SELECT product_id, quantity FROM order_items WHERE order_id = ?', [orderId]);
            for (const it of items) {
                await conn.execute('UPDATE products SET stock = stock + ? WHERE product_id = ?', [it.quantity || 1, it.product_id]);
            }
        }
        await conn.commit();
        return { orderId, orderStatus: newStatus, paymentStatus: nextPaymentStatus };
    } catch (err) {
        await conn.rollback();
        throw err;
    } finally {
        conn.release();
    }
}

async function cancelCustomerOrder(orderId, phone, customer) {
    const conn = await pool.getConnection();
    try {
        await conn.beginTransaction();
        const [[order]] = await conn.execute('SELECT * FROM orders WHERE order_id = ? FOR UPDATE', [orderId]);
        if (!order) {
            await conn.rollback();
            return { status: 404, success: false, message: 'Order not found or verification details do not match.' };
        }
        const phoneMatch = phone && String(order.phone) === String(phone);
        const ownerMatch = customer && (order.customer_id === customer.customerId || order.email.toLowerCase() === customer.email.toLowerCase());
        if (!phoneMatch && !ownerMatch) {
            await conn.rollback();
            return { status: 404, success: false, message: 'Order not found or verification details do not match.' };
        }
        if (order.order_status === 'Cancelled') {
            await conn.rollback();
            return { status: 400, success: false, message: 'Order is already cancelled.' };
        }
        if (order.order_status === 'Delivered') {
            await conn.rollback();
            return { status: 400, success: false, message: 'Delivered orders cannot be cancelled.' };
        }
        await conn.execute('UPDATE orders SET order_status = ? WHERE order_id = ?', ['Cancelled', orderId]);
        const [items] = await conn.execute('SELECT product_id, quantity FROM order_items WHERE order_id = ?', [orderId]);
        for (const it of items) {
            await conn.execute('UPDATE products SET stock = stock + ? WHERE product_id = ?', [it.quantity || 1, it.product_id]);
        }
        await conn.commit();
        return { status: 200, success: true, message: 'Order cancelled successfully.' };
    } catch (err) {
        await conn.rollback();
        throw err;
    } finally {
        conn.release();
    }
}

async function deleteOrder(orderId) {
    await pool.execute('DELETE FROM orders WHERE order_id = ?', [orderId]);
}

async function saveImage(filename, mimeType, buffer) {
    await pool.execute(
        `INSERT INTO product_images (filename, mime_type, image_data)
         VALUES (?, ?, ?)
         ON DUPLICATE KEY UPDATE mime_type = VALUES(mime_type), image_data = VALUES(image_data)`,
        [filename, mimeType, buffer]
    );
}

async function getImage(filename) {
    if (!pool) return null;
    const [rows] = await pool.execute('SELECT mime_type, image_data FROM product_images WHERE filename = ? LIMIT 1', [filename]);
    if (rows.length === 0) return null;
    return { mimeType: rows[0].mime_type, data: rows[0].image_data };
}

module.exports = {
    loadDotEnv,
    initDatabase,
    ping,
    getStatus,
    isConnected,
    getProducts,
    getProductById,
    getBrandsWithCounts,
    getCategoriesWithCounts,
    getCustomerByEmail,
    getOrdersByCustomer,
    getOrderForTracking,
    getOrderById,
    getAllOrders,
    getAdminDashboard,
    getAdminCustomers,
    getAdminInventory,
    verifyAdminFromDb,
    updateAdminUsername,
    updateAdminPassword,
    saveSession,
    getSession,
    deleteSession,
    checkRateLimit,
    recordFailedLogin,
    clearLoginAttempts,
    addBrand,
    deleteBrandSafe,
    addCategory,
    updateCategory,
    deleteCategorySafe,
    addProduct,
    updateProduct,
    updateProductStock,
    deleteProduct,
    createCustomer,
    toggleCustomerStatus,
    createOrderFromCart,
    updateOrderStatus,
    cancelCustomerOrder,
    deleteOrder,
    saveImage,
    getImage
};
