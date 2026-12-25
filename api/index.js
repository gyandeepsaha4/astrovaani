// Vercel serverless entry point.
//
// Vercel imports this file and invokes the exported Express app as a request
// handler. The Express app itself lives in ../server.js so that the exact same
// code powers local development (npm run dev / npm start) and production.
module.exports = require('../server');
