// ========================================================
// SOLESTYLE - VERCEL SERVERLESS ENTRY POINT (/api/index.js)
// Wraps root server.js request handler for Vercel Runtime.
// ========================================================
const handleRequest = require('../server');

module.exports = async (req, res) => {
    return handleRequest(req, res);
};
