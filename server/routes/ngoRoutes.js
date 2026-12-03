import express from 'express';
import mongoose from 'mongoose';
import Issue from '../models/Issue.js';
import NgoInterest from '../models/NgoInterest.js';
import authMiddleware from '../middleware/authMiddleware.js';
import ngoMiddleware from '../middleware/ngoMiddleware.js';

const router = express.Router();

router.use(authMiddleware, ngoMiddleware);

// GET /api/ngo/issues
router.get('/issues', async (req, res) => {
  try {
    const issues = await Issue.find(buildIssueFilter(req.ngo))
      .populate('reportedBy', 'name')
      .lean();

    issues.sort((a, b) => {
      const scoreA = a.severity === 'Critical' ? 100
        : a.severity === 'High' ? 75
        : a.severity === 'Low' ? 25 : 50;
      const scoreB = b.severity === 'Critical' ? 100
        : b.severity === 'High' ? 75
        : b.severity === 'Low' ? 25 : 50;

      return scoreB - scoreA ||
        new Date(a.createdAt) - new Date(b.createdAt);
    });

    return res.json(issues);
  } catch (error) {
    console.error('NGO issue discovery error:', error.message);
    return res.status(500).json({
      error: 'Could not fetch relevant complaints',
    });
  }
});

// POST /api/ngo/issues/:id/interest
router.post('/issues/:id/interest', async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ error: 'Invalid issue ID' });
    }

    const issue = await Issue.findOne({
      _id: id,
      ...buildIssueFilter(req.ngo),
    });

    if (!issue) {
      return res.status(404).json({
        error: 'No eligible unresolved complaint found for this NGO',
      });
    }

    const interest = await NgoInterest.findOneAndUpdate(
      { ngo: req.ngo._id, issue: issue._id },
      { $set: { status: 'Interested' } },
      { new: true, upsert: true, runValidators: true }
    );

    return res.status(200).json({
      message: 'Your NGO has expressed interest in helping with this complaint.',
      interest,
    });
  } catch (error) {
    console.error('NGO interest submission error:', error.message);
    return res.status(500).json({
      error: 'Could not save volunteering interest',
    });
  }
});

// GET /api/ngo/interests
router.get('/interests', async (req, res) => {
  try {
    const interests = await NgoInterest.find({ ngo: req.ngo._id })
      .populate({
        path: 'issue',
        select: 'title description category status severity location createdAt',
      })
      .sort({ createdAt: -1 });

    return res.json(interests);
  } catch (error) {
    console.error('NGO interests error:', error.message);
    return res.status(500).json({
      error: 'Could not fetch NGO volunteering interests',
    });
  }
});


function buildIssueFilter(ngo) {
  const categoryAliases = {
    'Road Damage / Potholes': [
      'Road Damage / Potholes',
      'Pothole',
      'Road Damage',
    ],
    'Streetlight Fault': [
      'Streetlight Fault',
      'Streetlight',
    ],
    'Garbage Overflow': [
      'Garbage Overflow',
      'Garbage',
    ],
    'Water Supply Issue': [
      'Water Supply Issue',
      'Water Supply',
    ],
  };

  const supportedCategories = [
    ...new Set(
      (ngo.supportedCategories || []).flatMap((category) => [
        category,
        ...(categoryAliases[category] || []),
      ])
    ),
  ];

  const areas = (ngo.serviceAreas || [])
    .map((area) => area.trim())
    .filter(Boolean);

  // Don't show complaints if the NGO has no configured
  // service areas or supported categories.
  if (!areas.length || !supportedCategories.length) {
    return { _id: { $exists: false } };
  }

  return {
    status: { $ne: 'Resolved' },
    category: { $in: supportedCategories },
    $or: areas.map((area) => ({
      'location.address': {
        $regex: area.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'),
        $options: 'i',
      },
    })),
  };
}


export default router;
