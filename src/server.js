require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const bcrypt = require('bcryptjs');

const Admin = require('../models/Admin');
const adminAuthRoutes = require('../routes/adminAuthRoutes');
const adminRoutes = require('../routes/adminRoutes');

const app = express();

app.set('trust proxy', 1);

// 1. Security HTTP Headers
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('X-XSS-Protection', '1; mode=block');
  res.removeHeader('X-Powered-By');
  next();
});

// 2. CORS Configuration
const allowedOrigins = [
  process.env.FRONTEND_URL ? process.env.FRONTEND_URL.replace(/\/$/, '') : 'http://localhost:5173',
  'https://soulcheck-admin.vercel.app',
  'https://soulcheck.ng',
  'https://www.soulcheck.ng',
];

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      return callback(new Error('Not allowed by CORS'));
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  })
);

// 3. Body Parsers
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));

// 4. NoSQL Injection Sanitizer
const sanitizeObject = (obj) => {
  if (!obj || typeof obj !== 'object') return;
  for (const key of Object.keys(obj)) {
    if (key.startsWith('$') || key.includes('.')) {
      delete obj[key];
    } else if (typeof obj[key] === 'object') {
      sanitizeObject(obj[key]);
    }
  }
};

app.use((req, res, next) => {
  sanitizeObject(req.body);
  sanitizeObject(req.query);
  sanitizeObject(req.params);
  next();
});

// 5. CMD Response Logger (Prints every Insomnia/API response directly in your CMD terminal)
app.use((req, res, next) => {
  const originalJson = res.json.bind(res);
  res.json = (body) => {
    console.log('\n==================================================');
    console.log(`[${new Date().toLocaleTimeString()}] ${req.method} ${req.originalUrl} -> Status: ${res.statusCode}`);
    console.log('Response Body:', JSON.stringify(body, null, 2));
    console.log('==================================================\n');
    return originalJson(body);
  };
  next();
});

// 6. Health & Admin Routes
app.get('/api/admin/health', (req, res) => {
  res.status(200).json({ status: 'ok', service: 'SoulCheck.ng Admin API' });
});

app.use('/api/admin/auth', adminAuthRoutes);
app.use('/api/admin', adminRoutes);

// 7. 404 & Global Error Handlers
app.use((req, res) => {
  res.status(404).json({ message: 'Admin route not found.' });
});

app.use((err, req, res, next) => {
  console.error('Unhandled admin server error:', err.message);
  res.status(err.status || 500).json({
    message: err.message || 'An unexpected server error occurred.',
  });
});

// 8. Seed Initial Admin Account & Start Server on Port 6000
const seedInitialAdmin = async () => {
  const adminEmail = (process.env.ADMIN_EMAIL || 'info@soulcheck.ng').trim().toLowerCase();
  const adminPassword = process.env.ADMIN_PASSWORD || 'soulcheckadmin1234';

  const existingAdmin = await Admin.findOne({ email: adminEmail });
  if (!existingAdmin) {
    const passwordHash = await bcrypt.hash(adminPassword, 10);
    await Admin.create({
      name: 'SoulCheck Admin',
      email: adminEmail,
      passwordHash,
    });
    console.log(`Initial Admin account seeded: ${adminEmail}`);
  }
};

const PORT = process.env.PORT || 6000;
const MONGO_URI = process.env.MONGODB_URI || process.env.MONGO_URI;

if (!MONGO_URI) {
  console.error('MongoDB connection failed: Missing MONGODB_URI in your .env file.');
  process.exit(1);
}

mongoose
  .connect(MONGO_URI)
  .then(async () => {
    console.log('Admin API Connected to MongoDB');
    await seedInitialAdmin();
    app.listen(PORT, () => {
      console.log(`SoulCheck Admin API running on http://localhost:${PORT}`);
    });
  })
  .catch((err) => {
    console.error('MongoDB connection failed:', err.message);
    process.exit(1);
  });