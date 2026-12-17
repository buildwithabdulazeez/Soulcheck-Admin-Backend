const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const nodemailer = require('nodemailer');
const Admin = require('../models/Admin');
const TherapistApplication = require('../models/TherapistApplication');
const Message = require('../models/Message');

const getTransporter = () => {
  const port = Number(process.env.SMTP_PORT) || 465;
  return nodemailer.createTransport({
    host: process.env.SMTP_HOST || 'smtp.ionos.com',
    port,
    secure: port === 465,
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    },
  });
};

const signToken = (adminId) =>
  jwt.sign({ id: adminId }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
  });

// POST /api/admin/auth/login
exports.loginAdmin = async (req, res) => {
  try {
    const { email, password } = req.body || {};

    if (!email || !password) {
      return res.status(400).json({ message: 'Email and password are required.' });
    }

    const admin = await Admin.findOne({ email: String(email).trim().toLowerCase() });
    if (!admin) {
      return res.status(401).json({ message: 'Invalid admin email or password.' });
    }

    const isMatch = await bcrypt.compare(String(password), admin.passwordHash);
    if (!isMatch) {
      return res.status(401).json({ message: 'Invalid admin email or password.' });
    }

    const token = signToken(admin._id);

    return res.status(200).json({
      message: 'Login successful.',
      token,
      admin: {
        id: admin._id,
        name: admin.name,
        email: admin.email,
      },
    });
  } catch (error) {
    console.error('Admin login error:', error.message);
    return res.status(500).json({ message: 'Unable to log in right now.' });
  }
};

// GET /api/admin/auth/me (Protected)
exports.getAdminProfile = async (req, res) => {
  try {
    const [pendingApplications, unreadMessages] = await Promise.all([
      TherapistApplication.countDocuments({ status: 'PENDING' }),
      Message.countDocuments({ status: 'UNREAD' }),
    ]);

    return res.status(200).json({
      admin: req.admin,
      badges: {
        pendingApplications,
        unreadMessages,
      },
    });
  } catch (error) {
    console.error('Error fetching admin profile:', error.message);
    return res.status(500).json({ message: 'Unable to load admin session.' });
  }
};

// POST /api/admin/auth/forgot-password
exports.forgotPassword = async (req, res) => {
  try {
    const { email } = req.body || {};
    if (!email) {
      return res.status(400).json({ message: 'Admin email address is required.' });
    }

    const admin = await Admin.findOne({ email: String(email).trim().toLowerCase() });
    if (!admin) {
      return res.status(404).json({ message: 'No admin account found with that email.' });
    }

    const otp = String(crypto.randomInt(100000, 999999));
    admin.resetOtp = otp;
    admin.resetOtpExpires = new Date(Date.now() + 15 * 60 * 1000); // 15 minutes
    await admin.save();

    console.log(`\n[PASSWORD RESET OTP for ${admin.email}]: ${otp} (Expires in 15 mins)\n`);

    if (
      process.env.SMTP_USER &&
      process.env.SMTP_PASS &&
      process.env.SMTP_PASS !== 'your_ionos_mailbox_password'
    ) {
      try {
        await getTransporter().sendMail({
          from: `"SoulCheck.ng Security" <${process.env.SMTP_USER}>`,
          to: admin.email,
          subject: 'SoulCheck Admin Password Reset Code',
          html: `
            <div style="font-family: Arial, sans-serif; max-width: 500px; color: #06312d;">
              <h2>Admin Password Reset</h2>
              <p>Use the 6-digit verification code below to reset your SoulCheck Admin password. This code expires in <strong>15 minutes</strong>.</p>
              <div style="font-size: 28px; font-weight: bold; letter-spacing: 6px; background: #F5EBDD; padding: 16px; text-align: center; border-radius: 12px; color: #07765A;">
                ${otp}
              </div>
            </div>
          `,
        });
      } catch (mailError) {
        console.error('Reset OTP email failed:', mailError.message);
      }
    }

    return res.status(200).json({
      message: 'Password reset code sent to admin email (also printed in server CMD for testing).',
      ...(process.env.NODE_ENV === 'development' ? { otp } : {}),
    });
  } catch (error) {
    console.error('Forgot password error:', error.message);
    return res.status(500).json({ message: 'Unable to process forgot password request.' });
  }
};

// POST /api/admin/auth/reset-password
exports.resetPassword = async (req, res) => {
  try {
    const { email, otp, newPassword, confirmPassword } = req.body || {};

    if (!email || !otp || !newPassword || !confirmPassword) {
      return res.status(400).json({
        message: 'Email, OTP code, newPassword, and confirmPassword are required.',
      });
    }

    if (String(newPassword).length < 8) {
      return res.status(400).json({
        message: 'New password must be at least 8 characters long.',
      });
    }

    if (newPassword !== confirmPassword) {
      return res.status(400).json({
        message: 'New password and confirm password do not match.',
      });
    }

    const admin = await Admin.findOne({ email: String(email).trim().toLowerCase() });
    if (!admin || !admin.resetOtp || admin.resetOtp !== String(otp).trim()) {
      return res.status(400).json({ message: 'Invalid reset code.' });
    }

    if (!admin.resetOtpExpires || admin.resetOtpExpires < new Date()) {
      return res.status(400).json({ message: 'Reset code has expired. Please request a new one.' });
    }

    admin.passwordHash = await bcrypt.hash(String(newPassword), 10);
    admin.resetOtp = null;
    admin.resetOtpExpires = null;
    await admin.save();

    return res.status(200).json({
      message: 'Password has been reset successfully. You can now log in with your new password.',
    });
  } catch (error) {
    console.error('Reset password error:', error.message);
    return res.status(500).json({ message: 'Unable to reset password.' });
  }
};

// PUT /api/admin/auth/change-password (Protected - Create new password while logged in)
exports.changePassword = async (req, res) => {
  try {
    const { currentPassword, newPassword, confirmPassword } = req.body || {};

    if (!currentPassword || !newPassword || !confirmPassword) {
      return res.status(400).json({
        message: 'currentPassword, newPassword, and confirmPassword are required.',
      });
    }

    if (String(newPassword).length < 8) {
      return res.status(400).json({
        message: 'New password must be at least 8 characters long.',
      });
    }

    if (newPassword !== confirmPassword) {
      return res.status(400).json({
        message: 'New password and confirm password do not match.',
      });
    }

    const admin = await Admin.findById(req.admin._id);
    const isMatch = await bcrypt.compare(String(currentPassword), admin.passwordHash);

    if (!isMatch) {
      return res.status(401).json({ message: 'Current password is incorrect.' });
    }

    admin.passwordHash = await bcrypt.hash(String(newPassword), 10);
    await admin.save();

    return res.status(200).json({
      message: 'Password updated successfully.',
    });
  } catch (error) {
    console.error('Change password error:', error.message);
    return res.status(500).json({ message: 'Unable to update password.' });
  }
};