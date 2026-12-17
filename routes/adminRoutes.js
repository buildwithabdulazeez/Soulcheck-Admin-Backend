const express = require('express');
const {
  getDashboardStats,
  approveApplication,
  declineApplication,
  getAdminTherapists,
  createTherapist,
  updateTherapist,
  deactivateTherapist,
  deleteTherapist,
  getAdminBlogs,
  createBlog,
  updateBlog,
  deleteBlog,
  getAdminMessages,
  replyToMessage,
  resolveMessage,
  getSubscribers,
} = require('../controllers/adminController');
const { protectAdmin } = require('../middleware/authMiddleware');

const router = express.Router();

// Protect all routes in this file with Admin JWT Middleware
router.use(protectAdmin);

// Dashboard & Applications
router.get('/dashboard', getDashboardStats);
router.patch('/applications/:id/approve', approveApplication);
router.patch('/applications/:id/decline', declineApplication);

// Therapists
router.get('/therapists', getAdminTherapists);
router.post('/therapists', createTherapist);
router.put('/therapists/:id', updateTherapist);
router.patch('/therapists/:id/deactivate', deactivateTherapist);
router.delete('/therapists/:id', deleteTherapist);

// Blogs
router.get('/blogs', getAdminBlogs);
router.post('/blogs', createBlog);
router.put('/blogs/:id', updateBlog);
router.delete('/blogs/:id', deleteBlog);

// Messages
router.get('/messages', getAdminMessages);
router.post('/messages/:id/reply', replyToMessage);
router.patch('/messages/:id/resolve', resolveMessage);

// Subscribers
router.get('/subscribers', getSubscribers);

module.exports = router;