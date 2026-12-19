
import express from 'express';
import mongoose from 'mongoose';
import { verifyIssueImage } from '../services/geminiService.js';
import multer from 'multer';
import fs from 'fs';
import Issue from '../models/Issue.js';
import NgoInterest from '../models/NgoInterest.js';
import Notification from '../models/Notification.js';
import authMiddleware from '../middleware/authMiddleware.js';
import ngoMiddleware from '../middleware/ngoMiddleware.js';

const router = express.Router();

// NGO authentication and role verification
router.use(authMiddleware, ngoMiddleware);

// REPAIR PHOTO UPLOAD CONFIGURATION
const uploadDir = 'uploads';

if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, 'uploads/');
  },

  filename: (req, file, cb) => {
    cb(null, `${Date.now()}-${file.originalname}`);
  },
});

const upload = multer({
  storage,
  limits: {
    fileSize: 10 * 1024 * 1024,
  },
});

// UPDATE NGO SUPPORTED CATEGORIES
router.put('/supported-categories', async (req, res) => {
  try {
    const { supportedCategories } = req.body;

    if (!Array.isArray(supportedCategories)) {
      return res.status(400).json({
        message: 'Supported categories must be an array.',
      });
    }

    const categories = supportedCategories
      .map((category) => String(category).trim())
      .filter(Boolean);

    req.ngo.supportedCategories = [...new Set(categories)];
    await req.ngo.save();

    res.json({
      message: 'Supported categories updated successfully.',
      supportedCategories: req.ngo.supportedCategories,
    });
  } catch (error) {
    console.error('Update NGO categories error:', error);

    res.status(500).json({
      message: 'Failed to update supported categories.',
    });
  }
});

// UPDATE NGO SERVICE LOCATION
router.put('/service-location', async (req, res) => {
  try {
    const { city } = req.body;

    if (!city || typeof city !== 'string' || !city.trim()) {
      return res.status(400).json({
        message: 'Please provide a valid service city.',
      });
    }

    req.ngo.city = city.trim();
    await req.ngo.save();

    res.json({
      message: 'Service location updated successfully.',
      city: req.ngo.city,
    });
  } catch (error) {
    console.error('Update NGO service location error:', error);

    res.status(500).json({
      message: 'Failed to update service location.',
    });
  }
});

// GET MATCHING COMPLAINTS
router.get('/issues', async (req, res) => {
  try {
    const issues = await Issue.find(buildIssueFilter(req.ngo))
      .populate('reportedBy', 'name')
      .populate('assignedNgo', 'organizationName name')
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

// EXPRESS INTEREST AND AUTOMATICALLY ASSIGN NGO
router.post('/issues/:id/interest', async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        error: 'Invalid issue ID',
      });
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

    const assignedIssue = await Issue.findOneAndUpdate(
      {
        _id: id,
        status: 'Reported',
        assignedNgo: null,
      },
      {
        $set: {
          assignedNgo: req.ngo._id,
          assignedAt: new Date(),
          status: 'In Progress',
        },
        $push: {
          statusHistory: {
            status: 'In Progress',
            updatedBy: req.ngo._id,
            note: 'Automatically assigned to NGO: ' +
              (req.ngo.organizationName || req.ngo.name || 'NGO'),
            changedAt: new Date(),
          },
        },
      },
      {
        new: true,
        runValidators: true,
      }
    );

    if (!assignedIssue) {
      const currentIssue = await Issue.findById(id);

      if (
        currentIssue &&
        currentIssue.assignedNgo &&
        currentIssue.assignedNgo.toString() === req.ngo._id.toString()
      ) {
        return res.status(200).json({
          message: 'This complaint is already assigned to your NGO.',
          issue: currentIssue,
        });
      }

      return res.status(409).json({
        error: 'This complaint has already been assigned to another NGO or is no longer available.',
      });
    }

    const interest = await NgoInterest.findOneAndUpdate(
      {
        ngo: req.ngo._id,
        issue: assignedIssue._id,
      },
      {
        $set: {
          status: 'Interested',
        },
      },
      {
        new: true,
        upsert: true,
        runValidators: true,
      }
    );

    return res.status(200).json({
      message: 'Complaint automatically assigned to your NGO. Status changed to In Progress.',
      issue: assignedIssue,
      interest,
    });
  } catch (error) {
    console.error('NGO automatic assignment error:', error.message);

    return res.status(500).json({
      error: 'Could not assign complaint to NGO',
    });
  }
});

// GET COMPLAINTS ASSIGNED TO THIS NGO
router.get('/assigned-issues', async (req, res) => {
  try {
    const assignedIssues = await Issue.find({
      assignedNgo: req.ngo._id,
    })
      .populate('reportedBy', 'name')
      .sort({ assignedAt: -1 })
      .lean();

    return res.json(assignedIssues);
  } catch (error) {
    console.error('NGO assigned complaints error:', error);

    return res.status(500).json({
      error: 'Could not fetch assigned complaints.',
    });
  }
});
router.post(
  '/assigned-issues/:id/submit-resolution',
  upload.single('repairImage'),
  async (req, res) => {
    let uploadedFile = req.file;

    try {
      const { id } = req.params;

      const note = String(req.body.note || '')
        .trim()
        .slice(0, 500);

      if (!mongoose.isValidObjectId(id)) {
        return res.status(400).json({
          error: 'Invalid complaint ID.',
        });
      }

      if (!note) {
        return res.status(400).json({
          error: 'Please provide a resolution note.',
        });
      }

      if (!uploadedFile) {
        return res.status(400).json({
          error: 'Please upload a repair photo.',
        });
      }

      const issue = await Issue.findOne({
        _id: id,
        assignedNgo: req.ngo._id,
      });

      if (!issue) {
        return res.status(404).json({
          error: 'Complaint not found or not assigned to your NGO.',
        });
      }

      if (issue.status !== 'In Progress') {
        return res.status(409).json({
          error: 'Only complaints currently In Progress can submit a resolution.',
        });
      }

      // Verify repair photo using Gemini AI
      const aiResult = await verifyIssueImage(
        uploadedFile.path,
        issue.category
      );

     if (aiResult.result !== 'likely_relevant') {
  const isReview = aiResult.result === 'needs_review';

  return res.status(400).json({
    rejected: true,
    result: isReview ? 'needs_review' : 'mismatch',
    reason: aiResult.reason,
    error: isReview
      ? 'Repair photo requires manual review.'
      : 'Repair photo does not match the complaint.',
  });
}
      // AI verification passed: mark complaint Resolved
      const now = new Date();

      const repairImageUrl =
        `${req.protocol}://${req.get('host')}/uploads/${uploadedFile.filename}`;

      issue.ngoResolutionNote = note;
      issue.ngoResolutionImageUrl = repairImageUrl;

      issue.repairImageUrl = repairImageUrl;
      issue.resolutionNote = note;

      issue.resolutionSubmittedAt = now;
      issue.resolvedAt = now;
      issue.resolvedBy = req.ngo._id;

      issue.status = 'Resolved';

      issue.statusHistory.push({
        status: 'Resolved',
        updatedBy: req.ngo._id,
        note: `NGO resolution accepted. AI photo verification passed. ${note}`,
        changedAt: now,
      });

      await issue.save();

      // Notify citizen of accepted resolution
      if (issue.reportedBy) {
        try {
          await Notification.create({
            recipient: issue.reportedBy,
            issue: issue._id,
            title: 'Complaint resolved',
            message: `The NGO repair for "${issue.title}" passed AI photo verification and has been marked Resolved.`,
            status: 'Resolved',
          });
        } catch (notificationError) {
          console.error(
            'NGO resolution notification error:',
            notificationError.message
          );
        }
      }

      // Keep uploaded image after successful resolution
      uploadedFile = null;

      return res.status(200).json({
        accepted: true,
        message: 'Resolution accepted. AI photo verification passed. Complaint marked Resolved.',
        issue,
      });
    } catch (error) {
      console.error(
        'NGO resolution submission error:',
        error.message
      );

      return res.status(500).json({
        error: 'Could not verify or submit complaint resolution.',
      });
    } finally {
      // Delete image if submission was rejected or failed
      if (
        uploadedFile &&
        fs.existsSync(uploadedFile.path)
      ) {
        try {
          fs.unlinkSync(uploadedFile.path);
        } catch (fileError) {
          console.error(
            'Could not remove uploaded repair photo:',
            fileError.message
          );
        }
      }
    }
  }
);

// NGO SUBMITS RESOLUTION NOTE AND REPAIR PHOTO



// GET NGO INTERESTS
router.get('/interests', async (req, res) => {
  try {
    const interests = await NgoInterest.find({
      ngo: req.ngo._id,
    })
      .populate({
        path: 'issue',
        select: 'title description category status severity location createdAt assignedNgo assignedAt',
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

// BUILD NGO COMPLAINT MATCHING FILTER
// BUILD NGO COMPLAINT MATCHING FILTER — CITY ONLY
function buildIssueFilter(ngo) {
  const city = ngo.city?.trim();

  if (!city) {
    return {
      _id: { $exists: false },
    };
  }

  const escapedCity = city.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

  return {
    status: 'Reported',
    'location.city': {
      $regex: `^${escapedCity}$`,
      $options: 'i',
    },
  };
}
export default router;
