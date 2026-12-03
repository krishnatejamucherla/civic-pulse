import express from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import User from '../models/User.js';
import { randomBytes, createHash } from 'crypto';
import { sendPasswordResetEmail } from '../services/emailService.js';

const router = express.Router();

// POST /api/auth/register
router.post('/register', async (req, res) => {
  try {
    const { name, email, password } = req.body;

    // Check required fields
    if (!name || !email || !password) {
      return res.status(400).json({
        error: 'Name, email and password are required',
      });
    }

    // Check whether email already exists
    const existingUser = await User.findOne({ email });

    if (existingUser) {
      return res.status(409).json({
        error: 'Email already registered',
      });
    }

    // Hash password
    const hashedPassword = await bcrypt.hash(password, 10);

    // Create user
    const newUser = new User({
      name,
      email,
      password: hashedPassword,
    });

    const savedUser = await newUser.save();

    res.status(201).json({
      message: 'Registration successful',
      user: {
        id: savedUser._id,
        name: savedUser.name,
        email: savedUser.email,
        role: savedUser.role,
      },
    });
  } catch (error) {
    res.status(500).json({
      error: error.message,
    });
  }
});

// POST /api/auth/ngo/register
// NGO accounts require administrator approval before accessing NGO features.
router.post('/ngo/register', async (req, res) => {
  try {
    const {
      name,
      email,
      password,
      organizationName,
      serviceAreas,
      supportedCategories,
    } = req.body;

    if (
      !name?.trim() ||
      !email?.trim() ||
      !password ||
      !organizationName?.trim() ||
      !Array.isArray(serviceAreas) ||
      serviceAreas.filter((area) => typeof area === 'string' && area.trim()).length === 0 ||
      !Array.isArray(supportedCategories) ||
      supportedCategories.filter((category) => typeof category === 'string' && category.trim()).length === 0
    ) {
      return res.status(400).json({
        error: 'Name, email, password, organization name, at least one service area, and at least one supported category are required.',
      });
    }

    if (password.length < 8) {
      return res.status(400).json({
        error: 'Password must be at least 8 characters long.',
      });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const existingUser = await User.findOne({ email: normalizedEmail });

    if (existingUser) {
      return res.status(409).json({
        error: 'Email already registered',
      });
    }

    const cleanAreas = [...new Set(
      serviceAreas
        .filter((area) => typeof area === 'string')
        .map((area) => area.trim())
        .filter(Boolean)
    )];

    const cleanCategories = [...new Set(
      supportedCategories
        .filter((category) => typeof category === 'string')
        .map((category) => category.trim())
        .filter(Boolean)
    )];

    const hashedPassword = await bcrypt.hash(password, 10);

    const ngo = await new User({
      name: name.trim(),
      email: normalizedEmail,
      password: hashedPassword,
      role: 'ngo',
      organizationName: organizationName.trim(),
      serviceAreas: cleanAreas,
      supportedCategories: cleanCategories,
      ngoApprovalStatus: 'Pending Approval',
    }).save();

    return res.status(201).json({
      message: 'NGO registration submitted. An administrator must approve your account before you can access NGO features.',
      user: {
        id: ngo._id,
        name: ngo.name,
        email: ngo.email,
        role: ngo.role,
        organizationName: ngo.organizationName,
        serviceAreas: ngo.serviceAreas,
        supportedCategories: ngo.supportedCategories,
        ngoApprovalStatus: ngo.ngoApprovalStatus,
      },
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ error: 'Email already registered' });
    }

    console.error('NGO registration error:', error.message);
    return res.status(500).json({
      error: 'Could not submit NGO registration. Please try again.',
    });
  }
});


// POST /api/auth/forgot-password
router.post('/forgot-password', async (req, res) => {
  const genericMessage =
    'If an account exists with that email, a password reset link has been sent.';

  try {
    const email = req.body.email?.trim().toLowerCase();

    if (!email) {
      return res.status(400).json({
        error: 'Email is required',
      });
    }

    const user = await User.findOne({ email });

    // Do not reveal whether an account exists.
    if (!user) {
      return res.status(200).json({ message: genericMessage });
    }

    // Generate a secure, random, single-use token.
    const resetToken = randomBytes(32).toString('hex');

    const tokenHash = createHash('sha256')
      .update(resetToken)
      .digest('hex');

    user.passwordResetTokenHash = tokenHash;
    user.passwordResetExpires = new Date(Date.now() + 15 * 60 * 1000);

    await user.save();

    const resetUrl =
      `${process.env.CLIENT_URL}/reset-password?token=${resetToken}`;

    try {
      await sendPasswordResetEmail(user.email, resetUrl);
    } catch (emailError) {
      user.passwordResetTokenHash = null;
      user.passwordResetExpires = null;
      await user.save();

      console.error('Password reset email failed:', emailError.message);
    }

    return res.status(200).json({ message: genericMessage });
  } catch (error) {
    console.error('Forgot password error:', error.message);

    return res.status(500).json({
      error: 'Could not process your request. Please try again.',
    });
  }
});


// POST /api/auth/reset-password
router.post('/reset-password', async (req, res) => {
  try {
    const { token, newPassword } = req.body;

    if (!token || !newPassword) {
      return res.status(400).json({
        error: 'Reset token and new password are required.',
      });
    }

    if (typeof newPassword !== 'string' || newPassword.length < 8) {
      return res.status(400).json({
        error: 'Password must be at least 8 characters long.',
      });
    }

    const tokenHash = createHash('sha256')
      .update(token)
      .digest('hex');

    const user = await User.findOne({
      passwordResetTokenHash: tokenHash,
      passwordResetExpires: { $gt: new Date() },
    });

    if (!user) {
      return res.status(400).json({
        error: 'Reset link is invalid or expired. Please request a new one.',
      });
    }

    user.password = await bcrypt.hash(newPassword, 10);

    // Invalidate the token after successful use.
    user.passwordResetTokenHash = null;
    user.passwordResetExpires = null;

    await user.save();

    return res.status(200).json({
      message: 'Password reset successful. You can now log in.',
    });
  } catch (error) {
    console.error('Reset password error:', error.message);

    return res.status(500).json({
      error: 'Could not reset password. Please try again.',
    });
  }
});

// POST /api/auth/login
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;

    // Check required fields
    if (!email || !password) {
      return res.status(400).json({
        error: 'Email and password are required',
      });
    }

    // Find user
    const user = await User.findOne({ email });

    if (!user) {
      return res.status(401).json({
        error: 'Invalid email or password',
      });
    }

    // Compare password with hashed password
    const isPasswordValid = await bcrypt.compare(
      password,
      user.password
    );

    if (!isPasswordValid) {
      return res.status(401).json({
        error: 'Invalid email or password',
      });
    }

    // Generate JWT token
    const token = jwt.sign(
      {
        userId: user._id,
        role: user.role,
      },
      process.env.JWT_SECRET,
      {
        expiresIn: '7d',
      }
    );

    // Send response
    res.status(200).json({
      message: 'Login successful',
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        organizationName: user.organizationName || '',
        serviceAreas: user.serviceAreas || [],
        supportedCategories: user.supportedCategories || [],
        ngoApprovalStatus: user.ngoApprovalStatus || null,
      },
    });
  } catch (error) {
    res.status(500).json({
      error: error.message,
    });
  }
});

export default router;
