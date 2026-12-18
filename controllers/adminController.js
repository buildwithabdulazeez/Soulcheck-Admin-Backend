const nodemailer = require('nodemailer');
const Therapist = require('../models/Therapist');
const TherapistApplication = require('../models/TherapistApplication');
const Blog = require('../models/Blog');
const Message = require('../models/Message');
const Newsletter = require('../models/Newsletter');

const makeSlug = (text) =>
  String(text)
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') +
  '-' +
  Date.now().toString().slice(-4);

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

// ==========================================
// 1. DASHBOARD & PENDING APPLICATIONS
// ==========================================

// GET /api/admin/dashboard
exports.getDashboardStats = async (req, res) => {
  try {
    const [
      totalTherapists,
      activeTherapists,
      pendingApplications,
      unreadMessages,
      publishedBlogs,
      subscribersCount,
    ] = await Promise.all([
      Therapist.countDocuments(),
      Therapist.countDocuments({ status: 'Active' }),
      TherapistApplication.find({ status: 'PENDING' }).sort({ createdAt: -1 }).lean(),
      Message.countDocuments({ status: 'UNREAD' }),
      Blog.countDocuments({ isPublished: true }),
      Newsletter.countDocuments(),
    ]);

    return res.status(200).json({
      stats: {
        totalTherapists,
        activeTherapists,
        pendingApplicationsCount: pendingApplications.length,
        unreadMessages,
        publishedBlogs,
        subscribersCount,
      },
      pendingApplications,
    });
  } catch (error) {
    console.error('Dashboard stats error:', error.message);
    return res.status(500).json({ message: 'Unable to load dashboard stats.' });
  }
};

// PATCH /api/admin/applications/:id/approve
exports.approveApplication = async (req, res) => {
  try {
    const application = await TherapistApplication.findById(req.params.id);
    if (!application) {
      return res.status(404).json({ message: 'Application not found.' });
    }

    if (application.status === 'APPROVED') {
      return res.status(400).json({ message: 'Application is already approved.' });
    }

    application.status = 'APPROVED';
    await application.save();

    const therapist = await Therapist.create({
      name: application.fullName,
      slug: makeSlug(application.fullName),
      email: application.email,
      specialty: application.specialty,
      bio: application.bio,
      languages: application.languagesSpoken,
      specializations: [application.specialty],
      avatar: application.profilePhoto || '',
      status: 'Active',
      isActive: true,
    });

    return res.status(200).json({
      message: `${application.fullName} approved and added to active therapists.`,
      application,
      therapist,
    });
  } catch (error) {
    console.error('Approve application error:', error.message);
    return res.status(500).json({ message: 'Unable to approve application.' });
  }
};

// PATCH /api/admin/applications/:id/decline
exports.declineApplication = async (req, res) => {
  try {
    const application = await TherapistApplication.findByIdAndUpdate(
      req.params.id,
      { status: 'REJECTED' },
      { new: true }
    );

    if (!application) {
      return res.status(404).json({ message: 'Application not found.' });
    }

    return res.status(200).json({
      message: 'Application declined.',
      application,
    });
  } catch (error) {
    console.error('Decline application error:', error.message);
    return res.status(500).json({ message: 'Unable to decline application.' });
  }
};

// ==========================================
// 2. THERAPISTS MANAGEMENT (Therapists.jsx)
// ==========================================

// GET /api/admin/therapists
exports.getAdminTherapists = async (req, res) => {
  try {
    const { search, specialty, status, sortBy } = req.query;
    const filter = {};

    if (specialty && specialty !== 'All Specialties') {
      filter.specialty = specialty;
    }

    if (status && status !== 'All' && status !== 'All Status') {
      filter.status = status;
    }

    if (search) {
      const safeSearch = String(search).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      filter.$or = [
        { name: { $regex: safeSearch, $options: 'i' } },
        { email: { $regex: safeSearch, $options: 'i' } },
      ];
    }

    let sortOption = { createdAt: -1 };
    if (sortBy === 'Experience') sortOption = { experienceYears: -1 };
    if (sortBy === 'Sessions') sortOption = { sessionsCount: -1 };

    const therapists = await Therapist.find(filter).sort(sortOption).lean();

    const [total, active, pending, inactive] = await Promise.all([
      Therapist.countDocuments(),
      Therapist.countDocuments({ status: 'Active' }),
      Therapist.countDocuments({ status: 'Pending' }),
      Therapist.countDocuments({ status: 'Inactive' }),
    ]);

    return res.status(200).json({
      counts: { total, active, pending, inactive },
      therapists,
    });
  } catch (error) {
    console.error('Get admin therapists error:', error.message);
    return res.status(500).json({ message: 'Unable to load therapists.' });
  }
};

// POST /api/admin/therapists
exports.createTherapist = async (req, res) => {
  try {
    const {
      name,
      email,
      title = 'Licensed Therapist',
      specialty,
      experienceYears,
      status = 'Active',
      bio = '',
      approach = '',
      approaches = [],
      languages = ['English'],
      specializations = [],
      avatar = '',
      price30Min = 5000,
      price60Min = 9000,
      wouldRecommend = 98,
    } = req.body || {};

    if (!name || !email || !specialty) {
      return res.status(400).json({
        message: 'Name, email, and specialty are required.',
      });
    }

    const parsedLanguages = Array.isArray(languages)
      ? languages.map((l) => String(l).trim()).filter(Boolean)
      : String(languages)
          .split(',')
          .map((l) => l.trim())
          .filter(Boolean);

    const parsedSpecs = Array.isArray(specializations)
      ? specializations.map((s) => String(s).trim()).filter(Boolean)
      : String(specializations)
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);

    const therapist = await Therapist.create({
      name: String(name).trim(),
      slug: makeSlug(name),
      email: String(email).trim().toLowerCase(),
      title: String(title).trim(),
      specialty: String(specialty).trim(),
      experienceYears: Number(experienceYears) || 1,
      bio: String(bio).trim(),
      approach: String(approach).trim(),
      approaches: Array.isArray(approaches) ? approaches : [],
      languages: parsedLanguages.length ? parsedLanguages : ['English'],
      specializations: parsedSpecs.length ? parsedSpecs : [String(specialty).trim()],
      avatar: String(avatar).trim(),
      price30Min: Number(price30Min) || 5000,
      price60Min: Number(price60Min) || 9000,
      wouldRecommend: Number(wouldRecommend) || 98,
      status,
      isActive: status === 'Active',
    });

    return res.status(201).json({
      message: 'Therapist created successfully.',
      therapist,
    });
  } catch (error) {
    console.error('Create therapist error:', error.message);
    return res.status(500).json({ message: 'Unable to create therapist.' });
  }
};

exports.updateTherapist = async (req, res) => {
  try {
    const updates = { ...req.body };

    if (updates.experienceYears !== undefined) {
      updates.experienceYears = Number(updates.experienceYears) || 1;
    }

    if (updates.price30Min !== undefined) {
      updates.price30Min = Number(updates.price30Min) || 5000;
    }

    if (updates.price60Min !== undefined) {
      updates.price60Min = Number(updates.price60Min) || 9000;
    }

    if (updates.wouldRecommend !== undefined) {
      updates.wouldRecommend = Number(updates.wouldRecommend) || 98;
    }

    if (updates.status) {
      updates.isActive = updates.status === 'Active';
    }

    if (updates.languages && typeof updates.languages === 'string') {
      updates.languages = updates.languages
        .split(',')
        .map((l) => l.trim())
        .filter(Boolean);
    }

    if (updates.specializations && typeof updates.specializations === 'string') {
      updates.specializations = updates.specializations
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
    }

    const therapist = await Therapist.findByIdAndUpdate(req.params.id, updates, {
      new: true,
      runValidators: true,
    });

    if (!therapist) {
      return res.status(404).json({ message: 'Therapist not found.' });
    }

    return res.status(200).json({
      message: 'Therapist updated successfully.',
      therapist,
    });
  } catch (error) {
    console.error('Update therapist error:', error.message);
    return res.status(500).json({ message: 'Unable to update therapist.' });
  }
};

// PATCH /api/admin/therapists/:id/deactivate
exports.deactivateTherapist = async (req, res) => {
  try {
    const therapist = await Therapist.findByIdAndUpdate(
      req.params.id,
      { status: 'Inactive', isActive: false },
      { new: true }
    );

    if (!therapist) {
      return res.status(404).json({ message: 'Therapist not found.' });
    }

    return res.status(200).json({
      message: `${therapist.name} has been deactivated.`,
      therapist,
    });
  } catch (error) {
    console.error('Deactivate therapist error:', error.message);
    return res.status(500).json({ message: 'Unable to deactivate therapist.' });
  }
};

// DELETE /api/admin/therapists/:id
exports.deleteTherapist = async (req, res) => {
  try {
    const therapist = await Therapist.findByIdAndDelete(req.params.id);
    if (!therapist) {
      return res.status(404).json({ message: 'Therapist not found.' });
    }

    return res.status(200).json({
      message: 'Therapist deleted permanently.',
    });
  } catch (error) {
    console.error('Delete therapist error:', error.message);
    return res.status(500).json({ message: 'Unable to delete therapist.' });
  }
};

// ==========================================
// 3. BLOG ARTICLES MANAGEMENT (Blogs.jsx)
// ==========================================

// GET /api/admin/blogs
exports.getAdminBlogs = async (req, res) => {
  try {
    const blogs = await Blog.find().sort({ createdAt: -1 }).lean();
    return res.status(200).json({ blogs });
  } catch (error) {
    console.error('Get admin blogs error:', error.message);
    return res.status(500).json({ message: 'Unable to load blog articles.' });
  }
};

// POST /api/admin/blogs
exports.createBlog = async (req, res) => {
  try {
    const {
      title,
      category = 'Mental Wellness',
      author = 'SoulCheck Editorial',
      date = '',
      status = 'Published',
      excerpt,
      content,
      coverImage = '',
    } = req.body || {};

    const bodyText = content || excerpt;
    if (!title || !bodyText) {
      return res.status(400).json({
        message: 'Title and article content/excerpt are required.',
      });
    }

    const blog = await Blog.create({
      title: String(title).trim(),
      slug: makeSlug(title),
      category: String(category).trim(),
      author: String(author).trim(),
      publishDate: date || new Date().toISOString().split('T')[0],
      status,
      isPublished: status === 'Published',
      excerpt: String(excerpt || bodyText).trim().slice(0, 220),
      content: String(bodyText).trim(),
      coverImage,
    });

    return res.status(201).json({
      message: 'Blog article created successfully.',
      blog,
    });
  } catch (error) {
    console.error('Create blog error:', error.message);
    return res.status(500).json({ message: 'Unable to create blog article.' });
  }
};

// PUT /api/admin/blogs/:id
exports.updateBlog = async (req, res) => {
  try {
    const updates = { ...req.body };

    if (updates.status) {
      updates.isPublished = updates.status === 'Published';
    }

    if (updates.date) {
      updates.publishDate = updates.date;
    }

    if (updates.excerpt && !updates.content) {
      updates.content = updates.excerpt;
    }

    const blog = await Blog.findByIdAndUpdate(req.params.id, updates, {
      new: true,
      runValidators: true,
    });

    if (!blog) {
      return res.status(404).json({ message: 'Blog article not found.' });
    }

    return res.status(200).json({
      message: 'Blog article updated successfully.',
      blog,
    });
  } catch (error) {
    console.error('Update blog error:', error.message);
    return res.status(500).json({ message: 'Unable to update blog article.' });
  }
};

// DELETE /api/admin/blogs/:id
exports.deleteBlog = async (req, res) => {
  try {
    const blog = await Blog.findByIdAndDelete(req.params.id);
    if (!blog) {
      return res.status(404).json({ message: 'Blog article not found.' });
    }

    return res.status(200).json({
      message: 'Blog article deleted successfully.',
    });
  } catch (error) {
    console.error('Delete blog error:', error.message);
    return res.status(500).json({ message: 'Unable to delete blog article.' });
  }
};

// ==========================================
// 4. MESSAGES INBOX (Messages.jsx)
// ==========================================

// GET /api/admin/messages
exports.getAdminMessages = async (req, res) => {
  try {
    const { status } = req.query;
    const filter = {};

    if (status && status !== 'All') {
      filter.status = status.toUpperCase();
    }

    const messages = await Message.find(filter).sort({ createdAt: -1 }).lean();
    return res.status(200).json({ messages });
  } catch (error) {
    console.error('Get messages error:', error.message);
    return res.status(500).json({ message: 'Unable to load messages.' });
  }
};

// POST /api/admin/messages/:id/reply
exports.replyToMessage = async (req, res) => {
  try {
    const { text, attachmentUrl = '', attachmentName = '' } = req.body || {};

    if (!text && !attachmentUrl) {
      return res.status(400).json({ message: 'Reply message text is required.' });
    }

    const thread = await Message.findById(req.params.id);
    if (!thread) {
      return res.status(404).json({ message: 'Message thread not found.' });
    }

    thread.replies.push({
      fromAdmin: true,
      text: String(text || '').trim(),
      attachmentUrl,
      attachmentName,
    });
    thread.status = 'OPEN';
    await thread.save();

    // Forward reply to visitor's email if their contact field is an email address
    const isEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(thread.contact);
    if (
      isEmail &&
      process.env.SMTP_USER &&
      process.env.SMTP_PASS &&
      process.env.SMTP_PASS !== 'your_ionos_mailbox_password'
    ) {
      try {
        await getTransporter().sendMail({
          from: `"SoulCheck.ng Support" <${process.env.SMTP_USER}>`,
          to: thread.contact,
          subject: `Re: ${thread.subject}`,
          html: `
            <div style="font-family: Arial, sans-serif; max-width: 600px; color: #06312d;">
              <p>Hi ${thread.name},</p>
              <p>${String(text || '').trim()}</p>
              <br/>
              <p style="font-size: 12px; color: #6b7280;">— SoulCheck.ng Support Team</p>
            </div>
          `,
        });
      } catch (mailError) {
        console.error('Reply email failed:', mailError.message);
      }
    }

    return res.status(200).json({
      message: 'Reply sent successfully.',
      thread,
    });
  } catch (error) {
    console.error('Reply message error:', error.message);
    return res.status(500).json({ message: 'Unable to send reply.' });
  }
};

// PATCH /api/admin/messages/:id/resolve
exports.resolveMessage = async (req, res) => {
  try {
    const thread = await Message.findByIdAndUpdate(
      req.params.id,
      { status: 'RESOLVED' },
      { new: true }
    );

    if (!thread) {
      return res.status(404).json({ message: 'Message thread not found.' });
    }

    return res.status(200).json({
      message: 'Conversation marked as resolved.',
      thread,
    });
  } catch (error) {
    console.error('Resolve message error:', error.message);
    return res.status(500).json({ message: 'Unable to resolve conversation.' });
  }
};

// ==========================================
// 5. NEWSLETTER SUBSCRIBERS
// ==========================================

// GET /api/admin/subscribers
exports.getSubscribers = async (req, res) => {
  try {
    const subscribers = await Newsletter.find().sort({ createdAt: -1 }).lean();
    return res.status(200).json({ count: subscribers.length, subscribers });
  } catch (error) {
    console.error('Get subscribers error:', error.message);
    return res.status(500).json({ message: 'Unable to load subscribers.' });
  }
};