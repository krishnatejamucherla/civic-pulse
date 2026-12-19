
import User from '../models/User.js';
import allowRoles from '../middleware/roleMiddleware.js';
import VerificationJob from '../models/VerificationJob.js';
import express from 'express';
import multer from 'multer';
import fs from 'fs';
import Issue from '../models/Issue.js';
import authMiddleware from '../middleware/authMiddleware.js';
import { verifyIssueImage } from '../services/geminiService.js';
import Notification from '../models/Notification.js';

const router = express.Router();

// Ensure uploads directory exists
const uploadDir = 'uploads';

if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir);
}

// Set up disk storage for local image uploads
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

// POST /api/issues
// Submit a complaint with duplicate detection and image verification queue

router.post(
  '/',
  authMiddleware,
  upload.single('image'),
  async (req, res) => {
    let savedIssue;

    try {
      const {
        title,
        description,
        category,
        severity,
        address,
        city,
        latitude,
        longitude,
      } = req.body;

      const lat = Number(latitude);
      const lon = Number(longitude);

      if (
        latitude === undefined ||
        longitude === undefined ||
        String(latitude).trim() === '' ||
        String(longitude).trim() === '' ||
        !Number.isFinite(lat) ||
        !Number.isFinite(lon) ||
        lat < -90 ||
        lat > 90 ||
        lon < -180 ||
        lon > 180
      ) {
        if (req.file && fs.existsSync(req.file.path)) {
          fs.unlinkSync(req.file.path);
        }

        return res.status(400).json({
          error: 'Please select a valid incident location on the map.',
        });
      }

      // Normalize the complaint category before duplicate checking
      const issueCategory =
        category || 'Road Damage / Potholes';

      // Check for duplicate complaints within 5 meters
      const radiusMeters = 5;

      const latDelta = radiusMeters / 111320;

      const lonDelta =
        radiusMeters /
        (
          111320 *
          Math.max(
            Math.cos((lat * Math.PI) / 180),
            0.000001
          )
        );

      // Find nearby complaints
      const nearbyIssues = await Issue.find({
        'location.coordinates.0': {
          $gte: lat - latDelta,
          $lte: lat + latDelta,
        },

        'location.coordinates.1': {
          $gte: lon - lonDelta,
          $lte: lon + lonDelta,
        },
      }).select(
        '_id title description status category location.coordinates'
      );

      const toRadians = (degrees) =>
        (degrees * Math.PI) / 180;

      // Calculate distance between two GPS coordinates
      const getDistanceMeters = (
        lat1,
        lon1,
        lat2,
        lon2
      ) => {
        const earthRadius = 6371000;

        const dLat = toRadians(lat2 - lat1);
        const dLon = toRadians(lon2 - lon1);

        const a =
          Math.sin(dLat / 2) ** 2 +
          Math.cos(toRadians(lat1)) *
            Math.cos(toRadians(lat2)) *
            Math.sin(dLon / 2) ** 2;

        const c =
          2 *
          Math.atan2(
            Math.sqrt(a),
            Math.sqrt(1 - a)
          );

        return earthRadius * c;
      };

    
// Find a duplicate complaint within 5 meters
const duplicateIssue = nearbyIssues.find((issue) => {
  if (!issue.location?.coordinates) {
    return false;
  }

  const [existingLat, existingLon] =
    issue.location.coordinates;

  const distance = getDistanceMeters(
    lat,
    lon,
    existingLat,
    existingLon
  );

  // Ignore complaints farther than 5 meters
  if (distance > radiusMeters) {
    return false;
  }

  // Compare categories without case or whitespace differences
  const existingCategory = String(issue.category || '')
    .trim()
    .toLowerCase();

  const newCategory = String(issueCategory)
    .trim()
    .toLowerCase();

  // Different categories are allowed
  if (existingCategory !== newCategory) {
    return false;
  }

  // Same category within 5 meters is a duplicate
  return true;
});


      // Reject duplicate complaint
      if (duplicateIssue) {
        // Remove newly uploaded photo if duplicate
        if (req.file && fs.existsSync(req.file.path)) {
          fs.unlinkSync(req.file.path);
        }

        return res.status(409).json({
          duplicate: true,

          error:
            'A similar complaint has already been reported nearby.',

          message:
            'Please check the existing complaint before reporting again.',

         
existingIssue: {
  id: duplicateIssue._id,
  title: duplicateIssue.title,
  status: duplicateIssue.status,
  category: duplicateIssue.category,
  imageUrl: duplicateIssue.imageUrl,
  address: duplicateIssue.location?.address || '',
  distance: Number(
    getDistanceMeters(
      lat,
      lon,
      duplicateIssue.location.coordinates[0],
      duplicateIssue.location.coordinates[1]
    ).toFixed(2)
  ),
},

        });
      }

      // Map complaint categories to departments
      const departmentMap = {
        'Road Damage / Potholes': 'Roads Department',
        'Streetlight Fault': 'Streetlight Department',
        'Garbage Overflow': 'Sanitation Department',
        'Water Supply Issue': 'Water Supply Department',
      };

      const department =
        departmentMap[issueCategory] || 'General Department';

      // Prepare complaint data
      const issueData = {
        title,
        description,
        category: issueCategory,

        severity: ['Low', 'Medium', 'High', 'Critical'].includes(
          severity
        )
          ? severity
          : 'Medium',

        department,
        reportedBy: req.user.userId,

        location: {
          address:
            address?.trim() ||
            `${lat.toFixed(6)}, ${lon.toFixed(6)}`,

          city: city?.trim() || '',

          coordinates: [lat, lon],
        },

        imageUrl: req.file
          ? `${req.protocol}://${req.get('host')}/uploads/${req.file.filename}`
          : '',
      };

      // Set image verification status
      if (req.file) {
        issueData.imageVerificationStatus =
          'Pending Verification';

        issueData.imageVerificationReason =
          'AI verification is waiting in the background queue.';
      } else {
        issueData.imageVerificationStatus = 'Not Checked';

        issueData.imageVerificationReason =
          'No image was uploaded.';
      }

      // Save the complaint first
      savedIssue = await new Issue(issueData).save();

      // Persist verification job before returning success
      if (req.file) {
        try {
          await VerificationJob.create({
            issueId: savedIssue._id,
            imagePath: req.file.path,
            category: issueCategory,
          });
        } catch (jobError) {
          // Avoid leaving a complaint without a queued job
          await Issue.findByIdAndDelete(savedIssue._id);

          savedIssue = null;

          throw jobError;
        }
      }

      return res.status(201).json(savedIssue);
    } catch (error) {
      console.error(
        'Issue submission failed:',
        error.message
      );

      // Remove uploaded file if submission failed
      if (req.file && !savedIssue) {
        try {
          if (fs.existsSync(req.file.path)) {
            fs.unlinkSync(req.file.path);
          }
        } catch (fileError) {
          console.error(
            'Could not remove uploaded file:',
            fileError.message
          );
        }
      }

      return res.status(500).json({
        error: 'Could not submit the issue. Please try again.',
      });
    }
  }
);

// GET /api/issues/my-reports
// Return only complaints submitted by the logged-in citizen

router.get(
  '/my-reports',
  authMiddleware,
  async (req, res) => {
    try {
      const issues = await Issue.find({
        reportedBy: req.user.userId,
      })
        .populate('resolvedBy', 'name')
        .sort({ createdAt: -1 });

      res.status(200).json(issues);
    } catch (error) {
      console.error(
        'Failed to fetch citizen reports:',
        error.message
      );

      res.status(500).json({
        error: 'Failed to fetch your reports.',
      });
    }
  }
);

// GET /api/issues
// List all complaints

router.get('/', async (req, res) => {
  try {
    const issues = await Issue.find()
      .populate('reportedBy', 'name email');

    issues.sort(
      (a, b) =>
        b.priorityScore - a.priorityScore ||
        new Date(a.createdAt) - new Date(b.createdAt)
    );

    res.status(200).json(issues);
  } catch (error) {
    res.status(500).json({
      error: error.message,
    });
  }
});

// PATCH /api/issues/:id/upvote
// One upvote per citizen

router.patch(
  '/:id/upvote',
  authMiddleware,
  async (req, res) => {
    try {
      const updatedIssue = await Issue.findOneAndUpdate(
        {
          _id: req.params.id,
          upvotedBy: { $ne: req.user.userId },
        },
        {
          $addToSet: {
            upvotedBy: req.user.userId,
          },

          $inc: {
            upvotes: 1,
          },
        },
        {
          new: true,
        }
      ).populate('reportedBy', 'name email');

      if (updatedIssue) {
        return res.status(200).json(updatedIssue);
      }

      const issueExists = await Issue.exists({
        _id: req.params.id,
      });

      if (!issueExists) {
        return res.status(404).json({
          error: 'Issue not found',
        });
      }

      return res.status(409).json({
        error: 'You have already upvoted this issue',
      });
    } catch (error) {
      if (error.name === 'CastError') {
        return res.status(400).json({
          error: 'Invalid issue ID',
        });
      }

      return res.status(500).json({
        error: error.message,
      });
    }
  }
);

// PATCH /api/issues/:id/status
// Department staff or admin updates complaint status

router.patch(
  '/:id/status',
  authMiddleware,
  allowRoles('department', 'admin'),
  upload.single('repairImage'),
  async (req, res) => {
    let uploadedFile;

    try {
      uploadedFile = req.file;

      const {
        status,
        note = '',
      } = req.body;

      const allowedStatuses = [
        'Reported',
        'In Progress',
        'Resolved',
      ];

      if (!allowedStatuses.includes(status)) {
        return res.status(400).json({
          error: 'Invalid complaint status',
        });
      }

      const cleanNote = String(note)
        .trim()
        .slice(0, 500);

      // Resolution requires a note and repair photo
      if (status === 'Resolved') {
        if (!cleanNote) {
          return res.status(400).json({
            error: 'A resolution note is required.',
          });
        }

        if (!uploadedFile) {
          return res.status(400).json({
            error:
              'Upload an after-repair photo before resolving this complaint.',
          });
        }
      }

      const user = await User.findById(
        req.user.userId
      );

      if (
        !user ||
        !['department', 'admin'].includes(user.role)
      ) {
        return res.status(403).json({
          error: 'Department staff or admin access required',
        });
      }

      const issue = await Issue.findById(
        req.params.id
      );

      if (!issue) {
        return res.status(404).json({
          error: 'Complaint not found',
        });
      }

      // Department staff can only update their department complaints
      if (
        user.role === 'department' &&
        (
          !user.department ||
          user.department !== issue.department
        )
      ) {
        return res.status(403).json({
          error:
            'You cannot update complaints assigned to another department',
        });
      }

      // Prevent reopening resolved complaints
      if (
        issue.status === 'Resolved' &&
        status !== 'Resolved'
      ) {
        return res.status(409).json({
          error:
            'Resolved complaints cannot be reopened through this endpoint.',
        });
      }

      const previousStatus = issue.status;
      const now = new Date();

      // Store repair photo and resolution information
      if (status === 'Resolved') {
        issue.repairImageUrl =
          `${req.protocol}://${req.get('host')}/uploads/${uploadedFile.filename}`;

        issue.resolvedAt = now;
        issue.resolvedBy = user._id;
      }

      issue.status = status;

      issue.statusHistory.push({
        status,
        updatedBy: user._id,
        note: cleanNote,
        changedAt: now,
      });

      await issue.save();

      // Notify citizen only when status actually changes
      if (
        previousStatus !== status &&
        issue.reportedBy
      ) {
        try {
          await Notification.create({
            recipient: issue.reportedBy,
            issue: issue._id,
            title: 'Complaint status updated',

            message:
              `Your complaint "${issue.title}" has changed from "${previousStatus}" to "${status}".`,

            status,
          });
        } catch (notificationError) {
          // Notification failure must not undo status update
          console.error(
            'Notification creation error:',
            notificationError.message
          );
        }
      }

      return res.json({
        message: 'Complaint status updated successfully',
        issue,
      });
    } catch (error) {
      console.error(
        'Status update error:',
        error.message
      );

      return res.status(500).json({
        error: 'Failed to update complaint status',
      });
    } finally {
      // Remove repair photo if request failed
      if (
        uploadedFile &&
        res.statusCode >= 400
      ) {
        try {
          if (fs.existsSync(uploadedFile.path)) {
            fs.unlinkSync(uploadedFile.path);
          }
        } catch (fileError) {
          console.error(
            'Could not remove repair photo:',
            fileError.message
          );
        }
      }
    }
  }
);


// GET /api/issues/department
// Return only complaints handled directly by the department

router.get(
  '/department',
  authMiddleware,
  allowRoles('department', 'admin'),
  async (req, res) => {
    try {
      const user = await User.findById(req.user.userId);

      if (!user || !['department', 'admin'].includes(user.role)) {
        return res.status(403).json({
          error: 'Department staff or admin access required',
        });
      }

      if (user.role === 'department' && !user.department) {
        return res.status(403).json({
          error: 'No department assigned to this account',
        });
      }

      const filter = {
        assignedNgo: null,
        ...(user.role === 'department'
          ? { department: user.department }
          : {}),
      };

      const issues = await Issue.find(filter)
        .populate('reportedBy', 'name email');

      issues.sort(
        (a, b) =>
          b.priorityScore - a.priorityScore ||
          new Date(a.createdAt) - new Date(b.createdAt)
      );

      res.json(issues);
    } catch (error) {
      console.error(
        'Department complaints error:',
        error.message
      );

      res.status(500).json({
        error: 'Failed to fetch department complaints',
      });
    }
  }
);


// GET /api/issues/ngo-assigned
// Return all NGO-assigned complaints to department staff and admins

router.get(
  '/ngo-assigned',
  authMiddleware,
  allowRoles('department', 'admin'),
  async (req, res) => {
    try {
      const user = await User.findById(req.user.userId);

      if (!user || !['department', 'admin'].includes(user.role)) {
        return res.status(403).json({
          error: 'Department staff or admin access required',
        });
      }

      const filter = {
        assignedNgo: { $ne: null },
        ...(user.role === 'department'
          ? { department: user.department }
          : {}),
      };

      const issues = await Issue.find(filter)
        .populate('reportedBy', 'name email')
        .populate('assignedNgo', 'name email');

      issues.sort(
        (a, b) =>
          b.priorityScore - a.priorityScore ||
          new Date(a.createdAt) - new Date(b.createdAt)
      );

      return res.json(issues);
    } catch (error) {
      console.error(
        'NGO-assigned complaints error:',
        error.message
      );

      return res.status(500).json({
        error: 'Failed to fetch NGO-assigned complaints',
      });
    }
  }
);


export default router;
