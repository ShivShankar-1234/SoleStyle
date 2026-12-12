const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

let db = null;
try {
    db = require('./db');
    db.loadDotEnv(__dirname);
} catch (e) {
    // db.js optional in standalone local environments
}

const PORT = Number(process.env.PORT) || 8080;
const IS_PROD = process.env.NODE_ENV === 'production';
const IS_VERCEL = Boolean(process.env.VERCEL);
let PUBLIC_DIR = path.join(__dirname, 'public');
if (!fs.existsSync(PUBLIC_DIR)) {
    PUBLIC_DIR = path.join(__dirname, 'SoleStyle', 'public');
}

// Password Hashing with Crypto Scrypt
function hashPassword(password, salt = null) {
    if (!salt) salt = crypto.randomBytes(16).toString('hex');
    const hash = crypto.scryptSync(password, salt, 64).toString('hex');
    return `${salt}:${hash}`;
}

function verifyPassword(password, storedHash) {
    if (!storedHash || !password) return false;
    if (!storedHash.includes(':')) {
        return false;
    }
    const [salt, originalHash] = storedHash.split(':');
    if (!salt || !originalHash) return false;
    // Support Node scrypt (128 hex chars) and Java PBKDF2WithHmacSHA256 (Base64)
    if (/^[0-9a-f]{128}$/i.test(originalHash)) {
        const testHash = crypto.scryptSync(password, salt, 64);
        const origBuf = Buffer.from(originalHash, 'hex');
        if (testHash.length !== origBuf.length) return false;
        return crypto.timingSafeEqual(testHash, origBuf);
    }
    try {
        const saltBuf = Buffer.from(salt, 'base64');
        const origBuf = Buffer.from(originalHash, 'base64');
        const testHash = crypto.pbkdf2Sync(password, saltBuf, 65536, 32, 'sha256');
        if (testHash.length !== origBuf.length) return false;
        return crypto.timingSafeEqual(testHash, origBuf);
    } catch (e) {
        return false;
    }
}

// In-Memory Database initialized with sample data
let brands = [
    { brandId: 1, brandName: "Nike" },
    { brandId: 2, brandName: "Adidas" },
    { brandId: 3, brandName: "Puma" },
    { brandId: 4, brandName: "Reebok" },
    { brandId: 5, brandName: "Sparks" },
    { brandId: 6, brandName: "SoleStyle Exclusive" },
    { brandId: 7, brandName: "Clarks" }
];

let categories = [
    { categoryId: 1, categoryName: "Men" },
    { categoryId: 2, categoryName: "Women" },
    { categoryId: 3, categoryName: "Kids" },
    { categoryId: 4, categoryName: "Sports Shoes" },
    { categoryId: 5, categoryName: "Formal Shoes" },
    { categoryId: 6, categoryName: "Casual Shoes" },
    { categoryId: 7, categoryName: "Socks" }
];

let products = [
    // Sports Shoes
    {
        productId: 1,
        productName: "Nike Air Zoom Pegasus 40",
        brandName: "Nike",
        brandId: 1,
        categoryName: "Sports Shoes",
        categoryId: 4,
        subCategory: "Running",
        description: "High-performance running sneakers engineered with dual Zoom Air units, responsive React foam, and breathable engineered mesh for elite daily distance.",
        price: 4999,
        originalPrice: 6499,
        discountPercent: 23,
        rating: 4.8,
        reviewCount: 142,
        sizes: ["UK 6", "UK 7", "UK 8", "UK 9", "UK 10", "UK 11"],
        colors: ["Jet Black", "Pure White", "Thunder Grey"],
        badge: "BESTSELLER",
        image: "running.jpg",
        stock: 15,
        status: "active"
    },
    {
        productId: 2,
        productName: "Adidas Ultraboost Light",
        brandName: "Adidas",
        brandId: 2,
        categoryName: "Sports Shoes",
        categoryId: 4,
        subCategory: "Running",
        description: "Experience epic energy return with the lightest Ultraboost ever made. Featuring revolutionary Light BOOST foam and Primeknit+ supportive upper.",
        price: 6499,
        originalPrice: 8499,
        discountPercent: 24,
        rating: 4.9,
        reviewCount: 98,
        sizes: ["UK 7", "UK 8", "UK 9", "UK 10"],
        colors: ["Solar Red", "Core Black", "Cloud White"],
        badge: "TRENDING",
        image: "sports.jpg",
        stock: 12,
        status: "active"
    },
    {
        productId: 3,
        productName: "Adidas Dropset 2 Gym Trainer",
        brandName: "Adidas",
        brandId: 2,
        categoryName: "Sports Shoes",
        categoryId: 4,
        subCategory: "Gym",
        description: "Engineered for strength training, lifting, and high-intensity gym sessions. Dual-density midsole provides rock-solid stability and grip.",
        price: 5499,
        originalPrice: 7299,
        discountPercent: 25,
        rating: 4.7,
        reviewCount: 68,
        sizes: ["UK 7", "UK 8", "UK 9", "UK 10", "UK 11"],
        colors: ["Core Black", "Signal Orange"],
        badge: "GYM PRO",
        image: "sports.jpg",
        stock: 18,
        status: "active"
    },
    {
        productId: 4,
        productName: "Puma Fuse 2.0 Cross Trainer",
        brandName: "Puma",
        brandId: 3,
        categoryName: "Sports Shoes",
        categoryId: 4,
        subCategory: "Training",
        description: "Built with feedback from elite athletes. Features PUMAGRIP durable rubber for multi-surface traction and wide toe box for natural stability.",
        price: 4299,
        originalPrice: 5999,
        discountPercent: 28,
        rating: 4.6,
        reviewCount: 54,
        sizes: ["UK 7", "UK 8", "UK 9", "UK 10"],
        colors: ["Asphalt Grey", "Neon Lime"],
        badge: "TRAINING",
        image: "running.jpg",
        stock: 20,
        status: "active"
    },
    {
        productId: 5,
        productName: "Sparks Ultra-Cushion Walk 360",
        brandName: "Sparks",
        brandId: 5,
        categoryName: "Sports Shoes",
        categoryId: 4,
        subCategory: "Walking",
        description: "Featherweight walking footwear with 360-degree memory foam insole and slip-resistant grooves. Perfect for everyday 10k daily step routines.",
        price: 1899,
        originalPrice: 2499,
        discountPercent: 24,
        rating: 4.5,
        reviewCount: 88,
        sizes: ["UK 6", "UK 7", "UK 8", "UK 9", "UK 10"],
        colors: ["Navy Blue", "Charcoal Grey"],
        badge: "COMFORT WALK",
        image: "casual.jpg",
        stock: 28,
        status: "active"
    },
    {
        productId: 6,
        productName: "Nike Court Air Zoom Basketball",
        brandName: "Nike",
        brandId: 1,
        categoryName: "Sports Shoes",
        categoryId: 4,
        subCategory: "Basketball",
        description: "Explosive on-court responsiveness featuring Zoom Air cushioning under the ball of the foot and multi-directional herringbone traction.",
        price: 6999,
        originalPrice: 8999,
        discountPercent: 22,
        rating: 4.9,
        reviewCount: 110,
        sizes: ["UK 8", "UK 9", "UK 10", "UK 11"],
        colors: ["University Red", "Midnight Navy"],
        badge: "HOOPS ELITE",
        image: "sports.jpg",
        stock: 14,
        status: "active"
    },

    // Formal Shoes
    {
        productId: 7,
        productName: "SoleStyle Royal Italian Oxford",
        brandName: "SoleStyle Exclusive",
        brandId: 6,
        categoryName: "Formal Shoes",
        categoryId: 5,
        subCategory: "Oxford",
        description: "Masterfully crafted closed-lacing Oxford shoe made from full-grain calfskin leather with Blake-stitched leather sole and memory cushion bed.",
        price: 3999,
        originalPrice: 5999,
        discountPercent: 33,
        rating: 4.9,
        reviewCount: 82,
        sizes: ["UK 6", "UK 7", "UK 8", "UK 9", "UK 10", "UK 11"],
        colors: ["Classic Jet Black", "Deep Tan"],
        badge: "PREMIUM FORMAL",
        image: "mensneaker.jpg",
        stock: 20,
        status: "active"
    },
    {
        productId: 8,
        productName: "SoleStyle Classic Leather Derby",
        brandName: "SoleStyle Exclusive",
        brandId: 6,
        categoryName: "Formal Shoes",
        categoryId: 5,
        subCategory: "Derby",
        description: "Versatile open-laced Derby shoes offering maximum comfort across high insteps. Premium vegetable-tanned leather with non-slip rubber heel.",
        price: 3499,
        originalPrice: 4999,
        discountPercent: 30,
        rating: 4.7,
        reviewCount: 64,
        sizes: ["UK 7", "UK 8", "UK 9", "UK 10"],
        colors: ["Cognac Brown", "Rich Black"],
        badge: "EXECUTIVE",
        image: "mensneaker.jpg",
        stock: 22,
        status: "active"
    },
    {
        productId: 9,
        productName: "SoleStyle Handcrafted Penny Loafer",
        brandName: "SoleStyle Exclusive",
        brandId: 6,
        categoryName: "Formal Shoes",
        categoryId: 5,
        subCategory: "Loafers",
        description: "Timeless slip-on dress loafers detailed with a saddle strap and pinch penny slot. Soft glove-leather lining ensures all-day breathable wear.",
        price: 3799,
        originalPrice: 5299,
        discountPercent: 28,
        rating: 4.8,
        reviewCount: 71,
        sizes: ["UK 7", "UK 8", "UK 9", "UK 10"],
        colors: ["Burgundy Cherry", "Espresso Brown"],
        badge: "HANDCRAFTED",
        image: "mensneaker.jpg",
        stock: 16,
        status: "active"
    },
    {
        productId: 10,
        productName: "SoleStyle Double Monk Strap Executive",
        brandName: "SoleStyle Exclusive",
        brandId: 6,
        categoryName: "Formal Shoes",
        categoryId: 5,
        subCategory: "Monk Strap",
        description: "Distinguished double buckle brass buckle monk shoes handcrafted from polished burnished leather. The ultimate statement in boardroom style.",
        price: 4299,
        originalPrice: 6299,
        discountPercent: 32,
        rating: 4.8,
        reviewCount: 49,
        sizes: ["UK 8", "UK 9", "UK 10", "UK 11"],
        colors: ["Antique Tan", "Midnight Black"],
        badge: "LUXURY",
        image: "mensneaker.jpg",
        stock: 14,
        status: "active"
    },

    // Casual Shoes
    {
        productId: 11,
        productName: "Puma Classic Suede Sneaker",
        brandName: "Puma",
        brandId: 3,
        categoryName: "Casual Shoes",
        categoryId: 6,
        subCategory: "Sneakers",
        description: "A streetwear icon since 1968. Crafted from velvety suede with full lace closure, padded collar, and durable rubber traction cupsole.",
        price: 3299,
        originalPrice: 4299,
        discountPercent: 23,
        rating: 4.7,
        reviewCount: 96,
        sizes: ["UK 6", "UK 7", "UK 8", "UK 9", "UK 10"],
        colors: ["Puma Black", "Peacoat Navy", "Forest Green"],
        badge: "ICONIC",
        image: "sneakers.jpg",
        stock: 25,
        status: "active"
    },
    {
        productId: 12,
        productName: "SoleStyle Urban Low Canvas",
        brandName: "SoleStyle Exclusive",
        brandId: 6,
        categoryName: "Casual Shoes",
        categoryId: 6,
        subCategory: "Canvas",
        description: "Durable 14oz organic cotton canvas sneakers with vulcanized rubber waffle sole. Casual, breathable, and easily washable.",
        price: 1699,
        originalPrice: 2299,
        discountPercent: 26,
        rating: 4.6,
        reviewCount: 58,
        sizes: ["UK 6", "UK 7", "UK 8", "UK 9", "UK 10"],
        colors: ["Off White", "Pitch Black", "Olive Green"],
        badge: "EVERYDAY ESSENTIAL",
        image: "casual.jpg",
        stock: 35,
        status: "active"
    },
    {
        productId: 13,
        productName: "Reebok Slip-On Comfort Ease",
        brandName: "Reebok",
        brandId: 4,
        categoryName: "Casual Shoes",
        categoryId: 6,
        subCategory: "Slip-on",
        description: "Effortless slip-on leisure shoes with stretch-mesh knit upper and cushioned EVA footbed. Ideal for airport travels, casual outings and college.",
        price: 2499,
        originalPrice: 3299,
        discountPercent: 24,
        rating: 4.5,
        reviewCount: 42,
        sizes: ["UK 7", "UK 8", "UK 9", "UK 10"],
        colors: ["Heather Grey", "Deep Navy"],
        badge: "SLIP-ON",
        image: "mensneaker.jpg",
        stock: 20,
        status: "active"
    },
    {
        productId: 14,
        productName: "Sparks Active Flex Daily",
        brandName: "Sparks",
        brandId: 5,
        categoryName: "Casual Shoes",
        categoryId: 6,
        subCategory: "Everyday Shoes",
        description: "Rugged and resilient everyday shoes designed for heavy Indian street use. Anti-skid grip pattern and impact-absorbing heel cushions.",
        price: 1399,
        originalPrice: 1799,
        discountPercent: 22,
        rating: 4.4,
        reviewCount: 112,
        sizes: ["UK 6", "UK 7", "UK 8", "UK 9", "UK 10"],
        colors: ["Slate Black", "Steel Grey"],
        badge: "DURABLE",
        image: "kids.jpg",
        stock: 40,
        status: "active"
    },

    // Socks
    {
        productId: 15,
        productName: "SoleStyle Dri-Fit Ankle Socks (Pack of 3)",
        brandName: "SoleStyle Exclusive",
        brandId: 6,
        categoryName: "Socks",
        categoryId: 7,
        subCategory: "Ankle Socks",
        description: "Premium low-cut moisture-wicking ankle socks with targeted arch band compression and reinforced heel and toe for zero slippage.",
        price: 399,
        originalPrice: 599,
        discountPercent: 33,
        rating: 4.8,
        reviewCount: 150,
        sizes: ["Free Size (UK 6-11)"],
        colors: ["Assorted (Black, White, Grey)"],
        badge: "PACK OF 3",
        image: "running.jpg",
        stock: 50,
        status: "active"
    },
    {
        productId: 16,
        productName: "Nike Everyday Cushion Crew Socks (3-Pack)",
        brandName: "Nike",
        brandId: 1,
        categoryName: "Socks",
        categoryId: 7,
        subCategory: "Crew Socks",
        description: "Classic mid-calf crew socks with thick terry sole padding for impact protection during workouts and daily lifestyle wear.",
        price: 699,
        originalPrice: 899,
        discountPercent: 22,
        rating: 4.9,
        reviewCount: 210,
        sizes: ["Free Size (UK 7-11)"],
        colors: ["Triple White", "Triple Black"],
        badge: "TOP RATED",
        image: "sports.jpg",
        stock: 45,
        status: "active"
    },
    {
        productId: 17,
        productName: "Puma High-Impact Compression Sports Socks",
        brandName: "Puma",
        brandId: 3,
        categoryName: "Socks",
        categoryId: 7,
        subCategory: "Sports Socks",
        description: "High-performance marathon and football sports socks with graduated compression zones that promote blood circulation and reduce fatigue.",
        price: 499,
        originalPrice: 699,
        discountPercent: 28,
        rating: 4.7,
        reviewCount: 78,
        sizes: ["Free Size (UK 6-10)"],
        colors: ["Black / Neon Accent"],
        badge: "SPORTS TECH",
        image: "sneakers.jpg",
        stock: 35,
        status: "active"
    },
    {
        productId: 18,
        productName: "SoleStyle Luxury Bamboo Formal Socks (3-Pack)",
        brandName: "SoleStyle Exclusive",
        brandId: 6,
        categoryName: "Socks",
        categoryId: 7,
        subCategory: "Formal Socks",
        description: "Ultra-soft, naturally anti-bacterial socks spun from organic bamboo fiber. Temperature-regulating and odor-resistant for formal workwear.",
        price: 549,
        originalPrice: 799,
        discountPercent: 31,
        rating: 4.9,
        reviewCount: 95,
        sizes: ["Free Size (UK 7-11)"],
        colors: ["Executive Mix (Charcoal, Navy, Black)"],
        badge: "ORGANIC BAMBOO",
        image: "mensneaker.jpg",
        stock: 40,
        status: "active"
    },
    {
        productId: 19,
        productName: "SoleStyle Pure Combed Cotton Socks (5-Pack)",
        brandName: "SoleStyle Exclusive",
        brandId: 6,
        categoryName: "Socks",
        categoryId: 7,
        subCategory: "Cotton Socks",
        description: "Super-combed 100% Indian cotton socks crafted with hand-linked seamless toes for zero friction inside your shoes all day.",
        price: 599,
        originalPrice: 899,
        discountPercent: 33,
        rating: 4.8,
        reviewCount: 130,
        sizes: ["Free Size (UK 6-11)"],
        colors: ["Multicolor Pack"],
        badge: "VALUE PACK OF 5",
        image: "casual.jpg",
        stock: 60,
        status: "active"
    },

    // Men, Women, Kids Preserved Categories
    {
        productId: 20,
        productName: "Adidas Originals Streetwear",
        brandName: "Adidas",
        brandId: 2,
        categoryName: "Women",
        categoryId: 2,
        subCategory: "Sneakers",
        description: "Chic and sporty silhouette designed specifically for women. Soft leather upper with subtle metallic details and cloudfoam step-in comfort.",
        price: 4199,
        originalPrice: 5499,
        discountPercent: 24,
        rating: 4.7,
        reviewCount: 65,
        sizes: ["UK 4", "UK 5", "UK 6", "UK 7", "UK 8"],
        colors: ["Rose Gold", "Chalk White", "Core Black"],
        badge: "WOMEN POPULAR",
        image: "fashion.jpg",
        stock: 16,
        status: "active"
    },
    {
        productId: 21,
        productName: "Sparks Kids Joy Runner",
        brandName: "Sparks",
        brandId: 5,
        categoryName: "Kids",
        categoryId: 3,
        subCategory: "Running",
        description: "Lightweight, flexible running sneakers for active children. Features non-marking soles, easy velcro strapping, and reinforced toe cap.",
        price: 1499,
        originalPrice: 1999,
        discountPercent: 25,
        rating: 4.5,
        reviewCount: 52,
        sizes: ["UK 1", "UK 2", "UK 3", "UK 4", "UK 5"],
        colors: ["Cobalt Blue", "Neon Orange", "Spark Pink"],
        badge: "KIDS CHOICE",
        image: "kids.jpg",
        stock: 25,
        status: "active"
    },
    {
        productId: 22,
        productName: "Reebok Urban Men Heritage Sneaker",
        brandName: "Reebok",
        brandId: 4,
        categoryName: "Men",
        categoryId: 1,
        subCategory: "Everyday Shoes",
        description: "Clean heritage court shoes built for effortless urban styling. Die-cut EVA midsole provides lightweight shock absorption and comfort.",
        price: 2899,
        originalPrice: 3899,
        discountPercent: 26,
        rating: 4.6,
        reviewCount: 44,
        sizes: ["UK 6", "UK 7", "UK 8", "UK 9", "UK 10", "UK 11"],
        colors: ["White/Navy", "Triple White", "Black/Gum"],
        badge: "HOT DEAL",
        image: "mensneaker.jpg",
        stock: 18,
        status: "active"
    }
];

let orders = (!IS_PROD || process.env.SEED_DEMO_DATA === 'true') ? [
    {
        orderId: 1001,
        customerId: 1,
        customerName: "Rahul Sharma",
        phone: "9876543210",
        email: "rahul@example.com",
        address: "Flat 402, Green Avenue, Mumbai, MH - 400001",
        subtotal: 4999,
        shippingFee: 0,
        discountAmount: 0,
        totalAmount: 4999,
        paymentMethod: "UPI (Google Pay)",
        paymentStatus: "Paid",
        transactionId: "SS_TXN_1001_8392",
        orderStatus: "Delivered",
        orderDate: "2026-11-14 14:30:00",
        items: [
            { itemId: 1, orderId: 1001, productId: 1, productName: "Nike Air Zoom Pegasus 40", quantity: 1, price: 4999, size: "UK 9", color: "Jet Black" }
        ]
    },
    {
        orderId: 1002,
        customerId: 2,
        customerName: "Priya Patel",
        phone: "9823456781",
        email: "priya.patel@gmail.com",
        address: "B-12, Sunrise Residency, Bandra West, Mumbai, MH - 400050",
        subtotal: 8398,
        shippingFee: 0,
        discountAmount: 0,
        totalAmount: 8398,
        paymentMethod: "Credit Card",
        paymentStatus: "Paid",
        transactionId: "SS_TXN_1002_4719",
        orderStatus: "Shipped",
        orderDate: "2026-11-15 16:45:00",
        items: [
            { itemId: 2, orderId: 1002, productId: 20, productName: "Adidas Originals Streetwear", quantity: 2, price: 4199, size: "UK 6", color: "Rose Gold" }
        ]
    },
    {
        orderId: 1003,
        customerId: 3,
        customerName: "Amit Verma",
        phone: "9712345678",
        email: "amit.verma@outlook.com",
        address: "Sector 18, Block C, Noida, UP - 201301",
        subtotal: 6499,
        shippingFee: 0,
        discountAmount: 0,
        totalAmount: 6499,
        paymentMethod: "Net Banking (HDFC)",
        paymentStatus: "Paid",
        transactionId: "SS_TXN_1003_1204",
        orderStatus: "Confirmed",
        orderDate: "2026-11-16 11:20:00",
        items: [
            { itemId: 3, orderId: 1003, productId: 2, productName: "Adidas Ultraboost Light", quantity: 1, price: 6499, size: "UK 8", color: "Cloud White" }
        ]
    },
    {
        orderId: 1004,
        customerId: 4,
        customerName: "Neha Singh",
        phone: "9867543219",
        email: "neha.singh@yahoo.com",
        address: "Indiranagar, 100ft Road, Bangalore, KA - 560038",
        subtotal: 4798,
        shippingFee: 0,
        discountAmount: 0,
        totalAmount: 4798,
        paymentMethod: "Cash on Delivery",
        paymentStatus: "Pending on Delivery",
        transactionId: "SS_COD_1004_9921",
        orderStatus: "Pending",
        orderDate: "2026-11-17 18:10:00",
        items: [
            { itemId: 4, orderId: 1004, productId: 11, productName: "Puma Classic Suede Sneaker", quantity: 1, price: 3299, size: "UK 7", color: "Puma Black" },
            { itemId: 5, orderId: 1004, productId: 21, productName: "Sparks Kids Joy Runner", quantity: 1, price: 1499, size: "UK 3", color: "Cobalt Blue" }
        ]
    }
] : [];

let customers = (!IS_PROD || process.env.SEED_DEMO_DATA === 'true') ? [
    {
        customerId: 1,
        customerName: "Rahul Sharma",
        phone: "9876543210",
        email: "rahul@example.com",
        passwordHash: hashPassword("customer123"),
        registeredAt: "2026-10-12",
        city: "Mumbai"
    },
    {
        customerId: 2,
        customerName: "Priya Patel",
        phone: "9823456781",
        email: "priya.patel@gmail.com",
        passwordHash: hashPassword("customer123"),
        registeredAt: "2026-10-24",
        city: "Mumbai"
    },
    {
        customerId: 3,
        customerName: "Amit Verma",
        phone: "9712345678",
        email: "amit.verma@outlook.com",
        passwordHash: hashPassword("customer123"),
        registeredAt: "2026-11-01",
        city: "Noida"
    },
    {
        customerId: 4,
        customerName: "Neha Singh",
        phone: "9867543219",
        email: "neha.singh@yahoo.com",
        passwordHash: hashPassword("customer123"),
        registeredAt: "2026-11-08",
        city: "Bangalore"
    }
] : [];

// Session stores & Runtime Admin Credentials
const adminSessions = new Map();
const loginAttempts = new Map();
const customerSessions = new Map();

// Runtime admin override (used when env vars set or admin updates credentials in-memory)
const runtimeAdmin = {
    username: (process.env.ADMIN_USERNAME || (IS_PROD ? '' : 'admin')).trim(),
    passwordHash: process.env.ADMIN_PASSWORD_HASH
        ? process.env.ADMIN_PASSWORD_HASH.trim()
        : (process.env.ADMIN_PASSWORD
            ? hashPassword(process.env.ADMIN_PASSWORD)
            : (IS_PROD ? '' : hashPassword('password123')))
};

const MIME_TYPES = {
    '.html': 'text/html; charset=UTF-8',
    '.css': 'text/css; charset=UTF-8',
    '.js': 'application/javascript; charset=UTF-8',
    '.json': 'application/json; charset=UTF-8',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.webp': 'image/webp',
    '.svg': 'image/svg+xml',
    '.ico': 'image/x-icon'
};

function getSecurityHeaders(req) {
    const allowedOrigin = process.env.ALLOWED_ORIGIN || req.headers.origin || '';
    const headers = {
        'X-Content-Type-Options': 'nosniff',
        'X-Frame-Options': 'SAMEORIGIN',
        'Referrer-Policy': 'strict-origin-when-cross-origin'
    };
    if (allowedOrigin) {
        headers['Access-Control-Allow-Origin'] = allowedOrigin;
        headers['Access-Control-Allow-Credentials'] = 'true';
        headers['Access-Control-Allow-Headers'] = 'Origin, X-Requested-With, Content-Type, Accept, Authorization';
        headers['Access-Control-Allow-Methods'] = 'GET, POST, PUT, DELETE, OPTIONS';
    }
    return headers;
}

function buildCookie(name, value, req, maxAgeSec = 86400) {
    const isHttps = IS_PROD || req.headers['x-forwarded-proto'] === 'https';
    const secureFlag = isHttps ? '; Secure' : '';
    return `${name}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAgeSec}${secureFlag}`;
}

function sendJson(res, statusCode, data, headers = {}, req = null) {
    const secHeaders = req ? getSecurityHeaders(req) : {
        'X-Content-Type-Options': 'nosniff',
        'X-Frame-Options': 'SAMEORIGIN'
    };
    res.writeHead(statusCode, {
        'Content-Type': 'application/json; charset=UTF-8',
        ...secHeaders,
        ...headers
    });
    res.end(JSON.stringify(data));
}

function parseStringBody(body, contentType) {
    try {
        if (contentType && contentType.includes('application/json')) {
            return JSON.parse(body || '{}');
        }
        const parsed = {};
        const params = new URLSearchParams(body || '');
        for (const [key, value] of params.entries()) {
            parsed[key] = value;
        }
        return parsed;
    } catch (e) {
        return {};
    }
}

function parseBody(req) {
    if (req.body !== undefined && req.body !== null) {
        if (Buffer.isBuffer(req.body)) {
            return Promise.resolve(parseStringBody(req.body.toString('utf8'), req.headers['content-type'] || ''));
        }
        if (typeof req.body === 'string') {
            return Promise.resolve(parseStringBody(req.body, req.headers['content-type'] || ''));
        }
        if (typeof req.body === 'object') {
            return Promise.resolve(req.body);
        }
    }
    if (req.readableEnded) {
        return Promise.resolve({});
    }
    return new Promise((resolve, reject) => {
        const chunks = [];
        let size = 0;
        req.on('data', chunk => {
            size += chunk.length;
            if (size <= 5 * 1024 * 1024) chunks.push(chunk);
        });
        req.on('end', () => {
            const body = Buffer.concat(chunks).toString('utf8');
            resolve(parseStringBody(body, req.headers['content-type'] || ''));
        });
        req.on('error', err => reject(err));
    });
}

function extractMultipartImageFromBuffer(buf, boundary) {
    const boundaryBuf = Buffer.from(boundary);
    const start = buf.indexOf(boundaryBuf);
    if (start === -1) throw new Error('No multipart payload found');
    const headerStart = start + boundaryBuf.length + 2;
    const headerEnd = buf.indexOf(Buffer.from('\r\n\r\n'), headerStart);
    if (headerEnd === -1) throw new Error('Malformed multipart headers');
    const headersText = buf.slice(headerStart, headerEnd).toString('utf8');
    const filenameMatch = headersText.match(/filename="([^"]+)"/i);
    const origName = filenameMatch ? path.basename(filenameMatch[1]) : 'upload.jpg';
    const ext = path.extname(origName).toLowerCase();
    if (!['.jpg', '.jpeg', '.png', '.webp'].includes(ext)) {
        throw new Error('Only JPG, JPEG, PNG, and WebP images are supported');
    }
    const dataStart = headerEnd + 4;
    const nextBoundary = buf.indexOf(Buffer.from('\r\n' + boundary), dataStart);
    if (nextBoundary === -1) throw new Error('Malformed multipart body');
    const fileBuffer = buf.slice(dataStart, nextBoundary);
    return { ext, fileBuffer };
}

function parseMultipartImage(req) {
    return new Promise((resolve, reject) => {
        const contentType = req.headers['content-type'] || '';
        const match = contentType.match(/boundary=(?:"([^"]+)"|([^;]+))/i);
        if (!match) return reject(new Error('Invalid multipart boundary'));
        const boundary = '--' + (match[1] || match[2]);
        const MAX_BYTES = 5 * 1024 * 1024;
        if (Buffer.isBuffer(req.body)) {
            if (req.body.length > MAX_BYTES) return reject(new Error('Image exceeds 5MB limit'));
            try {
                return resolve(extractMultipartImageFromBuffer(req.body, boundary));
            } catch (err) {
                return reject(err);
            }
        }
        if (req.readableEnded) {
            return reject(new Error('No multipart payload found'));
        }
        const chunks = [];
        let size = 0;
        req.on('data', chunk => {
            size += chunk.length;
            if (size > MAX_BYTES) {
                reject(new Error('Image exceeds 5MB limit'));
                req.destroy();
                return;
            }
            chunks.push(chunk);
        });
        req.on('end', () => {
            try {
                resolve(extractMultipartImageFromBuffer(Buffer.concat(chunks), boundary));
            } catch (err) {
                reject(err);
            }
        });
        req.on('error', err => reject(err));
    });
}

function parseCookies(req) {
    const list = {};
    const rc = req.headers.cookie;
    if (rc) {
        rc.split(';').forEach(cookie => {
            const idx = cookie.indexOf('=');
            if (idx > 0) {
                const k = cookie.slice(0, idx).trim();
                const v = cookie.slice(idx + 1).trim();
                try { list[k] = decodeURIComponent(v); } catch (e) { list[k] = v; }
            }
        });
    }
    return list;
}

let initPromise = null;
async function ensureInitialized() {
    if (!db) return false;
    if (db.isConnected()) return true;
    if (!initPromise) {
        initPromise = db.initDatabase({ brands, categories, products }, hashPassword)
            .catch((err) => {
                console.error('[DB] Initialization error:', err.message);
                return null;
            })
            .finally(() => {
                initPromise = null;
            });
    }
    await initPromise;
    return db.isConnected();
}

async function uploadImageToPersistentStorage(ext, fileBuffer) {
    const mimeMap = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp' };
    const mimeType = mimeMap[ext] || 'image/jpeg';
    const filename = `${crypto.randomUUID()}${ext}`;

    // 1. Vercel Blob Storage (Official Cloud Object Storage)
    if (process.env.BLOB_READ_WRITE_TOKEN) {
        const blobRes = await fetch(`https://blob.vercel-storage.com/solestyle/${filename}`, {
            method: 'PUT',
            headers: {
                'Authorization': `Bearer ${process.env.BLOB_READ_WRITE_TOKEN}`,
                'x-api-version': '7',
                'x-content-type': mimeType,
                'x-add-random-suffix': '0'
            },
            body: fileBuffer
        });
        const blobData = await blobRes.json();
        if (!blobRes.ok || !blobData.url) {
            throw new Error(blobData.error?.message || 'Vercel Blob upload failed');
        }
        return { url: blobData.url, storage: 'vercel-blob' };
    }

    // 2. Cloudinary Storage (Optional Cloud Media CDN)
    if (process.env.CLOUDINARY_CLOUD_NAME && process.env.CLOUDINARY_API_KEY && process.env.CLOUDINARY_API_SECRET) {
        const timestamp = Math.floor(Date.now() / 1000);
        const folder = 'solestyle';
        const sigPayload = `folder=${folder}&timestamp=${timestamp}${process.env.CLOUDINARY_API_SECRET}`;
        const signature = crypto.createHash('sha1').update(sigPayload).digest('hex');

        const form = new FormData();
        form.append('file', new Blob([fileBuffer], { type: mimeType }), filename);
        form.append('api_key', process.env.CLOUDINARY_API_KEY);
        form.append('timestamp', String(timestamp));
        form.append('folder', folder);
        form.append('signature', signature);

        const cloudRes = await fetch(`https://api.cloudinary.com/v1_1/${process.env.CLOUDINARY_CLOUD_NAME}/image/upload`, {
            method: 'POST',
            body: form
        });
        const cloudData = await cloudRes.json();
        if (!cloudRes.ok || !cloudData.secure_url) {
            throw new Error(cloudData.error?.message || 'Cloudinary upload failed');
        }
        return { url: cloudData.secure_url, storage: 'cloudinary' };
    }

    // 3. TiDB / MySQL Persistent Image Store (Zero Vercel FS reliance)
    if (db && db.isConnected()) {
        await db.saveImage(filename, mimeType, fileBuffer);
        return { url: `/api/images/${filename}`, storage: 'mysql' };
    }

    // 4. Local Dev Filesystem Fallback (Never used on Vercel)
    if (IS_VERCEL) {
        throw new Error('Persistent image storage requires BLOB_READ_WRITE_TOKEN, Cloudinary, or MySQL DATABASE_URL on Vercel.');
    }
    const imagesDir = path.join(PUBLIC_DIR, 'images');
    if (!fs.existsSync(imagesDir)) fs.mkdirSync(imagesDir, { recursive: true });
    fs.writeFileSync(path.join(imagesDir, filename), fileBuffer);
    return { url: filename, storage: 'local-fs' };
}

async function handleRequest(req, res) {
    await ensureInitialized();

    const parsedUrl = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    const pathname = parsedUrl.pathname;
    const query = Object.fromEntries(parsedUrl.searchParams.entries());
    const cookies = parseCookies(req);

    const getCookie = (name) => cookies[name];

    async function getAuthenticatedCustomer() {
        const token = getCookie('SOLESTYLE_CUSTOMER_SESSION');
        if (!token) return null;
        if (db && db.isConnected()) {
            return await db.getSession(token, 'customer');
        }
        return customerSessions.has(token) ? customerSessions.get(token) : null;
    }

    async function getAuthenticatedAdmin() {
        const token = getCookie('SOLESTYLE_SESSION');
        if (!token) return null;
        if (db && db.isConnected()) {
            const dbSess = await db.getSession(token, 'admin');
            return (dbSess && dbSess.username) ? dbSess.username : null;
        }
        return adminSessions.has(token) ? adminSessions.get(token) : null;
    }

    // CORS pre-flight
    if (req.method === 'OPTIONS') {
        res.writeHead(204, getSecurityHeaders(req));
        return res.end();
    }

    // Health Check Endpoint
    if ((pathname === '/api/health' || pathname === '/healthz') && req.method === 'GET') {
        const dbHealthy = db && db.getStatus().configured ? await db.ping() : false;
        const statusInfo = db ? db.getStatus() : { configured: false, connected: false, dialect: 'in-memory' };
        return sendJson(res, 200, {
            status: 'ok',
            service: 'SoleStyle E-Commerce',
            environment: IS_PROD ? 'production' : 'development',
            runtime: IS_VERCEL ? 'vercel-serverless' : 'node-server',
            database: dbHealthy ? 'connected' : (statusInfo.configured ? 'disconnected' : 'in-memory'),
            timestamp: new Date().toISOString()
        }, {}, req);
    }

    // Serve Persisted Uploaded Images from MySQL (when Blob/Cloudinary not configured)
    if (pathname.startsWith('/api/images/') && req.method === 'GET') {
        const filename = path.basename(pathname);
        if (db && db.isConnected()) {
            const img = await db.getImage(filename);
            if (img && img.data) {
                res.writeHead(200, {
                    'Content-Type': img.mimeType || 'image/jpeg',
                    'Cache-Control': 'public, max-age=31536000, immutable',
                    ...getSecurityHeaders(req)
                });
                return res.end(img.data);
            }
        }
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=UTF-8', ...getSecurityHeaders(req) });
        return res.end('Image not found');
    }

    // API: Products
    if (pathname === '/api/products' && req.method === 'GET') {
        if (db && db.isConnected()) {
            const result = await db.getProducts({
                category: query.category,
                brand: query.brand,
                search: query.search
            });
            return sendJson(res, 200, result, {}, req);
        }
        let result = products;
        if (query.category) {
            result = result.filter(p => p.categoryName.toLowerCase() === query.category.toLowerCase());
        }
        if (query.brand) {
            result = result.filter(p => p.brandName.toLowerCase() === query.brand.toLowerCase());
        }
        if (query.search) {
            const q = query.search.toLowerCase();
            result = result.filter(p => p.productName.toLowerCase().includes(q) || (p.description && p.description.toLowerCase().includes(q)));
        }
        return sendJson(res, 200, result, {}, req);
    }

    // API: Brands & Categories (Public + Admin Aliases)
    if ((pathname === '/api/brands' || pathname === '/api/admin/brands') && req.method === 'GET') {
        if (db && db.isConnected()) {
            const rows = await db.getBrandsWithCounts();
            return sendJson(res, 200, rows, {}, req);
        }
        const brandsWithCounts = brands.map(b => {
            const count = products.filter(p => p.brandId === b.brandId || (p.brandName && p.brandName.toLowerCase() === b.brandName.toLowerCase())).length;
            return { ...b, productCount: count, status: 'active' };
        });
        return sendJson(res, 200, brandsWithCounts, {}, req);
    }

    if ((pathname === '/api/categories' || pathname === '/api/admin/categories') && req.method === 'GET') {
        if (db && db.isConnected()) {
            const rows = await db.getCategoriesWithCounts();
            return sendJson(res, 200, rows, {}, req);
        }
        const categoriesWithCounts = categories.map(c => {
            const count = products.filter(p => p.categoryId === c.categoryId || (p.categoryName && p.categoryName.toLowerCase() === c.categoryName.toLowerCase())).length;
            return { ...c, productCount: count, status: c.status || 'active' };
        });
        return sendJson(res, 200, categoriesWithCounts, {}, req);
    }

    // API: Single Product
    if (pathname.startsWith('/api/products/') && req.method === 'GET') {
        const id = parseInt(pathname.split('/').pop(), 10);
        if (db && db.isConnected()) {
            const product = await db.getProductById(id);
            if (product) return sendJson(res, 200, product, {}, req);
            return sendJson(res, 404, { success: false, message: "Product not found" }, {}, req);
        }
        const product = products.find(p => p.productId === id);
        if (product) {
            return sendJson(res, 200, product, {}, req);
        }
        return sendJson(res, 404, { success: false, message: "Product not found" }, {}, req);
    }

    // ========================================================
    // CUSTOMER AUTHENTICATION APIS (PHASE 1 & PHASE 2)
    // ========================================================

    // Customer Registration
    if (pathname === '/api/customer/register' && req.method === 'POST') {
        const body = await parseBody(req);
        const name = (body.customerName || body.name || body.fullName || '').trim();
        const email = (body.email || '').trim().toLowerCase();
        const phone = (body.phone || body.mobile || '').trim();
        const password = body.password || '';

        // Validation
        if (!name || name.length < 3) {
            return sendJson(res, 400, { success: false, message: "Full name must be at least 3 characters long." });
        }

        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!email || !emailRegex.test(email)) {
            return sendJson(res, 400, { success: false, message: "Please provide a valid email address." });
        }

        const phoneDigits = phone.replace(/\D/g, '');
        if (phoneDigits.length < 10) {
            return sendJson(res, 400, { success: false, message: "Please enter a valid 10-digit mobile number." });
        }

        if (!password || password.length < 8) {
            return sendJson(res, 400, { success: false, message: "Password must be at least 8 characters long." });
        }

        // Duplicate email prevention
        if (db && db.isConnected()) {
            const existingCust = await db.getCustomerByEmail(email);
            if (existingCust) {
                return sendJson(res, 400, {
                    success: false,
                    code: "EMAIL_EXISTS",
                    message: "An account with this email address already exists. Please log in."
                }, {}, req);
            }
        } else if (customers.some(c => c.email.toLowerCase() === email)) {
            return sendJson(res, 400, {
                success: false,
                code: "EMAIL_EXISTS",
                message: "An account with this email address already exists. Please log in."
            }, {}, req);
        }

        let newId = customers.length > 0 ? Math.max(...customers.map(c => c.customerId)) + 1 : 1;
        const passHash = hashPassword(password);
        const regDate = new Date().toISOString().substring(0, 10);
        const newCust = {
            customerId: newId,
            customerName: name,
            phone: phoneDigits.slice(-10),
            email: email,
            passwordHash: passHash,
            city: body.city || "India",
            status: "Active",
            registeredAt: regDate
        };
        if (db && db.isConnected()) {
            try {
                newCust.customerId = await db.createCustomer(newCust);
            } catch (err) {
                if (err.code === 'ER_DUP_ENTRY') {
                    return sendJson(res, 400, {
                        success: false,
                        code: "EMAIL_EXISTS",
                        message: "An account with this email address already exists. Please log in."
                    }, {}, req);
                }
                console.error("[DB] Customer registration error:", err.message);
                return sendJson(res, 500, { success: false, message: "Database error during registration." }, {}, req);
            }
        } else {
            customers.push(newCust);
        }

        // Auto-login upon registration
        const sessionToken = "cust_" + crypto.randomBytes(24).toString('hex');
        const sessionProfile = {
            customerId: newCust.customerId,
            customerName: newCust.customerName,
            phone: newCust.phone,
            email: newCust.email,
            city: newCust.city
        };
        if (db && db.isConnected()) {
            await db.saveSession(sessionToken, 'customer', sessionProfile);
        } else {
            customerSessions.set(sessionToken, sessionProfile);
        }

        return sendJson(res, 200, {
            success: true,
            message: "Registration successful! Welcome to SoleStyle.",
            customer: {
                customerId: newCust.customerId,
                customerName: newCust.customerName,
                email: newCust.email,
                phone: newCust.phone
            }
        }, {
            'Set-Cookie': buildCookie('SOLESTYLE_CUSTOMER_SESSION', sessionToken, req, 86400)
        }, req);
    }

    // Customer Login
    if (pathname === '/api/customer/login' && req.method === 'POST') {
        const body = await parseBody(req);
        const email = (body.email || '').trim().toLowerCase();
        const password = body.password || '';

        const cust = (db && db.isConnected())
            ? await db.getCustomerByEmail(email)
            : customers.find(c => c.email.toLowerCase() === email);

        if (!cust || !verifyPassword(password, cust.passwordHash)) {
            return sendJson(res, 401, {
                success: false,
                message: "Invalid email address or password. Please try again."
            }, {}, req);
        }
        if (cust.status === 'Suspended') {
            return sendJson(res, 403, {
                success: false,
                message: "Your account is currently suspended. Please contact support."
            }, {}, req);
        }

        const sessionToken = "cust_" + crypto.randomBytes(24).toString('hex');
        const sessionProfile = {
            customerId: cust.customerId,
            customerName: cust.customerName,
            phone: cust.phone,
            email: cust.email,
            city: cust.city
        };
        if (db && db.isConnected()) {
            await db.saveSession(sessionToken, 'customer', sessionProfile);
        } else {
            customerSessions.set(sessionToken, sessionProfile);
        }

        return sendJson(res, 200, {
            success: true,
            message: "Login successful! Welcome back, " + cust.customerName,
            customer: {
                customerId: cust.customerId,
                customerName: cust.customerName,
                email: cust.email,
                phone: cust.phone
            }
        }, {
            'Set-Cookie': buildCookie('SOLESTYLE_CUSTOMER_SESSION', sessionToken, req, 86400)
        }, req);
    }

    // Customer Session Check
    if (pathname === '/api/customer/check') {
        const customer = await getAuthenticatedCustomer();
        if (customer) {
            return sendJson(res, 200, {
                success: true,
                customer: {
                    customerId: customer.customerId,
                    customerName: customer.customerName,
                    phone: customer.phone,
                    email: customer.email,
                    city: customer.city || 'India'
                }
            }, {}, req);
        }
        return sendJson(res, 401, { success: false, code: "AUTH_REQUIRED", message: "Customer not logged in" }, {}, req);
    }

    // Customer Logout
    if (pathname === '/api/customer/logout' && req.method === 'POST') {
        const token = getCookie('SOLESTYLE_CUSTOMER_SESSION');
        if (token) {
            customerSessions.delete(token);
            if (db && db.isConnected()) await db.deleteSession(token);
        }
        return sendJson(res, 200, { success: true, message: "Logged out successfully" }, {
            'Set-Cookie': buildCookie('SOLESTYLE_CUSTOMER_SESSION', '', req, 0)
        }, req);
    }

    // Customer Order History (Strict Account Isolation)
    if ((pathname === '/api/customer/orders' || pathname === '/api/orders/history') && (req.method === 'GET' || req.method === 'POST')) {
        const customer = await getAuthenticatedCustomer();
        if (!customer) {
            return sendJson(res, 401, { success: false, code: "AUTH_REQUIRED", message: "Please log in to view your orders." }, {}, req);
        }
        const userOrders = (db && db.isConnected())
            ? await db.getOrdersByCustomer(customer.customerId, customer.email)
            : orders.filter(o => o.customerId === customer.customerId || o.email.toLowerCase() === customer.email.toLowerCase());
        return sendJson(res, 200, { success: true, orders: userOrders }, {}, req);
    }

    // Coupon Validation API
    if (pathname === '/api/coupons/validate' && req.method === 'POST') {
        const body = await parseBody(req);
        const code = (body.code || '').trim().toUpperCase();
        const subtotal = Number(body.subtotal) || 0;
        if (code === 'SOLE10') {
            return sendJson(res, 200, {
                success: true,
                code: 'SOLE10',
                discountPercent: 10,
                discount: Math.round(subtotal * 0.10),
                message: '10% SoleStyle discount applied!'
            }, {}, req);
        }
        if (code === 'WELCOME20') {
            return sendJson(res, 200, {
                success: true,
                code: 'WELCOME20',
                discountPercent: 20,
                discount: Math.round(subtotal * 0.20),
                message: '20% Welcome discount applied!'
            }, {}, req);
        }
        return sendJson(res, 400, { success: false, message: 'Invalid coupon code. Try SOLE10 or WELCOME20.' }, {}, req);
    }

    // ========================================================
    // ORDER CREATION & CHECKOUT APIS (PHASE 1, 3, 4)
    // ========================================================

    // Place Customer Order (ENFORCES MANDATORY CUSTOMER AUTHENTICATION)
    if (pathname === '/api/orders' && req.method === 'POST') {
        const customer = await getAuthenticatedCustomer();
        if (!customer) {
            return sendJson(res, 401, {
                success: false,
                code: "AUTH_REQUIRED",
                message: "Authentication required to place an order. Please log in or register before checkout."
            }, {}, req);
        }

        const body = await parseBody(req);

        let rawItems = body.items;
        if (typeof rawItems === 'string') {
            try {
                rawItems = JSON.parse(rawItems);
            } catch (e) {
                rawItems = rawItems.split(',').map(str => {
                    const [pid, qty] = str.split(':');
                    return { productId: parseInt(pid), quantity: parseInt(qty) || 1 };
                }).filter(it => !isNaN(it.productId));
            }
        }

        if (!Array.isArray(rawItems) || rawItems.length === 0) {
            return sendJson(res, 400, { success: false, message: "Your cart is empty or items are invalid." }, {}, req);
        }

        const deliveryAddress = (body.address || '').trim();
        if (!deliveryAddress) {
            return sendJson(res, 400, { success: false, message: "Delivery address is required." }, {}, req);
        }

        if (db && db.isConnected()) {
            try {
                const created = await db.createOrderFromCart(
                    customer,
                    rawItems,
                    deliveryAddress,
                    body.phone,
                    body.promoCode,
                    body.paymentMethod,
                    body.transactionId
                );
                return sendJson(res, 200, {
                    success: true,
                    orderId: created.orderId,
                    totalAmount: created.totalAmount,
                    paymentMethod: created.paymentMethod,
                    paymentStatus: created.paymentStatus,
                    transactionId: created.transactionId,
                    message: created.isCOD ? "Order confirmed! Cash on Delivery will be collected upon arrival." : "Order placed and payment successfully recorded!"
                }, {}, req);
            } catch (err) {
                if (err.status === 400) {
                    return sendJson(res, 400, { success: false, code: err.code, message: err.message }, {}, req);
                }
                console.error("[DB] Create order error:", err.message);
                return sendJson(res, 500, { success: false, message: "Unable to persist order to database." }, {}, req);
            }
        }

        // In-memory local dev fallback
        let subtotal = 0;
        const verifiedOrderItems = [];
        const stockReservations = [];

        for (let i = 0; i < rawItems.length; i++) {
            const item = rawItems[i];
            const p = products.find(prod => prod.productId === parseInt(item.productId));
            if (!p) {
                return sendJson(res, 400, { success: false, message: `Product SKU #${item.productId} was not found in our catalog.` }, {}, req);
            }

            const requestedQty = parseInt(item.quantity) || 1;
            if (requestedQty <= 0) {
                return sendJson(res, 400, { success: false, message: `Invalid quantity for ${p.productName}.` }, {}, req);
            }

            const reservedSoFar = stockReservations
                .filter(r => r.product.productId === p.productId)
                .reduce((s, r) => s + r.qty, 0);

            if (p.stock - reservedSoFar < requestedQty) {
                return sendJson(res, 400, {
                    success: false,
                    code: "OUT_OF_STOCK",
                    message: `Insufficient stock for "${p.productName}". Available in warehouse: ${p.stock} units.`
                }, {}, req);
            }

            stockReservations.push({ product: p, qty: requestedQty });
            const itemPrice = Number(p.price) || 0;
            subtotal += itemPrice * requestedQty;

            verifiedOrderItems.push({
                itemId: i + 1,
                productId: p.productId,
                productName: p.productName,
                brandName: p.brandName || "SoleStyle",
                quantity: requestedQty,
                price: itemPrice,
                size: item.size || (p.sizes && p.sizes[0]) || "Standard",
                color: item.color || (p.colors && p.colors[0]) || "Classic"
            });
        }

        const shippingFee = subtotal >= 999 ? 0 : 99;
        let discountAmount = 0;
        const promoUpper = (body.promoCode || '').trim().toUpperCase();
        if (promoUpper === "SOLE10") discountAmount = Math.round(subtotal * 0.10);
        else if (promoUpper === "WELCOME20") discountAmount = Math.round(subtotal * 0.20);
        const totalAmount = Math.max(0, subtotal + shippingFee - discountAmount);

        const paymentMethod = body.paymentMethod || "Cash on Delivery";
        const isCOD = paymentMethod.toLowerCase().includes("cash") || paymentMethod.toLowerCase().includes("cod");
        const paymentStatus = isCOD ? "Pending on Delivery" : "Paid";
        const orderStatus = "Confirmed";
        const newOrderId = Math.floor(1000 + Math.random() * 9000);
        const transactionId = body.transactionId || (isCOD ? `SS_COD_${Date.now()}_` + Math.floor(1000 + Math.random() * 9000) : `SS_TXN_${Date.now()}_` + Math.floor(1000 + Math.random() * 9000));

        const newOrder = {
            orderId: newOrderId,
            customerId: customer.customerId,
            customerName: customer.customerName,
            phone: body.phone || customer.phone,
            email: customer.email,
            address: deliveryAddress,
            subtotal,
            shippingFee,
            discountAmount,
            totalAmount,
            paymentMethod,
            paymentStatus,
            transactionId,
            orderStatus,
            orderDate: new Date().toISOString().replace('T', ' ').substring(0, 19),
            items: verifiedOrderItems
        };

        stockReservations.forEach(r => { r.product.stock -= r.qty; });
        verifiedOrderItems.forEach(it => { it.orderId = newOrderId; });
        orders.unshift(newOrder);

        return sendJson(res, 200, {
            success: true,
            orderId: newOrderId,
            totalAmount,
            paymentMethod,
            paymentStatus,
            transactionId,
            message: isCOD ? "Order confirmed! Cash on Delivery will be collected upon arrival." : "Order placed and payment successfully recorded!"
        }, {}, req);
    }

    // Payment Order Creation Intent (Razorpay Sandbox Compatible)
    if (pathname === '/api/payment/create-order' && req.method === 'POST') {
        const customer = await getAuthenticatedCustomer();
        if (!customer) {
            return sendJson(res, 401, { success: false, message: "Authentication required." }, {}, req);
        }
        const body = await parseBody(req);
        const amount = parseFloat(body.amount) || 0;
        const paymentOrderId = "order_rzp_" + Date.now() + "_" + Math.floor(1000 + Math.random() * 9000);

        return sendJson(res, 200, {
            success: true,
            paymentOrderId: paymentOrderId,
            keyId: process.env.RAZORPAY_KEY_ID || "rzp_test_solestyle_sandbox",
            amount: Math.round(amount * 100),
            currency: "INR",
            customerName: customer.customerName,
            customerEmail: customer.email,
            customerPhone: customer.phone,
            message: "Payment order session created successfully."
        }, {}, req);
    }

    // Payment Verification API
    if (pathname === '/api/payment/verify' && req.method === 'POST') {
        const customer = await getAuthenticatedCustomer();
        if (!customer) {
            return sendJson(res, 401, { success: false, message: "Authentication required." }, {}, req);
        }
        const body = await parseBody(req);
        const txnId = body.transactionId || ("TXN_VERIFIED_" + Date.now());
        const secret = process.env.RAZORPAY_KEY_SECRET || "solestyle_sandbox_secret";
        const isSandbox = !process.env.RAZORPAY_KEY_SECRET || secret.includes('sandbox');

        let verified = isSandbox;
        if (!isSandbox && body.razorpay_order_id && body.razorpay_payment_id && body.razorpay_signature) {
            const expectedSig = crypto
                .createHmac('sha256', secret)
                .update(`${body.razorpay_order_id}|${body.razorpay_payment_id}`)
                .digest('hex');
            verified = expectedSig === body.razorpay_signature;
        }

        if (!verified) {
            return sendJson(res, 400, { success: false, verified: false, message: "Payment signature verification failed." }, {}, req);
        }

        return sendJson(res, 200, {
            success: true,
            verified: true,
            transactionId: txnId,
            message: "Payment signature and transaction verified successfully."
        }, {}, req);
    }

    // Payment Cancellation API
    if (pathname === '/api/payment/cancel' && req.method === 'POST') {
        return sendJson(res, 200, {
            success: true,
            message: "Payment intent cancelled. No transaction was billed."
        }, {}, req);
    }

    // Track Single Order
    if (pathname === '/api/orders/track' && req.method === 'POST') {
        const body = await parseBody(req);
        const order = (db && db.isConnected())
            ? await db.getOrderForTracking(parseInt(body.orderId, 10), body.phone, body.email)
            : orders.find(o => o.orderId == body.orderId && (o.phone == body.phone || (body.email && o.email.toLowerCase() === String(body.email).toLowerCase())));
        if (order) {
            return sendJson(res, 200, { success: true, order: order }, {}, req);
        }
        return sendJson(res, 404, { success: false, message: "Order not found or phone number does not match." }, {}, req);
    }

    // Cancel Customer Order (verifies phone or authenticated owner)
    if (pathname === '/api/orders/cancel' && req.method === 'POST') {
        const body = await parseBody(req);
        const customer = await getAuthenticatedCustomer();
        if (db && db.isConnected()) {
            const resObj = await db.cancelCustomerOrder(parseInt(body.orderId, 10), body.phone, customer);
            return sendJson(res, resObj.status, { success: resObj.success, message: resObj.message }, {}, req);
        }
        const order = orders.find(o => o.orderId == body.orderId && (
            (body.phone && o.phone == body.phone) ||
            (customer && (o.customerId === customer.customerId || o.email.toLowerCase() === customer.email.toLowerCase()))
        ));
        if (order) {
            if (order.orderStatus === 'Cancelled') {
                return sendJson(res, 400, { success: false, message: "Order is already cancelled." }, {}, req);
            }
            if (order.orderStatus === 'Delivered') {
                return sendJson(res, 400, { success: false, message: "Delivered orders cannot be cancelled." }, {}, req);
            }
            order.orderStatus = "Cancelled";
            if (Array.isArray(order.items)) {
                order.items.forEach(it => {
                    const p = products.find(prod => prod.productId === it.productId);
                    if (p) p.stock += (it.quantity || 1);
                });
            }
            return sendJson(res, 200, { success: true, message: "Order cancelled successfully." }, {}, req);
        }
        return sendJson(res, 404, { success: false, message: "Order not found or verification details do not match." }, {}, req);
    }

    // ========================================================
    // ADMIN DASHBOARD & MANAGEMENT APIS
    // ========================================================

    // Admin Authentication & Rate Limiting
    if (pathname === '/api/admin/login' && req.method === 'POST') {
        const ip = (req.headers['x-forwarded-for'] || '').split(',')[0].trim() || req.socket.remoteAddress || '127.0.0.1';
        const now = Date.now();
        const useDb = Boolean(db && db.isConnected());

        if (useDb) {
            const rl = await db.checkRateLimit(ip, 60000, 5);
            if (rl.limited) {
                return sendJson(res, 429, {
                    success: false,
                    message: `Too many failed attempts. Try again in ${rl.waitSec} seconds.`
                }, {}, req);
            }
        } else {
            const attempts = loginAttempts.get(ip) || { count: 0, lastTime: 0 };
            if (attempts.count >= 5 && now - attempts.lastTime < 60000) {
                const waitSec = Math.ceil((60000 - (now - attempts.lastTime)) / 1000);
                return sendJson(res, 429, {
                    success: false,
                    message: `Too many failed attempts. Try again in ${waitSec} seconds.`
                }, {}, req);
            }
        }

        const body = await parseBody(req);
        const username = (body.username || '').trim();
        const password = body.password || '';

        let authenticated = false;

        if (useDb) {
            const dbAdmin = await db.verifyAdminFromDb(username, password, verifyPassword);
            if (dbAdmin && dbAdmin.username) {
                authenticated = true;
            }
        }

        if (!authenticated && runtimeAdmin.username && runtimeAdmin.passwordHash) {
            if (username === runtimeAdmin.username && verifyPassword(password, runtimeAdmin.passwordHash)) {
                authenticated = true;
            }
        }

        if (IS_PROD && !runtimeAdmin.username && !useDb) {
            return sendJson(res, 503, {
                success: false,
                message: "Administrator credentials are not configured for production."
            }, {}, req);
        }

        if (authenticated) {
            const sessionId = "adm_" + crypto.randomBytes(24).toString('hex');
            if (useDb) {
                await db.clearLoginAttempts(ip);
                await db.saveSession(sessionId, 'admin', { username });
            } else {
                loginAttempts.delete(ip);
                adminSessions.set(sessionId, username);
            }
            return sendJson(res, 200, { success: true, message: "Login successful" }, {
                'Set-Cookie': buildCookie('SOLESTYLE_SESSION', sessionId, req, 86400)
            }, req);
        }

        if (useDb) {
            await db.recordFailedLogin(ip, 60000);
        } else {
            const attempts = loginAttempts.get(ip) || { count: 0, lastTime: 0 };
            attempts.count = (now - attempts.lastTime < 60000) ? attempts.count + 1 : 1;
            attempts.lastTime = now;
            loginAttempts.set(ip, attempts);
        }
        return sendJson(res, 401, { success: false, message: "Invalid administrator username or password" }, {}, req);
    }

    if (pathname === '/api/admin/check') {
        const adminName = await getAuthenticatedAdmin();
        if (adminName) {
            return sendJson(res, 200, { success: true, admin: adminName }, {}, req);
        }
        return sendJson(res, 401, { success: false, message: "Not authenticated" }, {}, req);
    }

    if (pathname === '/api/admin/logout' && req.method === 'POST') {
        const sessionId = getCookie('SOLESTYLE_SESSION');
        if (sessionId) {
            adminSessions.delete(sessionId);
            if (db && db.isConnected()) await db.deleteSession(sessionId);
        }
        return sendJson(res, 200, { success: true, message: "Admin logged out" }, {
            'Set-Cookie': buildCookie('SOLESTYLE_SESSION', '', req, 0)
        }, req);
    }

    // Enforce admin session on all remaining /api/admin/* endpoints
    if (pathname.startsWith('/api/admin/')) {
        const adminName = await getAuthenticatedAdmin();
        if (!adminName) {
            return sendJson(res, 401, { success: false, message: "Please login first" }, {}, req);
        }
        const useDb = Boolean(db && db.isConnected());

        // Admin Dashboard Metrics
        if (pathname === '/api/admin/dashboard' && req.method === 'GET') {
            if (useDb) {
                const metrics = await db.getAdminDashboard();
                return sendJson(res, 200, metrics, {}, req);
            }
            const activeOrders = orders.filter(o => o.orderStatus !== 'Cancelled').length;
            const totalRevenue = orders.filter(o => o.orderStatus !== 'Cancelled')
                .reduce((sum, o) => sum + (Number(o.totalAmount) || 0), 0);

            return sendJson(res, 200, {
                success: true,
                products: products.length,
                brands: brands.length,
                categories: categories.length,
                orders: activeOrders,
                totalProducts: products.length,
                totalBrands: brands.length,
                totalCategories: categories.length,
                totalOrders: activeOrders,
                customers: customers.length,
                totalCustomers: customers.length,
                revenue: totalRevenue,
                totalRevenue: totalRevenue,
                recentOrders: orders.slice(0, 5),
                topProducts: products.slice(0, 6)
            }, {}, req);
        }

        // Admin Customers List
        if (pathname === '/api/admin/customers' && req.method === 'GET') {
            if (useDb) {
                const customerList = await db.getAdminCustomers();
                return sendJson(res, 200, { success: true, customers: customerList }, {}, req);
            }
            const customerList = customers.map(c => {
                const customerOrders = orders.filter(o => o.customerId === c.customerId || o.email === c.email || o.phone === c.phone);
                const totalSpent = customerOrders.reduce((sum, o) => sum + (Number(o.totalAmount) || 0), 0);
                return {
                    customerId: c.customerId,
                    customerName: c.customerName,
                    email: c.email,
                    phone: c.phone,
                    city: c.city || 'India',
                    registeredAt: c.registeredAt || '2026-11-01',
                    orderCount: customerOrders.length,
                    totalSpent: totalSpent,
                    status: c.status || 'Active'
                };
            });
            return sendJson(res, 200, { success: true, customers: customerList }, {}, req);
        }

        // Admin Customer Status Toggle
        if (pathname === '/api/admin/customers/toggle-status' && req.method === 'POST') {
            const body = await parseBody(req);
            const customerId = parseInt(body.customerId, 10);
            if (useDb) {
                const nextStatus = await db.toggleCustomerStatus(customerId);
                if (!nextStatus) return sendJson(res, 404, { success: false, message: "Customer not found" }, {}, req);
                return sendJson(res, 200, { success: true, message: `Customer status updated to ${nextStatus}`, status: nextStatus }, {}, req);
            }
            const c = customers.find(cust => cust.customerId === customerId);
            if (c) {
                c.status = (c.status === 'Suspended') ? 'Active' : 'Suspended';
                return sendJson(res, 200, { success: true, message: `Customer status updated to ${c.status}`, status: c.status }, {}, req);
            }
            return sendJson(res, 404, { success: false, message: "Customer not found" }, {}, req);
        }

        // Admin Inventory Overview
        if (pathname === '/api/admin/inventory' && req.method === 'GET') {
            if (useDb) {
                const inventoryList = await db.getAdminInventory();
                return sendJson(res, 200, { success: true, inventory: inventoryList }, {}, req);
            }
            const inventoryList = products.map(p => {
                const stock = Number(p.stock) || 0;
                let stockStatus = 'In Stock';
                if (stock <= 0) stockStatus = 'Out of Stock';
                else if (stock <= 5) stockStatus = 'Low Stock';
                const sku = p.sku || p.productSku || `SS-${(p.brandName || 'SOL').substring(0,3).toUpperCase()}-${String(p.productId).padStart(3, '0')}`;
                return {
                    productId: p.productId,
                    productName: p.productName,
                    brandName: p.brandName,
                    categoryName: p.categoryName,
                    subCategory: p.subCategory || 'Footwear',
                    sku: sku,
                    price: p.price,
                    originalPrice: p.originalPrice || p.price,
                    stock: stock,
                    stockStatus: stockStatus,
                    image: p.image,
                    description: p.description || '',
                    sizes: p.sizes || [],
                    colors: p.colors || []
                };
            });
            return sendJson(res, 200, { success: true, inventory: inventoryList }, {}, req);
        }

        // Admin Inventory Stock Update
        if (pathname === '/api/admin/inventory/update-stock' && req.method === 'POST') {
            const body = await parseBody(req);
            const productId = parseInt(body.productId, 10);
            const newStock = parseInt(body.stock, 10);
            if (isNaN(productId) || isNaN(newStock) || newStock < 0) {
                return sendJson(res, 400, { success: false, message: "Invalid product or stock count" }, {}, req);
            }
            if (useDb) {
                const ok = await db.updateProductStock(productId, newStock);
                if (!ok) return sendJson(res, 404, { success: false, message: "Product not found" }, {}, req);
                return sendJson(res, 200, { success: true, message: `Stock updated to ${newStock}` }, {}, req);
            }
            const p = products.find(prod => prod.productId === productId);
            if (p) {
                p.stock = newStock;
                return sendJson(res, 200, { success: true, message: `Stock updated to ${newStock}` }, {}, req);
            }
            return sendJson(res, 400, { success: false, message: "Invalid product or stock count" }, {}, req);
        }

        // Admin Brands
        if (pathname === '/api/admin/brands/add' && req.method === 'POST') {
            const body = await parseBody(req);
            const name = (body.brandName || '').trim();
            const description = (body.description || '').trim();
            if (!name) {
                return sendJson(res, 400, { success: false, message: "Brand name is required" }, {}, req);
            }
            if (useDb) {
                try {
                    const newBrand = await db.addBrand(name, description);
                    return sendJson(res, 200, { success: true, message: `Brand "${name}" successfully registered!`, brand: newBrand }, {}, req);
                } catch (err) {
                    if (err.code === 'ER_DUP_ENTRY') {
                        return sendJson(res, 400, { success: false, message: `Brand "${name}" already exists in the catalog` }, {}, req);
                    }
                    throw err;
                }
            }
            if (brands.some(b => b.brandName.toLowerCase() === name.toLowerCase())) {
                return sendJson(res, 400, { success: false, message: `Brand "${name}" already exists in the catalog` }, {}, req);
            }
            const nextId = brands.length > 0 ? Math.max(...brands.map(b => b.brandId || 0)) + 1 : 1;
            const newBrand = { brandId: nextId, brandName: name, description: description, status: 'active', createdAt: new Date().toISOString() };
            brands.push(newBrand);
            return sendJson(res, 200, { success: true, message: `Brand "${name}" successfully registered!`, brand: newBrand }, {}, req);
        }

        if (pathname === '/api/admin/brands/delete' && req.method === 'POST') {
            const body = await parseBody(req);
            const id = parseInt(body.brandId, 10);
            if (useDb) {
                const resObj = await db.deleteBrandSafe(id);
                return sendJson(res, resObj.status, { success: resObj.success, message: resObj.message }, {}, req);
            }
            const brandToDelete = brands.find(b => b.brandId === id);
            if (!brandToDelete) return sendJson(res, 404, { success: false, message: "Brand not found" }, {}, req);
            const linkedProducts = products.filter(p => p.brandId === id || (p.brandName && p.brandName.toLowerCase() === brandToDelete.brandName.toLowerCase()));
            if (linkedProducts.length > 0) {
                return sendJson(res, 400, {
                    success: false,
                    message: `Cannot delete brand "${brandToDelete.brandName}": It is associated with ${linkedProducts.length} product(s) in your catalog. Please reassign or remove those products first.`
                }, {}, req);
            }
            brands = brands.filter(b => b.brandId !== id);
            return sendJson(res, 200, { success: true, message: `Brand "${brandToDelete.brandName}" deleted successfully` }, {}, req);
        }

        // Admin Categories
        if (pathname === '/api/admin/categories/add' && req.method === 'POST') {
            const body = await parseBody(req);
            const name = (body.categoryName || '').trim();
            const description = (body.description || '').trim();
            if (!name) {
                return sendJson(res, 400, { success: false, message: "Category name is required" }, {}, req);
            }
            if (useDb) {
                try {
                    const newCat = await db.addCategory(name, description);
                    return sendJson(res, 200, { success: true, message: `Category "${name}" added successfully!`, category: newCat }, {}, req);
                } catch (err) {
                    if (err.code === 'ER_DUP_ENTRY') {
                        return sendJson(res, 400, { success: false, message: `Category "${name}" already exists in the catalog` }, {}, req);
                    }
                    throw err;
                }
            }
            if (categories.some(c => c.categoryName.toLowerCase() === name.toLowerCase())) {
                return sendJson(res, 400, { success: false, message: `Category "${name}" already exists in the catalog` }, {}, req);
            }
            const nextId = categories.length > 0 ? Math.max(...categories.map(c => c.categoryId || 0)) + 1 : 1;
            const newCat = { categoryId: nextId, categoryName: name, description: description, status: 'active' };
            categories.push(newCat);
            return sendJson(res, 200, { success: true, message: `Category "${name}" added successfully!`, category: newCat }, {}, req);
        }

        if (pathname === '/api/admin/categories/edit' && req.method === 'POST') {
            const body = await parseBody(req);
            const id = parseInt(body.categoryId, 10);
            const name = (body.categoryName || '').trim();
            const description = (body.description || '').trim();
            if (!name) {
                return sendJson(res, 400, { success: false, message: "Category name is required" }, {}, req);
            }
            if (useDb) {
                const resObj = await db.updateCategory(id, name, description);
                return sendJson(res, resObj.status, { success: resObj.success, message: resObj.message }, {}, req);
            }
            const cat = categories.find(c => c.categoryId === id);
            if (!cat) return sendJson(res, 404, { success: false, message: "Category not found" }, {}, req);
            if (categories.some(c => c.categoryId !== id && c.categoryName.toLowerCase() === name.toLowerCase())) {
                return sendJson(res, 400, { success: false, message: `Category "${name}" already exists` }, {}, req);
            }
            const oldName = cat.categoryName;
            cat.categoryName = name;
            if (description !== undefined) cat.description = description;
            products.forEach(p => {
                if (p.categoryId === id || (p.categoryName && p.categoryName.toLowerCase() === oldName.toLowerCase())) {
                    p.categoryName = name;
                }
            });
            return sendJson(res, 200, { success: true, message: `Category updated to "${name}" successfully` }, {}, req);
        }

        if (pathname === '/api/admin/categories/delete' && req.method === 'POST') {
            const body = await parseBody(req);
            const id = parseInt(body.categoryId, 10);
            if (useDb) {
                const resObj = await db.deleteCategorySafe(id);
                return sendJson(res, resObj.status, { success: resObj.success, message: resObj.message }, {}, req);
            }
            const catToDelete = categories.find(c => c.categoryId === id);
            if (!catToDelete) return sendJson(res, 404, { success: false, message: "Category not found" }, {}, req);
            const linkedProducts = products.filter(p => p.categoryId === id || (p.categoryName && p.categoryName.toLowerCase() === catToDelete.categoryName.toLowerCase()));
            if (linkedProducts.length > 0) {
                return sendJson(res, 400, {
                    success: false,
                    message: `Cannot delete category "${catToDelete.categoryName}": It is associated with ${linkedProducts.length} product(s) in your store catalog. Please reassign or remove those products first.`
                }, {}, req);
            }
            categories = categories.filter(c => c.categoryId !== id);
            return sendJson(res, 200, { success: true, message: `Category "${catToDelete.categoryName}" deleted successfully` }, {}, req);
        }

        // Admin Product CRUD
        if (pathname === '/api/admin/products/add' && req.method === 'POST') {
            const body = await parseBody(req);
            const brandId = parseInt(body.brandId, 10);
            const categoryId = parseInt(body.categoryId, 10);
            const newProduct = {
                productId: products.length > 0 ? Math.max(...products.map(p => p.productId || 0)) + 1 : 1,
                productName: body.productName,
                brandName: (brands.find(b => b.brandId == brandId) || {}).brandName || 'SoleStyle',
                brandId: brandId,
                categoryName: (categories.find(c => c.categoryId == categoryId) || {}).categoryName || 'Footwear',
                categoryId: categoryId,
                subCategory: body.subCategory || 'Footwear',
                description: body.description,
                price: parseFloat(body.price),
                originalPrice: parseFloat(body.originalPrice || (body.price * 1.25)),
                discountPercent: parseInt(body.discountPercent || 20, 10),
                sizes: body.sizes ? (Array.isArray(body.sizes) ? body.sizes : body.sizes.split(',').map(s => s.trim())) : ["UK 7", "UK 8", "UK 9", "UK 10"],
                colors: body.colors ? (Array.isArray(body.colors) ? body.colors : body.colors.split(',').map(c => c.trim())) : ["Black", "Brown"],
                image: body.image || 'running.jpg',
                stock: parseInt(body.stock, 10) || 0,
                rating: 4.8,
                reviewCount: 1,
                status: 'active'
            };
            if (useDb) {
                newProduct.productId = await db.addProduct(newProduct);
            } else {
                products.push(newProduct);
            }
            return sendJson(res, 200, { success: true, message: "Product added successfully", productId: newProduct.productId }, {}, req);
        }

        if (pathname === '/api/admin/products/update' && req.method === 'POST') {
            const body = await parseBody(req);
            const id = parseInt(body.productId, 10);
            if (useDb) {
                const updated = await db.updateProduct({
                    productId: id,
                    productName: body.productName,
                    brandId: parseInt(body.brandId, 10) || undefined,
                    categoryId: parseInt(body.categoryId, 10) || undefined,
                    description: body.description,
                    price: parseFloat(body.price) || undefined,
                    image: body.image,
                    stock: (body.stock !== undefined && body.stock !== '') ? parseInt(body.stock, 10) : undefined,
                    sizes: body.sizes ? (Array.isArray(body.sizes) ? body.sizes : body.sizes.split(',').map(s => s.trim())) : undefined,
                    colors: body.colors ? (Array.isArray(body.colors) ? body.colors : body.colors.split(',').map(c => c.trim())) : undefined
                });
                if (!updated) return sendJson(res, 404, { success: false, message: "Product not found" }, {}, req);
                return sendJson(res, 200, { success: true, message: "Product updated successfully" }, {}, req);
            }
            const idx = products.findIndex(p => p.productId === id);
            if (idx !== -1) {
                products[idx].productName = body.productName || products[idx].productName;
                products[idx].brandId = parseInt(body.brandId, 10) || products[idx].brandId;
                products[idx].brandName = (brands.find(b => b.brandId == products[idx].brandId) || {}).brandName || products[idx].brandName;
                products[idx].categoryId = parseInt(body.categoryId, 10) || products[idx].categoryId;
                products[idx].categoryName = (categories.find(c => c.categoryId == products[idx].categoryId) || {}).categoryName || products[idx].categoryName;
                products[idx].description = body.description || products[idx].description;
                products[idx].price = parseFloat(body.price) || products[idx].price;
                products[idx].image = body.image || products[idx].image;
                if (body.stock !== undefined && body.stock !== '') products[idx].stock = parseInt(body.stock, 10);
                if (body.sizes) products[idx].sizes = Array.isArray(body.sizes) ? body.sizes : body.sizes.split(',').map(s => s.trim());
                if (body.colors) products[idx].colors = Array.isArray(body.colors) ? body.colors : body.colors.split(',').map(c => c.trim());
                return sendJson(res, 200, { success: true, message: "Product updated successfully" }, {}, req);
            }
            return sendJson(res, 404, { success: false, message: "Product not found" }, {}, req);
        }

        if (pathname === '/api/admin/products/delete' && req.method === 'POST') {
            const body = await parseBody(req);
            const id = parseInt(body.productId, 10);
            if (useDb) await db.deleteProduct(id);
            else products = products.filter(p => p.productId !== id);
            return sendJson(res, 200, { success: true, message: "Product deleted successfully" }, {}, req);
        }

        // Admin Image Upload (Persistent Cloud Storage: Vercel Blob / Cloudinary / MySQL)
        if (pathname === '/api/admin/products/upload-image' && req.method === 'POST') {
            try {
                const { ext, fileBuffer } = await parseMultipartImage(req);
                const uploaded = await uploadImageToPersistentStorage(ext, fileBuffer);
                return sendJson(res, 200, {
                    success: true,
                    image: uploaded.url,
                    storage: uploaded.storage,
                    message: "Product photography uploaded successfully"
                }, {}, req);
            } catch (uploadErr) {
                return sendJson(res, 400, {
                    success: false,
                    message: uploadErr.message || "Unable to upload image"
                }, {}, req);
            }
        }

        // Admin Orders
        if (pathname === '/api/admin/orders' && req.method === 'GET') {
            const allOrders = useDb ? await db.getAllOrders() : orders;
            return sendJson(res, 200, { success: true, orders: allOrders }, {}, req);
        }

        if (pathname === '/api/admin/orders/update-status' && req.method === 'POST') {
            const body = await parseBody(req);
            const newStatus = body.status || body.orderStatus;
            if (useDb) {
                const updated = await db.updateOrderStatus(parseInt(body.orderId, 10), newStatus);
                if (!updated) return sendJson(res, 404, { success: false, message: "Order not found" }, {}, req);
                return sendJson(res, 200, { success: true, message: `Order #${updated.orderId} status updated to ${newStatus}` }, {}, req);
            }
            const order = orders.find(o => o.orderId == body.orderId);
            if (order) {
                const prevStatus = order.orderStatus;
                order.orderStatus = newStatus;
                if (newStatus === 'Delivered' && order.paymentMethod === 'Cash on Delivery') {
                    order.paymentStatus = 'Paid (Collected)';
                }
                if (newStatus === 'Cancelled' && prevStatus !== 'Cancelled' && Array.isArray(order.items)) {
                    order.items.forEach(it => {
                        const p = products.find(prod => prod.productId === it.productId);
                        if (p) p.stock += (it.quantity || 1);
                    });
                }
                return sendJson(res, 200, { success: true, message: `Order #${order.orderId} status updated to ${newStatus}` }, {}, req);
            }
            return sendJson(res, 404, { success: false, message: "Order not found" }, {}, req);
        }

        if (pathname === '/api/admin/orders/delete' && req.method === 'POST') {
            const body = await parseBody(req);
            const id = parseInt(body.orderId, 10);
            if (useDb) await db.deleteOrder(id);
            else orders = orders.filter(o => o.orderId !== id);
            return sendJson(res, 200, { success: true, message: "Order deleted successfully" }, {}, req);
        }

        if (pathname === '/api/admin/change-username' && req.method === 'POST') {
            const sessionId = getCookie('SOLESTYLE_SESSION');
            const body = await parseBody(req);
            const newUsername = (body.newUsername || '').trim();
            if (newUsername.length >= 3) {
                if (useDb) await db.updateAdminUsername(adminName, newUsername);
                runtimeAdmin.username = newUsername;
                if (sessionId) {
                    if (useDb) await db.saveSession(sessionId, 'admin', { username: newUsername });
                    else adminSessions.set(sessionId, newUsername);
                }
                return sendJson(res, 200, { success: true, message: "Username updated successfully!" }, {}, req);
            }
            return sendJson(res, 400, { success: false, message: "Username must be at least 3 characters." }, {}, req);
        }

        if (pathname === '/api/admin/change-password' && req.method === 'POST') {
            const body = await parseBody(req);
            const newPassword = (body.newPassword || '').trim();
            if (newPassword.length >= 8) {
                const newHash = hashPassword(newPassword);
                if (useDb) await db.updateAdminPassword(adminName, newHash);
                runtimeAdmin.passwordHash = newHash;
                return sendJson(res, 200, { success: true, message: "Password updated successfully!" }, {}, req);
            }
            return sendJson(res, 400, { success: false, message: "Password must be at least 8 characters." }, {}, req);
        }

        return sendJson(res, 404, { success: false, message: "Admin API endpoint not found" }, {}, req);
    }

    // Static Files Handler (Used when running Node server locally; Vercel CDN serves SoleStyle/public in prod)
    let filePath = pathname === '/' ? '/index.html' : pathname;
    const fullPath = path.normalize(path.join(PUBLIC_DIR, filePath));

    if (!fullPath.startsWith(PUBLIC_DIR)) {
        res.writeHead(403, getSecurityHeaders(req));
        return res.end('Access denied');
    }

    fs.stat(fullPath, (err, stats) => {
        if (err || !stats.isFile()) {
            res.writeHead(404, { 'Content-Type': 'text/plain; charset=UTF-8', ...getSecurityHeaders(req) });
            return res.end('404 - Page Not Found');
        }

        const ext = path.extname(fullPath).toLowerCase();
        const contentType = MIME_TYPES[ext] || 'application/octet-stream';
        res.writeHead(200, { 'Content-Type': contentType, ...getSecurityHeaders(req) });
        fs.createReadStream(fullPath).pipe(res);
    });
}

async function startServer() {
    await ensureInitialized();
    const status = db ? db.getStatus() : { connected: false, configured: false };
    if (status.connected) {
        console.log('[DB] Connected to MySQL (database-backed reads/writes active)');
    } else if (status.configured) {
        console.warn('[DB] MySQL configured but connection failed; running with in-memory fallback.');
    } else {
        console.log('[DB] No MySQL env vars detected; running in local in-memory mode.');
    }

    const server = http.createServer((req, res) => {
        handleRequest(req, res).catch(err => {
            console.error('[Server] Unhandled error:', err);
            if (!res.headersSent) {
                sendJson(res, 500, { success: false, message: 'Internal Server Error' }, {}, req);
            }
        });
    });

    server.listen(PORT, '0.0.0.0', () => {
        console.log(`SoleStyle Web Server is running on port ${PORT} (${IS_PROD ? 'production' : 'development'})`);
    });
    return server;
}

if (require.main === module) {
    startServer();
}

module.exports = async (req, res) => {
    try {
        await handleRequest(req, res);
    } catch (err) {
        console.error('[Serverless] Unhandled error:', err);
        if (!res.headersSent) {
            sendJson(res, 500, { success: false, message: 'Internal Server Error' }, {}, req);
        }
    }
};
module.exports.handleRequest = handleRequest;
module.exports.startServer = startServer;
module.exports.uploadImageToPersistentStorage = uploadImageToPersistentStorage;
