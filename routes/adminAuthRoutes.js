const express = require('express');
const {
  loginAdmin,
  getAdminProfile,
  forgotPassword,
  resetPassword,
  changePassword,
} = require('../controllers/adminAuthController');
const { protectAdmin } = require('../middleware/authMiddleware');

const router = express.Router();

router.post('/login', loginAdmin);
router.post('/forgot-password', forgotPassword);
router.post('/reset-password', resetPassword);

// Protected routes
router.get('/me', protectAdmin, getAdminProfile);
router.put('/change-password', protectAdmin, changePassword);

module.exports = router;